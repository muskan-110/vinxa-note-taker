import asyncio
import logging
from typing import List, Optional
from uuid import UUID

from app.core.config import settings
from app.database.session import get_session_factory
from app.schemas.meeting_notes import TranscriptSegmentInput
from app.services.persistence.meeting_persistence import (
    parse_uuid,
    save_transcript_segments,
)
from app.services.transcription.base import TranscriptEvent

logger = logging.getLogger("vinxa.persistence.transcript_queue")

MAX_RETRIES = 3


class TranscriptPersistenceWorker:
    """Non-blocking background worker that persists finalized transcript segments."""

    def __init__(self, meeting_id: str) -> None:
        self.meeting_id_str = meeting_id
        self.meeting_uuid: Optional[UUID] = parse_uuid(meeting_id)
        self._queue: asyncio.Queue[Optional[TranscriptSegmentInput]] = asyncio.Queue(
            maxsize=500
        )
        self._task: Optional[asyncio.Task] = None
        self._failed_buffer: List[TranscriptSegmentInput] = []

    def _can_persist(self) -> bool:
        return (
            self.meeting_uuid is not None
            and bool(settings.DATABASE_URL)
            and settings.DATABASE_URL.startswith("postgresql")
        )

    def start(self) -> None:
        if not self._can_persist():
            return
        if self._task is None or self._task.done():
            self._task = asyncio.create_task(self._run())

    def enqueue(self, event: TranscriptEvent) -> None:
        if not event.is_final or not self._can_persist():
            return

        cleaned = (event.text or "").strip()
        if not cleaned:
            return

        turn_key = None
        if event.turn_order is not None:
            seg_idx = event.segment_index if event.segment_index is not None else 0
            turn_key = f"{event.source}-{event.turn_order}-{seg_idx}"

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
            logger.error(
                "Transcript persistence queue full | meeting_id=%s",
                self.meeting_id_str,
            )

    def _persist_batch_sync(self, batch: List[TranscriptSegmentInput]) -> None:
        if not self.meeting_uuid or not batch:
            return
        session_factory = get_session_factory()
        db = session_factory()
        try:
            save_transcript_segments(db, self.meeting_uuid, batch)
        finally:
            db.close()

    async def _flush_with_retry(self, batch: List[TranscriptSegmentInput]) -> None:
        if not batch:
            return

        combined = self._failed_buffer + batch
        self._failed_buffer = []

        for attempt in range(1, MAX_RETRIES + 1):
            try:
                await asyncio.to_thread(self._persist_batch_sync, combined)
                return
            except LookupError:
                logger.warning(
                    "Skipping persistence; meeting %s not found in DB.",
                    self.meeting_id_str,
                )
                return
            except Exception as exc:
                logger.warning(
                    "Transcript DB write failed (attempt %d/%d) | meeting_id=%s | err=%s",
                    attempt,
                    MAX_RETRIES,
                    self.meeting_id_str,
                    exc,
                )
                if attempt < MAX_RETRIES:
                    await asyncio.sleep(0.5 * attempt)

        # Keep bounded retry buffer so we don't silently drop without trace
        self._failed_buffer = combined[-100:]
        logger.error(
            "Exhausted retries persisting %d transcript segments | meeting_id=%s",
            len(combined),
            self.meeting_id_str,
        )

    async def _run(self) -> None:
        while True:
            item = await self._queue.get()
            if item is None:
                self._queue.task_done()
                break

            batch = [item]
            while not self._queue.empty() and len(batch) < 20:
                next_item = self._queue.get_nowait()
                if next_item is None:
                    self._queue.task_done()
                    await self._flush_with_retry(batch)
                    self._queue.task_done()
                    return
                batch.append(next_item)

            await self._flush_with_retry(batch)
            for _ in batch:
                self._queue.task_done()

    async def close(self) -> None:
        if self._task is None:
            return
        try:
            await self._queue.put(None)
            await asyncio.wait_for(self._task, timeout=5.0)
        except Exception as exc:
            logger.warning(
                "Transcript persistence worker close error | meeting_id=%s | err=%s",
                self.meeting_id_str,
                exc,
            )
            if self._task and not self._task.done():
                self._task.cancel()
        finally:
            self._task = None
