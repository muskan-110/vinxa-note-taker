import asyncio
import json
import logging
import urllib.error
import urllib.request
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.action_item import ActionItem
from app.models.decision import Decision
from app.models.meeting import Meeting
from app.models.meeting_note import MeetingNote
from app.models.transcript_segment import TranscriptSegment
from app.services.intelligence.base import IntelligenceProviderError
from app.services.rag.chunker import build_meeting_chunks
from app.services.rag.embeddings import BaseEmbeddingProvider, create_embedding_provider
from app.services.rag.faiss_store import FaissVectorStore

logger = logging.getLogger("vinxa.rag.service")

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"

RAG_SYSTEM_PROMPT = """You are Vinxa, an AI assistant answering questions strictly from retrieved past meeting records.

STRICT GROUNDING RULES:
1. Answer ONLY using the provided retrieved meeting excerpts. Never invent facts, owners, dates, or decisions.
2. If the retrieved context does not contain enough evidence to answer the question, explicitly state that there is insufficient evidence in the saved meetings.
3. Distinguish confirmed decisions from casual suggestions or open questions.
4. Preserve uncertainty in speaker attribution (e.g., Speaker A vs Speaker B) and never convert Speaker A/B into real names unless stated in the transcript.
5. Never mark an action item as completed unless explicitly supported by the retrieved text.
6. Keep the answer concise, accurate, and directly tied to the meeting titles and timestamps provided.
"""


class RagService:
    def __init__(
        self,
        *,
        store: Optional[FaissVectorStore] = None,
        embedding_provider: Optional[BaseEmbeddingProvider] = None,
    ) -> None:
        self.store = store or FaissVectorStore(settings.FAISS_INDEX_DIR)
        self._embedding_provider = embedding_provider
        self._status = "idle"

    def _get_embedder(self) -> BaseEmbeddingProvider:
        if self._embedding_provider is None:
            self._embedding_provider = create_embedding_provider()
        return self._embedding_provider

    def _collect_meeting_chunks(self, db: Session, meeting: Meeting) -> List[Dict[str, Any]]:
        segments = list(
            db.scalars(
                select(TranscriptSegment)
                .where(
                    TranscriptSegment.meeting_id == meeting.id,
                    TranscriptSegment.is_final.is_(True),
                )
                .order_by(
                    TranscriptSegment.start_time.asc().nullslast(),
                    TranscriptSegment.created_at.asc(),
                    TranscriptSegment.turn_order.asc().nullslast(),
                    TranscriptSegment.segment_index.asc().nullslast(),
                )
            ).all()
        )
        note = db.scalar(
            select(MeetingNote).where(MeetingNote.meeting_id == meeting.id)
        )
        decisions = list(
            db.scalars(
                select(Decision).where(Decision.meeting_id == meeting.id)
            ).all()
        )
        action_items = list(
            db.scalars(
                select(ActionItem).where(ActionItem.meeting_id == meeting.id)
            ).all()
        )
        return build_meeting_chunks(
            meeting=meeting,
            segments=segments,
            note=note,
            decisions=decisions,
            action_items=action_items,
            max_chars=settings.RAG_CHUNK_MAX_CHARS,
            overlap_segments=settings.RAG_CHUNK_OVERLAP_SEGMENTS,
        )

    def rebuild_index(self, db: Session) -> Dict[str, Any]:
        self._status = "indexing"
        try:
            meetings = list(
                db.scalars(select(Meeting).order_by(Meeting.created_at.asc())).all()
            )
            all_chunks: List[Dict[str, Any]] = []
            for meeting in meetings:
                all_chunks.extend(self._collect_meeting_chunks(db, meeting))

            now_iso = datetime.now(timezone.utc).isoformat()
            if not all_chunks:
                import numpy as np

                self.store.clear_and_rebuild([], np.empty((0, 0), dtype="float32"), now_iso)
                self._status = "ready"
                return self.get_status()

            embedder = self._get_embedder()
            embeddings = embedder.embed_texts([c["text"] for c in all_chunks])
            self.store.clear_and_rebuild(all_chunks, embeddings, now_iso)
            self._status = "ready"
            return self.get_status()
        except Exception:
            self._status = "error"
            raise

    def index_single_meeting(self, db: Session, meeting_id: UUID) -> Dict[str, Any]:
        meeting = db.get(Meeting, meeting_id)
        if not meeting:
            raise LookupError("Meeting not found.")

        self._status = "indexing"
        try:
            chunks = self._collect_meeting_chunks(db, meeting)
            now_iso = datetime.now(timezone.utc).isoformat()
            if chunks:
                embedder = self._get_embedder()
                embeddings = embedder.embed_texts([c["text"] for c in chunks])
            else:
                import numpy as np

                embeddings = np.empty((0, 0), dtype="float32")

            self.store.upsert_meeting_chunks(
                str(meeting_id), chunks, embeddings, now_iso
            )
            self._status = "ready"
            return self.get_status()
        except Exception:
            self._status = "error"
            raise

    def get_status(self) -> Dict[str, Any]:
        stats = self.store.stats()
        return {
            **stats,
            "status": self._status if self._status != "idle" else ("ready" if stats["available"] else "empty"),
        }

    def _generate_grounded_answer(
        self, question: str, retrieved_chunks: List[Dict[str, Any]]
    ) -> str:
        api_key = settings.GEMINI_API_KEY
        if not api_key or api_key in {"your_gemini_api_key", "your_api_key"}:
            raise IntelligenceProviderError(
                "GEMINI_API_KEY is not configured.", status_code=503
            )

        context_blocks = []
        for idx, ch in enumerate(retrieved_chunks, start=1):
            meta_parts = [ch.get("meeting_title") or "Meeting"]
            if ch.get("meeting_date"):
                meta_parts.append(ch["meeting_date"])
            if ch.get("timestamp"):
                meta_parts.append(ch["timestamp"])
            if ch.get("speaker_label"):
                meta_parts.append(ch["speaker_label"])
            meta_parts.append(ch.get("content_type", "transcript"))
            context_blocks.append(f"[{idx}] ({' | '.join(meta_parts)})\n{ch['text']}")

        prompt = (
            f"Question: {question}\n\n"
            f"Retrieved Meeting Excerpts:\n\n" + "\n\n".join(context_blocks)
        )

        model = settings.GEMINI_MODEL or "gemini-2.5-flash"
        url = f"{GEMINI_API_BASE}/{model}:generateContent"
        payload = {
            "systemInstruction": {"parts": [{"text": RAG_SYSTEM_PROMPT}]},
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.1},
        }
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            method="POST",
            headers={
                "Content-Type": "application/json",
                "x-goog-api-key": api_key,
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if exc.code == 429:
                raise IntelligenceProviderError(
                    "Gemini rate limit exceeded. Please retry.", status_code=429
                ) from exc
            raise IntelligenceProviderError(
                f"Gemini RAG generation failed (HTTP {exc.code}).", status_code=502
            ) from exc
        except Exception as exc:
            raise IntelligenceProviderError(
                "Unable to reach Gemini for RAG answer generation.", status_code=504
            ) from exc

        candidates = data.get("candidates") or []
        if not candidates:
            raise IntelligenceProviderError(
                "Gemini returned no answer candidate.", status_code=502
            )
        parts = (candidates[0].get("content") or {}).get("parts") or []
        text = "".join(p.get("text", "") for p in parts if isinstance(p, dict)).strip()
        if not text:
            raise IntelligenceProviderError(
                "Gemini returned an empty answer.", status_code=502
            )
        return text

    async def query(
        self,
        db: Session,
        *,
        question: str,
        meeting_id: Optional[UUID] = None,
        date_from: Optional[str] = None,
        date_to: Optional[str] = None,
        top_k: int = 6,
    ) -> Dict[str, Any]:
        cleaned_q = (question or "").strip()
        if not cleaned_q:
            raise ValueError("Question cannot be empty.")

        # Lazy-build index from PostgreSQL if empty
        if self.store.stats()["indexed_chunks"] == 0:
            await asyncio.to_thread(self.rebuild_index, db)

        if self.store.stats()["indexed_chunks"] == 0:
            return {
                "question": cleaned_q,
                "answer": "No meetings have been indexed yet. Record and save a meeting first, then ask a question.",
                "has_evidence": False,
                "references": [],
            }

        embedder = self._get_embedder()
        q_vec = await asyncio.to_thread(embedder.embed_query, cleaned_q)
        matches = self.store.search(
            q_vec,
            top_k=top_k,
            meeting_id=str(meeting_id) if meeting_id else None,
            date_from=date_from,
            date_to=date_to,
        )

        # Require minimum semantic relevance
        relevant = [m for m in matches if m.get("score", 0.0) >= 0.2]
        if not relevant:
            return {
                "question": cleaned_q,
                "answer": "I could not find sufficient supporting evidence in your saved meetings to answer that question.",
                "has_evidence": False,
                "references": [],
            }

        answer = await asyncio.to_thread(
            self._generate_grounded_answer, cleaned_q, relevant
        )
        references = [
            {
                "meeting_id": m["meeting_id"],
                "meeting_title": m["meeting_title"],
                "meeting_date": m.get("meeting_date"),
                "timestamp": m.get("timestamp"),
                "speaker_label": m.get("speaker_label"),
                "source": m.get("source"),
                "content_type": m.get("content_type", "transcript"),
                "text": m["text"],
                "score": round(m["score"], 4),
            }
            for m in relevant
        ]

        return {
            "question": cleaned_q,
            "answer": answer,
            "has_evidence": True,
            "references": references,
        }


rag_service = RagService()
