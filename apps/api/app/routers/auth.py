from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field

from app.core.config import get_settings
from app.core.crypto import mask_secret, vault
from app.core.database import get_pool
from app.core.security import (
    AuthContext,
    create_access_token,
    create_password_reset_token,
    decode_password_reset_token,
    get_current_auth,
    hash_password,
    password_fingerprint,
    verify_password,
)
from app.services.llm_router import get_llm_health_snapshot
from app.services.mailer import send_gmail_api_email, send_smtp_email

router = APIRouter(prefix="/auth", tags=["Auth"])


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: Optional[str] = Field(default=None, max_length=120)
    workspace_name: Optional[str] = Field(default=None, max_length=120)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UpdateProfileRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, max_length=120)
    workspace_name: Optional[str] = Field(default=None, max_length=120)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=10, max_length=2000)
    new_password: str = Field(min_length=8, max_length=128)


@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest):
    pool = get_pool()
    email_l = payload.email.strip().lower()
    pw_hash = hash_password(payload.password)

    async with pool.acquire() as conn:
        existing = await conn.fetchval("SELECT id FROM users WHERE lower(email) = $1", email_l)
        if existing:
            raise HTTPException(status_code=409, detail="An account with this email already exists.")

        async with conn.transaction():
            user = await conn.fetchrow(
                """
                INSERT INTO users (email, password_hash, full_name)
                VALUES ($1, $2, $3)
                RETURNING id, email, full_name, created_at
                """,
                email_l,
                pw_hash,
                payload.full_name or email_l.split("@")[0],
            )
            ws_name = (payload.workspace_name or "").strip() or f"{(payload.full_name or email_l.split('@')[0])}'s Workspace"
            ws = await conn.fetchrow(
                """
                INSERT INTO workspaces (owner_user_id, name, plan_tier)
                VALUES ($1::uuid, $2, 'FREE')
                RETURNING id, name, plan_tier, created_at
                """,
                str(user["id"]),
                ws_name,
            )

    token = create_access_token(user_id=str(user["id"]), workspace_id=str(ws["id"]), email=email_l)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": str(user["id"]),
            "email": user["email"],
            "full_name": user["full_name"],
        },
        "workspace": {
            "id": str(ws["id"]),
            "name": ws["name"],
            "plan_tier": ws["plan_tier"],
        },
    }


@router.post("/login")
async def login(payload: LoginRequest):
    pool = get_pool()
    email_l = payload.email.strip().lower()

    async with pool.acquire() as conn:
        user = await conn.fetchrow(
            "SELECT id, email, password_hash, full_name FROM users WHERE lower(email) = $1",
            email_l,
        )
        if not user or not verify_password(payload.password, user["password_hash"]):
            raise HTTPException(status_code=401, detail="Invalid email or password.")

        ws = await conn.fetchrow(
            "SELECT id, name, plan_tier FROM workspaces WHERE owner_user_id = $1::uuid ORDER BY created_at ASC LIMIT 1",
            str(user["id"]),
        )
        if not ws:
            ws = await conn.fetchrow(
                """
                INSERT INTO workspaces (owner_user_id, name, plan_tier)
                VALUES ($1::uuid, $2, 'FREE')
                RETURNING id, name, plan_tier
                """,
                str(user["id"]),
                f"{email_l.split('@')[0]}'s Workspace",
            )

    token = create_access_token(user_id=str(user["id"]), workspace_id=str(ws["id"]), email=email_l)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": str(user["id"]),
            "email": user["email"],
            "full_name": user["full_name"],
        },
        "workspace": {
            "id": str(ws["id"]),
            "name": ws["name"],
            "plan_tier": ws["plan_tier"],
        },
    }


@router.get("/me")
async def get_me(auth: AuthContext = Depends(get_current_auth)):
    pool = get_pool()
    async with pool.acquire() as conn:
        ws = await conn.fetchrow(
            "SELECT id, name, plan_tier, byok_keys_encrypted, created_at FROM workspaces WHERE id = $1::uuid",
            auth.workspace_id,
        )
        user = await conn.fetchrow(
            "SELECT id, email, full_name FROM users WHERE id = $1::uuid",
            auth.user_id,
        )

    byok_decrypted = vault.decrypt_dict(ws["byok_keys_encrypted"]) if ws and ws["byok_keys_encrypted"] else {}
    masked_keys = {k: mask_secret(v) for k, v in byok_decrypted.items() if v}
    llm_health = await get_llm_health_snapshot(byok_decrypted)

    return {
        "user": {
            "id": auth.user_id,
            "email": user["email"] if user else auth.email,
            "full_name": user["full_name"] if user else auth.email.split("@")[0],
        },
        "workspace": {
            "id": str(ws["id"]),
            "name": ws["name"],
            "plan_tier": ws["plan_tier"],
            "byok_configured": list(masked_keys.keys()),
            "byok_masked": masked_keys,
        },
        "llm_health": llm_health,
    }


@router.patch("/profile")
async def update_profile(payload: UpdateProfileRequest, auth: AuthContext = Depends(get_current_auth)):
    pool = get_pool()
    async with pool.acquire() as conn:
        if payload.full_name is not None and payload.full_name.strip():
            await conn.execute(
                "UPDATE users SET full_name = $2 WHERE id = $1::uuid",
                auth.user_id,
                payload.full_name.strip(),
            )
        if payload.workspace_name is not None and payload.workspace_name.strip():
            await conn.execute(
                "UPDATE workspaces SET name = $2 WHERE id = $1::uuid AND owner_user_id = $3::uuid",
                auth.workspace_id,
                payload.workspace_name.strip(),
                auth.user_id,
            )
        user = await conn.fetchrow("SELECT id, email, full_name FROM users WHERE id = $1::uuid", auth.user_id)
        ws = await conn.fetchrow("SELECT id, name, plan_tier FROM workspaces WHERE id = $1::uuid", auth.workspace_id)
    return {
        "user": {"id": str(user["id"]), "email": user["email"], "full_name": user["full_name"]},
        "workspace": {"id": str(ws["id"]), "name": ws["name"], "plan_tier": ws["plan_tier"]},
    }


@router.post("/change-password")
async def change_password(payload: ChangePasswordRequest, auth: AuthContext = Depends(get_current_auth)):
    pool = get_pool()
    async with pool.acquire() as conn:
        user = await conn.fetchrow("SELECT id, password_hash FROM users WHERE id = $1::uuid", auth.user_id)
        if not user or not verify_password(payload.current_password, user["password_hash"]):
            raise HTTPException(status_code=400, detail="Current password is incorrect.")
        await conn.execute(
            "UPDATE users SET password_hash = $2 WHERE id = $1::uuid",
            auth.user_id,
            hash_password(payload.new_password),
        )
    return {"status": "updated", "message": "Password changed cleanly."}


@router.post("/forgot-password")
async def forgot_password(payload: ForgotPasswordRequest):
    """
    Issues a signed 15-minute single-use password reset link when an account exists and either
    system transactional SMTP or the user's connected outbound inbox is available to deliver it.
    Always returns uniform 200 JSON to prevent email enumeration.
    """
    cfg = get_settings()
    pool = get_pool()
    email_l = payload.email.strip().lower()
    uniform_msg = "If an account exists and a mail relay is configured, reset instructions have been sent."

    async with pool.acquire() as conn:
        user = await conn.fetchrow(
            "SELECT id, email, password_hash, full_name FROM users WHERE lower(email) = $1",
            email_l,
        )
        if not user:
            return {"status": "ok", "dispatched": False, "message": uniform_msg}

        reset_token = create_password_reset_token(
            user_id=str(user["id"]),
            email=email_l,
            pw_fp=password_fingerprint(user["password_hash"]),
        )
        reset_url = f"{cfg.FRONTEND_URL.rstrip('/')}/reset-password?token={reset_token}"
        subject = "Reset your SignalSDR password"
        body = (
            f"Hi {user['full_name'] or 'there'},\n\n"
            f"Use the link below within 15 minutes to reset your SignalSDR password:\n"
            f"{reset_url}\n\n"
            "If you did not request this, you can safely ignore this email."
        )

        # Prefer workspace's active connected mailbox; fall back to optional SYSTEM_SMTP_*
        inbox = await conn.fetchrow(
            """
            SELECT ea.id, ea.email, ea.sender_name, ea.smtp_host, ea.smtp_port, ea.credentials_encrypted
            FROM email_accounts ea
            JOIN workspaces w ON w.id = ea.workspace_id
            WHERE w.owner_user_id = $1::uuid AND ea.health_status = 'ACTIVE'
            ORDER BY ea.created_at ASC
            LIMIT 1
            """,
            str(user["id"]),
        )

    try:
        if inbox:
            creds = vault.decrypt_dict(inbox["credentials_encrypted"])
            if creds.get("auth_type") == "google_oauth2":
                _, updated = await send_gmail_api_email(
                    creds=creds,
                    client_id=cfg.GOOGLE_CLIENT_ID,
                    client_secret=cfg.GOOGLE_CLIENT_SECRET,
                    from_email=inbox["email"],
                    sender_name=inbox["sender_name"] or "SignalSDR",
                    to_email=email_l,
                    subject=subject,
                    body_text=body,
                    include_unsubscribe_footer=False,
                )
                async with pool.acquire() as conn:
                    await conn.execute(
                        "UPDATE email_accounts SET credentials_encrypted = $2 WHERE id = $1::uuid",
                        str(inbox["id"]),
                        vault.encrypt_dict(updated),
                    )
                return {"status": "ok", "dispatched": True, "message": uniform_msg}

            smtp_user = creds.get("smtp_user") or creds.get("username") or inbox["email"]
            smtp_pass = creds.get("smtp_pass") or creds.get("password") or ""
            if smtp_pass:
                await send_smtp_email(
                    smtp_host=inbox["smtp_host"],
                    smtp_port=int(inbox["smtp_port"] or 587),
                    username=smtp_user,
                    password=smtp_pass,
                    from_email=inbox["email"],
                    sender_name=inbox["sender_name"] or "SignalSDR",
                    to_email=email_l,
                    subject=subject,
                    body_text=body,
                    include_unsubscribe_footer=False,
                )
                return {"status": "ok", "dispatched": True, "message": uniform_msg}

        if cfg.SYSTEM_SMTP_HOST and cfg.SYSTEM_SMTP_USER and cfg.SYSTEM_SMTP_PASSWORD:
            await send_smtp_email(
                smtp_host=cfg.SYSTEM_SMTP_HOST,
                smtp_port=int(cfg.SYSTEM_SMTP_PORT or 587),
                username=cfg.SYSTEM_SMTP_USER,
                password=cfg.SYSTEM_SMTP_PASSWORD,
                from_email=cfg.SYSTEM_FROM_EMAIL or cfg.SYSTEM_SMTP_USER,
                sender_name="SignalSDR Security",
                to_email=email_l,
                subject=subject,
                body_text=body,
                include_unsubscribe_footer=False,
            )
            return {"status": "ok", "dispatched": True, "message": uniform_msg}
    except Exception:
        return {"status": "ok", "dispatched": False, "message": uniform_msg}

    return {"status": "ok", "dispatched": False, "message": uniform_msg}


@router.post("/reset-password")
async def reset_password(payload: ResetPasswordRequest):
    claims = decode_password_reset_token(payload.token)
    user_id = str(claims.get("sub") or "")
    email_l = str(claims.get("email") or "").lower()
    pw_fp = str(claims.get("pw_fp") or "")

    pool = get_pool()
    async with pool.acquire() as conn:
        user = await conn.fetchrow(
            "SELECT id, email, password_hash FROM users WHERE id = $1::uuid AND lower(email) = $2",
            user_id,
            email_l,
        )
        if not user or password_fingerprint(user["password_hash"]) != pw_fp:
            raise HTTPException(status_code=400, detail="Reset link has already been used or is invalid.")
        await conn.execute(
            "UPDATE users SET password_hash = $2 WHERE id = $1::uuid",
            str(user["id"]),
            hash_password(payload.new_password),
        )
    return {"status": "reset", "message": "Password reset successfully. You can now sign in."}
