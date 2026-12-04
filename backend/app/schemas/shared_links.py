from datetime import datetime
from typing import List, Optional
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field

from app.schemas.meeting_notes import ActionItem, DecisionItem, KeyPoint


class CreateShareLinkRequest(BaseModel):
    expires_in_hours: Optional[int] = Field(default=None, ge=1, le=8760)


class CreateShareLinkResponse(BaseModel):
    id: UUID
    share_url: str
    token: str
    created_at: datetime
    expires_at: Optional[datetime] = None


class ShareLinkSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    created_at: datetime
    expires_at: Optional[datetime] = None
    revoked_at: Optional[datetime] = None
    is_active: bool


class SharedMeetingPublicResponse(BaseModel):
    title: str
    meeting_date: Optional[datetime] = None
    duration: Optional[int] = None
    summary: str
    key_points: List[KeyPoint] = Field(default_factory=list)
    decisions: List[DecisionItem] = Field(default_factory=list)
    action_items: List[ActionItem] = Field(default_factory=list)
    speakers: List[str] = Field(default_factory=list)
