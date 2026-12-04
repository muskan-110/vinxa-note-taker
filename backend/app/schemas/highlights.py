from datetime import datetime
from typing import List, Optional
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field

from app.schemas.meeting_notes import TranscriptSegmentInput


class HighlightResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    meeting_id: UUID
    title: str
    description: str
    category: str
    speaker_label: Optional[str] = None
    source: Optional[str] = None
    start_time: Optional[int] = None
    end_time: Optional[int] = None
    confidence: Optional[float] = None
    evidence_text: str
    created_at: datetime


class ProcessHighlightsRequest(BaseModel):
    segments: List[TranscriptSegmentInput] = Field(default_factory=list)
