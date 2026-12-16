"""UpexNote Premium Web: API isolada e versionada, sem armazenamento de mídia."""
from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import json
import os
import re
from pathlib import Path
import tempfile
import time
import uuid
from collections.abc import Generator
from typing import Annotated, Literal

from argon2 import PasswordHasher, exceptions as argon_errors
from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import and_, func, or_, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .db import Base, engine_for, require_database_url, session_factory
from .models import AuthSession, Change, Entity, Membership, User, Workspace
from . import processing, localfirst

COOKIE = "upexnote_web_session"
SESSION_SECONDS = 12 * 3600
ALLOWED_KINDS = {
    "transcript.raw", "transcript.clean", "document.preview",
    "notebook.collection", "notebook.note", "notebook.annotation",
    "notebook.reference", "notebook.keyword", "notebook.glossary",
    "notebook.link", "notebook.version",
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

class UrlTranscribeIn(BaseModel):
    model_config = ConfigDict(extra='forbid')
    url: str = Field(min_length=16, max_length=1800)
    title: str = Field(min_length=1, max_length=260)
    operation_id: uuid.UUID
    confirm_cloud: bool = False

class LocalFirstCredentialIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(pattern=r"^[A-Z][A-Z0-9_]*_API_KEY$", max_length=80)
    secret: str = Field(min_length=1, max_length=2048)


class LocalFirstSettingsIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    directory: str = Field(min_length=2, max_length=500)
    organize: bool


class GeneratePreviewIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    raw_id: uuid.UUID
    clean_id: uuid.UUID | None = None
    operation_id: uuid.UUID
    profile: str = "Resumido"
    model: str = "gpt-4.1-mini"
    confirm_cloud: bool = False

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

def create_app(database_url: str | None = None, session_secret: str | None = None,
               *, environment_override: str | None = None,
               static_dir: str | None = None) -> FastAPI:
    environment = environment_override or os.environ.get("APP_ENV", "development")
    url = database_url or require_database_url()
    if environment == "production" and not url.startswith("postgresql+psycopg://"):
        raise RuntimeError("SaaS em produção exige PostgreSQL em schema isolado")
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

    @app.get("/api/v1/workspaces/{workspace_id}/processing/capabilities")
    def processing_capabilities(workspace_id: str,
                                auth: tuple[User, AuthSession] = Depends(credentials),
                                db: Session = Depends(get_db)):
        authorize(db, workspace_id, auth[0])
        local = localfirst.engines() if environment != "production" and localfirst.enabled() else None
        return {"openai_ready": processing.configured(),
                "url_transcription_ready": processing.assemblyai_ready(),
                "media_proxy_enabled": environment != "production",
                "localfirst_ready": bool(local),
                "localfirst_engines": local["transcription"] if local else [],
                "localfirst_format_engines": local["formatting"] if local else [],
                "localfirst_credentials": local["credentials"] if local else [],
                "localfirst_storage": local["storage"] if local else None,
                "cost_notice": processing.cost_notice() or ("Valores cobrados pelos provedores conforme o motor selecionado; confirme antes de enviar." if local else "Tarifa não configurada: operações pagas indisponíveis."),
                "transcription_models": sorted(processing.STT_MODELS),
                "summary_models": sorted(processing.SUMMARY_MODELS),
                "max_media_bytes": localfirst.MAX_LOCAL_MEDIA_BYTES if local else processing.MAX_MEDIA_BYTES,
                "max_summary_chars": 65_000}

    @app.post("/api/v1/workspaces/{workspace_id}/localfirst/pick-destination")
    def localfirst_pick_destination(
        workspace_id: str,
        auth: tuple[User, AuthSession] = Depends(require_csrf),
        db: Session = Depends(get_db),
    ):
        authorize(db, workspace_id, auth[0])
        if environment == "production" or not localfirst.enabled():
            raise HTTPException(404, "Seleção de pasta só disponível no computador local.")
        return localfirst.pick_destination()

    @app.post("/api/v1/workspaces/{workspace_id}/localfirst/settings")
    def localfirst_settings(
        workspace_id: str, body: LocalFirstSettingsIn,
        auth: tuple[User, AuthSession] = Depends(require_csrf),
        db: Session = Depends(get_db),
    ):
        authorize(db, workspace_id, auth[0])
        if environment == "production" or not localfirst.enabled():
            raise HTTPException(404, "Ajuste de pasta disponível somente no Desktop local.")
        return localfirst.update_settings(body.directory, body.organize)

    @app.post("/api/v1/workspaces/{workspace_id}/localfirst/credential")
    def update_localfirst_credential(
        workspace_id: str, body: LocalFirstCredentialIn,
        auth: tuple[User, AuthSession] = Depends(require_csrf),
        db: Session = Depends(get_db),
    ):
        authorize(db, workspace_id, auth[0])
        if environment == "production" or not localfirst.enabled():
            raise HTTPException(404, "Credenciais locais indisponíveis na hospedagem Web.")
        return localfirst.update_credential(body.name, body.secret)

    @app.post("/api/v1/workspaces/{workspace_id}/processing/transcribe", status_code=201)
    async def process_transcription(
        workspace_id: str, request: Request, model: str = "gpt-4o-transcribe",
        x_file_name: str | None = Header(default=None),
        x_local_destination: str | None = Header(default=None),
        x_consent_cloud: str | None = Header(default=None),
        x_operation_id: str | None = Header(default=None),
        auth: tuple[User, AuthSession] = Depends(require_csrf),
        db: Session = Depends(get_db),
    ):
        from urllib.parse import unquote
        authorize(db, workspace_id, auth[0])
        # Original WAV/MP4 must NOT transit the UpexFlow VPS by default.
        # Direct-to-provider or other privacy-compliant transfer is not yet authorized.
        if environment == "production":
            raise HTTPException(403, "Transcrição de mídia bloqueada até definição de transporte compatível com a política local-first.")
        if x_consent_cloud != "yes":
            raise HTTPException(422, "Confirme o envio deste arquivo ao provedor de transcrição.")
        if request.headers.get("transfer-encoding", "").lower() == "chunked" and not request.headers.get("content-length"):
            raise HTTPException(411, "Envie arquivo com tamanho declarado para aplicar limite de mídia.")
        if not x_operation_id:
            raise HTTPException(422, "Identificador de operação obrigatório.")
        try:
            op = str(uuid.UUID(x_operation_id))
        except ValueError as exc:
            raise HTTPException(422, "Identificador de operação inválido.") from exc
        prior = prior_change(db, workspace_id, op)
        if prior:
            return prior.snapshot
        use_local = localfirst.enabled()
        max_bytes = localfirst.MAX_LOCAL_MEDIA_BYTES if use_local else processing.MAX_MEDIA_BYTES
        content_length = request.headers.get("content-length")
        if content_length and content_length.isdecimal() and int(content_length) > max_bytes:
            raise HTTPException(413, "Arquivo acima do limite autorizado para o motor.")
        filename = unquote(x_file_name or "")
        mime = request.headers.get("content-type", "")
        if not use_local and x_local_destination:
            raise HTTPException(422, "O destino local só é aceito no computador.")
        if not use_local and model not in processing.STT_MODELS:
            raise HTTPException(422, "Motor de transcrição não habilitado.")
        if not use_local and not processing.configured():
            raise HTTPException(503, "Configure o provedor no servidor antes de transcrever.")
        result = None
        if use_local:
            # Original media stays on Windows; stream to a temporary local file.
            processing.check_media(filename, mime, b"x")
            local_engines = {item["id"]: item for item in localfirst.engines()["transcription"]}
            if model not in local_engines:
                raise HTTPException(422, "Motor não cadastrado no Local First.")
            if not local_engines[model]["ready"]:
                raise HTTPException(503, "A chave do motor não está configurada no cofre do Windows.")
            stem = re.sub(r"[^a-zA-Z0-9_.-]", "_", filename.rsplit(".", 1)[0])[:85]
            extension = filename.rsplit(".", 1)[-1].lower()
            with tempfile.TemporaryDirectory(prefix="upexnote-web-local-") as tempdir:
                source = Path(tempdir) / (f"{stem}_{uuid.uuid4().hex[:10]}.{extension}")
                received = 0
                with source.open("wb") as output:
                    async for part in request.stream():
                        received += len(part)
                        if received > max_bytes:
                            raise HTTPException(413, "Arquivo acima do limite local de 1 GB.")
                        output.write(part)
                if received == 0:
                    raise HTTPException(422, "O arquivo está vazio.")
                destination = unquote(x_local_destination) if x_local_destination else None
                result = await asyncio.to_thread(localfirst.transcribe_file, source, model, destination)
            text_result = result["raw"]
            if not text_result or len(text_result) > MAX_BODY:
                raise HTTPException(413, "RAW resultante excede o limite da Biblioteca.")
        else:
            content = await request.body()
            if len(content) > max_bytes:
                raise HTTPException(413, "Arquivo acima do limite autorizado para o motor.")
            processing.check_media(filename, mime, content)
            text_result = await processing.transcribe_audio(filename, mime, content, model)
        stamp = milliseconds()
        metadata = (
            {"origin": "web_localfirst_stt", "provider": result["provider"],
             "engine": result["engine"], "model": result["model"],
             "duration_s": result.get("duration_s"), "cost_usd": result.get("cost_usd"),
             "processing_s": result.get("processing_s"),
             "language": result.get("language"), "media_persisted": False,
             "local_first_storage": True,
             "storage_fallback": bool(result.get("storage_fallback")),
             "clean_path": result.get("clean_path"),
             "destination_selected": bool(result.get("destination_selected"))}
            if result else
            {"origin": "web_cloud_stt", "provider": "OpenAI", "engine": model, "media_persisted": False}
        )
        entity = Entity(
            id=uid(), workspace_id=workspace_id, kind="transcript.raw",
            title=filename.rsplit(".", 1)[0][:260], body=text_result,
            source_id=None, parent_id=None, revision=1, created_ms=stamp,
            updated_ms=stamp, attributes=metadata,
        )
        db.add(entity)
        db.flush()
        change(db, entity, "create", op)
        if result and result.get("clean"):
            if len(result["clean"]) <= MAX_BODY:
                clean = Entity(
                    id=uid(), workspace_id=workspace_id, kind="transcript.clean",
                    title=entity.title, body=result["clean"], source_id=entity.id,
                    parent_id=None, revision=1, created_ms=stamp, updated_ms=stamp,
                    attributes={"origin": "localfirst_engine_clean", "engine": model},
                )
                db.add(clean)
                db.flush()
                change(db, clean, "create", uid())
        db.commit()
        return serialize_entity(entity)

    @app.post("/api/v1/workspaces/{workspace_id}/processing/transcribe-url", status_code=201)
    async def process_transcription_url(
        workspace_id: str, body: UrlTranscribeIn,
        auth: tuple[User, AuthSession] = Depends(require_csrf),
        db: Session = Depends(get_db),
    ):
        authorize(db, workspace_id, auth[0])
        if not body.confirm_cloud:
            raise HTTPException(422, "Confirme o envio da URL de mídia pública ao provedor.")
        processing.validate_remote_media_url(body.url)
        op = str(body.operation_id)
        past = prior_change(db, workspace_id, op)
        if past:
            return past.snapshot
        if not processing.assemblyai_ready():
            raise HTTPException(503, "Transcrição de URL indisponível: configure o provedor e aviso de custo.")
        transcript, actual_model = await processing.transcribe_public_url(body.url)
        stamp = milliseconds()
        entity = Entity(
            id=uid(), workspace_id=workspace_id, kind="transcript.raw",
            title=body.title, body=transcript, source_id=None, parent_id=None,
            revision=1, created_ms=stamp, updated_ms=stamp,
            attributes={"origin": "web_direct_url_stt", "provider": "AssemblyAI",
                        "engine": actual_model, "media_persisted": False,
                        "media_transited_upexflow": False},
        )
        db.add(entity)
        db.flush()
        change(db, entity, "create", op)
        db.commit()
        return serialize_entity(entity)

    @app.post("/api/v1/workspaces/{workspace_id}/processing/preview", status_code=201)
    async def process_preview(
        workspace_id: str, body: GeneratePreviewIn,
        auth: tuple[User, AuthSession] = Depends(require_csrf),
        db: Session = Depends(get_db),
    ):
        authorize(db, workspace_id, auth[0])
        if not body.confirm_cloud:
            raise HTTPException(422, "Confirme o envio do texto ao provedor de resumo.")
        use_local = localfirst.enabled()
        if use_local:
            if body.profile not in ("detalhado", "resumo_tecnico", "estudo"):
                raise HTTPException(422, "Perfil do Local First indisponível.")
            valid_engines = {x["id"]: x for x in localfirst.engines()["formatting"]}
            if body.model not in valid_engines:
                raise HTTPException(422, "Motor do Local First indisponível.")
            if not valid_engines[body.model]["ready"]:
                raise HTTPException(503, "A credencial deste motor não está configurada no cofre do Windows.")
        elif body.profile not in processing.PROFILES or body.model not in processing.SUMMARY_MODELS:
            raise HTTPException(422, "Modelo ou perfil de resumo indisponível.")
        op = str(body.operation_id)
        prior = prior_change(db, workspace_id, op)
        if prior:
            return prior.snapshot
        raw = entity_for(db, workspace_id, str(body.raw_id))
        if raw.deleted_ms is not None or raw.kind != "transcript.raw":
            raise HTTPException(422, "Origem RAW inválida.")
        source = raw
        if body.clean_id is not None:
            clean = entity_for(db, workspace_id, str(body.clean_id))
            if clean.deleted_ms is not None or clean.kind != "transcript.clean" or clean.source_id != raw.id:
                raise HTTPException(422, "CLEAN não pertence à transcrição.")
            source = clean
        if use_local:
            generated = await asyncio.to_thread(
                localfirst.format_text, source.body, body.model, body.profile
            )
            # Desktop emits a structured document, not fabricated Markdown.
            summary = json.dumps(generated["document"], ensure_ascii=False)
            title = str(generated["document"].get("title") or raw.title).strip()[:260]
            attributes = {
                "origin": "localfirst_structured_format",
                "provider": generated["provider"],
                "engine": body.model, "model": generated["model"],
                "profile": body.profile, "source_text_id": source.id,
                "structure": "localfirst-json-v1",
            }
        else:
            if not processing.configured():
                raise HTTPException(503, "Configure o motor e seu aviso de custo antes de gerar resumo.")
            summary = await processing.summarize_text(source.body, body.profile, body.model)
            title = (raw.title + " — Resumo")[:260]
            attributes = {
                "origin": "web_cloud_summary", "provider": "OpenAI",
                "engine": body.model, "profile": body.profile,
                "source_text_id": source.id,
            }
        if not summary.strip() or len(summary) > MAX_BODY:
            raise HTTPException(413, "A prévia excede o limite da Biblioteca.")
        stamp = milliseconds()
        document = Entity(
            id=uid(), workspace_id=workspace_id, kind="document.preview",
            title=title, body=summary,
            source_id=raw.id, parent_id=None, revision=1,
            created_ms=stamp, updated_ms=stamp, attributes=attributes,
        )
        db.add(document)
        db.flush()
        change(db, document, "create", op)
        db.commit()
        return serialize_entity(document)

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
        # RAW already contains grounded engine/cost/duration metadata from the
        # original Desktop worker. Aggregate only recorded values, never
        # estimate missing prices or processing time.
        by_engine: dict[str, dict] = {}
        for attrs in db.scalars(select(Entity.attributes).where(
            Entity.workspace_id == workspace_id, Entity.deleted_ms.is_(None),
            Entity.kind == "transcript.raw"
        )).yield_per(200):
            fields = attrs if isinstance(attrs, dict) else {}
            label = str(fields.get("engine") or fields.get("provider") or "Sem motor")[:80]
            stat = by_engine.setdefault(label, {
                "engine": label, "transcriptions": 0,
                "cost_sum": 0.0, "cost_count": 0,
                "duration_sum": 0.0, "duration_count": 0,
                "processing_sum": 0.0, "processing_count": 0,
            })
            stat["transcriptions"] += 1
            for key, total_key, count_key in (
                ("cost_usd", "cost_sum", "cost_count"),
                ("duration_s", "duration_sum", "duration_count"),
                ("processing_s", "processing_sum", "processing_count"),
            ):
                value = fields.get(key)
                if type(value) in (int, float) and value >= 0 and value < 1e9:
                    stat[total_key] += value
                    stat[count_key] += 1
        totals = list(by_engine.values())
        costs = [x["cost_sum"] for x in totals if x["cost_count"]]
        durations = [x["duration_sum"] for x in totals if x["duration_count"]]
        times = [x for x in totals if x["processing_count"]]
        return {
            "transcriptions_total": counts.get("transcript.raw", 0),
            "clean_total": counts.get("transcript.clean", 0),
            "notebooks_total": counts.get("notebook.collection", 0),
            "notes_total": counts.get("notebook.note", 0),
            "cost_total": round(sum(costs), 6) if costs else None,
            "audio_processed_seconds": round(sum(durations), 1) if durations else None,
            "avg_processing_seconds": (
                round(sum(x["processing_sum"] for x in times) /
                      sum(x["processing_count"] for x in times), 1)
                if times else None
            ),
            "by_engine": [{
                "engine": x["engine"], "transcriptions": x["transcriptions"],
                "cost_total": round(x["cost_sum"], 6) if x["cost_count"] else None,
                "audio_processed_seconds": round(x["duration_sum"], 1) if x["duration_count"] else None,
                "avg_processing_seconds": round(x["processing_sum"] / x["processing_count"], 1)
                    if x["processing_count"] else None,
            } for x in sorted(totals, key=lambda x:(-x["transcriptions"], x["engine"]))],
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
        source = entity_for(db, workspace_id, str(body.source_id)) if body.source_id else None
        parent = entity_for(db, workspace_id, str(body.parent_id)) if body.parent_id else None
        if (source and source.deleted_ms is not None) or (parent and parent.deleted_ms is not None):
            raise HTTPException(422, "Origem ou pai removido")
        if body.kind == "transcript.clean" and (source is None or source.kind != "transcript.raw"):
            raise HTTPException(422, "CLEAN só pode derivar de RAW")
        if body.kind == "document.preview" and (source is None or source.kind not in {"transcript.raw", "transcript.clean"}):
            raise HTTPException(422, "Prévia requer transcrição de origem")
        if body.kind == "notebook.note" and source and source.kind != "document.preview":
            raise HTTPException(422, "Nota deve referenciar uma prévia estruturada")
        if body.kind in {"notebook.note", "notebook.collection"} and parent and parent.kind != "notebook.collection":
            raise HTTPException(422, "O destino da nota deve ser um Caderno")
        if body.kind in {"notebook.annotation", "notebook.reference", "notebook.glossary",
                         "notebook.keyword", "notebook.link", "notebook.version"}:
            if source is None or source.kind != "notebook.note":
                raise HTTPException(422, "Elemento de estudo exige nota de origem")
        if body.kind == "notebook.link":
            target_id = body.attributes.get("target_id")
            try:
                target_uuid = uuid.UUID(str(target_id))
            except (ValueError, TypeError) as exc:
                raise HTTPException(422, "Destino da ligação inválido") from exc
            target = entity_for(db, workspace_id, str(target_uuid))
            if target.deleted_ms is not None or target.kind != "notebook.note" or target.id == source.id:
                raise HTTPException(422, "Destino da ligação deve ser outra nota válida")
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

    if static_dir:
        # Serve the already-built React bundle in the SAME central API process.
        # This directory is copied at build time; never build or write on the VPS.
        root = Path(static_dir).resolve()
        if not (root / 'index.html').is_file() or not (root / 'assets').is_dir():
            raise RuntimeError('SaaS static bundle is missing or incomplete')
        app.mount('/assets', StaticFiles(directory=root / 'assets'), name='saas-assets')

        @app.get('/{spa_path:path}', include_in_schema=False)
        def serve_spa(spa_path: str):
            # Reject unknown API paths and fake static paths; do not hide 404s
            # behind index.html or allow arbitrary files outside the bundle.
            allowed_routes = {'', 'transcribe', 'library', 'notebooks', 'settings', 'support'}
            if spa_path not in allowed_routes:
                raise HTTPException(404, 'Recurso indisponível')
            return FileResponse(root / 'index.html', media_type='text/html')

    return app

# Import only when the server is explicitly started with configured environment.
# Tests construct their own app with isolated database and secret.
if __package__ == "app" and os.getenv("DATABASE_URL") and os.getenv("SESSION_SECRET"):
    app = create_app()
else:
    app = FastAPI(title="UpexNote Web API — configuração local pendente")
    @app.get("/api/v1/health")
    def config_health():
        raise HTTPException(503, "Configurar DATABASE_URL e SESSION_SECRET")
