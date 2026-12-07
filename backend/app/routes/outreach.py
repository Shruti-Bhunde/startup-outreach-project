"""Outreach record management and history endpoints."""

from typing import Optional
from fastapi import APIRouter, HTTPException, Path as ApiPath, Query, status

from app.database.connection import (
    DatabaseConnectionError,
    DatabaseQueryError,
    get_db_cursor,
)
from app.models.schemas import (
    OutreachDeleteResponse,
    OutreachListResponse,
    OutreachRecordResponse,
    OutreachStatusUpdateRequest,
)
from app.routes.emails import OUTREACH_SELECT_SQL, _row_to_outreach

router = APIRouter(prefix="/api/outreach", tags=["Outreach"])

ALLOWED_STATUS_TRANSITIONS = {
    "Draft": {"Draft", "Approved"},
    "Approved": {"Draft", "Approved"},
    "Failed": {"Draft", "Approved"},
    "Sent": set(),
}


@router.get("", response_model=OutreachListResponse, summary="List outreach records")
def list_outreach_records(
    status_filter: Optional[str] = Query(default=None, alias="status", description="Filter by status (Draft, Approved, Sent, Failed)"),
    profile_id: Optional[int] = Query(default=None, gt=0),
    founder_id: Optional[str] = Query(default=None),
):
    """List outreach records with optional status, profile_id, and founder_id filters."""
    conditions: list[str] = []
    params: list = []

    if status_filter and status_filter.strip():
        cleaned_status = status_filter.strip()
        if cleaned_status not in ("Draft", "Approved", "Sent", "Failed"):
            raise HTTPException(status_code=422, detail="Invalid status filter.")
        conditions.append("o.status = %s")
        params.append(cleaned_status)
    if profile_id is not None:
        conditions.append("o.profile_id = %s")
        params.append(profile_id)
    if founder_id and founder_id.strip():
        conditions.append("o.founder_id = %s")
        params.append(founder_id.strip())

    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    query = f"""
        {OUTREACH_SELECT_SQL}
        {where_clause}
        ORDER BY o.outreach_id DESC
    """
    try:
        with get_db_cursor(dictionary=True) as (_, cursor):
            cursor.execute(query, tuple(params))
            rows = cursor.fetchall()
        records = [_row_to_outreach(r) for r in rows]
        return OutreachListResponse(count=len(records), records=records)
    except (DatabaseConnectionError, DatabaseQueryError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@router.get(
    "/profile/{profile_id}",
    response_model=OutreachListResponse,
    summary="Retrieve outreach history for a candidate profile",
)
def get_outreach_by_profile(profile_id: int = ApiPath(..., gt=0)):
    """Return all outreach records belonging to a specific candidate profile."""
    try:
        with get_db_cursor(dictionary=True) as (_, cursor):
            cursor.execute(
                "SELECT profile_id FROM user_profiles WHERE profile_id = %s LIMIT 1",
                (profile_id,),
            )
            if not cursor.fetchone():
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Candidate profile {profile_id} not found.",
                )
            cursor.execute(
                f"{OUTREACH_SELECT_SQL} WHERE o.profile_id = %s ORDER BY o.outreach_id DESC",
                (profile_id,),
            )
            rows = cursor.fetchall()
        records = [_row_to_outreach(r) for r in rows]
        return OutreachListResponse(count=len(records), records=records)
    except HTTPException:
        raise
    except (DatabaseConnectionError, DatabaseQueryError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@router.get(
    "/{outreach_id}",
    response_model=OutreachRecordResponse,
    summary="Retrieve a specific outreach record",
)
def get_outreach_record(outreach_id: int = ApiPath(..., gt=0)):
    """Retrieve a single outreach record by outreach_id."""
    try:
        with get_db_cursor(dictionary=True) as (_, cursor):
            cursor.execute(f"{OUTREACH_SELECT_SQL} WHERE o.outreach_id = %s LIMIT 1", (outreach_id,))
            row = cursor.fetchone()
    except (DatabaseConnectionError, DatabaseQueryError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Outreach record {outreach_id} not found.",
        )
    return _row_to_outreach(row)


@router.patch(
    "/{outreach_id}/status",
    response_model=OutreachRecordResponse,
    summary="Update outreach approval status (Draft <-> Approved)",
)
def update_outreach_status(
    payload: OutreachStatusUpdateRequest,
    outreach_id: int = ApiPath(..., gt=0),
):
    """Validate and apply outreach status transitions without allowing manual 'Sent' spoofing."""
    target_status = payload.status.strip()
    if target_status not in ("Draft", "Approved"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Only 'Draft' or 'Approved' status transitions are allowed manually.",
        )

    try:
        with get_db_cursor(dictionary=True, commit=True) as (_, cursor):
            cursor.execute(
                "SELECT outreach_id, status FROM outreach_records WHERE outreach_id = %s LIMIT 1",
                (outreach_id,),
            )
            existing = cursor.fetchone()
            if not existing:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Outreach record {outreach_id} not found.",
                )

            current_status = existing["status"]
            if target_status not in ALLOWED_STATUS_TRANSITIONS.get(current_status, set()):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Cannot transition outreach status from '{current_status}' to '{target_status}'.",
                )

            cursor.execute(
                "UPDATE outreach_records SET status = %s WHERE outreach_id = %s",
                (target_status, outreach_id),
            )
            cursor.execute(f"{OUTREACH_SELECT_SQL} WHERE o.outreach_id = %s LIMIT 1", (outreach_id,))
            updated_row = cursor.fetchone()
    except HTTPException:
        raise
    except (DatabaseConnectionError, DatabaseQueryError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    return _row_to_outreach(updated_row)


@router.delete(
    "/{outreach_id}",
    response_model=OutreachDeleteResponse,
    summary="Delete an unsent outreach draft",
)
def delete_outreach_draft(outreach_id: int = ApiPath(..., gt=0)):
    """Delete a single unsent outreach draft without affecting profiles, founders, or Sent records."""
    try:
        with get_db_cursor(dictionary=True, commit=True) as (_, cursor):
            cursor.execute(
                "SELECT outreach_id, status FROM outreach_records WHERE outreach_id = %s LIMIT 1",
                (outreach_id,),
            )
            existing = cursor.fetchone()
            if not existing:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Outreach record {outreach_id} not found.",
                )
            if existing["status"] == "Sent":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Sent outreach records cannot be deleted.",
                )

            cursor.execute("DELETE FROM outreach_records WHERE outreach_id = %s", (outreach_id,))
    except HTTPException:
        raise
    except (DatabaseConnectionError, DatabaseQueryError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    return OutreachDeleteResponse(
        deleted=True,
        outreach_id=outreach_id,
        message="Draft deleted successfully.",
    )
