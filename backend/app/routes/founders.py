"""Founder retrieval endpoints joined with associated startup details."""

from typing import Optional
from fastapi import APIRouter, HTTPException, Query, status

from app.database.connection import (
    DatabaseConnectionError,
    DatabaseQueryError,
    get_db_cursor,
)
from app.models.schemas import FounderListResponse, FounderResponse

router = APIRouter(prefix="/api/founders", tags=["Founders"])

BASE_FOUNDER_SELECT = """
    SELECT
        f.founder_id,
        f.startup_id,
        f.founder_name,
        f.designation,
        f.linkedin_url,
        f.email,
        f.description AS founder_description,
        s.startup_name,
        s.industry,
        s.description,
        s.website,
        s.location,
        s.hiring_page
    FROM founders f
    INNER JOIN startups s ON f.startup_id = s.startup_id
"""


@router.get("", response_model=FounderListResponse, summary="List founders with startup details")
def list_founders(
    founder_name: Optional[str] = Query(default=None, description="Search by founder name (partial match)"),
    startup_id: Optional[str] = Query(default=None, description="Filter by exact startup_id"),
    startup_name: Optional[str] = Query(default=None, description="Filter by startup name (partial match)"),
    designation: Optional[str] = Query(default=None, description="Filter by designation (partial match)"),
    industry: Optional[str] = Query(default=None, description="Filter by startup industry (partial match)"),
):
    """Retrieve founders joined with their associated startup record."""
    conditions: list[str] = []
    params: list[str] = []

    if founder_name and founder_name.strip():
        conditions.append("f.founder_name LIKE %s")
        params.append(f"%{founder_name.strip()}%")
    if startup_id and startup_id.strip():
        conditions.append("f.startup_id = %s")
        params.append(startup_id.strip())
    if startup_name and startup_name.strip():
        conditions.append("s.startup_name LIKE %s")
        params.append(f"%{startup_name.strip()}%")
    if designation and designation.strip():
        conditions.append("f.designation LIKE %s")
        params.append(f"%{designation.strip()}%")
    if industry and industry.strip():
        conditions.append("s.industry LIKE %s")
        params.append(f"%{industry.strip()}%")

    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    query = f"""
        {BASE_FOUNDER_SELECT}
        {where_clause}
        ORDER BY f.founder_id ASC
    """

    try:
        with get_db_cursor(dictionary=True) as (_, cursor):
            cursor.execute(query, tuple(params))
            rows = cursor.fetchall()
        items = [FounderResponse(**row) for row in rows]
        return FounderListResponse(count=len(items), founders=items)
    except (DatabaseConnectionError, DatabaseQueryError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@router.get("/{founder_id}", response_model=FounderResponse, summary="Get a single founder")
def get_founder(founder_id: str):
    """Retrieve a single founder and their associated startup by founder_id."""
    cleaned_id = founder_id.strip()
    if not cleaned_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="founder_id cannot be empty.",
        )

    query = f"""
        {BASE_FOUNDER_SELECT}
        WHERE f.founder_id = %s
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
            detail=f"Founder '{cleaned_id}' not found.",
        )

    return FounderResponse(**row)
