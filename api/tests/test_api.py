"""Offline end-to-end tests: MongoDB, Qdrant, Gemini and Gmail are all faked,
so this checks our logic and wiring, not the live services.

    pip install -r requirements-dev.txt && python -m pytest -q
"""
import json
import os
import re
import sys
from types import SimpleNamespace as NS

import pytest
from google.genai import errors
from cryptography.fernet import Fernet

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
os.environ.update(JWT_SECRET="t" * 48, FERNET_KEY=Fernet.generate_key().decode(), MONGODB_URI="mongodb://x")

from fastapi.testclient import TestClient  # noqa: E402
from mongomock_motor import AsyncMongoMockClient  # noqa: E402
from qdrant_client import AsyncQdrantClient  # noqa: E402

import index  # noqa: E402
from app import db, gemini, mailer  # noqa: E402
from app.agents import debugger, flag_detector  # noqa: E402
from app.rag import qdrant  # noqa: E402

SAID = "Um, I am agree with you. Yesterday I go to market."
FAKE_KEY = "fake-key-for-tests-0123456789"
MAIL: list[str] = []


def vector(text: str) -> list[float]:
    out = [0.0] * 768
    for word in re.findall(r"\w+", text.split(": ")[-1].lower()):
        out[hash(word) % 768] += 1
    return out if any(out) else [1.0] + out[1:]


class FakeModels:
    async def get(self, model):
        return NS()

    async def embed_content(self, model, contents, config):
        return NS(embeddings=[NS(values=vector(contents))])

    async def generate_content(self, model, contents, config):
        if config.response_modalities:
            return NS(candidates=[NS(content=NS(parts=[NS(inline_data=NS(data=b"RIFFfake"))]))])
        name = config.response_schema.__name__
        if name == "Transcript":
            body = {"segments": [{"start_seconds": 0.0, "text": "Um, I am agree with you."},
                                 {"start_seconds": 3.5, "text": "Yesterday I go to market."}]}
        elif name == "Flags":
            flag = lambda t, s, q, p: dict(type=t, severity=s, exact_quote=q, pattern=p,
                                          why_it_sounds_wrong="why", natural_fix="fix")
            body = {"flags": [flag("grammar", "red", "i am agree", "agree used with am"),
                              flag("grammar", "red", "I go", "present tense for past events"),
                              flag("tone", "yellow", "never said this", "invented")]}
        elif name == "Diagnosis":
            past = json.loads(contents[0])["past_patterns"]
            match = next((p["id"] for p in past if p["pattern"] == "agree used with am"), None)
            body = {"reviews": [{"index": 0, "keep": True, "past_id": match}], "roast": "Again?", "top_tip": "Tips"}
        else:
            body = {"reply": "Agree, not am agree. What happened at the market?"}
        return NS(text=json.dumps(body))


class FakeClient:
    def __init__(self, **_):
        self.aio = NS(models=FakeModels(), aclose=self._close)

    async def _close(self):
        pass


async def fake_mail(to, subject, body):
    MAIL.append(body)


@pytest.fixture
def api(monkeypatch):
    MAIL.clear()
    mongo, vectors = AsyncMongoMockClient(tz_aware=True), AsyncQdrantClient(":memory:")
    monkeypatch.setattr(db, "_make_client", lambda: mongo)
    monkeypatch.setattr(qdrant, "_make_client", lambda: vectors)
    for module in (db, qdrant):
        monkeypatch.setattr(module, "_client", None)
    monkeypatch.setattr(db, "_indexed", False)
    monkeypatch.setattr(qdrant, "_ready", False)
    monkeypatch.setattr(gemini.genai, "Client", FakeClient)
    monkeypatch.setattr(mailer, "send_mail", fake_mail)
    with TestClient(index.app) as client:
        client.mongo = mongo
        yield client


def code() -> str:
    return re.search(r"code is (\d{6})", MAIL[-1]).group(1)


def signup(api, email="a@example.com", ip="1.1.1.1"):
    head = {"x-real-ip": ip}
    body = {"email": email, "password": "password123", "display_name": "Asha"}
    assert api.post("/api/auth/register", json=body, headers=head).status_code == 200
    res = api.post("/api/auth/verify-otp", headers=head,
                   json={"email": email, "password": "password123", "otp": code()})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['token']}"}


def with_key(api, email="a@example.com"):
    auth = signup(api, email)
    assert api.post("/api/settings/api-key", json={"api_key": FAKE_KEY}, headers=auth).status_code == 200
    return auth


def test_auth_otp_and_reset(api):
    auth = signup(api)
    login = {"email": "A@example.com", "password": "password123"}
    assert api.post("/api/auth/login", json=login).status_code == 200
    api.portal.call(api.mongo.tonguetie.rate.delete_many, {})
    assert api.post("/api/auth/forgot-password", json={"email": "a@example.com"}).status_code == 200
    otp = code()
    wrong = "000000" if otp != "000000" else "111111"
    reset = {"email": "a@example.com", "otp": wrong, "new_password": "newpassword1"}
    assert api.post("/api/auth/reset-password", json=reset).status_code == 400
    assert api.post("/api/auth/reset-password", json={**reset, "otp": otp}).status_code == 200
    assert api.get("/api/settings/profile", headers=auth).status_code == 401  # old JWT revoked


def test_otp_is_locked_after_five_guesses(api):
    api.post("/api/auth/register", json={"email": "b@example.com", "password": "password123", "display_name": "B"})
    otp = code()
    body = {"email": "b@example.com", "password": "password123"}
    wrong = "000000" if otp != "000000" else "111111"
    for _ in range(5):
        assert api.post("/api/auth/verify-otp", json={**body, "otp": wrong}).status_code == 400
    assert api.post("/api/auth/verify-otp", json={**body, "otp": otp}).status_code == 400


def test_key_is_encrypted_and_never_echoed(api):
    auth = with_key(api)
    user = api.portal.call(api.mongo.tonguetie.users.find_one, {})
    assert FAKE_KEY not in str(user)
    assert FAKE_KEY not in api.get("/api/settings/profile", headers=auth).text
    res = api.post("/api/settings/api-key", json={"api_key": "short-secret"}, headers=auth)
    assert res.status_code == 422 and "short-secret" not in res.text


def test_coach_turn_and_tts(api):
    auth = with_key(api)
    res = api.post("/api/sessions/coach-turn", data={"text": SAID}, headers=auth)
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["memory_ok"] and [f["exact_quote"] for f in data["flags"]] == ["I am agree", "I go"]
    audio = api.post("/api/sessions/coach-turn", headers=auth, data={"session_id": data["session_id"]},
                     files={"audio": ("a.webm", b"xx", "audio/webm;codecs=opus")})
    assert audio.status_code == 200, audio.text
    body = {"session_id": data["session_id"], "turn_id": data["turn_id"]}
    assert api.post("/api/sessions/tts", json=body, headers=auth).json()["mime"] == "audio/wav"


def test_shadow_memory_share_and_isolation(api):
    auth = with_key(api)
    upload = {"files": {"audio": ("a.webm", b"xx", "audio/webm")}, "headers": auth}
    first = api.post("/api/sessions/shadow-analyze", **upload).json()
    assert first["memory_ok"] and [f["timestamp"] for f in first["flags"]] == [0.0, 3.5]
    assert not any(f["repeat"] for f in first["flags"])
    second = api.post("/api/sessions/shadow-analyze", **upload).json()
    assert second["flags"][0]["repeat"] and second["flags"][0]["times_before"] == 1

    redo = api.post("/api/sessions/shadow-analyze", headers=auth,
                    data={"transcript": SAID, "session_id": second["session_id"]}).json()
    assert redo["flags"][0]["times_before"] == 1  # re-analysis isn't a new occurrence
    uid = str(api.portal.call(api.mongo.tonguetie.users.find_one, {})["_id"])
    rows = api.portal.call(qdrant.top_mistakes, uid, "english")
    assert len(rows) == 2 and {r["count"] for r in rows} == {2}
    assert api.portal.call(qdrant.top_mistakes, "someone-else", "english") == []

    other = with_key(api, "c@example.com") if api.portal.call(api.mongo.tonguetie.rate.delete_many, {}) else None
    sid = first["session_id"]
    assert api.post(f"/api/sessions/{sid}/share", headers=other).status_code == 404
    token = api.post(f"/api/sessions/{sid}/share", headers=auth).json()["token"]
    public = api.get(f"/api/share/{token}")
    assert public.status_code == 200 and "transcript" not in public.json()
    assert api.delete(f"/api/sessions/{sid}/share", headers=auth).status_code == 204
    assert api.get(f"/api/share/{token}").status_code == 404


def test_qdrant_outage_degrades_gracefully(api, monkeypatch):
    auth = with_key(api)

    async def boom():
        raise ConnectionError

    monkeypatch.setattr(qdrant, "client", boom)
    res = api.post("/api/sessions/coach-turn", data={"text": SAID}, headers=auth)
    assert res.status_code == 200 and res.json()["memory_ok"] is False


def test_quote_matching_and_score():
    assert flag_detector.locate("i dont", "Well, I dont know") == "I dont"
    assert flag_detector.locate("go", "I am going") is None
    assert debugger.score([], "hi") == 100
    assert debugger.score([{"severity": "red"}], "hi") == 84


def test_gemini_reason_is_shown_without_the_key(api, monkeypatch):
    auth = with_key(api)

    async def fail(self, model, contents, config):
        raise errors.APIError(400, {"error": {"status": "INVALID_ARGUMENT",
                                              "message": f"bad field for {FAKE_KEY} AIza{'x' * 35}"}})

    monkeypatch.setattr(FakeModels, "generate_content", fail)
    res = api.post("/api/sessions/coach-turn", data={"text": SAID}, headers=auth)
    assert res.status_code == 502
    assert "INVALID_ARGUMENT" in res.json()["detail"]
    assert FAKE_KEY not in res.text and "AIza" not in res.text


def test_level_changes_coach_instructions(api, monkeypatch):
    auth = with_key(api)
    seen, original = [], FakeModels.generate_content

    async def spy(self, model, contents, config):
        seen.append(config.system_instruction)
        return await original(self, model, contents, config)

    monkeypatch.setattr(FakeModels, "generate_content", spy)
    profile = {"native_language": "English", "target_language": "Japanese", "level": "beginner"}
    assert api.put("/api/settings/profile", json=profile, headers=auth).status_code == 200
    assert api.post("/api/sessions/coach-turn", data={"text": "hi"}, headers=auth).status_code == 200
    assert "total beginner" in seen[0] and "Speak English" in seen[1]
