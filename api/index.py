"""TongueTie API entrypoint (Vercel service rooted at /api; public paths keep the /api prefix).

Request flow:
  browser -> /api/* -> this FastAPI app -> routers -> agents -> Gemini / MongoDB / Qdrant
"""
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.gemini import GeminiError
from app.routers import auth, sessions, settings

app = FastAPI(title="TongueTie API", docs_url="/api/docs", openapi_url="/api/openapi.json")


@app.exception_handler(RequestValidationError)
async def validation_handler(_: Request, exc: RequestValidationError):
    """FastAPI's default 422 echoes the submitted input, which could include a
    password or Gemini key. Return only the field names and messages."""
    errors = [f"{'.'.join(str(p) for p in e['loc'][1:])}: {e['msg']}" for e in exc.errors()]
    return JSONResponse({"detail": "; ".join(errors)}, status_code=422)


@app.exception_handler(GeminiError)
async def gemini_handler(_: Request, exc: GeminiError):
    return JSONResponse({"detail": exc.message, "code": exc.code}, status_code=exc.status)


@app.get("/api/health")
async def health():
    return {"ok": True}


app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
app.include_router(settings.router, prefix="/api/settings", tags=["settings"])
app.include_router(sessions.router, prefix="/api", tags=["sessions"])
