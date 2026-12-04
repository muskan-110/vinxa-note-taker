import asyncio
import logging
import uuid
from typing import Any, Awaitable, Callable, Dict, List, Optional
from uuid import UUID

from app.core.config import settings
from app.database.session import get_session_factory
from app.schemas.meeting_notes import TranscriptSegmentInput
from app.services.highlights.highlight_extractor import HighlightExtractor
from app.services.highlights.highlight_persistence import save_highlights
from app.services.persistence.meeting_persistence import parse_uuid
from app.services.transcription.base import TranscriptEvent

logger = logging.getLogger("vinxa.highlights.worker")

HighlightCallback = Callable[[Dict[str, Any]], Awaitable[None]]

WINDOW_BATCH_SIZE = 4
FLUSH_TIMEOUT_SECONDS = 12.0


class LiveHighlightWorker:
    """Asynchronous background worker extracting highlights from finalized segments."""

    def __init__(
        self,
        meeting_id: str,
        *,
        on_highlight: Optional[HighlightCallback] = None,
        extractor: Optional[HighlightExtractor] = None,
    ) -> None:
        self.meeting_id_str = meeting_id
        self.meeting_uuid: Optional[UUID] = parse_uuid(meeting_id)
        self.on_highlight = on_highlight
        self.extractor = extractor or HighlightExtractor()

        self._queue: asyncio.Queue[Optional[TranscriptSegmentInput]] = asyncio.Queue(
            maxsize=300
        )
        self._task: Optional[asyncio.Task] = None
        self._seen_hashes: set[str] = set()
        self._seen_turn_keys: set[str] = set()
        self._context_tail: Optional[TranscriptSegmentInput] = None

    def _can_persist(self) -> bool:
        return (
            self.meeting_uuid is not None
            and bool(settings.DATABASE_URL)
            and settings.DATABASE_URL.startswith("postgresql")
        )

    def start(self) -> None:
        if self._task is None or self._task.done():
            self._task = asyncio.create_task(self._run())

    def enqueue(self, event: TranscriptEvent) -> None:
        if not event.is_final:
            return
        cleaned = (event.text or "").strip()
        if not cleaned:
            return

        turn_key = None
        if event.turn_order is not None:
            seg_idx = event.segment_index if event.segment_index is not None else 0
            turn_key = f"{event.source}-{event.turn_order}-{seg_idx}"
            if turn_key in self._seen_turn_keys:
                return
            self._seen_turn_keys.add(turn_key)

        item = TranscriptSegmentInput(
            turn_key=turn_key,
            turn_order=event.turn_order,
            segment_index=event.segment_index,
            source=event.source,
            text=cleaned,
            is_final=True,
            speaker_label=event.speaker_label,
            speaker_confidence=event.speaker_confidence,
            start_ms=event.start_ms,
            end_ms=event.end_ms,
        )
        try:
            self._queue.put_nowait(item)
        except asyncio.QueueFull:
            logger.warning(
                "Highlight queue full | meeting_id=%s", self.meeting_id_str
            )

    def _persist_sync(self, items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        if not self._can_persist() or not self.meeting_uuid:
            return [
                {
                    "id": str(uuid.uuid4()),
                    "meeting_id": self.meeting_id_str,
                    **item,
                }
                for item in items
            ]

        db = get_session_factory()()
        try:
            rows = save_highlights(db, self.meeting_uuid, items)
            return [
                {
                    "id": str(r.id),
                    "meeting_id": str(r.meeting_id),
                    "title": r.title,
                    "description": r.description,
                    "category": r.category,
                    "speaker_label": r.speaker_label,
                    "source": r.source,
                    "start_time": r.start_time,
                    "end_time": r.end_time,
                    "confidence": r.confidence,
                    "evidence_text": r.evidence_text,
                    "created_at": r.created_at.isoformat(),
                }
                for r in rows
            ]
        finally:
            db.close()

    async def _process_window(self, window: List[TranscriptSegmentInput]) -> None:
        if not window:
            return

        input_segments = (
            [self._context_tail] + window if self._context_tail else list(window)
        )
        self._context_tail = window[-1]

        try:
            extracted = await self.extractor.extract_from_window(input_segments)
        except Exception as exc:
            logger.warning(
                "Highlight extraction skipped | meeting_id=%s | err=%s",
                self.meeting_id_str,
                exc,
            )
            return

        fresh = [
            h for h in extracted if h["dedup_hash"] not in self._seen_hashes
        ]
        if not fresh:
            return
        for h in fresh:
            self._seen_hashes.add(h["dedup_hash"])

        try:
            persisted = await asyncio.to_thread(self._persist_sync, fresh)
        except Exception as exc:
            logger.warning(
                "Highlight persistence failed | meeting_id=%s | err=%s",
                self.meeting_id_str,
                exc,
            )
            persisted = [
                {
                    "id": str(uuid.uuid4()),
                    "meeting_id": self.meeting_id_str,
                    **item,
                }
                for item in fresh
            ]

        if self.on_highlight:
            for item in persisted:
                try:
                    await self.on_highlight(item)
                except Exception:
                    pass

    async def _run(self) -> None:
        pending: List[TranscriptSegmentInput] = []
        closing = False

        while not closing:
            try:
                timeout = FLUSH_TIMEOUT_SECONDS if pending else None
                item = await asyncio.wait_for(self._queue.get(), timeout=timeout)
                if item is None:
                    self._queue.task_done()
                    closing = True
                else:
                    pending.append(item)
                    self._queue.task_done()
            except asyncio.TimeoutError:
                pass

            if len(pending) >= WINDOW_BATCH_SIZE or (closing and pending):
                batch = pending
                pending = []
                await self._process_window(batch)
            elif pending and not closing and len(pending) >= 2:
                # Timed flush when >= 2 segments accumulated
                batch = pending
                pending = []
                await self._process_window(batch)

    async def close(self) -> None:
        if self._task is None:
            return
        try:
            await self._queue.put(None)
            await asyncio.wait_for(self._task, timeout=10.0)
        except Exception as exc:
            logger.warning(
                "Highlight worker close error | meeting_id=%s | err=%s",
                self.meeting_id_str,
                exc,
            )
            if self._task and not self._task.done():
                self._task.cancel()
        finally:
            self._task = None
