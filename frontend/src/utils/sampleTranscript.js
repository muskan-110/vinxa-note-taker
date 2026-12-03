export const SPEAKER_STYLES = {
  'Speaker A': {
    badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    dot: 'bg-indigo-400',
  },
  'Speaker B': {
    badge: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    dot: 'bg-violet-400',
  },
  'Speaker C': {
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    dot: 'bg-sky-400',
  },
  'Speaker D': {
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    dot: 'bg-emerald-400',
  },
  'Speaker E': {
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    dot: 'bg-amber-400',
  },
  'Speaker F': {
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    dot: 'bg-rose-400',
  },
  'Speaker Pending': {
    badge: 'bg-slate-800 text-slate-400 border-slate-700',
    dot: 'bg-slate-400',
  },
  'Speaker Unknown': {
    badge: 'bg-slate-800 text-slate-400 border-slate-700',
    dot: 'bg-slate-500',
  },
};

export function formatSpeakerLabel(rawLabel) {
  if (!rawLabel || typeof rawLabel !== 'string') {
    return null;
  }
  const trimmed = rawLabel.trim();
  if (!trimmed) return null;
  if (trimmed.toUpperCase() === 'PENDING') {
    return 'Speaker Pending';
  }
  if (trimmed.toUpperCase() === 'UNKNOWN') {
    return 'Speaker Unknown';
  }
  if (trimmed.startsWith('Speaker ')) {
    return trimmed;
  }
  return `Speaker ${trimmed}`;
}

export function getSpeakerStyle(speaker) {
  if (!speaker) {
    return SPEAKER_STYLES['Speaker Pending'];
  }
  if (SPEAKER_STYLES[speaker]) {
    return SPEAKER_STYLES[speaker];
  }
  const palette = [
    SPEAKER_STYLES['Speaker A'],
    SPEAKER_STYLES['Speaker B'],
    SPEAKER_STYLES['Speaker C'],
    SPEAKER_STYLES['Speaker D'],
    SPEAKER_STYLES['Speaker E'],
    SPEAKER_STYLES['Speaker F'],
  ];
  let hash = 0;
  for (let i = 0; i < speaker.length; i += 1) {
    hash = speaker.charCodeAt(i) + ((hash << 5) - hash);
  }
  return palette[Math.abs(hash) % palette.length];
}

export const sampleLiveTranscript = [
  {
    id: 'seg-1',
    speaker: 'Speaker A',
    timestamp: '00:12',
    text: 'We should complete the frontend by Friday.',
    highlighted: true,
  },
  {
    id: 'seg-2',
    speaker: 'Speaker B',
    timestamp: '00:24',
    text: 'I will handle the API integration.',
    highlighted: false,
  },
  {
    id: 'seg-3',
    speaker: 'Speaker A',
    timestamp: '00:38',
    text: "Let's schedule testing for Saturday.",
    highlighted: true,
  },
  {
    id: 'seg-4',
    speaker: 'Speaker C',
    timestamp: '00:51',
    text: 'Sounds good. I will prepare the Chrome and Edge audio capture test checklist before Friday evening.',
    highlighted: false,
  },
  {
    id: 'seg-5',
    speaker: 'Speaker B',
    timestamp: '01:08',
    text: 'Make sure we keep the STT and LLM provider interfaces modular so we can swap keys easily during the hackathon.',
    highlighted: false,
  },
];
