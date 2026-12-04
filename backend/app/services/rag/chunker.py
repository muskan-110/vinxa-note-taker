from typing import Any, Dict, List, Optional

from app.models.action_item import ActionItem
from app.models.decision import Decision
from app.models.meeting import Meeting
from app.models.meeting_note import MeetingNote
from app.models.transcript_segment import TranscriptSegment


def _format_ms(ms: Optional[int]) -> Optional[str]:
    if ms is None:
        return None
    total_seconds = max(0, ms // 1000)
    hours = total_seconds // 3600
    minutes = (total_seconds % 3600) // 60
    seconds = total_seconds % 60
    if hours > 0:
        return f"{hours:02d}:{minutes:02d}:{seconds:02d}"
    return f"{minutes:02d}:{seconds:02d}"


def build_meeting_chunks(
    *,
    meeting: Meeting,
    segments: List[TranscriptSegment],
    note: Optional[MeetingNote],
    decisions: List[Decision],
    action_items: List[ActionItem],
    max_chars: int = 900,
    overlap_segments: int = 1,
) -> List[Dict[str, Any]]:
    meeting_id_str = str(meeting.id)
    meeting_dt = meeting.started_at or meeting.created_at
    meeting_date_iso = meeting_dt.date().isoformat() if meeting_dt else None
    chunks: List[Dict[str, Any]] = []

    # 1. Finalized transcript chunks with overlap
    finalized = [s for s in segments if s.is_final and (s.text or "").strip()]
    idx = 0
    chunk_num = 0
    total = len(finalized)

    while idx < total:
        window: List[TranscriptSegment] = []
        char_len = 0
        cursor = idx

        while cursor < total:
            seg = finalized[cursor]
            spk = seg.speaker_label or "Unattributed"
            if spk not in ("Unattributed", "PENDING", "UNKNOWN") and not spk.startswith("Speaker "):
                spk = f"Speaker {spk}"
            line = f"[{spk}] {seg.text.strip()}"
            added = len(line) + (1 if window else 0)
            if window and char_len + added > max_chars:
                break
            window.append(seg)
            char_len += added
            cursor += 1

        speakers_in_window = sorted(
            {
                (
                    s.speaker_label
                    if s.speaker_label.startswith("Speaker ")
                    else f"Speaker {s.speaker_label}"
                )
                for s in window
                if s.speaker_label and s.speaker_label.upper() not in ("PENDING", "UNKNOWN")
            }
        )
        sources_in_window = sorted({s.source for s in window if s.source})

        formatted_lines = []
        for s in window:
            ts = _format_ms(s.start_time)
            spk = s.speaker_label
            if spk and spk.upper() not in ("PENDING", "UNKNOWN") and not spk.startswith("Speaker "):
                spk = f"Speaker {spk}"
            prefix_parts = [p for p in (ts, spk) if p]
            prefix = f"[{' | '.join(prefix_parts)}] " if prefix_parts else ""
            formatted_lines.append(f"{prefix}{s.text.strip()}")

        chunks.append(
            {
                "chunk_id": f"{meeting_id_str}:transcript:{chunk_num}",
                "meeting_id": meeting_id_str,
                "meeting_title": meeting.title,
                "meeting_date": meeting_date_iso,
                "content_type": "transcript",
                "speaker_label": ", ".join(speakers_in_window) if speakers_in_window else None,
                "source": ", ".join(sources_in_window) if sources_in_window else None,
                "start_time": window[0].start_time,
                "end_time": window[-1].end_time,
                "timestamp": _format_ms(window[0].start_time),
                "text": "\n".join(formatted_lines),
            }
        )
        chunk_num += 1

        if cursor >= total:
            break
        next_idx = cursor - overlap_segments
        idx = next_idx if next_idx > idx else cursor

    # 2. Meeting summary & key points
    if note and (note.summary or "").strip():
        chunks.append(
            {
                "chunk_id": f"{meeting_id_str}:summary:0",
                "meeting_id": meeting_id_str,
                "meeting_title": meeting.title,
                "meeting_date": meeting_date_iso,
                "content_type": "summary",
                "speaker_label": None,
                "source": None,
                "start_time": None,
                "end_time": None,
                "timestamp": None,
                "text": f"Meeting Summary ({meeting.title}): {note.summary.strip()}",
            }
        )

        for kp_idx, kp in enumerate(note.key_points or []):
            if not isinstance(kp, dict):
                continue
            topic = str(kp.get("topic") or "").strip()
            details = str(kp.get("details") or "").strip()
            if topic or details:
                chunks.append(
                    {
                        "chunk_id": f"{meeting_id_str}:key_point:{kp_idx}",
                        "meeting_id": meeting_id_str,
                        "meeting_title": meeting.title,
                        "meeting_date": meeting_date_iso,
                        "content_type": "key_point",
                        "speaker_label": None,
                        "source": None,
                        "start_time": None,
                        "end_time": None,
                        "timestamp": None,
                        "text": f"Key Point - {topic}: {details}",
                    }
                )

    # 3. Decisions
    for dec_idx, dec in enumerate(decisions):
        if not (dec.description or "").strip():
            continue
        spk = dec.speaker
        chunks.append(
            {
                "chunk_id": f"{meeting_id_str}:decision:{dec_idx}",
                "meeting_id": meeting_id_str,
                "meeting_title": meeting.title,
                "meeting_date": meeting_date_iso,
                "content_type": "decision",
                "speaker_label": spk,
                "source": None,
                "start_time": None,
                "end_time": None,
                "timestamp": dec.timestamp,
                "text": f"Decision ({spk or 'Unattributed'}): {dec.description.strip()}",
            }
        )

    # 4. Action items
    for act_idx, act in enumerate(action_items):
        if not (act.description or "").strip():
            continue
        owner_str = act.owner or "Unassigned"
        deadline_str = act.deadline or "No deadline"
        chunks.append(
            {
                "chunk_id": f"{meeting_id_str}:action_item:{act_idx}",
                "meeting_id": meeting_id_str,
                "meeting_title": meeting.title,
                "meeting_date": meeting_date_iso,
                "content_type": "action_item",
                "speaker_label": act.owner,
                "source": None,
                "start_time": None,
                "end_time": None,
                "timestamp": act.timestamp,
                "text": f"Action Item: {act.description.strip()} | Owner: {owner_str} | Deadline: {deadline_str}",
            }
        )

    return chunks
