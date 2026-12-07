from __future__ import annotations

import json
from typing import Any, List, Optional

from fastapi import APIRouter, Depends, HTTPException

from app.core.database import get_db_connection
from app.core.security import AuthContext, get_current_auth

router = APIRouter(prefix="/leads", tags=["Leads"])


@router.get("")
async def list_workspace_leads(
    campaign_id: Optional[str] = None,
    verification_status: Optional[str] = None,
    sequence_status: Optional[str] = None,
    search: Optional[str] = None,
    auth: AuthContext = Depends(get_current_auth),
):
    async with get_db_connection(auth.workspace_id) as conn:
        query = """
            SELECT l.*, c.name AS campaign_name, ea.email AS assigned_inbox_email
            FROM leads l
            JOIN campaigns c ON c.id = l.campaign_id
            LEFT JOIN email_accounts ea ON ea.id = l.assigned_inbox_id
            WHERE l.workspace_id = $1::uuid
        """
        params: List[Any] = [auth.workspace_id]
        idx = 2
        if campaign_id:
            query += f" AND l.campaign_id = ${idx}::uuid"
            params.append(campaign_id)
            idx += 1
        if verification_status:
            query += f" AND l.verification_status = ${idx}"
            params.append(verification_status)
            idx += 1
        if sequence_status:
            query += f" AND l.sequence_status = ${idx}"
            params.append(sequence_status)
            idx += 1
        if search:
            query += f" AND (l.email ILIKE ${idx} OR l.company_name ILIKE ${idx} OR l.first_name ILIKE ${idx})"
            params.append(f"%{search.strip()}%")
            idx += 1

        query += " ORDER BY l.created_at DESC LIMIT 500"
        rows = await conn.fetch(query, *params)

    return {
        "leads": [
            {
                "id": str(r["id"]),
                "campaign_id": str(r["campaign_id"]),
                "campaign_name": r["campaign_name"],
                "email": r["email"],
                "first_name": r["first_name"] or "",
                "last_name": r["last_name"] or "",
                "job_title": r["job_title"] or "",
                "company_name": r["company_name"] or "",
                "company_website": r["company_website"] or "",
                "enrichment_data": json.loads(r["enrichment_data"])
                if isinstance(r["enrichment_data"], str)
                else (r["enrichment_data"] or {}),
                "verification_status": r["verification_status"],
                "verification_confidence": int(r["verification_confidence"]) if "verification_confidence" in r and r["verification_confidence"] is not None else 50,
                "verification_signals": json.loads(r["verification_signals"]) if ("verification_signals" in r and isinstance(r["verification_signals"], str)) else (r["verification_signals"] if "verification_signals" in r and r["verification_signals"] else {}),
                "icp_fit_score": int(r["icp_fit_score"]) if "icp_fit_score" in r and r["icp_fit_score"] is not None else 0,
                "evidence_ledger": json.loads(r["evidence_ledger"]) if ("evidence_ledger" in r and isinstance(r["evidence_ledger"], str)) else (r["evidence_ledger"] if "evidence_ledger" in r and r["evidence_ledger"] else []),
                "lead_timezone": (r["lead_timezone"] if "lead_timezone" in r else "") or "",
                "sequence_status": r["sequence_status"],
                "assigned_inbox_email": r["assigned_inbox_email"],
                "created_at": r["created_at"].isoformat(),
            }
            for r in rows
        ]
    }


@router.post("/{lead_id}/suppress")
async def suppress_lead(lead_id: str, auth: AuthContext = Depends(get_current_auth)):
    async with get_db_connection(auth.workspace_id) as conn:
        lead = await conn.fetchrow(
            "SELECT id, email FROM leads WHERE id = $1::uuid AND workspace_id = $2::uuid",
            lead_id,
            auth.workspace_id,
        )
        if not lead:
            raise HTTPException(status_code=404, detail="Lead not found")

        await conn.execute(
            """
            INSERT INTO suppression_list (workspace_id, email_or_domain, reason)
            VALUES ($1::uuid, $2, 'MANUAL')
            ON CONFLICT (workspace_id, email_or_domain) DO NOTHING
            """,
            auth.workspace_id,
            str(lead["email"]).lower(),
        )
        await conn.execute(
            "UPDATE leads SET sequence_status = 'UNSUBSCRIBED' WHERE id = $1::uuid",
            lead_id,
        )
        await conn.execute(
            "UPDATE outreach_emails SET status = 'CANCELLED' WHERE lead_id = $1::uuid AND status IN ('QUEUED', 'DRAFT')",
            lead_id,
        )
    return {"status": "suppressed", "email": lead["email"]}
