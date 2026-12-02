import { Bookmark } from 'lucide-react';
import SpeakerBadge from './SpeakerBadge';

function TranscriptMessage({ segment, onToggleHighlight, readOnly = false }) {
  return (
    <div
      className={`group flex items-start justify-between gap-4 rounded-xl border p-4 transition-colors ${
        segment.highlighted
          ? 'border-indigo-500/40 bg-indigo-500/5'
          : 'border-slate-800/80 bg-slate-900/50 hover:border-slate-700/80'
      }`}
    >
      <div className="space-y-1.5 min-w-0 flex-1">
        <div className="flex items-center gap-2.5 flex-wrap">
          <SpeakerBadge speaker={segment.speaker} />
          <span className="text-xs font-mono text-slate-500">
            {segment.timestamp}
          </span>
          {segment.highlighted && (
            <span className="text-[11px] font-medium text-indigo-300 bg-indigo-500/15 px-2 py-0.5 rounded">
              Highlighted
            </span>
          )}
        </div>
        <p className="text-sm text-slate-200 leading-relaxed">{segment.text}</p>
      </div>

      {!readOnly && onToggleHighlight && (
        <button
          type="button"
          onClick={() => onToggleHighlight(segment.id)}
          title={segment.highlighted ? 'Remove highlight' : 'Highlight moment'}
          className={`shrink-0 rounded-lg border p-2 transition-colors cursor-pointer ${
            segment.highlighted
              ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300'
              : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-slate-200'
          }`}
        >
          <Bookmark
            className="h-4 w-4"
            fill={segment.highlighted ? 'currentColor' : 'none'}
          />
        </button>
      )}
    </div>
  );
}

export default TranscriptMessage;
