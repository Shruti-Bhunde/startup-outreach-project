"""Stage 3 tests: TF-IDF matching, weighted scoring formula, missing-info handling, and ranking."""

import fitz
from fastapi.testclient import TestClient

from app.config.settings import get_settings
from app.main import app
from app.services.matching_service import (
    compute_tfidf_cosine_scores,
    compute_weighted_final_score,
)
from app.services.ranking_service import rank_founders_for_profile
from app.utils.text_processing import normalize_matching_text

client = TestClient(app)


def test_weighted_scoring_formula_exact():
    weights = get_settings().matching_weights
    assert weights == {
        "industry": 0.35,
        "skills": 0.30,
        "role": 0.20,
        "projects_experience": 0.15,
    }
    score, coverage = compute_weighted_final_score(
        {"industry": 90.0, "skills": 85.0, "role": 75.0, "projects_experience": 80.0},
        weights,
    )
    # (90*0.35) + (85*0.30) + (75*0.20) + (80*0.15) = 31.5 + 25.5 + 15.0 + 12.0 = 84.0
    assert score == 84.0
    assert coverage == 100.0


def test_weighted_scoring_missing_criterion_renormalization():
    weights = get_settings().matching_weights
    # Role unavailable -> remaining 80% renormalized
    score, coverage = compute_weighted_final_score(
        {"industry": 80.0, "skills": 60.0, "role": None, "projects_experience": 40.0},
        weights,
    )
    expected = round((80.0 * 0.35 + 60.0 * 0.30 + 40.0 * 0.15) / 0.80, 2)
    assert score == expected
    assert coverage == 80.0


def test_term_normalization_equivalents():
    norm = normalize_matching_text("Built ML and AI tools in JS with LLMs and K8s")
    assert "machine learning" in norm
    assert "artificial intelligence" in norm
    assert "javascript" in norm
    assert "large language model" in norm
    assert "kubernetes" in norm


def test_tfidf_cosine_prefers_relevant_startup():
    scores = compute_tfidf_cosine_scores(
        "Python Machine Learning AI Agents LLMs",
        [
            "AI agents and large language models automation platform in Python",
            "Dental clinic billing and healthcare insurance",
        ],
    )
    assert scores[0] > scores[1]
    assert 0.0 <= scores[0] <= 100.0
    assert 0.0 <= scores[1] <= 100.0


def test_ranking_prevents_duplicates_and_handles_missing_role_scope():
    profile = {
        "skills": ["Python", "Machine Learning", "LLMs"],
        "education": ["B.Tech Computer Science"],
        "experience": ["AI Engineering Intern building autonomous agents"],
        "projects": ["LLM Agent Orchestrator"],
    }
    founders = [
        {
            "founder_id": "FN_A",
            "startup_id": "ST_AI",
            "founder_name": "Alice",
            "designation": "Co-founder & CTO",
            "email": "alice@example.com",
            "linkedin_url": None,
            "startup_name": "AgentLab",
            "industry": "AI / Machine Learning / AI Agents",
            "description": "Autonomous AI agents and LLM orchestration platform.",
        },
        # Duplicate founder row intentionally passed
        {
            "founder_id": "FN_A",
            "startup_id": "ST_AI",
            "founder_name": "Alice",
            "designation": "Co-founder & CTO",
            "email": "alice@example.com",
            "linkedin_url": None,
            "startup_name": "AgentLab",
            "industry": "AI / Machine Learning / AI Agents",
            "description": "Autonomous AI agents and LLM orchestration platform.",
        },
        {
            "founder_id": "FN_B",
            "startup_id": "ST_HC",
            "founder_name": "Bob",
            "designation": "Co-founder",  # Generic -> role unavailable
            "email": None,
            "linkedin_url": None,
            "startup_name": "MediCare",
            "industry": "HealthTech",
            "description": "Hospital scheduling and insurance workflows.",
        },
    ]
    ranked = rank_founders_for_profile(profile, founders)
    assert len(ranked) == 2
    assert ranked[0]["founder_id"] == "FN_A"
    assert ranked[0]["score_coverage"] == 100.0
    assert ranked[1]["founder_id"] == "FN_B"
    assert ranked[1]["criterion_scores"]["role_score"] is None
    assert ranked[1]["score_coverage"] == 80.0
    assert "AgentLab" in ranked[0]["explanation"]
    explanation_lower = ranked[0]["explanation"].lower()
    assert "/100" not in explanation_lower
    assert "tf-idf" not in explanation_lower
    assert "cosine" not in explanation_lower
    assert "%" not in explanation_lower


def test_matching_rank_endpoint_live_db():
    doc = fitz.open()
    page = doc.new_page()
    for i, line in enumerate([
        "Kavya Sharma",
        "kavya.sharma.test@example.com",
        "Skills",
        "Python, Machine Learning, LLMs, Generative AI, FastAPI",
        "Education",
        "B.Tech Artificial Intelligence",
        "Experience",
        "ML Intern building voice AI agents and observability pipelines",
        "Projects",
        "Autonomous AI agent evaluation framework using Python",
    ]):
        page.insert_text((50, 50 + i * 18), line, fontsize=11)
    pdf_bytes = doc.tobytes()
    doc.close()

    res_up = client.post(
        "/api/profiles/upload",
        files={"file": ("kavya.pdf", pdf_bytes, "application/pdf")},
    )
    assert res_up.status_code == 201
    profile_id = res_up.json()["profile_id"]

    try:
        res_rank = client.post(f"/api/matching/rank/{profile_id}", params={"limit": 15})
        assert res_rank.status_code == 200
        body = res_rank.json()
        assert body["total_founders_evaluated"] == 82
        assert len(body["results"]) == 15

        scores = [r["final_score"] for r in body["results"]]
        assert scores == sorted(scores, reverse=True)
        # Top AI candidate should rank AI/DevTools startups near top
        top_industries = {r["industry"] for r in body["results"][:5]}
        assert "AI / Machine Learning / AI Agents" in top_industries

        # Missing profile returns 404
        assert client.post("/api/matching/rank/999999").status_code == 404
    finally:
        client.delete(f"/api/profiles/{profile_id}")
