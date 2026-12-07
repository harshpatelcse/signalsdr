from __future__ import annotations

import base64
import hashlib
import json
import os
from typing import Any, Dict

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.core.config import get_settings


def _derive_key(raw_key: str) -> bytes:
    """
    Derives a deterministic 32-byte AES-256 key from either:
    - a 32-byte URL-safe/standard base64-encoded key, or
    - an arbitrary secret passphrase via SHA-256.
    """
    raw = raw_key.strip()
    try:
        padded = raw + "=" * (-len(raw) % 4)
        decoded = base64.urlsafe_b64decode(padded.encode("utf-8"))
        if len(decoded) == 32:
            return decoded
    except Exception:
        pass
    try:
        decoded_std = base64.b64decode(raw.encode("utf-8"))
        if len(decoded_std) == 32:
            return decoded_std
    except Exception:
        pass
    return hashlib.sha256(raw.encode("utf-8")).digest()


class CredentialVault:
    """AES-256-GCM authenticated encryption for SMTP/IMAP secrets and BYOK keys."""

    def __init__(self, key_material: str | None = None) -> None:
        settings = get_settings()
        self._key = _derive_key(key_material or settings.CREDENTIAL_ENCRYPTION_KEY)
        self._aesgcm = AESGCM(self._key)

    def encrypt_dict(self, payload: Dict[str, Any]) -> str:
        plaintext = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
        nonce = os.urandom(12)
        ciphertext = self._aesgcm.encrypt(nonce, plaintext, associated_data=None)
        token = base64.urlsafe_b64encode(nonce + ciphertext).decode("utf-8")
        return f"v1:{token}"

    def decrypt_dict(self, encrypted_value: str | None) -> Dict[str, Any]:
        if not encrypted_value:
            return {}
        raw = encrypted_value[3:] if encrypted_value.startswith("v1:") else encrypted_value
        blob = base64.urlsafe_b64decode(raw.encode("utf-8"))
        nonce, ciphertext = blob[:12], blob[12:]
        plaintext = self._aesgcm.decrypt(nonce, ciphertext, associated_data=None)
        return json.loads(plaintext.decode("utf-8"))


def mask_secret(secret: str | None) -> str:
    if not secret:
        return ""
    if len(secret) <= 8:
        return "*" * len(secret)
    return f"{secret[:4]}...{secret[-4:]}"


vault = CredentialVault()
