import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  AudioWaveform,
  Search,
  Filter,
  MessageSquareOff,
} from 'lucide-react';
import { formatDuration } from '../utils/audioHelpers';
import { formatSpeakerLabel } from '../utils/sampleTranscript';
import { useMicrophone } from '../hooks/useMicrophone';
import { useAudioRecorder } from '../hooks/useAudioRecorder';
import { useTabAudio } from '../hooks/useTabAudio';
import { useAudioWebSocket } from '../hooks/useAudioWebSocket';
import { usePcmStreamer } from '../hooks/usePcmStreamer';
import TranscriptMessage from '../components/TranscriptMessage';
import RecordingControls from '../components/RecordingControls';
import RecordingStatus from '../components/RecordingStatus';
import EmptyState from '../components/EmptyState';

function Meeting() {
  const [meetingId] = useState(
    () => `meeting-${Math.random().toString(36).slice(2, 10)}`
  );
  const [meetingTitle, setMeetingTitle] = useState(
    'Q4 Frontend Architecture & API Sync'
  );
  const [segments, setSegments] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSource, setSelectedSource] = useState('All');

  const handleTranscriptEvent = useCallback((event) => {
    const text = (event.text || '').trim();
    if (!text) return;

    const turnKey =
      event.turn_order !== null && event.turn_order !== undefined
        ? `${event.source}-${event.turn_order}`
        : null;
    const formattedTimestamp =
      event.start_ms !== null && event.start_ms !== undefined
        ? formatDuration(event.start_ms)
        : null;
    const sourceLabel =
      event.source === 'microphone' ? 'Microphone' : 'Browser Tab';
    const formattedSpeaker = formatSpeakerLabel(event.speaker_label);

    setSegments((prev) => {
      let existingIndex = -1;

      if (turnKey) {
        existingIndex = prev.findIndex((seg) => seg.turnKey === turnKey);
      } else {
        existingIndex = prev.findIndex(
          (seg) => seg.source === event.source && seg.isFinal === false
        );
      }

      if (existingIndex !== -1) {
        const updated = [...prev];
        const existing = updated[existingIndex];
        updated[existingIndex] = {
          ...existing,
          text,
          isFinal: Boolean(event.is_final),
          timestamp: formattedTimestamp ?? existing.timestamp,
          speaker: formattedSpeaker ?? existing.speaker,
          speakerLabel: event.speaker_label ?? existing.speakerLabel,
          speakerConfidence:
            event.speaker_confidence ?? existing.speakerConfidence,
        };
        return updated;
      }

      return [
        ...prev,
        {
          id: `${turnKey || event.source}-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 6)}`,
          turnKey,
          source: event.source,
          sourceLabel,
          speaker: formattedSpeaker,
          speakerLabel: event.speaker_label ?? null,
          speakerConfidence: event.speaker_confidence ?? null,
          timestamp: formattedTimestamp,
          text,
          isFinal: Boolean(event.is_final),
          highlighted: false,
        },
      ];
    });
  }, []);

  const micWs = useAudioWebSocket({
    meetingId,
    source: 'microphone',
    onTranscript: handleTranscriptEvent,
  });
  const tabWs = useAudioWebSocket({
    meetingId,
    source: 'tab',
    onTranscript: handleTranscriptEvent,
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
    },
  });

  const handleStartMicRecording = async () => {
    micPcm.prepare();
    await micWs.connect().catch(() => {});
    await recorder.startRecording();
  };

  const tabAudio = useTabAudio({
    onStreamStart: async (stream) => {
      await tabWs.connect().catch(() => {});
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

  const detectedSpeakerCount = useMemo(() => {
    const scopedSpeakers = new Set(
      segments
        .filter(
          (s) =>
            s.speakerLabel &&
            s.speakerLabel.toUpperCase() !== 'PENDING'
        )
        .map((s) => `${s.source}:${s.speakerLabel}`)
    );
    return scopedSpeakers.size;
  }, [segments]);

  const handleToggleHighlight = (segmentId) => {
    setSegments((prev) =>
      prev.map((seg) =>
        seg.id === segmentId ? { ...seg, highlighted: !seg.highlighted } : seg
      )
    );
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
          {/* Left Section – Live Transcript */}
          <section className="lg:col-span-8 rounded-2xl border border-slate-800 bg-[#111827] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h1 className="text-lg font-semibold text-white">
                  Live Transcript
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  Real-time AssemblyAI speech-to-text from microphone and browser-tab audio.
                </p>
              </div>

              {segments.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSegments([])}
                  className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 hover:border-slate-700 transition-colors cursor-pointer self-start sm:self-auto"
                >
                  Clear Transcript
                </button>
              )}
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
            {filteredSegments.length > 0 ? (
              <div className="space-y-3">
                {filteredSegments.map((segment) => (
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

          {/* Right Section – Meeting Controls */}
          <aside className="lg:col-span-4">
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
          </aside>
        </div>
      </main>
    </div>
  );
}

export default Meeting;
