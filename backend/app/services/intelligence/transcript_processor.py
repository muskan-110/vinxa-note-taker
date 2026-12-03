from typing import List, Tuple
from app.schemas.meeting_notes import TranscriptSegmentInput


def _format_ms(ms: int) -> str:
    total_seconds = max(0, ms // 1000)
    hours = total_seconds // 3600
    minutes = (total_seconds % 3600) // 60
    seconds = total_seconds % 60
    if hours > 0:
        return f"{hours:02d}:{minutes:02d}:{seconds:02d}"
    return f"{minutes:02d}:{seconds:02d}"


def prepare_finalized_segments(
    segments: List[TranscriptSegmentInput],
) -> List[TranscriptSegmentInput]:
    """Keep only finalized, non-empty segments and deduplicate within each source."""
    seen_keys = set()
    finalized: List[TranscriptSegmentInput] = []

    for seg in segments:
        if not seg.is_final:
            continue

        cleaned_text = (seg.text or "").strip()
        if not cleaned_text:
            continue

        # Never deduplicate microphone and tab segments against each other,
        # and prefer turn_key so split speaker sub-segments from one turn are preserved.
        if seg.turn_key:
            dedup_key: Tuple = (seg.source, "turn_key", seg.turn_key)
        elif seg.turn_order is not None:
            dedup_key = (seg.source, "turn_order", seg.turn_order)
        else:
            dedup_key = (
                seg.source,
                "text",
                seg.start_ms,
                seg.timestamp,
                cleaned_text,
            )

        if dedup_key in seen_keys:
            continue
        seen_keys.add(dedup_key)

        finalized.append(seg.model_copy(update={"text": cleaned_text}))

    return finalized


def format_segments_for_prompt(
    segments: List[TranscriptSegmentInput],
) -> List[str]:
    """Format finalized segments into readable, source-scoped lines."""
    lines: List[str] = []

    for seg in segments:
        meta_parts: List[str] = []

        if seg.timestamp:
            meta_parts.append(seg.timestamp)
        elif seg.start_ms is not None:
            if seg.end_ms is not None:
                meta_parts.append(f"{_format_ms(seg.start_ms)}-{_format_ms(seg.end_ms)}")
            else:
                meta_parts.append(_format_ms(seg.start_ms))

        source_name = "Microphone" if seg.source == "microphone" else "Browser Tab"
        meta_parts.append(source_name)

        if seg.speaker_label and seg.speaker_label.strip().upper() != "PENDING":
            label = seg.speaker_label.strip()
            if not label.startswith("Speaker "):
                label = f"Speaker {label}"
            meta_parts.append(label)

        header = " | ".join(meta_parts)
        lines.append(f"[{header}] {seg.text}")

    return lines


def chunk_formatted_lines(
    lines: List[str],
    max_chars: int = 14000,
    overlap: int = 2,
) -> List[str]:
    """Split formatted transcript lines into overlapping chunks without truncating."""
    if not lines:
        return []

    full_text = "\n".join(lines)
    if len(full_text) <= max_chars:
        return [full_text]

    chunks: List[str] = []
    start_idx = 0
    total = len(lines)

    while start_idx < total:
        current_lines: List[str] = []
        current_len = 0
        idx = start_idx

        while idx < total:
            line = lines[idx]
            added_len = len(line) + (1 if current_lines else 0)
            if current_lines and current_len + added_len > max_chars:
                break
            current_lines.append(line)
            current_len += added_len
            idx += 1

        chunks.append("\n".join(current_lines))

        if idx >= total:
            break

        next_start = idx - overlap
        if next_start <= start_idx:
            next_start = idx
        start_idx = next_start

    return chunks
