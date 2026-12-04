import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  X,
  Copy,
  Check,
  ExternalLink,
  Lock,
  Loader2,
  AlertCircle,
  Trash2,
  Link2,
  Clock,
} from 'lucide-react';
import {
  createShareLink,
  listShareLinks,
  revokeShareLink,
} from '../services/apiService';

function ShareModal({
  isOpen,
  onClose,
  shareToken,
  meetingTitle,
  meetingId,
  isPersisted = false,
  hasNotes = true,
}) {
  const [copied, setCopied] = useState(false);
  const [expiresInHours, setExpiresInHours] = useState('');
  const [generatedLink, setGeneratedLink] = useState(null);
  const [existingLinks, setExistingLinks] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [revokingId, setRevokingId] = useState(null);
  const [error, setError] = useState(null);
  const [statusMessage, setStatusMessage] = useState(null);

  const loadLinks = useCallback(async () => {
    if (!isOpen || !isPersisted || !meetingId) return;
    setIsLoading(true);
    setError(null);
    try {
      const links = await listShareLinks(meetingId);
      setExistingLinks(links || []);
    } catch (err) {
      setError(err?.message || 'Unable to load share links.');
    } finally {
      setIsLoading(false);
    }
  }, [isOpen, isPersisted, meetingId]);

  useEffect(() => {
    if (isOpen) {
      setCopied(false);
      setError(null);
      setStatusMessage(null);
      if (isPersisted) {
        loadLinks();
      }
    } else {
      setGeneratedLink(null);
    }
  }, [isOpen, isPersisted, loadLinks]);

  if (!isOpen) return null;

  const demoPath = `/shared/${shareToken}`;
  const activeShareUrl = isPersisted
    ? generatedLink?.share_url || ''
    : `${window.location.origin}${demoPath}`;
  const activeSharePath = isPersisted
    ? generatedLink?.token
      ? `/shared/${generatedLink.token}`
      : ''
    : demoPath;

  const handleCopy = () => {
    if (!activeShareUrl) return;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(activeShareUrl).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCreateLink = async () => {
    if (!isPersisted || !meetingId || isCreating) return;
    setIsCreating(true);
    setError(null);
    setStatusMessage(null);
    try {
      const hours = expiresInHours ? Number(expiresInHours) : null;
      const created = await createShareLink(meetingId, { expiresInHours: hours });
      setGeneratedLink(created);
      setStatusMessage('New read-only share link created.');
      await loadLinks();
    } catch (err) {
      setError(err?.message || 'Unable to create share link.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleRevokeLink = async (shareId) => {
    if (!isPersisted || !meetingId || revokingId) return;
    setRevokingId(shareId);
    setError(null);
    setStatusMessage(null);
    try {
      await revokeShareLink(meetingId, shareId);
      if (generatedLink?.id === shareId) {
        setGeneratedLink(null);
      }
      setStatusMessage('Share link revoked.');
      await loadLinks();
    } catch (err) {
      setError(err?.message || 'Unable to revoke share link.');
    } finally {
      setRevokingId(null);
    }
  };

  const activeLinks = existingLinks.filter((l) => l.is_active);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#111827] p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-white">
              Share Meeting Notes
            </h3>
            <p className="mt-1 text-xs text-slate-400 line-clamp-1">
              {meetingTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
            aria-label="Close share modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-xs text-slate-400">
          <Lock className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>Anyone with an active link can view read-only notes.</span>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {statusMessage && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
            {statusMessage}
          </div>
        )}

        {isPersisted && (
          <div className="space-y-3">
            {!hasNotes ? (
              <p className="text-xs text-amber-300">
                Generate AI meeting notes before creating a shareable link.
              </p>
            ) : (
              <div className="flex items-center gap-2">
                <select
                  value={expiresInHours}
                  onChange={(e) => setExpiresInHours(e.target.value)}
                  aria-label="Link expiration"
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none cursor-pointer"
                >
                  <option value="">No expiration</option>
                  <option value="24">Expires in 24h</option>
                  <option value="168">Expires in 7d</option>
                  <option value="720">Expires in 30d</option>
                </select>

                <button
                  type="button"
                  onClick={handleCreateLink}
                  disabled={isCreating}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {isCreating ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Link2 className="h-3.5 w-3.5" />
                      Generate Share Link
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        {activeShareUrl && (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={activeShareUrl}
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono text-slate-200 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500 transition-colors cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>
            {generatedLink?.expires_at && (
              <p className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                <Clock className="h-3 w-3" />
                Expires: {new Date(generatedLink.expires_at).toLocaleString()}
              </p>
            )}
          </div>
        )}

        {isPersisted && (
          <div className="space-y-2 pt-2 border-t border-slate-800">
            <p className="text-xs font-medium text-slate-300">
              Active Share Links ({activeLinks.length})
            </p>
            {isLoading ? (
              <div className="flex items-center gap-2 text-xs text-slate-400 py-1">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Loading links...
              </div>
            ) : activeLinks.length === 0 ? (
              <p className="text-xs text-slate-500">No active share links.</p>
            ) : (
              <div className="space-y-2 max-h-36 overflow-y-auto">
                {activeLinks.map((link) => (
                  <div
                    key={link.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="text-slate-200 truncate">
                        Created {new Date(link.created_at).toLocaleDateString()}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {link.expires_at
                          ? `Expires ${new Date(link.expires_at).toLocaleDateString()}`
                          : 'No expiration'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRevokeLink(link.id)}
                      disabled={revokingId === link.id}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] font-medium text-red-300 hover:bg-red-500/20 disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-3 w-3" />
                      Revoke
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-slate-800">
          {activeSharePath ? (
            <Link
              to={activeSharePath}
              onClick={onClose}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-400 hover:text-indigo-300"
            >
              Open read-only preview
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <span className="text-xs text-slate-500">
              Generate a link to copy or preview
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

export default ShareModal;
