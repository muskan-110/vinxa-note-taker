from datetime import date, datetime
from typing import List, Optional
from uuid import UUID
from pydantic import BaseModel, Field


class RagQueryRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=1000)
    meeting_id: Optional[UUID] = None
    date_from: Optional[date] = None
    date_to: Optional[date] = None
    top_k: int = Field(default=6, ge=1, le=20)


class RagReference(BaseModel):
    meeting_id: str
    meeting_title: str
    meeting_date: Optional[str] = None
    timestamp: Optional[str] = None
    speaker_label: Optional[str] = None
    source: Optional[str] = None
    content_type: str
    text: str
    score: float


class RagQueryResponse(BaseModel):
    question: str
    answer: str
    has_evidence: bool
    references: List[RagReference] = Field(default_factory=list)


class RagIndexRequest(BaseModel):
    meeting_id: Optional[UUID] = None
    rebuild: bool = False


class RagIndexStatusResponse(BaseModel):
    available: bool
    status: str
    indexed_meetings: int
    indexed_chunks: int
    last_indexed_at: Optional[datetime] = None
    index_dir: str
