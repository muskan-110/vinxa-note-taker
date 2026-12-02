import { Link } from 'react-router-dom';
import {
  Mic,
  Users,
  Sparkles,
  CheckSquare,
  Bookmark,
  Search,
  ArrowRight,
  Play,
  AudioWaveform,
  FileText,
  Radio,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

const FEATURES = [
  {
    icon: AudioWaveform,
    title: 'Real-Time Transcription',
    description:
      'Stream live speech-to-text with sub-2-second latency directly in Chrome or Edge without installing bots.',
  },
  {
    icon: Users,
    title: 'Speaker Identification',
    description:
      'Automatically separate and label every participant with accurate timestamps for each spoken segment.',
  },
  {
    icon: Sparkles,
    title: 'AI Meeting Summaries',
    description:
      'Turn hour-long discussions into concise executive summaries and structured key discussion points.',
  },
  {
    icon: CheckSquare,
    title: 'Action Item Extraction',
    description:
      'Detect tasks, assigned owners, and deadlines automatically so nothing slips through the cracks.',
  },
  {
    icon: Bookmark,
    title: 'Meeting Highlights',
    description:
      'Bookmark pivotal moments during live calls and jump straight back to them in your final report.',
  },
  {
    icon: Search,
    title: 'Search Across Meetings',
    description:
      'Query past conversations and surface decisions across your entire meeting history in seconds.',
  },
];

const STEPS = [
  {
    step: '01',
    icon: Mic,
    title: 'Open Vinxa and start recording.',
    description:
      'Choose your microphone, a shared browser tab, or both—right from your browser with zero downloads.',
  },
  {
    step: '02',
    icon: Radio,
    title: 'Let AI capture and understand the conversation.',
    description:
      'Watch live transcripts appear with speaker labels and timestamps while you highlight key moments.',
  },
  {
    step: '03',
    icon: FileText,
    title: 'Get organized meeting notes instantly.',
    description:
      'Stop recording to receive a structured summary, decisions, action items, and a shareable read-only link.',
  },
];

const WAVEFORM_HEIGHTS = [
  28, 52, 36, 76, 48, 88, 62, 40, 82, 56, 34, 70, 92, 46, 64, 38, 74, 50, 30, 60,
  84, 44, 68, 36,
];

function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#0B0F19] text-slate-100">
      <Navbar />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-slate-800/80">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
            <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-6 space-y-6">
                <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-1 text-xs font-medium text-indigo-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  AI-powered meeting intelligence
                </div>

                <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl leading-[1.1]">
                  Your meetings. Captured. Understood.
                </h1>

                <p className="text-base sm:text-lg text-slate-400 leading-relaxed max-w-xl">
                  Stop worrying about taking notes. Let Vinxa capture every
                  conversation, identify important decisions, and turn meetings
                  into actionable outcomes.
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <Link
                    to="/meeting"
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 focus:ring-offset-[#0B0F19] transition-colors"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Start a Meeting
                  </Link>
                  <a
                    href="#features"
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-6 py-3 text-sm font-semibold text-slate-200 hover:border-slate-600 hover:bg-slate-800 transition-colors"
                  >
                    Explore Features
                    <ArrowRight className="h-4 w-4" />
                  </a>
                </div>

                <p className="text-xs text-slate-500 pt-1">
                  Open a tab. Start talking. Works on desktop Google Chrome and Microsoft Edge.
                </p>
              </div>

              {/* Hero Dashboard Preview */}
              <div className="lg:col-span-6">
                <div className="rounded-2xl border border-slate-800 bg-[#111827] shadow-2xl overflow-hidden">
                  {/* Window Top Bar */}
                  <div className="flex items-center justify-between border-b border-slate-800 bg-[#0D1322] px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
                      <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
                      <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
                      <span className="ml-2 text-xs font-medium text-slate-400">
                        Q4 Frontend Architecture Sync
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/15 px-2.5 py-0.5 text-[11px] font-medium text-red-400">
                      <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                      REC · 14:22
                    </span>
                  </div>

                  {/* Decorative Audio Waveform */}
                  <div className="border-b border-slate-800/80 bg-slate-900/50 px-5 py-4">
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                        Live Audio Stream · Mic + Tab
                      </span>
                      <span className="text-[11px] font-mono text-indigo-400">
                        16kHz PCM
                      </span>
                    </div>
                    <div className="flex h-10 items-center justify-between gap-1">
                      {WAVEFORM_HEIGHTS.map((height, idx) => (
                        <span
                          key={idx}
                          className="w-full rounded-full bg-indigo-500/60"
                          style={{ height: `${height}%` }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Sample Transcript Lines */}
                  <div className="p-5 space-y-3">
                    <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-3.5 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 rounded bg-indigo-500/15 px-2 py-0.5 text-[11px] font-medium text-indigo-300">
                          Speaker A
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          14:08
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-200">
                        We should complete the frontend by Friday.
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 rounded bg-violet-500/15 px-2 py-0.5 text-[11px] font-medium text-violet-300">
                          Speaker B
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          14:15
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-200">
                        I will handle the API integration.
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 rounded bg-indigo-500/15 px-2 py-0.5 text-[11px] font-medium text-indigo-300">
                          Speaker A
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          14:21
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-200">
                        Let&apos;s schedule testing for Saturday.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="border-b border-slate-800/80 py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl space-y-3 mb-12">
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
                Capabilities
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Everything you need for focused meetings
              </h2>
              <p className="text-sm sm:text-base text-slate-400">
                Built for engineering standups, product reviews, and client calls.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div
                    key={feature.title}
                    className="rounded-2xl border border-slate-800 bg-[#111827] p-6 hover:border-indigo-500/40 transition-colors"
                  >
                    <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 border border-indigo-500/25 text-indigo-400">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-base font-semibold text-white">
                      {feature.title}
                    </h3>
                    <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                      {feature.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section id="how-it-works" className="py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl space-y-3 mb-12">
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
                How It Works
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                From live conversation to structured notes in three steps
              </h2>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              {STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="rounded-2xl border border-slate-800 bg-[#111827] p-6 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/10 border border-violet-500/25 text-violet-400">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="text-xs font-mono font-semibold text-slate-500">
                        STEP {item.step}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-white">
                      {item.title}
                    </h3>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}

export default HomePage;
