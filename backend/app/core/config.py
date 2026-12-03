import os
from pathlib import Path
from typing import Optional
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BACKEND_DIR / ".env")


def _parse_bool(value: str, default: bool = True) -> bool:
    if not value:
        return default
    return value.strip().lower() in ("1", "true", "yes", "on")


def _parse_max_speakers(value: str) -> Optional[int]:
    cleaned = (value or "").strip()
    if not cleaned:
        return None
    try:
        parsed = int(cleaned)
        if 1 <= parsed <= 10:
            return parsed
    except ValueError:
        pass
    return None


class Settings:
    STT_PROVIDER: str = os.getenv("STT_PROVIDER", "assemblyai")
    ASSEMBLYAI_API_KEY: str = os.getenv("ASSEMBLYAI_API_KEY", "").strip()
    ASSEMBLYAI_SPEECH_MODEL: str = os.getenv(
        "ASSEMBLYAI_SPEECH_MODEL", "assemblyai-stt-3-7-realtime"
    ).strip()
    ASSEMBLYAI_WS_URL: str = os.getenv(
        "ASSEMBLYAI_WS_URL", "wss://streaming.assemblyai.com/v3/ws"
    ).strip()
    ASSEMBLYAI_SPEAKER_LABELS: bool = _parse_bool(
        os.getenv("ASSEMBLYAI_SPEAKER_LABELS", "true"), default=True
    )
    ASSEMBLYAI_MAX_SPEAKERS: Optional[int] = _parse_max_speakers(
        os.getenv("ASSEMBLYAI_MAX_SPEAKERS", "")
    )
    LLM_PROVIDER: str = os.getenv("LLM_PROVIDER", "gemini").strip()
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development").strip()


settings = Settings()
