"""MongoDB (Motor) access.

Collections
  users      account, password hash, token_version, encrypted Gemini key, profile memory
  otps       hashed 6-digit codes; TTL index removes them after expiry
  rate       fixed-window rate-limit counters; TTL index
  sessions   transcripts, flags and debriefs, always queried with user_id
"""
import asyncio

from motor.motor_asyncio import AsyncIOMotorClient

from .config import env

_client = None
_loop = None
_indexed = False


def _make_client():
    return AsyncIOMotorClient(env("MONGODB_URI"), tz_aware=True, serverSelectionTimeoutMS=8000)


async def get_db():
    """Reuse one client per warm instance; rebuild it if the event loop changed."""
    global _client, _loop, _indexed
    loop = asyncio.get_running_loop()
    if _client is None or _loop is not loop:
        _client, _loop = _make_client(), loop
    db = _client[env("MONGODB_DB", "tonguetie")]
    if not _indexed:
        await db.users.create_index("email", unique=True)
        await db.otps.create_index([("email", 1), ("purpose", 1)], unique=True)
        await db.otps.create_index("expires_at", expireAfterSeconds=0)
        await db.rate.create_index("expires_at", expireAfterSeconds=0)
        await db.sessions.create_index([("user_id", 1), ("created_at", -1)])
        await db.sessions.create_index("share_token", unique=True, sparse=True)
        _indexed = True
    return db
