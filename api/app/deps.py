"""FastAPI dependencies: authenticated user and their decrypted Gemini key."""
import jwt
from bson import ObjectId
from bson.errors import InvalidId
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .db import get_db
from .security import decrypt_key, read_token

bearer = HTTPBearer(auto_error=False)


async def current_user(cred: HTTPAuthorizationCredentials | None = Depends(bearer)) -> dict:
    fail = HTTPException(401, "Please log in again.")
    if cred is None:
        raise fail
    try:
        claims = read_token(cred.credentials)
        oid = ObjectId(claims["sub"])
    except (jwt.PyJWTError, InvalidId, KeyError):
        raise fail from None
    db = await get_db()
    user = await db.users.find_one({"_id": oid})
    if not user or not user.get("verified") or user.get("token_version", 0) != claims.get("ver"):
        raise fail
    return user


def gemini_key(user: dict) -> str:
    key = decrypt_key(user["gemini_key"]) if user.get("gemini_key") else None
    if not key:
        raise HTTPException(409, "Add your Gemini API key in Settings first.")
    return key
