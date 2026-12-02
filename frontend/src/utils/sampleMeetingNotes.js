import { sampleMeetings } from './sampleMeetings';

const meetingNotesDetails = {
  '1': {
    summary:
      'The engineering team reviewed the remaining milestones for the Q4 frontend release and backend API integration. Everyone aligned on completing the core React UI by Friday, wiring up the FastAPI endpoints immediately after, and dedicating Saturday to cross-browser QA testing.',
    discussionPoints: [
      'Component architecture for the live transcript workspace, speaker filters, and highlight markers.',
      'API contract alignment between the React frontend and FastAPI endpoints.',
      'Saturday QA window covering Chrome and Edge tab-audio capture edge cases.',
      'Keeping AI provider adapters decoupled for rapid hackathon swaps.',
    ],
    decisions: [
      {
        id: 'd-1',
        title: 'Frontend feature freeze on Friday at 6:00 PM',
        rationale: 'Ensures stable UI components before API wiring and Saturday QA.',
        owner: 'Aarav Mehta',
      },
      {
        id: 'd-2',
        title: 'Dedicated Saturday QA & integration testing',
        rationale: 'Allows uninterrupted testing of microphone and tab audio flows.',
        owner: 'Elena Rostova',
      },
    ],
    actionItems: [
      {
        id: 'ai-1',
        task: 'Complete all frontend dashboard and notes views',
        assignee: 'Aarav Mehta',
        deadline: 'Friday, Dec 4',
        status: 'In Progress',
      },
      {
        id: 'ai-2',
        task: 'Wire REST and WebSocket API integration layer',
        assignee: 'Marcus Chen',
        deadline: 'Friday, Dec 4',
        status: 'Pending',
      },
      {
        id: 'ai-3',
        task: 'Prepare Chrome & Edge cross-browser test plan',
        assignee: 'Elena Rostova',
        deadline: 'Friday, Dec 4',
        status: 'Completed',
      },
      {
        id: 'ai-4',
        task: 'Run full end-to-end QA suite',
        assignee: 'Team',
        deadline: 'Saturday, Dec 5',
        status: 'Pending',
      },
    ],
    highlights: [
      {
        id: 'h-1',
        timestamp: '00:12',
        speaker: 'Aarav Mehta',
        note: 'Frontend completion deadline locked for Friday.',
      },
      {
        id: 'h-2',
        timestamp: '00:38',
        speaker: 'Aarav Mehta',
        note: 'Saturday reserved for end-to-end testing.',
      },
      {
        id: 'h-3',
        timestamp: '01:08',
        speaker: 'Marcus Chen',
        note: 'Confirmed modular AI provider interfaces for hackathon flexibility.',
      },
    ],
    transcript: [
      {
        id: 't-1',
        speaker: 'Aarav Mehta',
        timestamp: '00:12',
        text: 'We should complete the frontend by Friday.',
        highlighted: true,
      },
      {
        id: 't-2',
        speaker: 'Marcus Chen',
        timestamp: '00:24',
        text: 'I will handle the API integration.',
        highlighted: false,
      },
      {
        id: 't-3',
        speaker: 'Aarav Mehta',
        timestamp: '00:38',
        text: "Let's schedule testing for Saturday.",
        highlighted: true,
      },
      {
        id: 't-4',
        speaker: 'Elena Rostova',
        timestamp: '00:51',
        text: 'Sounds good. I will prepare the Chrome and Edge audio capture test checklist before Friday evening.',
        highlighted: false,
      },
      {
        id: 't-5',
        speaker: 'Marcus Chen',
        timestamp: '01:08',
        text: 'Make sure we keep the STT and LLM provider interfaces modular so we can swap keys easily during the hackathon.',
        highlighted: true,
      },
    ],
  },
  '2': {
    summary:
      'Focused technical review on browser-based audio capture. The team confirmed how microphone and shared tab audio streams will be mixed via Web Audio API and streamed over WebSockets with sub-2-second transcription latency.',
    discussionPoints: [
      'Handling getDisplayMedia audio-only vs tab-video constraints in Chrome and Edge.',
      'Resampling mixed audio streams to 16kHz PCM for streaming STT.',
      'Graceful fallback messaging when a user forgets to check "Share tab audio".',
    ],
    decisions: [
      {
        id: 'd-21',
        title: 'Standardize on 250ms WebSocket audio chunks',
        rationale: 'Balances low-latency streaming with minimal framing overhead.',
        owner: 'Marcus Chen',
      },
      {
        id: 'd-22',
        title: 'Support desktop Chrome and Edge only for v1',
        rationale: 'Both Chromium browsers reliably support tab audio capture.',
        owner: 'Elena Rostova',
      },
    ],
    actionItems: [
      {
        id: 'ai-21',
        task: 'Prototype Web Audio API gain node mixer',
        assignee: 'Liam O’Connor',
        deadline: 'Monday, Dec 7',
        status: 'In Progress',
      },
      {
        id: 'ai-22',
        task: 'Document getDisplayMedia user prompt edge cases',
        assignee: 'Priya Nair',
        deadline: 'Tuesday, Dec 8',
        status: 'Completed',
      },
      {
        id: 'ai-23',
        task: 'Benchmark WebSocket round-trip latency under load',
        assignee: 'Marcus Chen',
        deadline: 'Wednesday, Dec 9',
        status: 'Pending',
      },
    ],
    highlights: [
      {
        id: 'h-21',
        timestamp: '04:15',
        speaker: 'Elena Rostova',
        note: 'Target end-to-end transcript lag must stay under 2 seconds.',
      },
      {
        id: 'h-22',
        timestamp: '18:40',
        speaker: 'Liam O’Connor',
        note: 'AudioContext mixer cleanly combines mic + tab streams.',
      },
    ],
    transcript: [
      {
        id: 't-21',
        speaker: 'Elena Rostova',
        timestamp: '04:15',
        text: 'Our primary SLA for live transcription is under two seconds from speech to screen.',
        highlighted: true,
      },
      {
        id: 't-22',
        speaker: 'Liam O’Connor',
        timestamp: '18:40',
        text: 'Using a single AudioContext destination node lets us combine mic and shared tab audio cleanly.',
        highlighted: true,
      },
      {
        id: 't-23',
        speaker: 'Priya Nair',
        timestamp: '26:10',
        text: 'We should also show a clear hint if the user shares a tab without enabling tab audio.',
        highlighted: false,
      },
    ],
  },
  '3': {
    summary:
      'Product and UX triage for Sprint 14. The team locked the scope for the hackathon demo: clean dark-mode workspace, speaker filtering, live highlights, and read-only share links.',
    discussionPoints: [
      'Prioritizing read-only shared notes over collaborative editing.',
      'Visual hierarchy for speaker badges and decision cards.',
      'Deferring Jira/Azure DevOps webhook configuration to stretch goals.',
    ],
    decisions: [
      {
        id: 'd-31',
        title: 'Ship read-only share links in core release',
        rationale: 'High demo impact with minimal backend surface area.',
        owner: 'Priya Nair',
      },
    ],
    actionItems: [
      {
        id: 'ai-31',
        task: 'Finalize Linear-inspired dark theme tokens',
        assignee: 'Sofia Alvarez',
        deadline: 'Thursday, Nov 26',
        status: 'Completed',
      },
      {
        id: 'ai-32',
        task: 'Add speaker filter pills to live transcript panel',
        assignee: 'Aarav Mehta',
        deadline: 'Friday, Nov 27',
        status: 'Completed',
      },
    ],
    highlights: [
      {
        id: 'h-31',
        timestamp: '09:20',
        speaker: 'Priya Nair',
        note: 'Read-only shared links confirmed as must-have for demo.',
      },
    ],
    transcript: [
      {
        id: 't-31',
        speaker: 'Priya Nair',
        timestamp: '09:20',
        text: 'Shareable read-only links are essential for the demo—judges should be able to open a link and see clean notes immediately.',
        highlighted: true,
      },
      {
        id: 't-32',
        speaker: 'Sofia Alvarez',
        timestamp: '14:05',
        text: 'I will keep the palette restrained—dark navy surfaces, crisp borders, and indigo accents.',
        highlighted: false,
      },
    ],
  },
  '4': {
    summary:
      'Backend architecture sync covering SQLite persistence via SQLAlchemy ORM and Alembic migrations. Established clean separation between database models and Pydantic schemas.',
    discussionPoints: [
      'Storing vinxa.db locally inside the backend directory for zero-config setup.',
      'Indexing share tokens for fast public read-only lookups.',
      'Migration strategy with Alembic.',
    ],
    decisions: [
      {
        id: 'd-41',
        title: 'Use SQLite + SQLAlchemy + Alembic for MVP persistence',
        rationale: 'Zero external database setup and easy local portability.',
        owner: 'Marcus Chen',
      },
    ],
    actionItems: [
      {
        id: 'ai-41',
        task: 'Draft SQLAlchemy models for Meeting and TranscriptSegment',
        assignee: 'Marcus Chen',
        deadline: 'Step 9',
        status: 'Pending',
      },
      {
        id: 'ai-42',
        task: 'Configure initial Alembic migration environment',
        assignee: 'Liam O’Connor',
        deadline: 'Step 9',
        status: 'Pending',
      },
    ],
    highlights: [
      {
        id: 'h-41',
        timestamp: '06:45',
        speaker: 'Marcus Chen',
        note: 'SQLite chosen over external DB for fast hackathon deployment.',
      },
    ],
    transcript: [
      {
        id: 't-41',
        speaker: 'Marcus Chen',
        timestamp: '06:45',
        text: 'Storing vinxa.db locally keeps onboarding effortless for anyone running the repo.',
        highlighted: true,
      },
      {
        id: 't-42',
        speaker: 'Liam O’Connor',
        timestamp: '12:30',
        text: 'Agreed. We will keep Alembic migrations clean from day one.',
        highlighted: false,
      },
    ],
  },
  '5': {
    summary:
      'Reviewed prompt engineering and structured output schemas for Gemini meeting summarization, ensuring action items reliably capture owners and deadlines.',
    discussionPoints: [
      'Enforcing JSON schema output for summary, decisions, and action items.',
      'Handling meetings where deadlines are implicit or omitted.',
      'Abstracting LLMProvider so alternative models can be plugged in.',
    ],
    decisions: [
      {
        id: 'd-51',
        title: 'Define provider-agnostic BaseLLMProvider interface',
        rationale: 'Allows swapping Gemini for other hackathon-sponsored APIs without refactoring routes.',
        owner: 'Elena Rostova',
      },
    ],
    actionItems: [
      {
        id: 'ai-51',
        task: 'Create structured summary JSON schema',
        assignee: 'Sofia Alvarez',
        deadline: 'Step 8',
        status: 'Pending',
      },
      {
        id: 'ai-52',
        task: 'Test deadline extraction on 5 sample transcripts',
        assignee: 'Priya Nair',
        deadline: 'Step 8',
        status: 'Pending',
      },
    ],
    highlights: [
      {
        id: 'h-51',
        timestamp: '11:02',
        speaker: 'Elena Rostova',
        note: 'Provider abstraction protects against last-minute API changes.',
      },
    ],
    transcript: [
      {
        id: 't-51',
        speaker: 'Elena Rostova',
        timestamp: '11:02',
        text: 'Every AI provider should sit behind a clean Python interface so we can swap providers in minutes.',
        highlighted: true,
      },
      {
        id: 't-52',
        speaker: 'Sofia Alvarez',
        timestamp: '15:48',
        text: 'I will structure the summary prompt to return explicit owner and deadline fields whenever mentioned.',
        highlighted: false,
      },
    ],
  },
};

export function getMeetingNotesById(id) {
  const meta = sampleMeetings.find((m) => m.id === String(id));
  const details = meetingNotesDetails[String(id)];
  if (!meta || !details) return null;
  return { ...meta, ...details };
}

export function getMeetingNotesByToken(token) {
  const meta = sampleMeetings.find((m) => m.shareToken === token);
  if (!meta) {
    // Fallback to the primary sample meeting if a demo token is opened
    const fallbackMeta = sampleMeetings[0];
    return { ...fallbackMeta, ...meetingNotesDetails[fallbackMeta.id] };
  }
  return { ...meta, ...meetingNotesDetails[meta.id] };
}
