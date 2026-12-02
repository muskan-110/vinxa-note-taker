import { Bookmark } from 'lucide-react';
import SpeakerBadge from './SpeakerBadge';

function HighlightTimeline({ highlights = [] }) {
  if (highlights.length === 0) return null;

  return (
    <section className="rounded-2xl border border-slate-800 bg-[#111827] p-6">
      <div className="flex items-center gap-2 text-indigo-400 mb-4">
        <Bookmark className="h-4 w-4" />
        <h2 className="text-base font-semibold text-white">
          Saved Highlights
        </h2>
      </div>

      <div className="space-y-3">
        {highlights.map((item) => (
          <div
            key={item.id}
            className="flex items-start gap-3 rounded-xl border border-slate-800/80 bg-slate-900/60 p-3.5"
          >
            <span className="mt-0.5 rounded bg-indigo-500/15 px-2 py-0.5 text-xs font-mono text-indigo-300">
              {item.timestamp}
            </span>
            <div className="space-y-1 min-w-0 flex-1">
              <SpeakerBadge speaker={item.speaker} />
              <p className="text-sm text-slate-300 leading-relaxed">
                {item.note}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default HighlightTimeline;
