"""Startup retrieval endpoints."""

from typing import Optional
from fastapi import APIRouter, HTTPException, Query, status

from app.database.connection import (
    DatabaseConnectionError,
    DatabaseQueryError,
    get_db_cursor,
)
from app.models.schemas import StartupIndustriesResponse, StartupListResponse, StartupResponse

router = APIRouter(prefix="/api/startups", tags=["Startups"])


@router.get("", response_model=StartupListResponse, summary="List startups")
def list_startups(
    industry: Optional[str] = Query(default=None, description="Filter by industry (partial match)"),
    location: Optional[str] = Query(default=None, description="Filter by location (partial match)"),
    startup_name: Optional[str] = Query(default=None, description="Filter by startup name (partial match)"),
):
    """Retrieve startups from MySQL with optional industry, location, and name filters."""
    conditions: list[str] = []
    params: list[str] = []

    if industry and industry.strip():
        conditions.append("industry LIKE %s")
        params.append(f"%{industry.strip()}%")
    if location and location.strip():
        conditions.append("location LIKE %s")
        params.append(f"%{location.strip()}%")
    if startup_name and startup_name.strip():
        conditions.append("startup_name LIKE %s")
        params.append(f"%{startup_name.strip()}%")

    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    query = f"""
        SELECT
            startup_id,
            startup_name,
            website,
            location,
            industry,
            description,
            hiring_page
        FROM startups
        {where_clause}
        ORDER BY startup_id ASC
    """

    try:
        with get_db_cursor(dictionary=True) as (_, cursor):
            cursor.execute(query, tuple(params))
            rows = cursor.fetchall()
        items = [StartupResponse(**row) for row in rows]
        return StartupListResponse(count=len(items), startups=items)
    except (DatabaseConnectionError, DatabaseQueryError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@router.get("/industries", response_model=StartupIndustriesResponse, summary="List distinct startup industries")
def list_startup_industries():
    """Retrieve distinct non-empty startup industries ordered alphabetically."""
    query = """
        SELECT DISTINCT industry
        FROM startups
        WHERE industry IS NOT NULL AND TRIM(industry) <> ''
        ORDER BY industry ASC
    """
    try:
        with get_db_cursor(dictionary=True) as (_, cursor):
            cursor.execute(query)
            rows = cursor.fetchall()
        industries = [row["industry"].strip() for row in rows if row.get("industry")]
        return StartupIndustriesResponse(industries=industries)
    except (DatabaseConnectionError, DatabaseQueryError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@router.get("/{startup_id}", response_model=StartupResponse, summary="Get a single startup")
def get_startup(startup_id: str):
    """Retrieve a single startup by startup_id."""
    cleaned_id = startup_id.strip()
    if not cleaned_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="startup_id cannot be empty.",
        )

    query = """
        SELECT
            startup_id,
            startup_name,
            website,
            location,
            industry,
            description,
            hiring_page
        FROM startups
        WHERE startup_id = %s
        LIMIT 1
    """

    try:
        with get_db_cursor(dictionary=True) as (_, cursor):
            cursor.execute(query, (cleaned_id,))
            row = cursor.fetchone()
    except (DatabaseConnectionError, DatabaseQueryError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Startup '{cleaned_id}' not found.",
        )

    return StartupResponse(**row)
