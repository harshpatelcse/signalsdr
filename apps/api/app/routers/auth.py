from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field

from app.core.crypto import mask_secret, vault
from app.core.database import get_pool
from app.core.security import (
    AuthContext,
    create_access_token,
    get_current_auth,
    hash_password,
    verify_password,
)
from app.services.llm_router import get_llm_health_snapshot

router = APIRouter(prefix="/auth", tags=["Auth"])


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: Optional[str] = Field(default=None, max_length=120)
    workspace_name: Optional[str] = Field(default=None, max_length=120)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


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
