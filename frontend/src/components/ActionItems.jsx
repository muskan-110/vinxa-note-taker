import { CheckSquare, CalendarClock, User } from 'lucide-react';

const STATUS_BADGES = {
  Completed: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  'In Progress': 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  Pending: 'bg-slate-800 text-slate-300 border-slate-700',
};

function ActionItems({ items = [] }) {
  if (items.length === 0) return null;

  return (
    <section className="rounded-2xl border border-slate-800 bg-[#111827] p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2 text-indigo-400">
          <CheckSquare className="h-4 w-4" />
          <h2 className="text-base font-semibold text-white">Action Items</h2>
        </div>
        <span className="text-xs text-slate-400">{items.length} tasks</span>
      </div>

      <div className="divide-y divide-slate-800/80">
        {items.map((item, index) => {
          const assignee = item.assignee || item.owner || 'Unassigned';
          const deadline = item.deadline || 'No deadline';
          const status = item.status || 'Pending';

          return (
            <div
              key={item.id || index}
              className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
            >
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-100">{item.task}</p>
                {item.context && (
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {item.context}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400 pt-0.5">
                  <span className="inline-flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-slate-500" />
                    {assignee}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarClock className="h-3.5 w-3.5 text-slate-500" />
                    {deadline}
                  </span>
                </div>
              </div>

              <span
                className={`self-start sm:self-center shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                  STATUS_BADGES[status] || STATUS_BADGES.Pending
                }`}
              >
                {status}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default ActionItems;
