import { getSpeakerStyle } from '../utils/sampleTranscript';

function SpeakerBadge({ speaker }) {
  const style = getSpeakerStyle(speaker);

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${style.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {speaker}
    </span>
  );
}

export default SpeakerBadge;
