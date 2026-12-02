import { Link } from 'react-router-dom';
import { AudioWaveform } from 'lucide-react';

function Footer() {
  return (
    <footer className="border-t border-slate-800/80 bg-[#090D16]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
          <div className="max-w-sm space-y-3">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-400">
                <AudioWaveform className="h-4 w-4" />
              </div>
              <span className="text-base font-semibold text-white">Vinxa</span>
            </Link>
            <p className="text-sm text-slate-400 leading-relaxed">
              Open a tab. Start talking. Browser-based AI meeting intelligence for live transcripts, decisions, and action items.
            </p>
          </div>

          <div className="flex flex-wrap gap-6 text-sm text-slate-400">
            <Link to="/" className="hover:text-white transition-colors">
              Home
            </Link>
            <Link to="/meeting" className="hover:text-white transition-colors">
              Start Meeting
            </Link>
            <Link to="/meetings" className="hover:text-white transition-colors">
              My Meetings
            </Link>
            <Link
              to="/shared/vnx-q4-arch-8f2a"
              className="hover:text-white transition-colors"
            >
              Shared Notes Demo
            </Link>
          </div>
        </div>

        <div className="mt-8 border-t border-slate-800/80 pt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} Vinxa. All rights reserved.</p>
          <p>Built for desktop Google Chrome & Microsoft Edge.</p>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
