"""Add meeting_highlights table for live meeting highlights

Revision ID: 20261203_0003
Revises: 20261203_0002
Create Date: 2026-12-03 23:27:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "20261203_0003"
down_revision: Union[str, Sequence[str], None] = "20261203_0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "meeting_highlights",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("meeting_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("category", sa.String(length=32), nullable=False),
        sa.Column("speaker_label", sa.String(length=64), nullable=True),
        sa.Column("source", sa.String(length=32), nullable=True),
        sa.Column("start_time", sa.Integer(), nullable=True),
        sa.Column("end_time", sa.Integer(), nullable=True),
        sa.Column("confidence", sa.Float(), nullable=True),
        sa.Column("evidence_text", sa.Text(), nullable=False),
        sa.Column("dedup_hash", sa.String(length=64), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["meeting_id"],
            ["meetings.id"],
            name=op.f("fk_meeting_highlights_meeting_id_meetings"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_meeting_highlights")),
        sa.UniqueConstraint(
            "meeting_id",
            "dedup_hash",
            name="uq_meeting_highlights_meeting_dedup",
        ),
    )
    op.create_index(
        op.f("ix_meeting_highlights_meeting_id"),
        "meeting_highlights",
        ["meeting_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_meeting_highlights_category"),
        "meeting_highlights",
        ["category"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        op.f("ix_meeting_highlights_category"), table_name="meeting_highlights"
    )
    op.drop_index(
        op.f("ix_meeting_highlights_meeting_id"), table_name="meeting_highlights"
    )
    op.drop_table("meeting_highlights")
