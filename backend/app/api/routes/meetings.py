import re
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.config import settings
from app.database import get_db
from app.schemas.highlights import HighlightResponse, ProcessHighlightsRequest
from app.schemas.meeting_notes import (
    GenerateNotesRequest,
    MeetingNotesResponse,
    TranscriptSegmentInput,
)
from app.schemas.meetings import (
    MeetingCreateRequest,
    MeetingListResponse,
    MeetingResponse,
    MeetingUpdateRequest,
    TranscriptBatchCreateRequest,
    TranscriptSegmentResponse,
)
from app.schemas.shared_links import (
    CreateShareLinkRequest,
    CreateShareLinkResponse,
    ShareLinkSummary,
)
from app.schemas.speaker_mappings import (
    SpeakerMappingBatchRequest,
    SpeakerMappingResponse,
)
from app.services.highlights import (
    HighlightExtractor,
    get_meeting_highlights as db_get_meeting_highlights,
    save_highlights as db_save_highlights,
)
from app.services.intelligence import IntelligenceManager, IntelligenceProviderError
from app.services.persistence import (
    create_meeting as db_create_meeting,
    get_meeting_by_id as db_get_meeting,
    get_meeting_notes as db_get_meeting_notes,
    get_meeting_transcript as db_get_meeting_transcript,
    list_meetings as db_list_meetings,
    parse_uuid,
    save_generated_notes as db_save_generated_notes,
    save_transcript_segments as db_save_transcript_segments,
    update_meeting as db_update_meeting,
)
from app.services.persistence.sharing_service import (
    create_shared_link as db_create_shared_link,
    list_shared_links as db_list_shared_links,
    revoke_shared_link as db_revoke_shared_link,
)
from app.services.persistence.speaker_service import (
    list_speaker_mappings as db_list_speaker_mappings,
    upsert_speaker_mappings as db_upsert_speaker_mappings,
)
from app.services.rag import rag_service

router = APIRouter(prefix="/api/meetings", tags=["Meetings"])

MEETING_ID_PATTERN = re.compile(r"^[a-zA-Z0-9_-]{1,64}$")


def _db_is_configured() -> bool:
    return bool(settings.DATABASE_URL) and settings.DATABASE_URL.startswith(
        "postgresql"
    )


@router.post("", response_model=MeetingResponse, status_code=201)
def create_meeting(
    payload: MeetingCreateRequest,
    db: Session = Depends(get_db),
) -> MeetingResponse:
    return db_create_meeting(db, payload)


@router.get("", response_model=MeetingListResponse)
def list_meetings(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    sort_by: str = Query(default="newest", pattern="^(newest|oldest|duration)$"),
    search: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> MeetingListResponse:
    items, total = db_list_meetings(
        db, limit=limit, offset=offset, sort_by=sort_by, search=search
    )
    return MeetingListResponse(items=items, total=total, limit=limit, offset=offset)


@router.get("/{meeting_id}", response_model=MeetingResponse)
def get_meeting(
    meeting_id: str,
    db: Session = Depends(get_db),
) -> MeetingResponse:
    meeting_uuid = parse_uuid(meeting_id)
    if not meeting_uuid:
        raise HTTPException(status_code=400, detail="Invalid meeting UUID.")

    meeting = db_get_meeting(db, meeting_uuid)
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found.")
    return meeting


@router.patch("/{meeting_id}", response_model=MeetingResponse)
def update_meeting(
    meeting_id: str,
    payload: MeetingUpdateRequest,
    db: Session = Depends(get_db),
) -> MeetingResponse:
    meeting_uuid = parse_uuid(meeting_id)
    if not meeting_uuid:
        raise HTTPException(status_code=400, detail="Invalid meeting UUID.")

    meeting = db_update_meeting(db, meeting_uuid, payload)
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found.")
    if payload.title is not None:
        try:
            rag_service.update_meeting_title(meeting_uuid, meeting.title)
        except Exception:
            pass
    return meeting


@router.post("/{meeting_id}/transcript", response_model=list[TranscriptSegmentResponse])
def save_transcript(
    meeting_id: str,
    payload: TranscriptBatchCreateRequest,
    db: Session = Depends(get_db),
) -> list[TranscriptSegmentResponse]:
    meeting_uuid = parse_uuid(meeting_id)
    if not meeting_uuid:
        raise HTTPException(status_code=400, detail="Invalid meeting UUID.")

    try:
        rows = db_save_transcript_segments(db, meeting_uuid, payload.segments)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return [TranscriptSegmentResponse.model_validate(r) for r in rows]


@router.get("/{meeting_id}/transcript", response_model=list[TranscriptSegmentResponse])
def get_transcript(
    meeting_id: str,
    db: Session = Depends(get_db),
) -> list[TranscriptSegmentResponse]:
    meeting_uuid = parse_uuid(meeting_id)
    if not meeting_uuid:
        raise HTTPException(status_code=400, detail="Invalid meeting UUID.")

    rows = db_get_meeting_transcript(db, meeting_uuid)
    if rows is None:
        raise HTTPException(status_code=404, detail="Meeting not found.")
    return [TranscriptSegmentResponse.model_validate(r) for r in rows]


@router.post("/{meeting_id}/generate-notes", response_model=MeetingNotesResponse)
async def generate_meeting_notes(
    meeting_id: str,
    payload: GenerateNotesRequest,
) -> MeetingNotesResponse:
    if not MEETING_ID_PATTERN.match(meeting_id):
        raise HTTPException(status_code=400, detail="Invalid meeting_id format.")

    title = (payload.title or "").strip() or "Untitled Meeting"
    segments = list(payload.segments)
    meeting_uuid = parse_uuid(meeting_id)

    # Load from PostgreSQL if segments were omitted and DB is configured
    if not segments and meeting_uuid and _db_is_configured():
        from app.database import get_session_factory

        db = get_session_factory()()
        try:
            db_meeting = db_get_meeting(db, meeting_uuid)
            if db_meeting:
                if title == "Untitled Meeting" and db_meeting.title:
                    title = db_meeting.title
                rows = db_get_meeting_transcript(db, meeting_uuid) or []
                segments = [
                    TranscriptSegmentInput(
                        id=str(r.id),
                        turn_key=r.turn_key,
                        turn_order=r.turn_order,
                        segment_index=r.segment_index,
                        source=r.source,
                        text=r.text,
                        is_final=r.is_final,
                        speaker_label=r.speaker_label,
                        speaker_confidence=r.speaker_confidence,
                        start_ms=r.start_time,
                        end_ms=r.end_time,
                    )
                    for r in rows
                ]
        finally:
            db.close()

    try:
        notes = await IntelligenceManager.generate_notes(
            meeting_id=meeting_id,
            meeting_title=title,
            segments=segments,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except IntelligenceProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    # Persist generated notes atomically if meeting exists in PostgreSQL
    if meeting_uuid and _db_is_configured():
        from app.database import get_session_factory

        db = get_session_factory()()
        try:
            if db_get_meeting(db, meeting_uuid):
                if segments:
                    db_save_transcript_segments(db, meeting_uuid, segments)
                db_save_generated_notes(db, meeting_uuid, notes)
        finally:
            db.close()

    return notes


@router.get("/{meeting_id}/notes", response_model=MeetingNotesResponse)
def get_notes(
    meeting_id: str,
    db: Session = Depends(get_db),
) -> MeetingNotesResponse:
    meeting_uuid = parse_uuid(meeting_id)
    if not meeting_uuid:
        raise HTTPException(status_code=400, detail="Invalid meeting UUID.")

    notes = db_get_meeting_notes(db, meeting_uuid)
    if not notes:
        raise HTTPException(status_code=404, detail="Meeting notes not found.")
    return notes


# NOTE: Link-management endpoints currently follow Vinxa's unauthenticated MVP access model
# and should be gated behind user authentication before multi-tenant public deployment.
@router.post("/{meeting_id}/share", response_model=CreateShareLinkResponse, status_code=201)
def create_meeting_share_link(
    meeting_id: str,
    payload: Optional[CreateShareLinkRequest] = None,
    db: Session = Depends(get_db),
) -> CreateShareLinkResponse:
    meeting_uuid = parse_uuid(meeting_id)
    if not meeting_uuid:
        raise HTTPException(status_code=400, detail="Invalid meeting UUID.")

    expires_in_hours = payload.expires_in_hours if payload else None
    try:
        return db_create_shared_link(
            db,
            meeting_id=meeting_uuid,
            expires_in_hours=expires_in_hours,
            frontend_base_url=settings.FRONTEND_URL,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/{meeting_id}/shares", response_model=list[ShareLinkSummary])
def list_meeting_share_links(
    meeting_id: str,
    db: Session = Depends(get_db),
) -> list[ShareLinkSummary]:
    meeting_uuid = parse_uuid(meeting_id)
    if not meeting_uuid:
        raise HTTPException(status_code=400, detail="Invalid meeting UUID.")

    links = db_list_shared_links(db, meeting_uuid)
    if links is None:
        raise HTTPException(status_code=404, detail="Meeting not found.")
    return links


@router.delete("/{meeting_id}/share/{share_id}", response_model=ShareLinkSummary)
def revoke_meeting_share_link(
    meeting_id: str,
    share_id: str,
    db: Session = Depends(get_db),
) -> ShareLinkSummary:
    meeting_uuid = parse_uuid(meeting_id)
    share_uuid = parse_uuid(share_id)
    if not meeting_uuid or not share_uuid:
        raise HTTPException(status_code=400, detail="Invalid UUID.")

    revoked = db_revoke_shared_link(
        db, meeting_id=meeting_uuid, share_id=share_uuid
    )
    if not revoked:
        raise HTTPException(status_code=404, detail="Share link not found.")
    return revoked


@router.get("/{meeting_id}/highlights", response_model=list[HighlightResponse])
def get_highlights(
    meeting_id: str,
    db: Session = Depends(get_db),
) -> list[HighlightResponse]:
    meeting_uuid = parse_uuid(meeting_id)
    if not meeting_uuid:
        raise HTTPException(status_code=400, detail="Invalid meeting UUID.")

    rows = db_get_meeting_highlights(db, meeting_uuid)
    if rows is None:
        raise HTTPException(status_code=404, detail="Meeting not found.")
    return [HighlightResponse.model_validate(r) for r in rows]


@router.post("/{meeting_id}/highlights/process", response_model=list[HighlightResponse])
async def process_highlights(
    meeting_id: str,
    payload: ProcessHighlightsRequest,
    db: Session = Depends(get_db),
) -> list[HighlightResponse]:
    meeting_uuid = parse_uuid(meeting_id)
    if not meeting_uuid:
        raise HTTPException(status_code=400, detail="Invalid meeting UUID.")

    meeting = db_get_meeting(db, meeting_uuid)
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found.")

    segments = list(payload.segments)
    if not segments:
        rows = db_get_meeting_transcript(db, meeting_uuid) or []
        segments = [
            TranscriptSegmentInput(
                id=str(r.id),
                turn_key=r.turn_key,
                turn_order=r.turn_order,
                segment_index=r.segment_index,
                source=r.source,
                text=r.text,
                is_final=r.is_final,
                speaker_label=r.speaker_label,
                speaker_confidence=r.speaker_confidence,
                start_ms=r.start_time,
                end_ms=r.end_time,
            )
            for r in rows
        ]

    try:
        extracted = await HighlightExtractor().extract_from_window(segments)
        saved = db_save_highlights(db, meeting_uuid, extracted)
        return [HighlightResponse.model_validate(r) for r in saved]
    except IntelligenceProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@router.get("/{meeting_id}/speakers", response_model=list[SpeakerMappingResponse])
def get_meeting_speakers(
    meeting_id: str,
    db: Session = Depends(get_db),
) -> list[SpeakerMappingResponse]:
    meeting_uuid = parse_uuid(meeting_id)
    if not meeting_uuid:
        raise HTTPException(status_code=400, detail="Invalid meeting UUID.")

    rows = db_list_speaker_mappings(db, meeting_uuid)
    if rows is None:
        raise HTTPException(status_code=404, detail="Meeting not found.")
    return [SpeakerMappingResponse.model_validate(r) for r in rows]


@router.put("/{meeting_id}/speakers", response_model=list[SpeakerMappingResponse])
def update_meeting_speakers(
    meeting_id: str,
    payload: SpeakerMappingBatchRequest,
    db: Session = Depends(get_db),
) -> list[SpeakerMappingResponse]:
    meeting_uuid = parse_uuid(meeting_id)
    if not meeting_uuid:
        raise HTTPException(status_code=400, detail="Invalid meeting UUID.")

    try:
        rows = db_upsert_speaker_mappings(db, meeting_uuid, payload.mappings)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    # Refresh indexed chunks for this meeting if already in FAISS (non-fatal)
    if rag_service.store.has_meeting(str(meeting_uuid)):
        try:
            rag_service.index_single_meeting(db, meeting_uuid)
        except Exception:
            pass

    return [SpeakerMappingResponse.model_validate(r) for r in rows]
