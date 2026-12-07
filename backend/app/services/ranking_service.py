"""Explainable founder ranking service combining the 4 weighted similarity criteria."""

from typing import Any, Optional

from app.config.settings import get_settings
from app.services.matching_service import (
    compute_tfidf_cosine_scores,
    compute_weighted_final_score,
    extract_role_scope_text,
    find_shared_technologies,
)
from app.utils.text_processing import normalize_matching_text


def _join_list(items: list[str] | None) -> str:
    if not items:
        return ""
    return " ".join(str(x).strip() for x in items if str(x).strip())


def _find_shared_domain_terms(candidate_text: str, startup_text: str) -> list[str]:
    """Return meaningful shared domain keywords (excluding generic stopwords) for explanations."""
    stopwords = {
        "the", "and", "for", "with", "that", "this", "from", "into", "using", "built",
        "building", "platform", "platforms", "systems", "system", "tools", "tool",
        "software", "solutions", "startup", "company", "services", "service",
        "india", "indian", "across", "their", "based", "data", "application", "applications",
    }
    c_tokens = {
        t for t in normalize_matching_text(candidate_text).split()
        if len(t) >= 3 and t not in stopwords
    }
    s_tokens = {
        t for t in normalize_matching_text(startup_text).split()
        if len(t) >= 3 and t not in stopwords
    }
    shared = sorted(c_tokens & s_tokens)
    return shared[:6]


def _build_explanation(
    startup_name: str,
    industry: Optional[str],
    shared_tech: list[str],
    shared_terms: list[str],
    criteria: dict[str, Optional[float]],
    final_score: float,
) -> str:
    """Build a concise, natural-language relevance explanation without raw scores or ML jargon."""
    industry_label = industry.strip() if industry and industry.strip() else None

    if shared_tech and industry_label:
        tech_list = ", ".join(shared_tech[:4])
        return (
            f"{startup_name} operates in {industry_label} and works on areas related to {tech_list}, "
            f"which aligns with your skills and technical background."
        )

    if shared_tech:
        tech_list = ", ".join(shared_tech[:4])
        return (
            f"{startup_name} works on technology areas involving {tech_list}, "
            f"which matches skills in your profile."
        )

    if industry_label and shared_terms:
        topics = ", ".join(shared_terms[:3])
        return (
            f"{startup_name} operates in {industry_label} with a focus on {topics}, "
            f"aligning with your projects and interests."
        )

    if industry_label and criteria.get("industry") is not None and criteria["industry"] > 0:
        return (
            f"{startup_name} works in {industry_label}, which connects with your academic and technical background."
        )

    if shared_terms:
        topics = ", ".join(shared_terms[:3])
        return (
            f"{startup_name}'s work around {topics} aligns with experience and projects in your profile."
        )

    return (
        f"{startup_name} has limited direct overlap with the skills and projects listed in your profile."
    )


def rank_founders_for_profile(
    profile: dict[str, Any],
    founder_rows: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """
    Rank unique founders for a candidate profile using the fixed 35/30/20/15 weighted criteria.
    """
    cfg = get_settings()
    weights = cfg.matching_weights

    # Deduplicate founders by founder_id before scoring
    unique_founders: list[dict[str, Any]] = []
    seen_founder_ids: set[str] = set()
    for row in founder_rows:
        fid = row["founder_id"]
        if fid not in seen_founder_ids:
            seen_founder_ids.add(fid)
            unique_founders.append(row)

    if not unique_founders:
        return []

    skills_list: list[str] = profile.get("skills") or []
    education_list: list[str] = profile.get("education") or []
    experience_list: list[str] = profile.get("experience") or []
    projects_list: list[str] = profile.get("projects") or []

    cand_skills_text = _join_list(skills_list)
    cand_edu_text = _join_list(education_list)
    cand_exp_text = _join_list(experience_list)
    cand_proj_text = _join_list(projects_list)

    cand_industry_query = " ".join(p for p in [cand_edu_text, cand_exp_text, cand_proj_text, cand_skills_text] if p)
    cand_skills_query = cand_skills_text
    cand_role_query = " ".join(p for p in [cand_exp_text, cand_skills_text] if p)
    cand_proj_exp_query = " ".join(p for p in [cand_proj_text, cand_exp_text] if p)

    if not cand_industry_query:
        raise ValueError(
            "Candidate profile has insufficient information (skills, education, experience, or projects) for ranking."
        )

    # Deduplicate startup texts by startup_id for TF-IDF corpus fairness (avoid founder-count IDF bias)
    startup_by_id: dict[str, dict[str, Any]] = {}
    for row in unique_founders:
        sid = row["startup_id"]
        if sid not in startup_by_id:
            startup_by_id[sid] = {
                "industry": row.get("industry") or "",
                "description": row.get("description") or "",
            }

    unique_sids = list(startup_by_id.keys())
    startup_industry_docs = [
        f"{startup_by_id[sid]['industry']} {startup_by_id[sid]['description']}".strip()
        for sid in unique_sids
    ]
    startup_desc_docs = [
        startup_by_id[sid]["description"].strip()
        for sid in unique_sids
    ]

    # A. Industry / Interest similarity per unique startup
    ind_scores_raw = compute_tfidf_cosine_scores(cand_industry_query, startup_industry_docs)
    ind_score_by_sid: dict[str, Optional[float]] = {}
    for sid, doc, score in zip(unique_sids, startup_industry_docs, ind_scores_raw):
        ind_score_by_sid[sid] = score if doc and cand_industry_query else None

    # B. Skills / Technology similarity per unique startup
    skill_scores_raw = compute_tfidf_cosine_scores(cand_skills_query, startup_desc_docs)
    skill_score_by_sid: dict[str, Optional[float]] = {}
    for sid, doc, score in zip(unique_sids, startup_desc_docs, skill_scores_raw):
        skill_score_by_sid[sid] = score if (doc and cand_skills_query) else None

    # D. Projects / Experience similarity per unique startup
    proj_scores_raw = compute_tfidf_cosine_scores(cand_proj_exp_query, startup_industry_docs)
    proj_score_by_sid: dict[str, Optional[float]] = {}
    for sid, doc, score in zip(unique_sids, startup_industry_docs, proj_scores_raw):
        proj_score_by_sid[sid] = score if (doc and cand_proj_exp_query) else None

    # C. Role relevance per founder (only when designation carries explicit functional scope)
    role_docs: list[str] = []
    role_available_flags: list[bool] = []
    for row in unique_founders:
        scope_text = extract_role_scope_text(row.get("designation"))
        if scope_text and cand_role_query:
            founder_desc = (row.get("founder_description") or "").strip()
            desc = (row.get("description") or "").strip()
            role_docs.append(f"{scope_text} {founder_desc} {desc}".strip())
            role_available_flags.append(True)
        else:
            role_docs.append("")
            role_available_flags.append(False)

    role_scores_raw = compute_tfidf_cosine_scores(cand_role_query, role_docs)

    ranked_results: list[dict[str, Any]] = []
    for idx, row in enumerate(unique_founders):
        sid = row["startup_id"]
        ind_score = ind_score_by_sid[sid]
        skills_score = skill_score_by_sid[sid]
        role_score: Optional[float] = role_scores_raw[idx] if role_available_flags[idx] else None
        proj_score = proj_score_by_sid[sid]

        criterion_map = {
            "industry": ind_score,
            "skills": skills_score,
            "role": role_score,
            "projects_experience": proj_score,
        }
        final_score, coverage_pct = compute_weighted_final_score(criterion_map, weights)

        warnings: list[str] = []
        if ind_score is None:
            warnings.append("Industry/interest relevance unavailable due to missing startup industry/description.")
        if skills_score is None:
            warnings.append("Skills/technology relevance unavailable (missing candidate skills or startup description).")
        if role_score is None:
            warnings.append(
                "Role relevance marked unavailable: founder designation lacks specific functional role scope or candidate experience/skills are missing."
            )
        if proj_score is None:
            warnings.append("Projects/experience relevance unavailable (candidate projects and experience are empty).")
        if not row.get("email"):
            warnings.append("Founder public business email is not available in the database.")
        if not row.get("linkedin_url"):
            warnings.append("Founder LinkedIn URL is not available in the database.")

        startup_full_text = f"{row.get('industry') or ''} {row.get('description') or ''}".strip()
        shared_tech = find_shared_technologies(skills_list, row.get("description") or "")
        shared_terms = _find_shared_domain_terms(cand_industry_query, startup_full_text)
        explanation = _build_explanation(
            startup_name=row["startup_name"],
            industry=row.get("industry"),
            shared_tech=shared_tech,
            shared_terms=shared_terms,
            criteria=criterion_map,
            final_score=final_score,
        )

        ranked_results.append({
            "founder_id": row["founder_id"],
            "founder_name": row["founder_name"],
            "designation": row.get("designation"),
            "email": row.get("email"),
            "linkedin_url": row.get("linkedin_url"),
            "founder_description": row.get("founder_description"),
            "startup_id": sid,
            "startup_name": row["startup_name"],
            "industry": row.get("industry"),
            "criterion_scores": {
                "industry_score": ind_score,
                "skills_score": skills_score,
                "role_score": role_score,
                "projects_experience_score": proj_score,
            },
            "final_score": final_score,
            "score_coverage": coverage_pct,
            "explanation": explanation,
            "missing_info_warnings": warnings,
        })

    ranked_results.sort(
        key=lambda item: (-item["final_score"], -item["score_coverage"], item["founder_id"])
    )
    return ranked_results
