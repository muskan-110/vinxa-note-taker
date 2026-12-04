import { useEffect, useState } from 'react';
import { Users, Check, RotateCcw, Loader2, Mic, MonitorSpeaker } from 'lucide-react';

function SpeakerManager({
  detectedSpeakers = [],
  speakerMap = {},
  onSaveMappings,
  isSaving = false,
}) {
  const [drafts, setDrafts] = useState({});
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    const next = {};
    detectedSpeakers.forEach(({ source, originalLabel }) => {
      const key = `${source}:${originalLabel}`;
      next[key] = speakerMap[key] || '';
    });
    setDrafts(next);
  }, [detectedSpeakers, speakerMap]);

  if (detectedSpeakers.length === 0) return null;

  const handleSave = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    const payload = detectedSpeakers.map(({ source, originalLabel }) => {
      const key = `${source}:${originalLabel}`;
      return {
        source,
        original_speaker_label: originalLabel,
        display_name: (drafts[key] || '').trim() || null,
      };
    });
    const ok = await onSaveMappings(payload);
    if (ok !== false) {
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    }
  };

  const handleResetOne = async (source, originalLabel) => {
    const key = `${source}:${originalLabel}`;
    const updatedDrafts = { ...drafts, [key]: '' };
    setDrafts(updatedDrafts);
    const payload = detectedSpeakers.map((spk) => {
      const k = `${spk.source}:${spk.originalLabel}`;
      return {
        source: spk.source,
        original_speaker_label: spk.originalLabel,
        display_name: (updatedDrafts[k] || '').trim() || null,
      };
    });
    await onSaveMappings(payload);
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-[#111827] p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-indigo-400">
          <Users className="h-4 w-4" />
          <h3 className="text-sm font-semibold text-white">Manage Speakers</h3>
        </div>
        {savedNotice && (
          <span className="text-xs text-emerald-300">Saved</span>
        )}
      </div>

      <form onSubmit={handleSave} className="space-y-3">
        {detectedSpeakers.map(({ source, originalLabel }) => {
          const key = `${source}:${originalLabel}`;
          const isMic = source === 'microphone';
          return (
            <div
              key={key}
              className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-xl border border-slate-800/80 bg-slate-900/50 p-2.5"
            >
              <div className="flex items-center gap-2 min-w-[140px]">
                <span
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                    isMic
                      ? 'bg-indigo-500/15 text-indigo-300'
                      : 'bg-emerald-500/15 text-emerald-300'
                  }`}
                >
                  {isMic ? (
                    <Mic className="h-2.5 w-2.5" />
                  ) : (
                    <MonitorSpeaker className="h-2.5 w-2.5" />
                  )}
                  {isMic ? 'Mic' : 'Tab'}
                </span>
                <span className="text-xs font-medium text-slate-200">
                  Speaker {originalLabel}
                </span>
              </div>

              <div className="flex items-center gap-1.5 flex-1">
                <input
                  type="text"
                  value={drafts[key] || ''}
                  onChange={(e) =>
                    setDrafts((prev) => ({ ...prev, [key]: e.target.value }))
                  }
                  placeholder={`Enter name for Speaker ${originalLabel}`}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                />
                {speakerMap[key] && (
                  <button
                    type="button"
                    onClick={() => handleResetOne(source, originalLabel)}
                    title="Reset to original label"
                    className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        <button
          type="submit"
          disabled={isSaving}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
        >
          {isSaving ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Saving Names...
            </>
          ) : (
            <>
              <Check className="h-3.5 w-3.5" />
              Save Speaker Names
            </>
          )}
        </button>
      </form>
    </section>
  );
}

export default SpeakerManager;
