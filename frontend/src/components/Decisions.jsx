import { CheckCircle2, UserCheck } from 'lucide-react';

function Decisions({ decisions = [] }) {
  if (decisions.length === 0) return null;

  return (
    <section className="rounded-2xl border border-slate-800 bg-[#111827] p-6">
      <div className="flex items-center gap-2 text-emerald-400 mb-4">
        <CheckCircle2 className="h-4 w-4" />
        <h2 className="text-base font-semibold text-white">
          Finalized Decisions
        </h2>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {decisions.map((decision, index) => {
          const title = decision.title || decision.decision;
          const rationale = decision.rationale || null;
          const owner = decision.owner || decision.speaker || null;

          return (
            <div
              key={decision.id || index}
              className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4 space-y-2"
            >
              <p className="text-sm font-medium text-white">{title}</p>
              {rationale && (
                <p className="text-xs text-slate-400 leading-relaxed">
                  {rationale}
                </p>
              )}
              {owner && (
                <div className="flex items-center gap-1.5 pt-1 text-xs text-emerald-300">
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>{owner}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default Decisions;
