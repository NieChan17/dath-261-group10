import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import api, ingest
from app.security import require_internal_token


@pytest.fixture
def client(monkeypatch):
    calls = []
    monkeypatch.setattr(ingest, "run_job", lambda *args, **kwargs: calls.append((args, kwargs)))
    app = FastAPI()
    app.include_router(api.router)
    app.dependency_overrides[require_internal_token] = lambda: None
    return TestClient(app), calls


def test_file_ingest_queues_job_with_request_bytes(client):
    http, calls = client
    response = http.post(
        "/ingest/file",
        params={"material_id": "m1", "course_id": "CO2003", "lesson_id": "l1", "type": "slides"},
        content=b"%PDF-1.4 data",
    )
    assert response.status_code == 202
    assert response.json()["material_id"] == "m1"
    args, kwargs = calls[0]
    assert args[1:] == ("m1", "CO2003", "l1", "slides")
    assert kwargs == {"data": b"%PDF-1.4 data"}


def test_file_ingest_rejects_empty_body_and_unknown_type(client):
    http, calls = client
    params = {"material_id": "m1", "course_id": "CO2003", "type": "slides"}
    assert http.post("/ingest/file", params=params, content=b"").status_code == 422
    assert http.post("/ingest/file", params={**params, "type": "video"}, content=b"x").status_code == 422
    assert calls == []


def test_file_ingest_rejects_oversized_body(client, monkeypatch):
    http, calls = client
    settings = api.get_settings()
    monkeypatch.setattr(settings, "max_download_mb", 0)
    response = http.post("/ingest/file", params={"material_id": "m1", "course_id": "C", "type": "notes"}, content=b"x")
    assert response.status_code == 413
    assert calls == []
