import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Plus,
  LayoutGrid,
  List,
  ArrowUpDown,
  FolderSearch,
  AudioWaveform,
  Loader2,
  AlertCircle,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import MeetingCard from '../components/MeetingCard';
import EmptyState from '../components/EmptyState';
import { listMeetings } from '../services/apiService';
import { sampleMeetings } from '../utils/sampleMeetings';

const PAGE_LIMIT = 10;

function formatMeetingDuration(seconds) {
  if (seconds === null || seconds === undefined) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

function formatMeetingDate(isoString) {
  if (!isoString) return 'Unknown date';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function mapApiMeetingToCard(item) {
  return {
    id: item.id,
    title: item.title,
    date: formatMeetingDate(item.started_at || item.created_at),
    isoDate: item.created_at || '',
    duration: formatMeetingDuration(item.duration),
    speakersCount: item.segment_count || 0,
    summary:
      item.summary ||
      `${item.segment_count || 0} finalized transcript segments recorded.`,
    actionItemsCount: item.action_items_count || 0,
    tag: item.status === 'completed' ? 'Completed' : 'Active',
  };
}

function MeetingHistory() {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [viewMode, setViewMode] = useState('grid');
  const [offset, setOffset] = useState(0);

  const [apiMeetings, setApiMeetings] = useState([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showDemoFixtures, setShowDemoFixtures] = useState(false);

  const fetchMeetings = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await listMeetings({
        limit: PAGE_LIMIT,
        offset,
        sortBy,
        search: searchQuery,
      });
      setApiMeetings((data.items || []).map(mapApiMeetingToCard));
      setTotal(data.total || 0);
      setShowDemoFixtures(false);
    } catch (err) {
      setError(err?.message || 'Unable to load meetings from PostgreSQL.');
      setApiMeetings([]);
      setTotal(0);
    } finally {
      setIsLoading(false);
    }
  }, [offset, sortBy, searchQuery]);

  useEffect(() => {
    fetchMeetings();
  }, [fetchMeetings]);

  const filteredDemoMeetings = useMemo(() => {
    if (!showDemoFixtures) return [];
    const q = searchQuery.trim().toLowerCase();
    return sampleMeetings.filter(
      (m) =>
        q === '' ||
        m.title.toLowerCase().includes(q) ||
        m.summary.toLowerCase().includes(q)
    );
  }, [showDemoFixtures, searchQuery]);

  const displayedMeetings = showDemoFixtures ? filteredDemoMeetings : apiMeetings;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));
  const currentPage = Math.floor(offset / PAGE_LIMIT) + 1;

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

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8 space-y-6">
          {/* Page Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Your Meetings
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                All your conversations, organized in one place.
              </p>
            </div>

            <Link
              to="/meeting"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 transition-colors self-start sm:self-auto"
            >
              <Plus className="h-4 w-4" />
              New Meeting
            </Link>
          </div>

          {/* Filter & Controls Toolbar */}
          <div className="flex flex-col md:flex-row gap-3 rounded-2xl border border-slate-800 bg-[#111827] p-3.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setOffset(0);
                  setSearchQuery(e.target.value);
                }}
                placeholder="Search meetings by title..."
                className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <ArrowUpDown className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <select
                  value={sortBy}
                  onChange={(e) => {
                    setOffset(0);
                    setSortBy(e.target.value);
                  }}
                  aria-label="Sort meetings"
                  className="appearance-none rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-8 py-2 text-sm text-slate-200 focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  <option value="newest">Newest First</option>
                  <option value="oldest">Oldest First</option>
                  <option value="duration">Longest Duration</option>
                </select>
              </div>

              <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Grid view"
                  className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <List className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-300"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={fetchMeetings}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-1.5 text-xs font-medium text-red-200 hover:bg-red-500/25 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => setShowDemoFixtures((prev) => !prev)}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  {showDemoFixtures ? 'Hide Demo Fixtures' : 'View Demo Fixtures'}
                </button>
              </div>
            </div>
          )}

          {showDemoFixtures && (
            <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-4 py-2.5 text-xs text-indigo-300">
              Showing local demo fixture meetings (database fallback preview).
            </div>
          )}

          {/* Meetings Grid / List */}
          {isLoading ? (
            <div className="flex items-center justify-center py-16 text-slate-400 gap-2.5 text-sm">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
              Loading meetings...
            </div>
          ) : displayedMeetings.length > 0 ? (
            <>
              <div
                className={
                  viewMode === 'grid'
                    ? 'grid gap-5 sm:grid-cols-2 xl:grid-cols-2'
                    : 'space-y-4'
                }
              >
                {displayedMeetings.map((meeting) => (
                  <MeetingCard
                    key={meeting.id}
                    meeting={meeting}
                    viewMode={viewMode}
                  />
                ))}
              </div>

              {!showDemoFixtures && total > PAGE_LIMIT && (
                <div className="flex items-center justify-between pt-4 border-t border-slate-800/80 text-xs text-slate-400">
                  <span>
                    Page {currentPage} of {totalPages} ({total} total)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={offset === 0}
                      onClick={() => setOffset((o) => Math.max(0, o - PAGE_LIMIT))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={offset + PAGE_LIMIT >= total}
                      onClick={() => setOffset((o) => o + PAGE_LIMIT)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                    >
                      Next
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <EmptyState
              icon={FolderSearch}
              title="No saved meetings yet"
              description={
                searchQuery
                  ? 'No meetings match your search query.'
                  : 'Start a new meeting to record audio, transcribe speech, and save AI-generated notes.'
              }
              action={
                <Link
                  to="/meeting"
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Start a Meeting
                </Link>
              }
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default MeetingHistory;
