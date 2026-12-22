import type { KeyState } from '../../lab/engine/circuit';
import type { VitzFaultId } from './vitzData';

/**
 * Deterministic 12 V automotive electrical solver for the Vitz simulation.
 *
 * SIMULATED DATA ONLY. Every voltage, current and fault rule below is a
 * teaching approximation derived from the key state, fault scenario and
 * throttle. Nothing here connects to a real vehicle, ECM or OBD-II scanner.
 *
 * The solver also produces per-harness current magnitudes. The 3D scene uses
 * these to drive the animated pulses along each routed wire, so a blown fuse
 * or loose ground physically stops the flow at the correct place.
 */

export type FlowSegmentId =
  | 'batteryToStarter'
  | 'batteryToFuse'
  | 'fuseToIgnition'
  | 'ignitionToStarterRelay'
  | 'starterRelayToStarter'
  | 'alternatorToBattery'
  | 'groundReturn'
  | 'ecmToSensors'
  | 'ecmToInjectors'
  | 'ecmToCoils'
  | 'fuelPumpFeed';

export interface FlowSegment {
  id: FlowSegmentId;
  /** Current magnitude in simulated amps. */
  currentA: number;
  active: boolean;
  /** True when current flows opposite the modelled wire direction. */
  reverse: boolean;
  /** 0..1.5 visual pulse brightness/rate scaled from current. */
  intensity: number;
}

export interface ElectricalInput {
  keyState: KeyState;
  fault: VitzFaultId;
  throttlePct?: number;
  rpm?: number;
}

export interface ElectricalSnapshot {
  keyState: KeyState;
  fault: VitzFaultId;
  /** Simulated battery positive terminal voltage. */
  batteryV: number;
  restingV: number;
  /** Simulated starter draw while cranking. */
  starterCurrentA: number;
  alternatorV: number;
  alternatorA: number;
  rippleMvAc: number;
  groundDropV: number;
  mainFuseOk: boolean;
  groundOk: boolean;
  fuelPumpOk: boolean;
  ckpOk: boolean;
  coil2Ok: boolean;
  /** Supply seen by the lamps (sags during cranking). */
  headlightV: number;
  /** True when the electrical/fuel conditions allow the engine to run. */
  canRun: boolean;
  segments: Record<FlowSegmentId, FlowSegment>;
}

const SEGMENT_IDS: readonly FlowSegmentId[] = [
  'batteryToStarter',
  'batteryToFuse',
  'fuseToIgnition',
  'ignitionToStarterRelay',
  'starterRelayToStarter',
  'alternatorToBattery',
  'groundReturn',
  'ecmToSensors',
  'ecmToInjectors',
  'ecmToCoils',
  'fuelPumpFeed',
];

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function segment(
  id: FlowSegmentId,
  currentA: number,
  reverse = false,
): FlowSegment {
  const magnitude = Math.max(0, round(currentA, 2));
  return {
    id,
    currentA: magnitude,
    active: magnitude > 0.001,
    reverse,
    intensity: magnitude > 0 ? Math.min(1.5, 0.35 + magnitude / 90) : 0,
  };
}

/**
 * Simulated charging voltage and ripple for the 6-cell lead-acid system.
 * Exposed separately so the multimeter bench and the 3D harness agree.
 */
export function alternatorOutput(fault: VitzFaultId, rpm: number): {
  volts: number;
  rippleMvAc: number;
} {
  const safeRpm = Math.max(0, Number.isFinite(rpm) ? rpm : 0);
  if (fault === 'alternator_overcharge') return { volts: 15.3, rippleMvAc: 520 };
  if (fault === 'weak_battery') return { volts: 12.9, rippleMvAc: 420 };
  if (fault === 'main_fuse_blown') return { volts: 0, rippleMvAc: 0 };
  if (safeRpm <= 0) return { volts: 0, rippleMvAc: 0 };
  // Ripple rises slightly with speed, baseline 120 mV AC at idle.
  const ripple = Math.min(180, 120 + (safeRpm / 1000) * 8);
  return { volts: 14.1, rippleMvAc: round(ripple, 0) };
}

export function computeElectricalSnapshot(input: ElectricalInput): ElectricalSnapshot {
  const keyState = input.keyState;
  const fault = input.fault;
  const throttle = Math.min(100, Math.max(0, input.throttlePct ?? 0));
  const rpm = Math.max(0, input.rpm ?? 0);

  const weak = fault === 'weak_battery';
  const mainFuseOk = fault !== 'main_fuse_blown';
  const groundOk = fault !== 'loose_ground';
  const fuelPumpOk = fault !== 'faulty_fuel_pump';
  const ckpOk = fault !== 'open_ckp';
  const coil2Ok = fault !== 'faulty_coil_2';
  const overcharge = fault === 'alternator_overcharge';

  const restingV = weak ? 11.8 : 12.6;
  const canRun = mainFuseOk && groundOk && fuelPumpOk && ckpOk;
  const cranks = keyState === 'cranking' && mainFuseOk && groundOk;
  const running = keyState === 'running' && canRun;

  let starterCurrentA = 0;
  let batteryV = restingV;
  let alternatorV = 0;
  let alternatorA = 0;
  let rippleMvAc = 0;
  let groundDropV = 0;

  if (keyState === 'off') {
    batteryV = restingV;
  } else if (keyState === 'acc') {
    batteryV = restingV - (weak ? 0.25 : 0.15) - (groundOk ? 0 : 0.5);
  } else if (keyState === 'cranking') {
    if (cranks) {
      starterCurrentA = weak ? 135 : 185;
      batteryV = weak ? 9.4 : 10.2;
    } else {
      // Relay clicks but no high-current circuit is completed.
      batteryV = restingV - 0.25;
    }
  } else if (running) {
    const output = alternatorOutput(fault, rpm > 0 ? rpm : 750);
    alternatorV = output.volts;
    rippleMvAc = output.rippleMvAc;
    batteryV = Math.max(restingV, alternatorV - 0.04);
    if (overcharge) alternatorA = round(52 + throttle * 0.2);
    else if (weak) alternatorA = round(40 + throttle * 0.15);
    else alternatorA = round(26 + throttle * 0.28);
  } else if (keyState === 'running') {
    // Key is in RUN but the engine cannot run due to the injected fault.
    batteryV = restingV - (groundOk ? 0.35 : 0.9);
  }

  if (!groundOk) groundDropV = keyState === 'off' ? 0 : keyState === 'cranking' ? 2.6 : 1.4;

  const fuseFeed =
    mainFuseOk && (keyState === 'acc' || keyState === 'cranking' || running)
      ? keyState === 'cranking' && cranks
        ? 185
        : running
          ? 1.5
          : 7.5
      : 0;
  const ignitionFeed =
    mainFuseOk
      ? keyState === 'cranking' && cranks
        ? 18
        : running
          ? 4.5
          : keyState === 'acc'
            ? 6
            : keyState === 'cranking'
              ? 1.2
              : 0
      : 0;
  const relayToStarter = cranks ? starterCurrentA : 0;
  const groundReturn =
    groundOk
      ? keyState === 'cranking' && cranks
        ? starterCurrentA
        : running
          ? alternatorA
          : keyState === 'acc'
            ? 6
            : 0
      : 0;

  const segments: Record<FlowSegmentId, FlowSegment> = {} as Record<FlowSegmentId, FlowSegment>;
  const assign = (id: FlowSegmentId, currentA: number, reverse = false): void => {
    segments[id] = segment(id, currentA, reverse);
  };
  assign('batteryToStarter', keyState === 'cranking' && cranks ? starterCurrentA : 0);
  assign('batteryToFuse', fuseFeed);
  assign('fuseToIgnition', ignitionFeed);
  assign(
    'ignitionToStarterRelay',
    mainFuseOk && groundOk && keyState === 'cranking'
      ? cranks
        ? 16
        : 1.2
      : running
        ? 1.2
        : 0,
  );
  assign('starterRelayToStarter', relayToStarter);
  assign('alternatorToBattery', running ? alternatorA : 0);
  assign('groundReturn', groundReturn, true);
  assign('ecmToSensors', mainFuseOk && groundOk && (keyState === 'acc' || keyState === 'running') ? 1.8 : 0);
  assign('ecmToInjectors', running ? 4.6 : 0);
  assign('ecmToCoils', running ? (coil2Ok ? 6.8 : 4.2) : 0);
  assign('fuelPumpFeed', fuelPumpOk && mainFuseOk && groundOk && (keyState === 'acc' || keyState === 'running') ? (running ? 5.8 : 4.9) : 0);

  // Guarantee every segment exists (defensive for future edits).
  for (const id of SEGMENT_IDS) {
    if (!segments[id]) segments[id] = segment(id, 0);
  }

  return {
    keyState,
    fault,
    batteryV: round(batteryV, 2),
    restingV,
    starterCurrentA,
    alternatorV: round(alternatorV, 2),
    alternatorA: round(alternatorA, 2),
    rippleMvAc,
    groundDropV,
    mainFuseOk,
    groundOk,
    fuelPumpOk,
    ckpOk,
    coil2Ok,
    headlightV: round(Math.max(0, batteryV - (groundOk ? 0 : 0.4)), 2),
    canRun,
    segments,
  };
}
