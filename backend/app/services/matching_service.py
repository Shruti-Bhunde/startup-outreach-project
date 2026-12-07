"""TF-IDF and cosine-similarity matching calculations for candidate-to-founder relevance."""

from typing import Optional
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.utils.text_processing import extract_skills_from_text, normalize_matching_text

# Functional scope cues derived strictly from explicit executive designations in the DB.
# Generic designations like "Co-founder" or "Founder" intentionally have no assumed role scope.
DESIGNATION_SCOPE_TEXT: dict[str, str] = {
    "cto": "chief technology officer software engineering architecture backend frontend infrastructure machine learning ai systems",
    "cpo": "chief product officer product management user experience design software engineering",
    "coo": "chief operating officer operations analytics automation business systems execution",
    "cbo": "chief business officer growth partnerships customer workflows business development",
    "cro": "chief revenue officer sales automation customer operations growth",
    "cfo": "chief financial officer finance fintech analytics compliance",
    "ceo": "chief executive officer technology product engineering startup execution",
    "md": "managing director technology product business operations",
    "head of product": "product management design engineering roadmap",
    "head of learning": "education curriculum learning technology edtech",
}


def compute_tfidf_cosine_scores(query_text: str, corpus_texts: list[str]) -> list[float]:
    """Compute cosine similarity (0-100) between query_text and each text in corpus_texts."""
    norm_query = normalize_matching_text(query_text)
    norm_corpus = [normalize_matching_text(t) for t in corpus_texts]

    if not norm_query or not any(norm_corpus):
        return [0.0 for _ in corpus_texts]

    documents = [norm_query] + norm_corpus
    vectorizer = TfidfVectorizer(
        ngram_range=(1, 2),
        stop_words="english",
        sublinear_tf=True,
    )
    try:
        tfidf_matrix = vectorizer.fit_transform(documents)
    except ValueError:
        return [0.0 for _ in corpus_texts]

    query_vec = tfidf_matrix[0:1]
    corpus_vecs = tfidf_matrix[1:]
    sims = cosine_similarity(query_vec, corpus_vecs)[0]
    return [round(max(0.0, min(100.0, float(score) * 100.0)), 2) for score in sims]


def extract_role_scope_text(designation: Optional[str]) -> Optional[str]:
    """Return functional role scope text only when designation carries explicit functional scope."""
    if not designation or not designation.strip():
        return None
    low = designation.strip().lower()
    matched_scopes: list[str] = []
    for key, desc in DESIGNATION_SCOPE_TEXT.items():
        if key in low.split() or key in low:
            matched_scopes.append(desc)
    if not matched_scopes:
        return None
    return " ".join(matched_scopes)


def compute_weighted_final_score(
    criterion_scores: dict[str, Optional[float]],
    weights: dict[str, float],
) -> tuple[float, float]:
    """
    Compute weighted final score (0-100) and score coverage percentage (0-100).

    Unavailable criteria (score is None) are excluded and remaining weights are renormalized.
    """
    available_weight_sum = 0.0
    weighted_sum = 0.0

    for key, weight in weights.items():
        score = criterion_scores.get(key)
        if score is not None:
            clamped = max(0.0, min(100.0, float(score)))
            weighted_sum += clamped * weight
            available_weight_sum += weight

    if available_weight_sum <= 0.0:
        raise ValueError("Insufficient available information to calculate a weighted score.")

    final_score = round(weighted_sum / available_weight_sum, 2)
    coverage_pct = round(available_weight_sum * 100.0, 2)
    return final_score, coverage_pct


def find_shared_technologies(candidate_skills: list[str], target_text: str) -> list[str]:
    """Identify canonical technologies present in both candidate skills and startup text."""
    if not candidate_skills or not target_text:
        return []
    startup_tech = set(extract_skills_from_text(target_text))
    # Also check normalized token presence for candidate skills directly
    norm_target = normalize_matching_text(target_text)
    shared: list[str] = []
    for skill in candidate_skills:
        norm_skill = normalize_matching_text(skill)
        if skill in startup_tech or (norm_skill and f" {norm_skill} " in f" {norm_target} "):
            if skill not in shared:
                shared.append(skill)
    return shared
