from datetime import datetime
from typing import List, Optional
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field

from app.schemas.meeting_notes import TranscriptSegmentInput


class MeetingCreateRequest(BaseModel):
    title: Optional[str] = Field(default="Untitled Meeting", max_length=255)
    status: Optional[str] = Field(default="active", max_length=32)
    started_at: Optional[datetime] = None


class MeetingUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, max_length=255)
    status: Optional[str] = Field(default=None, max_length=32)
    started_at: Optional[datetime] = None
    ended_at: Optional[datetime] = None
    duration: Optional[int] = Field(default=None, ge=0)


class MeetingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    status: str
    created_at: datetime
    updated_at: datetime
    started_at: Optional[datetime] = None
    ended_at: Optional[datetime] = None
    duration: Optional[int] = None
    segment_count: int = 0
    action_items_count: int = 0
    summary: Optional[str] = None


class MeetingListResponse(BaseModel):
    items: List[MeetingResponse]
    total: int
    limit: int
    offset: int


class TranscriptBatchCreateRequest(BaseModel):
    segments: List[TranscriptSegmentInput] = Field(default_factory=list)


class TranscriptSegmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    meeting_id: UUID
    source: str
    turn_order: Optional[int] = None
    segment_index: Optional[int] = None
    turn_key: Optional[str] = None
    speaker_label: Optional[str] = None
    speaker_confidence: Optional[float] = None
    text: str
    start_time: Optional[int] = None
    end_time: Optional[int] = None
    is_final: bool
    created_at: datetime
