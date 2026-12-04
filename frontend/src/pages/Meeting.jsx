import { useCallback, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  AudioWaveform,
  Search,
  Filter,
  MessageSquareOff,
  Sparkles,
  Loader2,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import { formatDuration } from '../utils/audioHelpers';
import { formatSpeakerLabel } from '../utils/sampleTranscript';
import {
  createMeeting,
  generateMeetingNotes,
  saveSpeakerMappings,
  saveTranscriptSegments,
  updateMeeting,
} from '../services/apiService';
import { useMicrophone } from '../hooks/useMicrophone';
import { useAudioRecorder } from '../hooks/useAudioRecorder';
import { useTabAudio } from '../hooks/useTabAudio';
import { useAudioWebSocket } from '../hooks/useAudioWebSocket';
import { usePcmStreamer } from '../hooks/usePcmStreamer';
import TranscriptMessage from '../components/TranscriptMessage';
import RecordingControls from '../components/RecordingControls';
import RecordingStatus from '../components/RecordingStatus';
import MeetingSummary from '../components/MeetingSummary';
import Decisions from '../components/Decisions';
import ActionItems from '../components/ActionItems';
import HighlightTimeline from '../components/HighlightTimeline';
import SpeakerManager from '../components/SpeakerManager';
import EmptyState from '../components/EmptyState';

function Meeting() {
  const [meetingId, setMeetingId] = useState(null);
  const meetingIdRef = useRef(null);
  const isPersistentMeetingRef = useRef(false);
  const [persistenceWarning, setPersistenceWarning] = useState(null);
  const [meetingTitle, setMeetingTitle] = useState(
    'Q4 Frontend Architecture & API Sync'
  );
  const [segments, setSegments] = useState([]);
  const segmentsRef = useRef([]);
  segmentsRef.current = segments;
  const [liveHighlights, setLiveHighlights] = useState([]);
  const [speakerMap, setSpeakerMap] = useState({});
  const [isSavingSpeakers, setIsSavingSpeakers] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSource, setSelectedSource] = useState('All');
  const [generatedNotes, setGeneratedNotes] = useState(null);
  const [isGeneratingNotes, setIsGeneratingNotes] = useState(false);
  const [notesError, setNotesError] = useState(null);

  const handleTranscriptEvent = useCallback((event) => {
    const text = (event.text || '').trim();
    if (!text) return;

    const hasTurnOrder =
      event.turn_order !== null && event.turn_order !== undefined;
    const baseTurnKey = hasTurnOrder
      ? `${event.source}-${event.turn_order}`
      : null;
    const hasSegmentIndex =
      event.segment_index !== null && event.segment_index !== undefined;
    const subTurnKey = baseTurnKey
      ? hasSegmentIndex
        ? `${baseTurnKey}-${event.segment_index}`
        : baseTurnKey
      : null;

    const formattedTimestamp =
      event.start_ms !== null && event.start_ms !== undefined
        ? formatDuration(event.start_ms)
        : null;
    const sourceLabel =
      event.source === 'microphone' ? 'Microphone' : 'Browser Tab';
    const formattedSpeaker = formatSpeakerLabel(event.speaker_label);
    const isFinal = Boolean(event.is_final);

    setSegments((prev) => {
      // 1. Idempotent update if exact subTurnKey already exists
      if (subTurnKey) {
        const exactIdx = prev.findIndex((seg) => seg.turnKey === subTurnKey);
        if (exactIdx !== -1) {
          const updated = [...prev];
          const existing = updated[exactIdx];
          updated[exactIdx] = {
            ...existing,
            text,
            turnOrder: event.turn_order ?? existing.turnOrder,
            segmentIndex: event.segment_index ?? existing.segmentIndex,
            isFinal,
            timestamp: formattedTimestamp ?? existing.timestamp,
            startMs: event.start_ms ?? existing.startMs,
            endMs: event.end_ms ?? existing.endMs,
            speaker: formattedSpeaker,
            speakerLabel: event.speaker_label ?? null,
            speakerConfidence: event.speaker_confidence ?? null,
          };
          return updated;
        }
      }

      // 2. Replace unfinalized partial segment when finalized sub-segment arrives (or partial updates)
      let partialIdx = -1;
      if (baseTurnKey) {
        partialIdx = prev.findIndex(
          (seg) =>
            seg.baseTurnKey === baseTurnKey && seg.isFinal === false
        );
      } else {
        partialIdx = prev.findIndex(
          (seg) => seg.source === event.source && seg.isFinal === false
        );
      }

      const newSegment = {
        id: `${subTurnKey || event.source}-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 6)}`,
        turnKey: subTurnKey,
        baseTurnKey,
        turnOrder: event.turn_order ?? null,
        segmentIndex: event.segment_index ?? null,
        source: event.source,
        sourceLabel,
        speaker: formattedSpeaker,
        speakerLabel: event.speaker_label ?? null,
        speakerConfidence: event.speaker_confidence ?? null,
        timestamp: formattedTimestamp,
        startMs: event.start_ms ?? null,
        endMs: event.end_ms ?? null,
        text,
        isFinal,
        highlighted: false,
      };

      if (partialIdx !== -1) {
        const updated = [...prev];
        updated[partialIdx] = {
          ...newSegment,
          id: prev[partialIdx].id,
          highlighted: prev[partialIdx].highlighted,
        };
        return updated;
      }

      // 3. Keep split sub-segments from the same turn grouped in order
      if (isFinal && baseTurnKey) {
        let lastSiblingIdx = -1;
        for (let i = prev.length - 1; i >= 0; i -= 1) {
          if (prev[i].baseTurnKey === baseTurnKey) {
            lastSiblingIdx = i;
            break;
          }
        }
        if (lastSiblingIdx !== -1) {
          const updated = [...prev];
          updated.splice(lastSiblingIdx + 1, 0, newSegment);
          return updated;
        }
      }

      return [...prev, newSegment];
    });
  }, []);

  const handleHighlightEvent = useCallback((highlight) => {
    if (!highlight || !highlight.title) return;
    setLiveHighlights((prev) => {
      if (
        prev.some(
          (h) =>
            (highlight.id && h.id === highlight.id) ||
            (highlight.dedup_hash && h.dedup_hash === highlight.dedup_hash)
        )
      ) {
        return prev;
      }
      return [...prev, highlight];
    });
  }, []);

  const micWs = useAudioWebSocket({
    meetingId,
    source: 'microphone',
    onTranscript: handleTranscriptEvent,
    onHighlight: handleHighlightEvent,
  });
  const tabWs = useAudioWebSocket({
    meetingId,
    source: 'tab',
    onTranscript: handleTranscriptEvent,
    onHighlight: handleHighlightEvent,
  });

  const micPcm = usePcmStreamer({
    label: 'microphone',
    onPcmChunk: (pcmBuffer) => {
      micWs.sendAudioChunk(pcmBuffer);
    },
  });

  const tabPcm = usePcmStreamer({
    label: 'tab',
    onPcmChunk: (pcmBuffer) => {
      tabWs.sendAudioChunk(pcmBuffer);
    },
  });

  const ensurePersistentMeeting = useCallback(async () => {
    if (meetingIdRef.current) {
      return meetingIdRef.current;
    }
    try {
      const created = await createMeeting(meetingTitle);
      meetingIdRef.current = created.id;
      isPersistentMeetingRef.current = true;
      setMeetingId(created.id);
      setPersistenceWarning(null);
      return created.id;
    } catch (err) {
      const fallbackId =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `meeting-${Math.random().toString(36).slice(2, 10)}`;
      meetingIdRef.current = fallbackId;
      isPersistentMeetingRef.current = false;
      setMeetingId(fallbackId);
      setPersistenceWarning(
        err?.message || 'Database unavailable; running in temporary session mode.'
      );
      return fallbackId;
    }
  }, [meetingTitle]);

  const syncMeetingCompletion = useCallback(
    async (elapsedMsValue) => {
      const activeId = meetingIdRef.current;
      if (!activeId || !isPersistentMeetingRef.current) return;
      try {
        await updateMeeting(activeId, {
          title: meetingTitle,
          status: 'completed',
          ended_at: new Date().toISOString(),
          duration: Math.max(0, Math.floor((elapsedMsValue || 0) / 1000)),
        });
        if (segmentsRef.current.length > 0) {
          await saveTranscriptSegments(activeId, segmentsRef.current);
        }
      } catch {
        // Non-blocking; background WS worker also persists segments
      }
    },
    [meetingTitle]
  );

  const microphone = useMicrophone();
  const recorder = useAudioRecorder({
    acquireStream: microphone.acquireStream,
    releaseStream: microphone.releaseStream,
    onRecordingStart: async (_mimeType, stream) => {
      const startedWs = micWs.startStream({
        encoding: 'pcm_s16le',
        sampleRate: 16000,
      });
      if (startedWs && stream) {
        await micPcm.start(stream);
      }
    },
    onRecordingPause: () => {
      micPcm.pause();
    },
    onRecordingResume: () => {
      micPcm.resume();
    },
    onRecordingStop: async () => {
      await micPcm.stop();
      await micWs.stopStream();
      await syncMeetingCompletion(recorder.elapsedMs);
    },
  });

  const handleStartMicRecording = async () => {
    micPcm.prepare();
    const activeId = await ensurePersistentMeeting();
    await micWs.connect(activeId).catch(() => {});
    await recorder.startRecording();
  };

  const tabAudio = useTabAudio({
    onStreamStart: async (stream) => {
      const activeId = await ensurePersistentMeeting();
      await tabWs.connect(activeId).catch(() => {});
      const startedWs = tabWs.startStream({
        encoding: 'pcm_s16le',
        sampleRate: 16000,
      });
      if (startedWs && stream) {
        await tabPcm.start(stream);
      }
    },
    onStreamStop: async () => {
      await tabPcm.stop();
      await tabWs.stopStream();
      await syncMeetingCompletion(recorder.elapsedMs);
    },
  });

  const tabAudioWithPrepare = useMemo(
    () => ({
      ...tabAudio,
      startTabCapture: () => {
        tabPcm.prepare();
        return tabAudio.startTabCapture();
      },
    }),
    [tabAudio, tabPcm]
  );

  const sourceOptions = useMemo(() => ['All', 'Microphone', 'Browser Tab'], []);

  const filteredSegments = useMemo(() => {
    return segments.filter((segment) => {
      const matchesSource =
        selectedSource === 'All' || segment.sourceLabel === selectedSource;
      const matchesSearch =
        searchQuery.trim() === '' ||
        segment.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (segment.sourceLabel || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (segment.speaker || '').toLowerCase().includes(searchQuery.toLowerCase());
      return matchesSource && matchesSearch;
    });
  }, [segments, selectedSource, searchQuery]);

  const detectedSpeakers = useMemo(() => {
    const map = new Map();
    segments.forEach((s) => {
      if (
        s.speakerLabel &&
        s.speakerLabel.toUpperCase() !== 'PENDING' &&
        s.speakerLabel.toUpperCase() !== 'UNKNOWN'
      ) {
        const key = `${s.source}:${s.speakerLabel}`;
        if (!map.has(key)) {
          map.set(key, { source: s.source, originalLabel: s.speakerLabel });
        }
      }
    });
    return Array.from(map.values());
  }, [segments]);

  const detectedSpeakerCount = detectedSpeakers.length;

  const displaySegments = useMemo(() => {
    return filteredSegments.map((seg) => {
      if (!seg.speakerLabel) return seg;
      const mapped = speakerMap[`${seg.source}:${seg.speakerLabel}`];
      return mapped ? { ...seg, speaker: mapped } : seg;
    });
  }, [filteredSegments, speakerMap]);

  const displayHighlights = useMemo(() => {
    return liveHighlights.map((hl) => {
      if (!hl.speaker_label || !hl.source) return hl;
      const mapped = speakerMap[`${hl.source}:${hl.speaker_label}`];
      return mapped ? { ...hl, speaker: mapped } : hl;
    });
  }, [liveHighlights, speakerMap]);

  const handleSaveSpeakerMappings = async (mappingsPayload) => {
    const nextMap = {};
    mappingsPayload.forEach((m) => {
      if (m.display_name) {
        nextMap[`${m.source}:${m.original_speaker_label}`] = m.display_name;
      }
    });
    setSpeakerMap(nextMap);

    const activeId = meetingIdRef.current;
    if (!activeId || !isPersistentMeetingRef.current) {
      return true;
    }

    setIsSavingSpeakers(true);
    try {
      await saveSpeakerMappings(activeId, mappingsPayload);
      return true;
    } catch {
      return false;
    } finally {
      setIsSavingSpeakers(false);
    }
  };

  const handleToggleHighlight = (segmentId) => {
    setSegments((prev) =>
      prev.map((seg) =>
        seg.id === segmentId ? { ...seg, highlighted: !seg.highlighted } : seg
      )
    );
  };

  const isMicActive =
    recorder.status === 'recording' ||
    recorder.status === 'paused' ||
    micWs.status === 'connecting' ||
    micWs.status === 'connected' ||
    micWs.status === 'streaming';

  const isTabActive =
    tabAudio.isConnecting ||
    tabAudio.isCapturing ||
    tabWs.status === 'connecting' ||
    tabWs.status === 'connected' ||
    tabWs.status === 'streaming';

  const hasFinalizedSegments = useMemo(
    () => segments.some((s) => s.isFinal === true && s.text.trim().length > 0),
    [segments]
  );

  const canGenerateNotes =
    !isMicActive && !isTabActive && hasFinalizedSegments && !isGeneratingNotes;

  const handleGenerateNotes = async () => {
    if (!canGenerateNotes) return;
    const activeId = await ensurePersistentMeeting();
    setIsGeneratingNotes(true);
    setNotesError(null);
    try {
      const notes = await generateMeetingNotes(activeId, {
        title: meetingTitle,
        segments,
      });
      setGeneratedNotes(notes);
    } catch (err) {
      setNotesError(err?.message || 'Failed to generate meeting notes.');
    } finally {
      setIsGeneratingNotes(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0F19] text-slate-100">
      {/* Top Workspace Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0D1220]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/meetings"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-white transition-colors shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Back to Dashboard</span>
            </Link>

            <div className="hidden sm:flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 shrink-0">
              <AudioWaveform className="h-4 w-4" />
            </div>

            <input
              type="text"
              value={meetingTitle}
              onChange={(e) => setMeetingTitle(e.target.value)}
              aria-label="Meeting title"
              className="min-w-0 flex-1 bg-transparent text-sm sm:text-base font-semibold text-white focus:outline-none border-b border-transparent focus:border-indigo-500/60 py-0.5 truncate"
            />
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <RecordingStatus status={recorder.status} />

            <span className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs font-mono text-slate-300">
              {formatDuration(recorder.elapsedMs)}
            </span>
          </div>
        </div>
      </header>

      {/* Main Two-Column Workspace */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Left Section – Live Transcript & Generated Notes */}
          <div className="lg:col-span-8 space-y-6">
          {persistenceWarning && (
            <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{persistenceWarning}</span>
            </div>
          )}
          <section className="rounded-2xl border border-slate-800 bg-[#111827] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h1 className="text-lg font-semibold text-white">
                  Live Transcript
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  Real-time AssemblyAI speech-to-text from microphone and browser-tab audio.
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleGenerateNotes}
                  disabled={!canGenerateNotes}
                  title={
                    isMicActive || isTabActive
                      ? 'Stop all active audio sources before generating notes'
                      : !hasFinalizedSegments
                        ? 'Finalized transcript segments are required'
                        : 'Generate structured AI meeting notes'
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {isGeneratingNotes ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Generating Notes...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      Generate Meeting Notes
                    </>
                  )}
                </button>

                {segments.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSegments([]);
                      setGeneratedNotes(null);
                      setNotesError(null);
                    }}
                    className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-2 text-xs font-medium text-slate-400 hover:text-slate-200 hover:border-slate-700 transition-colors cursor-pointer"
                  >
                    Clear Transcript
                  </button>
                )}
              </div>
            </div>

            {/* Search & Source Filter */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search live transcript..."
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="relative sm:w-48">
                <Filter className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <select
                  value={selectedSource}
                  onChange={(e) => setSelectedSource(e.target.value)}
                  aria-label="Filter by audio source"
                  className="w-full appearance-none rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-8 py-2 text-sm text-slate-200 focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  {sourceOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt === 'All' ? 'All Sources' : opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Transcript List */}
            {displaySegments.length > 0 ? (
              <div className="space-y-3">
                {displaySegments.map((segment) => (
                  <TranscriptMessage
                    key={segment.id}
                    segment={segment}
                    onToggleHighlight={handleToggleHighlight}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={MessageSquareOff}
                title={
                  segments.length === 0
                    ? 'Waiting for live speech'
                    : 'No matching transcript entries'
                }
                description={
                  segments.length === 0
                    ? 'Start microphone recording or select a browser tab with audio to stream 16kHz PCM audio to AssemblyAI.'
                    : 'Try clearing your search query or selecting a different audio source filter.'
                }
                action={
                  segments.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedSource('All');
                      }}
                      className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors cursor-pointer"
                    >
                      Clear Filters
                    </button>
                  ) : null
                }
              />
            )}
          </section>

          {notesError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-4 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-300"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                <span>{notesError}</span>
              </div>
              <button
                type="button"
                onClick={handleGenerateNotes}
                disabled={!canGenerateNotes}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-1.5 text-xs font-medium text-red-200 hover:bg-red-500/25 disabled:opacity-50 cursor-pointer shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          )}

          <HighlightTimeline
            highlights={displayHighlights}
            title="Live Highlights"
            isProcessing={isMicActive || isTabActive}
            showEmpty={isMicActive || isTabActive || displayHighlights.length > 0}
          />

          {generatedNotes && (
            <div className="space-y-6">
              <MeetingSummary
                summary={generatedNotes.summary}
                discussionPoints={generatedNotes.key_points}
              />
              <Decisions decisions={generatedNotes.decisions} />
              <ActionItems items={generatedNotes.action_items} />
            </div>
          )}
          </div>

          {/* Right Section – Meeting Controls & Speakers */}
          <aside className="lg:col-span-4 space-y-5">
            <RecordingControls
              recorder={recorder}
              microphone={microphone}
              tabAudio={tabAudioWithPrepare}
              micWs={micWs}
              tabWs={tabWs}
              pcmError={micPcm.error || tabPcm.error}
              onStartMicRecording={handleStartMicRecording}
              speakerCount={detectedSpeakerCount}
              segmentCount={segments.length}
            />
            <SpeakerManager
              detectedSpeakers={detectedSpeakers}
              speakerMap={speakerMap}
              onSaveMappings={handleSaveSpeakerMappings}
              isSaving={isSavingSpeakers}
            />
          </aside>
        </div>
      </main>
    </div>
  );
}

export default Meeting;
