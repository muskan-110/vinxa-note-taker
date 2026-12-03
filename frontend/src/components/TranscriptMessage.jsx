import { Bookmark, Mic, MonitorSpeaker } from 'lucide-react';
import SpeakerBadge from './SpeakerBadge';

function SourceBadge({ source }) {
  if (source === 'microphone') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-indigo-500/30 bg-indigo-500/15 px-2 py-0.5 text-xs font-medium text-indigo-300">
        <Mic className="h-3 w-3" />
        Microphone
      </span>
    );
  }
  if (source === 'tab') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-300">
        <MonitorSpeaker className="h-3 w-3" />
        Browser Tab
      </span>
    );
  }
  return null;
}

function TranscriptMessage({ segment, onToggleHighlight, readOnly = false }) {
  const isPartial = segment.isFinal === false;

  return (
    <div
      className={`group flex items-start justify-between gap-4 rounded-xl border p-4 transition-colors ${
        segment.highlighted
          ? 'border-indigo-500/40 bg-indigo-500/5'
          : isPartial
            ? 'border-dashed border-slate-700 bg-slate-900/30'
            : 'border-slate-800/80 bg-slate-900/50 hover:border-slate-700/80'
      }`}
    >
      <div className="space-y-1.5 min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <SourceBadge source={segment.source} />
          {segment.speaker && <SpeakerBadge speaker={segment.speaker} />}
          {segment.timestamp && (
            <span className="text-xs font-mono text-slate-500">
              {segment.timestamp}
            </span>
          )}
          {isPartial && (
            <span className="text-[11px] font-medium text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded">
              Live...
            </span>
          )}
          {segment.highlighted && (
            <span className="text-[11px] font-medium text-indigo-300 bg-indigo-500/15 px-2 py-0.5 rounded">
              Highlighted
            </span>
          )}
        </div>
        <p
          className={`text-sm leading-relaxed ${
            isPartial ? 'text-slate-300 italic' : 'text-slate-200'
          }`}
        >
          {segment.text}
        </p>
      </div>

      {!readOnly && onToggleHighlight && !isPartial && (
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
