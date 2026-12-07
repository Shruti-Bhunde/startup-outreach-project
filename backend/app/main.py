"""FastAPI application entrypoint."""

import logging
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config.settings import get_settings
from app.routes import emails, founders, health, matching, outreach, profiles, startups

cfg = get_settings()

logging.basicConfig(
    level=getattr(logging, cfg.log_level, logging.INFO),
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("founderreach.api")

app = FastAPI(
    title=cfg.app_name,
    version=cfg.app_version,
    description="Backend API for the AI-Powered Cold Emailing Tool for Indian Startups.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=cfg.cors_origins,
    allow_origin_regex=cfg.cors_origin_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    """Log the traceback server-side and return a clean JSON error without stack traces."""
    logger.exception(
        "Unhandled exception while processing %s %s",
        request.method,
        request.url.path,
    )
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected internal server error occurred."},
    )


app.include_router(health.router)
app.include_router(profiles.router)
app.include_router(startups.router)
app.include_router(founders.router)
app.include_router(matching.router)
app.include_router(emails.router)
app.include_router(outreach.router)
