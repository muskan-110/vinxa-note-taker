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
from app.models.speaker_mapping import SpeakerMapping
from app.models.transcript_segment import TranscriptSegment
from app.services.intelligence.base import IntelligenceProviderError
from app.services.persistence.speaker_service import (
    get_speaker_map_dict,
    normalize_original_label,
)
from app.services.rag.chunker import build_meeting_chunks
from app.services.rag.embeddings import BaseEmbeddingProvider, create_embedding_provider
from app.services.rag.faiss_store import FaissVectorStore

logger = logging.getLogger("vinxa.rag.service")

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"

RAG_SYSTEM_PROMPT = """You are Vinxa, an AI assistant answering questions strictly from retrieved past meeting records.

STRICT GROUNDING & FORMATTING RULES:
1. Answer ONLY using the provided retrieved meeting excerpts. Never invent facts, owners, dates, or decisions.
2. If the retrieved context does not contain enough evidence to answer the question (or if an asked-about person name is not mapped or evidenced in the transcripts), explicitly say so and ask the user to identify the speaker if needed.
3. Distinguish confirmed decisions from suggestions, and distinguish someone proposing/mentioning a task from someone accepting responsibility for it.
4. When speaker names are provided (e.g. "Rahul (Speaker A)"), use the assigned display name consistently. Never convert unmapped Speaker A/B into real names.
5. Never mark an action item as completed unless explicitly supported by the retrieved text.
6. Format your response cleanly without raw Markdown asterisks (do NOT output ** or __). Use short, clear plain-text headings (e.g. "Summary:", "Confirmed Decisions:", "Action Items:") and simple "- " bullet lines only when applicable, avoiding repetitive evidence.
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
        speaker_map = get_speaker_map_dict(db, meeting.id)
        return build_meeting_chunks(
            meeting=meeting,
            segments=segments,
            note=note,
            decisions=decisions,
            action_items=action_items,
            speaker_map=speaker_map,
            max_chars=settings.RAG_CHUNK_MAX_CHARS,
            overlap_segments=settings.RAG_CHUNK_OVERLAP_SEGMENTS,
        )

    def update_meeting_title(self, meeting_id: UUID, new_title: str) -> int:
        return self.store.update_meeting_metadata(str(meeting_id), title=new_title)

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

    def _load_speaker_maps(
        self, db: Session, meeting_id: Optional[UUID] = None
    ) -> tuple[Dict[str, Dict[tuple[str, str], str]], Dict[str, list[str]]]:
        query = select(SpeakerMapping)
        if meeting_id is not None:
            query = query.where(SpeakerMapping.meeting_id == meeting_id)
        rows = db.scalars(query).all()
        by_meeting: Dict[str, Dict[tuple[str, str], str]] = {}
        name_to_labels: Dict[str, list[str]] = {}
        for row in rows:
            mid = str(row.meeting_id)
            orig = normalize_original_label(row.original_speaker_label)
            by_meeting.setdefault(mid, {})[(row.source, orig)] = row.display_name
            name_to_labels.setdefault(row.display_name.lower(), []).append(
                f"Speaker {orig}"
            )
        return by_meeting, name_to_labels

    @staticmethod
    def _apply_speaker_names_to_chunk(
        chunk: Dict[str, Any],
        meeting_speaker_map: Dict[tuple[str, str], str],
    ) -> Dict[str, Any]:
        if not meeting_speaker_map:
            return chunk
        updated = dict(chunk)
        refs = chunk.get("speaker_refs") or []
        if refs:
            resolved_names = []
            text_val = updated.get("text", "")
            for ref in refs:
                src = ref.get("source")
                lbl = ref.get("label")
                mapped = meeting_speaker_map.get((src, lbl))
                default_lbl = f"Speaker {lbl}"
                if mapped:
                    resolved = f"{mapped} ({default_lbl})"
                    resolved_names.append(resolved)
                    if mapped not in text_val:
                        text_val = text_val.replace(default_lbl, resolved)
                else:
                    resolved_names.append(default_lbl)
            updated["speaker_label"] = ", ".join(sorted(set(resolved_names)))
            updated["text"] = text_val
        return updated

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
        elif meeting_id is not None and not self.store.has_meeting(str(meeting_id)):
            # Ensure newly created/unindexed selected meeting is indexed if it exists in DB
            if db.get(Meeting, meeting_id) is not None:
                await asyncio.to_thread(self.index_single_meeting, db, meeting_id)

        if self.store.stats()["indexed_chunks"] == 0:
            return {
                "question": cleaned_q,
                "answer": "No meetings have been indexed yet. Record and save a meeting first, then ask a question.",
                "has_evidence": False,
                "references": [],
            }

        by_meeting_map, name_to_labels = self._load_speaker_maps(db, meeting_id)
        expanded_q = cleaned_q
        q_lower = cleaned_q.lower()
        for name_lower, labels in name_to_labels.items():
            if name_lower in q_lower:
                expanded_q = f"{expanded_q} ({', '.join(sorted(set(labels)))})"

        embedder = self._get_embedder()
        q_vec = await asyncio.to_thread(embedder.embed_query, expanded_q)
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

        resolved_relevant = [
            self._apply_speaker_names_to_chunk(
                m, by_meeting_map.get(m["meeting_id"], {})
            )
            for m in relevant
        ]

        answer = await asyncio.to_thread(
            self._generate_grounded_answer, cleaned_q, resolved_relevant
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
            for m in resolved_relevant
        ]

        return {
            "question": cleaned_q,
            "answer": answer,
            "has_evidence": True,
            "references": references,
        }


rag_service = RagService()
