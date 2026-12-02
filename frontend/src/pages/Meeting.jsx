import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  AudioWaveform,
  Search,
  Filter,
  MessageSquareOff,
  RotateCcw,
} from 'lucide-react';
import { sampleLiveTranscript } from '../utils/sampleTranscript';
import { formatDuration } from '../utils/audioHelpers';
import { useMicrophone } from '../hooks/useMicrophone';
import { useAudioRecorder } from '../hooks/useAudioRecorder';
import { useTabAudio } from '../hooks/useTabAudio';
import TranscriptMessage from '../components/TranscriptMessage';
import RecordingControls from '../components/RecordingControls';
import RecordingStatus from '../components/RecordingStatus';
import EmptyState from '../components/EmptyState';

function Meeting() {
  const [meetingTitle, setMeetingTitle] = useState(
    'Q4 Frontend Architecture & API Sync'
  );
  const [segments, setSegments] = useState(sampleLiveTranscript);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSpeaker, setSelectedSpeaker] = useState('All');

  const microphone = useMicrophone();
  const recorder = useAudioRecorder({
    acquireStream: microphone.acquireStream,
    releaseStream: microphone.releaseStream,
  });
  const tabAudio = useTabAudio();

  const speakers = useMemo(() => {
    const unique = Array.from(new Set(segments.map((s) => s.speaker)));
    return ['All', ...unique];
  }, [segments]);

  const filteredSegments = useMemo(() => {
    return segments.filter((segment) => {
      const matchesSpeaker =
        selectedSpeaker === 'All' || segment.speaker === selectedSpeaker;
      const matchesSearch =
        searchQuery.trim() === '' ||
        segment.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
        segment.speaker.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesSpeaker && matchesSearch;
    });
  }, [segments, selectedSpeaker, searchQuery]);

  const detectedSpeakerCount = useMemo(
    () => new Set(segments.map((s) => s.speaker)).size,
    [segments]
  );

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
                  Sample transcript preview. Real-time speech-to-text connects in Step 6.
                </p>
              </div>

              <div className="flex items-center gap-2">
                {segments.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setSegments([])}
                    className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 hover:border-slate-700 transition-colors cursor-pointer"
                  >
                    Preview Empty State
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSegments(sampleLiveTranscript)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-medium text-indigo-300 hover:bg-indigo-500/20 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Load Sample Transcript
                  </button>
                )}
              </div>
            </div>

            {/* Search & Speaker Filter */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search transcript..."
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="relative sm:w-48">
                <Filter className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <select
                  value={selectedSpeaker}
                  onChange={(e) => setSelectedSpeaker(e.target.value)}
                  aria-label="Filter by speaker"
                  className="w-full appearance-none rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-8 py-2 text-sm text-slate-200 focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  {speakers.map((speaker) => (
                    <option key={speaker} value={speaker}>
                      {speaker === 'All' ? 'All Speakers' : speaker}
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
                    ? 'No transcript segments yet'
                    : 'No matching transcript entries'
                }
                description={
                  segments.length === 0
                    ? 'Live speech-to-text segments will appear here once transcription is connected.'
                    : 'Try clearing your search query or selecting a different speaker filter.'
                }
                action={
                  segments.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => setSegments(sampleLiveTranscript)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Restore Sample Transcript
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedSpeaker('All');
                      }}
                      className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors cursor-pointer"
                    >
                      Clear Filters
                    </button>
                  )
                }
              />
            )}
          </section>

          {/* Right Section – Meeting Controls */}
          <aside className="lg:col-span-4">
            <RecordingControls
              recorder={recorder}
              microphone={microphone}
              tabAudio={tabAudio}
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
