"""BYOK key storage and structured profile memory."""
from fastapi import APIRouter, Depends

from .. import gemini, limits
from ..db import get_db
from ..deps import current_user
from ..models import ApiKeyIn, Profile
from ..security import encrypt_key

router = APIRouter()


@router.post("/api-key")
async def save_api_key(body: ApiKeyIn, user: dict = Depends(current_user)):
    """Ping Gemini with the key, then store only the Fernet ciphertext."""
    db = await get_db()
    await limits.hit(db, f"key:{user['_id']}", 10, 600)
    raw = body.api_key.get_secret_value().strip()
    await gemini.ping(raw)
    await db.users.update_one({"_id": user["_id"]}, {"$set": {"gemini_key": encrypt_key(raw)}})
    return {"has_api_key": True}


@router.delete("/api-key")
async def delete_api_key(user: dict = Depends(current_user)):
    db = await get_db()
    await db.users.update_one({"_id": user["_id"]}, {"$unset": {"gemini_key": ""}})
    return {"has_api_key": False}


def _view(user: dict, profile: dict) -> dict:
    return {"display_name": user["display_name"], "email": user["email"],
            "has_api_key": bool(user.get("gemini_key")), "profile": profile}


@router.get("/profile")
async def get_profile(user: dict = Depends(current_user)):
    return _view(user, user.get("profile") or Profile().model_dump())


@router.put("/profile")
async def put_profile(body: Profile, user: dict = Depends(current_user)):
    db = await get_db()
    await db.users.update_one({"_id": user["_id"]}, {"$set": {"profile": body.model_dump()}})
    return _view(user, body.model_dump())
