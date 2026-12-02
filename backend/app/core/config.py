import os
from pathlib import Path
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BACKEND_DIR / ".env")


class Settings:
    STT_PROVIDER: str = os.getenv("STT_PROVIDER", "assemblyai")
    ASSEMBLYAI_API_KEY: str = os.getenv("ASSEMBLYAI_API_KEY", "").strip()
    ASSEMBLYAI_SPEECH_MODEL: str = os.getenv(
        "ASSEMBLYAI_SPEECH_MODEL", "assemblyai-stt-3-7-realtime"
    ).strip()
    ASSEMBLYAI_WS_URL: str = os.getenv(
        "ASSEMBLYAI_WS_URL", "wss://streaming.assemblyai.com/v3/ws"
    ).strip()
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development").strip()


settings = Settings()
