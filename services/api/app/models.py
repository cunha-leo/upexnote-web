from __future__ import annotations

from sqlalchemy import Boolean, ForeignKey, Index, Integer, JSON, String, Text, UniqueConstraint, BigInteger
from sqlalchemy.orm import Mapped, mapped_column
from .db import Base

class User(Base):
    __tablename__ = "web_users"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    created_ms: Mapped[int] = mapped_column(BigInteger, nullable=False)

class AuthSession(Base):
    __tablename__ = "web_sessions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("web_users.id"), nullable=False, index=True)
    expires_ms: Mapped[int] = mapped_column(BigInteger, nullable=False)
    revoked_ms: Mapped[int | None] = mapped_column(BigInteger)
    created_ms: Mapped[int] = mapped_column(BigInteger, nullable=False)

class Workspace(Base):
    __tablename__ = "web_workspaces"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    created_ms: Mapped[int] = mapped_column(BigInteger, nullable=False)

class Membership(Base):
    __tablename__ = "web_memberships"
    workspace_id: Mapped[str] = mapped_column(ForeignKey("web_workspaces.id"), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("web_users.id"), primary_key=True)
    role: Mapped[str] = mapped_column(String(20), nullable=False, default="owner")

class Entity(Base):
    __tablename__ = "web_knowledge_entities"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("web_workspaces.id"), nullable=False, index=True)
    kind: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(260), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False, default="")
    source_id: Mapped[str | None] = mapped_column(String(36))
    parent_id: Mapped[str | None] = mapped_column(String(36))
    attributes: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    revision: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_ms: Mapped[int] = mapped_column(BigInteger, nullable=False)
    updated_ms: Mapped[int] = mapped_column(BigInteger, nullable=False)
    deleted_ms: Mapped[int | None] = mapped_column(BigInteger)
    __table_args__ = (
        Index("web_entities_tenant_kind_created", "workspace_id", "kind", "created_ms", "id"),
    )

class Change(Base):
    __tablename__ = "web_change_log"
    seq: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("web_workspaces.id"), nullable=False)
    entity_id: Mapped[str] = mapped_column(ForeignKey("web_knowledge_entities.id"), nullable=False)
    operation_id: Mapped[str] = mapped_column(String(36), nullable=False)
    revision: Mapped[int] = mapped_column(Integer, nullable=False)
    operation: Mapped[str] = mapped_column(String(16), nullable=False)
    snapshot: Mapped[dict] = mapped_column(JSON, nullable=False)
    created_ms: Mapped[int] = mapped_column(BigInteger, nullable=False)
    __table_args__ = (
        UniqueConstraint("workspace_id", "operation_id", name="web_change_idempotent_op"),
        Index("web_change_tenant_seq", "workspace_id", "seq"),
    )
