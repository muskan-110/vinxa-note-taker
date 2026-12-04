from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.rag import (
    RagIndexRequest,
    RagIndexStatusResponse,
    RagQueryRequest,
    RagQueryResponse,
)
from app.services.intelligence.base import IntelligenceProviderError
from app.services.rag import rag_service

router = APIRouter(prefix="/api/rag", tags=["RAG Search"])


@router.post("/query", response_model=RagQueryResponse)
async def query_past_meetings(
    payload: RagQueryRequest,
    db: Session = Depends(get_db),
) -> RagQueryResponse:
    try:
        result = await rag_service.query(
            db,
            question=payload.question,
            meeting_id=payload.meeting_id,
            date_from=payload.date_from.isoformat() if payload.date_from else None,
            date_to=payload.date_to.isoformat() if payload.date_to else None,
            top_k=payload.top_k,
        )
        return RagQueryResponse(**result)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except IntelligenceProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@router.post("/index", response_model=RagIndexStatusResponse)
def index_meetings_for_rag(
    payload: RagIndexRequest | None = None,
    db: Session = Depends(get_db),
) -> RagIndexStatusResponse:
    try:
        if payload and payload.meeting_id and not payload.rebuild:
            status_dict = rag_service.index_single_meeting(db, payload.meeting_id)
        else:
            status_dict = rag_service.rebuild_index(db)
        return RagIndexStatusResponse(**status_dict)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except IntelligenceProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@router.get("/index/status", response_model=RagIndexStatusResponse)
def get_rag_index_status() -> RagIndexStatusResponse:
    return RagIndexStatusResponse(**rag_service.get_status())
