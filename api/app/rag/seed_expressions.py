"""One-off: fill the spoken_expressions bank. Safe to re-run (stable ids).

    cd api && python -m app.rag.seed_expressions
Needs QDRANT_URL, QDRANT_API_KEY and GEMINI_SEED_API_KEY in the environment.
"""
import asyncio
import uuid

from qdrant_client import models as qm

from .. import gemini
from ..config import env
from . import qdrant

# language, tone, phrase, meaning
BANK = [
    ("english", "casual", "I'm down.", "Yes, I'd like to join."),
    ("english", "casual", "I'm good, thanks.", "Politely declining an offer."),
    ("english", "casual", "Can you give me a hand?", "Asking for help."),
    ("english", "casual", "No worries.", "It's fine; reply to thanks or sorry."),
    ("english", "casual", "I'm running late.", "I will arrive after the agreed time."),
    ("english", "casual", "That makes sense.", "I understand the reasoning."),
    ("english", "casual", "What have you been up to?", "Catching up with someone."),
    ("english", "slang", "I'm wiped.", "I'm exhausted."),
    ("english", "slang", "That's a bummer.", "That's disappointing."),
    ("english", "polite", "Would you mind taking a look?", "Politely asking for a review."),
    ("english", "professional", "Just following up on this.", "Reminding someone about a pending item."),
    ("english", "professional", "Let's circle back tomorrow.", "Discuss it again later."),
    ("english", "professional", "I see where you're coming from, but...", "Softening disagreement."),
    ("spanish", "casual", "¿Qué tal?", "How's it going?"),
    ("spanish", "casual", "No pasa nada.", "No problem."),
    ("spanish", "slang", "Estoy hecho polvo.", "I'm exhausted (Spain)."),
    ("spanish", "polite", "¿Me echas una mano?", "Can you help me out?"),
    ("french", "casual", "Ça marche.", "Sounds good."),
    ("french", "casual", "T'inquiète.", "Don't worry."),
    ("french", "slang", "Je suis crevé.", "I'm exhausted."),
    ("german", "casual", "Alles klar.", "Got it, all good."),
    ("german", "casual", "Passt schon.", "It's fine."),
    ("hindi", "casual", "कोई बात नहीं।", "No problem."),
    ("hindi", "casual", "और बताओ, क्या चल रहा है?", "So, what's going on?"),
]


async def main() -> None:
    key = env("GEMINI_SEED_API_KEY")
    vectors = await gemini.embed(key, [f"{phrase} — {meaning}" for _, _, phrase, meaning in BANK])
    points = [
        qm.PointStruct(id=str(uuid.uuid5(uuid.NAMESPACE_URL, f"{lang}:{phrase}")), vector=vec,
                       payload={"language": lang, "tone": tone, "phrase": phrase, "meaning": meaning})
        for (lang, tone, phrase, meaning), vec in zip(BANK, vectors)
    ]
    await (await qdrant.client()).upsert(qdrant.EXPRESSIONS, points=points)
    print(f"Seeded {len(points)} expressions.")


if __name__ == "__main__":
    asyncio.run(main())
