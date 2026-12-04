import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { AudioWaveform, Menu, X, ArrowRight } from 'lucide-react';

function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const navLinkClass = ({ isActive }) =>
    `text-sm font-medium transition-colors ${
      isActive ? 'text-white' : 'text-slate-400 hover:text-slate-100'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#0B0F19]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 group-hover:border-indigo-400/50 transition-colors">
            <AudioWaveform className="h-5 w-5" />
          </div>
          <span className="text-lg font-semibold tracking-tight text-white">
            Vinxa
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-8">
          <NavLink to="/" end className={navLinkClass}>
            Home
          </NavLink>
          <NavLink to="/meetings" className={navLinkClass}>
            My Meetings
          </NavLink>
          <NavLink to="/search" className={navLinkClass}>
            Ask Meetings
          </NavLink>
          <a
            href="/#how-it-works"
            className="text-sm font-medium text-slate-400 hover:text-slate-100 transition-colors"
          >
            About
          </a>
        </nav>

        <div className="hidden md:flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/meeting')}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 focus:ring-offset-[#0B0F19] transition-colors cursor-pointer"
          >
            Get Started
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="md:hidden rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-800 bg-[#0B0F19] px-4 py-4 space-y-3">
          <NavLink
            to="/"
            end
            onClick={() => setMobileOpen(false)}
            className="block rounded-lg px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800/70"
          >
            Home
          </NavLink>
          <NavLink
            to="/meetings"
            onClick={() => setMobileOpen(false)}
            className="block rounded-lg px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800/70"
          >
            My Meetings
          </NavLink>
          <a
            href="/#how-it-works"
            onClick={() => setMobileOpen(false)}
            className="block rounded-lg px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800/70"
          >
            About
          </a>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              navigate('/meeting');
            }}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 transition-colors"
          >
            Get Started
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </header>
  );
}

export default Navbar;
