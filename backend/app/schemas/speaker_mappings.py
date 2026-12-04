from datetime import datetime
from typing import List, Optional
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field


class SpeakerMappingUpsertItem(BaseModel):
    source: str = Field(..., pattern="^(microphone|tab)$")
    original_speaker_label: str = Field(..., min_length=1, max_length=64)
    display_name: Optional[str] = Field(default=None, max_length=128)


class SpeakerMappingBatchRequest(BaseModel):
    mappings: List[SpeakerMappingUpsertItem] = Field(default_factory=list)


class SpeakerMappingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    meeting_id: UUID
    source: str
    original_speaker_label: str
    display_name: str
    created_at: datetime
    updated_at: datetime
