function RecordingStatus({ status }) {
  const configs = {
    idle: {
      label: 'Ready',
      badge: 'bg-slate-800 text-slate-300 border-slate-700',
      dot: 'bg-slate-400',
    },
    recording: {
      label: 'Recording',
      badge: 'bg-red-500/15 text-red-400 border-red-500/30',
      dot: 'bg-red-500 animate-pulse',
    },
    paused: {
      label: 'Paused',
      badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      dot: 'bg-amber-400',
    },
    completed: {
      label: 'Completed',
      badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
      dot: 'bg-emerald-400',
    },
  };

  const current = configs[status] || configs.idle;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${current.badge}`}
    >
      <span className={`h-2 w-2 rounded-full ${current.dot}`} />
      {current.label}
    </span>
  );
}

export default RecordingStatus;
