import React from 'react';
import type { DiagnosticReport } from './diagnosticSystem';

interface DiagnosticSystemPanelProps {
  report: DiagnosticReport;
  keyStateLabel: string;
  onClearFault: () => void;
  testIdPrefix?: string;
}

/**
 * Shared simulated diagnostic system panel. It is explicit that no physical
 * OBD-II device is attached and every DTC/freeze-frame value is simulated.
 */
export const DiagnosticSystemPanel: React.FC<DiagnosticSystemPanelProps> = ({
  report,
  keyStateLabel,
  onClearFault,
  testIdPrefix = 'diag-system',
}) => {
  const { vehicle, dtcs, freezeFrame } = report;
  return (
    <div className="space-y-2.5" data-testid={`${testIdPrefix}-panel`}>
      <div className="rounded-xl border border-amber-400/35 bg-amber-400/10 p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded border border-amber-400/50 bg-amber-400/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-amber-100">
            Simulation only
          </span>
          <span className="text-[10px] font-bold text-amber-50">No physical OBD-II device connected</span>
        </div>
        <p className="mt-1 text-[9px] leading-relaxed text-amber-100/85" data-testid={`${testIdPrefix}-notice`}>
          {report.physicalDeviceNotice}
        </p>
      </div>

      <div className="rounded-xl border border-white/10 bg-slate-950/60 p-2.5">
        <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500">
          Vehicle identification (simulated scan)
        </div>
        <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 text-[10px]">
          <div>
            <dt className="text-slate-500">Vehicle ID</dt>
            <dd className="font-mono text-slate-100" data-testid={`${testIdPrefix}-vehicle-id`}>
              {vehicle.vehicleId}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Model</dt>
            <dd className="text-slate-100">{vehicle.displayName}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Engine</dt>
            <dd className="text-slate-100">{vehicle.engine}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Transmission</dt>
            <dd className="text-slate-100">{vehicle.transmission}</dd>
          </div>
          <div>
            <dt className="text-slate-500">VIN</dt>
            <dd className="text-slate-300">{vehicle.vin}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Protocol</dt>
            <dd className="text-slate-300">{vehicle.protocol}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-slate-500">Current workshop key state</dt>
            <dd className="text-slate-100">{keyStateLabel}</dd>
          </div>
        </dl>
      </div>

      <div className="rounded-xl border border-white/10 bg-slate-950/60 p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500">
            Simulated DTCs ({dtcs.length})
          </div>
          <span className="rounded border border-white/10 bg-slate-900 px-1.5 py-0.5 text-[9px] font-semibold text-slate-300">
            {report.isFaultActive ? 'Fault active (simulated)' : 'No stored fault (simulated)'}
          </span>
        </div>
        {dtcs.length === 0 ? (
          <p className="mt-1.5 text-[10px] leading-relaxed text-slate-400" data-testid={`${testIdPrefix}-no-dtcs`}>
            No simulated diagnostic trouble codes are stored for the current workshop condition.
          </p>
        ) : (
          <ul className="mt-1.5 space-y-1.5" data-testid={`${testIdPrefix}-dtc-list`}>
            {dtcs.map((dtc) => (
              <li
                key={dtc.code}
                className="rounded-lg border border-rose-400/25 bg-rose-500/[0.07] p-2"
                data-testid={`${testIdPrefix}-dtc-${dtc.code}`}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[11px] font-bold text-rose-100">
                    {dtc.code}
                  </span>
                  <span className="text-[10px] font-semibold text-rose-50">{dtc.title}</span>
                  <span className="ml-auto rounded border border-white/10 px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-wider text-slate-300">
                    {dtc.status}
                  </span>
                </div>
                <div className="mt-1 text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                  {dtc.system}
                </div>
                <p className="mt-0.5 text-[10px] leading-relaxed text-slate-300">{dtc.description}</p>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid={`${testIdPrefix}-clear`}
            onClick={onClearFault}
            disabled={!report.isFaultActive || !report.canClear}
            className="rounded-md border border-rose-400/40 bg-rose-500/15 px-2 py-1 text-[10px] font-semibold text-rose-100 hover:bg-rose-500/25 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Clear simulated DTCs &amp; fault
          </button>
          <span className="text-[9px] leading-relaxed text-slate-400">{report.clearNotice}</span>
        </div>
        {report.clearBlockedReason && report.isFaultActive && (
          <p className="mt-1 text-[9px] leading-relaxed text-amber-200" data-testid={`${testIdPrefix}-clear-blocked`}>
            {report.clearBlockedReason}
          </p>
        )}
      </div>

      <div className="rounded-xl border border-white/10 bg-slate-950/60 p-2.5">
        <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500">
          Freeze-frame-style information
        </div>
        {freezeFrame ? (
          <div data-testid={`${testIdPrefix}-freeze-frame`}>
            <p className="mt-1 text-[9px] text-slate-400">{freezeFrame.capturedAt}</p>
            <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] sm:grid-cols-3">
              <div>
                <dt className="text-slate-500">Engine state</dt>
                <dd className="text-slate-100">{freezeFrame.engineState}</dd>
              </div>
              <div>
                <dt className="text-slate-500">RPM (sim)</dt>
                <dd className="font-mono text-slate-100">{freezeFrame.rpm}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Coolant (sim)</dt>
                <dd className="font-mono text-slate-100">{freezeFrame.coolantC} °C</dd>
              </div>
              <div>
                <dt className="text-slate-500">Battery (sim)</dt>
                <dd className="font-mono text-slate-100">{freezeFrame.batteryV} V</dd>
              </div>
              <div>
                <dt className="text-slate-500">Throttle (sim)</dt>
                <dd className="font-mono text-slate-100">{freezeFrame.throttlePct}%</dd>
              </div>
              <div>
                <dt className="text-slate-500">Simulated condition</dt>
                <dd className="text-slate-100">{freezeFrame.faultLabel}</dd>
              </div>
            </dl>
            <p className="mt-1.5 text-[9px] leading-relaxed text-slate-500">{freezeFrame.note}</p>
          </div>
        ) : (
          <p className="mt-1.5 text-[10px] leading-relaxed text-slate-400" data-testid={`${testIdPrefix}-no-freeze-frame`}>
            No freeze-frame-style data stored. Select a simulated fault to capture a teaching frame.
          </p>
        )}
      </div>
    </div>
  );
};
