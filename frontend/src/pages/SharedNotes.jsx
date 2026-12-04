import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AudioWaveform,
  Calendar,
  Clock,
  Lock,
  Users,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import MeetingSummary from '../components/MeetingSummary';
import Decisions from '../components/Decisions';
import ActionItems from '../components/ActionItems';
import HighlightTimeline from '../components/HighlightTimeline';
import TranscriptMessage from '../components/TranscriptMessage';
import Footer from '../components/Footer';
import EmptyState from '../components/EmptyState';
import { getPublicSharedNotes } from '../services/apiService';
import { formatDuration } from '../utils/audioHelpers';
import { sampleMeetings } from '../utils/sampleMeetings';
import { getMeetingNotesByToken } from '../utils/sampleMeetingNotes';

function formatSharedDate(isoString) {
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

function SharedNotes() {
  const { token } = useParams();
  const isDemoToken = sampleMeetings.some((m) => m.shareToken === token);

  const [meeting, setMeeting] = useState(() =>
    isDemoToken ? getMeetingNotesByToken(token) : null
  );
  const [isLoading, setIsLoading] = useState(!isDemoToken);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (isDemoToken) {
      setMeeting(getMeetingNotesByToken(token));
      setIsLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setError(null);

    getPublicSharedNotes(token)
      .then((data) => {
        if (cancelled) return;
        setMeeting({
          title: data.title,
          tag: 'Shared Report',
          date: formatSharedDate(data.meeting_date),
          time: '',
          duration:
            data.duration !== null && data.duration !== undefined
              ? formatDuration(data.duration * 1000)
              : '00:00',
          speakersCount: data.speakers?.length || 0,
          speakers: data.speakers || [],
          summary: data.summary,
          discussionPoints: data.key_points || [],
          decisions: data.decisions || [],
          actionItems: data.action_items || [],
          highlights: [],
          transcript: [],
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err?.message ||
            'This share link is invalid, expired, or has been revoked.'
        );
        setMeeting(null);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, isDemoToken]);

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0F19] text-slate-100">
      {/* Public Read-Only Header */}
      <header className="border-b border-slate-800/80 bg-[#0D1220]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-400">
              <AudioWaveform className="h-4 w-4" />
            </div>
            <span className="text-base font-semibold tracking-tight text-white">
              Vinxa
            </span>
          </Link>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-medium text-slate-300">
            <Lock className="h-3.5 w-3.5 text-emerald-400" />
            Read-Only Shared Notes
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        {isLoading ? (
          <div className="flex items-center justify-center py-20 text-slate-400 gap-2.5 text-sm">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
            Loading shared meeting notes...
          </div>
        ) : error || !meeting ? (
          <EmptyState
            icon={AlertCircle}
            title="Shared notes unavailable"
            description={
              error ||
              'This share link is invalid, expired, or has been revoked.'
            }
            action={
              <Link
                to="/"
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 transition-colors"
              >
                Go to Vinxa Home
              </Link>
            }
          />
        ) : (
          <>
            {/* Meeting Title & Metadata */}
            <div className="rounded-2xl border border-slate-800 bg-[#111827] p-6 space-y-4">
              <span className="inline-flex items-center rounded-md bg-indigo-500/10 border border-indigo-500/25 px-2.5 py-0.5 text-xs font-medium text-indigo-300">
                {meeting.tag}
              </span>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {meeting.title}
              </h1>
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
                  {meeting.speakers?.length > 0
                    ? ` (${meeting.speakers.join(', ')})`
                    : ''}
                </span>
              </div>
            </div>

            <MeetingSummary
              summary={meeting.summary}
              discussionPoints={meeting.discussionPoints}
            />

            <Decisions decisions={meeting.decisions} />

            <ActionItems items={meeting.actionItems} />

            {meeting.highlights?.length > 0 && (
              <HighlightTimeline highlights={meeting.highlights} />
            )}

            {meeting.transcript?.length > 0 && (
              <section className="rounded-2xl border border-slate-800 bg-[#111827] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-white">
                    Transcript
                  </h2>
                  <span className="text-xs text-slate-400">
                    {meeting.transcript.length} segments
                  </span>
                </div>

                <div className="space-y-3">
                  {meeting.transcript.map((segment) => (
                    <TranscriptMessage
                      key={segment.id}
                      segment={segment}
                      readOnly
                    />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}

export default SharedNotes;
