from typing import List, Optional
from pydantic import BaseModel, Field


class TranscriptSegmentInput(BaseModel):
    id: Optional[str] = None
    turn_key: Optional[str] = None
    turn_order: Optional[int] = None
    segment_index: Optional[int] = None
    source: str = Field(..., pattern="^(microphone|tab)$")
    text: str
    is_final: bool = True
    speaker_label: Optional[str] = None
    speaker_confidence: Optional[float] = None
    timestamp: Optional[str] = None
    start_ms: Optional[int] = None
    end_ms: Optional[int] = None


class GenerateNotesRequest(BaseModel):
    title: Optional[str] = "Untitled Meeting"
    segments: List[TranscriptSegmentInput] = Field(default_factory=list)


class KeyPoint(BaseModel):
    topic: str
    details: str


class DecisionItem(BaseModel):
    decision: str
    speaker: Optional[str] = None


class ActionItem(BaseModel):
    task: str
    owner: Optional[str] = None
    deadline: Optional[str] = None
    context: Optional[str] = None


class MeetingNotesResponse(BaseModel):
    meeting_id: str
    title: str
    model: str
    segment_count: int
    summary: str
    key_points: List[KeyPoint] = Field(default_factory=list)
    decisions: List[DecisionItem] = Field(default_factory=list)
    action_items: List[ActionItem] = Field(default_factory=list)
