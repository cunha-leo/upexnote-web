from __future__ import annotations

import os
from collections.abc import Generator
from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import StaticPool

class Base(DeclarativeBase):
    pass

def engine_for(url: str, *, use_saas_schema: bool = True) -> Engine:
    kwargs = {"pool_pre_ping": True}
    if url.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False}
        if url == "sqlite+pysqlite:///:memory:":
            kwargs["poolclass"] = StaticPool
    if use_saas_schema and url.startswith("postgresql+psycopg://"):
        # Fail closed: runtime SQL can only resolve Web tables in the dedicated schema.
        kwargs["connect_args"] = {"options": "-csearch_path=upexnote_saas"}
    return create_engine(url, **kwargs)

def session_factory(engine: Engine) -> sessionmaker[Session]:
    return sessionmaker(engine, autoflush=False, expire_on_commit=False)

def require_database_url() -> str:
    url = os.environ.get("DATABASE_URL", "")
    env = os.environ.get("APP_ENV", "development")
    if not url:
        raise RuntimeError("DATABASE_URL deve ser configurado explicitamente")
    if env == "production" and not url.startswith("postgresql+psycopg://"):
        raise RuntimeError("Em produção, somente PostgreSQL autenticado é suportado")
    return url
