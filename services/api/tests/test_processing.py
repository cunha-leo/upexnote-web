"""Web MVP: real persistence and security gates without paid provider requests."""
import uuid
import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app import processing


@pytest.fixture
def client(tmp_path):
    api = create_app(
        "sqlite+pysqlite:///" + (tmp_path / "processing-test.sqlite3").as_posix(),
        "processing-test-secret-" + "X" * 40,
    )
    with TestClient(api) as c:
        yield c


def login(c, email="owner@example.test"):
    response = c.post("/api/v1/auth/register", json={
        "email": email, "password": "safe-test-password-18", "display_name": "QA"
    })
    assert response.status_code == 201, response.text
    body = response.json()
    return body["workspaces"][0]["id"], body["csrf"]


def url(ws, resource):
    return f"/api/v1/workspaces/{ws}/{resource}"


def make_raw(c, ws, csrf, text="Reunião fictícia: a equipe decidiu revisar a documentação."):
    response = c.post(url(ws, "entities"), headers={"X-CSRF-Token": csrf},
        json={"id": str(uuid.uuid4()), "operation_id": str(uuid.uuid4()),
              "kind": "transcript.raw", "title": "Reunião fictícia",
              "body": text, "attributes": {}})
    assert response.status_code == 201
    return response.json()


def test_transcription_consent_gate_and_persistence(client, monkeypatch):
    ws, csrf = login(client)
    called = []
    async def fake_stt(filename, mime, data, model):
        called.append((filename, mime, data, model))
        return "Conteúdo de transcrição controlado"
    monkeypatch.setattr(processing, "transcribe_audio", fake_stt)
    monkeypatch.setattr(processing, "configured", lambda: True)
    endpoint = url(ws, "processing/transcribe?model=gpt-4o-transcribe")
    op = str(uuid.uuid4())
    headers = {"X-CSRF-Token": csrf, "X-File-Name": "fixture.wav",
               "Content-Type": "audio/wav", "X-Operation-Id": op}
    data = b"RIFF" + b"\x00" * 64
    assert client.post(endpoint, content=data, headers=headers).status_code == 422
    assert called == []
    assert client.post(endpoint, content=data, headers={**headers, "X-Consent-Cloud": "yes",
        "X-CSRF-Token": "invalid"}).status_code == 403
    assert called == []
    good = client.post(endpoint, content=data, headers={**headers, "X-Consent-Cloud": "yes"})
    assert good.status_code == 201, good.text
    raw = good.json()
    assert raw["kind"] == "transcript.raw"
    assert raw["body"] == "Conteúdo de transcrição controlado"
    assert "fixture.wav" not in raw["attributes"].values()
    assert called and called[0][2] == data
    repeated = client.post(endpoint, content=data, headers={**headers, "X-Consent-Cloud": "yes"})
    assert repeated.status_code == 201 and repeated.json()["id"] == raw["id"]
    assert len(called) == 1
    assert client.get(url(ws, "entities?kind=transcript.raw")).json()["items"][0]["id"] == raw["id"]
    assert client.get(url(ws, "entities") + "/" + raw["id"]).json()["body"] == raw["body"]


def test_media_validation_and_provider_configuration(client, monkeypatch):
    ws, csrf = login(client)
    monkeypatch.setattr(processing, "configured", lambda: False)
    endpoint = url(ws, "processing/transcribe?model=gpt-4o-transcribe")
    headers = {"X-CSRF-Token": csrf, "X-File-Name": "fixture.wav", "X-Consent-Cloud": "yes",
               "X-Operation-Id": str(uuid.uuid4()), "Content-Type": "audio/wav"}
    assert client.post(endpoint, content=b"RIFF", headers=headers).status_code == 503
    assert processing.check_media("test.wav", "audio/wav", b"1234") == "test.wav"
    with pytest.raises(Exception):
        processing.check_media("test.exe", "application/octet-stream", b"1234")
    with pytest.raises(Exception):
        processing.check_media("test.wav", "audio/wav", b"A" * (processing.MAX_MEDIA_BYTES + 1))
    assert client.get(url(ws, "processing/capabilities")).json()["openai_ready"] is False


def test_summary_creates_document_and_notebook_provenance(client, monkeypatch):
    ws, csrf = login(client)
    raw = make_raw(client, ws, csrf)
    called = []
    async def fake_summary(text, profile, model):
        called.append((text, profile, model))
        return "# Objetivo\n\nRevisar documentação.\n\n# Ações\n\nValidar a revisão."
    monkeypatch.setattr(processing, "summarize_text", fake_summary)
    monkeypatch.setattr(processing, "configured", lambda: True)
    endpoint = url(ws, "processing/preview")
    op = str(uuid.uuid4())
    payload = {"raw_id": raw["id"], "operation_id": op,
               "profile": "Resumido", "model": "gpt-4.1-mini"}
    assert client.post(endpoint, json=payload, headers={"X-CSRF-Token": csrf}).status_code == 422
    assert not called
    response = client.post(endpoint, json={**payload, "confirm_cloud": True},
                           headers={"X-CSRF-Token": csrf})
    assert response.status_code == 201, response.text
    preview = response.json()
    assert preview["kind"] == "document.preview" and preview["source_id"] == raw["id"]
    assert len(called) == 1
    same = client.post(endpoint, json={**payload, "confirm_cloud": True},
                       headers={"X-CSRF-Token": csrf})
    assert same.json()["id"] == preview["id"] and len(called) == 1
    collection = client.post(url(ws, "entities"), json={
        "id": str(uuid.uuid4()), "operation_id": str(uuid.uuid4()), "kind": "notebook.collection",
        "title": "QA", "body": "", "attributes": {"kind":"notebook"}
    }, headers={"X-CSRF-Token": csrf}).json()
    saved = client.post(url(ws, "entities"), json={
        "id": str(uuid.uuid4()), "operation_id": str(uuid.uuid4()), "kind": "notebook.note",
        "title": preview["title"], "body": preview["body"],
        "parent_id": collection["id"], "source_id": preview["id"], "attributes": {}
    }, headers={"X-CSRF-Token": csrf})
    assert saved.status_code == 201
    assert saved.json()["source_id"] == preview["id"]
    assert client.get(url(ws, "entities") + "/" + raw["id"]).json()["body"] == raw["body"]


def test_cross_workspace_summary_rejected_before_paid_provider(client, monkeypatch):
    ws1, csrf1 = login(client)
    raw = make_raw(client, ws1, csrf1)
    client.post("/api/v1/auth/logout", headers={"X-CSRF-Token": csrf1})
    ws2, csrf2 = login(client, "another@example.test")
    called = []
    async def forbidden(*args):
        called.append(args)
        raise AssertionError("Provider should never be called")
    monkeypatch.setattr(processing, "summarize_text", forbidden)
    payload = {"raw_id": raw["id"], "operation_id": str(uuid.uuid4()),
               "profile": "Resumido", "model": "gpt-4.1-mini", "confirm_cloud": True}
    response = client.post(url(ws2, "processing/preview"),
                           json=payload, headers={"X-CSRF-Token": csrf2})
    assert response.status_code == 404
    assert called == []
