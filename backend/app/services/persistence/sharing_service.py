import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import List, Optional
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.action_item import ActionItem as ActionItemModel
from app.models.decision import Decision as DecisionModel
from app.models.meeting import Meeting
from app.models.meeting_note import MeetingNote
from app.models.shared_link import SharedLink
from app.models.transcript_segment import TranscriptSegment
from app.schemas.meeting_notes import ActionItem, DecisionItem, KeyPoint
from app.schemas.shared_links import (
    CreateShareLinkResponse,
    SharedMeetingPublicResponse,
    ShareLinkSummary,
)


def hash_share_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def create_shared_link(
    db: Session,
    *,
    meeting_id: UUID,
    expires_in_hours: Optional[int] = None,
    frontend_base_url: str = "http://localhost:5173",
) -> CreateShareLinkResponse:
    meeting = db.get(Meeting, meeting_id)
    if not meeting:
        raise LookupError("Meeting not found.")

    note = db.scalar(
        select(MeetingNote).where(MeetingNote.meeting_id == meeting_id)
    )
    if not note:
        raise ValueError("Generate meeting notes before creating a share link.")

    now = datetime.now(timezone.utc)

    # Prevent duplicate active links per meeting by retiring prior active links
    existing_active = list(
        db.scalars(
            select(SharedLink).where(
                SharedLink.meeting_id == meeting_id,
                SharedLink.is_active.is_(True),
            )
        ).all()
    )
    for old_link in existing_active:
        old_link.is_active = False
        old_link.revoked_at = now

    raw_token = secrets.token_urlsafe(32)
    token_hash = hash_share_token(raw_token)
    expires_at = (
        now + timedelta(hours=expires_in_hours) if expires_in_hours else None
    )

    link = SharedLink(
        meeting_id=meeting_id,
        token_hash=token_hash,
        expires_at=expires_at,
        is_active=True,
    )
    db.add(link)
    db.commit()
    db.refresh(link)

    base = frontend_base_url.rstrip("/")
    return CreateShareLinkResponse(
        id=link.id,
        share_url=f"{base}/shared/{raw_token}",
        token=raw_token,
        created_at=link.created_at,
        expires_at=link.expires_at,
    )


def list_shared_links(db: Session, meeting_id: UUID) -> Optional[List[ShareLinkSummary]]:
    meeting = db.get(Meeting, meeting_id)
    if not meeting:
        return None

    rows = list(
        db.scalars(
            select(SharedLink)
            .where(SharedLink.meeting_id == meeting_id)
            .order_by(SharedLink.created_at.desc())
        ).all()
    )
    return [ShareLinkSummary.model_validate(r) for r in rows]


def revoke_shared_link(
    db: Session,
    *,
    meeting_id: UUID,
    share_id: UUID,
) -> Optional[ShareLinkSummary]:
    link = db.scalar(
        select(SharedLink).where(
            SharedLink.id == share_id,
            SharedLink.meeting_id == meeting_id,
        )
    )
    if not link:
        return None

    if link.is_active:
        link.is_active = False
        link.revoked_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(link)

    return ShareLinkSummary.model_validate(link)


def get_public_shared_notes(
    db: Session,
    raw_token: str,
) -> Optional[SharedMeetingPublicResponse]:
    cleaned = (raw_token or "").strip()
    if not cleaned or len(cleaned) < 16:
        return None

    token_hash = hash_share_token(cleaned)
    link = db.scalar(
        select(SharedLink).where(SharedLink.token_hash == token_hash)
    )
    if not link or not link.is_active or link.revoked_at is not None:
        return None

    now = datetime.now(timezone.utc)
    if link.expires_at is not None and _ensure_utc(link.expires_at) <= now:
        return None

    meeting = db.get(Meeting, link.meeting_id)
    if not meeting:
        return None

    note = db.scalar(
        select(MeetingNote).where(MeetingNote.meeting_id == meeting.id)
    )
    if not note:
        return None

    decisions = list(
        db.scalars(
            select(DecisionModel).where(DecisionModel.meeting_id == meeting.id)
        ).all()
    )
    action_items = list(
        db.scalars(
            select(ActionItemModel).where(ActionItemModel.meeting_id == meeting.id)
        ).all()
    )
    raw_speakers = list(
        db.scalars(
            select(TranscriptSegment.speaker_label)
            .where(
                TranscriptSegment.meeting_id == meeting.id,
                TranscriptSegment.is_final.is_(True),
                TranscriptSegment.speaker_label.is_not(None),
            )
            .distinct()
        ).all()
    )
    formatted_speakers = sorted(
        {
            s if s.startswith("Speaker ") else f"Speaker {s}"
            for s in raw_speakers
            if s and s.upper() not in ("PENDING", "UNKNOWN")
        }
    )

    return SharedMeetingPublicResponse(
        title=meeting.title,
        meeting_date=meeting.started_at or meeting.created_at,
        duration=meeting.duration,
        summary=note.summary,
        key_points=[KeyPoint(**kp) for kp in (note.key_points or [])],
        decisions=[
            DecisionItem(decision=d.description, speaker=d.speaker)
            for d in decisions
        ],
        action_items=[
            ActionItem(
                task=a.description,
                owner=a.owner,
                deadline=a.deadline,
                context=None,
            )
            for a in action_items
        ],
        speakers=formatted_speakers,
    )
