"""Vector memory in Qdrant Cloud.

Collections (cosine, 768-d Gemini embeddings)
  user_mistakes       one point per recurring pattern per user.
                      payload: user_id, language, pattern, type, example, fix, count, seen[]
  spoken_expressions  shared bank. payload: language, tone, phrase, meaning

Data flow
  write: agents -> flags grouped by pattern -> embed -> nearest point of THIS user
         -> same id / similarity >= SAME: count += 1, else new point
  read:  coach  -> most similar to what was just said + most frequent -> system prompt

Every user_mistakes read or write goes through _owned(), so user_id is always filtered.
Embeddings are made with the user's own Gemini key.
"""
import asyncio
import uuid

from qdrant_client import AsyncQdrantClient
from qdrant_client import models as qm

from .. import gemini
from ..config import EMBED_DIM, env

MISTAKES, EXPRESSIONS = "user_mistakes", "spoken_expressions"
SAME = 0.90  # similarity above which two patterns count as the same habit

_client = None
_loop = None
_ready = False


def _make_client():
    return AsyncQdrantClient(url=env("QDRANT_URL"), api_key=env("QDRANT_API_KEY"), timeout=15)


async def client() -> AsyncQdrantClient:
    """Per-loop client; creates collections and payload indexes on first use."""
    global _client, _loop, _ready
    loop = asyncio.get_running_loop()
    if _client is None or _loop is not loop:
        _client, _loop = _make_client(), loop
    if not _ready:
        for name, fields in ((MISTAKES, ("user_id", "language", "seen")), (EXPRESSIONS, ("language", "tone"))):
            if not await _client.collection_exists(name):
                await _client.create_collection(
                    name, vectors_config=qm.VectorParams(size=EMBED_DIM, distance=qm.Distance.COSINE))
            for field in fields:
                await _client.create_payload_index(name, field, qm.PayloadSchemaType.KEYWORD)
        _ready = True
    return _client


def _match(key: str, value: str) -> qm.FieldCondition:
    return qm.FieldCondition(key=key, match=qm.MatchValue(value=value))


def _owned(user_id: str, *extra) -> qm.Filter:
    if not user_id:
        raise ValueError("user_id is required")
    return qm.Filter(must=[_match("user_id", user_id), *extra])


def _row(point) -> dict:
    return {"id": str(point.id), **point.payload}


async def top_mistakes(user_id: str, language: str, limit: int = 5) -> list[dict]:
    """Most frequent habits (needs no embedding call)."""
    q = await client()
    rows, offset = [], None
    while len(rows) < 500:
        points, offset = await q.scroll(MISTAKES, scroll_filter=_owned(user_id, _match("language", language)),
                                        limit=100, offset=offset, with_payload=True)
        rows += [_row(p) for p in points]
        if offset is None:
            break
    return sorted(rows, key=lambda r: r["count"], reverse=True)[:limit]


async def relevant_mistakes(user_id: str, language: str, vector: list[float], limit: int = 4) -> list[dict]:
    q = await client()
    res = await q.query_points(MISTAKES, query=vector, limit=limit, with_payload=True,
                               query_filter=_owned(user_id, _match("language", language)))
    return [_row(p) for p in res.points]


async def forget_occurrence(user_id: str, key: str) -> None:
    """Undo one session's contribution (used when a transcript is re-analysed)."""
    q = await client()
    points, _ = await q.scroll(MISTAKES, scroll_filter=_owned(user_id, _match("seen", key)),
                               limit=100, with_payload=True)
    for p in points:
        seen = [s for s in p.payload["seen"] if s != key]
        if p.payload["count"] <= 1:
            await q.delete(MISTAKES, points_selector=qm.PointIdsList(points=[p.id]))
        else:
            await q.set_payload(MISTAKES, {"seen": seen, "count": p.payload["count"] - 1}, points=[p.id])


async def record_mistakes(api_key: str, user_id: str, language: str, items: list[dict], key: str) -> None:
    """items: {pattern, type, example, fix, past_id?}. `key` identifies the session or
    turn so that one occurrence is counted once per pattern."""
    if not items:
        return
    q = await client()
    vectors = await gemini.embed(api_key, [i["pattern"] for i in items])
    for item, vector in zip(items, vectors):
        existing = None
        if item.get("past_id"):
            found = await q.retrieve(MISTAKES, ids=[item["past_id"]], with_payload=True)
            existing = next((p for p in found if p.payload.get("user_id") == user_id), None)
        if existing is None:
            res = await q.query_points(MISTAKES, query=vector, limit=1, with_payload=True, score_threshold=SAME,
                                       query_filter=_owned(user_id, _match("language", language)))
            existing = res.points[0] if res.points else None
        fields = {"type": item["type"], "example": item["example"], "fix": item["fix"]}
        if existing:
            seen = existing.payload.get("seen", [])
            if key not in seen:
                await q.set_payload(MISTAKES, {**fields, "seen": (seen + [key])[-50:],
                                               "count": existing.payload["count"] + 1}, points=[existing.id])
        else:
            payload = {**fields, "user_id": user_id, "language": language, "pattern": item["pattern"],
                       "count": 1, "seen": [key]}
            await q.upsert(MISTAKES, points=[qm.PointStruct(id=str(uuid.uuid4()), vector=vector, payload=payload)])


async def expressions(language: str, vector: list[float], tone: str | None = None, limit: int = 4) -> list[dict]:
    q = await client()
    must = [_match("language", language.lower())] + ([_match("tone", tone)] if tone else [])
    res = await q.query_points(EXPRESSIONS, query=vector, limit=limit, with_payload=True,
                               query_filter=qm.Filter(must=must))
    return [p.payload for p in res.points]
