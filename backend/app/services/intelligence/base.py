from abc import ABC, abstractmethod
from typing import Any, Dict


class IntelligenceProviderError(Exception):
    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class BaseIntelligenceProvider(ABC):
    model_name: str = ""

    @abstractmethod
    async def generate_meeting_notes(
        self,
        *,
        meeting_title: str,
        transcript_text: str,
    ) -> Dict[str, Any]:
        """Analyze a formatted transcript and return structured meeting notes."""

    @abstractmethod
    async def synthesize_summaries(
        self,
        *,
        meeting_title: str,
        chunk_summaries: list[str],
    ) -> str:
        """Combine multiple chunk summaries into one cohesive meeting summary."""
