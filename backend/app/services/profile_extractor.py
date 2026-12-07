"""Structured candidate profile extraction from raw CV text."""

import re
from typing import Optional

from app.utils.text_processing import clean_text, extract_skills_from_text

EMAIL_PATTERN = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
PHONE_PATTERN = re.compile(
    r"(?<!\d)(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4,5}(?!\d)"
)

SECTION_HEADERS: dict[str, tuple[str, ...]] = {
    "education": (
        "education",
        "academic background",
        "academic qualifications",
        "educational qualifications",
        "qualifications",
    ),
    "experience": (
        "experience",
        "work experience",
        "professional experience",
        "internship experience",
        "internships",
        "employment history",
        "career history",
    ),
    "projects": (
        "projects",
        "academic projects",
        "personal projects",
        "key projects",
        "selected projects",
    ),
    "skills": (
        "skills",
        "technical skills",
        "core competencies",
        "technologies",
        "tech stack",
    ),
    "other": (
        "summary",
        "profile",
        "objective",
        "certifications",
        "certificates",
        "achievements",
        "awards",
        "publications",
        "extracurricular",
        "activities",
        "interests",
        "languages",
        "references",
    ),
}

NAME_IGNORE_TOKENS = {
    "resume",
    "curriculum vitae",
    "cv",
    "profile",
    "summary",
    "contact",
    "linkedin",
    "github",
    "portfolio",
    "email",
    "phone",
    "mobile",
}


def _match_section_heading(line: str) -> Optional[str]:
    """Return canonical section name if line looks like a section header, else None."""
    cleaned = re.sub(r"[:|\-–—•]+$", "", line).strip().lower()
    if not cleaned or len(cleaned) > 45:
        return None
    for section, aliases in SECTION_HEADERS.items():
        if cleaned in aliases:
            return section
    return None


def _extract_candidate_name(lines: list[str]) -> Optional[str]:
    """Heuristically extract candidate name from top non-contact lines."""
    for line in lines[:12]:
        low = line.lower().strip()
        if not line or any(tok in low for tok in NAME_IGNORE_TOKENS):
            continue
        if "@" in line or "http" in low or "www." in low:
            continue
        if re.search(r"\d{4,}", line):
            continue
        if _match_section_heading(line):
            continue
        # Remove common trailing location or punctuation artifacts
        candidate = re.sub(r"^(?:name)\s*:\s*", "", line, flags=re.I)
        candidate = re.sub(r"\s*[|•].*$", "", candidate).strip()
        if not candidate or _match_section_heading(candidate):
            continue
        words = candidate.split()
        if 2 <= len(words) <= 5 and all(re.match(r"^[A-Za-z][A-Za-z'.-]*$", w) for w in words):
            return candidate
    return None


def _extract_email(text: str) -> Optional[str]:
    """Extract first valid email address from CV text."""
    match = EMAIL_PATTERN.search(text)
    return match.group(0) if match else None


def _extract_phone(text: str) -> Optional[str]:
    """Extract first plausible phone number (10-15 digits) from CV text."""
    for match in PHONE_PATTERN.finditer(text):
        raw = match.group(0).strip()
        digits = re.sub(r"\D", "", raw)
        # Avoid matching year ranges like 2022 - 2026
        if 10 <= len(digits) <= 15 and not re.match(r"^(19|20)\d{2}[\s.-]*(19|20)\d{2}$", raw):
            return raw
    return None


def _extract_sections(lines: list[str]) -> dict[str, list[str]]:
    """Split CV lines into education, experience, and projects lists."""
    buckets: dict[str, list[str]] = {
        "education": [],
        "experience": [],
        "projects": [],
    }
    current_section: Optional[str] = None

    for raw_line in lines:
        line = raw_line.strip()
        if not line:
            continue
        matched = _match_section_heading(line)
        if matched is not None:
            current_section = matched if matched in buckets else None
            continue
        if current_section in buckets:
            cleaned_item = re.sub(r"^[•\-\*\u2022]+\s*", "", line).strip()
            if cleaned_item:
                buckets[current_section].append(cleaned_item)

    return buckets


def extract_profile_data(raw_text: str) -> dict:
    """Extract structured candidate fields and warnings from extracted CV text."""
    normalized = clean_text(raw_text)
    lines = [line for line in normalized.split("\n") if line.strip()]

    candidate_name = _extract_candidate_name(lines)
    email = _extract_email(normalized)
    phone = _extract_phone(normalized)
    skills = extract_skills_from_text(normalized)
    sections = _extract_sections(lines)

    warnings: list[str] = []
    if not candidate_name:
        warnings.append(
            "Candidate name could not be extracted automatically; please update it before matching or outreach."
        )
    if not email:
        warnings.append(
            "Candidate email could not be extracted automatically; please provide a valid email before outreach."
        )
    if not phone:
        warnings.append("Phone number was not found in the CV.")
    if not skills:
        warnings.append("No matching skills from the technical vocabulary were detected; please review and add skills.")
    if not sections["education"]:
        warnings.append("Education section could not be clearly identified.")
    if not sections["experience"]:
        warnings.append("Experience/internship section was not found or could not be segmented.")
    if not sections["projects"]:
        warnings.append("Projects section was not found or could not be segmented.")

    return {
        "candidate_name": candidate_name,
        "email": email,
        "phone": phone,
        "skills": skills,
        "education": sections["education"],
        "experience": sections["experience"],
        "projects": sections["projects"],
        "extraction_warnings": warnings,
    }
