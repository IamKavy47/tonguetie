"""Environment-driven configuration. No secret has a default."""
import os


def env(name: str, default: str | None = None) -> str:
    value = os.environ.get(name) or default
    if value is None:
        raise RuntimeError(f"Missing required environment variable: {name}")
    return value


def gemini_model() -> str:
    return env("GEMINI_MODEL", "gemini-3.8-flash")


def thinking_level() -> str:
    """Gemini 3.8 Flash defaults to "medium", which is slow for these short tasks."""
    return env("GEMINI_THINKING_LEVEL", "low")


def tts_model() -> str:
    return env("GEMINI_TTS_MODEL", "gemini-3.8-flash-lite-tts")


def tts_voice() -> str:
    return env("GEMINI_TTS_VOICE", "Puck")


def embed_model() -> str:
    return env("GEMINI_EMBED_MODEL", "gemini-embedding-2")


EMBED_DIM = 768
MAX_AUDIO_BYTES = 4_000_000  # Vercel's request body cap is 4.5 MB
