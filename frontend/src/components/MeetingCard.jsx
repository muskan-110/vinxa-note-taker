import { Link } from 'react-router-dom';
import { Calendar, Clock, Users, CheckSquare, ArrowRight } from 'lucide-react';

function MeetingCard({ meeting, viewMode = 'grid' }) {
  const isList = viewMode === 'list';

  return (
    <div
      className={`group rounded-2xl border border-slate-800 bg-[#111827] p-5 hover:border-indigo-500/40 transition-colors ${
        isList ? 'flex flex-col md:flex-row md:items-center md:justify-between gap-5' : 'flex flex-col justify-between gap-4'
      }`}
    >
      <div className="space-y-3 min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="inline-flex items-center rounded-md bg-indigo-500/10 border border-indigo-500/25 px-2.5 py-0.5 text-xs font-medium text-indigo-300">
            {meeting.tag}
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
            <Calendar className="h-3.5 w-3.5 text-slate-500" />
            {meeting.date}
          </span>
        </div>

        <div>
          <Link
            to={`/meeting/${meeting.id}`}
            className="text-base font-semibold text-white group-hover:text-indigo-300 transition-colors line-clamp-1"
          >
            {meeting.title}
          </Link>
          <p className="mt-1.5 text-sm text-slate-400 line-clamp-2 leading-relaxed">
            {meeting.summary}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-slate-500" />
            {meeting.duration}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-slate-500" />
            {meeting.speakersCount} speakers
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckSquare className="h-3.5 w-3.5 text-emerald-400" />
            {meeting.actionItemsCount} action items
          </span>
        </div>
      </div>

      <div className={isList ? 'shrink-0' : 'pt-2 border-t border-slate-800/80'}>
        <Link
          to={`/meeting/${meeting.id}`}
          className="inline-flex w-full md:w-auto items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/70 px-4 py-2 text-sm font-medium text-slate-200 hover:border-indigo-500/50 hover:bg-indigo-600 hover:text-white transition-colors"
        >
          View Notes
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}

export default MeetingCard;
