from __future__ import annotations

import hashlib
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import get_settings
from app.core.database import get_pool

bearer_scheme = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_access_token(
    user_id: str,
    workspace_id: str,
    email: str,
    expires_delta: Optional[timedelta] = None,
) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    exp = now + (expires_delta or timedelta(minutes=settings.JWT_EXPIRE_MINUTES))
    payload = {
        "sub": user_id,
        "workspace_id": workspace_id,
        "email": email,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    return jwt.encode(payload, settings.APP_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def create_unsubscribe_token(workspace_id: str, campaign_id: str, lead_id: str, email: str) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "purpose": "unsubscribe",
        "workspace_id": workspace_id,
        "campaign_id": campaign_id,
        "lead_id": lead_id,
        "email": email.lower(),
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(days=180)).timestamp()),
    }
    return jwt.encode(payload, settings.APP_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_unsubscribe_token(token: str) -> Dict[str, Any]:
    settings = get_settings()
    try:
        data = jwt.decode(token, settings.APP_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        if data.get("purpose") != "unsubscribe":
            raise HTTPException(status_code=400, detail="Invalid unsubscribe token purpose")
        return data
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=400, detail="Invalid or expired unsubscribe token") from exc


def create_oauth_state_token(workspace_id: str, frontend_url: str, redirect_uri: str) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "purpose": "google_inbox_oauth",
        "workspace_id": workspace_id,
        "frontend_url": frontend_url,
        "redirect_uri": redirect_uri,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=15)).timestamp()),
    }
    return jwt.encode(payload, settings.APP_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_oauth_state_token(token: str) -> Dict[str, Any]:
    settings = get_settings()
    try:
        data = jwt.decode(token, settings.APP_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        if data.get("purpose") != "google_inbox_oauth":
            raise HTTPException(status_code=400, detail="Invalid OAuth state token purpose")
        return data
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=400, detail="Invalid or expired Google OAuth session state") from exc


def password_fingerprint(password_hash: str) -> str:
    """Short hash of the stored bcrypt hash so password-reset tokens become single-use."""
    return hashlib.sha256((password_hash or "").encode("utf-8")).hexdigest()[:16]


def create_password_reset_token(user_id: str, email: str, pw_fp: str) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "purpose": "password_reset",
        "sub": user_id,
        "email": email.lower(),
        "pw_fp": pw_fp,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=15)).timestamp()),
    }
    return jwt.encode(payload, settings.APP_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_password_reset_token(token: str) -> Dict[str, Any]:
    settings = get_settings()
    try:
        data = jwt.decode(token, settings.APP_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        if data.get("purpose") != "password_reset":
            raise HTTPException(status_code=400, detail="Invalid reset token purpose")
        return data
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=400, detail="Invalid or expired password reset link.") from exc


def create_webhook_token(workspace_id: str) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "purpose": "email_events_webhook",
        "workspace_id": workspace_id,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(days=3650)).timestamp()),
    }
    return jwt.encode(payload, settings.APP_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_webhook_token(token: str) -> Dict[str, Any]:
    settings = get_settings()
    try:
        data = jwt.decode(token, settings.APP_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        if data.get("purpose") != "email_events_webhook":
            raise HTTPException(status_code=401, detail="Invalid webhook token purpose")
        return data
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=401, detail="Invalid webhook token") from exc


def decode_auth_token(token: str) -> Dict[str, Any]:
    settings = get_settings()
    # Try primary app JWT first
    try:
        return jwt.decode(token, settings.APP_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
    except jwt.PyJWTError:
        pass

    # Fallback: Supabase JWT if configured
    if settings.SUPABASE_JWT_SECRET:
        try:
            return jwt.decode(
                token,
                settings.SUPABASE_JWT_SECRET,
                algorithms=["HS256"],
                options={"verify_aud": False},
            )
        except jwt.PyJWTError:
            pass

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired authentication token",
        headers={"WWW-Authenticate": "Bearer"},
    )


class AuthContext:
    def __init__(self, user_id: str, workspace_id: str, email: str) -> None:
        self.user_id = user_id
        self.workspace_id = workspace_id
        self.email = email


async def get_current_auth(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> AuthContext:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )

    claims = decode_auth_token(credentials.credentials)
    user_id = str(claims.get("sub") or "")
    email = str(claims.get("email") or "")
    workspace_id = claims.get("workspace_id")

    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid subject claim")

    pool = get_pool()
    async with pool.acquire() as conn:
        if workspace_id:
            row = await conn.fetchrow(
                "SELECT id FROM workspaces WHERE id = $1::uuid AND owner_user_id = $2::uuid",
                workspace_id,
                user_id,
            )
            if row:
                return AuthContext(user_id=user_id, workspace_id=str(row["id"]), email=email)

        # Auto-resolve or provision workspace for authenticated Supabase user
        row = await conn.fetchrow(
            "SELECT id FROM workspaces WHERE owner_user_id = $1::uuid ORDER BY created_at ASC LIMIT 1",
            user_id,
        )
        if row:
            return AuthContext(user_id=user_id, workspace_id=str(row["id"]), email=email)

        created = await conn.fetchrow(
            """
            INSERT INTO workspaces (owner_user_id, name, plan_tier)
            VALUES ($1::uuid, $2, 'FREE')
            RETURNING id
            """,
            user_id,
            f"{email.split('@')[0] if email else 'My'} Workspace",
        )
        return AuthContext(user_id=user_id, workspace_id=str(created["id"]), email=email)
