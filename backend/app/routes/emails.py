"""Email generation, draft editing, and controlled test-send endpoints."""

from fastapi import APIRouter, HTTPException, Path as ApiPath, status

from app.database.connection import (
    DatabaseConnectionError,
    DatabaseQueryError,
    get_db_cursor,
)
from app.models.schemas import (
    EmailGenerateRequest,
    EmailGenerateResponse,
    EmailUpdateRequest,
    OutreachRecordResponse,
    TestSendRequest,
    TestSendResponse,
)
from app.routes.profiles import _row_to_profile
from app.services.email_generator import generate_personalized_email
from app.services.email_sender import (
    EmailSendConfigError,
    EmailSendDeliveryError,
    send_controlled_test_email,
)

router = APIRouter(prefix="/api/emails", tags=["Emails"])

OUTREACH_SELECT_SQL = """
    SELECT
        o.outreach_id,
        o.profile_id,
        o.founder_id,
        o.email_subject,
        o.email_body,
        o.status,
        o.created_at,
        o.updated_at,
        o.sent_at,
        p.candidate_name,
        p.email AS candidate_email,
        f.founder_name,
        f.designation AS founder_designation,
        f.email AS founder_email,
        s.startup_id,
        s.startup_name
    FROM outreach_records o
    INNER JOIN user_profiles p ON o.profile_id = p.profile_id
    INNER JOIN founders f ON o.founder_id = f.founder_id
    INNER JOIN startups s ON f.startup_id = s.startup_id
"""


def _row_to_outreach(row: dict) -> OutreachRecordResponse:
    return OutreachRecordResponse(
        outreach_id=int(row["outreach_id"]),
        profile_id=int(row["profile_id"]),
        founder_id=row["founder_id"],
        email_subject=row["email_subject"],
        email_body=row["email_body"],
        status=row["status"],
        created_at=row.get("created_at"),
        updated_at=row.get("updated_at"),
        sent_at=row.get("sent_at"),
        candidate_name=(row.get("candidate_name") or "").strip() or None,
        candidate_email=(row.get("candidate_email") or "").strip() or None,
        founder_name=row.get("founder_name"),
        founder_designation=row.get("founder_designation"),
        founder_email=row.get("founder_email"),
        startup_id=row.get("startup_id"),
        startup_name=row.get("startup_name"),
    )


@router.post(
    "/generate",
    response_model=EmailGenerateResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Generate a personalised cold email draft and save it to outreach_records",
)
def generate_email(payload: EmailGenerateRequest):
    """Generate a grounded cold email for (profile_id, founder_id) and persist with status='Draft'."""
    founder_id = payload.founder_id.strip()
    if not founder_id:
        raise HTTPException(status_code=400, detail="founder_id cannot be empty.")

    profile_sql = """
        SELECT
            profile_id, candidate_name, email, phone, resume_file_path,
            skills, education, experience, projects, created_at, updated_at
        FROM user_profiles
        WHERE profile_id = %s
        LIMIT 1
    """
    founder_sql = """
        SELECT
            f.founder_id, f.startup_id, f.founder_name, f.designation, f.linkedin_url, f.email,
            f.description AS founder_description,
            s.startup_name, s.industry, s.description, s.website, s.location, s.hiring_page
        FROM founders f
        INNER JOIN startups s ON f.startup_id = s.startup_id
        WHERE f.founder_id = %s
        LIMIT 1
    """
    insert_sql = """
        INSERT INTO outreach_records (profile_id, founder_id, email_subject, email_body, status)
        VALUES (%s, %s, %s, %s, 'Draft')
    """

    try:
        with get_db_cursor(dictionary=True, commit=True) as (_, cursor):
            cursor.execute(profile_sql, (payload.profile_id,))
            profile_row = cursor.fetchone()
            if not profile_row:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Candidate profile {payload.profile_id} not found.",
                )

            profile_obj = _row_to_profile(profile_row)
            if not profile_obj.candidate_name or not profile_obj.email:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Candidate profile must have candidate_name and email before generating an email.",
                )

            cursor.execute(founder_sql, (founder_id,))
            founder_row = cursor.fetchone()
            if not founder_row:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Founder '{founder_id}' not found.",
                )

            gen_result = generate_personalized_email(
                profile=profile_obj.model_dump(),
                founder=founder_row,
                prefer_ollama=payload.prefer_ollama,
            )

            cursor.execute(
                insert_sql,
                (
                    payload.profile_id,
                    founder_id,
                    gen_result["subject"],
                    gen_result["body"],
                ),
            )
            new_outreach_id = cursor.lastrowid
            cursor.execute(f"{OUTREACH_SELECT_SQL} WHERE o.outreach_id = %s LIMIT 1", (new_outreach_id,))
            saved_row = cursor.fetchone()
    except HTTPException:
        raise
    except (DatabaseConnectionError, DatabaseQueryError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    base = _row_to_outreach(saved_row)
    return EmailGenerateResponse(
        **base.model_dump(),
        generator_used=gen_result["generator_used"],
        founder_email_available=bool(founder_row.get("email")),
        warnings=gen_result["warnings"],
    )


@router.get(
    "/{outreach_id}",
    response_model=OutreachRecordResponse,
    summary="Retrieve a generated email by outreach_id",
)
def get_email(outreach_id: int = ApiPath(..., gt=0)):
    """Retrieve a generated email draft/record."""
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


@router.put(
    "/{outreach_id}",
    response_model=OutreachRecordResponse,
    summary="Edit generated email subject, body, or approval status",
)
def update_email(
    payload: EmailUpdateRequest,
    outreach_id: int = ApiPath(..., gt=0),
):
    """Update email subject, body, or transition between Draft and Approved."""
    updates: list[str] = []
    params: list = []

    if payload.email_subject is not None:
        subj = payload.email_subject.strip()
        if not subj:
            raise HTTPException(status_code=422, detail="email_subject cannot be blank.")
        updates.append("email_subject = %s")
        params.append(subj)

    if payload.email_body is not None:
        body = payload.email_body.strip()
        if not body:
            raise HTTPException(status_code=422, detail="email_body cannot be blank.")
        updates.append("email_body = %s")
        params.append(body)

    if payload.status is not None:
        target_status = payload.status.strip()
        if target_status not in ("Draft", "Approved"):
            raise HTTPException(
                status_code=422,
                detail="Manual status update only allows 'Draft' or 'Approved'. 'Sent'/'Failed' are set by sending.",
            )
        updates.append("status = %s")
        params.append(target_status)

    if not updates:
        raise HTTPException(status_code=400, detail="No fields provided to update.")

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
                    detail="Sent outreach records cannot be edited.",
                )

            cursor.execute(
                f"UPDATE outreach_records SET {', '.join(updates)} WHERE outreach_id = %s",
                tuple(params + [outreach_id]),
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


@router.post(
    "/test-send/{outreach_id}",
    response_model=TestSendResponse,
    summary="Controlled test-mode email send to configured TEST_EMAIL_RECIPIENT only",
)
def test_send_email(
    payload: TestSendRequest,
    outreach_id: int = ApiPath(..., gt=0),
):
    """Send a single outreach record to TEST_EMAIL_RECIPIENT (never to real founders)."""
    try:
        with get_db_cursor(dictionary=True) as (_, cursor):
            cursor.execute(f"{OUTREACH_SELECT_SQL} WHERE o.outreach_id = %s LIMIT 1", (outreach_id,))
            record = cursor.fetchone()
            if not record:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Outreach record {outreach_id} not found.",
                )
            cursor.execute("SELECT email FROM founders WHERE email IS NOT NULL")
            known_emails = {
                str(r["email"]).strip().lower()
                for r in cursor.fetchall()
                if r.get("email")
            }
    except HTTPException:
        raise
    except (DatabaseConnectionError, DatabaseQueryError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    try:
        recipient = send_controlled_test_email(
            subject=record["email_subject"],
            body=record["email_body"],
            founder_email=record.get("founder_email"),
            explicit_test_mode=payload.test_mode,
            known_founder_emails=known_emails,
        )
    except EmailSendConfigError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except EmailSendDeliveryError as exc:
        try:
            with get_db_cursor(dictionary=True, commit=True) as (_, cursor):
                cursor.execute(
                    "UPDATE outreach_records SET status = 'Failed' WHERE outreach_id = %s",
                    (outreach_id,),
                )
        except (DatabaseConnectionError, DatabaseQueryError):
            pass
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    try:
        with get_db_cursor(dictionary=True, commit=True) as (_, cursor):
            cursor.execute(
                """
                UPDATE outreach_records
                SET status = 'Sent', sent_at = CURRENT_TIMESTAMP
                WHERE outreach_id = %s
                """,
                (outreach_id,),
            )
            cursor.execute(
                "SELECT sent_at FROM outreach_records WHERE outreach_id = %s LIMIT 1",
                (outreach_id,),
            )
            sent_row = cursor.fetchone()
    except (DatabaseConnectionError, DatabaseQueryError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    return TestSendResponse(
        outreach_id=outreach_id,
        sent=True,
        status="Sent",
        test_recipient=recipient,
        sent_at=sent_row.get("sent_at") if sent_row else None,
        message=f"Controlled test email delivered to {recipient}.",
    )
