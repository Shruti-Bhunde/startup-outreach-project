"""System health and database connectivity endpoints."""

from fastapi import APIRouter, HTTPException, status

from app.config.settings import get_settings
from app.database.connection import (
    DatabaseConnectionError,
    DatabaseQueryError,
    test_db_connection,
)
from app.models.schemas import DbTestResponse, HealthResponse

router = APIRouter(tags=["System"])


@router.get("/", summary="API root")
def read_root():
    """Return service overview and documentation URL."""
    cfg = get_settings()
    return {
        "service": cfg.app_name,
        "version": cfg.app_version,
        "status": "running",
        "docs_url": "/docs",
    }


@router.get("/health", response_model=HealthResponse, summary="Application health check")
def health_check():
    """Return application liveness status."""
    cfg = get_settings()
    return HealthResponse(
        status="ok",
        service=cfg.app_name,
        version=cfg.app_version,
    )


@router.get("/db-test", response_model=DbTestResponse, summary="MySQL connection test")
def db_test():
    """Verify live MySQL connectivity and inspect expected schema tables."""
    try:
        info = test_db_connection()
        return DbTestResponse(
            status="ok" if info["connected"] else "error",
            connected=info["connected"],
            database=info["database"],
            tables=info["tables"],
            record_counts=info["record_counts"],
        )
    except (DatabaseConnectionError, DatabaseQueryError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
