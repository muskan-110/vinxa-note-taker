import {
  Mic,
  MonitorSpeaker,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Square,
  RotateCcw,
  VolumeX,
  Info,
  Wifi,
} from 'lucide-react';
import { formatBytes } from '../utils/audioHelpers';

const WS_STATUS_STYLES = {
  not_connected: {
    label: 'WS: Not connected',
    badge: 'bg-slate-800 text-slate-400 border-slate-700',
  },
  connecting: {
    label: 'WS: Connecting',
    badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  },
  connected: {
    label: 'WS: Connected',
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  streaming: {
    label: 'WS: Streaming',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  disconnected: {
    label: 'WS: Disconnected',
    badge: 'bg-slate-800 text-slate-300 border-slate-700',
  },
  error: {
    label: 'WS: Error',
    badge: 'bg-red-500/15 text-red-300 border-red-500/30',
  },
};

function WebSocketMetricsRow({ ws }) {
  if (!ws) return null;
  const style = WS_STATUS_STYLES[ws.status] || WS_STATUS_STYLES.not_connected;

  return (
    <div className="space-y-2 pt-2 border-t border-slate-800/80">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${style.badge}`}
        >
          <Wifi className="h-3 w-3" />
          {style.label}
        </span>

        <span className="text-[11px] font-mono text-slate-400">
          Sent: {ws.metrics.chunksSent} ({formatBytes(ws.metrics.bytesSent)})
        </span>
      </div>

      {ws.metrics.chunksReceived > 0 && (
        <div className="text-[11px] font-mono text-slate-500 text-right">
          Server ack: {ws.metrics.chunksReceived} chunks (
          {formatBytes(ws.metrics.bytesReceived)})
        </div>
      )}

      {ws.error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-2 text-[11px] text-red-300"
        >
          <AlertCircle className="h-3.5 w-3.5 text-red-400 shrink-0 mt-0.5" />
          <span>{ws.error}</span>
        </div>
      )}
    </div>
  );
}

function AudioSourceSelector({
  selectedDeviceLabel,
  micStatus = 'idle',
  tabAudio,
  micWs,
  tabWs,
}) {
  const {
    isSupported,
    isConnecting,
    isCapturing,
    isAudioMuted,
    statusMessage,
    error,
    startTabCapture,
    stopTabCapture,
  } = tabAudio;

  const micActive = micStatus === 'recording' || micStatus === 'paused';

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Audio Sources
        </h3>
        <span className="text-[11px] text-slate-500">Independent streams</span>
      </div>

      {/* Source 1: Microphone Input */}
      <div className="w-full rounded-xl border border-indigo-500/40 bg-indigo-500/10 p-3.5 space-y-2.5 text-left">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 rounded-lg p-2 bg-indigo-500/20 text-indigo-300 shrink-0">
              <Mic className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-white">Microphone Input</p>
              <p className="text-xs text-slate-400 mt-0.5 truncate">
                {selectedDeviceLabel}
              </p>
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium shrink-0 ${
              micActive
                ? 'bg-red-500/15 text-red-300'
                : 'bg-emerald-500/15 text-emerald-300'
            }`}
          >
            <CheckCircle2 className="h-3 w-3" />
            {micStatus === 'recording'
              ? 'Recording'
              : micStatus === 'paused'
                ? 'Paused'
                : 'Ready'}
          </span>
        </div>

        <WebSocketMetricsRow ws={micWs} />
      </div>

      {/* Source 2: Browser Tab Audio */}
      <div
        className={`w-full rounded-xl border p-3.5 space-y-3 transition-colors ${
          isCapturing
            ? 'border-emerald-500/40 bg-emerald-500/10'
            : error
              ? 'border-red-500/30 bg-red-500/5'
              : 'border-slate-800 bg-slate-900/60'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`mt-0.5 rounded-lg p-2 shrink-0 ${
                isCapturing
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              <MonitorSpeaker className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-white">
                Browser Tab Audio
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                {isCapturing
                  ? 'Tab audio stream active'
                  : isConnecting
                    ? 'Waiting for tab selection...'
                    : 'Capture Meet / Zoom / Teams tab'}
              </p>
            </div>
          </div>

          {isCapturing ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 shrink-0">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Capturing
            </span>
          ) : isConnecting ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-medium text-indigo-300 shrink-0">
              <Loader2 className="h-3 w-3 animate-spin" />
              Connecting
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-medium text-slate-400 shrink-0">
              Not connected
            </span>
          )}
        </div>

        {isCapturing && isAudioMuted && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
            <VolumeX className="h-3.5 w-3.5 shrink-0" />
            <span>The shared tab&apos;s audio track is currently muted.</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300 leading-relaxed"
          >
            <AlertCircle className="h-3.5 w-3.5 text-red-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {!error && !isCapturing && !isConnecting && statusMessage && (
          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs text-slate-400">
            <Info className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        <WebSocketMetricsRow ws={tabWs} />

        {isCapturing ? (
          <button
            type="button"
            onClick={stopTabCapture}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-300 hover:bg-red-500/20 transition-colors cursor-pointer"
          >
            <Square className="h-3 w-3 fill-current" />
            Stop Sharing
          </button>
        ) : (
          <button
            type="button"
            onClick={startTabCapture}
            disabled={!isSupported || isConnecting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-200 hover:border-indigo-500/50 hover:bg-indigo-600 hover:text-white disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {isConnecting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Select Tab in Dialog...
              </>
            ) : error ? (
              <>
                <RotateCcw className="h-3.5 w-3.5" />
                Retry Tab Selection
              </>
            ) : (
              <>
                <MonitorSpeaker className="h-3.5 w-3.5" />
                Select Browser Tab
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}

export default AudioSourceSelector;
