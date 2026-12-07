from __future__ import annotations

import asyncio
import json
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.core.crypto import vault
from app.core.database import get_db_connection
from app.core.security import AuthContext, get_current_auth
from app.services.llm_router import (
    AllProvidersExhaustedError,
    analyze_context_and_generate_questions,
    synthesize_icp_blueprint,
)
from app.services.scraper import crawl_website_to_markdown, parse_uploaded_document

router = APIRouter(prefix="/context", tags=["Context & ICP"])


class AnswerCrossQuestionsRequest(BaseModel):
    answers: List[Dict[str, Any]]
    lock_immediately: bool = False


class UpdateIcpRequest(BaseModel):
    icp_blueprint: Dict[str, Any]
    is_icp_locked: bool = True


class UpdateBusinessSummaryRequest(BaseModel):
    business_summary: Dict[str, Any]


def _serialize_profile(row: Any) -> Dict[str, Any]:
    return {
        "id": str(row["id"]),
        "workspace_id": str(row["workspace_id"]),
        "raw_text": row["raw_text"],
        "source_urls": json.loads(row["source_urls"]) if isinstance(row["source_urls"], str) else (row["source_urls"] or []),
        "uploaded_files": json.loads(row["uploaded_files"]) if isinstance(row["uploaded_files"], str) else (row["uploaded_files"] or []),
        "extracted_markdown": row["extracted_markdown"] or "",
        "business_summary": json.loads(row["business_summary"]) if isinstance(row["business_summary"], str) else (row["business_summary"] or {}),
        "cross_questions": json.loads(row["cross_questions"]) if isinstance(row["cross_questions"], str) else (row["cross_questions"] or []),
        "icp_blueprint": json.loads(row["icp_blueprint"]) if isinstance(row["icp_blueprint"], str) else row["icp_blueprint"],
        "is_icp_locked": bool(row["is_icp_locked"]),
        "created_at": row["created_at"].isoformat(),
        "updated_at": row["updated_at"].isoformat(),
    }


@router.get("/profiles")
async def list_business_profiles(auth: AuthContext = Depends(get_current_auth)):
    async with get_db_connection(auth.workspace_id) as conn:
        rows = await conn.fetch(
            "SELECT * FROM business_profiles WHERE workspace_id = $1::uuid ORDER BY updated_at DESC",
            auth.workspace_id,
        )
    return {"profiles": [_serialize_profile(r) for r in rows]}


@router.get("/{profile_id}")
async def get_business_profile(profile_id: str, auth: AuthContext = Depends(get_current_auth)):
    async with get_db_connection(auth.workspace_id) as conn:
        row = await conn.fetchrow(
            "SELECT * FROM business_profiles WHERE id = $1::uuid AND workspace_id = $2::uuid",
            profile_id,
            auth.workspace_id,
        )
        if not row:
            raise HTTPException(status_code=404, detail="Business profile not found")
    return _serialize_profile(row)


@router.post("/ingest")
async def ingest_business_context(
    raw_text: Optional[str] = Form(default=None),
    urls: Optional[str] = Form(default=None),  # comma/newline separated or JSON array
    files: List[UploadFile] = File(default=[]),
    auth: AuthContext = Depends(get_current_auth),
):
    settings = get_settings()
    clean_text = (raw_text or "").strip()
    if len(clean_text) > 10000:
        raise HTTPException(status_code=400, detail="Free text cannot exceed 10,000 characters.")

    parsed_urls: List[str] = []
    if urls:
        raw_u = urls.strip()
        if raw_u.startswith("["):
            try:
                parsed_urls = [str(x).strip() for x in json.loads(raw_u) if str(x).strip()]
            except Exception:
                parsed_urls = []
        else:
            parsed_urls = [u.strip() for u in raw_u.replace("\n", ",").split(",") if u.strip()]

    uploaded_meta: List[Dict[str, Any]] = []
    doc_sections: List[str] = []
    for f in files:
        content = await f.read()
        if len(content) > settings.MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=400, detail=f"File '{f.filename}' exceeds 10 MB limit.")
        if not content:
            continue
        try:
            extracted_doc = parse_uploaded_document(f.filename or "document.txt", content)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        uploaded_meta.append({"filename": f.filename, "size_bytes": len(content)})
        if extracted_doc:
            doc_sections.append(f"## Uploaded Document: {f.filename}\n\n{extracted_doc[:10000]}")

    if not clean_text and not parsed_urls and not doc_sections:
        raise HTTPException(
            status_code=400,
            detail="Provide a business pitch, at least one website URL, or a PDF/DOCX/TXT upload.",
        )

    crawled_sections: List[str] = list(doc_sections)
    pages_crawled: List[str] = []
    if parsed_urls:
        crawl_results = await asyncio.gather(*[crawl_website_to_markdown(u) for u in parsed_urls[:3]])
        for res in crawl_results:
            if res.get("markdown"):
                crawled_sections.append(res["markdown"])
            pages_crawled.extend(res.get("pages_crawled") or [])

    combined_markdown = "\n\n---\n\n".join(crawled_sections).strip()
    if not combined_markdown:
        combined_markdown = clean_text

    async with get_db_connection(auth.workspace_id) as conn:
        ws = await conn.fetchrow(
            "SELECT byok_keys_encrypted FROM workspaces WHERE id = $1::uuid",
            auth.workspace_id,
        )
        byok = vault.decrypt_dict(ws["byok_keys_encrypted"]) if ws and ws["byok_keys_encrypted"] else {}

    try:
        analysis = await analyze_context_and_generate_questions(
            extracted_markdown=combined_markdown,
            raw_text=clean_text,
            byok_keys=byok,
        )
    except AllProvidersExhaustedError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    ai_data = analysis["result"]
    business_summary = ai_data.get("business_summary") or {}
    cross_questions = ai_data.get("cross_questions") or []

    async with get_db_connection(auth.workspace_id) as conn:
        row = await conn.fetchrow(
            """
            INSERT INTO business_profiles (
                workspace_id, raw_text, source_urls, uploaded_files,
                extracted_markdown, business_summary, cross_questions
            )
            VALUES ($1::uuid, $2, $3::jsonb, $4::jsonb, $5, $6::jsonb, $7::jsonb)
            RETURNING *
            """,
            auth.workspace_id,
            clean_text,
            json.dumps(parsed_urls),
            json.dumps(uploaded_meta),
            combined_markdown,
            json.dumps(business_summary),
            json.dumps(cross_questions),
        )

    profile = _serialize_profile(row)
    profile["pages_crawled"] = pages_crawled
    profile["detected_gaps"] = ai_data.get("detected_gaps") or []
    profile["llm_provider"] = analysis["provider"]
    return profile


@router.patch("/{profile_id}/summary")
async def update_business_summary(
    profile_id: str,
    payload: UpdateBusinessSummaryRequest,
    auth: AuthContext = Depends(get_current_auth),
):
    async with get_db_connection(auth.workspace_id) as conn:
        row = await conn.fetchrow(
            """
            UPDATE business_profiles
            SET business_summary = $3::jsonb, updated_at = now()
            WHERE id = $1::uuid AND workspace_id = $2::uuid
            RETURNING *
            """,
            profile_id,
            auth.workspace_id,
            json.dumps(payload.business_summary),
        )
        if not row:
            raise HTTPException(status_code=404, detail="Business profile not found")
    return _serialize_profile(row)


@router.post("/{profile_id}/answer")
async def submit_cross_question_answers(
    profile_id: str,
    payload: AnswerCrossQuestionsRequest,
    auth: AuthContext = Depends(get_current_auth),
):
    async with get_db_connection(auth.workspace_id) as conn:
        row = await conn.fetchrow(
            "SELECT * FROM business_profiles WHERE id = $1::uuid AND workspace_id = $2::uuid",
            profile_id,
            auth.workspace_id,
        )
        if not row:
            raise HTTPException(status_code=404, detail="Business profile not found")

        ws = await conn.fetchrow(
            "SELECT byok_keys_encrypted FROM workspaces WHERE id = $1::uuid",
            auth.workspace_id,
        )
        byok = vault.decrypt_dict(ws["byok_keys_encrypted"]) if ws and ws["byok_keys_encrypted"] else {}

    business_summary = json.loads(row["business_summary"]) if isinstance(row["business_summary"], str) else (row["business_summary"] or {})
    try:
        synthesized = await synthesize_icp_blueprint(
            business_summary=business_summary,
            extracted_markdown=row["extracted_markdown"] or row["raw_text"] or "",
            qa_pairs=payload.answers,
            byok_keys=byok,
        )
    except AllProvidersExhaustedError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    blueprint = synthesized["blueprint"]
    async with get_db_connection(auth.workspace_id) as conn:
        updated = await conn.fetchrow(
            """
            UPDATE business_profiles
            SET icp_blueprint = $3::jsonb,
                is_icp_locked = $4,
                updated_at = now()
            WHERE id = $1::uuid AND workspace_id = $2::uuid
            RETURNING *
            """,
            profile_id,
            auth.workspace_id,
            json.dumps(blueprint),
            payload.lock_immediately,
        )

    out = _serialize_profile(updated)
    out["llm_provider"] = synthesized["provider"]
    return out


@router.post("/{profile_id}/icp")
async def update_and_lock_icp(
    profile_id: str,
    payload: UpdateIcpRequest,
    auth: AuthContext = Depends(get_current_auth),
):
    async with get_db_connection(auth.workspace_id) as conn:
        updated = await conn.fetchrow(
            """
            UPDATE business_profiles
            SET icp_blueprint = $3::jsonb,
                is_icp_locked = $4,
                updated_at = now()
            WHERE id = $1::uuid AND workspace_id = $2::uuid
            RETURNING *
            """,
            profile_id,
            auth.workspace_id,
            json.dumps(payload.icp_blueprint),
            payload.is_icp_locked,
        )
        if not updated:
            raise HTTPException(status_code=404, detail="Business profile not found")
    return _serialize_profile(updated)
