"""Fixed-window rate limiting in MongoDB (works across serverless instances)."""
import time
from datetime import timedelta

from fastapi import HTTPException, Request
from pymongo import ReturnDocument

from .security import now


async def hit(db, key: str, limit: int, window: int) -> None:
    bucket = int(time.time() // window)
    doc = await db.rate.find_one_and_update(
        {"_id": f"{key}:{bucket}"},
        {"$inc": {"n": 1}, "$setOnInsert": {"expires_at": now() + timedelta(seconds=window * 2)}},
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    if doc["n"] > limit:
        raise HTTPException(429, "Too many attempts. Wait a little and try again.")


def client_ip(request: Request) -> str:
    # x-real-ip is set by Vercel's edge; fall back to the socket address locally.
    return request.headers.get("x-real-ip") or (request.client.host if request.client else "unknown")
