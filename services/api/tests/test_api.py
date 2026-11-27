import uuid
import pytest
from fastapi.testclient import TestClient

from app.main import create_app

@pytest.fixture
def client(tmp_path):
    app = create_app("sqlite+pysqlite:///" + (tmp_path / "web-test.db").as_posix(), "integration-test-secret-" + "x" * 40)
    with TestClient(app) as c:
        yield c

def register(c, email):
    r = c.post("/api/v1/auth/register", json={
        "email": email, "password": "strong-test-password-18", "display_name": "Tester"
    })
    assert r.status_code == 201, r.text
    session = r.json()
    return session["workspaces"][0]["id"], session["csrf"]

def entity(kind="transcript.raw", source_id=None, parent_id=None, body="Conteúdo de referência"):
    return {"id": str(uuid.uuid4()), "operation_id": str(uuid.uuid4()),
            "kind": kind, "title": "Texto canônico", "body": body, "attributes": {},
            "source_id": source_id, "parent_id": parent_id}

def base(c, ws):
    return f"/api/v1/workspaces/{ws}/entities"

def test_register_login_logout_and_session_revocation(client):
    ws, csrf = register(client, "user@example.test")
    assert ws
    assert client.get("/api/v1/auth/me").status_code == 200
    assert client.post("/api/v1/auth/logout").status_code == 403  # CSRF obrigatório
    r = client.post("/api/v1/auth/logout", headers={"X-CSRF-Token": csrf})
    assert r.status_code == 200
    assert client.get("/api/v1/auth/me").status_code == 401
    logged = client.post("/api/v1/auth/login", json={"email": "user@example.test", "password": "strong-test-password-18"})
    assert logged.status_code == 200
    assert logged.json()["workspaces"][0]["id"] == ws

def test_raw_immutable_clean_independent_and_idempotent(client):
    ws, csrf = register(client, "raw@example.test")
    url = base(client, ws)
    raw = entity()
    a = client.post(url, json=raw, headers={"X-CSRF-Token": csrf})
    assert a.status_code == 201, a.text
    same = client.post(url, json=raw, headers={"X-CSRF-Token": csrf})
    assert same.status_code == 201 and same.json()["id"] == raw["id"]
    cannot = client.patch(url + "/" + raw["id"], json={"operation_id":str(uuid.uuid4()), "base_revision":1,
                          "title":"alterado","body":"mutação","attributes":{}},headers={"X-CSRF-Token":csrf})
    assert cannot.status_code == 409
    clean = entity("transcript.clean", source_id=raw["id"], body="Derivado editável")
    created = client.post(url, json=clean, headers={"X-CSRF-Token":csrf})
    assert created.status_code == 201
    assert client.get(url + "/" + raw["id"]).json()["body"] == "Conteúdo de referência"
    update = client.patch(url + "/" + clean["id"], json={"operation_id":str(uuid.uuid4()),"base_revision":1,
                   "title":"Editado","body":"Derivado atualizado","attributes":{}},headers={"X-CSRF-Token":csrf})
    assert update.status_code == 200 and update.json()["revision"] == 2
    conflict = client.patch(url + "/" + clean["id"], json={"operation_id":str(uuid.uuid4()),"base_revision":1,
                   "title":"Obsoleto","body":"perderia dados","attributes":{}},headers={"X-CSRF-Token":csrf})
    assert conflict.status_code == 409
    assert conflict.json()["detail"]["reason"] == "revision_conflict"

def test_tenant_isolation_and_no_local_media_metadata(client):
    ws1, csrf1 = register(client, "tenant1@example.test")
    raw = entity()
    assert client.post(base(client, ws1),json=raw,headers={"X-CSRF-Token":csrf1}).status_code == 201
    client.post("/api/v1/auth/logout",headers={"X-CSRF-Token":csrf1})
    ws2, csrf2 = register(client, "tenant2@example.test")
    assert client.get(base(client, ws1)).status_code == 404
    assert client.get(base(client, ws1)+"/"+raw["id"]).status_code == 404
    assert client.get(f"/api/v1/workspaces/{ws1}/changes").status_code == 404
    cross = entity("transcript.clean", source_id=raw["id"])
    assert client.post(base(client, ws2),json=cross,headers={"X-CSRF-Token":csrf2}).status_code == 404
    forbidden=entity()
    forbidden["attributes"]={"source_path":"C:\\Users\\User\\private.wav"}
    assert client.post(base(client, ws2),json=forbidden,headers={"X-CSRF-Token":csrf2}).status_code == 422
    assert client.post(base(client, ws2),json=entity(),headers={"X-CSRF-Token":"wrong"}).status_code == 403

def test_pagination_cursor_and_delta_sync(client):
    ws, csrf = register(client, "paging@example.test")
    url=base(client,ws)
    for ix in range(5):
        item=entity(body=f"Texto {ix}")
        item["title"]=f"Nota {ix}"
        item["kind"]="notebook.note"
        assert client.post(url,json=item,headers={"X-CSRF-Token":csrf}).status_code == 201
    p1=client.get(url+"?kind=notebook.note&limit=2").json()
    assert len(p1["items"])==2 and p1["next_cursor"]
    p2=client.get(url+"?limit=2&cursor="+p1["next_cursor"]).json()
    assert len(p2["items"])==2
    assert not set(x["id"] for x in p1["items"]) & set(x["id"] for x in p2["items"])
    delta=client.get(f"/api/v1/workspaces/{ws}/changes?limit=2").json()
    assert len(delta["changes"])==2 and delta["has_more"]
    again=client.get(f"/api/v1/workspaces/{ws}/changes?after="+str(delta["next_cursor"])).json()
    assert len(again["changes"])==3
    assert delta["changes"][0]["entity"]["kind"]=="notebook.note"

def test_soft_delete_creates_sync_tombstone(client):
    ws,csrf=register(client,"delete@example.test")
    url=base(client,ws)
    item=entity("notebook.note")
    client.post(url,json=item,headers={"X-CSRF-Token":csrf})
    deleted=client.request("DELETE",url+"/"+item["id"],json={"operation_id":str(uuid.uuid4()),"base_revision":1},headers={"X-CSRF-Token":csrf})
    assert deleted.status_code==200 and deleted.json()["deleted_ms"] is not None
    assert client.get(url+"/"+item["id"]).status_code==404
    changes=client.get(f"/api/v1/workspaces/{ws}/changes").json()
    assert changes["changes"][-1]["operation"]=="delete"
    assert changes["changes"][-1]["entity"]["deleted_ms"] is not None

def test_workspace_summary_respects_tenant_and_never_invents_costs(client):
    workspace, csrf = register(client, "summary-a@example.test")
    raw = entity()
    assert client.post(base(client, workspace), json=raw, headers={"X-CSRF-Token":csrf}).status_code == 201
    clean = entity("transcript.clean", source_id=raw["id"])
    assert client.post(base(client, workspace), json=clean, headers={"X-CSRF-Token":csrf}).status_code == 201
    response = client.get(f"/api/v1/workspaces/{workspace}/summary")
    assert response.status_code == 200
    report = response.json()
    assert report["transcriptions_total"] == 1
    assert report["clean_total"] == 1
    assert report["cost_total"] is None
    assert report["audio_processed_seconds"] is None
    assert client.post("/api/v1/auth/logout", headers={"X-CSRF-Token":csrf}).status_code == 200
    another, _ = register(client,"summary-b@example.test")
    assert client.get(f"/api/v1/workspaces/{workspace}/summary").status_code == 404
    assert client.get(f"/api/v1/workspaces/{another}/summary").json()["transcriptions_total"] == 0
