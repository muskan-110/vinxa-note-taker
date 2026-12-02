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
};

export function getSpeakerStyle(speaker) {
  if (SPEAKER_STYLES[speaker]) {
    return SPEAKER_STYLES[speaker];
  }
  const palette = Object.values(SPEAKER_STYLES);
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
