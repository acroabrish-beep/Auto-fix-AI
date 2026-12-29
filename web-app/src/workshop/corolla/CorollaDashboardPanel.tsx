import React, { useMemo } from 'react';
import type { CorollaModePanelProps } from './corollaPageShared';
import { PanelHeading, SimulationBanner, Card, KeyStateControls } from './corollaPageShared';
import {
  COROLLA_DASHBOARD_CONFIG,
  computeDashboardState,
} from '../instrumentation/dashboardModel';
import { DashboardCluster } from '../instrumentation/DashboardCluster';
import { EngineAudioControls } from '../instrumentation/EngineAudioControls';
import { OscilloscopePanel } from '../instrumentation/OscilloscopePanel';
import { COROLLA_FAULT_LABELS } from '../instrumentation/diagnosticSystem';
import { getCorollaSensorDetails } from './corollaSensors';
import { getCorollaHarnessBranch } from './corollaHarness';

/** Compact key/interlock/throttle controls shared by dashboard and scope modes. */
const CorollaSimulationControls: React.FC<CorollaModePanelProps> = (props) => {
  const {
    config,
    gear,
    clutchPressed,
    onSetClutchPressed,
    throttlePct,
    onSetThrottlePct,
    onKeyOff,
    onKeyOn,
    onKeyStart,
    onEngineStop,
    onResetSimulation,
  } = props;
  return (
    <Card>
      <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
        Engine state controls (simulated)
      </div>
      <div className="mt-2">
        <KeyStateControls
          keyState={props.keyState}
          onKeyOff={onKeyOff}
          onKeyOn={onKeyOn}
          onKeyStart={onKeyStart}
          onEngineStop={onEngineStop}
          onResetSimulation={onResetSimulation}
        />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {config.transmission === 'C59' ? (
          <button
            type="button"
            onClick={() => onSetClutchPressed(!clutchPressed)}
            className={`rounded-md border px-2.5 py-1.5 text-[11px] font-semibold ${
              clutchPressed
                ? 'border-emerald-400/50 bg-emerald-400/15 text-emerald-100'
                : 'border-white/10 bg-slate-950/70 text-slate-300 hover:bg-white/[0.06]'
            }`}
          >
            {clutchPressed
              ? 'Clutch pedal PRESSED (held)'
              : 'Clutch pedal released — press to hold'}
          </button>
        ) : (
          <span className="text-[10px] text-slate-400">
            A245E selector: {gear} — Key START requires P or N.
          </span>
        )}
        <span className="text-[10px] text-slate-500">Simulated key state: {props.keyState}</span>
      </div>
      <label className="mt-2 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
        Simulated throttle <span className="font-mono text-slate-200">{throttlePct}%</span>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={throttlePct}
          aria-label="Simulated throttle"
          onChange={(event) => onSetThrottlePct(Number(event.target.value))}
          className="mt-1 w-full accent-cyan-400"
        />
      </label>
    </Card>
  );
};

/**
 * Corolla instrument cluster panel. Displays the shared stable gauge cluster
 * driven by the authoritative Corolla simulation snapshot plus the simulated
 * engine-audio controls.
 */
export const CorollaDashboardPanel: React.FC<CorollaModePanelProps> = (props) => {
  const { lang, simulation, keyState, fault, audio } = props;
  const computedFallback = useMemo(
    () =>
      computeDashboardState({
        config: COROLLA_DASHBOARD_CONFIG,
        keyState,
        rpm: simulation.rpm,
        throttlePct: simulation.throttlePct,
        coolantC: simulation.coolantC,
        batteryV: simulation.batteryV,
        oilPressureKpa: simulation.oilPressureKpa,
        fuelPct: 58,
        batteryWarning: fault === 'weak_battery',
        checkEngine: fault === 'none' ? false : keyState !== 'off',
        starterEngaged: simulation.starterEngaged,
        faultLabel: fault === 'none' ? undefined : COROLLA_FAULT_LABELS[fault],
      }),
    [keyState, simulation, fault],
  );
  const dashboardState = props.dashboardState ?? computedFallback;

  return (
    <div className="space-y-3">
      <PanelHeading
        title="Dashboard & Engine Sound"
        description="Stable instrument cluster fixed in the workshop UI — only needles, lamps and readings animate from the simulation state."
      />
      <SimulationBanner lang={lang} />
      <DashboardCluster
        state={dashboardState}
        testIdPrefix="corolla-dashboard"
        notice="Gauges, warning lamps and fuel indication are educational simulation outputs — not OEM gauge calibrations or live measurements."
      />
      {audio ? (
        <Card>
          <EngineAudioControls
            audio={audio}
            rpm={dashboardState.rpm}
            keyStateLabel={dashboardState.engineStateLabel}
            testIdPrefix="corolla-audio"
          />
        </Card>
      ) : (
        <Card>
          <p className="text-[10px] leading-relaxed text-slate-400">
            Engine sound controls appear here once the workshop audio layer is connected.
          </p>
        </Card>
      )}
      <CorollaSimulationControls {...props} />
    </div>
  );
};

/**
 * Corolla oscilloscope panel. Channel selection is synchronised with the
 * selected 3D sensor and signals react to RPM, throttle, coolant and faults.
 */
export const CorollaOscilloscopePanel: React.FC<CorollaModePanelProps> = (props) => {
  const {
    lang,
    simulation,
    keyState,
    fault,
    selectedId,
    selectedComponent,
    onSelectComponent,
    onFocusComponent,
  } = props;
  const sensor = getCorollaSensorDetails(selectedId);
  const harness = sensor ? getCorollaHarnessBranch(sensor.harnessBranchId) : undefined;
  return (
    <div className="space-y-3">
      <PanelHeading
        title="Oscilloscope & Sensor Signals"
        description="Live simulated waveform that follows the selected 3D sensor and reacts to RPM, throttle, coolant and injected faults."
      />
      <SimulationBanner lang={lang} />
      <CorollaSimulationControls {...props} />
      <OscilloscopePanel
        vehicle="corolla"
        keyState={keyState}
        rpm={simulation.rpm}
        throttlePct={simulation.throttlePct}
        coolantC={simulation.coolantC}
        fault={fault}
        selectedComponentId={selectedId}
        onSelectComponent={onSelectComponent}
        onFocusComponent={onFocusComponent ?? onSelectComponent}
        testIdPrefix="corolla-scope"
      />
      {sensor && (
        <div className="space-y-1.5 rounded-xl border border-cyan-400/25 bg-cyan-400/[0.06] p-2.5 text-[10px] leading-relaxed text-slate-200">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-cyan-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-cyan-100">
              {sensor.code}
            </span>
            <span className="text-[10px] font-semibold text-white">
              {selectedComponent?.name ?? sensor.name}
            </span>
            <span className="rounded border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-semibold text-amber-100">
              {sensor.locationAccuracy}
            </span>
          </div>
          <p>
            <span className="font-semibold text-white">Function:</span> {sensor.functionEn}
          </p>
          <p>
            <span className="font-semibold text-white">3D location:</span> {sensor.locationEn}
          </p>
          <p>
            <span className="font-semibold text-white">Signal model:</span> {sensor.signal}
          </p>
          <p>
            <span className="font-semibold text-white">Fault behaviour:</span>{' '}
            {sensor.failureSymptoms.join('; ')}. {sensor.ecuPurpose}
          </p>
          <p>
            <span className="font-semibold text-white">Circuit / harness branch:</span>{' '}
            {harness ? `${harness.shortName} — ${harness.circuitName}` : sensor.harnessBranchId} ·{' '}
            {sensor.circuits.map((id) => `Circuit ${id.replace('circuit_', '#')}`).join(', ')}
          </p>
        </div>
      )}
      {!sensor && (
        <p className="text-[9px] leading-relaxed text-slate-500">
          Selected 3D component: {selectedComponent?.name ?? 'none'}. Select a Corolla sensor in the
          component list or in 3D to synchronise its channel, wiring branch and harness view. EWD533U
          circuit references are verified topology only; waveforms here are educational simulations.
        </p>
      )}
    </div>
  );
};
