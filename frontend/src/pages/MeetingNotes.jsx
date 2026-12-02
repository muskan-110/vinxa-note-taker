import { useState } from 'react';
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
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import MeetingSummary from '../components/MeetingSummary';
import Decisions from '../components/Decisions';
import ActionItems from '../components/ActionItems';
import HighlightTimeline from '../components/HighlightTimeline';
import TranscriptMessage from '../components/TranscriptMessage';
import ShareModal from '../components/ShareModal';
import EmptyState from '../components/EmptyState';
import { getMeetingNotesById } from '../utils/sampleMeetingNotes';

function MeetingNotes() {
  const { id } = useParams();
  const meeting = getMeetingNotesById(id);

  const [shareOpen, setShareOpen] = useState(false);
  const [exportNotice, setExportNotice] = useState(false);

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
          {!meeting ? (
            <EmptyState
              icon={FileText}
              title="Meeting notes not found"
              description="The requested sample meeting could not be located."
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

                <div>
                  <span className="inline-flex items-center rounded-md bg-indigo-500/10 border border-indigo-500/25 px-2.5 py-0.5 text-xs font-medium text-indigo-300 mb-2">
                    {meeting.tag}
                  </span>
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                    {meeting.title}
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-5 text-xs text-slate-400 pt-1 border-t border-slate-800/80">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-slate-500" />
                    {meeting.date} · {meeting.time}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-slate-500" />
                    {meeting.duration}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-slate-500" />
                    {meeting.speakersCount} speakers ({meeting.speakers.join(', ')})
                  </span>
                </div>
              </div>

              {/* AI Summary & Key Discussion Points */}
              <MeetingSummary
                summary={meeting.summary}
                discussionPoints={meeting.discussionPoints}
              />

              {/* Decisions */}
              <Decisions decisions={meeting.decisions} />

              {/* Action Items */}
              <ActionItems items={meeting.actionItems} />

              {/* Highlights */}
              <HighlightTimeline highlights={meeting.highlights} />

              {/* Full Transcript */}
              <section className="rounded-2xl border border-slate-800 bg-[#111827] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-white">
                    Full Transcript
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
        />
      )}
    </div>
  );
}

export default MeetingNotes;
