from typing import Any, Dict, List, Optional
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.meeting import Meeting
from app.models.meeting_highlight import MeetingHighlight


def save_highlights(
    db: Session,
    meeting_id: UUID,
    highlights: List[Dict[str, Any]],
) -> List[MeetingHighlight]:
    meeting = db.get(Meeting, meeting_id)
    if not meeting:
        raise LookupError("Meeting not found.")

    saved: List[MeetingHighlight] = []
    for item in highlights:
        dedup_hash = item["dedup_hash"]
        existing = db.scalar(
            select(MeetingHighlight).where(
                MeetingHighlight.meeting_id == meeting_id,
                MeetingHighlight.dedup_hash == dedup_hash,
            )
        )
        if existing is not None:
            continue

        row = MeetingHighlight(
            meeting_id=meeting_id,
            title=item["title"],
            description=item["description"],
            category=item["category"],
            speaker_label=item.get("speaker_label"),
            source=item.get("source"),
            start_time=item.get("start_time"),
            end_time=item.get("end_time"),
            confidence=item.get("confidence"),
            evidence_text=item["evidence_text"],
            dedup_hash=dedup_hash,
        )
        db.add(row)
        saved.append(row)

    if saved:
        db.commit()
        for row in saved:
            db.refresh(row)
    return saved


def get_meeting_highlights(
    db: Session,
    meeting_id: UUID,
) -> Optional[List[MeetingHighlight]]:
    meeting = db.get(Meeting, meeting_id)
    if not meeting:
        return None

    return list(
        db.scalars(
            select(MeetingHighlight)
            .where(MeetingHighlight.meeting_id == meeting_id)
            .order_by(
                MeetingHighlight.start_time.asc().nullslast(),
                MeetingHighlight.created_at.asc(),
            )
        ).all()
    )
