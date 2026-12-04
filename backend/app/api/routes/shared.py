from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.rate_limit import rate_limit_public_share
from app.database import get_db
from app.schemas.shared_links import SharedMeetingPublicResponse
from app.services.persistence.sharing_service import get_public_shared_notes

router = APIRouter(prefix="/api/shared", tags=["Public Sharing"])


@router.get(
    "/{token}",
    response_model=SharedMeetingPublicResponse,
    dependencies=[Depends(rate_limit_public_share)],
)
def read_shared_meeting_notes(
    token: str,
    db: Session = Depends(get_db),
) -> SharedMeetingPublicResponse:
    shared = get_public_shared_notes(db, token)
    if not shared:
        raise HTTPException(
            status_code=404,
            detail="Shared meeting notes not found or link is no longer active.",
        )
    return shared
