import React from 'react';
import { DIAGNOSTIC_SCENARIOS } from '../../diagnostics/simulationData';
import { WiringDiagramViewer } from './WiringDiagramViewer';
import {
  COROLLA_HARNESS_BRANCHES,
  COROLLA_HARNESS_CONNECTORS,
  COROLLA_HARNESS_DISCLAIMER,
  COROLLA_HARNESS_LEGEND,
  getCorollaHarnessBranch,
  getCorollaHarnessConnector,
  getHarnessBranchesForCircuit,
} from './corollaHarness';
import {
  Card,
  MetricCard,
  PanelHeading,
  RevealButton,
  SimulationBanner,
  type CorollaModePanelProps,
} from './corollaPageShared';
import { DiagnosticSystemPanel } from '../instrumentation/DiagnosticSystemPanel';
import {
  COROLLA_FAULT_LABELS,
  buildDiagnosticReport,
  clearSimulatedFaultId,
  getCorollaDiagnosticVehicle,
} from '../instrumentation/diagnosticSystem';
export const CorollaBrakesPanel: React.FC<CorollaModePanelProps> = ({
  lang,
  config,
  brakePct,
  onSetBrakePct,
  onRevealComponent,
}) => {
  const pressureBar = ((brakePct / 100) * 65).toFixed(1);
  const applyState =
    brakePct <= 0
      ? 'Brakes released'
      : config.abs === 'equipped' && brakePct >= 70
        ? 'ABS modulation simulated'
        : 'Hydraulic apply simulated';
  return (
    <div className="space-y-3">
      <PanelHeading
        title="Brakes"
        description="Compare front disc and rear drum locations and explore the educational brake-pressure simulation."
      />
      <SimulationBanner lang={lang} />
      <Card>
        <label htmlFor="corolla-brake-pedal" className="block text-[11px] font-semibold text-slate-300">
          Simulated brake pedal: <span className="text-rose-200">{brakePct}%</span>
        </label>
        <input
          id="corolla-brake-pedal"
          type="range"
          min={0}
          max={100}
          step={5}
          value={brakePct}
          onChange={(event) => onSetBrakePct(Number(event.target.value))}
          className="mt-1 w-full accent-rose-400"
        />
        <p className="mt-1 text-[10px] text-slate-500">
          Slider input drives an educational simulation; no measured hydraulic pressure is claimed.
        </p>
      </Card>
      <div className="grid grid-cols-2 gap-2">
        <MetricCard label="Simulated pressure" value={`${pressureBar} bar*`} tone="rose" />
        <MetricCard label="Apply state" value={applyState} tone={brakePct > 70 ? 'amber' : 'slate'} />
        <MetricCard
          label="ABS configuration"
          value={config.abs === 'equipped' ? 'Equipped' : config.abs === 'not_equipped' ? 'Not equipped' : 'Unknown'}
          tone={config.abs === 'unknown' ? 'amber' : config.abs === 'equipped' ? 'emerald' : 'slate'}
        />
        <MetricCard label="Front / rear" value="Disc / Drum" tone="slate" />
      </div>
      <p className="text-[10px] leading-relaxed text-amber-200/90">
        *Simulation-scale value only — not a manufacturer specification.
      </p>
      <Card>
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
          Configuration-gated ABS training
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
          {config.abs === 'unknown'
            ? 'ABS configuration is unknown, so ABS components stay hidden. Select ABS Equipment → Equipped in the left panel to reveal ABS training components.'
            : config.abs === 'not_equipped'
              ? 'ABS is not equipped in this configuration. The educational proportional valve is shown instead of an ABS ECU.'
              : 'ABS is equipped. The ABS ECU and wheel-speed sensor locations are available for training.'}
        </p>
      </Card>
      <div className="flex flex-wrap gap-1.5">
        <RevealButton onClick={() => onRevealComponent('cor_brk_front_disc', 'undercarriage')}>
          Reveal front disc brakes
        </RevealButton>
        <RevealButton onClick={() => onRevealComponent('cor_brk_rear_drum', 'undercarriage')}>
          Reveal rear drum brakes
        </RevealButton>
        {config.abs === 'equipped' && (
          <RevealButton onClick={() => onRevealComponent('cor_abs_ecu', 'engineBay')}>
            Reveal ABS ECU
          </RevealButton>
        )}
        {config.abs === 'not_equipped' && (
          <RevealButton onClick={() => onRevealComponent('cor_noabs_prop_valve', 'engineBay')}>
            Reveal proportional valve
          </RevealButton>
        )}
      </div>
      <p className="text-[10px] leading-relaxed text-slate-500">
        Brake component availability is controlled by the existing verified Corolla data gating. No
        brake torque or fluid specification is added here.
      </p>
    </div>
  );
};

export const CorollaSuspensionPanel: React.FC<CorollaModePanelProps> = ({
  lang,
  bouncePct,
  onSetBouncePct,
  onRevealComponent,
}) => {
  const motionState =
    bouncePct === 0 ? 'Neutral' : bouncePct < 50 ? 'Compression simulated' : 'Rebound simulated';
  return (
    <div className="space-y-3">
      <PanelHeading
        title="Suspension & Steering"
        description="Locate front MacPherson struts, the rear torsion beam and steering gear. Geometry is educational."
      />
      <SimulationBanner lang={lang} />
      <Card>
        <label htmlFor="corolla-susp-travel" className="block text-[11px] font-semibold text-slate-300">
          Simulated suspension travel: <span className="text-orange-200">{bouncePct}%</span>
        </label>
        <input
          id="corolla-susp-travel"
          type="range"
          min={0}
          max={100}
          step={5}
          value={bouncePct}
          onChange={(event) => onSetBouncePct(Number(event.target.value))}
          className="mt-1 w-full accent-orange-400"
        />
      </Card>
      <div className="grid grid-cols-2 gap-2">
        <MetricCard label="Motion state" value={motionState} tone="slate" />
        <MetricCard label="Front layout" value="MacPherson strut" tone="slate" />
        <MetricCard label="Rear layout" value="Torsion beam" tone="slate" />
        <MetricCard label="Steering" value="Rack & pinion" tone="slate" />
      </div>
      <div className="flex flex-wrap gap-1.5">
        <RevealButton onClick={() => onRevealComponent('cor_susp_front_strut', 'undercarriage')}>
          Reveal front strut
        </RevealButton>
        <RevealButton onClick={() => onRevealComponent('cor_susp_rear_beam', 'undercarriage')}>
          Reveal rear torsion beam
        </RevealButton>
        <RevealButton onClick={() => onRevealComponent('cor_steer_rack', 'undercarriage')}>
          Reveal steering rack
        </RevealButton>
      </div>
      <p className="text-[10px] leading-relaxed text-slate-500">
        Slider travel is an educational animation hint only. No alignment angles, fastener torques or
        spring rates are invented.
      </p>
    </div>
  );
};

export const CorollaUndercarriagePanel: React.FC<CorollaModePanelProps> = ({
  lang,
  selectedComponent,
  onRequestPreset,
  onRevealComponent,
}) => (
  <div className="space-y-3">
    <PanelHeading
      title="Undercarriage"
      description="Move beneath the sedan to review the educational floor, suspension, brakes, steering and exhaust layout."
    />
    <SimulationBanner lang={lang} />
    <Card>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => onRequestPreset('undercarriage')}
          className="rounded-md border border-blue-400/50 bg-blue-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-blue-100 hover:bg-blue-500/30"
        >
          View undercarriage camera
        </button>
        <button
          type="button"
          onClick={() => onRequestPreset('exterior')}
          className="rounded-md border border-white/10 bg-slate-950/70 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 hover:bg-white/[0.06]"
        >
          Return above vehicle
        </button>
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
        The camera looks upward from below the floor. Lift points and jacking procedures are not
        dimensioned or certified in this educational model.
      </p>
    </Card>
    <Card>
      <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
        Selected component
      </div>
      <p className="mt-1 text-[11px] text-slate-300">
        {selectedComponent
          ? selectedComponent.name
          : 'Select a suspension, brake, wheel or underbody component in 3D or the left panel.'}
      </p>
    </Card>
    <div className="flex flex-wrap gap-1.5">
      <RevealButton onClick={() => onRevealComponent('cor_susp_front_strut', 'undercarriage')}>
        Reveal front strut
      </RevealButton>
      <RevealButton onClick={() => onRevealComponent('cor_susp_rear_beam', 'undercarriage')}>
        Reveal rear beam
      </RevealButton>
      <RevealButton onClick={() => onRevealComponent('cor_steer_rack', 'undercarriage')}>
        Reveal steering rack
      </RevealButton>
      <RevealButton onClick={() => onRevealComponent('cor_brk_front_disc', 'undercarriage')}>
        Reveal front disc
      </RevealButton>
      <RevealButton onClick={() => onRevealComponent('cor_edu_wheels', 'undercarriage')}>
        Reveal wheels
      </RevealButton>
    </div>
    <Card>
      <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
        Educational underbody survey
      </div>
      <ul className="mt-2 space-y-1 text-[11px] leading-relaxed text-slate-300">
        <li>• Front: MacPherson struts, vented front disc brake locations, steering rack.</li>
        <li>• Rear: torsion beam axle and rear drum brake locations.</li>
        <li>• Center: exhaust routing, muffler and fuel-tank educational placeholder.</li>
        <li>• Jack / stand tool context is available in the bottom tool tray.</li>
      </ul>
    </Card>
  </div>
);

export const CorollaDiagnosticsPanel: React.FC<CorollaModePanelProps> = ({
  lang,
  config,
  simulation,
  keyState,
  fault,
  diagnosticFreezeFrame,
  onSetFault,
  onSetMode,
}) => {
  const report = buildDiagnosticReport({
    vehicle: 'corolla',
    vehicleInfo: getCorollaDiagnosticVehicle(config.transmission),
    fault,
    faultLabel: COROLLA_FAULT_LABELS[fault],
    keyState,
    freezeFrame: diagnosticFreezeFrame ?? null,
  });
  return (
    <div className="space-y-3">
      <PanelHeading
        title="Diagnostics"
        description="Simulated in-workshop diagnostic system plus the separate Corolla OBD-II workbench. No live ECU connection, physical scan tool or Appwrite persistence is claimed."
      />
      <SimulationBanner lang={lang} />
      <div className="grid grid-cols-2 gap-2">
        <MetricCard label="Workshop key state" value={simulation.engineStateLabel} tone="slate" />
        <MetricCard label="Workshop RPM (sim)" value={`${simulation.rpm}`} tone="cyan" />
        <MetricCard label="Battery (sim)" value={`${simulation.batteryV.toFixed(1)} V`} tone="amber" />
        <MetricCard label="MIL strategy" value="Simulated DTCs" tone="violet" />
      </div>
      <DiagnosticSystemPanel
        report={report}
        keyStateLabel={simulation.engineStateLabel}
        onClearFault={() => onSetFault(clearSimulatedFaultId('corolla') as 'none')}
        testIdPrefix="corolla-diag"
      />
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-white">OBD-II Diagnostic Workbench</div>
            <p className="mt-0.5 text-[10px] leading-relaxed text-slate-400">
              Guided diagnostic scenarios, DTC evidence, live-data and mode-06 simulation.
            </p>
          </div>
          <a
            href="/workshop/corolla-2004/diagnostics"
            className="rounded-md border border-cyan-400/50 bg-cyan-400/15 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-100 hover:bg-cyan-400/25"
          >
            Open diagnostics workbench
          </a>
        </div>
      </Card>
      <div className="space-y-2">
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
          Simulation scenarios
        </div>
        {DIAGNOSTIC_SCENARIOS.map((scenario) => (
          <a
            key={scenario.id}
            href={`/workshop/corolla-2004/diagnostics?scenario=${encodeURIComponent(scenario.id)}`}
            className="block rounded-lg border border-white/10 bg-slate-950/55 p-2.5 transition hover:border-cyan-400/40 hover:bg-cyan-400/[0.05]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-100">{scenario.title}</span>
              <span className="rounded bg-amber-400/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                {scenario.dtcCode}
              </span>
            </div>
            <div className="mt-1 text-[10px] text-slate-500">Scenario ID: {scenario.id}</div>
          </a>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => onSetMode('electrical')}
          className="rounded-md border border-white/10 bg-slate-950/70 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/[0.06]"
        >
          Review electrical simulation
        </button>
        <button
          type="button"
          onClick={() => onSetMode('wiring')}
          className="rounded-md border border-white/10 bg-slate-950/70 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/[0.06]"
        >
          Review verified wiring sources
        </button>
      </div>
    </div>
  );
};



export const CorollaWiringPanel: React.FC<CorollaModePanelProps> = ({
  lang,
  config,
  components,
  circuits,
  selectedId,
  activeCircuit,
  onSetCircuitId,
  onSelectComponent,
}) => {
  const circuitBranches = activeCircuit ? getHarnessBranchesForCircuit(activeCircuit.id) : [];
  const selectedBranch = getCorollaHarnessBranch(selectedId);
  const selectedConnector = getCorollaHarnessConnector(selectedId);
  return (
    <div className="space-y-3">
      <PanelHeading
        title="Wiring Mode"
        description="Verified EWD533U circuit folders synchronized with the routed educational engine harness. Selecting a circuit changes the source PDF and keeps the Corolla 3D workshop available."
      />
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/10 bg-white/[0.035] p-2.5">
        {circuits.map((circuit) => (
          <button
            key={circuit.id}
            type="button"
            aria-pressed={activeCircuit?.id === circuit.id}
            onClick={() => onSetCircuitId(circuit.id)}
            className={`rounded-md border px-2.5 py-1.5 text-[11px] font-semibold ${
              activeCircuit?.id === circuit.id
                ? 'border-blue-400 bg-blue-500/20 text-white'
                : 'border-white/10 bg-slate-950/70 text-slate-300 hover:bg-white/[0.06]'
            }`}
          >
            #{circuit.number} {lang === 'am' ? circuit.titleAm : circuit.titleEn}
          </button>
        ))}
      </div>
      {activeCircuit && (
        <Card>
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
            Harness branches synchronized to Circuit #{activeCircuit.number}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {circuitBranches.length === 0 && (
              <span className="text-[10px] text-slate-400">
                No routed harness branch is mapped to this circuit.
              </span>
            )}
            {circuitBranches.map((branch) => {
              const legend = COROLLA_HARNESS_LEGEND.find((item) => item.id === branch.legendId);
              return (
                <button
                  key={branch.id}
                  type="button"
                  aria-pressed={selectedId === branch.id}
                  onClick={() => onSelectComponent(branch.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[10px] font-semibold ${
                    selectedId === branch.id
                      ? 'border-amber-300/70 bg-amber-400/15 text-amber-50'
                      : 'border-white/10 bg-slate-950/70 text-slate-200 hover:bg-white/[0.06]'
                  }`}
                >
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: legend?.swatch ?? '#94a3b8' }}
                  />
                  {branch.shortName}
                </button>
              );
            })}
          </div>
          {(selectedBranch || selectedConnector) && (
            <div className="mt-2 space-y-1 rounded-lg border border-amber-400/25 bg-amber-400/[0.06] px-2.5 py-2 text-[10px] leading-relaxed text-amber-50">
              {selectedBranch && (
                <>
                  <div className="font-semibold">
                    {selectedBranch.name} · {selectedBranch.circuitGroup}
                  </div>
                  <div>{selectedBranch.purpose}</div>
                  <div>
                    {selectedBranch.source} → {selectedBranch.destination} · Related:{' '}
                    {selectedBranch.relatedComponent}
                  </div>
                  <div className="text-amber-200/80">{selectedBranch.routingNote}</div>
                  <div className="text-amber-200/80">{selectedBranch.sourceReference}</div>
                </>
              )}
              {selectedConnector && (
                <>
                  <div className="font-semibold">
                    {selectedConnector.name} · Branch {selectedConnector.branchId}
                  </div>
                  <div>{selectedConnector.locationNote}</div>
                  <div className="text-amber-200/80">{selectedConnector.sourceReference}</div>
                </>
              )}
            </div>
          )}
          <div className="mt-2 text-[10px] leading-relaxed text-slate-500">
            {COROLLA_HARNESS_DISCLAIMER}
          </div>
        </Card>
      )}
      <Card>
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
          Educational harness legend & selectable branches
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {COROLLA_HARNESS_LEGEND.map((item) => (
            <span
              key={item.id}
              className="inline-flex items-center gap-1 rounded border border-white/10 bg-slate-950/60 px-1.5 py-0.5 text-[9px] text-slate-300"
              title={item.note}
            >
              <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: item.swatch }} />
              {item.label}
            </span>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {COROLLA_HARNESS_BRANCHES.map((branch) => (
            <button
              key={branch.id}
              type="button"
              aria-pressed={selectedId === branch.id}
              onClick={() => onSelectComponent(branch.id)}
              title={branch.routingNote}
              className={`rounded border px-1.5 py-0.5 text-[10px] ${
                selectedId === branch.id
                  ? 'border-amber-300/70 bg-amber-400/15 text-amber-50'
                  : 'border-white/10 bg-slate-950/60 text-slate-300 hover:bg-white/10'
              }`}
            >
              {branch.shortName}
            </button>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {COROLLA_HARNESS_CONNECTORS.map((connector) => (
            <button
              key={connector.id}
              type="button"
              aria-pressed={selectedId === connector.id}
              onClick={() => onSelectComponent(connector.id)}
              title={connector.locationNote}
              className={`rounded border px-1.5 py-0.5 text-[10px] ${
                selectedId === connector.id
                  ? 'border-cyan-300/70 bg-cyan-400/15 text-cyan-50'
                  : 'border-white/10 bg-slate-950/60 text-slate-300 hover:bg-white/10'
              }`}
            >
              {connector.shortName}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
          Colors and routing are educational conventions only — not OEM wire colors, connector IDs or harness dimensions.
        </p>
      </Card>
      <WiringDiagramViewer
        activeCircuit={activeCircuit}
        config={config}
        components={components}
        selectedComponentId={selectedId}
        onSelectComponent={onSelectComponent}
        onSelectCircuit={onSetCircuitId}
      />
    </div>
  );
};
