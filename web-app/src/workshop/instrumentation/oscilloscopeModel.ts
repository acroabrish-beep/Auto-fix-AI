/**
 * Educational oscilloscope signal model for both workshops.
 *
 * Waveforms are synthesised from the same simulated state as the dashboard and
 * audio (key state, RPM, throttle, coolant, fault). Voltage amplitude and time
 * scales are teaching conventions, not OEM sensor specifications, and never
 * represent a real measurement.
 */

export type ScopeVehicleId = 'vitz' | 'corolla';
export type ScopeKeyState = 'off' | 'ignition_on' | 'cranking' | 'running' | 'stalled';

export type ScopeWaveKind =
  | 'ckp_pulse'
  | 'cmp_pulse'
  | 'ect_analog'
  | 'maf_analog'
  | 'tps_analog'
  | 'knock_burst'
  | 'o2_upstream'
  | 'o2_downstream'
  | 'ignition_primary'
  | 'injector_pulse'
  | 'alternator_ripple';

export interface ScopeSignalDefinition {
  id: string;
  label: string;
  shortLabel: string;
  kind: ScopeWaveKind;
  /** 3D component / sensor id used for wiring + selection synchronisation. */
  componentId: string | null;
  /** Harness branch label (educational approximation). */
  circuitLabel: string;
  description: string;
}

export const VITZ_SCOPE_SIGNALS: readonly ScopeSignalDefinition[] = [
  {
    id: 'vitz_ckp',
    label: 'CKP — Crankshaft position',
    shortLabel: 'CKP',
    kind: 'ckp_pulse',
    componentId: 'crankshaft',
    circuitLabel: 'Engine control harness · CKP signal (educational)',
    description: 'Pulse train synchronised to crankshaft rotation with a reference gap. Open CKP stops the simulated pulses.',
  },
  {
    id: 'vitz_cmp',
    label: 'CMP — Camshaft position',
    shortLabel: 'CMP',
    kind: 'cmp_pulse',
    componentId: 'valveCover',
    circuitLabel: 'Engine control harness · CMP signal (educational)',
    description: 'Camshaft-speed pulse used for cylinder identification. Runs at half crankshaft speed.',
  },
  {
    id: 'vitz_ect',
    label: 'ECT — Coolant temperature',
    shortLabel: 'ECT',
    kind: 'ect_analog',
    componentId: 'thermostatHousing',
    circuitLabel: 'Engine control harness · ECT signal (educational)',
    description: 'Analogue coolant-temperature signal. A stuck-closed thermostat drives the signal toward hot.',
  },
  {
    id: 'vitz_maf',
    label: 'MAF — Air flow',
    shortLabel: 'MAF',
    kind: 'maf_analog',
    componentId: 'airFilterBox',
    circuitLabel: 'Engine control harness · MAF signal (educational)',
    description: 'Air-flow signal that rises with throttle. A clogged air filter reduces the airflow signal.',
  },
  {
    id: 'vitz_tps',
    label: 'TPS — Throttle position',
    shortLabel: 'TPS',
    kind: 'tps_analog',
    componentId: 'throttleBody',
    circuitLabel: 'Engine control harness · TPS signal (educational)',
    description: 'Throttle-angle signal that follows the simulated throttle pedal.',
  },
  {
    id: 'vitz_ignition',
    label: 'Ignition primary',
    shortLabel: 'IGN',
    kind: 'ignition_primary',
    componentId: 'sparkPlug',
    circuitLabel: 'Ignition circuit · primary switching (educational)',
    description: 'Primary ignition switching pulses. A faulty coil #2 produces periodic missing events.',
  },
  {
    id: 'vitz_injector',
    label: 'Injector pulse',
    shortLabel: 'INJ',
    kind: 'injector_pulse',
    componentId: 'intakeManifold',
    circuitLabel: 'Fuel injection circuit · injector pulse (educational)',
    description: 'Injector command pulses. A simulated fuel-pump fault removes the pulse in this model.',
  },
  {
    id: 'vitz_ripple',
    label: 'Alternator AC ripple',
    shortLabel: 'RIPPLE',
    kind: 'alternator_ripple',
    componentId: 'alternatorBPlus',
    circuitLabel: 'Charging circuit · B+ ripple (educational)',
    description: 'Rectifier ripple while the simulated alternator is charging. Amplitude changes with charging faults.',
  },
];

export const COROLLA_SCOPE_SIGNALS: readonly ScopeSignalDefinition[] = [
  {
    id: 'cor_sensor_ckp',
    label: 'CKP — Crankshaft position',
    shortLabel: 'CKP',
    kind: 'ckp_pulse',
    componentId: 'cor_sensor_ckp',
    circuitLabel: 'Circuit 58 engine control · CKP signal (educational)',
    description: 'Pulse train synchronised to crankshaft rotation with a reference gap. The simulated sensor-signal fault removes the pulses.',
  },
  {
    id: 'cor_sensor_cmp',
    label: 'CMP — Camshaft position',
    shortLabel: 'CMP',
    kind: 'cmp_pulse',
    componentId: 'cor_sensor_cmp',
    circuitLabel: 'Circuit 58 engine control · CMP signal (educational)',
    description: 'Camshaft-speed pulse used for sequential identification. The simulated sensor-signal fault removes the pulses.',
  },
  {
    id: 'cor_sensor_ect',
    label: 'ECT — Coolant temperature',
    shortLabel: 'ECT',
    kind: 'ect_analog',
    componentId: 'cor_sensor_ect',
    circuitLabel: 'Circuit 58 / 142 · ECT signal (educational)',
    description: 'Analogue coolant-temperature signal derived from the simulated engine coolant temperature.',
  },
  {
    id: 'cor_sensor_maf',
    label: 'MAF — Mass air flow',
    shortLabel: 'MAF',
    kind: 'maf_analog',
    componentId: 'cor_sensor_maf',
    circuitLabel: 'Circuit 58 engine control · MAF signal (educational)',
    description: 'Air-flow signal that rises with throttle. The simulated sensor-signal fault freezes the signal.',
  },
  {
    id: 'cor_sensor_tps',
    label: 'TPS — Throttle position',
    shortLabel: 'TPS',
    kind: 'tps_analog',
    componentId: 'cor_sensor_tps',
    circuitLabel: 'Circuit 58 / 142 · TPS signal (educational)',
    description: 'Throttle-angle signal that follows the simulated throttle pedal.',
  },
  {
    id: 'cor_sensor_knock',
    label: 'KNK — Knock sensor',
    shortLabel: 'KNK',
    kind: 'knock_burst',
    componentId: 'cor_sensor_knock',
    circuitLabel: 'Circuit 58 engine control · knock signal (educational)',
    description: 'Vibration bursts above a simulated engine-speed threshold.',
  },
  {
    id: 'cor_sensor_o2_up',
    label: 'O2 B1S1 — Upstream oxygen',
    shortLabel: 'O2 S1',
    kind: 'o2_upstream',
    componentId: 'cor_sensor_o2_up',
    circuitLabel: 'Circuit 58 engine control · O2 B1S1 signal (educational)',
    description: 'Upstream oxygen-sensor oscillation once the simulated engine is running and warmed up.',
  },
  {
    id: 'cor_sensor_o2_down',
    label: 'O2 B1S2 — Downstream oxygen',
    shortLabel: 'O2 S2',
    kind: 'o2_downstream',
    componentId: 'cor_sensor_o2_down',
    circuitLabel: 'Circuit 58 engine control · O2 B1S2 signal (educational)',
    description: 'Downstream oxygen-sensor signal with a slow catalyst-conditioned oscillation.',
  },
  {
    id: 'cor_ign_primary',
    label: 'Ignition primary',
    shortLabel: 'IGN',
    kind: 'ignition_primary',
    componentId: 'cor_ign_coils',
    circuitLabel: 'Circuit 58 ignition coils (educational)',
    description: 'Primary ignition switching pulses. The simulated fuel/ignition fault removes the pulses.',
  },
  {
    id: 'cor_injector_pulse',
    label: 'Injector pulse',
    shortLabel: 'INJ',
    kind: 'injector_pulse',
    componentId: 'cor_fuel_injectors',
    circuitLabel: 'Circuit 58 fuel injectors (educational)',
    description: 'Injector command pulses. The simulated fuel/ignition fault removes the pulses.',
  },
  {
    id: 'cor_alternator_ripple',
    label: 'Alternator AC ripple',
    shortLabel: 'RIPPLE',
    kind: 'alternator_ripple',
    componentId: 'cor_chg_alternator',
    circuitLabel: 'Circuit 56 charging · alternator ripple (educational)',
    description: 'Rectifier ripple while the simulated generator is charging. Weak-battery faults reduce the amplitude.',
  },
];

export const TIMEBASE_OPTIONS_MS = [2, 5, 10, 20, 50] as const;
export const VOLTAGE_SCALE_OPTIONS = [0.5, 1, 2, 5, 10, 20] as const;
export const SCOPE_DIVISIONS = 10;

export const SCOPE_DISCLAIMER =
  'Educational waveform simulation only — amplitude and timing follow the workshop model; they are not OEM sensor voltage or timing specifications.';

export function getScopeSignals(vehicle: ScopeVehicleId): readonly ScopeSignalDefinition[] {
  return vehicle === 'vitz' ? VITZ_SCOPE_SIGNALS : COROLLA_SCOPE_SIGNALS;
}

export function getScopeSignal(vehicle: ScopeVehicleId, id: string): ScopeSignalDefinition | undefined {
  return getScopeSignals(vehicle).find((signal) => signal.id === id);
}

/** Resolve the scope channel linked to a selected 3D sensor/component. */
export function getScopeSignalForComponent(
  vehicle: ScopeVehicleId,
  componentId: string | null | undefined,
): ScopeSignalDefinition | undefined {
  if (!componentId) return undefined;
  return getScopeSignals(vehicle).find((signal) => signal.componentId === componentId);
}

export interface ScopeTraceInput {
  signal: ScopeSignalDefinition;
  vehicle: ScopeVehicleId;
  keyState: ScopeKeyState;
  rpm: number;
  throttlePct: number;
  coolantC: number;
  /** VitzFaultId or CorollaSimulationFault string. */
  fault: string;
  timebaseMsPerDiv: number;
  voltsPerDiv: number;
  phase?: number;
  width?: number;
  height?: number;
  points?: number;
}

export interface ScopeTrace {
  signalId: string;
  path: string;
  pinY: number;
  /** Educational model voltage extremes across this capture window. */
  minVolts: number;
  maxVolts: number;
  frequencyHz: number;
  effectiveRpm: number;
  active: boolean;
  faultApplied: boolean;
  note: string;
  totalWindowMs: number;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function faultFlags(signal: ScopeSignalDefinition, vehicle: ScopeVehicleId, fault: string) {
  if (vehicle === 'vitz') {
    return {
      ckpOpen: fault === 'open_ckp',
      coilFault: fault === 'faulty_coil_2',
      cloggedFilter: fault === 'clogged_air_filter',
      stuckThermostat: fault === 'stuck_thermostat',
      weakBattery: fault === 'weak_battery',
      overcharge: fault === 'alternator_overcharge',
      fuseBlown: fault === 'main_fuse_blown',
      looseGround: fault === 'loose_ground',
      fuelPumpFault: fault === 'faulty_fuel_pump',
      sensorSignalLost: fault === 'open_ckp',
      fuelIgnitionLost: fault === 'main_fuse_blown' || fault === 'faulty_fuel_pump',
    };
  }
  const sensorSignalLost = fault === 'sensor_signal';
  const fuelIgnitionLost = fault === 'fuel_ignition';
  return {
    ckpOpen: sensorSignalLost,
    coilFault: fuelIgnitionLost,
    cloggedFilter: false,
    stuckThermostat: false,
    weakBattery: fault === 'weak_battery',
    overcharge: false,
    fuseBlown: false,
    looseGround: false,
    fuelPumpFault: fuelIgnitionLost,
    sensorSignalLost,
    fuelIgnitionLost,
  };
}

/**
 * Generate one educational waveform capture. Pure and deterministic (apart from
 * the supplied phase), so it can be unit-tested and scrubbed by the UI.
 */
export function computeScopeTrace(input: ScopeTraceInput): ScopeTrace {
  const {
    signal,
    vehicle,
    keyState,
    timebaseMsPerDiv,
    voltsPerDiv,
    phase = 0,
  } = input;
  const width = input.width ?? 560;
  const height = input.height ?? 200;
  const points = Math.max(60, Math.min(480, input.points ?? 240));
  const totalWindowMs = Math.max(0.1, timebaseMsPerDiv) * SCOPE_DIVISIONS;
  const flags = faultFlags(signal, vehicle, input.fault);

  const off = keyState === 'off' || keyState === 'stalled';
  const running = keyState === 'running';
  const cranking = keyState === 'cranking';
  const ignitionOn = keyState === 'ignition_on' || running || cranking;
  const rpm =
    running && input.rpm > 0 ? input.rpm : cranking ? 260 : 0;
  const throttle = clamp(input.throttlePct, 0, 100);
  const coolantC = clamp(input.coolantC, -20, 150);

  let faultApplied = false;
  let note = 'Waveform derived from the educational simulation state.';

  // Sample voltage in notional educational volts (used only to scale the display).
  const sample = (index: number): number => {
    const fraction = index / (points - 1);
    const timeMs = fraction * totalWindowMs;
    const seconds = timeMs / 1000;
    const angle = phase * 360 + (rpm / 60) * 360 * seconds; // crank degrees
    const mod = (value: number, divisor: number): number =>
      ((value % divisor) + divisor) % divisor;
    const sine = (hz: number, amp: number, offset = 0): number =>
      offset + amp * Math.sin(2 * Math.PI * hz * seconds + phase * 2 * Math.PI + index * 0.07);

    switch (signal.kind) {
      case 'ckp_pulse': {
        if (!ignitionOn || rpm <= 0) return 0.05;
        if (flags.ckpOpen) {
          faultApplied = true;
          note = 'Simulated CKP open/missing signal — no pulse output reaches the ECM.';
          return 0.05 + Math.sin(index * 0.9) * 0.02;
        }
        // 36-tooth pattern with two missing teeth once per revolution.
        const tooth = Math.floor(mod(angle, 360) / 10);
        return tooth >= 34 ? 0.2 : 4.6;
      }
      case 'cmp_pulse': {
        if (!ignitionOn || rpm <= 0) return 0.05;
        if (flags.sensorSignalLost) {
          faultApplied = true;
          note = 'Simulated camshaft signal missing — no CMP pulse reaches the ECM.';
          return 0.05;
        }
        // Camshaft rotates at half crank speed; one identification window per 720°.
        const cam = mod(angle / 2, 360);
        return cam < 70 ? 4.4 : 0.2;
      }
      case 'ect_analog': {
        if (!ignitionOn) return 0.05;
        if (flags.sensorSignalLost) {
          faultApplied = true;
          note = 'Simulated sensor-signal fault — ECT input is fixed high (open-circuit style) in this model.';
          return 4.9;
        }
        if (flags.stuckThermostat) {
          faultApplied = true;
          note = 'Stuck thermostat: coolant model is overheating, so the ECT signal moves toward the hot end.';
        }
        const normalised = clamp((coolantC - 20) / 110, 0, 1);
        const base = 4.5 - normalised * 3.4;
        return base + Math.sin(seconds * 2.5 + phase) * 0.03;
      }
      case 'maf_analog': {
        if (!ignitionOn || rpm <= 0) return keyState === 'ignition_on' ? 0.7 : 0.05;
        if (flags.sensorSignalLost) {
          faultApplied = true;
          note = 'Simulated sensor-signal fault — MAF output frozen at a fixed level.';
          return 0.6;
        }
        let base = 1.0 + throttle * 0.036 + (rpm / 6000) * 0.2;
        if (flags.cloggedFilter) {
          faultApplied = true;
          base *= 0.72;
          note = 'Clogged air filter: airflow signal is reduced by the simulated restriction.';
        }
        return clamp(base + sine(8 + rpm / 180, 0.1), 0.2, 4.9);
      }
      case 'tps_analog': {
        if (!ignitionOn) return 0.05;
        if (flags.sensorSignalLost) {
          faultApplied = true;
          note = 'Simulated sensor-signal fault — TPS output is erratic / unstable.';
          return 2.4 + Math.sin(index * 1.7) * 0.8;
        }
        return 0.65 + throttle * 0.037 + Math.sin(seconds * 14 + phase) * 0.03;
      }
      case 'knock_burst': {
        if (!running || rpm < 1800) return 0.4 + Math.sin(seconds * 5) * 0.02;
        if (flags.sensorSignalLost) {
          faultApplied = true;
          note = 'Simulated sensor-signal fault — knock channel flat.';
          return 2.5;
        }
        const burst = mod(angle, 120) < 12;
        return burst ? 1.4 + Math.abs(Math.sin(seconds * 900)) * 2.2 : 0.45;
      }
      case 'o2_upstream': {
        if (!running) return 0.1;
        if (flags.sensorSignalLost) {
          faultApplied = true;
          note = 'Simulated sensor-signal fault — upstream O2 stuck at a fixed bias.';
          return 0.45;
        }
        if (coolantC < 45) {
          note = 'Engine still warming up: upstream O2 signal is biased rich in this educational model.';
          return 0.78 + Math.sin(seconds * 3) * 0.02;
        }
        const hz = 0.8 + (rpm / 6000) * 3.2;
        return 0.5 + Math.sin(2 * Math.PI * hz * seconds + phase * 2 * Math.PI) * 0.34;
      }
      case 'o2_downstream': {
        if (!running) return 0.1;
        if (flags.sensorSignalLost) {
          faultApplied = true;
          note = 'Simulated sensor-signal fault — downstream O2 stuck at a fixed bias.';
          return 0.55;
        }
        return 0.62 + Math.sin(2 * Math.PI * 0.35 * seconds + phase * 2 * Math.PI) * 0.1;
      }
      case 'ignition_primary': {
        if (!ignitionOn || rpm <= 0) return 0.2;
        if (flags.fuelIgnitionLost) {
          faultApplied = true;
          note = 'Simulated fuel/ignition fault — no primary ignition switching pulses.';
          return 0.2;
        }
        const firingDeg = (rpm / 60) * 360 * seconds * (signal.id.includes('vitz') ? 1.5 : 2);
        const window = mod(firingDeg, 120);
        if (flags.coilFault) {
          faultApplied = true;
          note = 'Simulated faulty coil / misfire: periodic ignition events are missing.';
          const cycle = mod(firingDeg, 480);
          if (cycle >= 120) return 0.25 + Math.sin(index * 0.7) * 0.04;
        }
        return window < 18 ? 3.6 : 0.5;
      }
      case 'injector_pulse': {
        if (!ignitionOn || rpm <= 0) return 0.15;
        if (flags.fuelPumpFault || flags.fuelIgnitionLost) {
          faultApplied = true;
          note = 'Simulated fuel delivery fault — injector pulse removed.';
          return 0.15;
        }
        const firingDeg = (rpm / 60) * 360 * seconds * (signal.id.includes('vitz') ? 1.5 : 2);
        const window = mod(firingDeg, 120);
        return window < 26 ? 3.2 : 0.35;
      }
      case 'alternator_ripple': {
        if (!running || rpm <= 0) return 0.15;
        if (
          flags.fuseBlown ||
          flags.fuelIgnitionLost ||
          vehicle === 'corolla'
        ) {
          if (vehicle === 'corolla') {
            const amp = flags.weakBattery ? 0.28 : 0.55;
            const warmup = clamp((input.coolantC - 20) / 70, 0, 1);
            return 2.4 + sine(18 + rpm / 300, amp * (0.5 + warmup * 0.5));
          }
          faultApplied = true;
          note = 'Simulated electrical fault — alternator charging output absent.';
          return 0.15;
        }
        if (flags.weakBattery || flags.overcharge || flags.looseGround) {
          faultApplied = true;
          note = 'Simulated charging fault alters the ripple amplitude.';
        }
        const amplitude = flags.overcharge ? 0.95 : flags.weakBattery ? 0.25 : flags.looseGround ? 0.4 : 0.55;
        const hz = 14 + rpm / 350;
        return 2.4 + sine(hz, amplitude);
      }
      default:
        return 0;
    }
  };

  const values: number[] = [];
  for (let index = 0; index < points; index += 1) values.push(sample(index));

  const minVolts = Math.min(...values);
  const maxVolts = Math.max(...values);
  const centerY = height / 2;
  const scalePx = (height * 0.42) / Math.max(0.1, voltsPerDiv);
  const meanVolts = values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
  const pulseKind =
    signal.kind === 'ckp_pulse' ||
    signal.kind === 'cmp_pulse' ||
    signal.kind === 'ignition_primary' ||
    signal.kind === 'injector_pulse';
  // Pulse signals keep their 0 V baseline near the bottom of the screen.
  // Analogue/AC signals are centred on their capture mean so the selected
  // vertical scale shows their shape; the true model voltage range is reported
  // numerically in the panel beside the waveform.
  const baselineY = pulseKind ? height - 26 : centerY;

  // Build the SVG path; clamp to the plot area so large signals stay visible.
  const pathParts: string[] = [];
  let previousY = baselineY;
  for (let index = 0; index < points; index += 1) {
    const x = (index / (points - 1)) * width;
    const offsetVolts = pulseKind ? values[index] : values[index] - meanVolts;
    const rawY = baselineY - offsetVolts * scalePx;
    const y = clamp(rawY, 4, height - 4);
    const command = index === 0 ? 'M' : Math.abs(y - previousY) > 0.01 ? 'L' : '';
    if (command) pathParts.push(`${command} ${x.toFixed(1)} ${y.toFixed(1)}`);
    previousY = y;
  }

  // Notional fundamental frequency for the info panel.
  const firing = (rpm / 60) * (signal.id.includes('vitz') ? 1.5 : 2);
  let frequencyHz = 0;
  if (running || cranking) {
    switch (signal.kind) {
      case 'ckp_pulse':
        frequencyHz = rpm / 60;
        break;
      case 'cmp_pulse':
        frequencyHz = rpm / 120;
        break;
      case 'ignition_primary':
      case 'injector_pulse':
        frequencyHz = firing;
        break;
      case 'alternator_ripple':
        frequencyHz = 14 + rpm / 350;
        break;
      case 'o2_upstream':
        frequencyHz = 0.8 + (rpm / 6000) * 3.2;
        break;
      default:
        frequencyHz = rpm / 60;
    }
  }

  const active = values.some((value) => Math.abs(value - (values[0] ?? 0)) > 0.05) || maxVolts > 0.2;

  return {
    signalId: signal.id,
    path: pathParts.join(' '),
    pinY: Number(baselineY.toFixed(1)),
    minVolts: Number(minVolts.toFixed(2)),
    maxVolts: Number(maxVolts.toFixed(2)),
    frequencyHz: Number(frequencyHz.toFixed(1)),
    effectiveRpm: Math.round(rpm),
    active,
    faultApplied,
    note,
    totalWindowMs,
  };
}
