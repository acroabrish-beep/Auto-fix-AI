import React, { useEffect, useMemo, useState } from 'react';
import {
  SCOPE_DISCLAIMER,
  SCOPE_DIVISIONS,
  TIMEBASE_OPTIONS_MS,
  VOLTAGE_SCALE_OPTIONS,
  computeScopeTrace,
  getScopeSignalForComponent,
  getScopeSignals,
  type ScopeKeyState,
  type ScopeVehicleId,
} from './oscilloscopeModel';

interface OscilloscopePanelProps {
  vehicle: ScopeVehicleId;
  keyState: string;
  rpm: number;
  throttlePct: number;
  coolantC: number;
  /** VitzFaultId or CorollaSimulationFault identifier. */
  fault: string;
  selectedComponentId?: string | null;
  onSelectComponent?: (componentId: string) => void;
  onFocusComponent?: (componentId: string) => void;
  testIdPrefix?: string;
  compact?: boolean;
}

function normaliseKeyState(keyState: string): ScopeKeyState {
  if (keyState === 'acc') return 'ignition_on';
  if (
    keyState === 'off' ||
    keyState === 'ignition_on' ||
    keyState === 'cranking' ||
    keyState === 'running' ||
    keyState === 'stalled'
  ) {
    return keyState;
  }
  return 'off';
}

/**
 * Interactive simulated oscilloscope shared by the Vitz and Corolla
 * workshops. Channel selection follows the selected 3D sensor where a signal
 * mapping exists, and the trace reacts to RPM, throttle, coolant and faults.
 */
export const OscilloscopePanel: React.FC<OscilloscopePanelProps> = ({
  vehicle,
  keyState,
  rpm,
  throttlePct,
  coolantC,
  fault,
  selectedComponentId,
  onSelectComponent,
  onFocusComponent,
  testIdPrefix = 'scope',
  compact = false,
}) => {
  const signals = getScopeSignals(vehicle);
  const linkedToSelection = getScopeSignalForComponent(vehicle, selectedComponentId);
  const linkedSignalId = linkedToSelection?.id ?? null;
  const [selectedSignalId, setSelectedSignalId] = useState<string>(
    linkedToSelection?.id ?? signals[0].id,
  );
  const [timebaseMsPerDiv, setTimebase] = useState<number>(10);
  const [voltsPerDiv, setVoltsPerDiv] = useState<number>(5);
  const [phase, setPhase] = useState(0);

  // Keep the scope channel synchronised with 3D sensor selection.
  useEffect(() => {
    if (linkedSignalId) setSelectedSignalId(linkedSignalId);
  }, [linkedSignalId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const timer = window.setInterval(() => {
      setPhase((previous) => (previous + 0.06) % 1);
    }, 90);
    return () => window.clearInterval(timer);
  }, []);

  const signal = signals.find((item) => item.id === selectedSignalId) ?? signals[0];
  const mappedKeyState = normaliseKeyState(keyState);

  const trace = useMemo(
    () =>
      computeScopeTrace({
        signal,
        vehicle,
        keyState: mappedKeyState,
        rpm,
        throttlePct,
        coolantC,
        fault,
        timebaseMsPerDiv,
        voltsPerDiv,
        phase,
        width: 560,
        height: 200,
        points: 240,
      }),
    [signal, vehicle, mappedKeyState, rpm, throttlePct, coolantC, fault, timebaseMsPerDiv, voltsPerDiv, phase],
  );

  const selectSignal = (id: string): void => {
    setSelectedSignalId(id);
    const nextSignal = signals.find((item) => item.id === id);
    if (nextSignal?.componentId && onSelectComponent) {
      onSelectComponent(nextSignal.componentId);
    }
  };

  const gridLines = Array.from({ length: SCOPE_DIVISIONS + 1 }, (_, index) => index);
  const rowHeight = 200 / SCOPE_DIVISIONS;
  const colWidth = 560 / SCOPE_DIVISIONS;

  return (
    <div className="space-y-3" data-testid={`${testIdPrefix}-panel`} data-vehicle={vehicle}>
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white">Oscilloscope — Simulated Signals</h3>
          <span className="rounded border border-amber-400/40 bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-amber-200">
            Simulated waveform
          </span>
        </div>
        <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
          Live educational waveform driven by the workshop simulation state. {SCOPE_DISCLAIMER}
        </p>
      </div>

      <div className="rounded-xl border border-white/10 bg-slate-950/70 p-2.5">
        <label htmlFor={`${testIdPrefix}-channel`} className="block text-[10px] font-bold uppercase tracking-widest text-slate-400">
          Scope channel
        </label>
        <select
          id={`${testIdPrefix}-channel`}
          aria-label="Scope channel"
          value={signal.id}
          onChange={(event) => selectSignal(event.target.value)}
          className="mt-1 w-full rounded-md border border-white/10 bg-slate-950 px-2 py-1.5 text-[11px] text-slate-100"
        >
          {signals.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
        <div className="mt-2 flex flex-wrap gap-1">
          {signals.map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`${testIdPrefix}-signal-${item.id}`}
              aria-pressed={signal.id === item.id}
              onClick={() => selectSignal(item.id)}
              className={`rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
                signal.id === item.id
                  ? 'border-cyan-400/60 bg-cyan-400/15 text-cyan-50'
                  : 'border-white/10 bg-slate-950/70 text-slate-300 hover:bg-white/[0.06]'
              }`}
            >
              {item.shortLabel}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-slate-300">{signal.description}</p>
        <p className="mt-1 text-[9px] leading-relaxed text-slate-500">
          Circuit / harness: {signal.circuitLabel}
          {linkedToSelection?.id === signal.id
            ? ' · synchronised with the selected 3D sensor'
            : ' · educational approximation only'}
        </p>
        {signal.componentId && onSelectComponent && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => onSelectComponent(signal.componentId as string)}
              className="rounded-md border border-cyan-400/40 bg-cyan-400/10 px-2 py-1 text-[10px] font-semibold text-cyan-100 hover:bg-cyan-400/20"
            >
              Select linked 3D component
            </button>
            {onFocusComponent && (
              <button
                type="button"
                onClick={() => onFocusComponent(signal.componentId as string)}
                className="rounded-md border border-white/10 bg-slate-950/70 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-white/[0.06]"
              >
                Focus in 3D
              </button>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-400">
          Timebase
          <select
            aria-label="Timebase"
            data-testid={`${testIdPrefix}-timebase`}
            value={timebaseMsPerDiv}
            onChange={(event) => setTimebase(Number(event.target.value))}
            className="mt-1 w-full rounded-md border border-white/10 bg-slate-950 px-2 py-1.5 text-[11px] font-medium normal-case tracking-normal text-slate-100"
          >
            {TIMEBASE_OPTIONS_MS.map((ms) => (
              <option key={ms} value={ms}>
                {ms} ms/div
              </option>
            ))}
          </select>
        </label>
        <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-400">
          Voltage scale
          <select
            aria-label="Voltage scale"
            data-testid={`${testIdPrefix}-volts`}
            value={voltsPerDiv}
            onChange={(event) => setVoltsPerDiv(Number(event.target.value))}
            className="mt-1 w-full rounded-md border border-white/10 bg-slate-950 px-2 py-1.5 text-[11px] font-medium normal-case tracking-normal text-slate-100"
          >
            {VOLTAGE_SCALE_OPTIONS.map((volts) => (
              <option key={volts} value={volts}>
                {volts} V/div
              </option>
            ))}
          </select>
        </label>
      </div>

      <div
        data-testid={`${testIdPrefix}-waveform`}
        data-simulated="true"
        data-signal-id={signal.id}
        data-rpm={trace.effectiveRpm}
        data-fault-applied={trace.faultApplied ? 'true' : 'false'}
        className="rounded-xl border border-cyan-400/25 bg-[#03070d] p-2"
      >
        <div className="mb-1 flex flex-wrap items-center justify-between gap-1 text-[9px] font-mono text-cyan-200/80">
          <span>
            CH1 · {signal.shortLabel} · {timebaseMsPerDiv} ms/div · {voltsPerDiv} V/div
          </span>
          <span>{trace.active ? 'signal active' : 'no signal / flat'}</span>
        </div>
        <svg
          viewBox="0 0 560 200"
          className="h-44 w-full sm:h-52"
          role="img"
          aria-label={`Simulated ${signal.shortLabel} waveform`}
        >
          <rect x="0" y="0" width="560" height="200" fill="#02060c" />
          {gridLines.map((index) => (
            <line
              key={`h-${index}`}
              x1="0"
              y1={index * rowHeight}
              x2="560"
              y2={index * rowHeight}
              stroke="#123044"
              strokeWidth={index === 5 ? 1 : 0.5}
              strokeDasharray={index === 5 ? undefined : '3 4'}
            />
          ))}
          {gridLines.map((index) => (
            <line
              key={`v-${index}`}
              x1={index * colWidth}
              y1="0"
              x2={index * colWidth}
              y2="200"
              stroke="#123044"
              strokeWidth={index === 0 || index === 10 ? 1 : 0.5}
              strokeDasharray={index === 0 || index === 10 ? undefined : '3 4'}
            />
          ))}
          <path
            data-testid={`${testIdPrefix}-trace`}
            d={trace.path}
            fill="none"
            stroke="#facc15"
            strokeWidth="1.8"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </svg>
        <div className="mt-1 grid grid-cols-2 gap-1 text-[9px] sm:grid-cols-4">
          <div className="rounded border border-white/10 bg-slate-950/70 px-1.5 py-1">
            <div className="text-slate-500">Frequency (model)</div>
            <div className="font-mono text-slate-100" data-testid={`${testIdPrefix}-frequency`}>
              {trace.frequencyHz.toFixed(1)} Hz
            </div>
          </div>
          <div className="rounded border border-white/10 bg-slate-950/70 px-1.5 py-1">
            <div className="text-slate-500">Model voltage range</div>
            <div className="font-mono text-slate-100" data-testid={`${testIdPrefix}-voltage-range`}>
              {trace.minVolts.toFixed(2)}–{trace.maxVolts.toFixed(2)} V
            </div>
          </div>
          <div className="rounded border border-white/10 bg-slate-950/70 px-1.5 py-1">
            <div className="text-slate-500">Engine state / RPM</div>
            <div className="font-mono text-slate-100" data-testid={`${testIdPrefix}-rpm`}>
              {mappedKeyState.toUpperCase()} · {trace.effectiveRpm} rpm
            </div>
          </div>
          <div className="rounded border border-white/10 bg-slate-950/70 px-1.5 py-1">
            <div className="text-slate-500">Capture window</div>
            <div className="font-mono text-slate-100">{trace.totalWindowMs.toFixed(0)} ms</div>
          </div>
        </div>
        <p className="mt-1.5 text-[9px] leading-relaxed text-slate-400" data-testid={`${testIdPrefix}-note`}>
          {trace.faultApplied ? 'Simulated fault affects this signal: ' : ''}
          {trace.note}
        </p>
      </div>

      {!compact && (
        <p className="text-[9px] leading-relaxed text-slate-500">
          Selected 3D component: {selectedComponentId ?? 'none'}. When a sensor with a supported
          signal is selected in 3D, the oscilloscope switches to that channel automatically. No
          physical oscilloscope, ECU or OEM pinout is represented.
        </p>
      )}
    </div>
  );
};
