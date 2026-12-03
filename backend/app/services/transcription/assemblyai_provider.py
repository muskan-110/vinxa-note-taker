import asyncio
import json
import logging
from typing import Optional
from urllib.parse import urlencode
import websockets
from websockets.exceptions import InvalidStatus, WebSocketException

from app.services.transcription.base import (
    BaseTranscriptionProvider,
    ErrorCallback,
    TranscriptCallback,
    TranscriptEvent,
)

logger = logging.getLogger("vinxa.transcription.assemblyai")


class AssemblyAIStreamingProvider(BaseTranscriptionProvider):
    def __init__(
        self,
        *,
        api_key: str,
        meeting_id: str,
        source: str,
        speech_model: str = "assemblyai-stt-3-7-realtime",
        ws_url: str = "wss://streaming.assemblyai.com/v3/ws",
        sample_rate: int = 16000,
        encoding: str = "pcm_s16le",
        speaker_labels: bool = True,
        max_speakers: Optional[int] = None,
        on_transcript: TranscriptCallback,
        on_error: Optional[ErrorCallback] = None,
    ) -> None:
        self.api_key = api_key
        self.meeting_id = meeting_id
        self.source = source
        self.speech_model = speech_model
        self.ws_url = ws_url
        self.sample_rate = sample_rate
        self.encoding = encoding
        self.speaker_labels = speaker_labels
        self.max_speakers = max_speakers
        self.on_transcript = on_transcript
        self.on_error = on_error

        self._ws = None
        self._receive_task: Optional[asyncio.Task] = None
        self._terminated_event = asyncio.Event()
        self._closing = False

    def _build_url(self) -> str:
        params = {
            "sample_rate": self.sample_rate,
            "encoding": self.encoding,
            "format_turns": "true",
        }
        if self.speech_model:
            params["speech_model"] = self.speech_model
        if self.speaker_labels:
            params["speaker_labels"] = "true"
        if self.max_speakers is not None:
            params["max_speakers"] = self.max_speakers
        return f"{self.ws_url}?{urlencode(params)}"

    async def connect(self) -> None:
        url = self._build_url()
        headers = {"Authorization": self.api_key}

        try:
            self._ws = await websockets.connect(
                url,
                additional_headers=headers,
                open_timeout=10,
                close_timeout=5,
            )
        except InvalidStatus as exc:
            status_code = getattr(getattr(exc, "response", None), "status_code", None)
            if status_code in (401, 403):
                raise RuntimeError(
                    "AssemblyAI authentication failed. Check ASSEMBLYAI_API_KEY."
                ) from exc
            raise RuntimeError(
                f"AssemblyAI rejected WebSocket connection (HTTP {status_code})."
            ) from exc
        except Exception as exc:
            raise RuntimeError(
                "Unable to connect to AssemblyAI streaming service."
            ) from exc

        self._terminated_event.clear()
        self._closing = False
        self._receive_task = asyncio.create_task(self._receive_loop())
        logger.info(
            "AssemblyAI session connected | meeting_id=%s | source=%s | model=%s",
            self.meeting_id,
            self.source,
            self.speech_model,
        )

    async def send_audio(self, pcm_bytes: bytes) -> None:
        if not self._ws or self._closing or not pcm_bytes:
            return
        try:
            await self._ws.send(pcm_bytes)
        except WebSocketException as exc:
            logger.warning(
                "Failed sending audio to AssemblyAI | meeting_id=%s | source=%s | err=%s",
                self.meeting_id,
                self.source,
                exc,
            )
            if self.on_error:
                await self.on_error("Upstream AssemblyAI connection interrupted.")

    async def _receive_loop(self) -> None:
        if not self._ws:
            return

        try:
            async for raw_message in self._ws:
                if isinstance(raw_message, bytes):
                    continue

                try:
                    data = json.loads(raw_message)
                except json.JSONDecodeError:
                    continue

                msg_type = data.get("type")

                if msg_type == "Begin":
                    logger.info(
                        "AssemblyAI stream Begin | meeting_id=%s | source=%s | session_id=%s",
                        self.meeting_id,
                        self.source,
                        data.get("id"),
                    )

                elif msg_type == "Turn":
                    transcript_text = (data.get("transcript") or "").strip()
                    if not transcript_text:
                        continue

                    end_of_turn = bool(data.get("end_of_turn", False))
                    turn_order = data.get("turn_order")
                    words = data.get("words") or []

                    speaker_label = data.get("speaker_label")
                    if not speaker_label and words:
                        for w in words:
                            if isinstance(w, dict):
                                w_speaker = w.get("speaker_label") or w.get("speaker")
                                if w_speaker:
                                    speaker_label = w_speaker
                                    break

                    if isinstance(speaker_label, str):
                        speaker_label = speaker_label.strip() or None
                    else:
                        speaker_label = None

                    raw_confidence = data.get("speaker_confidence")
                    speaker_confidence: Optional[float] = None
                    if raw_confidence is not None:
                        try:
                            speaker_confidence = float(raw_confidence)
                        except (TypeError, ValueError):
                            speaker_confidence = None

                    start_ms = (
                        words[0].get("start")
                        if words and isinstance(words[0], dict)
                        else None
                    )
                    end_ms = (
                        words[-1].get("end")
                        if words and isinstance(words[-1], dict)
                        else None
                    )

                    event = TranscriptEvent(
                        meeting_id=self.meeting_id,
                        source=self.source,
                        text=transcript_text,
                        is_final=end_of_turn,
                        turn_order=turn_order,
                        start_ms=start_ms,
                        end_ms=end_ms,
                        speaker_label=speaker_label,
                        speaker_confidence=speaker_confidence,
                    )
                    await self.on_transcript(event)

                elif msg_type == "Termination":
                    logger.info(
                        "AssemblyAI stream Termination | meeting_id=%s | source=%s",
                        self.meeting_id,
                        self.source,
                    )
                    self._terminated_event.set()
                    break

                elif msg_type == "Error" or "error" in data:
                    err_msg = data.get("error") or data.get("message") or "AssemblyAI streaming error."
                    logger.error(
                        "AssemblyAI error | meeting_id=%s | source=%s | error=%s",
                        self.meeting_id,
                        self.source,
                        err_msg,
                    )
                    if self.on_error:
                        await self.on_error(str(err_msg))

        except asyncio.CancelledError:
            pass
        except WebSocketException as exc:
            if not self._closing:
                logger.warning(
                    "AssemblyAI receive loop closed | meeting_id=%s | source=%s | err=%s",
                    self.meeting_id,
                    self.source,
                    exc,
                )
                if self.on_error:
                    await self.on_error("AssemblyAI streaming connection closed unexpectedly.")
        finally:
            self._terminated_event.set()

    async def close(self) -> None:
        self._closing = True

        if self._ws:
            try:
                await self._ws.send(json.dumps({"type": "Terminate"}))
                await asyncio.wait_for(self._terminated_event.wait(), timeout=1.5)
            except Exception:
                pass

        if self._receive_task and not self._receive_task.done():
            self._receive_task.cancel()
            try:
                await self._receive_task
            except asyncio.CancelledError:
                pass
            self._receive_task = None

        if self._ws:
            try:
                await self._ws.close()
            except Exception:
                pass
            self._ws = None
