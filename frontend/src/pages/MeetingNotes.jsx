import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Users,
  Share2,
  Download,
  FileText,
  CheckCircle2,
  AudioWaveform,
  Loader2,
  AlertCircle,
  Sparkles,
  RotateCcw,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import MeetingSummary from '../components/MeetingSummary';
import Decisions from '../components/Decisions';
import ActionItems from '../components/ActionItems';
import HighlightTimeline from '../components/HighlightTimeline';
import TranscriptMessage from '../components/TranscriptMessage';
import SpeakerManager from '../components/SpeakerManager';
import ShareModal from '../components/ShareModal';
import EmptyState from '../components/EmptyState';
import {
  generateMeetingNotes,
  getMeeting,
  getMeetingHighlights,
  getMeetingNotes,
  getMeetingTranscript,
  getSpeakerMappings,
  saveSpeakerMappings,
  updateMeeting,
} from '../services/apiService';
import { formatDuration } from '../utils/audioHelpers';
import { formatSpeakerLabel } from '../utils/sampleTranscript';
import { getMeetingNotesById } from '../utils/sampleMeetingNotes';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatSeconds(seconds) {
  if (seconds === null || seconds === undefined) return '00:00';
  return formatDuration(seconds * 1000);
}

function formatDateDisplay(isoString) {
  if (!isoString) return 'Unknown date';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return 'Unknown date';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function mapDbSegment(row) {
  return {
    id: row.id,
    turnKey: row.turn_key,
    turnOrder: row.turn_order,
    segmentIndex: row.segment_index,
    source: row.source,
    speaker: formatSpeakerLabel(row.speaker_label),
    speakerLabel: row.speaker_label,
    speakerConfidence: row.speaker_confidence,
    timestamp:
      row.start_time !== null && row.start_time !== undefined
        ? formatDuration(row.start_time)
        : null,
    startMs: row.start_time,
    endMs: row.end_time,
    text: row.text,
    isFinal: row.is_final,
    highlighted: false,
  };
}

function MeetingNotes() {
  const { id } = useParams();
  const isUuid = UUID_REGEX.test(id || '');

  const [meeting, setMeeting] = useState(() =>
    isUuid ? null : getMeetingNotesById(id)
  );
  const [speakerMap, setSpeakerMap] = useState({});
  const [isLoading, setIsLoading] = useState(isUuid);
  const [error, setError] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSavingSpeakers, setIsSavingSpeakers] = useState(false);

  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [isSavingTitle, setIsSavingTitle] = useState(false);

  const [shareOpen, setShareOpen] = useState(false);
  const [exportNotice, setExportNotice] = useState(false);

  const loadPersistedMeeting = useCallback(async () => {
    if (!isUuid) {
      setMeeting(getMeetingNotesById(id));
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const [meetingData, transcriptRows, notesData, highlightRows, mappings] =
        await Promise.all([
          getMeeting(id),
          getMeetingTranscript(id),
          getMeetingNotes(id),
          getMeetingHighlights(id).catch(() => []),
          getSpeakerMappings(id).catch(() => []),
        ]);

      const nextSpeakerMap = {};
      (mappings || []).forEach((m) => {
        nextSpeakerMap[`${m.source}:${m.original_speaker_label}`] =
          m.display_name;
      });
      setSpeakerMap(nextSpeakerMap);

      const mappedTranscript = (transcriptRows || []).map(mapDbSegment);
      const distinctSpeakers = Array.from(
        new Set(mappedTranscript.map((s) => s.speaker).filter(Boolean))
      );

      setMeeting({
        id: meetingData.id,
        title: meetingData.title,
        tag: meetingData.status === 'completed' ? 'Completed' : 'Active',
        date: formatDateDisplay(meetingData.started_at || meetingData.created_at),
        time: '',
        duration: formatSeconds(meetingData.duration),
        speakersCount: distinctSpeakers.length,
        speakers: distinctSpeakers,
        summary: notesData?.summary || null,
        discussionPoints: notesData?.key_points || [],
        decisions: notesData?.decisions || [],
        actionItems: notesData?.action_items || [],
        highlights: highlightRows || [],
        transcript: mappedTranscript,
        shareToken: meetingData.id,
        isPersisted: true,
      });
    } catch (err) {
      setError(err?.message || 'Unable to load meeting notes.');
      setMeeting(null);
    } finally {
      setIsLoading(false);
    }
  }, [id, isUuid]);

  useEffect(() => {
    loadPersistedMeeting();
  }, [loadPersistedMeeting]);

  const detectedSpeakers = useMemo(() => {
    if (!meeting?.isPersisted) return [];
    const map = new Map();
    (meeting.transcript || []).forEach((s) => {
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
  }, [meeting]);

  const resolvedTranscript = useMemo(() => {
    if (!meeting) return [];
    return (meeting.transcript || []).map((seg) => {
      if (!seg.speakerLabel || !seg.source) return seg;
      const mapped = speakerMap[`${seg.source}:${seg.speakerLabel}`];
      return mapped ? { ...seg, speaker: mapped } : seg;
    });
  }, [meeting, speakerMap]);

  const resolvedHighlights = useMemo(() => {
    if (!meeting) return [];
    return (meeting.highlights || []).map((hl) => {
      if (!hl.speaker_label || !hl.source) return hl;
      const mapped = speakerMap[`${hl.source}:${hl.speaker_label}`];
      return mapped ? { ...hl, speaker: mapped } : hl;
    });
  }, [meeting, speakerMap]);

  const handleSaveTitle = async (e) => {
    e.preventDefault();
    if (!meeting?.isPersisted || isSavingTitle) return;
    const cleaned = titleDraft.trim() || 'Untitled Meeting';
    setIsSavingTitle(true);
    setError(null);
    try {
      const updated = await updateMeeting(meeting.id, { title: cleaned });
      setMeeting((prev) => (prev ? { ...prev, title: updated.title } : prev));
      setIsEditingTitle(false);
    } catch (err) {
      setError(err?.message || 'Unable to update meeting title.');
    } finally {
      setIsSavingTitle(false);
    }
  };

  const handleSaveSpeakerMappings = async (mappingsPayload) => {
    if (!meeting?.isPersisted) return false;
    setIsSavingSpeakers(true);
    setError(null);
    try {
      const saved = await saveSpeakerMappings(meeting.id, mappingsPayload);
      const nextMap = {};
      (saved || []).forEach((m) => {
        nextMap[`${m.source}:${m.original_speaker_label}`] = m.display_name;
      });
      setSpeakerMap(nextMap);
      return true;
    } catch (err) {
      setError(err?.message || 'Unable to save speaker names.');
      return false;
    } finally {
      setIsSavingSpeakers(false);
    }
  };

  const handleGenerateMissingNotes = async () => {
    if (!meeting || isGenerating) return;
    setIsGenerating(true);
    setError(null);
    try {
      const generated = await generateMeetingNotes(meeting.id, {
        title: meeting.title,
        segments: meeting.transcript,
      });
      setMeeting((prev) =>
        prev
          ? {
              ...prev,
              summary: generated.summary,
              discussionPoints: generated.key_points,
              decisions: generated.decisions,
              actionItems: generated.action_items,
            }
          : prev
      );
    } catch (err) {
      setError(err?.message || 'Unable to generate meeting notes.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleExportClick = () => {
    setExportNotice(true);
    setTimeout(() => setExportNotice(false), 3000);
  };

  return (
    <div className="min-h-screen flex bg-[#0B0F19] text-slate-100">
      <Sidebar />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Header */}
        <header className="lg:hidden flex h-14 items-center justify-between border-b border-slate-800 bg-[#0D1220] px-4">
          <Link to="/" className="flex items-center gap-2">
            <AudioWaveform className="h-5 w-5 text-indigo-400" />
            <span className="font-semibold text-white">Vinxa</span>
          </Link>
          <Link
            to="/meetings"
            className="text-xs font-medium text-slate-300 hover:text-white"
          >
            All Meetings
          </Link>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 lg:px-8 space-y-6">
          {isLoading ? (
            <div className="flex items-center justify-center py-20 text-slate-400 gap-2.5 text-sm">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
              Loading meeting notes...
            </div>
          ) : error && !meeting ? (
            <EmptyState
              icon={AlertCircle}
              title="Unable to load meeting"
              description={error}
              action={
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={loadPersistedMeeting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retry
                  </button>
                  <Link
                    to="/meetings"
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-200"
                  >
                    Back to My Meetings
                  </Link>
                </div>
              }
            />
          ) : !meeting ? (
            <EmptyState
              icon={FileText}
              title="Meeting notes not found"
              description="The requested meeting could not be located."
              action={
                <Link
                  to="/meetings"
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 transition-colors"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to My Meetings
                </Link>
              }
            />
          ) : (
            <>
              {/* Document Header */}
              <div className="rounded-2xl border border-slate-800 bg-[#111827] p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Link
                    to="/meetings"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to My Meetings
                  </Link>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setShareOpen(true)}
                      className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500 transition-colors cursor-pointer"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Share Notes
                    </button>

                    <button
                      type="button"
                      onClick={handleExportClick}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-600 hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export
                    </button>
                  </div>
                </div>

                {exportNotice && (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      Export preview triggered. Markdown/PDF export will be enabled in a later step.
                    </span>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div>
                  <span className="inline-flex items-center rounded-md bg-indigo-500/10 border border-indigo-500/25 px-2.5 py-0.5 text-xs font-medium text-indigo-300 mb-2">
                    {meeting.tag}
                  </span>

                  {isEditingTitle ? (
                    <form
                      onSubmit={handleSaveTitle}
                      className="flex flex-wrap items-center gap-2 mt-1"
                    >
                      <input
                        type="text"
                        value={titleDraft}
                        onChange={(e) => setTitleDraft(e.target.value)}
                        aria-label="Edit meeting title"
                        className="flex-1 min-w-[200px] rounded-xl border border-indigo-500/50 bg-slate-950 px-3 py-2 text-lg font-bold text-white focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={isSavingTitle}
                        className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-500 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditingTitle(false)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-center gap-3 flex-wrap">
                      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                        {meeting.title}
                      </h1>
                      {meeting.isPersisted && (
                        <button
                          type="button"
                          onClick={() => {
                            setTitleDraft(meeting.title);
                            setIsEditingTitle(true);
                          }}
                          title="Rename meeting"
                          className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 hover:border-slate-700 hover:text-white transition-colors cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-5 text-xs text-slate-400 pt-1 border-t border-slate-800/80">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-slate-500" />
                    {meeting.date}
                    {meeting.time ? ` · ${meeting.time}` : ''}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-slate-500" />
                    {meeting.duration}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-slate-500" />
                    {meeting.speakersCount} speakers
                  </span>
                </div>
              </div>

              {meeting.isPersisted && detectedSpeakers.length > 0 && (
                <SpeakerManager
                  detectedSpeakers={detectedSpeakers}
                  speakerMap={speakerMap}
                  onSaveMappings={handleSaveSpeakerMappings}
                  isSaving={isSavingSpeakers}
                />
              )}

              {meeting.summary ? (
                <>
                  <MeetingSummary
                    summary={meeting.summary}
                    discussionPoints={meeting.discussionPoints}
                  />
                  <Decisions decisions={meeting.decisions} />
                  <ActionItems items={meeting.actionItems} />
                </>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-800 bg-[#111827]/70 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      No AI meeting notes generated yet
                    </h2>
                    <p className="text-xs text-slate-400 mt-1">
                      Generate a summary, decisions, and action items from the saved transcript.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isGenerating || meeting.transcript.length === 0}
                    onClick={handleGenerateMissingNotes}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-45 cursor-pointer shrink-0"
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Generating...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        Generate Meeting Notes
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* Highlights */}
              <HighlightTimeline highlights={resolvedHighlights} />

              {/* Full Transcript */}
              <section className="rounded-2xl border border-slate-800 bg-[#111827] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-white">
                    Full Transcript
                  </h2>
                  <span className="text-xs text-slate-400">
                    {resolvedTranscript.length} segments
                  </span>
                </div>

                {resolvedTranscript.length > 0 ? (
                  <div className="space-y-3">
                    {resolvedTranscript.map((segment) => (
                      <TranscriptMessage
                        key={segment.id}
                        segment={segment}
                        readOnly
                      />
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    icon={FileText}
                    title="No transcript segments saved"
                    description="No finalized transcript segments were recorded for this meeting."
                  />
                )}
              </section>
            </>
          )}
        </main>
      </div>

      {meeting && (
        <ShareModal
          isOpen={shareOpen}
          onClose={() => setShareOpen(false)}
          shareToken={meeting.shareToken}
          meetingTitle={meeting.title}
          meetingId={meeting.id}
          isPersisted={Boolean(meeting.isPersisted)}
          hasNotes={Boolean(meeting.summary)}
        />
      )}
    </div>
  );
}

export default MeetingNotes;
