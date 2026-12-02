import {
  Circle,
  Square,
  Pause,
  Play,
  Download,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  Users,
  MessageSquareText,
  Clock,
  Mic,
} from 'lucide-react';
import AudioSourceSelector from './AudioSourceSelector';
import MicrophoneSelector from './MicrophoneSelector';
import RecordingStatus from './RecordingStatus';
import AudioPlayer from './AudioPlayer';
import {
  formatDuration,
  generateRecordingFilename,
} from '../utils/audioHelpers';

function RecordingControls({
  recorder,
  microphone,
  tabAudio,
  micWs,
  tabWs,
  pcmError,
  onStartMicRecording,
  speakerCount,
  segmentCount,
}) {
  const {
    status,
    elapsedMs,
    audioBlob,
    audioUrl,
    mimeType,
    error: recorderError,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    resetRecording,
  } = recorder;

  const {
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    selectedDeviceLabel,
    permissionState,
    isRequestingPermission,
    error: micError,
    refreshDevices,
    setupMicrophone,
  } = microphone;

  const activeError = recorderError || micError || pcmError;
  const isBusy = status === 'recording' || status === 'paused';
  const formattedDuration = formatDuration(elapsedMs);
  const downloadFilename = generateRecordingFilename(mimeType);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-800 bg-[#111827] p-5 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">
            Recording Controls
          </h2>
          <RecordingStatus status={status} />
        </div>

        {activeError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-300 leading-relaxed"
          >
            <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
            <p>{activeError}</p>
          </div>
        )}

        <AudioSourceSelector
          selectedDeviceLabel={selectedDeviceLabel}
          micStatus={status}
          tabAudio={tabAudio}
          micWs={micWs}
          tabWs={tabWs}
        />

        <MicrophoneSelector
          devices={devices}
          selectedDeviceId={selectedDeviceId}
          onSelectDevice={setSelectedDeviceId}
          onRefresh={refreshDevices}
          onSetupPermission={setupMicrophone}
          permissionState={permissionState}
          isRequestingPermission={isRequestingPermission}
          disabled={isBusy}
        />

        {/* Active / Paused Live Info */}
        {isBusy && (
          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-3.5 py-2.5 text-xs">
            <span className="inline-flex items-center gap-2 text-slate-300 truncate">
              <Mic className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
              <span className="truncate">{selectedDeviceLabel}</span>
            </span>
            <span className="font-mono font-semibold text-white shrink-0 ml-2">
              {formattedDuration}
            </span>
          </div>
        )}

        {/* Controls by State */}
        {status === 'idle' && (
          <button
            type="button"
            onClick={onStartMicRecording || startRecording}
            disabled={isRequestingPermission || permissionState === 'unsupported'}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Circle className="h-3.5 w-3.5 fill-current" />
            {isRequestingPermission ? 'Requesting Microphone...' : 'Start Recording'}
          </button>
        )}

        {status === 'recording' && (
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={pauseRecording}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-sm font-medium text-amber-300 hover:bg-amber-500/20 transition-colors cursor-pointer"
            >
              <Pause className="h-3.5 w-3.5 fill-current" />
              Pause
            </button>

            <button
              type="button"
              onClick={stopRecording}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm font-medium text-red-300 hover:bg-red-500/20 transition-colors cursor-pointer"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Stop
            </button>
          </div>
        )}

        {status === 'paused' && (
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={resumeRecording}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 transition-colors cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Resume
            </button>

            <button
              type="button"
              onClick={stopRecording}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm font-medium text-red-300 hover:bg-red-500/20 transition-colors cursor-pointer"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Stop
            </button>
          </div>
        )}

        {status === 'completed' && audioUrl && (
          <div className="space-y-3 pt-1">
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Recording completed ({formattedDuration} ·{' '}
                {audioBlob ? `${(audioBlob.size / 1024).toFixed(1)} KB` : 'Ready'})
              </span>
            </div>

            <AudioPlayer src={audioUrl} fallbackDurationMs={elapsedMs} />

            <div className="grid grid-cols-2 gap-3">
              <a
                href={audioUrl}
                download={downloadFilename}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-white hover:bg-indigo-500 transition-colors"
              >
                <Download className="h-4 w-4" />
                Download
              </a>

              <button
                type="button"
                onClick={resetRecording}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                Record Again
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Session Metrics */}
      <div className="rounded-2xl border border-slate-800 bg-[#111827] p-5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-4">
          Session Metrics
        </h3>
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-800/80 bg-slate-900/60 p-3">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Clock className="h-3.5 w-3.5 text-indigo-400" />
              Duration
            </div>
            <p className="mt-1.5 text-base font-semibold font-mono text-white">
              {formattedDuration}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800/80 bg-slate-900/60 p-3">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Users className="h-3.5 w-3.5 text-violet-400" />
              Speakers
            </div>
            <p className="mt-1.5 text-base font-semibold text-white">
              {speakerCount}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800/80 bg-slate-900/60 p-3">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <MessageSquareText className="h-3.5 w-3.5 text-sky-400" />
              Segments
            </div>
            <p className="mt-1.5 text-base font-semibold text-white">
              {segmentCount}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default RecordingControls;
