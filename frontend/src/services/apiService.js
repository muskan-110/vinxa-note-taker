import axios from 'axios';

const DEFAULT_API_URL = 'http://localhost:8000';

const apiClient = axios.create({
  baseURL: (import.meta.env.VITE_API_URL || DEFAULT_API_URL).replace(/\/+$/, ''),
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export async function generateMeetingNotes(meetingId, { title, segments }) {
  const payloadSegments = (segments || [])
    .filter((seg) => seg.isFinal === true && (seg.text || '').trim().length > 0)
    .map((seg) => ({
      id: seg.id || null,
      turn_key: seg.turnKey || null,
      turn_order: seg.turnOrder ?? null,
      source: seg.source,
      text: seg.text,
      is_final: true,
      speaker_label: seg.speakerLabel ?? null,
      speaker_confidence: seg.speakerConfidence ?? null,
      timestamp: seg.timestamp ?? null,
      start_ms: seg.startMs ?? null,
      end_ms: seg.endMs ?? null,
    }));

  try {
    const response = await apiClient.post(
      `/api/meetings/${encodeURIComponent(meetingId)}/generate-notes`,
      {
        title: title || 'Untitled Meeting',
        segments: payloadSegments,
      }
    );
    return response.data;
  } catch (err) {
    const detail = err?.response?.data?.detail;
    if (detail) {
      throw new Error(detail);
    }
    if (err?.code === 'ECONNABORTED') {
      throw new Error('Request timed out while generating meeting notes. Please retry.');
    }
    throw new Error('Unable to generate meeting notes. Please check that the backend is running and retry.');
  }
}
