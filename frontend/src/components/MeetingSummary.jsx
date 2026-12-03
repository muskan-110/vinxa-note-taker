import { Sparkles, ListChecks } from 'lucide-react';

function MeetingSummary({ summary, discussionPoints = [] }) {
  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-800 bg-[#111827] p-6">
        <div className="flex items-center gap-2 text-indigo-400 mb-3">
          <Sparkles className="h-4 w-4" />
          <h2 className="text-base font-semibold text-white">AI Summary</h2>
        </div>
        <p className="text-sm text-slate-300 leading-relaxed">{summary}</p>
      </section>

      {discussionPoints.length > 0 && (
        <section className="rounded-2xl border border-slate-800 bg-[#111827] p-6">
          <div className="flex items-center gap-2 text-violet-400 mb-4">
            <ListChecks className="h-4 w-4" />
            <h2 className="text-base font-semibold text-white">
              Key Discussion Points
            </h2>
          </div>
          <ul className="space-y-2.5">
            {discussionPoints.map((point, index) => {
              const isObject = point && typeof point === 'object';
              return (
                <li
                  key={index}
                  className="flex items-start gap-3 text-sm text-slate-300 leading-relaxed"
                >
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
                  {isObject ? (
                    <div>
                      <span className="font-medium text-white">
                        {point.topic}:
                      </span>{' '}
                      <span>{point.details}</span>
                    </div>
                  ) : (
                    <span>{point}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

export default MeetingSummary;
