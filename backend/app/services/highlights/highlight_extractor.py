import asyncio
import hashlib
import json
import logging
import re
import urllib.error
import urllib.request
from typing import Any, Dict, List, Optional

from app.core.config import settings
from app.schemas.meeting_notes import TranscriptSegmentInput
from app.services.intelligence.base import IntelligenceProviderError

logger = logging.getLogger("vinxa.highlights.extractor")

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"

ALLOWED_CATEGORIES = {
    "DECISION",
    "ACTION",
    "DEADLINE",
    "KEY_POINT",
    "RISK",
    "BLOCKER",
    "QUESTION",
}

HIGHLIGHTS_RESPONSE_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "highlights": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "title": {"type": "STRING"},
                    "description": {"type": "STRING"},
                    "category": {"type": "STRING"},
                    "evidence_text": {"type": "STRING"},
                    "speaker_label": {"type": "STRING", "nullable": True},
                },
                "required": ["title", "description", "category", "evidence_text"],
            },
        }
    },
    "required": ["highlights"],
}

HIGHLIGHT_SYSTEM_PROMPT = """You are Vinxa, an AI meeting intelligence assistant identifying ONLY genuinely important moments during a live meeting.

Allowed categories: DECISION, ACTION, DEADLINE, KEY_POINT, RISK, BLOCKER, QUESTION.

STRICT RULES:
1. Do NOT extract highlights for casual greetings, filler, or routine chatter. Return an empty list [] if nothing significant occurred.
2. Every highlight MUST include exact "evidence_text" copied from the supplied transcript window.
3. Never invent decisions, commitments, deadlines, or speaker labels.
4. Set "speaker_label" to null if the speaker is missing, PENDING, or UNKNOWN.
5. Keep "title" short (3-8 words) and "description" concise (1 sentence).
"""


def compute_highlight_dedup_hash(category: str, evidence_text: str) -> str:
    norm_ev = re.sub(r"\s+", " ", evidence_text.strip().lower())
    raw = f"{category.strip().upper()}:{norm_ev}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _normalize_speaker(raw: Optional[str]) -> Optional[str]:
    if not raw or not isinstance(raw, str):
        return None
    cleaned = raw.strip()
    if not cleaned or cleaned.upper() in ("PENDING", "UNKNOWN", "NULL", "NONE"):
        return None
    return cleaned


def _find_matching_segment(
    evidence_text: str,
    segments: List[TranscriptSegmentInput],
) -> Optional[TranscriptSegmentInput]:
    ev_lower = re.sub(r"\s+", " ", evidence_text.strip().lower())
    if not ev_lower:
        return None

    # 1. Exact substring match in a segment
    for seg in segments:
        seg_lower = re.sub(r"\s+", " ", (seg.text or "").strip().lower())
        if ev_lower in seg_lower or (len(seg_lower) >= 12 and seg_lower in ev_lower):
            return seg

    # 2. Token overlap fallback (>= 60% of evidence words in segment)
    ev_words = set(re.findall(r"\w+", ev_lower))
    if not ev_words:
        return None

    best_seg = None
    best_score = 0.0
    for seg in segments:
        seg_words = set(re.findall(r"\w+", (seg.text or "").lower()))
        if not seg_words:
            continue
        overlap = len(ev_words & seg_words) / len(ev_words)
        if overlap > best_score:
            best_score = overlap
            best_seg = seg

    if best_score >= 0.6:
        return best_seg
    return None


def validate_and_ground_highlights(
    raw_payload: Any,
    window_segments: List[TranscriptSegmentInput],
) -> List[Dict[str, Any]]:
    if not isinstance(raw_payload, dict):
        return []
    raw_items = raw_payload.get("highlights")
    if not isinstance(raw_items, list):
        return []

    grounded: List[Dict[str, Any]] = []
    seen_hashes = set()

    for item in raw_items:
        if not isinstance(item, dict):
            continue

        title = str(item.get("title") or "").strip()
        description = str(item.get("description") or "").strip()
        category = str(item.get("category") or "").strip().upper()
        evidence_text = str(item.get("evidence_text") or "").strip()

        if not title or not description or not evidence_text:
            continue
        if category not in ALLOWED_CATEGORIES:
            continue

        matched_seg = _find_matching_segment(evidence_text, window_segments)
        if matched_seg is None:
            # Reject unsupported / hallucinated highlights not grounded in the window
            continue

        dedup_hash = compute_highlight_dedup_hash(category, evidence_text)
        if dedup_hash in seen_hashes:
            continue
        seen_hashes.add(dedup_hash)

        speaker = _normalize_speaker(matched_seg.speaker_label) or _normalize_speaker(
            item.get("speaker_label")
        )

        grounded.append(
            {
                "title": title[:255],
                "description": description,
                "category": category,
                "speaker_label": speaker,
                "source": matched_seg.source,
                "start_time": matched_seg.start_ms,
                "end_time": matched_seg.end_ms,
                "confidence": matched_seg.speaker_confidence,
                "evidence_text": evidence_text,
                "dedup_hash": dedup_hash,
            }
        )

    return grounded


class HighlightExtractor:
    def __init__(
        self,
        *,
        api_key: Optional[str] = None,
        model_name: Optional[str] = None,
        timeout_seconds: int = 30,
    ) -> None:
        self.api_key = (api_key if api_key is not None else settings.GEMINI_API_KEY).strip()
        self.model_name = (model_name or settings.GEMINI_MODEL or "gemini-2.5-flash").strip()
        self.timeout_seconds = timeout_seconds

    def _call_gemini(self, prompt_text: str) -> Dict[str, Any]:
        if not self.api_key or self.api_key in {"your_gemini_api_key", "your_api_key"}:
            raise IntelligenceProviderError(
                "GEMINI_API_KEY is not configured.", status_code=503
            )

        url = f"{GEMINI_API_BASE}/{self.model_name}:generateContent"
        payload = {
            "systemInstruction": {"parts": [{"text": HIGHLIGHT_SYSTEM_PROMPT}]},
            "contents": [{"role": "user", "parts": [{"text": prompt_text}]}],
            "generationConfig": {
                "temperature": 0.1,
                "responseMimeType": "application/json",
                "responseSchema": HIGHLIGHTS_RESPONSE_SCHEMA,
            },
        }
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            method="POST",
            headers={
                "Content-Type": "application/json",
                "x-goog-api-key": self.api_key,
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=self.timeout_seconds) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if exc.code == 429:
                raise IntelligenceProviderError(
                    "Gemini rate limit exceeded during highlight extraction.",
                    status_code=429,
                ) from exc
            raise IntelligenceProviderError(
                f"Gemini highlight request failed (HTTP {exc.code}).",
                status_code=502,
            ) from exc
        except Exception as exc:
            raise IntelligenceProviderError(
                "Unable to reach Gemini for highlight extraction.",
                status_code=504,
            ) from exc

        candidates = data.get("candidates") or []
        if not candidates:
            return {"highlights": []}
        parts = (candidates[0].get("content") or {}).get("parts") or []
        text = "".join(p.get("text", "") for p in parts if isinstance(p, dict)).strip()
        if not text:
            return {"highlights": []}
        try:
            return json.loads(text)
        except json.JSONDecodeError as exc:
            raise IntelligenceProviderError(
                "Gemini returned malformed JSON for highlights.",
                status_code=502,
            ) from exc

    async def extract_from_window(
        self,
        segments: List[TranscriptSegmentInput],
    ) -> List[Dict[str, Any]]:
        finalized = [
            s for s in segments if s.is_final and (s.text or "").strip()
        ]
        if not finalized:
            return []

        formatted_lines = []
        for seg in finalized:
            src = "Microphone" if seg.source == "microphone" else "Browser Tab"
            spk = _normalize_speaker(seg.speaker_label)
            spk_part = f" | Speaker {spk}" if spk and not spk.startswith("Speaker ") else (f" | {spk}" if spk else "")
            formatted_lines.append(f"[{src}{spk_part}] {seg.text.strip()}")

        prompt_text = "Transcript Window:\n" + "\n".join(formatted_lines)
        raw = await asyncio.to_thread(self._call_gemini, prompt_text)
        return validate_and_ground_highlights(raw, finalized)
