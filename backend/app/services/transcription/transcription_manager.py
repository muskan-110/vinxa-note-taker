from typing import Optional

from app.core.config import settings
from app.services.transcription.assemblyai_provider import AssemblyAIStreamingProvider
from app.services.transcription.base import (
    BaseTranscriptionProvider,
    ErrorCallback,
    TranscriptCallback,
)

PLACEHOLDER_KEYS = {"", "your_assemblyai_api_key"}


class TranscriptionManager:
    @staticmethod
    def create_session(
        *,
        meeting_id: str,
        source: str,
        sample_rate: int = 16000,
        encoding: str = "pcm_s16le",
        on_transcript: TranscriptCallback,
        on_error: Optional[ErrorCallback] = None,
    ) -> BaseTranscriptionProvider:
        provider_name = settings.STT_PROVIDER.lower()

        if provider_name != "assemblyai":
            raise ValueError(f"Unsupported STT provider: {settings.STT_PROVIDER}")

        api_key = settings.ASSEMBLYAI_API_KEY
        if not api_key or api_key in PLACEHOLDER_KEYS:
            raise ValueError(
                "ASSEMBLYAI_API_KEY is not configured on the backend."
            )

        if encoding != "pcm_s16le":
            raise ValueError(
                f"Unsupported audio encoding '{encoding}'. Expected 'pcm_s16le' at 16000 Hz."
            )

        return AssemblyAIStreamingProvider(
            api_key=api_key,
            meeting_id=meeting_id,
            source=source,
            speech_model=settings.ASSEMBLYAI_SPEECH_MODEL,
            ws_url=settings.ASSEMBLYAI_WS_URL,
            sample_rate=sample_rate,
            encoding=encoding,
            speaker_labels=settings.ASSEMBLYAI_SPEAKER_LABELS,
            max_speakers=settings.ASSEMBLYAI_MAX_SPEAKERS,
            on_transcript=on_transcript,
            on_error=on_error,
        )
