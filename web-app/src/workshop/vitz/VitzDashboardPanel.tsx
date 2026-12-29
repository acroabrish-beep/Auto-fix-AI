import React from 'react';
import { KEY_STATE_LABELS, type WorkshopPartId } from '../workshopData';
import type { KeyState } from '../../lab/engine/circuit';
import type { VitzFaultId } from './vitzData';
import type { DashboardState } from '../instrumentation/dashboardModel';
import { DashboardCluster } from '../instrumentation/DashboardCluster';
import { EngineAudioControls } from '../instrumentation/EngineAudioControls';
import { OscilloscopePanel } from '../instrumentation/OscilloscopePanel';
import type { UseEngineAudioResult } from '../useEngineAudio';
import {
  VITZ_SENSOR_DETAILS,
  getVitzFaultBehaviorForSensor,
  getVitzSensorDetails,
} from './vitzSensors';
import { getScopeSignalForComponent } from '../instrumentation/oscilloscopeModel';

const PanelHeading: React.FC<{ title: string; description: string }> = ({ title, description }) => (
  <div>
    <h2 className="text-xs font-bold uppercase tracking-widest text-slate-300">{title}</h2>
    <p className="mt-1 text-[10px] leading-relaxed text-slate-500">{description}</p>
  </div>
);

const SimulationBanner: React.FC = () => (
  <p className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-2 py-1.5 text-[9px] leading-relaxed text-amber-100">
    SIMULATED DATA — educational Vitz XP130 model. Not live vehicle measurements, not OEM
    calibration and not real OBD-II data.
  </p>
);

export interface VitzKeyControlsProps {
  keyState: KeyState;
  onSelectKey: (state: KeyState) => void;
  throttlePct: number;
  onSetThrottlePct: (value: number) => void;
}

/** Compact Vitz key-state and throttle controls shared by dashboard and scope panels. */
const VitzKeyControls: React.FC<VitzKeyControlsProps> = ({
  keyState,
  onSelectKey,
  throttlePct,
  onSetThrottlePct,
}) => (
  <div className="rounded-xl border border-white/10 bg-[#070d14] p-2.5">
    <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500">
      Engine state controls (simulated)
    </div>
    <div className="mt-1.5 grid grid-cols-4 gap-1">
      {(['off', 'acc', 'cranking', 'running'] as KeyState[]).map((state) => (
        <button
          key={state}
          type="button"
          data-testid={`vitz-key-${state}`}
          aria-pressed={keyState === state}
          onClick={() => onSelectKey(state)}
          className={`rounded-lg border px-1 py-2 text-[9px] font-bold ${
            keyState === state
              ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
              : 'border-white/10 bg-white/5 text-slate-400 hover:bg-white/10'
          }`}
        >
          {KEY_STATE_LABELS[state]}
        </button>
      ))}
    </div>
    <label className="mt-2 block text-[9px] font-bold uppercase tracking-wider text-slate-400">
      Throttle <span className="font-mono text-slate-200">{throttlePct}%</span>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={throttlePct}
        aria-label="Vitz simulated throttle"
        data-testid="vitz-throttle"
        onChange={(event) => onSetThrottlePct(Number(event.target.value))}
        className="mt-1 w-full accent-cyan-400"
      />
    </label>
    <p className="mt-1 text-[9px] leading-relaxed text-slate-500">
      ACC maps to IGNITION ON in the stable cluster. Cranking holds the simulated starter for about
      0.85 s before the engine starts or stalls.
    </p>
  </div>
);

export interface VitzDashboardPanelProps extends VitzKeyControlsProps {
  dashboardState: DashboardState;
  audio: UseEngineAudioResult;
}

/** Full Vitz instrument-cluster panel with stable gauges, lamps and sound controls. */
export const VitzDashboardPanel: React.FC<VitzDashboardPanelProps> = ({
  dashboardState,
  audio,
  keyState,
  onSelectKey,
  throttlePct,
  onSetThrottlePct,
}) => (
  <div className="space-y-3">
    <PanelHeading
      title="Dashboard & Engine Sound"
      description="Stable instrument cluster fixed in the workshop UI — only needles, lamps and readings animate from the Vitz simulation state."
    />
    <SimulationBanner />
    <DashboardCluster
      state={dashboardState}
      testIdPrefix="vitz-dashboard"
      notice="Gauges, warning lamps and fuel indication are educational simulation outputs — not OEM gauge calibrations or live measurements."
    />
    <div className="rounded-xl border border-white/10 bg-[#070d14] p-2.5 text-[10px] leading-relaxed text-slate-400">
      <span className="font-semibold text-slate-200">State sync:</span>{' '}
      {dashboardState.engineStateLabel} · {dashboardState.rpmText} · battery{' '}
      {dashboardState.batteryText} · coolant {dashboardState.coolantText}. Vitz key states are
      mapped as ACC → IGNITION ON; if the key is RUNNING but the simulated engine cannot run, the
      cluster reports STALLED.
    </div>
    <EngineAudioControls
      audio={audio}
      rpm={dashboardState.rpm}
      keyStateLabel={dashboardState.engineStateLabel}
      testIdPrefix="vitz-audio"
    />
    <VitzKeyControls
      keyState={keyState}
      onSelectKey={onSelectKey}
      throttlePct={throttlePct}
      onSetThrottlePct={onSetThrottlePct}
    />
  </div>
);

export interface VitzOscilloscopePanelProps extends VitzKeyControlsProps {
  keyState: KeyState;
  rpm: number;
  throttlePct: number;
  coolantC: number;
  fault: VitzFaultId;
  selectedPart: WorkshopPartId | null;
  onSelectPart: (partId: WorkshopPartId) => void;
  onFocusPart: (partId: WorkshopPartId) => void;
  onShowHarness: () => void;
  onOpenSensors: () => void;
}

/** Interactive simulated oscilloscope synchronised with the selected Vitz 3D part. */
export const VitzOscilloscopePanel: React.FC<VitzOscilloscopePanelProps> = ({
  keyState,
  rpm,
  throttlePct,
  coolantC,
  fault,
  selectedPart,
  onSelectPart,
  onFocusPart,
  onShowHarness,
  onOpenSensors,
  onSelectKey,
  onSetThrottlePct,
}) => {
  const sensor = getVitzSensorDetails(selectedPart);
  const linkedSignal = getScopeSignalForComponent('vitz', selectedPart);
  return (
    <div className="space-y-3">
      <PanelHeading
        title="Oscilloscope & Sensor Signals"
        description="Live simulated waveform that follows the selected 3D sensor and reacts to RPM, throttle, coolant and injected faults."
      />
      <SimulationBanner />
      <VitzKeyControls
        keyState={keyState}
        onSelectKey={onSelectKey}
        throttlePct={throttlePct}
        onSetThrottlePct={onSetThrottlePct}
      />
      <OscilloscopePanel
        vehicle="vitz"
        keyState={keyState}
        rpm={rpm}
        throttlePct={throttlePct}
        coolantC={coolantC}
        fault={fault}
        selectedComponentId={selectedPart}
        onSelectComponent={(componentId) => onSelectPart(componentId as WorkshopPartId)}
        onFocusComponent={(componentId) => onFocusPart(componentId as WorkshopPartId)}
        testIdPrefix="vitz-scope"
      />
      {sensor ? (
        <div
          className="space-y-1.5 rounded-xl border border-cyan-400/25 bg-cyan-400/[0.06] p-2.5 text-[10px] leading-relaxed text-slate-200"
          data-testid="vitz-scope-sensor-sync"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-cyan-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-cyan-100">
              {sensor.code}
            </span>
            <span className="text-[10px] font-semibold text-white">{sensor.name}</span>
            <span className="rounded border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-semibold text-amber-100">
              {sensor.locationAccuracy}
            </span>
          </div>
          <p>
            <span className="font-semibold text-white">Channel:</span>{' '}
            {linkedSignal ? `${linkedSignal.label} (${linkedSignal.id})` : sensor.signalId}
          </p>
          <p>
            <span className="font-semibold text-white">Function:</span> {sensor.functionEn}
          </p>
          <p>
            <span className="font-semibold text-white">3D location:</span> {sensor.locationEn}
          </p>
          <p>
            <span className="font-semibold text-white">Signal model:</span> {sensor.signalModel}
          </p>
          <p>
            <span className="font-semibold text-white">Circuit / harness branch:</span>{' '}
            {sensor.circuitLabel} · part <code>{sensor.harnessPart}</code>
          </p>
          <p>
            <span className="font-semibold text-white">Fault behaviour:</span>{' '}
            {getVitzFaultBehaviorForSensor(sensor, fault)}
          </p>
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => onFocusPart(sensor.id)}
              className="rounded border border-cyan-400/40 bg-cyan-400/10 px-1.5 py-0.5 text-[9px] font-semibold text-cyan-100 hover:bg-cyan-400/20"
            >
              Focus sensor in 3D
            </button>
            <button
              type="button"
              onClick={onShowHarness}
              className="rounded border border-white/15 bg-slate-950/70 px-1.5 py-0.5 text-[9px] font-semibold text-slate-200 hover:bg-white/10"
            >
              Show harness (wire view)
            </button>
            <button
              type="button"
              onClick={onOpenSensors}
              className="rounded border border-white/15 bg-slate-950/70 px-1.5 py-0.5 text-[9px] font-semibold text-slate-200 hover:bg-white/10"
            >
              Open sensor details
            </button>
          </div>
          <p className="text-[9px] text-slate-400">{sensor.harnessNote}</p>
        </div>
      ) : (
        <p className="text-[9px] leading-relaxed text-slate-500" data-testid="vitz-scope-no-sensor">
          Selected 3D component is not mapped to a simulated sensor channel. Choose a sensor from
          the list below or select one in 3D to synchronise the scope channel and harness view.
        </p>
      )}
    </div>
  );
};

export interface VitzSensorsPanelProps {
  selectedPart: WorkshopPartId | null;
  fault: VitzFaultId;
  keyState: KeyState;
  onSelectPart: (partId: WorkshopPartId) => void;
  onFocusPart: (partId: WorkshopPartId) => void;
  onShowHarness: () => void;
  onOpenScope: () => void;
}

/** Selectable Vitz sensors with 3D location, function, harness and fault behaviour. */
export const VitzSensorsPanel: React.FC<VitzSensorsPanelProps> = ({
  selectedPart,
  fault,
  keyState,
  onSelectPart,
  onFocusPart,
  onShowHarness,
  onOpenScope,
}) => {
  const sensor = getVitzSensorDetails(selectedPart);
  return (
    <div className="space-y-3">
      <PanelHeading
        title="Sensors & Harness Branch"
        description="Selectable simulated sensors mapped onto existing 3D engine-bay parts. Each entry shows its function, circuit/harness branch, signal model and fault behaviour, and stays synchronised with the 3D selection and oscilloscope."
      />
      <SimulationBanner />
      <div className="space-y-1.5" data-testid="vitz-sensor-list">
        {VITZ_SENSOR_DETAILS.map((entry) => {
          const active = entry.id === selectedPart;
          return (
            <div
              key={entry.id}
              className={`flex items-center gap-1.5 rounded-lg border p-1.5 ${
                active
                  ? 'border-cyan-400/50 bg-cyan-400/10'
                  : 'border-white/10 bg-slate-950/50'
              }`}
            >
              <button
                type="button"
                aria-pressed={active}
                data-testid={`vitz-sensor-${entry.id}`}
                onClick={() => onSelectPart(entry.id)}
                className="min-w-0 flex-1 text-left"
              >
                <span className="flex items-center gap-1.5">
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9px] font-bold text-cyan-200">
                    {entry.code}
                  </span>
                  <span className="truncate text-[10px] font-semibold text-slate-100">
                    {entry.name}
                  </span>
                </span>
                <span className="mt-0.5 block truncate text-[9px] text-slate-500">
                  3D part: {entry.id} · {entry.circuitLabel}
                </span>
              </button>
              <button
                type="button"
                aria-label={`Focus ${entry.code} in 3D`}
                onClick={() => onFocusPart(entry.id)}
                className="rounded border border-white/10 bg-slate-950/70 px-1.5 py-1 text-[9px] font-semibold text-slate-200 hover:bg-white/10"
              >
                Focus
              </button>
            </div>
          );
        })}
      </div>
      {sensor ? (
        <div
          className="space-y-1.5 rounded-xl border border-cyan-400/25 bg-cyan-400/[0.06] p-2.5 text-[10px] leading-relaxed text-slate-200"
          data-testid="vitz-sensor-detail"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-cyan-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-cyan-100">
              {sensor.code}
            </span>
            <span className="text-[10px] font-semibold text-white">{sensor.name}</span>
            <span className="rounded border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-semibold text-amber-100">
              {sensor.locationAccuracy}
            </span>
          </div>
          <p>
            <span className="font-semibold text-white">System:</span> {sensor.system}
          </p>
          <p>
            <span className="font-semibold text-white">Function:</span> {sensor.functionEn}
          </p>
          <p>
            <span className="font-semibold text-white">3D location:</span> {sensor.locationEn}
          </p>
          <p>
            <span className="font-semibold text-white">Circuit / harness branch:</span>{' '}
            {sensor.circuitLabel} · 3D harness part <code>{sensor.harnessPart}</code>
          </p>
          <p>
            <span className="font-semibold text-white">Signal model:</span> {sensor.signalModel} ·
            scope channel <code>{sensor.signalId}</code>
          </p>
          <p>
            <span className="font-semibold text-white">Fault behaviour:</span>{' '}
            {getVitzFaultBehaviorForSensor(sensor, fault)}
          </p>
          <p>
            <span className="font-semibold text-white">Testing method:</span> {sensor.testingMethod}
          </p>
          <p className="text-[9px] text-slate-400">{sensor.harnessNote}</p>
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => onFocusPart(sensor.id)}
              className="rounded border border-cyan-400/40 bg-cyan-400/10 px-1.5 py-0.5 text-[9px] font-semibold text-cyan-100 hover:bg-cyan-400/20"
            >
              Focus in 3D
            </button>
            <button
              type="button"
              onClick={onShowHarness}
              className="rounded border border-white/15 bg-slate-950/70 px-1.5 py-0.5 text-[9px] font-semibold text-slate-200 hover:bg-white/10"
            >
              Show harness (wire view)
            </button>
            <button
              type="button"
              onClick={onOpenScope}
              className="rounded border border-white/15 bg-slate-950/70 px-1.5 py-0.5 text-[9px] font-semibold text-slate-200 hover:bg-white/10"
            >
              Open in oscilloscope
            </button>
          </div>
        </div>
      ) : (
        <p className="text-[10px] leading-relaxed text-slate-500" data-testid="vitz-sensor-detail-empty">
          Current key state: {keyState}. Select a sensor above or a mapped 3D part (crankshaft, valve
          cover, thermostat housing, air filter box, throttle body, spark plug, intake manifold or
          alternator B+). Wiring routes are educational approximations shown by the 3D wire-flow
          harness view.
        </p>
      )}
    </div>
  );
};
