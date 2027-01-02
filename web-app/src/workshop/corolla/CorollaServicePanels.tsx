import React from 'react';
import {
  COROLLA_AUTOMATIC_GEARS,
  COROLLA_DRIVE_RATIO_NOTE,
  COROLLA_MANUAL_GEARS,
  COROLLA_SIMULATION_FAULT_OPTIONS,
  COROLLA_TEST_POINTS,
  measureCorollaResistance,
  type CorollaGear,
  type CorollaSimulationFault,
  type CorollaTestPointId,
} from './corollaSimulation';
import {
  Card,
  KeyStateControls,
  LessonFact,
  MetricCard,
  PanelHeading,
  RevealButton,
  SimulationBanner,
  getCorollaPanelTopics,
  type CorollaModePanelProps,
} from './corollaPageShared';

export const CorollaEnginePanel: React.FC<CorollaModePanelProps> = ({
  lang,
  t,
  config,
  simulation,
  keyState,
  fault,
  gear,
  clutchPressed,
  drivingEnabled,
  startConditions,
  startFeedback,
  shiftFeedback,
  throttlePct,
  onKeyOff,
  onKeyOn,
  onKeyStart,
  onEngineStop,
  onResetSimulation,
  onSetFault,
  onSetGear,
  onSetClutchPressed,
  onSetDrivingEnabled,
  onSetThrottlePct,
  onRevealComponent,
  onRequestViewMode,
  onOpenWiringHarness,
}) => {
  const topics = getCorollaPanelTopics();
  const gearOptions: readonly CorollaGear[] =
    config.transmission === 'C59' ? COROLLA_MANUAL_GEARS : COROLLA_AUTOMATIC_GEARS;
  return (
    <div className="space-y-3">
      <PanelHeading
        title="Engine Service — 1ZZ-FE"
        description="Complete the simulated start sequence, inject faults, operate the C59/A245E drivetrain and observe the animated engine. Values are deterministic educational simulation only."
      />
      <SimulationBanner lang={lang} />
      <Card>
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Ignition key</div>
        <div className="mt-2">
          <KeyStateControls
            keyState={keyState}
            onKeyOff={onKeyOff}
            onKeyOn={onKeyOn}
            onKeyStart={onKeyStart}
            onEngineStop={onEngineStop}
            onResetSimulation={onResetSimulation}
          />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-cyan-100">
            {simulation.engineStateLabel}
          </span>
          <span className="text-[10px] text-slate-400">
            Starter: {simulation.starterEngaged ? 'ENGAGED' : 'disengaged'} · Fault:{' '}
            {COROLLA_SIMULATION_FAULT_OPTIONS.find((item) => item.id === fault)?.label ?? fault}
          </span>
        </div>
        <div
          role={keyState === 'stalled' ? 'alert' : 'status'}
          className={`mt-2 rounded-lg border px-2.5 py-2 text-[11px] leading-relaxed ${
            keyState === 'stalled'
              ? 'border-rose-400/35 bg-rose-400/10 text-rose-100'
              : 'border-white/10 bg-slate-950/55 text-slate-300'
          }`}
        >
          {startFeedback || 'Press Key ON, prepare the interlock and press Key START.'}
        </div>
      </Card>

      <Card>
        <label htmlFor="corolla-fault-select" className="block text-[10px] font-bold uppercase tracking-widest text-slate-500">
          Simulated fault injection
        </label>
        <select
          id="corolla-fault-select"
          value={fault}
          onChange={(event) => onSetFault(event.target.value as CorollaSimulationFault)}
          className="mt-1.5 w-full rounded-md border border-white/10 bg-slate-950 px-2.5 py-1.5 text-[11px] text-slate-100"
        >
          {COROLLA_SIMULATION_FAULT_OPTIONS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
        <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
          {COROLLA_SIMULATION_FAULT_OPTIONS.find((item) => item.id === fault)?.summary}
        </p>
        <div className="mt-2.5 space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
            Start readiness checklist
          </div>
          {startConditions.map((condition) => (
            <div
              key={condition.id}
              className={`rounded-md border px-2 py-1 text-[10px] leading-snug ${
                condition.satisfied
                  ? 'border-emerald-400/25 bg-emerald-400/[0.07] text-emerald-100'
                  : 'border-rose-400/25 bg-rose-400/[0.07] text-rose-100'
              }`}
            >
              <span className="font-semibold">
                {condition.satisfied ? '✓' : '✗'} {condition.label}:
              </span>{' '}
              {condition.detail}
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
          Throttle, clutch & {config.transmission} gear gate
        </div>
        <label htmlFor="corolla-engine-throttle" className="mt-2 block text-[11px] font-semibold text-slate-300">
          Simulated throttle: <span className="text-cyan-200">{throttlePct}%</span>
        </label>
        <input
          id="corolla-engine-throttle"
          type="range"
          min={0}
          max={100}
          step={5}
          value={throttlePct}
          onChange={(event) => onSetThrottlePct(Number(event.target.value))}
          className="mt-1 w-full accent-cyan-400"
        />
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[10px] font-semibold text-slate-400">
            {config.transmission === 'C59' ? 'C59 gate' : 'A245E gate'}
          </span>
          {gearOptions.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={gear === option}
              onClick={() => onSetGear(option)}
              className={`min-w-[32px] rounded-md border px-2 py-1 text-[10px] font-bold ${
                gear === option
                  ? 'border-cyan-400/60 bg-cyan-400/20 text-cyan-50'
                  : 'border-white/10 bg-slate-950/70 text-slate-300 hover:bg-white/[0.06]'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
        {config.transmission === 'C59' && (
          <button
            type="button"
            aria-pressed={clutchPressed}
            onClick={() => onSetClutchPressed(!clutchPressed)}
            className={`mt-2 w-full rounded-md border px-2.5 py-1.5 text-[11px] font-semibold ${
              clutchPressed
                ? 'border-orange-400/60 bg-orange-500/20 text-orange-100'
                : 'border-white/10 bg-slate-950/70 text-slate-200 hover:bg-white/[0.06]'
            }`}
          >
            {clutchPressed ? 'Clutch pedal PRESSED (held)' : 'Clutch pedal released — press to hold'}
          </button>
        )}
        {config.transmission === 'A245E' && (
          <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
            A245E uses a gated automatic selector (P/R/N/D/2/L). Starter interlock requires P or N; no clutch pedal workflow.
          </p>
        )}
        <label className="mt-2 flex items-center gap-2 text-[11px] font-semibold text-slate-300">
          <input
            type="checkbox"
            checked={drivingEnabled}
            onChange={(event) => onSetDrivingEnabled(event.target.checked)}
            className="accent-cyan-400"
          />
          Enable driving simulation (speed rises only when running, in gear, C59 clutch released, throttle applied)
        </label>
        <div role="status" className="mt-2 rounded-lg border border-white/10 bg-slate-950/55 px-2.5 py-2 text-[10px] leading-relaxed text-slate-300">
          {shiftFeedback || 'Gear and clutch feedback will appear here.'}
        </div>
        <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">{COROLLA_DRIVE_RATIO_NOTE}</p>
      </Card>

      <div className="grid grid-cols-2 gap-2">
        <MetricCard label="Engine state" value={simulation.engineStateLabel} tone={keyState === 'running' ? 'emerald' : keyState === 'stalled' ? 'rose' : 'cyan'} />
        <MetricCard label="RPM" value={`${simulation.rpm}`} tone="cyan" />
        <MetricCard label="Vehicle speed" value={`${simulation.speedKph.toFixed(1)} km/h`} tone="slate" />
        <MetricCard label="Gear" value={`${gear}${clutchPressed ? ' · clutch' : ''}`} tone="violet" />
        <MetricCard label="Coolant temp" value={`${simulation.coolantC.toFixed(1)} °C`} tone="amber" />
        <MetricCard label="Oil pressure" value={`${simulation.oilPressureKpa} kPa`} tone="emerald" />
        <MetricCard label="Battery" value={`${simulation.batteryV.toFixed(1)} V`} tone="cyan" />
        <MetricCard label="Alternator" value={`${simulation.alternatorA} A`} tone="violet" />
      </div>

      <Card>
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">3D view shortcuts</div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <button type="button" onClick={() => onRequestViewMode('cutaway')} className="rounded-md border border-cyan-400/35 bg-cyan-400/10 px-2 py-1 text-[10px] font-semibold text-cyan-100">
            Cutaway
          </button>
          <button type="button" onClick={() => onRequestViewMode('engineInternal')} className="rounded-md border border-cyan-400/35 bg-cyan-400/10 px-2 py-1 text-[10px] font-semibold text-cyan-100">
            Internal mechanism
          </button>
          <button type="button" onClick={() => onRequestViewMode('xray')} className="rounded-md border border-cyan-400/35 bg-cyan-400/10 px-2 py-1 text-[10px] font-semibold text-cyan-100">
            X-ray
          </button>
          <button type="button" onClick={onOpenWiringHarness} className="rounded-md border border-amber-400/40 bg-amber-400/10 px-2 py-1 text-[10px] font-semibold text-amber-100">
            Wiring Harness View
          </button>
          <button type="button" onClick={() => onRequestViewMode('normal')} className="rounded-md border border-white/10 bg-slate-950/70 px-2 py-1 text-[10px] font-semibold text-slate-300">
            Normal view
          </button>
        </div>
        <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">
          Internal mechanism, cutaway and exploded geometry are educational approximations — not OEM CAD.
        </p>
      </Card>

      <div className="flex flex-wrap gap-1.5">
        <RevealButton onClick={() => onRevealComponent('cor_eng_1zzfe', 'engineBay')}>
          Reveal engine assembly
        </RevealButton>
        <RevealButton onClick={() => onRevealComponent('cor_sensor_ckp', 'engineBay')}>
          CKP sensor
        </RevealButton>
        <RevealButton onClick={() => onRevealComponent('cor_sensor_cmp', 'engineBay')}>
          CMP sensor
        </RevealButton>
        <RevealButton onClick={() => onRevealComponent('cor_sensor_ect', 'engineBay')}>
          ECT sensor
        </RevealButton>
        <RevealButton onClick={() => onRevealComponent('cor_sensor_maf', 'engineBay')}>
          MAF sensor
        </RevealButton>
        <RevealButton onClick={() => onRevealComponent('cor_sensor_tps', 'engineBay')}>
          TPS sensor
        </RevealButton>
        <RevealButton onClick={() => onRevealComponent('cor_sensor_knock', 'engineBay')}>
          Knock sensor
        </RevealButton>
        <RevealButton onClick={() => onRevealComponent('cor_sensor_o2_up', 'engineBay')}>
          Upstream O2
        </RevealButton>
        <RevealButton onClick={() => onRevealComponent('cor_sensor_o2_down', 'undercarriage')}>
          Downstream O2
        </RevealButton>
        <RevealButton onClick={() => onRevealComponent('cor_fuel_injectors', 'engineBay')}>
          Injectors
        </RevealButton>
      </div>
      <LessonFact topic={topics.engine} lang={lang} sourceLabel={t.sourceRefLabel} />
    </div>
  );
};

export const CorollaCoolingPanel: React.FC<CorollaModePanelProps> = ({
  lang,
  t,
  simulation,
  keyState,
  throttlePct,
  onKeyOff,
  onKeyOn,
  onKeyStart,
  onEngineStop,
  onResetSimulation,
  onRevealComponent,
}) => {
  const topics = getCorollaPanelTopics();
  return (
    <div className="space-y-3">
      <PanelHeading
        title="Cooling System"
        description="Explore the simulated temperature and fan response, then inspect cooling components in the 3D engine bay."
      />
      <SimulationBanner lang={lang} />
      <Card>
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Ignition key</div>
        <div className="mt-2">
          <KeyStateControls
            keyState={keyState}
            onKeyOff={onKeyOff}
            onKeyOn={onKeyOn}
            onKeyStart={onKeyStart}
            onEngineStop={onEngineStop}
            onResetSimulation={onResetSimulation}
          />
        </div>
      </Card>
      <div className="grid grid-cols-2 gap-2">
        <MetricCard label="Coolant temp" value={`${simulation.coolantC.toFixed(1)} °C`} tone="amber" />
        <MetricCard
          label="Electric fan"
          value={simulation.fanOn ? 'ON (simulated)' : 'OFF (simulated)'}
          tone={simulation.fanOn ? 'cyan' : 'slate'}
        />
        <MetricCard label="Throttle" value={`${throttlePct}%`} tone="slate" />
        <MetricCard label="Engine RPM" value={`${simulation.rpm}`} tone="cyan" />
      </div>
      <div className="flex flex-wrap gap-1.5">
        <RevealButton onClick={() => onRevealComponent('cor_cool_radiator', 'engineBay')}>
          Reveal radiator
        </RevealButton>
        <RevealButton onClick={() => onRevealComponent('cor_cool_fan', 'engineBay')}>
          Reveal cooling fan
        </RevealButton>
        <RevealButton onClick={() => onRevealComponent('cor_cool_water_pump', 'engineBay')}>
          Reveal water pump
        </RevealButton>
        <RevealButton onClick={() => onRevealComponent('cor_cool_thermostat', 'engineBay')}>
          Reveal thermostat
        </RevealButton>
        <RevealButton onClick={() => onRevealComponent('cor_cool_reservoir', 'engineBay')}>
          Reveal coolant reservoir
        </RevealButton>
      </div>
      <LessonFact topic={topics.cooling} lang={lang} sourceLabel={t.sourceRefLabel} />
    </div>
  );
};

export const CorollaLubricationPanel: React.FC<CorollaModePanelProps> = ({
  lang,
  t,
  simulation,
  keyState,
  onKeyOff,
  onKeyOn,
  onKeyStart,
  onEngineStop,
  onResetSimulation,
  onRevealComponent,
}) => {
  const topics = getCorollaPanelTopics();
  return (
    <div className="space-y-3">
      <PanelHeading
        title="Lubrication System"
        description="Review the oil filter service point and simulated oil pressure response. No oil capacity, viscosity or torque values are invented."
      />
      <SimulationBanner lang={lang} />
      <Card>
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Ignition key</div>
        <div className="mt-2">
          <KeyStateControls
            keyState={keyState}
            onKeyOff={onKeyOff}
            onKeyOn={onKeyOn}
            onKeyStart={onKeyStart}
            onEngineStop={onEngineStop}
            onResetSimulation={onResetSimulation}
          />
        </div>
      </Card>
      <div className="grid grid-cols-2 gap-2">
        <MetricCard label="Oil pressure" value={`${simulation.oilPressureKpa} kPa`} tone="emerald" />
        <MetricCard label="Engine RPM" value={`${simulation.rpm}`} tone="cyan" />
        <MetricCard label="Coolant temp" value={`${simulation.coolantC.toFixed(1)} °C`} tone="amber" />
        <MetricCard label="Key state" value={simulation.engineStateLabel} tone="slate" />
      </div>
      <div className="flex flex-wrap gap-1.5">
        <RevealButton onClick={() => onRevealComponent('cor_lube_oil_filter', 'engineBay')}>
          Reveal oil filter
        </RevealButton>
        <RevealButton onClick={() => onRevealComponent('cor_eng_cyl_block', 'engineBay')}>
          Reveal cylinder block
        </RevealButton>
      </div>
      <LessonFact topic={topics.lubrication} lang={lang} sourceLabel={t.sourceRefLabel} />
    </div>
  );
};

export const CorollaAirIntakePanel: React.FC<CorollaModePanelProps> = ({
  lang,
  t,
  simulation,
  keyState,
  throttlePct,
  onKeyOff,
  onKeyOn,
  onKeyStart,
  onEngineStop,
  onResetSimulation,
  onSetThrottlePct,
  onRevealComponent,
}) => {
  const topics = getCorollaPanelTopics();
  return (
    <div className="space-y-3">
      <PanelHeading
        title="Air Intake"
        description="Trace air from the air cleaner housing to the intake manifold while varying the simulated throttle."
      />
      <SimulationBanner lang={lang} />
      <Card>
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Ignition key</div>
        <div className="mt-2">
          <KeyStateControls
            keyState={keyState}
            onKeyOff={onKeyOff}
            onKeyOn={onKeyOn}
            onKeyStart={onKeyStart}
            onEngineStop={onEngineStop}
            onResetSimulation={onResetSimulation}
          />
        </div>
        <label htmlFor="corolla-air-throttle" className="mt-3 block text-[11px] font-semibold text-slate-300">
          Simulated throttle: <span className="text-violet-200">{throttlePct}%</span>
        </label>
        <input
          id="corolla-air-throttle"
          type="range"
          min={0}
          max={100}
          step={5}
          value={throttlePct}
          onChange={(event) => onSetThrottlePct(Number(event.target.value))}
          className="mt-1 w-full accent-violet-400"
        />
      </Card>
      <div className="grid grid-cols-2 gap-2">
        <MetricCard label="Throttle" value={`${throttlePct}%`} tone="violet" />
        <MetricCard label="Intake air (sim)" value={`${simulation.intakeGps.toFixed(2)} g/s`} tone="cyan" />
        <MetricCard label="Engine RPM" value={`${simulation.rpm}`} tone="slate" />
        <MetricCard label="Fuel trim (sim)" value={`${simulation.fuelTrimPct.toFixed(1)}%`} tone="amber" />
      </div>
      <div className="flex flex-wrap gap-1.5">
        <RevealButton onClick={() => onRevealComponent('cor_air_filter_box', 'engineBay')}>
          Reveal air filter box
        </RevealButton>
        <RevealButton onClick={() => onRevealComponent('cor_intake_manifold', 'engineBay')}>
          Reveal intake manifold
        </RevealButton>
      </div>
      <LessonFact topic={topics.air} lang={lang} sourceLabel={t.sourceRefLabel} />
    </div>
  );
};

export const CorollaElectricalPanel: React.FC<CorollaModePanelProps> = ({
  lang,
  t,
  simulation,
  keyState,
  onKeyOff,
  onKeyOn,
  onKeyStart,
  onEngineStop,
  onResetSimulation,
  onSetCircuitId,
  onSetMode,
  onRevealComponent,
  onOpenWiringHarness,
}) => (
  <div className="space-y-3">
    <PanelHeading
      title="Electrical System — Starting & Charging"
      description="Explore simulated battery, starter and charging behaviour, then open the verified EWD533U circuit sources."
    />
    <SimulationBanner lang={lang} />
    <Card>
      <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Ignition key</div>
      <div className="mt-2">
        <KeyStateControls
            keyState={keyState}
            onKeyOff={onKeyOff}
            onKeyOn={onKeyOn}
            onKeyStart={onKeyStart}
            onEngineStop={onEngineStop}
            onResetSimulation={onResetSimulation}
          />
      </div>
    </Card>
    <div className="grid grid-cols-2 gap-2">
      <MetricCard label="Battery voltage" value={`${simulation.batteryV.toFixed(1)} V`} tone="cyan" />
      <MetricCard label="Alternator output" value={`${simulation.alternatorA} A`} tone="emerald" />
      <MetricCard
        label="Starter current"
        value={`${simulation.starterCurrentA} A`}
        tone={simulation.starterCurrentA > 0 ? 'amber' : 'slate'}
      />
      <MetricCard label="Key state" value={simulation.engineStateLabel} tone="slate" />
    </div>
    <div className="flex flex-wrap gap-1.5">
      <RevealButton onClick={() => onRevealComponent('cor_start_battery', 'engineBay')}>
        Reveal battery
      </RevealButton>
      <RevealButton onClick={() => onRevealComponent('cor_start_starter', 'engineBay')}>
        Reveal starter
      </RevealButton>
      <RevealButton onClick={() => onRevealComponent('cor_chg_alternator', 'engineBay')}>
        Reveal generator
      </RevealButton>
      <RevealButton onClick={() => onRevealComponent('cor_elec_ecm', 'engineBay')}>
        Reveal ECM
      </RevealButton>
    </div>
    <Card>
      <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Verified circuit sources</div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => {
            onSetCircuitId('circuit_52');
            onSetMode('wiring');
          }}
          className="rounded-md border border-blue-400/40 bg-blue-400/10 px-2.5 py-1.5 text-[11px] font-semibold text-blue-100 hover:bg-blue-400/20"
        >
          Open Circuit 52 diagram
        </button>
        <button
          type="button"
          onClick={() => {
            onSetCircuitId('circuit_56');
            onSetMode('wiring');
          }}
          className="rounded-md border border-blue-400/40 bg-blue-400/10 px-2.5 py-1.5 text-[11px] font-semibold text-blue-100 hover:bg-blue-400/20"
        >
          Open Circuit 56 diagram
        </button>
        <button
          type="button"
          onClick={() => {
            onSetCircuitId('circuit_58');
            onSetMode('wiring');
          }}
          className="rounded-md border border-blue-400/40 bg-blue-400/10 px-2.5 py-1.5 text-[11px] font-semibold text-blue-100 hover:bg-blue-400/20"
        >
          Open Circuit 58 engine control
        </button>
        <button
          type="button"
          onClick={onOpenWiringHarness}
          className="rounded-md border border-amber-400/40 bg-amber-400/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-100 hover:bg-amber-400/20"
        >
          Wiring Harness View
        </button>
        <button
          type="button"
          onClick={() => onSetMode('electricalTwin')}
          className="rounded-md border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-100 hover:bg-cyan-400/20"
        >
          Open Shared Electrical Twin
        </button>
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
        Circuit 52 covers Starting and Ignition; Circuit 56 covers Charging; Circuit 58 reuses the
        bundled EWD533U engine-control source with CKP/CMP/MAF/Knock/O2 nodes clearly marked educational.
        No connector pinout, resistance or terminal voltage is invented in the source viewer.
      </p>
    </Card>
    <p className="text-[10px] leading-relaxed text-slate-500">
      {t.educationalNotice} Electrical readings above are generated by the educational simulation model.
    </p>
  </div>
);

export const CorollaMultimeterPanel: React.FC<CorollaModePanelProps> = ({
  lang,
  keyState,
  redProbe,
  blackProbe,
  meterMode,
  meterReading,
  onKeyOff,
  onKeyOn,
  onKeyStart,
  onEngineStop,
  onResetSimulation,
  onSetRedProbe,
  onSetBlackProbe,
  onSetMeterMode,
  onSetCircuitId,
  onSetMode,
}) => {
  const resistanceReading = measureCorollaResistance(redProbe, blackProbe, keyState);
  const samePoint = redProbe === blackProbe;
  const displayValue =
    meterMode === 'dcv'
      ? `${meterReading.voltage.toFixed(2)} V`
      : meterMode === 'continuity'
        ? resistanceReading.continuity
          ? 'Continuity — beep (sim)'
          : resistanceReading.ohms === null && resistanceReading.resistanceLabel.startsWith('Invalid')
            ? 'Invalid — circuit energized'
            : 'Open — no continuity'
        : resistanceReading.resistanceLabel;
  const probeWarning =
    meterMode === 'dcv'
      ? samePoint
        ? 'Probe misconnection: both probes are on the same test point — reading is 0.00 V. Move one probe.'
        : null
      : resistanceReading.warning;
  const meterNote =
    meterMode === 'dcv'
      ? meterReading.note
      : resistanceReading.note;
  return (
    <div className="space-y-3">
      <PanelHeading
        title="Multimeter — Simulated Test Points"
        description="Select two educational probe locations and a mode (DC volts, resistance or continuity). Readings come from the workshop simulation only; no pinout, OEM resistance specification or real terminal geometry is asserted."
      />
      <SimulationBanner lang={lang} />
      <Card>
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Ignition key</div>
        <div className="mt-2">
          <KeyStateControls
            keyState={keyState}
            onKeyOff={onKeyOff}
            onKeyOn={onKeyOn}
            onKeyStart={onKeyStart}
            onEngineStop={onEngineStop}
            onResetSimulation={onResetSimulation}
          />
        </div>
      </Card>
      <Card className="border-cyan-400/30 bg-slate-950/75">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Meter reading</div>
          <span className="rounded border border-amber-400/40 bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-amber-200">
            Simulated
          </span>
        </div>
        <div
          role="status"
          aria-live="polite"
          data-testid="corolla-meter-reading"
          data-meter-mode={meterMode}
          className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
            probeWarning ? 'text-amber-200' : 'text-cyan-200'
          }`}
        >
          {displayValue}
        </div>
        <p className="mt-1 text-[10px] leading-relaxed text-slate-400">{meterNote}</p>
        <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
          Probe pair: {meterReading.probePair}
        </p>
        {probeWarning && (
          <p
            role="alert"
            data-testid="corolla-meter-warning"
            className="mt-2 rounded-md border border-amber-400/40 bg-amber-400/10 px-2 py-1 text-[10px] font-semibold leading-relaxed text-amber-100"
          >
            {probeWarning}
          </p>
        )}
        {meterMode !== 'dcv' && (
          <p className="mt-1 text-[9px] leading-relaxed text-slate-500">
            Resistance/continuity in this workshop is an educational connectivity model only — no
            OEM ohm specification is invented. Real measurements require an isolated, unpowered
            circuit and the manufacturer&apos;s procedure.
          </p>
        )}
      </Card>

      <div className="grid gap-2 text-[11px]">
        <div>
          <label htmlFor="corolla-probe-red" className="mb-1 block font-semibold text-rose-200">
            Red probe
          </label>
          <select
            id="corolla-probe-red"
            value={redProbe}
            onChange={(event) => onSetRedProbe(event.target.value as CorollaTestPointId)}
            className="w-full rounded-md border border-white/10 bg-slate-950 px-2.5 py-1.5 text-slate-100"
          >
            {COROLLA_TEST_POINTS.map((point) => (
              <option key={point.id} value={point.id}>
                {point.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="corolla-probe-black" className="mb-1 block font-semibold text-slate-300">
            Black probe
          </label>
          <select
            id="corolla-probe-black"
            value={blackProbe}
            onChange={(event) => onSetBlackProbe(event.target.value as CorollaTestPointId)}
            className="w-full rounded-md border border-white/10 bg-slate-950 px-2.5 py-1.5 text-slate-100"
          >
            {COROLLA_TEST_POINTS.map((point) => (
              <option key={point.id} value={point.id}>
                {point.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="corolla-meter-mode" className="mb-1 block font-semibold text-slate-300">
            Meter mode
          </label>
          <select
            id="corolla-meter-mode"
            value={meterMode}
            onChange={(event) =>
              onSetMeterMode(event.target.value as 'dcv' | 'resistance' | 'continuity')
            }
            className="w-full rounded-md border border-white/10 bg-slate-950 px-2.5 py-1.5 text-slate-100"
          >
            <option value="dcv">DC volts (simulated)</option>
            <option value="resistance">Resistance (educational model)</option>
            <option value="continuity">Continuity (educational model)</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => {
            onSetRedProbe(blackProbe);
            onSetBlackProbe(redProbe);
          }}
          className="rounded-md border border-white/10 bg-slate-950/70 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/[0.06]"
        >
          Swap probes
        </button>
        <button
          type="button"
          onClick={() => {
            onSetCircuitId('circuit_52');
            onSetMode('wiring');
          }}
          className="rounded-md border border-blue-400/40 bg-blue-400/10 px-2.5 py-1.5 text-[11px] font-semibold text-blue-100"
        >
          View Circuit 52
        </button>
        <button
          type="button"
          onClick={() => {
            onSetCircuitId('circuit_56');
            onSetMode('wiring');
          }}
          className="rounded-md border border-blue-400/40 bg-blue-400/10 px-2.5 py-1.5 text-[11px] font-semibold text-blue-100"
        >
          View Circuit 56
        </button>
      </div>

      <Card>
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
          Reference guide — simulated probe points
        </div>
        <ul className="mt-2 space-y-1.5 text-[10px] leading-relaxed text-slate-300">
          {COROLLA_TEST_POINTS.map((point) => (
            <li key={point.id}>
              <span className="font-semibold text-slate-100">{point.label}</span> — {point.description}{' '}
              <span className="text-slate-500">({point.sourceNote})</span>
            </li>
          ))}
        </ul>
      </Card>
      <p className="text-[10px] leading-relaxed text-slate-500">
        Educational exercise only. Use a verified service procedure and qualified technician for real
        electrical testing.
      </p>
    </div>
  );
};
