"""Stage 1 tests: FastAPI foundation, MySQL connectivity, and startup/founder retrieval."""

from unittest.mock import patch
from fastapi.testclient import TestClient

from app.database.connection import DatabaseConnectionError
from app.main import app

client = TestClient(app)


def test_root_and_health():
    res_root = client.get("/")
    assert res_root.status_code == 200
    body_root = res_root.json()
    assert body_root["status"] == "running"
    assert body_root["docs_url"] == "/docs"

    res_health = client.get("/health")
    assert res_health.status_code == 200
    assert res_health.json()["status"] == "ok"


def test_db_test_live_mysql():
    res = client.get("/db-test")
    assert res.status_code == 200
    data = res.json()
    assert data["connected"] is True
    assert data["database"] == "cold_emailing_tool"
    assert set(data["tables"]) == {
        "startups",
        "founders",
        "user_profiles",
        "outreach_records",
    }
    assert data["record_counts"]["startups"] == 94
    assert data["record_counts"]["founders"] == 82


def test_db_test_handles_connection_failure_safely():
    with patch(
        "app.routes.health.test_db_connection",
        side_effect=DatabaseConnectionError("MySQL authentication failed. Verify DB_USER and DB_PASSWORD in .env."),
    ):
        res = client.get("/db-test")
    assert res.status_code == 503
    assert "authentication failed" in res.json()["detail"].lower()


def test_list_startups_and_filters():
    res_all = client.get("/api/startups")
    assert res_all.status_code == 200
    data_all = res_all.json()
    assert data_all["count"] == 94
    assert len(data_all["startups"]) == 94

    # Unique startup IDs
    ids = [s["startup_id"] for s in data_all["startups"]]
    assert len(ids) == len(set(ids))

    # Industry filter
    res_fintech = client.get("/api/startups", params={"industry": "FinTech"})
    assert res_fintech.status_code == 200
    assert res_fintech.json()["count"] >= 5

    # Location filter
    res_mumbai = client.get("/api/startups", params={"location": "Mumbai"})
    assert res_mumbai.status_code == 200
    assert res_mumbai.json()["count"] >= 2

    # Startup name filter
    res_name = client.get("/api/startups", params={"startup_name": "Razorpay"})
    assert res_name.status_code == 200
    assert res_name.json()["count"] == 1
    assert res_name.json()["startups"][0]["startup_id"] == "ST036"


def test_get_single_startup_and_null_handling():
    res = client.get("/api/startups/ST008")
    assert res.status_code == 200
    body = res.json()
    assert body["startup_name"] == "CORE"
    assert body["hiring_page"] is None

    res_missing = client.get("/api/startups/ST999")
    assert res_missing.status_code == 404


def test_list_founders_joined_and_filters():
    res_all = client.get("/api/founders")
    assert res_all.status_code == 200
    data_all = res_all.json()
    assert data_all["count"] == 82
    assert len(data_all["founders"]) == 82

    # No duplicate founder_id records
    f_ids = [f["founder_id"] for f in data_all["founders"]]
    assert len(f_ids) == len(set(f_ids))

    # Joined startup fields, verified emails & founder_description preservation
    by_id = {f["founder_id"]: f for f in data_all["founders"]}
    assert by_id["FN001"]["startup_name"] == "Adalat AI"
    assert all(f["email"] for f in data_all["founders"])
    assert all(f["founder_description"] for f in data_all["founders"])
    assert by_id["FN092"]["linkedin_url"] is None  # Newly added founder without verified LinkedIn stays NULL

    # Filter by startup_id
    res_lab0 = client.get("/api/founders", params={"startup_id": "ST003"})
    assert res_lab0.status_code == 200
    assert res_lab0.json()["count"] == 1

    # Filter by founder_name
    res_pranay = client.get("/api/founders", params={"founder_name": "Pranay"})
    assert res_pranay.status_code == 200
    assert res_pranay.json()["count"] == 1
    assert res_pranay.json()["founders"][0]["startup_name"] == "SigNoz"

    # Filter by designation
    res_cto = client.get("/api/founders", params={"designation": "CTO"})
    assert res_cto.status_code == 200
    assert res_cto.json()["count"] >= 10


def test_get_single_founder():
    res = client.get("/api/founders/FN001")
    assert res.status_code == 200
    body = res.json()
    assert body["founder_name"] == "Utkarsh Saxena"
    assert body["startup_name"] == "Adalat AI"
    assert body["industry"] == "AI / Machine Learning / AI Agents"
    assert body["founder_description"] and "Adalat AI" in body["founder_description"]

    res_missing = client.get("/api/founders/FN999")
    assert res_missing.status_code == 404
