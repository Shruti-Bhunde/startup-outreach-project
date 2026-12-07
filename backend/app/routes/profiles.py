"""Candidate profile CV upload and CRUD endpoints."""

import json
import logging
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, File, Form, HTTPException, Path as ApiPath, Query, UploadFile, status

from app.config.settings import get_settings
from app.database.connection import (
    DatabaseConnectionError,
    DatabaseQueryError,
    get_db_cursor,
)
from app.models.schemas import (
    ProfileDeleteResponse,
    ProfileListResponse,
    ProfileResponse,
    ProfileUpdateRequest,
    ProfileUploadResponse,
)
from app.services.cv_parser import CVExtractionError, extract_cv_text
from app.services.profile_extractor import extract_profile_data
from app.utils.validators import (
    FileValidationError,
    build_safe_upload_path,
    is_valid_email,
    validate_file_bytes,
    validate_upload_metadata,
)

router = APIRouter(prefix="/api/profiles", tags=["Profiles"])
logger = logging.getLogger("founderreach.profiles")


def _deserialize_list_field(raw_value: Optional[str]) -> list[str]:
    """Decode JSON-serialized TEXT columns into a list of strings safely."""
    if raw_value is None:
        return []
    stripped = raw_value.strip()
    if not stripped:
        return []
    try:
        parsed = json.loads(stripped)
        if isinstance(parsed, list):
            return [str(item).strip() for item in parsed if str(item).strip()]
    except (json.JSONDecodeError, TypeError):
        pass
    return [line.strip() for line in stripped.splitlines() if line.strip()]


def _serialize_list_field(items: list[str]) -> str:
    """Serialize a list of strings cleanly as JSON for TEXT storage."""
    cleaned = [str(item).strip() for item in items if str(item).strip()]
    return json.dumps(cleaned, ensure_ascii=False)


def _row_to_profile(row: dict) -> ProfileResponse:
    """Map a MySQL user_profiles row into ProfileResponse."""
    name_val = (row.get("candidate_name") or "").strip() or None
    email_val = (row.get("email") or "").strip() or None
    phone_val = (row.get("phone") or "").strip() or None
    return ProfileResponse(
        profile_id=int(row["profile_id"]),
        candidate_name=name_val,
        email=email_val,
        phone=phone_val,
        resume_file_path=row["resume_file_path"],
        skills=_deserialize_list_field(row.get("skills")),
        education=_deserialize_list_field(row.get("education")),
        experience=_deserialize_list_field(row.get("experience")),
        projects=_deserialize_list_field(row.get("projects")),
        created_at=row.get("created_at"),
        updated_at=row.get("updated_at"),
    )


def _safe_delete_uploaded_file(relative_resume_path: str, upload_dir: Path) -> bool:
    """Delete an uploaded CV file only if it resolves cleanly inside upload_dir."""
    if not relative_resume_path:
        return False
    resolved_dir = upload_dir.resolve()
    filename = Path(relative_resume_path).name
    candidate_path = (resolved_dir / filename).resolve()
    if candidate_path.parent != resolved_dir:
        return False
    if candidate_path.is_file():
        candidate_path.unlink()
        return True
    return False


@router.post(
    "/upload",
    response_model=ProfileUploadResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload CV (PDF or DOCX), extract candidate details, and save draft profile",
)
async def upload_cv(
    file: UploadFile = File(...),
    candidate_name: Optional[str] = Form(default=None),
    email: Optional[str] = Form(default=None),
    phone: Optional[str] = Form(default=None),
):
    """Validate and store a PDF/DOCX CV, extract candidate info, and persist to user_profiles."""
    cfg = get_settings()

    try:
        ext = validate_upload_metadata(file.filename, file.content_type)
        content = await file.read()
        validate_file_bytes(content, ext, cfg.max_upload_size_mb)
    except FileValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    finally:
        await file.close()

    safe_name, target_path = build_safe_upload_path(cfg.upload_dir, ext)
    relative_path = f"uploads/{safe_name}"

    try:
        target_path.write_bytes(content)
        raw_text = extract_cv_text(target_path, ext)
    except CVExtractionError as exc:
        _safe_delete_uploaded_file(relative_path, cfg.upload_dir)
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc
    except Exception as exc:
        logger.exception("Unexpected error while processing uploaded CV (ext=%s)", ext)
        _safe_delete_uploaded_file(relative_path, cfg.upload_dir)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to process the uploaded CV file.",
        ) from exc

    extracted = extract_profile_data(raw_text)
    warnings: list[str] = list(extracted["extraction_warnings"])

    final_name = candidate_name.strip() if candidate_name and candidate_name.strip() else extracted["candidate_name"]
    final_email = email.strip() if email and email.strip() else extracted["email"]
    final_phone = phone.strip() if phone and phone.strip() else extracted["phone"]

    if email and email.strip() and not is_valid_email(final_email):
        _safe_delete_uploaded_file(relative_path, cfg.upload_dir)
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Provided email override is not a valid email address.",
        )

    # Note: user_profiles.candidate_name and email are NOT NULL in MySQL.
    # Store '' if extraction missed them so the user can review and complete via PUT /api/profiles/{profile_id}.
    db_name = final_name or ""
    db_email = final_email or ""

    insert_sql = """
        INSERT INTO user_profiles (
            candidate_name,
            email,
            phone,
            resume_file_path,
            skills,
            education,
            experience,
            projects
        )
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
    """
    select_sql = """
        SELECT
            profile_id, candidate_name, email, phone, resume_file_path,
            skills, education, experience, projects, created_at, updated_at
        FROM user_profiles
        WHERE profile_id = %s
        LIMIT 1
    """

    try:
        with get_db_cursor(dictionary=True, commit=True) as (_, cursor):
            cursor.execute(
                insert_sql,
                (
                    db_name,
                    db_email,
                    final_phone,
                    relative_path,
                    _serialize_list_field(extracted["skills"]),
                    _serialize_list_field(extracted["education"]),
                    _serialize_list_field(extracted["experience"]),
                    _serialize_list_field(extracted["projects"]),
                ),
            )
            new_id = cursor.lastrowid
            cursor.execute(select_sql, (new_id,))
            saved_row = cursor.fetchone()
    except (DatabaseConnectionError, DatabaseQueryError) as exc:
        _safe_delete_uploaded_file(relative_path, cfg.upload_dir)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    profile_obj = _row_to_profile(saved_row)
    return ProfileUploadResponse(
        **profile_obj.model_dump(),
        original_filename=Path(file.filename or safe_name).name,
        needs_review=True,
        extraction_warnings=warnings,
    )


@router.get("", response_model=ProfileListResponse, summary="List saved candidate profiles")
def list_profiles():
    """Retrieve all candidate profiles ordered by newest first."""
    query = """
        SELECT
            profile_id, candidate_name, email, phone, resume_file_path,
            skills, education, experience, projects, created_at, updated_at
        FROM user_profiles
        ORDER BY profile_id DESC
    """
    try:
        with get_db_cursor(dictionary=True) as (_, cursor):
            cursor.execute(query)
            rows = cursor.fetchall()
        profiles = [_row_to_profile(row) for row in rows]
        return ProfileListResponse(count=len(profiles), profiles=profiles)
    except (DatabaseConnectionError, DatabaseQueryError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@router.get("/{profile_id}", response_model=ProfileResponse, summary="Get a single candidate profile")
def get_profile(profile_id: int = ApiPath(..., gt=0)):
    """Retrieve a single candidate profile by profile_id."""
    query = """
        SELECT
            profile_id, candidate_name, email, phone, resume_file_path,
            skills, education, experience, projects, created_at, updated_at
        FROM user_profiles
        WHERE profile_id = %s
        LIMIT 1
    """
    try:
        with get_db_cursor(dictionary=True) as (_, cursor):
            cursor.execute(query, (profile_id,))
            row = cursor.fetchone()
    except (DatabaseConnectionError, DatabaseQueryError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Candidate profile {profile_id} not found.",
        )
    return _row_to_profile(row)


@router.put("/{profile_id}", response_model=ProfileResponse, summary="Update candidate profile")
def update_profile(
    payload: ProfileUpdateRequest,
    profile_id: int = ApiPath(..., gt=0),
):
    """Update extracted or reviewed candidate profile fields."""
    select_sql = """
        SELECT
            profile_id, candidate_name, email, phone, resume_file_path,
            skills, education, experience, projects, created_at, updated_at
        FROM user_profiles
        WHERE profile_id = %s
        LIMIT 1
    """
    updates: list[str] = []
    params: list = []

    if payload.candidate_name is not None:
        cleaned_name = payload.candidate_name.strip()
        if not cleaned_name:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="candidate_name cannot be blank.",
            )
        updates.append("candidate_name = %s")
        params.append(cleaned_name)

    if payload.email is not None:
        cleaned_email = payload.email.strip()
        if not is_valid_email(cleaned_email):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="email must be a valid email address.",
            )
        updates.append("email = %s")
        params.append(cleaned_email)

    if payload.phone is not None:
        cleaned_phone = payload.phone.strip() or None
        updates.append("phone = %s")
        params.append(cleaned_phone)

    if payload.skills is not None:
        updates.append("skills = %s")
        params.append(_serialize_list_field(payload.skills))

    if payload.education is not None:
        updates.append("education = %s")
        params.append(_serialize_list_field(payload.education))

    if payload.experience is not None:
        updates.append("experience = %s")
        params.append(_serialize_list_field(payload.experience))

    if payload.projects is not None:
        updates.append("projects = %s")
        params.append(_serialize_list_field(payload.projects))

    if not updates:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No fields provided to update.",
        )

    try:
        with get_db_cursor(dictionary=True, commit=True) as (_, cursor):
            cursor.execute(select_sql, (profile_id,))
            existing = cursor.fetchone()
            if not existing:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Candidate profile {profile_id} not found.",
                )

            update_sql = f"UPDATE user_profiles SET {', '.join(updates)} WHERE profile_id = %s"
            cursor.execute(update_sql, tuple(params + [profile_id]))
            cursor.execute(select_sql, (profile_id,))
            updated_row = cursor.fetchone()
    except HTTPException:
        raise
    except (DatabaseConnectionError, DatabaseQueryError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    return _row_to_profile(updated_row)


@router.delete("/{profile_id}", response_model=ProfileDeleteResponse, summary="Delete candidate profile")
def delete_profile(
    profile_id: int = ApiPath(..., gt=0),
    confirm_delete_outreach: bool = Query(
        default=False,
        description="Must be true to delete a profile that has dependent outreach records.",
    ),
):
    """Safely delete a candidate profile and its uploaded CV without silently deleting outreach records."""
    cfg = get_settings()

    try:
        with get_db_cursor(dictionary=True, commit=True) as (_, cursor):
            cursor.execute(
                "SELECT profile_id, resume_file_path FROM user_profiles WHERE profile_id = %s LIMIT 1",
                (profile_id,),
            )
            existing = cursor.fetchone()
            if not existing:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Candidate profile {profile_id} not found.",
                )

            cursor.execute(
                "SELECT COUNT(*) AS cnt FROM outreach_records WHERE profile_id = %s",
                (profile_id,),
            )
            dep_count = int(cursor.fetchone()["cnt"])

            if dep_count > 0 and not confirm_delete_outreach:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        f"Profile {profile_id} has {dep_count} dependent outreach record(s). "
                        "Pass confirm_delete_outreach=true to delete them explicitly."
                    ),
                )

            if dep_count > 0:
                cursor.execute("DELETE FROM outreach_records WHERE profile_id = %s", (profile_id,))

            cursor.execute("DELETE FROM user_profiles WHERE profile_id = %s", (profile_id,))
    except HTTPException:
        raise
    except (DatabaseConnectionError, DatabaseQueryError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    file_deleted = _safe_delete_uploaded_file(existing["resume_file_path"], cfg.upload_dir)
    return ProfileDeleteResponse(
        deleted=True,
        profile_id=profile_id,
        deleted_outreach_records=dep_count,
        file_deleted=file_deleted,
        message=f"Profile {profile_id} deleted successfully.",
    )
