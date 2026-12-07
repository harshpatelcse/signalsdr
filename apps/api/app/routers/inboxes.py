from __future__ import annotations

import json
import time
from typing import Any, Dict, Optional
from urllib.parse import quote_plus, urlencode

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, EmailStr, Field

from app.core.config import get_settings
from app.core.crypto import vault
from app.core.database import get_db_connection
from app.core.redis_client import get_daily_sent_count
from app.core.security import (
    AuthContext,
    create_oauth_state_token,
    decode_oauth_state_token,
    get_current_auth,
)
from app.services.dns_checker import check_domain_dns_health
from app.services.mailer import (
    send_gmail_api_email,
    send_microsoft_graph_email,
    send_smtp_email,
    verify_smtp_imap_login,
)
from app.workers.q_mail_io import sync_single_inbox

GOOGLE_OAUTH_SCOPES = " ".join(
    [
        "https://www.googleapis.com/auth/gmail.send",
        "https://www.googleapis.com/auth/gmail.readonly",
        "https://www.googleapis.com/auth/userinfo.email",
        "https://www.googleapis.com/auth/userinfo.profile",
    ]
)
MICROSOFT_OAUTH_SCOPES = "offline_access User.Read Mail.Send Mail.Read"

router = APIRouter(prefix="/inboxes", tags=["Subdomain Inboxes & DNS"])


@router.get("/public/dns-check")
async def public_dns_check(domain: str, selector: str = "default"):
    """Live SPF / DKIM / DMARC / MX lookup for the public interactive DNS checker."""
    clean = domain.strip().lower()
    clean = clean.replace("https://", "").replace("http://", "").split("/")[0].lstrip("www.")
    if not clean or "." not in clean or len(clean) > 253 or " " in clean:
        raise HTTPException(status_code=400, detail="Enter a valid domain like tryacme.com")
    return await check_domain_dns_health(clean, dkim_selector=(selector.strip() or "default"))


class ConnectInboxRequest(BaseModel):
    email: EmailStr
    sender_name: Optional[str] = Field(default=None, max_length=120)
    smtp_host: str = Field(min_length=2, max_length=255)
    smtp_port: int = Field(default=587, ge=1, le=65535)
    imap_host: str = Field(default="smtp-only", max_length=255)
    imap_port: int = Field(default=993, ge=1, le=65535)
    username: Optional[str] = Field(default=None, max_length=255)
    password: str = Field(min_length=1, max_length=512)
    daily_limit: int = Field(default=30, ge=1, le=200)
    min_gap_seconds: int = Field(default=300, ge=30, le=3600)
    dkim_selector: str = Field(default="default", max_length=64)
    verify_connection: bool = True


class UpdateInboxRequest(BaseModel):
    sender_name: Optional[str] = Field(default=None, max_length=120)
    daily_limit: Optional[int] = Field(default=None, ge=1, le=200)
    min_gap_seconds: Optional[int] = Field(default=None, ge=30, le=3600)
    health_status: Optional[str] = Field(default=None, pattern="^(ACTIVE|PAUSED)$")
    dkim_selector: Optional[str] = Field(default=None, max_length=64)
    warmup_enabled: Optional[bool] = None


class TestSendRequest(BaseModel):
    to_email: EmailStr
    subject: Optional[str] = Field(default="SignalSDR Subdomain Deliverability Test", max_length=255)
    body_text: Optional[str] = Field(default=None, max_length=2000)


async def _serialize_inbox(row: Any, conn: Any) -> Dict[str, Any]:
    inbox_id = str(row["id"])
    try:
        sent_today = await get_daily_sent_count(inbox_id)
    except RuntimeError:
        sent_today = 0

    bounce_stats = await conn.fetchrow(
        """
        SELECT
          COUNT(*) FILTER (WHERE status IN ('SENT', 'BOUNCED')) AS total_attempted,
          COUNT(*) FILTER (WHERE status = 'BOUNCED') AS total_bounced
        FROM outreach_emails
        WHERE email_account_id = $1::uuid
        """,
        inbox_id,
    )
    attempted = int(bounce_stats["total_attempted"] or 0) if bounce_stats else 0
    bounced = int(bounce_stats["total_bounced"] or 0) if bounce_stats else 0
    bounce_rate = round((bounced / attempted) * 100, 2) if attempted > 0 else 0.0

    dns_raw = row["dns_status"]
    dns_status = json.loads(dns_raw) if isinstance(dns_raw, str) else (dns_raw or {})

    return {
        "id": inbox_id,
        "workspace_id": str(row["workspace_id"]),
        "email": row["email"],
        "sender_name": row["sender_name"],
        "domain": row["domain"],
        "smtp_host": row["smtp_host"],
        "smtp_port": row["smtp_port"],
        "imap_host": row["imap_host"],
        "imap_port": row["imap_port"],
        "daily_limit": row["daily_limit"],
        "sent_today": sent_today,
        "min_gap_seconds": row["min_gap_seconds"],
        "dkim_selector": row["dkim_selector"],
        "dns_status": dns_status,
        "health_status": row["health_status"],
        "warmup_enabled": bool(row["warmup_enabled"]) if "warmup_enabled" in row else False,
        "warmup_day": int(row["warmup_day"]) if "warmup_day" in row and row["warmup_day"] is not None else 0,
        "bounce_rate_pct": bounce_rate,
        "total_sent": attempted,
        "total_bounced": bounced,
        "last_synced_uid": row["last_synced_uid"],
        "created_at": row["created_at"].isoformat(),
    }


@router.get("")
async def list_inboxes(auth: AuthContext = Depends(get_current_auth)):
    async with get_db_connection(auth.workspace_id) as conn:
        rows = await conn.fetch(
            "SELECT * FROM email_accounts WHERE workspace_id = $1::uuid ORDER BY created_at DESC",
            auth.workspace_id,
        )
        items = [await _serialize_inbox(r, conn) for r in rows]
    return {"inboxes": items}


@router.post("/connect", status_code=status.HTTP_201_CREATED)
async def connect_inbox(
    payload: ConnectInboxRequest,
    auth: AuthContext = Depends(get_current_auth),
):
    email_l = payload.email.strip().lower()
    domain = email_l.split("@", 1)[1]
    login_user = (payload.username or email_l).strip()
    imap_host_clean = (payload.imap_host or "").strip() or "smtp-only"

    if payload.verify_connection:
        ok, msg = await verify_smtp_imap_login(
            smtp_host=payload.smtp_host.strip(),
            smtp_port=payload.smtp_port,
            imap_host=imap_host_clean,
            imap_port=payload.imap_port,
            username=login_user,
            password=payload.password,
        )
        if not ok:
            raise HTTPException(status_code=400, detail=msg)

    dns_report = await check_domain_dns_health(domain, dkim_selector=payload.dkim_selector)
    encrypted_creds = vault.encrypt_dict({"username": login_user, "password": payload.password})

    async with get_db_connection(auth.workspace_id) as conn:
        existing = await conn.fetchval(
            "SELECT id FROM email_accounts WHERE workspace_id = $1::uuid AND lower(email) = $2",
            auth.workspace_id,
            email_l,
        )
        if existing:
            raise HTTPException(status_code=409, detail=f"Inbox {email_l} is already connected.")

        row = await conn.fetchrow(
            """
            INSERT INTO email_accounts (
                workspace_id, email, sender_name, domain,
                smtp_host, smtp_port, imap_host, imap_port,
                credentials_encrypted, daily_limit, min_gap_seconds,
                dkim_selector, dns_status, health_status
            )
            VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, 'ACTIVE')
            RETURNING *
            """,
            auth.workspace_id,
            email_l,
            payload.sender_name or email_l.split("@")[0],
            domain,
            payload.smtp_host.strip(),
            payload.smtp_port,
            imap_host_clean,
            payload.imap_port,
            encrypted_creds,
            payload.daily_limit,
            payload.min_gap_seconds,
            payload.dkim_selector,
            json.dumps(dns_report),
        )
        return await _serialize_inbox(row, conn)


def _resolve_google_redirect_uri(request: Request) -> str:
    settings = get_settings()
    if settings.GOOGLE_OAUTH_REDIRECT_URI:
        return settings.GOOGLE_OAUTH_REDIRECT_URI
    proto = request.headers.get("x-forwarded-proto") or request.url.scheme or "https"
    host = request.headers.get("x-forwarded-host") or request.headers.get("host") or request.url.netloc
    return f"{proto}://{host}{settings.API_V1_PREFIX}/inboxes/oauth/google/callback"


@router.get("/oauth/google/status")
async def google_oauth_status():
    settings = get_settings()
    return {"configured": bool(settings.GOOGLE_CLIENT_ID and settings.GOOGLE_CLIENT_SECRET)}


@router.get("/oauth/google/start")
async def start_google_inbox_oauth(
    request: Request,
    frontend_origin: Optional[str] = None,
    auth: AuthContext = Depends(get_current_auth),
):
    settings = get_settings()
    if not settings.GOOGLE_CLIENT_ID or not settings.GOOGLE_CLIENT_SECRET:
        raise HTTPException(
            status_code=400,
            detail="Google OAuth Client is not configured on the API server yet (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).",
        )
    redirect_uri = _resolve_google_redirect_uri(request)
    fe_url = (frontend_origin or settings.FRONTEND_URL).rstrip("/")
    state = create_oauth_state_token(auth.workspace_id, fe_url, redirect_uri)
    params = urlencode(
        {
            "client_id": settings.GOOGLE_CLIENT_ID,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": GOOGLE_OAUTH_SCOPES,
            "access_type": "offline",
            "prompt": "consent",
            "include_granted_scopes": "true",
            "state": state,
        }
    )
    return {"auth_url": f"https://accounts.google.com/o/oauth2/v2/auth?{params}", "redirect_uri": redirect_uri}


@router.get("/oauth/google/callback")
async def google_inbox_oauth_callback(
    code: Optional[str] = None,
    state: Optional[str] = None,
    error: Optional[str] = None,
):
    settings = get_settings()
    if not state:
        return RedirectResponse(url=f"{settings.FRONTEND_URL.rstrip('/')}/inboxes?oauth_error=missing_state")

    claims = decode_oauth_state_token(state)
    fe_url = (claims.get("frontend_url") or settings.FRONTEND_URL).rstrip("/")
    workspace_id = str(claims["workspace_id"])
    redirect_uri = str(claims["redirect_uri"])

    if error or not code:
        return RedirectResponse(url=f"{fe_url}/inboxes?oauth_error={quote_plus(error or 'cancelled')}")

    async with httpx.AsyncClient(timeout=20.0) as client:
        tok_resp = await client.post(
            "https://oauth2.googleapis.com/token",
            data={
                "code": code,
                "client_id": settings.GOOGLE_CLIENT_ID,
                "client_secret": settings.GOOGLE_CLIENT_SECRET,
                "redirect_uri": redirect_uri,
                "grant_type": "authorization_code",
            },
        )
        if tok_resp.status_code >= 400:
            return RedirectResponse(
                url=f"{fe_url}/inboxes?oauth_error={quote_plus('token_exchange_failed')}"
            )
        tok = tok_resp.json()
        access_token = str(tok.get("access_token") or "")
        refresh_token = str(tok.get("refresh_token") or "")

        prof_resp = await client.get(
            "https://www.googleapis.com/oauth2/v2/userinfo",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        if prof_resp.status_code >= 400:
            return RedirectResponse(
                url=f"{fe_url}/inboxes?oauth_error={quote_plus('profile_fetch_failed')}"
            )
        prof = prof_resp.json()

    gmail_email = str(prof.get("email") or "").strip().lower()
    sender_name = str(prof.get("name") or gmail_email.split("@")[0]).strip()
    if not gmail_email or "@" not in gmail_email:
        return RedirectResponse(url=f"{fe_url}/inboxes?oauth_error=missing_email")

    domain = gmail_email.split("@", 1)[1]
    dns_report = await check_domain_dns_health(domain, dkim_selector="google")
    creds_payload = {
        "auth_type": "oauth2_google",
        "email": gmail_email,
        "access_token": access_token,
        "refresh_token": refresh_token,
        "expires_at": int(time.time() + int(tok.get("expires_in") or 3500)),
    }
    encrypted_creds = vault.encrypt_dict(creds_payload)

    async with get_db_connection(workspace_id) as conn:
        await conn.execute(
            """
            INSERT INTO email_accounts (
                workspace_id, email, sender_name, domain,
                smtp_host, smtp_port, imap_host, imap_port,
                credentials_encrypted, daily_limit, min_gap_seconds,
                dkim_selector, dns_status, health_status
            )
            VALUES ($1::uuid, $2, $3, $4, 'gmail-api', 443, 'gmail-api', 443, $5, 30, 300, 'google', $6::jsonb, 'ACTIVE')
            ON CONFLICT (workspace_id, email)
            DO UPDATE SET
                sender_name = EXCLUDED.sender_name,
                smtp_host = 'gmail-api',
                smtp_port = 443,
                imap_host = 'gmail-api',
                imap_port = 443,
                credentials_encrypted = EXCLUDED.credentials_encrypted,
                dns_status = EXCLUDED.dns_status,
                health_status = 'ACTIVE'
            """,
            workspace_id,
            gmail_email,
            sender_name,
            domain,
            encrypted_creds,
            json.dumps(dns_report),
        )

    return RedirectResponse(url=f"{fe_url}/inboxes?connected={quote_plus(gmail_email)}")


def _resolve_microsoft_redirect_uri(request: Request) -> str:
    settings = get_settings()
    if settings.MICROSOFT_OAUTH_REDIRECT_URI:
        return settings.MICROSOFT_OAUTH_REDIRECT_URI
    proto = request.headers.get("x-forwarded-proto") or request.url.scheme or "https"
    host = request.headers.get("x-forwarded-host") or request.headers.get("host") or request.url.netloc
    return f"{proto}://{host}{settings.API_V1_PREFIX}/inboxes/oauth/microsoft/callback"


@router.get("/oauth/microsoft/status")
async def microsoft_oauth_status():
    settings = get_settings()
    return {"configured": bool(settings.MICROSOFT_CLIENT_ID and settings.MICROSOFT_CLIENT_SECRET)}


@router.get("/oauth/microsoft/start")
async def start_microsoft_inbox_oauth(
    request: Request,
    frontend_origin: Optional[str] = None,
    auth: AuthContext = Depends(get_current_auth),
):
    settings = get_settings()
    if not settings.MICROSOFT_CLIENT_ID or not settings.MICROSOFT_CLIENT_SECRET:
        raise HTTPException(
            status_code=400,
            detail="Microsoft 365 OAuth Client is not configured on the API server yet (MICROSOFT_CLIENT_ID / MICROSOFT_CLIENT_SECRET).",
        )
    redirect_uri = _resolve_microsoft_redirect_uri(request)
    fe_url = (frontend_origin or settings.FRONTEND_URL).rstrip("/")
    state = create_oauth_state_token(auth.workspace_id, fe_url, redirect_uri)
    params = urlencode(
        {
            "client_id": settings.MICROSOFT_CLIENT_ID,
            "response_type": "code",
            "redirect_uri": redirect_uri,
            "response_mode": "query",
            "scope": MICROSOFT_OAUTH_SCOPES,
            "prompt": "consent",
            "state": state,
        }
    )
    return {
        "auth_url": f"https://login.microsoftonline.com/{settings.MICROSOFT_TENANT_ID}/oauth2/v2.0/authorize?{params}",
        "redirect_uri": redirect_uri,
    }


@router.get("/oauth/microsoft/callback")
async def microsoft_inbox_oauth_callback(
    code: Optional[str] = None,
    state: Optional[str] = None,
    error: Optional[str] = None,
):
    settings = get_settings()
    if not state:
        return RedirectResponse(url=f"{settings.FRONTEND_URL.rstrip('/')}/inboxes?oauth_error=missing_state")

    claims = decode_oauth_state_token(state)
    fe_url = (claims.get("frontend_url") or settings.FRONTEND_URL).rstrip("/")
    workspace_id = str(claims["workspace_id"])
    redirect_uri = str(claims["redirect_uri"])

    if error or not code:
        return RedirectResponse(url=f"{fe_url}/inboxes?oauth_error={quote_plus(error or 'cancelled')}")

    async with httpx.AsyncClient(timeout=20.0) as client:
        tok_resp = await client.post(
            f"https://login.microsoftonline.com/{settings.MICROSOFT_TENANT_ID}/oauth2/v2.0/token",
            data={
                "code": code,
                "client_id": settings.MICROSOFT_CLIENT_ID,
                "client_secret": settings.MICROSOFT_CLIENT_SECRET,
                "redirect_uri": redirect_uri,
                "grant_type": "authorization_code",
                "scope": MICROSOFT_OAUTH_SCOPES,
            },
        )
        if tok_resp.status_code >= 400:
            return RedirectResponse(url=f"{fe_url}/inboxes?oauth_error=ms_token_exchange_failed")
        tok = tok_resp.json()
        access_token = str(tok.get("access_token") or "")
        refresh_token = str(tok.get("refresh_token") or "")

        prof_resp = await client.get(
            "https://graph.microsoft.com/v1.0/me",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        if prof_resp.status_code >= 400:
            return RedirectResponse(url=f"{fe_url}/inboxes?oauth_error=ms_profile_fetch_failed")
        prof = prof_resp.json()

    ms_email = str(prof.get("mail") or prof.get("userPrincipalName") or "").strip().lower()
    sender_name = str(prof.get("displayName") or ms_email.split("@")[0]).strip()
    if not ms_email or "@" not in ms_email:
        return RedirectResponse(url=f"{fe_url}/inboxes?oauth_error=missing_email")

    domain = ms_email.split("@", 1)[1]
    dns_report = await check_domain_dns_health(domain, dkim_selector="selector1")
    creds_payload = {
        "auth_type": "oauth2_microsoft",
        "email": ms_email,
        "access_token": access_token,
        "refresh_token": refresh_token,
        "expires_at": int(time.time() + int(tok.get("expires_in") or 3500)),
    }
    encrypted_creds = vault.encrypt_dict(creds_payload)

    async with get_db_connection(workspace_id) as conn:
        await conn.execute(
            """
            INSERT INTO email_accounts (
                workspace_id, email, sender_name, domain,
                smtp_host, smtp_port, imap_host, imap_port,
                credentials_encrypted, daily_limit, min_gap_seconds,
                dkim_selector, dns_status, health_status
            )
            VALUES ($1::uuid, $2, $3, $4, 'ms-graph', 443, 'ms-graph', 443, $5, 30, 300, 'selector1', $6::jsonb, 'ACTIVE')
            ON CONFLICT (workspace_id, email)
            DO UPDATE SET
                sender_name = EXCLUDED.sender_name,
                smtp_host = 'ms-graph',
                smtp_port = 443,
                imap_host = 'ms-graph',
                imap_port = 443,
                credentials_encrypted = EXCLUDED.credentials_encrypted,
                dns_status = EXCLUDED.dns_status,
                health_status = 'ACTIVE'
            """,
            workspace_id,
            ms_email,
            sender_name,
            domain,
            encrypted_creds,
            json.dumps(dns_report),
        )

    return RedirectResponse(url=f"{fe_url}/inboxes?connected={quote_plus(ms_email)}")


@router.post("/{inbox_id}/check-dns")
async def recheck_inbox_dns(inbox_id: str, auth: AuthContext = Depends(get_current_auth)):
    async with get_db_connection(auth.workspace_id) as conn:
        row = await conn.fetchrow(
            "SELECT * FROM email_accounts WHERE id = $1::uuid AND workspace_id = $2::uuid",
            inbox_id,
            auth.workspace_id,
        )
        if not row:
            raise HTTPException(status_code=404, detail="Inbox not found")

        dns_report = await check_domain_dns_health(row["domain"], dkim_selector=row["dkim_selector"])
        updated = await conn.fetchrow(
            """
            UPDATE email_accounts
            SET dns_status = $3::jsonb
            WHERE id = $1::uuid AND workspace_id = $2::uuid
            RETURNING *
            """,
            inbox_id,
            auth.workspace_id,
            json.dumps(dns_report),
        )
        return await _serialize_inbox(updated, conn)


@router.patch("/{inbox_id}")
async def update_inbox(
    inbox_id: str,
    payload: UpdateInboxRequest,
    auth: AuthContext = Depends(get_current_auth),
):
    async with get_db_connection(auth.workspace_id) as conn:
        row = await conn.fetchrow(
            """
            UPDATE email_accounts
            SET sender_name = COALESCE($3, sender_name),
                daily_limit = COALESCE($4, daily_limit),
                min_gap_seconds = COALESCE($5, min_gap_seconds),
                health_status = COALESCE($6, health_status),
                dkim_selector = COALESCE($7, dkim_selector),
                warmup_enabled = COALESCE($8, warmup_enabled),
                warmup_started_at = CASE WHEN $8 IS TRUE AND warmup_started_at IS NULL THEN now() ELSE warmup_started_at END
            WHERE id = $1::uuid AND workspace_id = $2::uuid
            RETURNING *
            """,
            inbox_id,
            auth.workspace_id,
            payload.sender_name,
            payload.daily_limit,
            payload.min_gap_seconds,
            payload.health_status,
            payload.dkim_selector,
            payload.warmup_enabled,
        )
        if not row:
            raise HTTPException(status_code=404, detail="Inbox not found")
        return await _serialize_inbox(row, conn)


@router.post("/{inbox_id}/sync-replies")
async def manual_sync_replies(inbox_id: str, auth: AuthContext = Depends(get_current_auth)):
    async with get_db_connection(auth.workspace_id) as conn:
        row = await conn.fetchrow(
            "SELECT * FROM email_accounts WHERE id = $1::uuid AND workspace_id = $2::uuid",
            inbox_id,
            auth.workspace_id,
        )
        if not row:
            raise HTTPException(status_code=404, detail="Inbox not found")

    try:
        result = await sync_single_inbox(dict(row))
        return result
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"IMAP sync failed: {exc}") from exc


@router.post("/{inbox_id}/test-send")
async def send_test_email(
    inbox_id: str,
    payload: TestSendRequest,
    auth: AuthContext = Depends(get_current_auth),
):
    """Sends a real SMTP verification email from the selected subdomain inbox."""
    async with get_db_connection(auth.workspace_id) as conn:
        row = await conn.fetchrow(
            "SELECT * FROM email_accounts WHERE id = $1::uuid AND workspace_id = $2::uuid",
            inbox_id,
            auth.workspace_id,
        )
        if not row:
            raise HTTPException(status_code=404, detail="Inbox not found")

    creds = vault.decrypt_dict(row["credentials_encrypted"])
    settings = get_settings()
    body = payload.body_text or (
        f"Hello,\n\nThis is a live SMTP deliverability test sent from {row['email']} "
        f"via SignalSDR ({row['smtp_host']}:{row['smtp_port']}).\n\nEverything is authenticated and ready for outreach."
    )
    try:
        if creds.get("auth_type") == "oauth2_google":
            msg_id, updated_creds = await send_gmail_api_email(
                creds=creds,
                client_id=settings.GOOGLE_CLIENT_ID,
                client_secret=settings.GOOGLE_CLIENT_SECRET,
                from_email=row["email"],
                sender_name=row["sender_name"],
                to_email=str(payload.to_email),
                subject=payload.subject or "SignalSDR Deliverability Test",
                body_text=body,
                unsubscribe_url=f"{settings.FRONTEND_URL.rstrip('/')}/unsubscribe/test",
            )
            if updated_creds != creds:
                async with get_db_connection(auth.workspace_id) as conn:
                    await conn.execute(
                        "UPDATE email_accounts SET credentials_encrypted = $2 WHERE id = $1::uuid",
                        inbox_id,
                        vault.encrypt_dict(updated_creds),
                    )
        elif creds.get("auth_type") == "oauth2_microsoft":
            msg_id, updated_creds = await send_microsoft_graph_email(
                creds=creds,
                client_id=settings.MICROSOFT_CLIENT_ID,
                client_secret=settings.MICROSOFT_CLIENT_SECRET,
                from_email=row["email"],
                sender_name=row["sender_name"],
                to_email=str(payload.to_email),
                subject=payload.subject or "SignalSDR Deliverability Test",
                body_text=body,
                unsubscribe_url=f"{settings.FRONTEND_URL.rstrip('/')}/unsubscribe/test",
                tenant_id=settings.MICROSOFT_TENANT_ID,
            )
            if updated_creds != creds:
                async with get_db_connection(auth.workspace_id) as conn:
                    await conn.execute(
                        "UPDATE email_accounts SET credentials_encrypted = $2 WHERE id = $1::uuid",
                        inbox_id,
                        vault.encrypt_dict(updated_creds),
                    )
        else:
            msg_id = await send_smtp_email(
                smtp_host=row["smtp_host"],
                smtp_port=int(row["smtp_port"]),
                username=creds.get("username") or row["email"],
                password=creds.get("password") or "",
                from_email=row["email"],
                sender_name=row["sender_name"],
                to_email=str(payload.to_email),
                subject=payload.subject or "SignalSDR Subdomain Deliverability Test",
                body_text=body,
                unsubscribe_url=f"{settings.FRONTEND_URL.rstrip('/')}/unsubscribe/test",
            )
        return {
            "status": "sent",
            "inbox_email": row["email"],
            "to_email": str(payload.to_email),
            "message_id": msg_id,
        }
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Email test send failed: {exc}") from exc


@router.delete("/{inbox_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_inbox(inbox_id: str, auth: AuthContext = Depends(get_current_auth)):
    async with get_db_connection(auth.workspace_id) as conn:
        res = await conn.execute(
            "DELETE FROM email_accounts WHERE id = $1::uuid AND workspace_id = $2::uuid",
            inbox_id,
            auth.workspace_id,
        )
        if res == "DELETE 0":
            raise HTTPException(status_code=404, detail="Inbox not found")
    return None
