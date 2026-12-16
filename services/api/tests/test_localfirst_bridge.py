"""Regression: Local First engines, real API persistence, CSRF and isolation.

Provider calls are mocked; credential values never enter test fixtures.
"""
import json
import uuid

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app import localfirst


@pytest.fixture
def local_client(tmp_path, monkeypatch):
    monkeypatch.setattr(localfirst, "enabled", lambda: True)
    monkeypatch.setattr(localfirst, "engines", lambda: {
        "transcription": [{
            "id": "assemblyai", "provider": "assemblyai", "model": "universal-3-5-pro",
            "label": "AssemblyAI", "info": "", "ready": True, "recommended": True,
        }],
        "formatting": [{
            "id": "deepseek", "provider": "deepseek", "model": "deepseek-flash",
            "label": "DeepSeek", "info": "", "ready": True, "recommended": True,
        }],
        "credentials": [{"name": "ASSEMBLYAI_API_KEY", "ready": True}],
        "storage": {"mode": "local-first", "directory": str(tmp_path), "organize": True},
    })
    app = create_app(
        "sqlite+pysqlite:///" + (tmp_path / "localfirst-test.sqlite3").as_posix(),
        "localfirst-integration-fixture-" + "s" * 48,
    )
    with TestClient(app) as client:
        response = client.post("/api/v1/auth/register", json={
            "email": "local-bridge@example.test", "password": "non-real-qa-fixture-password",
            "display_name": "Local Bridge QA",
        })
        assert response.status_code == 201, response.text
        session = response.json()
        yield client, session["workspaces"][0]["id"], session["csrf"]


def test_local_first_transcription_and_structured_preview_persist(local_client, monkeypatch):
    c, ws, csrf = local_client
    calls = []
    monkeypatch.setattr(localfirst, "transcribe_file", lambda path, model, destination=None: (
        calls.append(("stt", model, path.stat().st_size)) or {
            "raw": "[0.0s -> 1.8s] reunião de qualidade",
            "clean": "Reunião de qualidade",
            "provider": "assemblyai", "engine": "assemblyai", "model": "universal-3-5-pro",
            "duration_s": 2.0, "cost_usd": 0.0001, "language": "pt",
        }
    ))
    doc = {
        "title": "Registro da reunião", "objective": "Validar o produto",
        "blocks": [{"id": "b1", "type": "action", "heading": "Próxima etapa",
                    "content": "Executar homologação real", "speaker": None, "timestamp": None}],
        "jargon": [], "engine": "deepseek", "model": "deepseek-flash", "profile": "detalhado",
    }
    monkeypatch.setattr(localfirst, "format_text", lambda text, model, profile: (
        calls.append(("format", model, profile)) or {
            "document": doc, "provider": "deepseek", "engine": "deepseek",
            "model": "deepseek-flash", "profile": profile, "usage": {},
        }
    ))
    base = f"/api/v1/workspaces/{ws}"
    caps = c.get(base + "/processing/capabilities")
    assert caps.status_code == 200
    assert caps.json()["localfirst_ready"] is True
    assert len(caps.json()["localfirst_engines"]) == 1

    headers = {
        "X-File-Name": "fixture.wav", "Content-Type": "audio/wav",
        "X-Operation-Id": str(uuid.uuid4()), "X-CSRF-Token": csrf,
    }
    endpoint = base + "/processing/transcribe?model=assemblyai"
    media = b"RIFF" + b"0" * 64
    assert c.post(endpoint, headers=headers, content=media).status_code == 422
    assert calls == []
    assert c.post(endpoint, headers={**headers, "X-Consent-Cloud": "yes", "X-CSRF-Token": "wrong"},
                  content=media).status_code == 403
    assert calls == []

    uploaded = c.post(endpoint, headers={**headers, "X-Consent-Cloud": "yes"}, content=media)
    assert uploaded.status_code == 201, uploaded.text
    raw = uploaded.json()
    assert raw["kind"] == "transcript.raw"
    assert raw["attributes"]["provider"] == "assemblyai"
    assert raw["attributes"]["media_persisted"] is False
    assert raw["body"].startswith("[0.0s")
    again = c.post(endpoint, headers={**headers, "X-Consent-Cloud": "yes"}, content=media)
    assert again.status_code == 201 and again.json()["id"] == raw["id"]
    assert [x[0] for x in calls] == ["stt"]

    clean_result = c.get(base + "/entities?kind=transcript.clean")
    assert clean_result.status_code == 200
    clean = clean_result.json()["items"][0]
    assert clean["source_id"] == raw["id"]

    payload = {
        "raw_id": raw["id"], "clean_id": clean["id"],
        "operation_id": str(uuid.uuid4()), "profile": "detalhado",
        "model": "deepseek", "confirm_cloud": True,
    }
    preview = c.post(base + "/processing/preview", headers={"X-CSRF-Token": csrf}, json=payload)
    assert preview.status_code == 201, preview.text
    summary = preview.json()
    assert summary["kind"] == "document.preview"
    assert summary["source_id"] == raw["id"]
    assert summary["attributes"]["structure"] == "localfirst-json-v1"
    assert json.loads(summary["body"])["blocks"][0]["heading"] == "Próxima etapa"
    assert [x[0] for x in calls] == ["stt", "format"]

    note = c.post(base + "/entities", headers={"X-CSRF-Token": csrf}, json={
        "id": str(uuid.uuid4()), "operation_id": str(uuid.uuid4()),
        "kind": "notebook.note", "title": summary["title"], "body": "## Próxima etapa\nExecutar homologação real",
        "source_id": summary["id"], "attributes": {},
    })
    assert note.status_code == 201, note.text
    assert note.json()["source_id"] == summary["id"]
    assert c.get(base + "/entities/" + note.json()["id"]).json()["body"].endswith("homologação real")
    assert c.get(base + "/entities/" + raw["id"]).json()["body"] == raw["body"]


def test_localfirst_bridge_disabled_without_optin(monkeypatch):
    monkeypatch.delenv("UPEXNOTE_LOCALFIRST_BRIDGE", raising=False)
    assert localfirst.enabled() is False
    monkeypatch.setenv("UPEXNOTE_LOCALFIRST_BRIDGE", "true")
    monkeypatch.setenv("APP_ENV", "production")
    assert localfirst.enabled() is False


def test_localfirst_credential_update_requires_csrf_and_does_not_return_secret(local_client, monkeypatch):
    c, ws, csrf = local_client
    calls = []
    def fake_update(name, secret):
        calls.append((name, secret))
        return {"name": name, "ready": True}
    monkeypatch.setattr(localfirst, "update_credential", fake_update)
    endpoint = f"/api/v1/workspaces/{ws}/localfirst/credential"
    payload = {"name": "DEEPSEEK_API_KEY", "secret": "non-real-synthetic-credential"}
    forbidden = c.post(endpoint, json=payload)
    assert forbidden.status_code == 403
    assert calls == []
    invalid = c.post(endpoint, json={"name": "UPEXNOTE_PG_PASSWORD", "secret": "any"},
                     headers={"X-CSRF-Token": csrf})
    assert invalid.status_code == 422
    assert calls == []
    result = c.post(endpoint, json=payload, headers={"X-CSRF-Token": csrf})
    assert result.status_code == 200, result.text
    assert result.json() == {"name": "DEEPSEEK_API_KEY", "ready": True}
    assert "secret" not in result.text
    assert calls == [("DEEPSEEK_API_KEY", "non-real-synthetic-credential")]


def test_one_off_destination_and_native_picker_do_not_modify_default(local_client, monkeypatch, tmp_path):
    from urllib.parse import quote
    client, workspace, csrf = local_client
    destination = tmp_path / "Destino pontual com acentuação"
    destination.mkdir()
    calls = []

    def fake_picker():
        calls.append(("picker",))
        return {"directory": str(destination), "cancelled": False}

    def fake_transcribe(path, model, selected=None):
        calls.append(("stt", model, selected, path.stat().st_size))
        assert selected == str(destination)
        # Mimics the original Local First worker writing two artifacts there.
        (destination / "teste__2026-12-15__assemblyai__raw.txt").write_text("RAW", encoding="utf-8")
        (destination / "teste__2026-12-15__assemblyai__clean.txt").write_text("CLEAN", encoding="utf-8")
        return {
            "raw": "RAW", "clean": "CLEAN", "engine": "assemblyai",
            "provider": "assemblyai", "model": "universal-3-5-pro",
            "storage_fallback": False, "destination_selected": True,
        }

    monkeypatch.setattr(localfirst, "pick_destination", fake_picker)
    monkeypatch.setattr(localfirst, "transcribe_file", fake_transcribe)
    base = f"/api/v1/workspaces/{workspace}"
    picker_url = base + "/localfirst/pick-destination"
    assert client.post(picker_url).status_code == 403
    picker = client.post(picker_url, headers={"X-CSRF-Token": csrf})
    assert picker.status_code == 200
    assert picker.json() == {"directory": str(destination), "cancelled": False}
    assert calls == [("picker",)]

    url = base + "/processing/transcribe?model=assemblyai"
    headers = {
        "X-File-Name": "teste.wav", "Content-Type": "audio/wav",
        "X-Operation-Id": str(uuid.uuid4()), "X-Consent-Cloud": "yes",
        "X-Local-Destination": quote(str(destination), safe=""),
        "X-CSRF-Token": csrf,
    }
    media = b"RIFF" + b"0" * 72
    response = client.post(url, headers=headers, content=media)
    assert response.status_code == 201, response.text
    assert response.json()["attributes"]["destination_selected"] is True
    assert calls[1] == ("stt", "assemblyai", str(destination), len(media))
    files = {file.name for file in destination.iterdir()}
    assert len(files) == 2
    assert any(name.endswith("__raw.txt") for name in files)
    assert any(name.endswith("__clean.txt") for name in files)
    assert not any(path.is_dir() for path in destination.iterdir())
    assert client.get(base + "/entities?kind=transcript.clean").json()["items"][0]["body"] == "CLEAN"


def test_invalid_one_off_destination_rejected_before_provider_call(monkeypatch, tmp_path):
    path = tmp_path / "media.wav"
    path.write_bytes(b"RIFF")
    import inspect
    # Explicit folder validation belongs in the local bridge and happens before
    # the worker or any paid provider can be called.
    monkeypatch.setattr(localfirst, "call", lambda *args, **kwargs: pytest.fail("Provider must not be called"))
    with pytest.raises(Exception) as error:
        localfirst.transcribe_file(path, "assemblyai", str(tmp_path / "inexistente"))
    assert getattr(error.value, "status_code", None) == 422


def test_library_summary_uses_real_engine_metadata_only(local_client):
    client, workspace, csrf = local_client
    endpoint = f"/api/v1/workspaces/{workspace}"
    rows = [
        ("assemblyai", 0.0015, 23.0, 4.0),
        ("assemblyai", 0.0020, 40.0, 6.0),
        ("deepgram", None, None, None),
    ]
    for index, (engine, cost, duration, processing) in enumerate(rows):
        attrs = {"origin": "qa_metrics", "engine": engine}
        if cost is not None:
            attrs["cost_usd"] = cost
            attrs["duration_s"] = duration
            attrs["processing_s"] = processing
        response = client.post(endpoint + "/entities",
            headers={"X-CSRF-Token": csrf},
            json={"id": str(uuid.uuid4()), "operation_id": str(uuid.uuid4()),
                  "kind": "transcript.raw", "title": f"QA {index}",
                  "body": "Synthetic transcript for metrics", "attributes": attrs})
        assert response.status_code == 201, response.text
    summary = client.get(endpoint + "/summary")
    assert summary.status_code == 200
    data = summary.json()
    assert data["transcriptions_total"] == 3
    assert data["cost_total"] == pytest.approx(0.0035)
    assert data["audio_processed_seconds"] == pytest.approx(63.0)
    assert data["avg_processing_seconds"] == pytest.approx(5.0)
    assert data["by_engine"][0]["engine"] == "assemblyai"
    assert data["by_engine"][0]["transcriptions"] == 2
    assert data["by_engine"][0]["audio_processed_seconds"] == pytest.approx(63.0)
    assert data["by_engine"][1]["engine"] == "deepgram"
    assert data["by_engine"][1]["cost_total"] is None
    assert data["by_engine"][1]["avg_processing_seconds"] is None

def test_note_version_keyword_and_link_are_real_workspace_entities(local_client):
    client, workspace, csrf = local_client
    endpoint = f"/api/v1/workspaces/{workspace}"
    headers = {"X-CSRF-Token": csrf}
    def create(kind, title, body, source_id=None, attributes=None):
        return client.post(endpoint + "/entities", headers=headers, json={
            "id": str(uuid.uuid4()), "operation_id": str(uuid.uuid4()),
            "kind": kind, "title": title, "body": body,
            "source_id": source_id, "attributes": attributes or {},
        })
    origin = create("notebook.note", "Word-like note", "**First text**")
    assert origin.status_code == 201, origin.text
    first_id = origin.json()["id"]
    other = create("notebook.note", "Other note", "Reference")
    assert other.status_code == 201, other.text
    second_id = other.json()["id"]

    version = create("notebook.version", "Saved revision", "**First text**",
                     first_id, {"note_revision": 1})
    assert version.status_code == 201, version.text
    keyword = create("notebook.keyword", "Transcription", "Transcription", first_id)
    assert keyword.status_code == 201, keyword.text
    linked = create("notebook.link", "Other note", second_id, first_id,
                    {"target_id": second_id})
    assert linked.status_code == 201, linked.text
    assert create("notebook.link", "invalid", "bad", first_id,
                  {"target_id": str(uuid.uuid4())}).status_code == 404
    assert create("notebook.version", "orphan", "unlinked").status_code == 422

    for kind, expected in (("notebook.version", version), ("notebook.keyword", keyword),
                           ("notebook.link", linked)):
        fetched = client.get(endpoint + "/entities",
                             params={"kind": kind, "source_id": first_id})
        assert fetched.status_code == 200
        assert fetched.json()["items"][0]["id"] == expected.json()["id"]
