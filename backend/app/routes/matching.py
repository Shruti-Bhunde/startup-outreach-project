"""Founder matching and weighted ranking endpoint."""

from typing import Optional
from fastapi import APIRouter, HTTPException, Path as ApiPath, Query, status

from app.config.settings import get_settings
from app.database.connection import (
    DatabaseConnectionError,
    DatabaseQueryError,
    get_db_cursor,
)
from app.models.schemas import (
    CriterionScoresResponse,
    MatchingRankResponse,
    RankedFounderResponse,
)
from app.routes.profiles import _row_to_profile
from app.services.ranking_service import rank_founders_for_profile

router = APIRouter(prefix="/api/matching", tags=["Matching"])


@router.post(
    "/rank/{profile_id}",
    response_model=MatchingRankResponse,
    summary="Rank founders for a candidate profile using weighted TF-IDF cosine similarity",
)
def rank_founders(
    profile_id: int = ApiPath(..., gt=0),
    limit: Optional[int] = Query(default=None, ge=1, le=200, description="Optional max ranked founders to return"),
):
    """Retrieve candidate profile and all founders+startups, score 4 criteria, and return explainable rankings."""
    profile_sql = """
        SELECT
            profile_id, candidate_name, email, phone, resume_file_path,
            skills, education, experience, projects, created_at, updated_at
        FROM user_profiles
        WHERE profile_id = %s
        LIMIT 1
    """
    founders_sql = """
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
            s.description
        FROM founders f
        INNER JOIN startups s ON f.startup_id = s.startup_id
        ORDER BY f.founder_id ASC
    """

    try:
        with get_db_cursor(dictionary=True) as (_, cursor):
            cursor.execute(profile_sql, (profile_id,))
            profile_row = cursor.fetchone()
            if not profile_row:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Candidate profile {profile_id} not found.",
                )
            cursor.execute(founders_sql)
            founder_rows = cursor.fetchall()
    except HTTPException:
        raise
    except (DatabaseConnectionError, DatabaseQueryError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    profile_obj = _row_to_profile(profile_row)
    try:
        ranked = rank_founders_for_profile(profile_obj.model_dump(), founder_rows)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc

    total_evaluated = len(ranked)
    if limit is not None:
        ranked = ranked[:limit]

    formatted_results = [
        RankedFounderResponse(
            rank=idx,
            founder_id=item["founder_id"],
            founder_name=item["founder_name"],
            designation=item["designation"],
            email=item["email"],
            linkedin_url=item["linkedin_url"],
            founder_description=item.get("founder_description"),
            startup_id=item["startup_id"],
            startup_name=item["startup_name"],
            industry=item["industry"],
            criterion_scores=CriterionScoresResponse(**item["criterion_scores"]),
            final_score=item["final_score"],
            score_coverage=item["score_coverage"],
            explanation=item["explanation"],
            missing_info_warnings=item["missing_info_warnings"],
        )
        for idx, item in enumerate(ranked, start=1)
    ]

    cfg = get_settings()
    return MatchingRankResponse(
        profile_id=profile_id,
        candidate_name=profile_obj.candidate_name,
        weights_used=cfg.matching_weights,
        total_founders_evaluated=total_evaluated,
        results=formatted_results,
    )
