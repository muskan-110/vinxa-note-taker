import asyncio
import json
import logging
import urllib.error
import urllib.request
from typing import Any, Dict, List, Optional

from app.services.intelligence.base import (
    BaseIntelligenceProvider,
    IntelligenceProviderError,
)

logger = logging.getLogger("vinxa.intelligence.gemini")

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"

NULL_LIKE_STRINGS = {"", "null", "none", "n/a", "unknown", "unassigned", "not mentioned"}

NOTES_RESPONSE_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "summary": {"type": "STRING"},
        "key_points": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "topic": {"type": "STRING"},
                    "details": {"type": "STRING"},
                },
                "required": ["topic", "details"],
            },
        },
        "decisions": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "decision": {"type": "STRING"},
                    "speaker": {"type": "STRING", "nullable": True},
                },
                "required": ["decision"],
            },
        },
        "action_items": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "task": {"type": "STRING"},
                    "owner": {"type": "STRING", "nullable": True},
                    "deadline": {"type": "STRING", "nullable": True},
                    "context": {"type": "STRING"},
                },
                "required": ["task", "context"],
            },
        },
    },
    "required": ["summary", "key_points", "decisions", "action_items"],
}

SYSTEM_PROMPT = """You are Vinxa, an expert AI meeting intelligence assistant.
Analyze the provided finalized meeting transcript and extract accurate, structured meeting notes.

CRITICAL RULES:
1. Base everything strictly on the provided transcript. Never invent facts, owners, deadlines, or decisions.
2. Speaker labels are scoped to their audio source (Microphone vs Browser Tab). Do NOT assume Speaker A in Microphone is the same person as Speaker A in Browser Tab. When referencing a speaker, include the source if helpful (e.g., "Microphone Speaker A" or "Browser Tab Speaker B") or use the speaker label as written.
3. Only list explicit, confirmed decisions under "decisions". Do not confuse brainstorming, suggestions, or open questions with confirmed decisions.
4. For "action_items", set "owner" to null if no assignee is clearly identifiable, and set "deadline" to null if no deadline is explicitly mentioned.
5. Keep "summary" concise (2-4 sentences) covering the meeting overview, main topics, and outcomes.
"""


def _normalize_optional_str(value: Any) -> Optional[str]:
    if value is None:
        return None
    text = str(value).strip()
    if text.lower() in NULL_LIKE_STRINGS:
        return None
    return text


def validate_and_normalize_notes(raw: Any) -> Dict[str, Any]:
    if not isinstance(raw, dict):
        raise IntelligenceProviderError(
            "Gemini returned an invalid response structure.", status_code=502
        )

    summary = str(raw.get("summary") or "").strip()
    if not summary:
        raise IntelligenceProviderError(
            "Gemini response was missing a meeting summary.", status_code=502
        )

    raw_key_points = raw.get("key_points")
    if raw_key_points is None:
        raw_key_points = []
    if not isinstance(raw_key_points, list):
        raise IntelligenceProviderError(
            "Gemini returned invalid key_points format.", status_code=502
        )

    key_points: List[Dict[str, str]] = []
    for item in raw_key_points:
        if not isinstance(item, dict):
            continue
        topic = str(item.get("topic") or "").strip()
        details = str(item.get("details") or "").strip()
        if topic or details:
            key_points.append(
                {
                    "topic": topic or "Discussion Point",
                    "details": details or topic,
                }
            )

    raw_decisions = raw.get("decisions")
    if raw_decisions is None:
        raw_decisions = []
    if not isinstance(raw_decisions, list):
        raise IntelligenceProviderError(
            "Gemini returned invalid decisions format.", status_code=502
        )

    decisions: List[Dict[str, Optional[str]]] = []
    for item in raw_decisions:
        if not isinstance(item, dict):
            continue
        decision_text = str(item.get("decision") or "").strip()
        if decision_text:
            decisions.append(
                {
                    "decision": decision_text,
                    "speaker": _normalize_optional_str(item.get("speaker")),
                }
            )

    raw_actions = raw.get("action_items")
    if raw_actions is None:
        raw_actions = []
    if not isinstance(raw_actions, list):
        raise IntelligenceProviderError(
            "Gemini returned invalid action_items format.", status_code=502
        )

    action_items: List[Dict[str, Optional[str]]] = []
    for item in raw_actions:
        if not isinstance(item, dict):
            continue
        task = str(item.get("task") or "").strip()
        if not task:
            continue
        context = str(item.get("context") or "").strip() or "Discussed during the meeting."
        action_items.append(
            {
                "task": task,
                "owner": _normalize_optional_str(item.get("owner")),
                "deadline": _normalize_optional_str(item.get("deadline")),
                "context": context,
            }
        )

    return {
        "summary": summary,
        "key_points": key_points,
        "decisions": decisions,
        "action_items": action_items,
    }


class GeminiIntelligenceProvider(BaseIntelligenceProvider):
    def __init__(
        self,
        *,
        api_key: str,
        model_name: str = "gemini-2.5-flash",
        timeout_seconds: int = 45,
    ) -> None:
        self.api_key = api_key
        self.model_name = model_name
        self.timeout_seconds = timeout_seconds

    def _post_generate_content(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        url = f"{GEMINI_API_BASE}/{self.model_name}:generateContent"
        body = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=body,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "x-goog-api-key": self.api_key,
            },
        )

        try:
            with urllib.request.urlopen(req, timeout=self.timeout_seconds) as resp:
                resp_text = resp.read().decode("utf-8")
                return json.loads(resp_text)
        except urllib.error.HTTPError as exc:
            status = exc.code
            if status in (401, 403):
                raise IntelligenceProviderError(
                    "Gemini API authentication failed. Check GEMINI_API_KEY.",
                    status_code=502,
                ) from exc
            if status == 429:
                raise IntelligenceProviderError(
                    "Gemini API rate limit exceeded. Please wait a moment and retry.",
                    status_code=429,
                ) from exc
            if status == 404:
                raise IntelligenceProviderError(
                    f"Configured Gemini model '{self.model_name}' was not found.",
                    status_code=502,
                ) from exc
            raise IntelligenceProviderError(
                f"Gemini API request failed with HTTP {status}.",
                status_code=502,
            ) from exc
        except urllib.error.URLError as exc:
            raise IntelligenceProviderError(
                "Unable to reach Gemini API. Check network connectivity and retry.",
                status_code=504,
            ) from exc
        except TimeoutError as exc:
            raise IntelligenceProviderError(
                "Gemini API request timed out. Please retry.",
                status_code=504,
            ) from exc
        except json.JSONDecodeError as exc:
            raise IntelligenceProviderError(
                "Gemini API returned malformed HTTP JSON.",
                status_code=502,
            ) from exc

    @staticmethod
    def _extract_text_from_response(response_data: Dict[str, Any]) -> str:
        candidates = response_data.get("candidates") or []
        if not candidates:
            raise IntelligenceProviderError(
                "Gemini returned no candidate responses.", status_code=502
            )

        content = candidates[0].get("content") or {}
        parts = content.get("parts") or []
        text_parts = [p.get("text", "") for p in parts if isinstance(p, dict)]
        combined = "".join(text_parts).strip()
        if not combined:
            raise IntelligenceProviderError(
                "Gemini returned an empty response.", status_code=502
            )
        return combined

    async def generate_meeting_notes(
        self,
        *,
        meeting_title: str,
        transcript_text: str,
    ) -> Dict[str, Any]:
        prompt = (
            f"Meeting Title: {meeting_title}\n\n"
            f"Finalized Transcript:\n{transcript_text}"
        )

        payload = {
            "systemInstruction": {"parts": [{"text": SYSTEM_PROMPT}]},
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {
                "temperature": 0.2,
                "responseMimeType": "application/json",
                "responseSchema": NOTES_RESPONSE_SCHEMA,
            },
        }

        response_data = await asyncio.to_thread(self._post_generate_content, payload)
        raw_text = self._extract_text_from_response(response_data)

        try:
            parsed = json.loads(raw_text)
        except json.JSONDecodeError as exc:
            logger.warning("Failed to parse Gemini JSON output: %s", exc)
            raise IntelligenceProviderError(
                "Gemini returned invalid JSON for meeting notes.",
                status_code=502,
            ) from exc

        return validate_and_normalize_notes(parsed)

    async def synthesize_summaries(
        self,
        *,
        meeting_title: str,
        chunk_summaries: List[str],
    ) -> str:
        joined = "\n\n".join(
            f"Part {idx + 1}: {s}" for idx, s in enumerate(chunk_summaries)
        )
        prompt = (
            f"Meeting Title: {meeting_title}\n\n"
            "Combine these chronological meeting part summaries into a single concise "
            "2-4 sentence executive summary without losing key outcomes:\n\n"
            f"{joined}"
        )
        payload = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.2},
        }
        response_data = await asyncio.to_thread(self._post_generate_content, payload)
        return self._extract_text_from_response(response_data)
