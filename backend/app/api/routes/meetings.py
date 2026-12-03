import re
from fastapi import APIRouter, HTTPException

from app.schemas.meeting_notes import GenerateNotesRequest, MeetingNotesResponse
from app.services.intelligence import IntelligenceManager, IntelligenceProviderError

router = APIRouter(prefix="/api/meetings", tags=["Meetings"])

MEETING_ID_PATTERN = re.compile(r"^[a-zA-Z0-9_-]{1,64}$")


@router.post("/{meeting_id}/generate-notes", response_model=MeetingNotesResponse)
async def generate_meeting_notes(
    meeting_id: str,
    payload: GenerateNotesRequest,
) -> MeetingNotesResponse:
    if not MEETING_ID_PATTERN.match(meeting_id):
        raise HTTPException(status_code=400, detail="Invalid meeting_id format.")

    title = (payload.title or "").strip() or "Untitled Meeting"

    try:
        return await IntelligenceManager.generate_notes(
            meeting_id=meeting_id,
            meeting_title=title,
            segments=payload.segments,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except IntelligenceProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
