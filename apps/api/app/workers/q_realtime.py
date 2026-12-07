from __future__ import annotations

import asyncio
import json
from typing import Any, Dict, List

from arq.connections import RedisSettings

from app.core.config import get_settings
from app.core.database import get_pool
from app.services.dns_checker import check_domain_dns_health
from app.services.llm_router import analyze_context_and_generate_questions
from app.services.scraper import crawl_website_to_markdown
from app.workers.shared import get_workspace_byok, update_job_status, worker_shutdown, worker_startup


async def process_context_ingest_job(
    ctx: Dict[str, Any],
    job_id: str,
    workspace_id: str,
    profile_id: str,
    urls: List[str],
    raw_text: str,
    doc_markdown: str,
) -> Dict[str, Any]:
    await update_job_status(job_id, "RUNNING", processed_items=0, total_items=max(len(urls), 1))
    try:
        crawled_sections: List[str] = []
        if doc_markdown:
            crawled_sections.append(doc_markdown)

        if urls:
            results = await asyncio.gather(*[crawl_website_to_markdown(u) for u in urls[:3]])
            for res in results:
                if res.get("markdown"):
                    crawled_sections.append(res["markdown"])

        combined_md = "\n\n---\n\n".join(crawled_sections).strip()
        if not combined_md and raw_text:
            combined_md = raw_text

        byok = await get_workspace_byok(workspace_id)
        analysis = await analyze_context_and_generate_questions(
            extracted_markdown=combined_md,
            raw_text=raw_text,
            byok_keys=byok,
        )
        ai_data = analysis["result"]

        pool = get_pool()
        async with pool.acquire() as conn:
            await conn.execute(
                """
                UPDATE business_profiles
                SET extracted_markdown = $2,
                    business_summary = $3::jsonb,
                    cross_questions = $4::jsonb,
                    updated_at = now()
                WHERE id = $1::uuid
                """,
                profile_id,
                combined_md,
                json.dumps(ai_data.get("business_summary") or {}),
                json.dumps(ai_data.get("cross_questions") or []),
            )

        await update_job_status(
            job_id,
            "COMPLETED",
            processed_items=max(len(urls), 1),
            result_meta={"provider": analysis["provider"], "profile_id": profile_id},
        )
        return {"status": "COMPLETED", "profile_id": profile_id}
    except Exception as exc:
        await update_job_status(job_id, "FAILED", error_message=str(exc)[:500])
        raise


async def run_dns_check_job(
    ctx: Dict[str, Any],
    inbox_id: str,
    domain: str,
    dkim_selector: str = "default",
) -> Dict[str, Any]:
    report = await check_domain_dns_health(domain, dkim_selector=dkim_selector)
    pool = get_pool()
    async with pool.acquire() as conn:
        await conn.execute(
            "UPDATE email_accounts SET dns_status = $2::jsonb WHERE id = $1::uuid",
            inbox_id,
            json.dumps(report),
        )
    return report


class WorkerSettings:
    queue_name = "q_realtime"
    functions = [process_context_ingest_job, run_dns_check_job]
    on_startup = worker_startup
    on_shutdown = worker_shutdown
    redis_settings = RedisSettings.from_dsn(get_settings().REDIS_URL)
    max_jobs = 20
    job_timeout = 90
