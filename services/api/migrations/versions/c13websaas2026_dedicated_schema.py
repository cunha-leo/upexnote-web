"""Move the Web-only tables into a dedicated schema in existing UpexNote PostgreSQL.

Never creates a PostgreSQL instance/database. Operates on the existing DB
only when an authorized operator runs Alembic; no automatic production DDL.
SQLite QA stays in the default test schema.
"""
from alembic import op

revision = "c13websaas2026"
down_revision = "0f0c6b96dbd0"
branch_labels = None
depends_on = None

TABLES = (
    "web_users",
    "web_workspaces",
    "web_knowledge_entities",
    "web_memberships",
    "web_sessions",
    "web_change_log",
)

def upgrade() -> None:
    if op.get_bind().dialect.name != "postgresql":
        return
    op.execute("CREATE SCHEMA IF NOT EXISTS upexnote_saas")
    for table in TABLES:
        op.execute(f"ALTER TABLE IF EXISTS public.{table} SET SCHEMA upexnote_saas")

def downgrade() -> None:
    if op.get_bind().dialect.name != "postgresql":
        return
    # Deliberately keep the schema itself: it may contain later objects.
    for table in reversed(TABLES):
        op.execute(f"ALTER TABLE IF EXISTS upexnote_saas.{table} SET SCHEMA public")
