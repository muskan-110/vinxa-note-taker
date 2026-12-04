import { Bookmark, Loader2 } from 'lucide-react';
import SpeakerBadge from './SpeakerBadge';
import { formatDuration } from '../utils/audioHelpers';
import { formatSpeakerLabel } from '../utils/sampleTranscript';

const CATEGORY_STYLES = {
  DECISION: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  ACTION: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  DEADLINE: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  RISK: 'bg-red-500/15 text-red-300 border-red-500/30',
  BLOCKER: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  QUESTION: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  KEY_POINT: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
};

function HighlightTimeline({
  highlights = [],
  title = 'Saved Highlights',
  isProcessing = false,
  showEmpty = false,
}) {
  if (highlights.length === 0 && !showEmpty && !isProcessing) return null;

  return (
    <section className="rounded-2xl border border-slate-800 bg-[#111827] p-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-indigo-400">
          <Bookmark className="h-4 w-4" />
          <h2 className="text-base font-semibold text-white">{title}</h2>
        </div>

        {isProcessing && (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
            Monitoring for highlights
          </span>
        )}
      </div>

      {highlights.length === 0 ? (
        <p className="text-xs text-slate-400">
          Important decisions, action commitments, deadlines, and blockers will appear here automatically as the conversation progresses.
        </p>
      ) : (
        <div className="space-y-3">
          {highlights.map((item) => {
            const timestamp =
              item.timestamp ||
              (item.start_time !== null && item.start_time !== undefined
                ? formatDuration(item.start_time)
                : null);
            const speaker =
              item.speaker || formatSpeakerLabel(item.speaker_label);
            const category = item.category || null;
            const categoryStyle =
              CATEGORY_STYLES[category] || CATEGORY_STYLES.KEY_POINT;

            return (
              <div
                key={item.id}
                className="flex items-start gap-3 rounded-xl border border-slate-800/80 bg-slate-900/60 p-3.5"
              >
                {timestamp && (
                  <span className="mt-0.5 shrink-0 rounded bg-indigo-500/15 px-2 py-0.5 text-xs font-mono text-indigo-300">
                    {timestamp}
                  </span>
                )}
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    {category && (
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${categoryStyle}`}
                      >
                        {category.replace('_', ' ')}
                      </span>
                    )}
                    {speaker && <SpeakerBadge speaker={speaker} />}
                  </div>
                  {item.title && (
                    <p className="text-sm font-medium text-white">
                      {item.title}
                    </p>
                  )}
                  <p className="text-sm text-slate-300 leading-relaxed">
                    {item.description || item.note}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default HighlightTimeline;
