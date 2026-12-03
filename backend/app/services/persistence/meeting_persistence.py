from datetime import datetime, timezone
from typing import List, Optional, Tuple
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.action_item import ActionItem as ActionItemModel
from app.models.decision import Decision as DecisionModel
from app.models.meeting import Meeting
from app.models.meeting_note import MeetingNote
from app.models.transcript_segment import TranscriptSegment
from app.schemas.meeting_notes import (
    ActionItem as ActionItemSchema,
    DecisionItem as DecisionItemSchema,
    KeyPoint as KeyPointSchema,
    MeetingNotesResponse,
    TranscriptSegmentInput,
)
from app.schemas.meetings import (
    MeetingCreateRequest,
    MeetingResponse,
    MeetingUpdateRequest,
)


def parse_uuid(value: str) -> Optional[UUID]:
    try:
        return UUID(str(value))
    except (ValueError, TypeError):
        return None


def compute_turn_key(seg: TranscriptSegmentInput) -> Optional[str]:
    if seg.turn_key:
        return seg.turn_key.strip()[:128]
    if seg.turn_order is not None:
        seg_idx = seg.segment_index if seg.segment_index is not None else 0
        return f"{seg.source}-{seg.turn_order}-{seg_idx}"
    return None


def _build_meeting_response(db: Session, meeting: Meeting) -> MeetingResponse:
    seg_count = db.scalar(
        select(func.count(TranscriptSegment.id)).where(
            TranscriptSegment.meeting_id == meeting.id,
            TranscriptSegment.is_final.is_(True),
        )
    ) or 0

    action_count = db.scalar(
        select(func.count(ActionItemModel.id)).where(
            ActionItemModel.meeting_id == meeting.id
        )
    ) or 0

    summary = db.scalar(
        select(MeetingNote.summary).where(MeetingNote.meeting_id == meeting.id)
    )

    return MeetingResponse(
        id=meeting.id,
        title=meeting.title,
        status=meeting.status,
        created_at=meeting.created_at,
        updated_at=meeting.updated_at,
        started_at=meeting.started_at,
        ended_at=meeting.ended_at,
        duration=meeting.duration,
        segment_count=seg_count,
        action_items_count=action_count,
        summary=summary,
    )


def create_meeting(db: Session, payload: MeetingCreateRequest) -> MeetingResponse:
    title = (payload.title or "").strip() or "Untitled Meeting"
    status = (payload.status or "active").strip() or "active"
    started_at = payload.started_at or datetime.now(timezone.utc)

    meeting = Meeting(
        title=title,
        status=status,
        started_at=started_at,
    )
    db.add(meeting)
    db.commit()
    db.refresh(meeting)
    return _build_meeting_response(db, meeting)


def get_meeting_by_id(db: Session, meeting_id: UUID) -> Optional[MeetingResponse]:
    meeting = db.get(Meeting, meeting_id)
    if not meeting:
        return None
    return _build_meeting_response(db, meeting)


def list_meetings(
    db: Session,
    *,
    limit: int = 20,
    offset: int = 0,
    sort_by: str = "newest",
    search: Optional[str] = None,
) -> Tuple[List[MeetingResponse], int]:
    base_query = select(Meeting)
    count_query = select(func.count(Meeting.id))

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        base_query = base_query.where(Meeting.title.ilike(pattern))
        count_query = count_query.where(Meeting.title.ilike(pattern))

    if sort_by == "oldest":
        base_query = base_query.order_by(Meeting.created_at.asc())
    elif sort_by == "duration":
        base_query = base_query.order_by(
            Meeting.duration.desc().nullslast(), Meeting.created_at.desc()
        )
    else:
        base_query = base_query.order_by(Meeting.created_at.desc())

    total = db.scalar(count_query) or 0
    rows = db.scalars(base_query.offset(offset).limit(limit)).all()
    return [_build_meeting_response(db, row) for row in rows], total


def update_meeting(
    db: Session, meeting_id: UUID, payload: MeetingUpdateRequest
) -> Optional[MeetingResponse]:
    meeting = db.get(Meeting, meeting_id)
    if not meeting:
        return None

    if payload.title is not None:
        cleaned_title = payload.title.strip()
        if cleaned_title:
            meeting.title = cleaned_title
    if payload.status is not None:
        meeting.status = payload.status.strip() or meeting.status
    if payload.started_at is not None:
        meeting.started_at = payload.started_at
    if payload.ended_at is not None:
        meeting.ended_at = payload.ended_at
    if payload.duration is not None:
        meeting.duration = payload.duration

    db.commit()
    db.refresh(meeting)
    return _build_meeting_response(db, meeting)


def save_transcript_segments(
    db: Session,
    meeting_id: UUID,
    segments: List[TranscriptSegmentInput],
) -> List[TranscriptSegment]:
    meeting = db.get(Meeting, meeting_id)
    if not meeting:
        raise LookupError("Meeting not found.")

    saved: List[TranscriptSegment] = []

    for seg in segments:
        if not seg.is_final:
            continue
        cleaned_text = (seg.text or "").strip()
        if not cleaned_text:
            continue

        turn_key = compute_turn_key(seg)
        existing: Optional[TranscriptSegment] = None

        if turn_key:
            existing = db.scalar(
                select(TranscriptSegment).where(
                    TranscriptSegment.meeting_id == meeting_id,
                    TranscriptSegment.source == seg.source,
                    TranscriptSegment.turn_key == turn_key,
                )
            )
        else:
            existing = db.scalar(
                select(TranscriptSegment).where(
                    TranscriptSegment.meeting_id == meeting_id,
                    TranscriptSegment.source == seg.source,
                    TranscriptSegment.turn_key.is_(None),
                    TranscriptSegment.start_time == seg.start_ms,
                    TranscriptSegment.text == cleaned_text,
                )
            )

        if existing is not None:
            existing.text = cleaned_text
            existing.speaker_label = seg.speaker_label or existing.speaker_label
            existing.speaker_confidence = (
                seg.speaker_confidence
                if seg.speaker_confidence is not None
                else existing.speaker_confidence
            )
            existing.start_time = (
                seg.start_ms if seg.start_ms is not None else existing.start_time
            )
            existing.end_time = (
                seg.end_ms if seg.end_ms is not None else existing.end_time
            )
            saved.append(existing)
        else:
            row = TranscriptSegment(
                meeting_id=meeting_id,
                source=seg.source,
                turn_order=seg.turn_order,
                segment_index=seg.segment_index,
                turn_key=turn_key,
                speaker_label=seg.speaker_label,
                speaker_confidence=seg.speaker_confidence,
                text=cleaned_text,
                start_time=seg.start_ms,
                end_time=seg.end_ms,
                is_final=True,
            )
            db.add(row)
            saved.append(row)

    db.commit()
    for row in saved:
        db.refresh(row)
    return saved


def get_meeting_transcript(
    db: Session, meeting_id: UUID
) -> Optional[List[TranscriptSegment]]:
    meeting = db.get(Meeting, meeting_id)
    if not meeting:
        return None

    return list(
        db.scalars(
            select(TranscriptSegment)
            .where(TranscriptSegment.meeting_id == meeting_id)
            .order_by(
                TranscriptSegment.start_time.asc().nullslast(),
                TranscriptSegment.created_at.asc(),
                TranscriptSegment.turn_order.asc().nullslast(),
                TranscriptSegment.segment_index.asc().nullslast(),
            )
        ).all()
    )


def save_generated_notes(
    db: Session,
    meeting_id: UUID,
    notes: MeetingNotesResponse,
) -> MeetingNotesResponse:
    meeting = db.get(Meeting, meeting_id)
    if not meeting:
        raise LookupError("Meeting not found.")

    try:
        if notes.title:
            meeting.title = notes.title

        existing_note = db.scalar(
            select(MeetingNote).where(MeetingNote.meeting_id == meeting_id)
        )
        serialized_points = [
            kp.model_dump() if hasattr(kp, "model_dump") else dict(kp)
            for kp in notes.key_points
        ]

        if existing_note:
            existing_note.summary = notes.summary
            existing_note.key_points = serialized_points
            existing_note.model_used = notes.model
        else:
            db.add(
                MeetingNote(
                    meeting_id=meeting_id,
                    summary=notes.summary,
                    key_points=serialized_points,
                    model_used=notes.model,
                )
            )

        # Replace decisions and action items atomically to prevent duplicates on regeneration
        db.query(DecisionModel).filter(
            DecisionModel.meeting_id == meeting_id
        ).delete(synchronize_session=False)
        db.query(ActionItemModel).filter(
            ActionItemModel.meeting_id == meeting_id
        ).delete(synchronize_session=False)

        for dec in notes.decisions:
            db.add(
                DecisionModel(
                    meeting_id=meeting_id,
                    description=dec.decision,
                    speaker=dec.speaker,
                    timestamp=None,
                )
            )

        for item in notes.action_items:
            db.add(
                ActionItemModel(
                    meeting_id=meeting_id,
                    description=item.task,
                    owner=item.owner,
                    deadline=item.deadline,
                    status="pending",
                    timestamp=None,
                )
            )

        db.commit()
    except Exception:
        db.rollback()
        raise

    return notes


def get_meeting_notes(
    db: Session, meeting_id: UUID
) -> Optional[MeetingNotesResponse]:
    meeting = db.get(Meeting, meeting_id)
    if not meeting:
        return None

    note = db.scalar(
        select(MeetingNote).where(MeetingNote.meeting_id == meeting_id)
    )
    if not note:
        return None

    decisions = list(
        db.scalars(
            select(DecisionModel).where(DecisionModel.meeting_id == meeting_id)
        ).all()
    )
    action_items = list(
        db.scalars(
            select(ActionItemModel).where(ActionItemModel.meeting_id == meeting_id)
        ).all()
    )
    seg_count = db.scalar(
        select(func.count(TranscriptSegment.id)).where(
            TranscriptSegment.meeting_id == meeting_id,
            TranscriptSegment.is_final.is_(True),
        )
    ) or 0

    return MeetingNotesResponse(
        meeting_id=str(meeting.id),
        title=meeting.title,
        model=note.model_used,
        segment_count=seg_count,
        summary=note.summary,
        key_points=[KeyPointSchema(**kp) for kp in (note.key_points or [])],
        decisions=[
            DecisionItemSchema(decision=d.description, speaker=d.speaker)
            for d in decisions
        ],
        action_items=[
            ActionItemSchema(
                task=a.description,
                owner=a.owner,
                deadline=a.deadline,
                context=None,
            )
            for a in action_items
        ],
    )
