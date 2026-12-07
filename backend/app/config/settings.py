"""Central configuration loaded from environment variables."""

from dataclasses import dataclass, field
import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parents[2]
ENV_PATH = BASE_DIR / ".env"
load_dotenv(dotenv_path=ENV_PATH)

DEFAULT_CORS_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://startup-outreach-project.vercel.app",
]


def _resolve_upload_dir() -> Path:
    raw = os.getenv("UPLOAD_DIR", "uploads").strip() or "uploads"
    candidate = Path(raw)
    return candidate if candidate.is_absolute() else BASE_DIR / candidate


def _parse_cors_origins() -> list[str]:
    raw = os.getenv("CORS_ORIGINS", "").strip()
    if not raw:
        return list(DEFAULT_CORS_ORIGINS)
    origins: list[str] = []
    for item in raw.split(","):
        cleaned = item.strip().rstrip("/")
        if cleaned and cleaned not in origins:
            origins.append(cleaned)
    return origins or list(DEFAULT_CORS_ORIGINS)


@dataclass(frozen=True)
class Settings:
    """Application settings sourced from environment variables."""

    app_name: str = "Indian Startup Cold Emailing Tool API"
    app_version: str = "0.1.0"
    environment: str = field(
        default_factory=lambda: os.getenv("ENVIRONMENT", "development").strip().lower()
    )
    log_level: str = field(
        default_factory=lambda: os.getenv("LOG_LEVEL", "INFO").strip().upper()
    )

    # MySQL / TiDB Cloud configuration
    db_host: str = field(default_factory=lambda: os.getenv("DB_HOST", "localhost"))
    db_port: int = field(default_factory=lambda: int(os.getenv("DB_PORT", "3306")))
    db_user: str = field(default_factory=lambda: os.getenv("DB_USER", ""))
    db_password: str = field(default_factory=lambda: os.getenv("DB_PASSWORD", ""))
    db_name: str = field(default_factory=lambda: os.getenv("DB_NAME", "cold_emailing_tool"))
    db_ssl_mode: str = field(
        default_factory=lambda: os.getenv("DB_SSL_MODE", "").strip().upper()
    )
    db_ssl_ca: str = field(default_factory=lambda: os.getenv("DB_SSL_CA", "").strip())
    db_connect_timeout: int = field(
        default_factory=lambda: int(os.getenv("DB_CONNECT_TIMEOUT", "10"))
    )

    # File upload configuration (used in Stage 2)
    upload_dir: Path = field(default_factory=_resolve_upload_dir)
    max_upload_size_mb: int = field(
        default_factory=lambda: int(os.getenv("MAX_UPLOAD_SIZE_MB", "5"))
    )

    # Fixed weighted scoring configuration (used in Stage 3)
    matching_weights: dict[str, float] = field(
        default_factory=lambda: {
            "industry": 0.35,
            "skills": 0.30,
            "role": 0.20,
            "projects_experience": 0.15,
        }
    )

    # Controlled test email configuration (used in Stage 5)
    email_test_mode: bool = field(
        default_factory=lambda: os.getenv("EMAIL_TEST_MODE", "true").lower() == "true"
    )
    test_email_recipient: str = field(
        default_factory=lambda: os.getenv("TEST_EMAIL_RECIPIENT", "")
    )
    smtp_host: str = field(default_factory=lambda: os.getenv("SMTP_HOST", ""))
    smtp_port: int = field(default_factory=lambda: int(os.getenv("SMTP_PORT", "587")))
    smtp_user: str = field(default_factory=lambda: os.getenv("SMTP_USER", ""))
    smtp_password: str = field(default_factory=lambda: os.getenv("SMTP_PASSWORD", ""))
    smtp_from_email: str = field(default_factory=lambda: os.getenv("SMTP_FROM_EMAIL", ""))

    # Optional Ollama configuration (used in Stage 4)
    ollama_enabled: bool = field(
        default_factory=lambda: os.getenv("OLLAMA_ENABLED", "false").lower() == "true"
    )
    ollama_base_url: str = field(
        default_factory=lambda: os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
    )
    ollama_model: str = field(default_factory=lambda: os.getenv("OLLAMA_MODEL", "llama3.2:3b"))

    # CORS origins for React frontend (local dev + production Vercel URLs)
    cors_origins: list[str] = field(default_factory=_parse_cors_origins)
    cors_origin_regex: str | None = field(
        default_factory=lambda: os.getenv("CORS_ORIGIN_REGEX", "").strip() or None
    )


def get_settings() -> Settings:
    """Return a fresh Settings snapshot reflecting current environment variables."""
    return Settings()


settings = get_settings()
