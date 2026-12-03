from typing import Any, Dict, List

from app.core.config import settings
from app.schemas.meeting_notes import MeetingNotesResponse, TranscriptSegmentInput
from app.services.intelligence.base import (
    BaseIntelligenceProvider,
    IntelligenceProviderError,
)
from app.services.intelligence.gemini_provider import GeminiIntelligenceProvider
from app.services.intelligence.transcript_processor import (
    chunk_formatted_lines,
    format_segments_for_prompt,
    prepare_finalized_segments,
)

PLACEHOLDER_KEYS = {"", "your_gemini_api_key", "your_api_key"}


def _merge_chunk_results(chunk_results: List[Dict[str, Any]]) -> Dict[str, Any]:
    seen_points = set()
    key_points: List[Dict[str, str]] = []

    seen_decisions = set()
    decisions: List[Dict[str, Any]] = []

    action_by_task: Dict[str, Dict[str, Any]] = {}
    action_order: List[str] = []

    for res in chunk_results:
        for kp in res.get("key_points", []):
            key = (kp["topic"].strip().lower(), kp["details"].strip().lower())
            if key not in seen_points:
                seen_points.add(key)
                key_points.append(kp)

        for dec in res.get("decisions", []):
            key = dec["decision"].strip().lower()
            if key not in seen_decisions:
                seen_decisions.add(key)
                decisions.append(dec)

        for act in res.get("action_items", []):
            task_key = act["task"].strip().lower()
            if task_key not in action_by_task:
                action_by_task[task_key] = dict(act)
                action_order.append(task_key)
            else:
                existing = action_by_task[task_key]
                if not existing.get("owner") and act.get("owner"):
                    existing["owner"] = act["owner"]
                if not existing.get("deadline") and act.get("deadline"):
                    existing["deadline"] = act["deadline"]

    return {
        "key_points": key_points,
        "decisions": decisions,
        "action_items": [action_by_task[k] for k in action_order],
    }


class IntelligenceManager:
    @staticmethod
    def create_provider() -> BaseIntelligenceProvider:
        provider_name = settings.LLM_PROVIDER.lower()
        if provider_name != "gemini":
            raise IntelligenceProviderError(
                f"Unsupported LLM provider: {settings.LLM_PROVIDER}",
                status_code=500,
            )

        api_key = settings.GEMINI_API_KEY
        if not api_key or api_key in PLACEHOLDER_KEYS:
            raise IntelligenceProviderError(
                "GEMINI_API_KEY is not configured on the backend.",
                status_code=503,
            )

        return GeminiIntelligenceProvider(
            api_key=api_key,
            model_name=settings.GEMINI_MODEL,
        )

    @classmethod
    async def generate_notes(
        cls,
        *,
        meeting_id: str,
        meeting_title: str,
        segments: List[TranscriptSegmentInput],
        provider: BaseIntelligenceProvider | None = None,
    ) -> MeetingNotesResponse:
        finalized = prepare_finalized_segments(segments)
        if not finalized:
            raise ValueError(
                "At least one finalized transcript segment is required to generate meeting notes."
            )

        active_provider = provider or cls.create_provider()
        lines = format_segments_for_prompt(finalized)
        chunks = chunk_formatted_lines(lines)

        if len(chunks) == 1:
            result = await active_provider.generate_meeting_notes(
                meeting_title=meeting_title,
                transcript_text=chunks[0],
            )
            return MeetingNotesResponse(
                meeting_id=meeting_id,
                title=meeting_title,
                model=active_provider.model_name,
                segment_count=len(finalized),
                summary=result["summary"],
                key_points=result["key_points"],
                decisions=result["decisions"],
                action_items=result["action_items"],
            )

        chunk_results: List[Dict[str, Any]] = []
        for chunk_text in chunks:
            res = await active_provider.generate_meeting_notes(
                meeting_title=meeting_title,
                transcript_text=chunk_text,
            )
            chunk_results.append(res)

        merged = _merge_chunk_results(chunk_results)
        chunk_summaries = [r["summary"] for r in chunk_results if r.get("summary")]

        try:
            final_summary = await active_provider.synthesize_summaries(
                meeting_title=meeting_title,
                chunk_summaries=chunk_summaries,
            )
        except IntelligenceProviderError:
            final_summary = " ".join(chunk_summaries)

        return MeetingNotesResponse(
            meeting_id=meeting_id,
            title=meeting_title,
            model=active_provider.model_name,
            segment_count=len(finalized),
            summary=final_summary,
            key_points=merged["key_points"],
            decisions=merged["decisions"],
            action_items=merged["action_items"],
        )
