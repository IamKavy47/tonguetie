"""Gmail SMTP delivery. smtplib blocks, so it runs in a worker thread and is
awaited (serverless functions may freeze after the response, so no fire-and-forget)."""
import asyncio
import smtplib
import ssl
from email.message import EmailMessage

from .config import env


def _send(to: str, subject: str, body: str) -> None:
    msg = EmailMessage()
    msg["From"] = f"TongueTie <{env('GMAIL_USER')}>"
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body)
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, context=ssl.create_default_context(), timeout=15) as smtp:
        smtp.login(env("GMAIL_USER"), env("GMAIL_APP_PASSWORD").replace(" ", ""))
        smtp.send_message(msg)


async def send_mail(to: str, subject: str, body: str) -> None:
    await asyncio.to_thread(_send, to, subject, body)
