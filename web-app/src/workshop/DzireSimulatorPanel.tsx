/**
 * AutoFix AI — 2020–2023 Suzuki Dzire (1.2L K12M/K12N) Electude-Style Lab Panel
 * Combines Fault Injection, Oscilloscope (DSO), OBD-II 16-Pin Breakout Box,
 * and Factory ECM Pinout Voltage Table inside the 3D Workshop.
 */

import { useState } from 'react';
import { SUZUKI_DZIRE_SPECS } from '../lab/data/suzukiDzire';
import { Oscilloscope } from '../lab/ui/Oscilloscope';
import { BreakoutBox } from '../lab/ui/BreakoutBox';

export function DzireSimulatorPanel() {
  const [activeFaultId, setActiveFaultId] = useState<string | null>(null);
  const [engineActive, setEngineActive] = useState<boolean>(true);

  const activeFault = SUZUKI_DZIRE_SPECS.faultPresets.find(
    (f) => f.id === activeFaultId,
  );

  return (
    <div className="space-y-4 text-slate-100">
      {/* Header & Fault Injection */}
      <div className="rounded-xl border border-cyan-500/30 bg-[#0d161f] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">
              Digital Twin • {SUZUKI_DZIRE_SPECS.vehicle.years}{' '}
              {SUZUKI_DZIRE_SPECS.vehicle.make} {SUZUKI_DZIRE_SPECS.vehicle.model}
            </p>
            <h2 className="text-lg font-bold text-white">
              {SUZUKI_DZIRE_SPECS.vehicle.engine} ({SUZUKI_DZIRE_SPECS.vehicle.transmission})
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEngineActive((v) => !v)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                engineActive
                  ? 'bg-emerald-500 text-slate-950'
                  : 'border border-white/15 bg-slate-800 text-slate-300'
              }`}
            >
              {engineActive ? 'Engine: RUNNING' : 'Engine: KEY ON (OFF)'}
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveFaultId(null)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              activeFaultId === null
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                : 'border-white/10 bg-slate-900 text-slate-300 hover:border-white/25'
            }`}
          >
            Healthy Vehicle
          </button>
          {SUZUKI_DZIRE_SPECS.faultPresets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => setActiveFaultId(preset.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                activeFaultId === preset.id
                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                  : 'border-white/10 bg-slate-900 text-slate-300 hover:border-white/25'
              }`}
            >
              [{preset.module}] {preset.dtc}: {preset.title}
            </button>
          ))}
        </div>

        {activeFault && (
          <div className="mt-3 rounded-lg border border-amber-400/30 bg-amber-950/30 p-3 text-xs">
            <p className="font-bold text-amber-200">
              Injected Fault: {activeFault.injectedFault}
            </p>
            <p className="mt-1 text-slate-300">
              Simulated Meter: <span className="font-mono font-bold text-cyan-300">{activeFault.simulatedReading.value} {activeFault.simulatedReading.unit}</span> — {activeFault.simulatedReading.note}
            </p>
            <p className="mt-1 text-emerald-300">
              Socratic Coach: {activeFault.socraticHint}
            </p>
          </div>
        )}
      </div>

      {/* Oscilloscope + Breakout Box */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Oscilloscope activeFaultId={activeFaultId} engineActive={engineActive} />
        <BreakoutBox activeFaultId={activeFaultId} />
      </div>

      {/* Factory ECM Pinout Voltage Table */}
      <div className="rounded-xl border border-white/10 bg-[#0d161f] p-4">
        <h3 className="mb-2 text-sm font-bold text-white">
          K12M / K12N ECM Pinout Reference Table (Simulated)
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-slate-400">
                <th className="py-2 pr-3">Pin</th>
                <th className="py-2 pr-3">Circuit</th>
                <th className="py-2 pr-3">Key ON (KOEO)</th>
                <th className="py-2">Engine Idle</th>
              </tr>
            </thead>
            <tbody>
              {SUZUKI_DZIRE_SPECS.ecmPinoutTable.map((row) => (
                <tr key={row.pin} className="border-b border-white/5 text-slate-200">
                  <td className="py-1.5 pr-3 font-mono font-bold text-cyan-300">{row.pin}</td>
                  <td className="py-1.5 pr-3">{row.circuit}</td>
                  <td className="py-1.5 pr-3 font-mono text-emerald-300">{row.keyOnV}</td>
                  <td className="py-1.5 font-mono text-amber-300">{row.idleV}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default DzireSimulatorPanel;
