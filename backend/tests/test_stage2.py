"""Stage 2 tests: CV upload, PDF/DOCX extraction, info extraction, and profile CRUD."""

import io
from pathlib import Path
from docx import Document
import fitz
from fastapi.testclient import TestClient

from app.config.settings import get_settings
from app.database.connection import get_db_cursor
from app.main import app
from app.utils.text_processing import extract_skills_from_text

client = TestClient(app)


def _make_pdf_bytes(lines: list[str]) -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    y = 60
    for line in lines:
        page.insert_text((50, y), line, fontsize=11)
        y += 18
    buf = doc.tobytes()
    doc.close()
    return buf


def _make_blank_pdf_bytes() -> bytes:
    doc = fitz.open()
    doc.new_page()
    buf = doc.tobytes()
    doc.close()
    return buf


def _make_docx_bytes(paragraphs: list[str], table_rows: list[list[str]] | None = None) -> bytes:
    doc = Document()
    for p in paragraphs:
        doc.add_paragraph(p)
    if table_rows:
        table = doc.add_table(rows=len(table_rows), cols=len(table_rows[0]))
        for r_idx, row_vals in enumerate(table_rows):
            for c_idx, val in enumerate(row_vals):
                table.cell(r_idx, c_idx).text = val
    bio = io.BytesIO()
    doc.save(bio)
    return bio.getvalue()


def test_skill_extraction_avoids_partial_word_false_positives():
    text = "Built React and REST API dashboards hosted on Google Cloud using Python, ML, JS, and C++."
    skills = extract_skills_from_text(text)
    assert "React" in skills
    assert "REST API" in skills
    assert "Python" in skills
    assert "Machine Learning" in skills
    assert "JavaScript" in skills
    assert "C++" in skills
    # Must NOT match C inside React or Go inside Google
    assert "C" not in skills
    assert "Go" not in skills


def test_upload_rejects_invalid_and_empty_files():
    upload_dir = get_settings().upload_dir
    before_files = set(p.name for p in upload_dir.glob("*") if p.name != ".gitkeep")

    res_bad_ext = client.post(
        "/api/profiles/upload",
        files={"file": ("malware.exe", b"MZ1234", "application/octet-stream")},
    )
    assert res_bad_ext.status_code == 415

    res_empty = client.post(
        "/api/profiles/upload",
        files={"file": ("empty.pdf", b"", "application/pdf")},
    )
    assert res_empty.status_code == 400

    res_blank_pdf = client.post(
        "/api/profiles/upload",
        files={"file": ("scanned.pdf", _make_blank_pdf_bytes(), "application/pdf")},
    )
    assert res_blank_pdf.status_code == 422
    assert "no extractable text" in res_blank_pdf.json()["detail"].lower()

    after_files = set(p.name for p in upload_dir.glob("*") if p.name != ".gitkeep")
    assert before_files == after_files


def test_upload_pdf_and_profile_crud_lifecycle():
    pdf_bytes = _make_pdf_bytes([
        "Aarav Mehta",
        "aarav.mehta.test@example.com | +91 9876543210",
        "Skills",
        "Python, FastAPI, MySQL, scikit-learn, Machine Learning, Docker",
        "Education",
        "B.Tech in Computer Science, IIT Bombay (2022 - 2026)",
        "Experience",
        "Backend Engineering Intern at FinTech Startup (May 2025 - Jul 2025)",
        "Projects",
        "AI Cold Email Matcher using TF-IDF and Cosine Similarity",
    ])

    created_id = None
    try:
        res_up = client.post(
            "/api/profiles/upload",
            files={"file": ("../../aarav_cv.pdf", pdf_bytes, "application/pdf")},
        )
        assert res_up.status_code == 201
        data = res_up.json()
        created_id = data["profile_id"]
        assert data["candidate_name"] == "Aarav Mehta"
        assert data["email"] == "aarav.mehta.test@example.com"
        assert data["phone"] == "+91 9876543210"
        assert "Python" in data["skills"]
        assert "FastAPI" in data["skills"]
        assert "Machine Learning" in data["skills"]
        assert len(data["education"]) >= 1
        assert len(data["experience"]) >= 1
        assert len(data["projects"]) >= 1
        assert data["needs_review"] is True
        # Ensure UUID filename was generated without path traversal
        assert ".." not in data["resume_file_path"]
        assert data["resume_file_path"].startswith("uploads/")

        # Retrieve single
        res_get = client.get(f"/api/profiles/{created_id}")
        assert res_get.status_code == 200
        assert res_get.json()["candidate_name"] == "Aarav Mehta"

        # List profiles
        res_list = client.get("/api/profiles")
        assert res_list.status_code == 200
        assert any(p["profile_id"] == created_id for p in res_list.json()["profiles"])

        # Update profile
        res_put = client.put(
            f"/api/profiles/{created_id}",
            json={
                "candidate_name": "Aarav S. Mehta",
                "skills": ["Python", "FastAPI", "MySQL", "LLMs"],
            },
        )
        assert res_put.status_code == 200
        assert res_put.json()["candidate_name"] == "Aarav S. Mehta"
        assert res_put.json()["skills"] == ["Python", "FastAPI", "MySQL", "LLMs"]
    finally:
        if created_id is not None:
            res_del = client.delete(f"/api/profiles/{created_id}")
            assert res_del.status_code == 200
            assert res_del.json()["deleted"] is True
            assert res_del.json()["file_deleted"] is True


def test_upload_docx_with_table_and_missing_info_warnings():
    docx_bytes = _make_docx_bytes(
        paragraphs=[
            "Summary",
            "Passionate software student interested in backend systems.",
            "Projects",
            "Built a REST API service with Flask and PostgreSQL.",
        ],
        table_rows=[
            ["Skills", "Python, Flask, PostgreSQL"],
            ["Education", "B.E. Computer Engineering"],
        ],
    )

    created_id = None
    try:
        res = client.post(
            "/api/profiles/upload",
            files={
                "file": (
                    "minimal.docx",
                    docx_bytes,
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                )
            },
        )
        assert res.status_code == 201
        data = res.json()
        created_id = data["profile_id"]
        assert data["candidate_name"] is None
        assert data["email"] is None
        assert "Python" in data["skills"]
        assert "PostgreSQL" in data["skills"]
        assert len(data["extraction_warnings"]) >= 2

        # User completes missing required fields via PUT
        res_fix = client.put(
            f"/api/profiles/{created_id}",
            json={"candidate_name": "Priya Nair", "email": "priya.nair@example.com"},
        )
        assert res_fix.status_code == 200
        assert res_fix.json()["candidate_name"] == "Priya Nair"
        assert res_fix.json()["email"] == "priya.nair@example.com"
    finally:
        if created_id is not None:
            client.delete(f"/api/profiles/{created_id}")


def test_delete_profile_blocks_silent_cascade_when_outreach_exists():
    pdf_bytes = _make_pdf_bytes([
        "Rohan Verma",
        "rohan.verma@example.com",
        "Skills",
        "Python, SQL",
    ])
    res_up = client.post(
        "/api/profiles/upload",
        files={"file": ("rohan.pdf", pdf_bytes, "application/pdf")},
    )
    assert res_up.status_code == 201
    profile_id = res_up.json()["profile_id"]

    try:
        with get_db_cursor(dictionary=True, commit=True) as (_, cursor):
            cursor.execute(
                """
                INSERT INTO outreach_records (profile_id, founder_id, email_subject, email_body, status)
                VALUES (%s, %s, %s, %s, %s)
                """,
                (profile_id, "FN001", "Test Subject", "Test Body", "Draft"),
            )

        # Without confirm_delete_outreach=true, must return 409 Conflict
        res_conflict = client.delete(f"/api/profiles/{profile_id}")
        assert res_conflict.status_code == 409

        # With explicit confirmation, deletes both outreach record and profile
        res_ok = client.delete(
            f"/api/profiles/{profile_id}",
            params={"confirm_delete_outreach": "true"},
        )
        assert res_ok.status_code == 200
        assert res_ok.json()["deleted_outreach_records"] == 1
        assert res_ok.json()["file_deleted"] is True
        profile_id = None
    finally:
        if profile_id is not None:
            client.delete(
                f"/api/profiles/{profile_id}",
                params={"confirm_delete_outreach": "true"},
            )
