import axios from 'axios';

const DEFAULT_API_URL = 'http://localhost:8000';

const apiClient = axios.create({
  baseURL: (import.meta.env.VITE_API_URL || DEFAULT_API_URL).replace(/\/+$/, ''),
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
  },
});

function extractApiError(err, fallbackMessage) {
  const detail = err?.response?.data?.detail;
  if (detail) return detail;
  if (err?.code === 'ECONNABORTED') {
    return 'Request timed out. Please retry.';
  }
  return fallbackMessage;
}

function mapSegmentsForApi(segments = []) {
  return segments
    .filter((seg) => seg.isFinal === true && (seg.text || '').trim().length > 0)
    .map((seg) => ({
      id: seg.id || null,
      turn_key: seg.turnKey || null,
      turn_order: seg.turnOrder ?? null,
      segment_index: seg.segmentIndex ?? null,
      source: seg.source,
      text: seg.text,
      is_final: true,
      speaker_label: seg.speakerLabel ?? null,
      speaker_confidence: seg.speakerConfidence ?? null,
      timestamp: seg.timestamp ?? null,
      start_ms: seg.startMs ?? null,
      end_ms: seg.endMs ?? null,
    }));
}

export async function createMeeting(title) {
  try {
    const response = await apiClient.post('/api/meetings', {
      title: (title || '').trim() || 'Untitled Meeting',
      status: 'active',
    });
    return response.data;
  } catch (err) {
    throw new Error(extractApiError(err, 'Unable to create persistent meeting.'));
  }
}

export async function listMeetings({
  limit = 20,
  offset = 0,
  sortBy = 'newest',
  search = '',
} = {}) {
  try {
    const response = await apiClient.get('/api/meetings', {
      params: {
        limit,
        offset,
        sort_by: sortBy === 'actions' ? 'newest' : sortBy,
        search: search.trim() || undefined,
      },
    });
    return response.data;
  } catch (err) {
    throw new Error(extractApiError(err, 'Unable to load meetings from server.'));
  }
}

export async function getMeeting(meetingId) {
  try {
    const response = await apiClient.get(
      `/api/meetings/${encodeURIComponent(meetingId)}`
    );
    return response.data;
  } catch (err) {
    throw new Error(extractApiError(err, 'Unable to load meeting details.'));
  }
}

export async function updateMeeting(meetingId, updates) {
  try {
    const response = await apiClient.patch(
      `/api/meetings/${encodeURIComponent(meetingId)}`,
      updates
    );
    return response.data;
  } catch (err) {
    throw new Error(extractApiError(err, 'Unable to update meeting.'));
  }
}

export async function saveTranscriptSegments(meetingId, segments) {
  const payloadSegments = mapSegmentsForApi(segments);
  if (payloadSegments.length === 0) return [];
  try {
    const response = await apiClient.post(
      `/api/meetings/${encodeURIComponent(meetingId)}/transcript`,
      { segments: payloadSegments }
    );
    return response.data;
  } catch (err) {
    throw new Error(extractApiError(err, 'Unable to save transcript segments.'));
  }
}

export async function getMeetingTranscript(meetingId) {
  try {
    const response = await apiClient.get(
      `/api/meetings/${encodeURIComponent(meetingId)}/transcript`
    );
    return response.data;
  } catch (err) {
    throw new Error(extractApiError(err, 'Unable to load meeting transcript.'));
  }
}

export async function getMeetingNotes(meetingId) {
  try {
    const response = await apiClient.get(
      `/api/meetings/${encodeURIComponent(meetingId)}/notes`
    );
    return response.data;
  } catch (err) {
    if (err?.response?.status === 404) {
      return null;
    }
    throw new Error(extractApiError(err, 'Unable to load meeting notes.'));
  }
}

export async function generateMeetingNotes(meetingId, { title, segments }) {
  const payloadSegments = mapSegmentsForApi(segments);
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
    throw new Error(
      extractApiError(
        err,
        'Unable to generate meeting notes. Please check that the backend is running and retry.'
      )
    );
  }
}
