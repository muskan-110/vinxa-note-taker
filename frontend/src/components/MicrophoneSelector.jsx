import { Mic, RefreshCw, ShieldCheck } from 'lucide-react';

function MicrophoneSelector({
  devices,
  selectedDeviceId,
  onSelectDevice,
  onRefresh,
  onSetupPermission,
  permissionState,
  isRequestingPermission,
  disabled,
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label
          htmlFor="microphone-select"
          className="text-xs font-semibold uppercase tracking-wider text-slate-400"
        >
          Select Microphone
        </label>

        <div className="flex items-center gap-2">
          {permissionState !== 'granted' && permissionState !== 'unsupported' && (
            <button
              type="button"
              onClick={onSetupPermission}
              disabled={disabled || isRequestingPermission}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-400 hover:text-indigo-300 disabled:opacity-50 cursor-pointer"
            >
              <ShieldCheck className="h-3 w-3" />
              {isRequestingPermission ? 'Requesting...' : 'Detect Names'}
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={disabled}
            title="Refresh microphone list"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="relative">
        <Mic className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
        <select
          id="microphone-select"
          value={selectedDeviceId}
          onChange={(e) => onSelectDevice(e.target.value)}
          disabled={disabled || devices.length === 0}
          className="w-full appearance-none rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-8 py-2.5 text-xs sm:text-sm text-slate-200 focus:border-indigo-500 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          {devices.length === 0 ? (
            <option value="">No microphone detected</option>
          ) : (
            devices.map((device, index) => (
              <option key={device.deviceId || index} value={device.deviceId}>
                {device.label || `Microphone ${index + 1}`}
              </option>
            ))
          )}
        </select>
      </div>
    </div>
  );
}

export default MicrophoneSelector;
