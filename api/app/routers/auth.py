"""Registration, OTP verification, login and password reset.

register -> pending user + hashed OTP (10 min TTL) -> Gmail -> verify-otp (code + password) -> JWT
Requiring the password at verification stops someone who re-registers your
e-mail from getting their password activated with your code.
"""
from datetime import timedelta

from fastapi import APIRouter, HTTPException, Request
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from .. import limits, mailer
from ..db import get_db
from ..models import EmailIn, LoginIn, Profile, RegisterIn, ResetIn, VerifyIn
from ..security import hash_otp, hash_password, make_token, new_otp, now, verify_password

router = APIRouter()
CHECK_MAIL = {"message": "If that address can receive one, an e-mail is on its way."}


async def _mail(email: str, subject: str, body: str) -> None:
    try:
        await mailer.send_mail(email, subject, body)
    except Exception:
        raise HTTPException(502, "We couldn't send the e-mail. Try again in a minute.") from None


async def _limit_mail(db, request: Request, email: str) -> None:
    await limits.hit(db, f"mail-min:{email}", 1, 60)
    await limits.hit(db, f"mail-hour:{email}", 5, 3600)
    await limits.hit(db, f"mail-ip:{limits.client_ip(request)}", 20, 3600)


async def _send_otp(db, email: str, purpose: str) -> None:
    code = new_otp()
    await db.otps.update_one(
        {"email": email, "purpose": purpose},
        {"$set": {"hash": hash_otp(email, purpose, code), "attempts": 0,
                  "expires_at": now() + timedelta(minutes=10)}},
        upsert=True,
    )
    await _mail(email, f"Your TongueTie code: {code}",
                f"Your code is {code}. It expires in 10 minutes.\n\nDidn't ask for it? Ignore this e-mail.")


async def _check_otp(db, email: str, purpose: str, code: str) -> None:
    """Count the attempt atomically, then compare. Max 5 guesses per code."""
    bad = HTTPException(400, "Wrong or expired code.")
    doc = await db.otps.find_one_and_update(
        {"email": email, "purpose": purpose, "attempts": {"$lt": 5}},
        {"$inc": {"attempts": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if not doc or doc["expires_at"] < now() or doc["hash"] != hash_otp(email, purpose, code):
        raise bad


@router.post("/register")
async def register(body: RegisterIn, request: Request):
    db = await get_db()
    await _limit_mail(db, request, body.email)
    existing = await db.users.find_one({"email": body.email})
    if existing and existing.get("verified"):
        await _mail(body.email, "You already have a TongueTie account",
                    "Someone tried to register with your address. Log in, or use 'Forgot password'.")
        return CHECK_MAIL
    fields = {"password": hash_password(body.password.get_secret_value()),
              "display_name": body.display_name.strip(), "verified": False}
    try:
        await db.users.update_one(
            {"email": body.email, "verified": False},
            {"$set": fields, "$setOnInsert": {"profile": Profile().model_dump(), "token_version": 0,
                                              "created_at": now()}},
            upsert=True,
        )
    except DuplicateKeyError:
        return CHECK_MAIL
    await _send_otp(db, body.email, "verify")
    return CHECK_MAIL


@router.post("/verify-otp")
async def verify_otp(body: VerifyIn, request: Request):
    db = await get_db()
    await limits.hit(db, f"verify:{limits.client_ip(request)}", 30, 900)
    await _check_otp(db, body.email, "verify", body.otp)
    user = await db.users.find_one({"email": body.email})
    if not user or not verify_password(body.password.get_secret_value(), user["password"]):
        raise HTTPException(400, "Password doesn't match this registration. Register again.")
    await db.users.update_one({"_id": user["_id"]}, {"$set": {"verified": True}})
    await db.otps.delete_one({"email": body.email, "purpose": "verify"})
    return {"token": make_token(str(user["_id"]), user["token_version"])}


@router.post("/login")
async def login(body: LoginIn, request: Request):
    db = await get_db()
    await limits.hit(db, f"login:{body.email}", 10, 900)
    await limits.hit(db, f"login-ip:{limits.client_ip(request)}", 50, 900)
    user = await db.users.find_one({"email": body.email, "verified": True})
    if not user or not verify_password(body.password.get_secret_value(), user["password"]):
        raise HTTPException(401, "Wrong e-mail or password.")
    return {"token": make_token(str(user["_id"]), user["token_version"])}


@router.post("/forgot-password")
async def forgot_password(body: EmailIn, request: Request):
    db = await get_db()
    await _limit_mail(db, request, body.email)
    if await db.users.find_one({"email": body.email, "verified": True}):
        await _send_otp(db, body.email, "reset")
    return CHECK_MAIL


@router.post("/reset-password")
async def reset_password(body: ResetIn, request: Request):
    db = await get_db()
    await limits.hit(db, f"reset:{limits.client_ip(request)}", 30, 900)
    await _check_otp(db, body.email, "reset", body.otp)
    await db.users.update_one(
        {"email": body.email},
        {"$set": {"password": hash_password(body.new_password.get_secret_value())},
         "$inc": {"token_version": 1}},  # logs out every existing session
    )
    await db.otps.delete_one({"email": body.email, "purpose": "reset"})
    return {"message": "Password updated. You can log in now."}
