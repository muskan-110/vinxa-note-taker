import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Sparkles,
  Loader2,
  AlertCircle,
  RefreshCw,
  Calendar,
  Clock,
  ArrowUpRight,
  Database,
  AudioWaveform,
  Plus,
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import SpeakerBadge from '../components/SpeakerBadge';
import EmptyState from '../components/EmptyState';
import {
  getRagIndexStatus,
  queryPastMeetings,
  rebuildRagIndex,
} from '../services/apiService';
import { formatSpeakerLabel } from '../utils/sampleTranscript';

const EXAMPLE_QUESTIONS = [
  'What did we decide about the project deadline?',
  'What tasks were assigned to Speaker A?',
  'What blockers were mentioned in previous meetings?',
];

function PastMeetingSearch() {
  const [question, setQuestion] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [isIndexing, setIsIndexing] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [indexStatus, setIndexStatus] = useState(null);

  const loadIndexStatus = useCallback(async () => {
    try {
      const status = await getRagIndexStatus();
      setIndexStatus(status);
    } catch {
      // Ignore if backend unavailable
    }
  }, []);

  useEffect(() => {
    loadIndexStatus();
  }, [loadIndexStatus]);

  const handleSearch = async (queryText) => {
    const q = (queryText !== undefined ? queryText : question).trim();
    if (!q || isSearching) return;
    setQuestion(q);
    setIsSearching(true);
    setError(null);
    try {
      const data = await queryPastMeetings({ question: q });
      setResult(data);
      await loadIndexStatus();
    } catch (err) {
      setError(err?.message || 'Failed to search past meetings.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleRebuildIndex = async () => {
    if (isIndexing) return;
    setIsIndexing(true);
    setError(null);
    try {
      const status = await rebuildRagIndex();
      setIndexStatus(status);
    } catch (err) {
      setError(err?.message || 'Unable to rebuild FAISS index.');
    } finally {
      setIsIndexing(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-[#0B0F19] text-slate-100">
      <Sidebar />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Header */}
        <header className="lg:hidden flex h-14 items-center justify-between border-b border-slate-800 bg-[#0D1220] px-4">
          <Link to="/" className="flex items-center gap-2">
            <AudioWaveform className="h-5 w-5 text-indigo-400" />
            <span className="font-semibold text-white">Vinxa</span>
          </Link>
          <Link
            to="/meeting"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            New Meeting
          </Link>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Ask Past Meetings
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                Query decisions, action items, and discussions across saved meetings with FAISS + Gemini.
              </p>
            </div>

            <button
              type="button"
              onClick={handleRebuildIndex}
              disabled={isIndexing}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50 cursor-pointer self-start sm:self-auto"
            >
              {isIndexing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Rebuilding Index...
                </>
              ) : (
                <>
                  <RefreshCw className="h-3.5 w-3.5" />
                  Rebuild Index
                </>
              )}
            </button>
          </div>

          {indexStatus && (
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-800 bg-[#111827] px-4 py-2.5 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <Database className="h-3.5 w-3.5 text-indigo-400" />
                Index: <strong className="text-white">{indexStatus.status}</strong>
              </span>
              <span>Meetings indexed: {indexStatus.indexed_meetings}</span>
              <span>Chunks: {indexStatus.indexed_chunks}</span>
            </div>
          )}

          {/* Search Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSearch();
            }}
            className="rounded-2xl border border-slate-800 bg-[#111827] p-4 space-y-3"
          >
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask a question about previous meetings..."
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-10 pr-4 py-2.5 text-sm text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={isSearching || question.trim().length < 2}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-45 cursor-pointer shrink-0"
              >
                {isSearching ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Searching...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Ask Vinxa
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-slate-500">Examples:</span>
              {EXAMPLE_QUESTIONS.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => handleSearch(example)}
                  className="rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1 text-[11px] text-slate-300 hover:border-indigo-500/40 hover:text-white transition-colors cursor-pointer"
                >
                  {example}
                </button>
              ))}
            </div>
          </form>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-300"
            >
              <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {result ? (
            <div className="space-y-6">
              <section className="rounded-2xl border border-slate-800 bg-[#111827] p-6 space-y-3">
                <div className="flex items-center gap-2 text-indigo-400">
                  <Sparkles className="h-4 w-4" />
                  <h2 className="text-base font-semibold text-white">
                    Grounded Answer
                  </h2>
                </div>
                <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line">
                  {result.answer}
                </p>
              </section>

              {result.references?.length > 0 ? (
                <section className="rounded-2xl border border-slate-800 bg-[#111827] p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-white">
                      Supporting Meeting References
                    </h2>
                    <span className="text-xs text-slate-400">
                      {result.references.length} sources
                    </span>
                  </div>

                  <div className="space-y-3">
                    {result.references.map((ref, idx) => {
                      const formattedSpeaker = formatSpeakerLabel(
                        ref.speaker_label
                      );
                      return (
                        <div
                          key={`${ref.meeting_id}-${idx}`}
                          className="rounded-xl border border-slate-800/80 bg-slate-900/60 p-4 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-3 flex-wrap">
                            <Link
                              to={`/meeting/${ref.meeting_id}`}
                              className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-300 hover:text-indigo-200"
                            >
                              {ref.meeting_title}
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </Link>

                            <div className="flex items-center gap-3 text-xs text-slate-400">
                              {ref.meeting_date && (
                                <span className="inline-flex items-center gap-1">
                                  <Calendar className="h-3 w-3" />
                                  {ref.meeting_date}
                                </span>
                              )}
                              {ref.timestamp && (
                                <span className="inline-flex items-center gap-1 font-mono">
                                  <Clock className="h-3 w-3" />
                                  {ref.timestamp}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                              {ref.content_type}
                            </span>
                            {formattedSpeaker && (
                              <SpeakerBadge speaker={formattedSpeaker} />
                            )}
                          </div>

                          <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-line">
                            {ref.text}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ) : (
                !result.has_evidence && (
                  <EmptyState
                    icon={Search}
                    title="No supporting evidence found"
                    description="Try rephrasing your question or rebuilding the search index if you recently recorded a meeting."
                  />
                )
              )}
            </div>
          ) : (
            <EmptyState
              icon={Search}
              title="Search across your saved meetings"
              description="Ask about decisions, assigned action items, deadlines, or blockers from previous meetings."
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default PastMeetingSearch;
