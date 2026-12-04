from typing import Dict, List, Optional, Tuple
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.meeting import Meeting
from app.models.speaker_mapping import SpeakerMapping
from app.schemas.speaker_mappings import SpeakerMappingUpsertItem


def normalize_original_label(label: str) -> str:
    cleaned = (label or "").strip()
    if cleaned.startswith("Speaker "):
        cleaned = cleaned[len("Speaker ") :].strip()
    return cleaned


def list_speaker_mappings(
    db: Session, meeting_id: UUID
) -> Optional[List[SpeakerMapping]]:
    meeting = db.get(Meeting, meeting_id)
    if not meeting:
        return None

    return list(
        db.scalars(
            select(SpeakerMapping)
            .where(SpeakerMapping.meeting_id == meeting_id)
            .order_by(
                SpeakerMapping.source.asc(),
                SpeakerMapping.original_speaker_label.asc(),
            )
        ).all()
    )


def get_speaker_map_dict(
    db: Session, meeting_id: UUID
) -> Dict[Tuple[str, str], str]:
    rows = db.scalars(
        select(SpeakerMapping).where(SpeakerMapping.meeting_id == meeting_id)
    ).all()
    return {
        (row.source, normalize_original_label(row.original_speaker_label)): row.display_name
        for row in rows
    }


def upsert_speaker_mappings(
    db: Session,
    meeting_id: UUID,
    items: List[SpeakerMappingUpsertItem],
) -> List[SpeakerMapping]:
    meeting = db.get(Meeting, meeting_id)
    if not meeting:
        raise LookupError("Meeting not found.")

    for item in items:
        orig = normalize_original_label(item.original_speaker_label)
        if not orig:
            continue

        existing = db.scalar(
            select(SpeakerMapping).where(
                SpeakerMapping.meeting_id == meeting_id,
                SpeakerMapping.source == item.source,
                SpeakerMapping.original_speaker_label == orig,
            )
        )

        cleaned_name = (item.display_name or "").strip()
        if not cleaned_name:
            if existing is not None:
                db.delete(existing)
            continue

        if existing is not None:
            existing.display_name = cleaned_name
        else:
            db.add(
                SpeakerMapping(
                    meeting_id=meeting_id,
                    source=item.source,
                    original_speaker_label=orig,
                    display_name=cleaned_name,
                )
            )

    db.commit()
    return list_speaker_mappings(db, meeting_id) or []
