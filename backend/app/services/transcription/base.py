from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Awaitable, Callable, Optional


@dataclass
class TranscriptEvent:
    meeting_id: str
    source: str
    text: str
    is_final: bool
    turn_order: Optional[int] = None
    segment_index: Optional[int] = None
    start_ms: Optional[int] = None
    end_ms: Optional[int] = None
    speaker_label: Optional[str] = None
    speaker_confidence: Optional[float] = None

    def to_dict(self) -> dict:
        return {
            "type": "transcript",
            "meeting_id": self.meeting_id,
            "source": self.source,
            "text": self.text,
            "is_final": self.is_final,
            "turn_order": self.turn_order,
            "segment_index": self.segment_index,
            "start_ms": self.start_ms,
            "end_ms": self.end_ms,
            "speaker_label": self.speaker_label,
            "speaker_confidence": self.speaker_confidence,
        }


TranscriptCallback = Callable[[TranscriptEvent], Awaitable[None]]
ErrorCallback = Callable[[str], Awaitable[None]]


class BaseTranscriptionProvider(ABC):
    @abstractmethod
    async def connect(self) -> None:
        """Establish upstream streaming transcription session."""

    @abstractmethod
    async def send_audio(self, pcm_bytes: bytes) -> None:
        """Send raw PCM audio bytes to the upstream provider."""

    @abstractmethod
    async def close(self) -> None:
        """Gracefully terminate and clean up the upstream session."""
