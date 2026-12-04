"""Add speaker_mappings table for meeting-specific speaker naming

Revision ID: 20261204_0004
Revises: 20261203_0003
Create Date: 2026-12-04 14:45:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "20261204_0004"
down_revision: Union[str, Sequence[str], None] = "20261203_0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "speaker_mappings",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("meeting_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("source", sa.String(length=32), nullable=False),
        sa.Column("original_speaker_label", sa.String(length=64), nullable=False),
        sa.Column("display_name", sa.String(length=128), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["meeting_id"],
            ["meetings.id"],
            name=op.f("fk_speaker_mappings_meeting_id_meetings"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_speaker_mappings")),
        sa.UniqueConstraint(
            "meeting_id",
            "source",
            "original_speaker_label",
            name="uq_speaker_mappings_meeting_source_label",
        ),
    )
    op.create_index(
        op.f("ix_speaker_mappings_meeting_id"),
        "speaker_mappings",
        ["meeting_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        op.f("ix_speaker_mappings_meeting_id"), table_name="speaker_mappings"
    )
    op.drop_table("speaker_mappings")
