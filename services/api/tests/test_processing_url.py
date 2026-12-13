"""URL transcription: public direct file only; provider never receives local media."""
import uuid

import pytest
from fastapi.testclient import TestClient
from fastapi import HTTPException

from app.main import create_app
from app import processing


@pytest.fixture
def client(tmp_path):
    app = create_app(
        "sqlite+pysqlite:///" + (tmp_path / "url-test.sqlite3").as_posix(),
        "url-test-secret-" + "s" * 40,
    )
    with TestClient(app) as c:
        yield c


def register(c):
    result = c.post("/api/v1/auth/register", json={
        "email": "video-qa@example.test", "password": "test-password-at-least-18",
        "display_name": "Video QA",
    })
    assert result.status_code == 201, result.text
    account = result.json()
    return account["workspaces"][0]["id"], account["csrf"]


@pytest.mark.parametrize("url", [
    "http://example.org/clip.mp4",
    "https://127.0.0.1/x.wav",
    "https://localhost/x.mp3",
    "https://192.168.1.1/clip.mp4",
    "https://example.local/media.wav",
    "https://user:pass@example.org/clip.mp3",
    "https://example.org:8443/clip.mp4",
    "https://example.org/watch?v=123",
    "https://example.org/clip.exe",
    "https://example.org/media.mp4#fragment",
])
def test_invalid_url_never_submitted(url):
    with pytest.raises(HTTPException):
        processing.validate_remote_media_url(url)


def test_valid_public_media_url_preserved_only_for_provider():
    url = "https://cdn.example.org/recording.mp4?token=temporary"
    assert processing.validate_remote_media_url(url) == url


def test_url_transcription_protection_persistence_and_idempotency(client, monkeypatch):
    ws, csrf = register(client)
    endpoint = f"/api/v1/workspaces/{ws}/processing/transcribe-url"
    calls = []
    async def fake_transcribe(value):
        calls.append(value)
        return "Pessoas discutem o planejamento.", "assemblyai-stt-3-7"
    monkeypatch.setattr(processing, "transcribe_public_url", fake_transcribe)
    monkeypatch.setattr(processing, "assemblyai_ready", lambda: True)
    url = "https://cdn.example.org/interview.mp4?private-token=dont-store"
    operation = str(uuid.uuid4())
    payload = {"url": url, "title": "Vídeo de entrevista", "operation_id": operation}
    without_consent = client.post(endpoint, json=payload, headers={"X-CSRF-Token":csrf})
    assert without_consent.status_code == 422
    assert calls == []
    invalid_csrf = client.post(endpoint, json={**payload, "confirm_cloud":True},
        headers={"X-CSRF-Token":"wrong"})
    assert invalid_csrf.status_code == 403 and calls == []
    result = client.post(endpoint, json={**payload, "confirm_cloud":True},
        headers={"X-CSRF-Token":csrf})
    assert result.status_code == 201, result.text
    raw = result.json()
    assert raw["kind"] == "transcript.raw" and raw["body"].startswith("Pessoas")
    assert raw["attributes"]["media_transited_upexflow"] is False
    assert not any("private-token" in str(x) for x in raw.values())
    assert calls == [url]
    duplicate = client.post(endpoint, json={**payload, "confirm_cloud":True},
        headers={"X-CSRF-Token":csrf})
    assert duplicate.status_code == 201 and duplicate.json()["id"] == raw["id"]
    assert len(calls) == 1
    assert client.get(f"/api/v1/workspaces/{ws}/entities/{raw['id']}").status_code == 200
