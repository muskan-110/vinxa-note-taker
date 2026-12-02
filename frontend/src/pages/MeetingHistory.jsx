import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Plus,
  LayoutGrid,
  List,
  Calendar,
  ArrowUpDown,
  FolderSearch,
  AudioWaveform,
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import MeetingCard from '../components/MeetingCard';
import EmptyState from '../components/EmptyState';
import { sampleMeetings } from '../utils/sampleMeetings';

function parseDurationSeconds(durationStr) {
  const match = durationStr.match(/(\d+)m\s*(\d+)s/);
  if (!match) return 0;
  return Number(match[1]) * 60 + Number(match[2]);
}

function MeetingHistory() {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [dateFilter, setDateFilter] = useState('all');
  const [viewMode, setViewMode] = useState('grid');

  const filteredMeetings = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const filtered = sampleMeetings.filter((meeting) => {
      const matchesQuery =
        query === '' ||
        meeting.title.toLowerCase().includes(query) ||
        meeting.summary.toLowerCase().includes(query) ||
        meeting.tag.toLowerCase().includes(query);

      let matchesDate = true;
      if (dateFilter === 'dec2026') {
        matchesDate = meeting.isoDate.startsWith('2026-12');
      } else if (dateFilter === 'nov2026') {
        matchesDate = meeting.isoDate.startsWith('2026-11');
      }

      return matchesQuery && matchesDate;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'newest') {
        return b.isoDate.localeCompare(a.isoDate);
      }
      if (sortBy === 'oldest') {
        return a.isoDate.localeCompare(b.isoDate);
      }
      if (sortBy === 'duration') {
        return (
          parseDurationSeconds(b.duration) - parseDurationSeconds(a.duration)
        );
      }
      if (sortBy === 'actions') {
        return b.actionItemsCount - a.actionItemsCount;
      }
      return 0;
    });
  }, [searchQuery, sortBy, dateFilter]);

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
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search meetings by title, topic, or summary..."
                className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Calendar className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <select
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  aria-label="Filter by date"
                  className="appearance-none rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-8 py-2 text-sm text-slate-200 focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  <option value="all">All Dates</option>
                  <option value="dec2026">December 2026</option>
                  <option value="nov2026">November 2026</option>
                </select>
              </div>

              <div className="relative">
                <ArrowUpDown className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="Sort meetings"
                  className="appearance-none rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-8 py-2 text-sm text-slate-200 focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  <option value="newest">Newest First</option>
                  <option value="oldest">Oldest First</option>
                  <option value="duration">Longest Duration</option>
                  <option value="actions">Most Action Items</option>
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

          {/* Meetings Grid / List */}
          {filteredMeetings.length > 0 ? (
            <div
              className={
                viewMode === 'grid'
                  ? 'grid gap-5 sm:grid-cols-2 xl:grid-cols-2'
                  : 'space-y-4'
              }
            >
              {filteredMeetings.map((meeting) => (
                <MeetingCard
                  key={meeting.id}
                  meeting={meeting}
                  viewMode={viewMode}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={FolderSearch}
              title="No meetings found"
              description="No sample meetings match your current search or date filter."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setDateFilter('all');
                  }}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  Reset Filters
                </button>
              }
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default MeetingHistory;
