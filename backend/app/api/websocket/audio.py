import json
import logging
import re
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.services.highlights import LiveHighlightWorker
from app.services.persistence import TranscriptPersistenceWorker
from app.services.transcription import (
    BaseTranscriptionProvider,
    TranscriptEvent,
    TranscriptionManager,
)

logger = logging.getLogger("vinxa.websocket.audio")
if not logger.handlers:
    logging.basicConfig(level=logging.INFO)

router = APIRouter(tags=["WebSocket Audio"])

VALID_SOURCES = {"microphone", "tab"}
MEETING_ID_PATTERN = re.compile(r"^[a-zA-Z0-9_-]{1,64}$")
MAX_CHUNK_BYTES = 1024 * 1024  # 1 MB per audio chunk
STATUS_UPDATE_INTERVAL_CHUNKS = 8


async def _handle_audio_stream(
    websocket: WebSocket,
    meeting_id: str,
    source: str,
) -> None:
    if not MEETING_ID_PATTERN.match(meeting_id):
        await websocket.close(code=1008, reason="Invalid meeting_id")
        logger.warning("Rejected WebSocket connection: invalid meeting_id=%r", meeting_id)
        return

    if source not in VALID_SOURCES:
        await websocket.close(code=1008, reason="Unsupported audio source")
        logger.warning("Rejected WebSocket connection: unsupported source=%r", source)
        return

    await websocket.accept()
    logger.info("WebSocket connected | meeting_id=%s | source=%s", meeting_id, source)

    session = {
        "meeting_id": meeting_id,
        "source": source,
        "streaming": False,
        "encoding": "pcm_s16le",
        "sample_rate": 16000,
        "total_chunks": 0,
        "total_bytes": 0,
        "last_chunk_at": None,
    }
    transcription_provider: Optional[BaseTranscriptionProvider] = None
    persistence_worker = TranscriptPersistenceWorker(meeting_id)
    persistence_worker.start()

    async def forward_highlight(highlight_payload: dict) -> None:
        try:
            await websocket.send_json(
                {
                    "type": "highlight",
                    "meeting_id": meeting_id,
                    "source": source,
                    "highlight": highlight_payload,
                }
            )
        except Exception:
            pass

    highlight_worker = LiveHighlightWorker(
        meeting_id, on_highlight=forward_highlight
    )
    highlight_worker.start()

    async def forward_transcript(event: TranscriptEvent) -> None:
        try:
            await websocket.send_json(event.to_dict())
        except Exception:
            pass
        persistence_worker.enqueue(event)
        highlight_worker.enqueue(event)

    async def forward_transcription_error(err_message: str) -> None:
        try:
            await websocket.send_json({"type": "error", "message": err_message})
        except Exception:
            pass

    async def close_transcription_provider() -> None:
        nonlocal transcription_provider
        if transcription_provider is not None:
            provider = transcription_provider
            transcription_provider = None
            await provider.close()

    try:
        await websocket.send_json(
            {
                "type": "connected",
                "meeting_id": meeting_id,
                "source": source,
                "status": "connected",
            }
        )

        while True:
            message = await websocket.receive()
            msg_type = message.get("type")

            if msg_type == "websocket.disconnect":
                break

            if message.get("text") is not None:
                raw_text = message["text"]
                try:
                    payload = json.loads(raw_text)
                except json.JSONDecodeError:
                    await websocket.send_json(
                        {"type": "error", "message": "Invalid JSON control message."}
                    )
                    continue

                if not isinstance(payload, dict):
                    await websocket.send_json(
                        {"type": "error", "message": "Control message must be a JSON object."}
                    )
                    continue

                action = payload.get("type")

                if action == "start":
                    await close_transcription_provider()

                    encoding = payload.get("encoding", "pcm_s16le")
                    sample_rate = int(payload.get("sample_rate", 16000))
                    session["encoding"] = encoding
                    session["sample_rate"] = sample_rate

                    try:
                        provider = TranscriptionManager.create_session(
                            meeting_id=meeting_id,
                            source=source,
                            sample_rate=sample_rate,
                            encoding=encoding,
                            on_transcript=forward_transcript,
                            on_error=forward_transcription_error,
                        )
                        await provider.connect()
                        transcription_provider = provider
                        session["streaming"] = True
                        logger.info(
                            "Stream started | meeting_id=%s | source=%s | encoding=%s | sample_rate=%d",
                            meeting_id,
                            source,
                            encoding,
                            sample_rate,
                        )
                        await websocket.send_json(
                            {
                                "type": "stream_started",
                                "meeting_id": meeting_id,
                                "source": source,
                                "encoding": encoding,
                                "sample_rate": sample_rate,
                            }
                        )
                    except Exception as exc:
                        session["streaming"] = False
                        logger.warning(
                            "Transcription start failed | meeting_id=%s | source=%s | err=%s",
                            meeting_id,
                            source,
                            exc,
                        )
                        await websocket.send_json(
                            {
                                "type": "error",
                                "message": str(exc),
                            }
                        )

                elif action == "stop":
                    session["streaming"] = False
                    await close_transcription_provider()
                    logger.info(
                        "Stream stopped | meeting_id=%s | source=%s | total_chunks=%d | total_bytes=%d",
                        meeting_id,
                        source,
                        session["total_chunks"],
                        session["total_bytes"],
                    )
                    await websocket.send_json(
                        {
                            "type": "stream_stopped",
                            "meeting_id": meeting_id,
                            "source": source,
                            "total_chunks": session["total_chunks"],
                            "total_bytes": session["total_bytes"],
                        }
                    )

                else:
                    await websocket.send_json(
                        {
                            "type": "error",
                            "message": f"Unsupported control message type: {action}",
                        }
                    )

            elif message.get("bytes") is not None:
                chunk = message["bytes"]
                chunk_size = len(chunk)

                if chunk_size == 0:
                    await websocket.send_json(
                        {"type": "error", "message": "Empty audio chunk ignored."}
                    )
                    continue

                if chunk_size > MAX_CHUNK_BYTES:
                    await websocket.send_json(
                        {
                            "type": "error",
                            "message": f"Audio chunk exceeds maximum size ({MAX_CHUNK_BYTES} bytes).",
                        }
                    )
                    continue

                session["total_chunks"] += 1
                session["total_bytes"] += chunk_size
                session["last_chunk_at"] = datetime.now(timezone.utc).isoformat()

                if transcription_provider is not None and session["streaming"]:
                    await transcription_provider.send_audio(chunk)

                if session["total_chunks"] % STATUS_UPDATE_INTERVAL_CHUNKS == 0:
                    await websocket.send_json(
                        {
                            "type": "status_update",
                            "meeting_id": meeting_id,
                            "source": source,
                            "total_chunks": session["total_chunks"],
                            "total_bytes": session["total_bytes"],
                            "last_chunk_at": session["last_chunk_at"],
                        }
                    )

    except WebSocketDisconnect:
        logger.info(
            "WebSocket disconnected | meeting_id=%s | source=%s | total_chunks=%d | total_bytes=%d",
            meeting_id,
            source,
            session["total_chunks"],
            session["total_bytes"],
        )
    except Exception as exc:
        logger.exception(
            "WebSocket error | meeting_id=%s | source=%s | error=%s",
            meeting_id,
            source,
            exc,
        )
        try:
            await websocket.close(code=1011, reason="Internal server error")
        except Exception:
            pass
    finally:
        await close_transcription_provider()
        await persistence_worker.close()
        await highlight_worker.close()


@router.websocket("/ws/meetings/{meeting_id}/microphone")
async def microphone_audio_ws(websocket: WebSocket, meeting_id: str) -> None:
    await _handle_audio_stream(websocket, meeting_id, "microphone")


@router.websocket("/ws/meetings/{meeting_id}/tab")
async def tab_audio_ws(websocket: WebSocket, meeting_id: str) -> None:
    await _handle_audio_stream(websocket, meeting_id, "tab")
