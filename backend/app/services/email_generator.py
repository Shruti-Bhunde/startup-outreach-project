"""Personalised cold email generation using Python templates with optional local Ollama support."""

import json
import re
from typing import Any, Optional
import httpx

from app.config.settings import get_settings
from app.services.matching_service import find_shared_technologies


def _first_name(full_name: str) -> str:
    parts = (full_name or "").strip().split()
    return parts[0] if parts else "there"


def _summarize_startup_focus(description: Optional[str], industry: Optional[str]) -> str:
    """Create a concise, factual summary phrase from the startup's actual description/industry."""
    if description and description.strip():
        clean_desc = re.sub(r"\s+", " ", description.strip()).rstrip(".")
        if len(clean_desc) > 160:
            clean_desc = clean_desc[:157].rsplit(" ", 1)[0] + "..."
        return clean_desc[0].lower() + clean_desc[1:] if len(clean_desc) > 1 else clean_desc
    if industry and industry.strip():
        return f"building products in {industry.strip()}"
    return "your engineering and product work"


def _pick_relevant_skills(skills: list[str], startup_text: str) -> list[str]:
    """Prefer skills overlapping with the startup description, then fall back to candidate's top skills."""
    if not skills:
        return []
    shared = find_shared_technologies(skills, startup_text)
    selected = list(shared)
    for skill in skills:
        if skill not in selected:
            selected.append(skill)
        if len(selected) >= 5:
            break
    return selected[:5]


def _pick_relevant_item(items: list[str], startup_text: str) -> Optional[str]:
    """Select the project or experience entry with highest token overlap against startup text."""
    if not items:
        return None
    startup_tokens = set(re.findall(r"[a-z0-9]+", startup_text.lower()))
    best_item = items[0]
    best_overlap = -1
    for item in items:
        tokens = set(re.findall(r"[a-z0-9]+", item.lower()))
        overlap = len(tokens & startup_tokens)
        if overlap > best_overlap:
            best_overlap = overlap
            best_item = item
    return best_item.strip()


def generate_template_email(
    profile: dict[str, Any],
    founder: dict[str, Any],
) -> tuple[str, str]:
    """Generate a concise, grounded cold email subject and body using Python templates."""
    candidate_name = (profile.get("candidate_name") or "").strip()
    candidate_email = (profile.get("email") or "").strip()
    candidate_phone = (profile.get("phone") or "").strip()
    skills: list[str] = profile.get("skills") or []
    education: list[str] = profile.get("education") or []
    experience: list[str] = profile.get("experience") or []
    projects: list[str] = profile.get("projects") or []

    founder_name = (founder.get("founder_name") or "").strip()
    startup_name = (founder.get("startup_name") or "").strip()
    industry = founder.get("industry")
    description = founder.get("description")
    startup_text = f"{industry or ''} {description or ''}".strip()

    relevant_skills = _pick_relevant_skills(skills, startup_text)
    best_experience = _pick_relevant_item(experience, startup_text)
    best_project = _pick_relevant_item(projects, startup_text)

    # 1. Subject
    if relevant_skills:
        subject = f"Tech Internship Inquiry - {startup_name} ({', '.join(relevant_skills[:2])})"
    else:
        subject = f"Tech Internship Inquiry - {startup_name} | {candidate_name}"
    if len(subject) > 255:
        subject = subject[:252] + "..."

    # 2. Greeting
    greeting = f"Hi {_first_name(founder_name)},"

    # 3. Short introduction + 6. Reason for contacting startup
    edu_phrase = f" ({education[0]})" if education else ""
    focus_phrase = _summarize_startup_focus(description, industry)
    intro_para = (
        f"I'm {candidate_name}{edu_phrase}, and I've been following {startup_name}'s work on "
        f"{focus_phrase}."
    )

    # 4. Candidate's relevant skills + 5. Relevant project or experience
    bg_parts: list[str] = []
    if relevant_skills:
        bg_parts.append(f"My core technical skills include {', '.join(relevant_skills)}.")
    if best_experience:
        bg_parts.append(f"Recently, my experience includes: {best_experience}.")
    if best_project:
        bg_parts.append(f"I have also built: {best_project}.")
    if not bg_parts:
        bg_parts.append(
            "I am actively building software projects and would love to contribute to an engineering team."
        )
    background_para = " ".join(bg_parts)

    # 7. Internship/opportunity request
    ask_para = (
        f"I am reaching out to ask if {startup_name} has any upcoming technology or engineering "
        f"internship opportunities where I could contribute. I'd be glad to share my resume or "
        f"have a brief chat at your convenience."
    )

    # 8. Professional closing
    contact_lines = [candidate_name]
    if candidate_email:
        contact_lines.append(candidate_email)
    if candidate_phone:
        contact_lines.append(candidate_phone)
    closing = "Best regards,\n" + "\n".join(contact_lines)

    body = "\n\n".join([greeting, intro_para, background_para, ask_para, closing])
    return subject, body


def try_generate_ollama_email(
    profile: dict[str, Any],
    founder: dict[str, Any],
) -> Optional[tuple[str, str]]:
    """Optionally refine/generate email using a local Ollama server without downloading models."""
    cfg = get_settings()
    prompt_payload = {
        "candidate": {
            "name": profile.get("candidate_name"),
            "email": profile.get("email"),
            "skills": (profile.get("skills") or [])[:8],
            "education": (profile.get("education") or [])[:2],
            "experience": (profile.get("experience") or [])[:2],
            "projects": (profile.get("projects") or [])[:2],
        },
        "target": {
            "founder_name": founder.get("founder_name"),
            "designation": founder.get("designation"),
            "founder_description": founder.get("founder_description"),
            "startup_name": founder.get("startup_name"),
            "industry": founder.get("industry"),
            "description": founder.get("description"),
        },
    }
    prompt = (
        "Write a concise, genuine internship cold email using ONLY the facts in this JSON. "
        "Do not invent any skills, projects, metrics, or connections. "
        "Return strict JSON with keys 'subject' and 'body'.\n"
        f"{json.dumps(prompt_payload, ensure_ascii=False)}"
    )

    try:
        with httpx.Client(timeout=8.0) as client:
            resp = client.post(
                f"{cfg.ollama_base_url.rstrip('/')}/api/generate",
                json={
                    "model": cfg.ollama_model,
                    "prompt": prompt,
                    "stream": False,
                    "format": "json",
                },
            )
            resp.raise_for_status()
            raw_response = resp.json().get("response", "")
            parsed = json.loads(raw_response)
            subj = str(parsed.get("subject", "")).strip()
            body = str(parsed.get("body", "")).strip()
            if subj and body:
                return subj[:255], body
    except Exception:
        return None
    return None


def generate_personalized_email(
    profile: dict[str, Any],
    founder: dict[str, Any],
    prefer_ollama: bool = False,
) -> dict[str, Any]:
    """Generate email subject/body using Ollama if enabled & available, else template fallback."""
    cfg = get_settings()
    warnings: list[str] = []
    generator_used = "template"

    if not founder.get("email"):
        warnings.append(
            "Founder public business email is missing in the database; draft can still be saved and test-sent to your approved test address."
        )

    use_ollama = prefer_ollama or cfg.ollama_enabled
    if use_ollama:
        ollama_result = try_generate_ollama_email(profile, founder)
        if ollama_result is not None:
            subject, body = ollama_result
            generator_used = "ollama"
            return {
                "subject": subject,
                "body": body,
                "generator_used": generator_used,
                "warnings": warnings,
            }
        warnings.append(
            "Local Ollama service is unavailable or returned invalid output; used the Python template generator instead."
        )

    subject, body = generate_template_email(profile, founder)
    return {
        "subject": subject,
        "body": body,
        "generator_used": generator_used,
        "warnings": warnings,
    }
