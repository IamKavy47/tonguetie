"""Shadow analysis, coach turns, speech, history and opt-in sharing.

Coach turn:  audio|text -> transcribe -> [Qdrant: mistakes + expressions]
             -> Flag Detector -> Roast Coach -> Mongo -> Qdrant write
Shadow:      audio|text -> transcribe -> Flag Detector -> Debugger -> Mongo -> Qdrant write

Qdrant is an enhancement: if it is down, the request still succeeds with
memory_ok=false. Audio is processed in memory and never stored.
"""
import base64
import logging
import secrets
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile

from .. import gemini, limits
from ..agents import debugger, flag_detector, roast_coach
from ..config import MAX_AUDIO_BYTES
from ..db import get_db
from ..deps import current_user, gemini_key
from ..models import Profile, TtsIn
from ..rag import qdrant
from ..security import now

router = APIRouter()
log = logging.getLogger("tonguetie")
MAX_TEXT = {"coach": 1500, "shadow": 8000}


async def _memory(coro, default=None):
    """Run a vector-memory step; return (result, ok). Logs only the error type."""
    try:
        return await coro, True
    except Exception as exc:
        log.warning("vector memory unavailable: %s", type(exc).__name__)
        return default, False


async def _read_input(key: str, audio: UploadFile | None, text: str | None, language: str, mode: str):
    """Typed text wins over audio (it is the user's correction or fallback)."""
    if text and text.strip():
        if len(text) > MAX_TEXT[mode]:
            raise HTTPException(413, f"Keep typed text under {MAX_TEXT[mode]} characters.")
        return text.strip(), []
    if audio is None:
        raise HTTPException(422, "Send a recording or some text.")
    mime = gemini.AUDIO_TYPES.get((audio.content_type or "").split(";")[0].strip().lower())
    if not mime:
        raise HTTPException(415, "Unsupported audio format.")
    data = await audio.read(MAX_AUDIO_BYTES + 1)
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "Recording too large. Keep it shorter.")
    segments = await gemini.transcribe(key, data, mime, language) if data else []
    if not segments:
        raise HTTPException(422, "I couldn't hear any speech. Try again or type it.")
    return " ".join(s.text.strip() for s in segments), [s.model_dump() for s in segments]


def _timestamp(quote: str, segments: list[dict]) -> float | None:
    for seg in segments:
        if flag_detector.locate(quote, seg["text"]):
            return seg["start_seconds"]
    return None


async def _context(key: str, user_id: str, language: str, text: str):
    """Qdrant retrieval: (mistakes, expressions, ok)."""
    async def fetch():
        vector = (await gemini.embed(key, [text[:2000]], query=True))[0]
        relevant = await qdrant.relevant_mistakes(user_id, language, vector)
        frequent = await qdrant.top_mistakes(user_id, language)
        merged = {m["id"]: m for m in relevant + frequent}
        return list(merged.values()), await qdrant.expressions(language, vector)

    result, ok = await _memory(fetch(), ([], []))
    return result[0], result[1], ok


async def _owned_session(db, session_id: str, user_id: str, mode: str) -> dict:
    doc = await db.sessions.find_one({"_id": session_id, "user_id": user_id, "mode": mode})
    if not doc:
        raise HTTPException(404, "Session not found.")
    return doc


@router.post("/sessions/shadow-analyze")
async def shadow_analyze(
    audio: UploadFile | None = File(None),
    transcript: str | None = Form(None),
    session_id: str | None = Form(None),
    user: dict = Depends(current_user),
):
    """Pass session_id with an edited transcript to re-analyse in place."""
    key, uid = gemini_key(user), str(user["_id"])
    profile = user.get("profile") or Profile().model_dump()
    language = profile["target_language"].strip().lower()
    db = await get_db()
    await limits.hit(db, f"shadow:{uid}", 6, 60)
    old = await _owned_session(db, session_id, uid, "shadow") if session_id else None

    text, segments = await _read_input(key, audio, transcript, language, "shadow")
    past, reference, read_ok = await _context(key, uid, language, text)
    if old:  # this session's earlier analysis must not count as "you did this before"
        past = [{**p, "count": p["count"] - (session_id in p["seen"])} for p in past]
        past = [p for p in past if p["count"] > 0]
    flags = await flag_detector.detect(key, text, profile, reference, limit=20)
    card = await debugger.diagnose(key, text, flags, past, profile)

    timing = segments or (old or {}).get("segments", [])
    for f in card["flags"]:
        f["timestamp"] = _timestamp(f["exact_quote"], timing)

    sid = session_id or uuid.uuid4().hex

    async def save():
        if old:
            await qdrant.forget_occurrence(uid, sid)
        await qdrant.record_mistakes(key, uid, language, debugger.memory_items(card["flags"]), sid)

    _, write_ok = await _memory(save())
    for f in card["flags"]:
        f.pop("past_id")

    doc = {"user_id": uid, "mode": "shadow", "language": language, "transcript": text,
           "segments": timing, "scorecard": card, "created_at": (old or {}).get("created_at") or now()}
    await db.sessions.update_one({"_id": sid}, {"$set": doc}, upsert=True)
    return {"session_id": sid, "transcript": text, **card, "memory_ok": read_ok and write_ok}


@router.post("/sessions/coach-turn")
async def coach_turn(
    audio: UploadFile | None = File(None),
    text: str | None = Form(None),
    session_id: str | None = Form(None),
    user: dict = Depends(current_user),
):
    key, uid = gemini_key(user), str(user["_id"])
    profile = user.get("profile") or Profile().model_dump()
    language = profile["target_language"].strip().lower()
    db = await get_db()
    await limits.hit(db, f"coach:{uid}", 20, 60)
    session = await _owned_session(db, session_id, uid, "coach") if session_id else None

    said, _ = await _read_input(key, audio, text, language, "coach")
    mistakes, reference, read_ok = await _context(key, uid, language, said)
    flags = await flag_detector.detect(key, said, profile, reference, limit=4)
    history = (session or {}).get("turns", [])
    reply = await roast_coach.respond(key, name=user["display_name"], profile=profile, text=said,
                                      history=history, flags=flags, mistakes=mistakes, expressions=reference)

    sid, turn_id = session_id or uuid.uuid4().hex, uuid.uuid4().hex
    out_flags = [f.model_dump() for f in flags]
    turn = {"id": turn_id, "text": said, "reply": reply, "flags": out_flags, "at": now()}
    await db.sessions.update_one(
        {"_id": sid},
        {"$push": {"turns": {"$each": [turn], "$slice": -50}},
         "$setOnInsert": {"user_id": uid, "mode": "coach", "language": language, "created_at": now()}},
        upsert=True,
    )
    _, write_ok = await _memory(qdrant.record_mistakes(key, uid, language, debugger.memory_items(out_flags), turn_id))
    return {"session_id": sid, "turn_id": turn_id, "transcript": said, "reply": reply,
            "flags": out_flags, "memory_ok": read_ok and write_ok}


@router.post("/sessions/tts")
async def tts(body: TtsIn, user: dict = Depends(current_user)):
    """Voice a stored coach reply (only the caller's own, so this isn't an open TTS proxy).
    Separate from coach-turn so text and flags appear without waiting for audio."""
    key, uid = gemini_key(user), str(user["_id"])
    db = await get_db()
    await limits.hit(db, f"tts:{uid}", 20, 60)
    session = await _owned_session(db, body.session_id, uid, "coach")
    turn = next((t for t in session["turns"] if t["id"] == body.turn_id), None)
    if not turn:
        raise HTTPException(404, "Turn not found.")
    wav = await gemini.speak(key, turn["reply"], "a teasing friend, dry and playful")
    return {"mime": "audio/wav", "audio": base64.b64encode(wav).decode()}


@router.post("/sessions/{session_id}/share")
async def share(session_id: str, user: dict = Depends(current_user)):
    db = await get_db()
    doc = await _owned_session(db, session_id, str(user["_id"]), "shadow")
    token = doc.get("share_token") or secrets.token_urlsafe(24)
    await db.sessions.update_one({"_id": session_id}, {"$set": {"share_token": token}})
    return {"token": token}


@router.delete("/sessions/{session_id}/share", status_code=204)
async def unshare(session_id: str, user: dict = Depends(current_user)):
    db = await get_db()
    await _owned_session(db, session_id, str(user["_id"]), "shadow")
    await db.sessions.update_one({"_id": session_id}, {"$unset": {"share_token": ""}})
    return Response(status_code=204)


@router.get("/share/{token}")
async def shared_scorecard(token: str):
    """Public, read-only. Exposes score, roast, tip and flags; no transcript or identity."""
    db = await get_db()
    doc = await db.sessions.find_one({"share_token": token})
    if not doc:
        raise HTTPException(404, "This scorecard is no longer shared.")
    return {"language": doc["language"], **doc["scorecard"]}
