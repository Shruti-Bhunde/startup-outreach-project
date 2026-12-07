"""Stage 4, 5 & 6 tests: Email generation, editing, outreach management, controlled test-send, and E2E flow."""

from types import SimpleNamespace
from unittest.mock import MagicMock, patch
import smtplib
import fitz
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def _upload_sample_cv() -> int:
    doc = fitz.open()
    page = doc.new_page()
    lines = [
        "Ananya Kulkarni",
        "ananya.kulkarni.test@example.com | +91 9811122233",
        "Skills",
        "Python, FastAPI, Machine Learning, LLMs, MySQL, Docker",
        "Education",
        "B.Tech Computer Science, IIIT Hyderabad",
        "Experience",
        "Software Engineering Intern building backend APIs and AI agents",
        "Projects",
        "Open-source LLM evaluation and observability pipeline in Python",
    ]
    for idx, line in enumerate(lines):
        page.insert_text((50, 50 + idx * 18), line, fontsize=11)
    pdf_bytes = doc.tobytes()
    doc.close()

    res = client.post(
        "/api/profiles/upload",
        files={"file": ("ananya_cv.pdf", pdf_bytes, "application/pdf")},
    )
    assert res.status_code == 201
    return res.json()["profile_id"]


def test_email_generation_ollama_fallback_and_missing_founder_email():
    from app.services.email_generator import generate_personalized_email

    profile_id = _upload_sample_cv()
    try:
        # FN001 is Utkarsh Saxena (Adalat AI) in the enriched DB; verify Ollama fallback via API
        res = client.post(
            "/api/emails/generate",
            json={"profile_id": profile_id, "founder_id": "FN001", "prefer_ollama": True},
        )
        assert res.status_code == 201
        data = res.json()
        assert data["status"] == "Draft"
        assert data["sent_at"] is None
        assert data["founder_email_available"] is True
        assert data["generator_used"] == "template"
        assert "Adalat AI" in data["email_subject"] or "Adalat AI" in data["email_body"]
        assert "Ananya Kulkarni" in data["email_body"]
        assert any("ollama" in w.lower() for w in data["warnings"])

        # Also verify missing-email warning is emitted when founder email is None
        missing_email_res = generate_personalized_email(
            profile={"candidate_name": "Ananya Kulkarni", "email": "ananya.kulkarni.test@example.com", "skills": ["Python"]},
            founder={"founder_name": "Test Founder", "startup_name": "TestLabs", "email": None},
            prefer_ollama=False,
        )
        assert any("email is missing" in w.lower() for w in missing_email_res["warnings"])
    finally:
        client.delete(f"/api/profiles/{profile_id}", params={"confirm_delete_outreach": "true"})


def test_controlled_test_send_guards_and_mocked_smtp():
    profile_id = _upload_sample_cv()
    try:
        # FN040 = Pranay Prateek (SigNoz, email = pranay@signoz.io)
        res_gen = client.post(
            "/api/emails/generate",
            json={"profile_id": profile_id, "founder_id": "FN040"},
        )
        assert res_gen.status_code == 201
        outreach_id = res_gen.json()["outreach_id"]

        # 1. Explicit test_mode=False must be blocked (403)
        res_no_test = client.post(
            f"/api/emails/test-send/{outreach_id}",
            json={"test_mode": False},
        )
        assert res_no_test.status_code == 403

        # 2. Setting TEST_EMAIL_RECIPIENT to a real founder's email must be blocked (403)
        founder_target_cfg = SimpleNamespace(
            email_test_mode=True,
            test_email_recipient="pranay@signoz.io",
            smtp_host="smtp.example.com",
            smtp_port=587,
            smtp_user="tester@example.com",
            smtp_password="secret",
            smtp_from_email="tester@example.com",
        )
        with patch("app.services.email_sender.get_settings", return_value=founder_target_cfg):
            res_founder_block = client.post(
                f"/api/emails/test-send/{outreach_id}",
                json={"test_mode": True},
            )
            assert res_founder_block.status_code == 403

        # 3. Missing SMTP credentials must return 503 cleanly
        missing_smtp_cfg = SimpleNamespace(
            email_test_mode=True,
            test_email_recipient="student.tester@example.com",
            smtp_host="",
            smtp_port=587,
            smtp_user="",
            smtp_password="",
            smtp_from_email="",
        )
        with patch("app.services.email_sender.get_settings", return_value=missing_smtp_cfg):
            res_missing_smtp = client.post(
                f"/api/emails/test-send/{outreach_id}",
                json={"test_mode": True},
            )
            assert res_missing_smtp.status_code == 503

        # 4. SMTP delivery failure records status='Failed' and returns 502 without leaking secret
        valid_test_cfg = SimpleNamespace(
            email_test_mode=True,
            test_email_recipient="student.tester@example.com",
            smtp_host="smtp.example.com",
            smtp_port=587,
            smtp_user="tester@example.com",
            smtp_password="super_secret_password_123",
            smtp_from_email="tester@example.com",
        )
        with patch("app.services.email_sender.get_settings", return_value=valid_test_cfg), patch(
            "app.services.email_sender.smtplib.SMTP",
            side_effect=smtplib.SMTPException("Auth error"),
        ):
            res_fail = client.post(
                f"/api/emails/test-send/{outreach_id}",
                json={"test_mode": True},
            )
            assert res_fail.status_code == 502
            assert "super_secret_password_123" not in res_fail.text

        assert client.get(f"/api/outreach/{outreach_id}").json()["status"] == "Failed"

        # 5. Mocked SMTP success sends ONLY to TEST_EMAIL_RECIPIENT and updates status='Sent' + sent_at
        mock_server = MagicMock()
        mock_smtp_cls = MagicMock()
        mock_smtp_cls.return_value.__enter__.return_value = mock_server

        with patch("app.services.email_sender.get_settings", return_value=valid_test_cfg), patch(
            "app.services.email_sender.smtplib.SMTP",
            mock_smtp_cls,
        ):
            res_ok = client.post(
                f"/api/emails/test-send/{outreach_id}",
                json={"test_mode": True},
            )
            assert res_ok.status_code == 200
            send_body = res_ok.json()
            assert send_body["sent"] is True
            assert send_body["status"] == "Sent"
            assert send_body["test_recipient"] == "student.tester@example.com"
            assert send_body["sent_at"] is not None

            sent_msg = mock_server.send_message.call_args[0][0]
            assert sent_msg["To"] == "student.tester@example.com"
            assert "pranay@signoz.io" not in str(sent_msg["To"])
    finally:
        client.delete(f"/api/profiles/{profile_id}", params={"confirm_delete_outreach": "true"})


def test_end_to_end_workflow_upload_rank_generate_edit_approve_outreach():
    # 1. Upload CV
    profile_id = _upload_sample_cv()
    try:
        # 2. Review and edit profile
        res_edit_prof = client.put(
            f"/api/profiles/{profile_id}",
            json={"skills": ["Python", "FastAPI", "Machine Learning", "LLMs", "OpenTelemetry", "Docker"]},
        )
        assert res_edit_prof.status_code == 200

        # 3. Rank founders
        res_rank = client.post(f"/api/matching/rank/{profile_id}", params={"limit": 5})
        assert res_rank.status_code == 200
        top_founder = res_rank.json()["results"][0]
        top_founder_id = top_founder["founder_id"]

        # 4. Generate personalized email draft
        res_gen = client.post(
            "/api/emails/generate",
            json={"profile_id": profile_id, "founder_id": top_founder_id},
        )
        assert res_gen.status_code == 201
        outreach_id = res_gen.json()["outreach_id"]
        assert res_gen.json()["status"] == "Draft"

        # 5. Retrieve and edit email draft
        res_get_email = client.get(f"/api/emails/{outreach_id}")
        assert res_get_email.status_code == 200

        res_edit_email = client.put(
            f"/api/emails/{outreach_id}",
            json={
                "email_subject": "Software & AI Internship Inquiry",
                "email_body": res_get_email.json()["email_body"] + "\n\nLooking forward to connecting.",
            },
        )
        assert res_edit_email.status_code == 200
        assert res_edit_email.json()["email_subject"] == "Software & AI Internship Inquiry"

        # 6. Approve outreach record
        res_approve = client.patch(
            f"/api/outreach/{outreach_id}/status",
            json={"status": "Approved"},
        )
        assert res_approve.status_code == 200
        assert res_approve.json()["status"] == "Approved"

        # 7. Verify outreach history endpoints
        res_hist = client.get(f"/api/outreach/profile/{profile_id}")
        assert res_hist.status_code == 200
        assert res_hist.json()["count"] == 1
        assert res_hist.json()["records"][0]["outreach_id"] == outreach_id

        res_list = client.get("/api/outreach", params={"status": "Approved", "profile_id": profile_id})
        assert res_list.status_code == 200
        assert res_list.json()["count"] == 1
    finally:
        # 8. Safe cleanup
        res_del = client.delete(f"/api/profiles/{profile_id}", params={"confirm_delete_outreach": "true"})
        assert res_del.status_code == 200


def test_startup_industries_and_founder_industry_filter():
    res_ind = client.get("/api/startups/industries")
    assert res_ind.status_code == 200
    industries = res_ind.json()["industries"]
    assert len(industries) >= 5
    assert len(industries) == len(set(industries))
    assert "FinTech" in industries

    res_f = client.get("/api/founders", params={"industry": "FinTech"})
    assert res_f.status_code == 200
    assert res_f.json()["count"] > 0
    assert all("fintech" in (f["industry"] or "").lower() for f in res_f.json()["founders"])


def test_delete_single_draft_and_protect_sent_records():
    profile_id = _upload_sample_cv()
    try:
        # Create two drafts
        d1 = client.post("/api/emails/generate", json={"profile_id": profile_id, "founder_id": "FN001"}).json()
        d2 = client.post("/api/emails/generate", json={"profile_id": profile_id, "founder_id": "FN002"}).json()
        id1, id2 = d1["outreach_id"], d2["outreach_id"]

        # Delete only draft 1
        res_del = client.delete(f"/api/outreach/{id1}")
        assert res_del.status_code == 200
        assert res_del.json()["deleted"] is True
        assert res_del.json()["message"] == "Draft deleted successfully."

        # Draft 1 is gone; Draft 2, profile, and founder remain intact
        assert client.get(f"/api/outreach/{id1}").status_code == 404
        assert client.get(f"/api/outreach/{id2}").status_code == 200
        assert client.get(f"/api/profiles/{profile_id}").status_code == 200
        assert client.get("/api/founders/FN001").status_code == 200

        # Mark Draft 2 as Sent via mocked SMTP test-send, then verify DELETE is blocked with 409
        valid_test_cfg = SimpleNamespace(
            email_test_mode=True,
            test_email_recipient="student.tester@example.com",
            smtp_host="smtp.example.com",
            smtp_port=587,
            smtp_user="tester@example.com",
            smtp_password="secret",
            smtp_from_email="tester@example.com",
        )
        mock_smtp_cls = MagicMock()
        mock_smtp_cls.return_value.__enter__.return_value = MagicMock()
        with patch("app.services.email_sender.get_settings", return_value=valid_test_cfg), patch(
            "app.services.email_sender.smtplib.SMTP", mock_smtp_cls
        ):
            res_send = client.post(f"/api/emails/test-send/{id2}", json={"test_mode": True})
            assert res_send.status_code == 200

        res_block = client.delete(f"/api/outreach/{id2}")
        assert res_block.status_code == 409
        assert "cannot be deleted" in res_block.json()["detail"].lower()
    finally:
        client.delete(f"/api/profiles/{profile_id}", params={"confirm_delete_outreach": "true"})
