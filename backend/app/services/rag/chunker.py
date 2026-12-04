from typing import Any, Dict, List, Optional, Tuple

from app.models.action_item import ActionItem
from app.models.decision import Decision
from app.models.meeting import Meeting
from app.models.meeting_note import MeetingNote
from app.models.transcript_segment import TranscriptSegment


def _resolve_speaker(
    source: Optional[str],
    raw_label: Optional[str],
    speaker_map: Optional[Dict[Tuple[str, str], str]] = None,
) -> Optional[str]:
    if not raw_label:
        return None
    cleaned = raw_label.strip()
    if not cleaned or cleaned.upper() in ("PENDING", "UNKNOWN"):
        return cleaned if cleaned else None
    orig = cleaned[len("Speaker ") :].strip() if cleaned.startswith("Speaker ") else cleaned
    default_label = f"Speaker {orig}"
    if speaker_map and source:
        mapped = speaker_map.get((source, orig))
        if mapped:
            return f"{mapped} ({default_label})"
    return default_label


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
    speaker_map: Optional[Dict[Tuple[str, str], str]] = None,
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
            spk = _resolve_speaker(seg.source, seg.speaker_label, speaker_map) or "Unattributed"
            line = f"[{spk}] {seg.text.strip()}"
            added = len(line) + (1 if window else 0)
            if window and char_len + added > max_chars:
                break
            window.append(seg)
            char_len += added
            cursor += 1

        speakers_in_window = sorted(
            {
                _resolve_speaker(s.source, s.speaker_label, speaker_map)
                for s in window
                if s.speaker_label and s.speaker_label.upper() not in ("PENDING", "UNKNOWN")
            }
        )
        raw_speaker_refs = sorted(
            {
                (
                    s.source,
                    s.speaker_label[len("Speaker ") :].strip()
                    if s.speaker_label.startswith("Speaker ")
                    else s.speaker_label.strip(),
                )
                for s in window
                if s.speaker_label and s.speaker_label.upper() not in ("PENDING", "UNKNOWN")
            }
        )
        sources_in_window = sorted({s.source for s in window if s.source})

        formatted_lines = []
        for s in window:
            ts = _format_ms(s.start_time)
            spk = (
                _resolve_speaker(s.source, s.speaker_label, speaker_map)
                if s.speaker_label and s.speaker_label.upper() not in ("PENDING", "UNKNOWN")
                else None
            )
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
                "speaker_refs": [
                    {"source": src, "label": lbl} for src, lbl in raw_speaker_refs
                ],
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
