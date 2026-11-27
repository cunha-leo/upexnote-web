"""UpexNote Premium Web: API isolada e versionada, sem armazenamento de mídia."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import time
import uuid
from collections.abc import Generator
from typing import Annotated, Literal

from argon2 import PasswordHasher, exceptions as argon_errors
from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import and_, func, or_, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .db import Base, engine_for, require_database_url, session_factory
from .models import AuthSession, Change, Entity, Membership, User, Workspace

COOKIE = "upexnote_web_session"
SESSION_SECONDS = 12 * 3600
ALLOWED_KINDS = {
    "transcript.raw", "transcript.clean", "document.preview",
    "notebook.collection", "notebook.note", "notebook.annotation",
    "notebook.reference", "notebook.keyword", "notebook.glossary",
}
MEDIA_KEYS = ("audio", "video", "blob", "file_path", "source_path", "local_path",
              "api_key", "api_secret", "credential", "recording", "base64_media")
MAX_BODY = 500_000
MAX_ATTRIBUTES = 32_768
PH = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=2)

def milliseconds() -> int:
    return int(time.time() * 1000)

def uid() -> str:
    return str(uuid.uuid4())

def serialize_entity(e: Entity) -> dict:
    return {
        "id": e.id, "workspace_id": e.workspace_id, "kind": e.kind,
        "title": e.title, "body": e.body, "source_id": e.source_id,
        "parent_id": e.parent_id, "attributes": e.attributes or {},
        "revision": e.revision, "created_ms": e.created_ms,
        "updated_ms": e.updated_ms, "deleted_ms": e.deleted_ms,
    }

class RegisterIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(min_length=4, max_length=254)
    password: str = Field(min_length=12, max_length=128)
    display_name: str = Field(min_length=1, max_length=120)

class LoginIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str
    password: str

class EntityIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: uuid.UUID
    operation_id: uuid.UUID
    kind: str
    title: str = Field(min_length=1, max_length=260)
    body: str = Field(default="", max_length=MAX_BODY)
    source_id: uuid.UUID | None = None
    parent_id: uuid.UUID | None = None
    attributes: dict = Field(default_factory=dict)

class EntityPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    operation_id: uuid.UUID
    base_revision: int = Field(ge=1)
    title: str = Field(min_length=1, max_length=260)
    body: str = Field(max_length=MAX_BODY)
    attributes: dict = Field(default_factory=dict)

class EntityDelete(BaseModel):
    model_config = ConfigDict(extra="forbid")
    operation_id: uuid.UUID
    base_revision: int = Field(ge=1)

def normalize_email(value: str) -> str:
    email = value.strip().lower()
    if len(email) > 254 or len(email) < 5 or "@" not in email or " " in email:
        raise HTTPException(422, "Email inválido")
    return email

def check_attributes(attributes: dict) -> None:
    raw = json.dumps(attributes, ensure_ascii=False)
    if len(raw.encode("utf-8")) > MAX_ATTRIBUTES:
        raise HTTPException(422, "Metadados grandes demais")
    def validate(value: object, depth: int = 0) -> None:
        if depth > 10:
            raise HTTPException(422, "Metadados com profundidade excessiva")
        if isinstance(value, dict):
            for key, item in value.items():
                if any(disallowed in str(key).lower() for disallowed in MEDIA_KEYS):
                    raise HTTPException(422, "Metadados de mídia local ou credenciais não são sincronizáveis")
                validate(item, depth + 1)
        elif isinstance(value, list):
            for item in value: validate(item, depth + 1)
    validate(attributes)

def encode_cursor(created_ms: int, entity_id: str) -> str:
    return base64.urlsafe_b64encode(json.dumps([created_ms, entity_id]).encode()).decode().rstrip("=")

def decode_cursor(cursor: str) -> tuple[int, str]:
    try:
        raw = base64.urlsafe_b64decode(cursor + "=" * (-len(cursor) % 4))
        created_ms, entity_id = json.loads(raw)
        uuid.UUID(entity_id)
        if not isinstance(created_ms, int):
            raise ValueError()
        return created_ms, entity_id
    except Exception as exc:
        raise HTTPException(422, "Cursor de paginação inválido") from exc

def create_app(database_url: str | None = None, session_secret: str | None = None) -> FastAPI:
    environment = os.environ.get("APP_ENV", "development")
    url = database_url or require_database_url()
    secret = session_secret or os.environ.get("SESSION_SECRET", "")
    if len(secret) < 32:
        raise RuntimeError("SESSION_SECRET precisa de pelo menos 32 caracteres")
    engine = engine_for(url)
    sessions = session_factory(engine)
    if environment != "production":
        Base.metadata.create_all(engine)  # somente desenvolvimento/testes; produção usa migrações
    app = FastAPI(title="UpexNote Web API", version="0.1.0", docs_url=None if environment == "production" else "/api/docs")
    signer = URLSafeTimedSerializer(secret, salt="upexnote-web")
    cookie_secure = os.environ.get("COOKIE_SECURE", "true" if environment == "production" else "false").lower() == "true"
    if environment == "production" and not cookie_secure:
        raise RuntimeError("Cookies Secure são obrigatórios em produção")

    @app.middleware("http")
    async def headers(request: Request, call_next):
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Frame-Options"] = "DENY"
        return response

    def get_db() -> Generator[Session, None, None]:
        with sessions() as db:
            yield db

    def credentials(request: Request, db: Session = Depends(get_db)) -> tuple[User, AuthSession]:
        token = request.cookies.get(COOKIE)
        if not token:
            raise HTTPException(401, "Autenticação necessária")
        try:
            payload = signer.loads(token, max_age=SESSION_SECONDS)
            sub, sid = str(payload["sub"]), str(payload["sid"])
        except (BadSignature, SignatureExpired, KeyError, TypeError) as exc:
            raise HTTPException(401, "Sessão expirada") from exc
        session = db.get(AuthSession, sid)
        if not session or session.user_id != sub or session.revoked_ms is not None or session.expires_ms < milliseconds():
            raise HTTPException(401, "Sessão expirada ou revogada")
        user = db.get(User, sub)
        if user is None:
            raise HTTPException(401, "Sessão inválida")
        return user, session

    def csrf_value(sid: str) -> str:
        return hmac.new(secret.encode(), ("csrf:" + sid).encode(), hashlib.sha256).hexdigest()

    def require_csrf(
        request: Request,
        auth: tuple[User, AuthSession] = Depends(credentials),
        x_csrf_token: str | None = Header(default=None),
    ) -> tuple[User, AuthSession]:
        if not x_csrf_token or not hmac.compare_digest(x_csrf_token, csrf_value(auth[1].id)):
            raise HTTPException(403, "Token anti-CSRF ausente ou inválido")
        return auth

    def issue_cookie(response: Response, user: User, db: Session):
        stamp = milliseconds()
        sid = uid()
        db.add(AuthSession(id=sid, user_id=user.id, created_ms=stamp,
                           expires_ms=stamp + SESSION_SECONDS * 1000))
        db.commit()
        token = signer.dumps({"sub": user.id, "sid": sid})
        response.set_cookie(COOKIE, token, httponly=True, secure=cookie_secure,
                            samesite="strict", path="/api", max_age=SESSION_SECONDS)
        return {"user": {"id": user.id, "email": user.email, "display_name": user.display_name},
                "csrf": csrf_value(sid), "workspaces": user_workspaces(db, user.id)}

    def user_workspaces(db: Session, user_id: str) -> list[dict]:
        rows = db.execute(select(Workspace, Membership.role)
                          .join(Membership, Workspace.id == Membership.workspace_id)
                          .where(Membership.user_id == user_id)).all()
        return [{"id": w.id, "name": w.name, "role": role} for w, role in rows]

    def authorize(db: Session, workspace_id: str, user: User) -> None:
        if not db.get(Membership, (workspace_id, user.id)):
            raise HTTPException(404, "Workspace não encontrado")

    def entity_for(db: Session, workspace_id: str, entity_id: str) -> Entity:
        item = db.get(Entity, entity_id)
        if not item or item.workspace_id != workspace_id:
            raise HTTPException(404, "Entidade não encontrada")
        return item

    def prior_change(db: Session, workspace_id: str, op_id: str) -> Change | None:
        return db.scalar(select(Change).where(Change.workspace_id == workspace_id,
                                               Change.operation_id == op_id))

    def change(db: Session, e: Entity, operation: str, op_id: str) -> None:
        db.add(Change(workspace_id=e.workspace_id, entity_id=e.id, operation_id=op_id,
                      operation=operation, revision=e.revision, created_ms=milliseconds(),
                      snapshot=serialize_entity(e)))

    @app.get("/api/v1/health")
    def health() -> dict:
        return {"status": "ok", "application": "upexnote-web", "version": "0.1.0"}

    @app.post("/api/v1/auth/register", status_code=201)
    def register(body: RegisterIn, response: Response, db: Session = Depends(get_db)):
        if environment == "production":
            raise HTTPException(403, "Registro público ainda não habilitado em produção")
        email = normalize_email(body.email)
        if db.scalar(select(User.id).where(User.email == email)):
            raise HTTPException(409, "Conta já existente")
        stamp = milliseconds()
        user = User(id=uid(), email=email, display_name=body.display_name.strip(),
                    password_hash=PH.hash(body.password), created_ms=stamp)
        workspace = Workspace(id=uid(), name="Meu workspace", created_ms=stamp)
        db.add_all([user, workspace])
        db.flush()
        db.add(Membership(user_id=user.id, workspace_id=workspace.id, role="owner"))
        db.commit()
        return issue_cookie(response, user, db)

    @app.post("/api/v1/auth/login")
    def login(body: LoginIn, response: Response, db: Session = Depends(get_db)):
        user = db.scalar(select(User).where(User.email == normalize_email(body.email)))
        if not user:
            raise HTTPException(401, "Credenciais inválidas")
        try:
            valid = PH.verify(user.password_hash, body.password)
        except (argon_errors.VerifyMismatchError, argon_errors.VerificationError,
                argon_errors.InvalidHashError):
            valid = False
        if not valid:
            raise HTTPException(401, "Credenciais inválidas")
        return issue_cookie(response, user, db)

    @app.get("/api/v1/auth/me")
    def me(auth: tuple[User, AuthSession] = Depends(credentials), db: Session = Depends(get_db)):
        user, session = auth
        return {"user": {"id": user.id, "email": user.email, "display_name": user.display_name},
                "workspaces": user_workspaces(db, user.id), "csrf": csrf_value(session.id)}

    @app.post("/api/v1/auth/logout")
    def logout(response: Response, auth: tuple[User, AuthSession] = Depends(require_csrf),
               db: Session = Depends(get_db)):
        auth[1].revoked_ms = milliseconds()
        db.commit()
        response.delete_cookie(COOKIE, path="/api")
        return {"ok": True}

    @app.get("/api/v1/workspaces/{workspace_id}/summary")
    def workspace_summary(workspace_id: str,
                          auth: tuple[User, AuthSession] = Depends(credentials),
                          db: Session = Depends(get_db)):
        authorize(db, workspace_id, auth[0])
        grouped = db.execute(select(Entity.kind, func.count(Entity.id))
                .where(Entity.workspace_id == workspace_id, Entity.deleted_ms.is_(None))
                .group_by(Entity.kind)).all()
        counts = {kind: amount for kind, amount in grouped}
        return {
            "transcriptions_total": counts.get("transcript.raw", 0),
            "clean_total": counts.get("transcript.clean", 0),
            "notebooks_total": counts.get("notebook.collection", 0),
            "notes_total": counts.get("notebook.note", 0),
            # Ausentes do contrato inicial, nunca inventar métricas.
            "cost_total": None, "audio_processed_seconds": None,
            "avg_processing_seconds": None, "by_engine": [],
        }

    @app.get("/api/v1/workspaces/{workspace_id}/entities")
    def list_entities(workspace_id: str, kind: str | None = None, q: str = "", source_id: str | None = None, cursor: str | None = None,
                      limit: int = 20, auth: tuple[User, AuthSession] = Depends(credentials),
                      db: Session = Depends(get_db)):
        authorize(db, workspace_id, auth[0])
        if limit < 1 or limit > 50:
            raise HTTPException(422, "Limite entre 1 e 50")
        if kind and kind not in ALLOWED_KINDS:
            raise HTTPException(422, "Tipo desconhecido")
        stmt = select(Entity).where(Entity.workspace_id == workspace_id, Entity.deleted_ms.is_(None))
        if kind: stmt = stmt.where(Entity.kind == kind)
        if source_id:
            try: uuid.UUID(source_id)
            except ValueError as exc: raise HTTPException(422, "Origem inválida") from exc
            stmt = stmt.where(Entity.source_id == source_id)
        if q:
            if len(q) > 100:
                raise HTTPException(422, "Busca extensa demais")
            stmt = stmt.where(Entity.title.ilike("%" + q.replace("%", r"\%").replace("_",r"\_") + "%", escape="\\"))
        if cursor:
            ms, entity_id = decode_cursor(cursor)
            stmt = stmt.where(or_(Entity.created_ms < ms,
                                  and_(Entity.created_ms == ms, Entity.id < entity_id)))
        stmt = stmt.order_by(Entity.created_ms.desc(), Entity.id.desc()).limit(limit + 1)
        rows = db.scalars(stmt).all()
        has_more = len(rows) > limit
        visible = rows[:limit]
        next_cursor = encode_cursor(visible[-1].created_ms, visible[-1].id) if has_more and visible else None
        return {"items": [serialize_entity(item) for item in visible], "next_cursor": next_cursor}

    @app.get("/api/v1/workspaces/{workspace_id}/entities/{entity_id}")
    def read_entity(workspace_id: str, entity_id: str,
                    auth: tuple[User, AuthSession] = Depends(credentials), db: Session = Depends(get_db)):
        authorize(db, workspace_id, auth[0])
        entity = entity_for(db, workspace_id, entity_id)
        if entity.deleted_ms is not None:
            raise HTTPException(404, "Entidade removida")
        return serialize_entity(entity)

    @app.post("/api/v1/workspaces/{workspace_id}/entities", status_code=201)
    def create_entity(workspace_id: str, body: EntityIn,
                      auth: tuple[User, AuthSession] = Depends(require_csrf),
                      db: Session = Depends(get_db)):
        authorize(db, workspace_id, auth[0])
        if body.kind not in ALLOWED_KINDS:
            raise HTTPException(422, "Tipo não sincronizável")
        check_attributes(body.attributes)
        if body.kind == "transcript.clean" and not body.source_id:
            raise HTTPException(422, "CLEAN requer origem RAW")
        if body.kind == "document.preview" and not body.source_id:
            raise HTTPException(422, "Prévia requer origem")
        for link in [body.source_id, body.parent_id]:
            if link:
                parent = entity_for(db, workspace_id, str(link))
                if parent.deleted_ms is not None:
                    raise HTTPException(422, "Origem ou pai removido")
        op = str(body.operation_id)
        past = prior_change(db, workspace_id, op)
        if past:
            return past.snapshot
        entity_id = str(body.id)
        if db.get(Entity, entity_id):
            raise HTTPException(409, "ID de entidade já utilizado")
        stamp = milliseconds()
        entity = Entity(id=entity_id, workspace_id=workspace_id, kind=body.kind,
                        title=body.title, body=body.body, source_id=str(body.source_id) if body.source_id else None,
                        parent_id=str(body.parent_id) if body.parent_id else None,
                        attributes=body.attributes, revision=1, created_ms=stamp, updated_ms=stamp)
        db.add(entity)
        db.flush()
        change(db, entity, "create", op)
        db.commit()
        return serialize_entity(entity)

    @app.patch("/api/v1/workspaces/{workspace_id}/entities/{entity_id}")
    def update_entity(workspace_id: str, entity_id: str, body: EntityPatch,
                      auth: tuple[User, AuthSession] = Depends(require_csrf),
                      db: Session = Depends(get_db)):
        authorize(db, workspace_id, auth[0])
        check_attributes(body.attributes)
        past = prior_change(db, workspace_id, str(body.operation_id))
        if past:
            return past.snapshot
        entity = entity_for(db, workspace_id, entity_id)
        if entity.deleted_ms is not None:
            raise HTTPException(404, "Entidade removida")
        if entity.kind == "transcript.raw":
            raise HTTPException(409, "RAW é imutável. Crie uma camada CLEAN derivada.")
        if entity.revision != body.base_revision:
            raise HTTPException(409, detail={"reason": "revision_conflict", "server": serialize_entity(entity)})
        entity.title = body.title
        entity.body = body.body
        entity.attributes = body.attributes
        entity.revision += 1
        entity.updated_ms = milliseconds()
        change(db, entity, "update", str(body.operation_id))
        db.commit()
        return serialize_entity(entity)

    @app.delete("/api/v1/workspaces/{workspace_id}/entities/{entity_id}")
    def delete_entity(workspace_id: str, entity_id: str, body: EntityDelete,
                      auth: tuple[User, AuthSession] = Depends(require_csrf),
                      db: Session = Depends(get_db)):
        authorize(db, workspace_id, auth[0])
        past = prior_change(db, workspace_id, str(body.operation_id))
        if past:
            return past.snapshot
        entity = entity_for(db, workspace_id, entity_id)
        if entity.revision != body.base_revision:
            raise HTTPException(409, detail={"reason": "revision_conflict", "server": serialize_entity(entity)})
        if entity.deleted_ms is not None:
            return serialize_entity(entity)
        entity.deleted_ms = milliseconds()
        entity.updated_ms = entity.deleted_ms
        entity.revision += 1
        change(db, entity, "delete", str(body.operation_id))
        db.commit()
        return serialize_entity(entity)

    @app.get("/api/v1/workspaces/{workspace_id}/changes")
    def pull_changes(workspace_id: str, after: int = 0, limit: int = 100,
                     auth: tuple[User, AuthSession] = Depends(credentials), db: Session = Depends(get_db)):
        authorize(db, workspace_id, auth[0])
        if after < 0 or limit < 1 or limit > 200:
            raise HTTPException(422, "Cursor ou limite inválido")
        changes = db.scalars(select(Change).where(Change.workspace_id == workspace_id,
                                                 Change.seq > after).order_by(Change.seq).limit(limit + 1)).all()
        visible = changes[:limit]
        return {"changes": [{"seq": x.seq, "operation": x.operation,
                             "entity": x.snapshot, "revision": x.revision}
                            for x in visible],
                "next_cursor": visible[-1].seq if visible else after,
                "has_more": len(changes) > limit}

    return app

# Import only when the server is explicitly started with configured environment.
# Tests construct their own app with isolated database and secret.
if os.getenv("DATABASE_URL") and os.getenv("SESSION_SECRET"):
    app = create_app()
else:
    app = FastAPI(title="UpexNote Web API — configuração local pendente")
    @app.get("/api/v1/health")
    def config_health():
        raise HTTPException(503, "Configurar DATABASE_URL e SESSION_SECRET")
