"""Versioned database schema for UpexNote Premium Web. No production create_all."""
from __future__ import annotations
import os
from logging.config import fileConfig
from alembic import context
from app.db import Base, engine_for
from app import models  # noqa: F401 -- registers mapped tables

config = context.config
if config.config_file_name:
    fileConfig(config.config_file_name)
target_metadata = Base.metadata
url = os.environ.get("DATABASE_URL")
if not url:
    raise RuntimeError("DATABASE_URL is required to generate/apply migrations")
if os.environ.get("APP_ENV") == "production" and not url.startswith("postgresql+psycopg://"):
    raise RuntimeError("Production migrations require PostgreSQL")

def run_migrations_offline() -> None:
    context.configure(url=url, target_metadata=target_metadata, literal_binds=True,
                      compare_type=True, version_table="upexnote_saas_alembic_version")
    with context.begin_transaction():
        context.run_migrations()

def run_migrations_online() -> None:
    # Migration DDL targets public in the immutable initial revision; later
    # revision moves the Web tables into upexnote_saas explicitly.
    engine = engine_for(url, use_saas_schema=False)
    with engine.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata,
                          compare_type=True, version_table="upexnote_saas_alembic_version")
        with context.begin_transaction():
            context.run_migrations()
    engine.dispose()

if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
