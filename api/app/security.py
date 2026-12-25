"""Password hashing, JWTs, OTP hashing and Fernet encryption of BYOK keys."""
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

import jwt
from cryptography.fernet import Fernet, InvalidToken
from passlib.context import CryptContext

from .config import env

# bcrypt_sha256 avoids bcrypt's silent 72-byte password limit.
_pwd = CryptContext(schemes=["bcrypt_sha256"], deprecated="auto")


def now() -> datetime:
    return datetime.now(timezone.utc)


def hash_password(password: str) -> str:
    return _pwd.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    return _pwd.verify(password, hashed)


def make_token(user_id: str, token_version: int) -> str:
    payload = {"sub": user_id, "ver": token_version, "iat": now(), "exp": now() + timedelta(days=7)}
    return jwt.encode(payload, env("JWT_SECRET"), algorithm="HS256")


def read_token(token: str) -> dict:
    return jwt.decode(token, env("JWT_SECRET"), algorithms=["HS256"], options={"require": ["sub", "exp"]})


def new_otp() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def hash_otp(email: str, purpose: str, code: str) -> str:
    msg = f"{email}:{purpose}:{code}".encode()
    return hmac.new(env("JWT_SECRET").encode(), msg, hashlib.sha256).hexdigest()


def encrypt_key(raw: str) -> str:
    return Fernet(env("FERNET_KEY")).encrypt(raw.encode()).decode()


def decrypt_key(token: str) -> str | None:
    try:
        return Fernet(env("FERNET_KEY")).decrypt(token.encode()).decode()
    except InvalidToken:
        return None
