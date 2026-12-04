import { Link, NavLink } from 'react-router-dom';
import {
  AudioWaveform,
  FolderKanban,
  Home,
  Plus,
  Search,
  Share2,
} from 'lucide-react';

function Sidebar() {
  const linkClass = ({ isActive }) =>
    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/25'
        : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100 border border-transparent'
    }`;

  return (
    <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-slate-800/80 lg:bg-[#0D1220] lg:min-h-screen">
      <div className="flex h-16 items-center gap-2.5 px-6 border-b border-slate-800/80">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-400">
            <AudioWaveform className="h-4 w-4" />
          </div>
          <span className="text-base font-semibold tracking-tight text-white">
            Vinxa
          </span>
        </Link>
      </div>

      <div className="p-4">
        <Link
          to="/meeting"
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 transition-colors"
        >
          <Plus className="h-4 w-4" />
          New Meeting
        </Link>
      </div>

      <nav className="flex-1 space-y-1 px-3">
        <NavLink to="/" end className={linkClass}>
          <Home className="h-4 w-4" />
          Home
        </NavLink>
        <NavLink to="/meetings" className={linkClass}>
          <FolderKanban className="h-4 w-4" />
          My Meetings
        </NavLink>
        <NavLink to="/search" className={linkClass}>
          <Search className="h-4 w-4" />
          Ask Past Meetings
        </NavLink>
        <NavLink to="/shared/vnx-q4-arch-8f2a" className={linkClass}>
          <Share2 className="h-4 w-4" />
          Shared Demo View
        </NavLink>
      </nav>

      <div className="p-4 m-3 rounded-xl border border-slate-800 bg-slate-900/60">
        <p className="text-xs font-medium text-slate-300">Workspace Status</p>
        <p className="mt-1 text-xs text-slate-500 leading-relaxed">
          UI preview mode. Live audio capture and AI summaries connect in upcoming steps.
        </p>
      </div>
    </aside>
  );
}

export default Sidebar;
