import { Link, useParams } from 'react-router-dom';
import { AudioWaveform, Calendar, Clock, Lock, Users } from 'lucide-react';
import MeetingSummary from '../components/MeetingSummary';
import Decisions from '../components/Decisions';
import ActionItems from '../components/ActionItems';
import HighlightTimeline from '../components/HighlightTimeline';
import TranscriptMessage from '../components/TranscriptMessage';
import Footer from '../components/Footer';
import { getMeetingNotesByToken } from '../utils/sampleMeetingNotes';

function SharedNotes() {
  const { token } = useParams();
  const meeting = getMeetingNotesByToken(token);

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
              {meeting.date} · {meeting.time}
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

        <MeetingSummary
          summary={meeting.summary}
          discussionPoints={meeting.discussionPoints}
        />

        <Decisions decisions={meeting.decisions} />

        <ActionItems items={meeting.actionItems} />

        <HighlightTimeline highlights={meeting.highlights} />

        <section className="rounded-2xl border border-slate-800 bg-[#111827] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Transcript</h2>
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
      </main>

      <Footer />
    </div>
  );
}

export default SharedNotes;
