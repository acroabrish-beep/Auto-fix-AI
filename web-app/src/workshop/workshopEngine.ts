import {
  readContinuity,
  readResistance,
  readVoltage,
  type KeyState,
  type NodeId,
  type Scenario,
} from '../lab/engine/circuit';
import type { WorkshopPartId } from './workshopData';

/**
 * Bridge between the 3D workshop and the verified electrical engine.
 * The 3D layer never stores a voltage, resistance or trouble-code value.
 */

export const PART_NODE: Partial<Record<WorkshopPartId, NodeId>> = {
  batteryPositive: 'BAT_POS',
  batteryNegative: 'BAT_NEG',
  starterSolenoid: 'STARTER_POS',
  starterCase: 'STARTER_BODY',
  alternatorBPlus: 'ALT_BPLUS',
  alternatorCase: 'ALT_GND',
};

export const ELECTRICAL_TEST_POINTS: readonly WorkshopPartId[] = [
  'batteryPositive',
  'batteryNegative',
  'starterSolenoid',
  'starterCase',
  'alternatorBPlus',
  'alternatorCase',
] as const;

export function nodeForPart(partId: WorkshopPartId | null): NodeId | null {
  if (!partId) return null;
  return PART_NODE[partId] ?? null;
}

export function isElectricalTestPoint(partId: WorkshopPartId | null): boolean {
  return nodeForPart(partId) !== null;
}

export function batteryVoltage(scenario: Scenario, keyState: KeyState): number {
  return readVoltage(scenario, keyState, 'BAT_POS', 'BAT_NEG');
}

export function measureDcVoltage(
  scenario: Scenario,
  keyState: KeyState,
  redPart: WorkshopPartId | null,
  blackPart: WorkshopPartId | null,
  options: { noise?: boolean; random?: () => number } = {},
): number | null {
  const red = nodeForPart(redPart);
  const black = nodeForPart(blackPart);
  if (!red || !black) return null;

  return readVoltage(scenario, keyState, red, black, {
    noise: options.noise ?? false,
    random: options.random,
  });
}

export type MeterMode = 'dc_voltage' | 'voltage_drop' | 'resistance' | 'continuity';

export interface VoltageDropSpec {
  limitMv: number;
  isGroundPath: boolean;
}

export interface MeterReading {
  mode: MeterMode;
  value: number | boolean | null;
  display: string;
  unit: string;
  error: string | null;
  redNode: NodeId | null;
  blackNode: NodeId | null;
  /** Present in voltage-drop mode: the applicable limit and whether it is a ground path. */
  voltageDrop?: VoltageDropSpec & { inSpec: boolean };
}

/**
 * Voltage-drop limits follow the circuit engine's documented constants:
 * 0.3 V on a ground return and 0.5 V on the positive feed while cranking.
 */
export function voltageDropSpec(redNode: NodeId, blackNode: NodeId): VoltageDropSpec {
  const groundNodes: NodeId[] = ['BAT_NEG', 'STARTER_BODY', 'ALT_GND'];
  const isGroundPath =
    groundNodes.includes(redNode) || groundNodes.includes(blackNode);
  return { limitMv: isGroundPath ? 300 : 500, isGroundPath };
}

export function formatVoltage(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '----';
  return `${value.toFixed(2)} V`;
}

export function formatResistance(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return 'OL';
  if (value >= 999) return '999 Ω';
  return `${value.toFixed(3)} Ω`;
}

export function measureMeter(args: {
  mode: MeterMode;
  scenario: Scenario;
  keyState: KeyState;
  redPart: WorkshopPartId | null;
  blackPart: WorkshopPartId | null;
  noise?: boolean;
  random?: () => number;
}): MeterReading {
  const redNode = nodeForPart(args.redPart);
  const blackNode = nodeForPart(args.blackPart);

  if (!redNode || !blackNode) {
    return {
      mode: args.mode,
      value: null,
      display: '----',
      unit: args.mode === 'dc_voltage' ? 'V' : args.mode === 'resistance' ? 'Ω' : '',
      error: 'Place both probes on electrical test points.',
      redNode,
      blackNode,
    };
  }

  if (args.mode === 'dc_voltage' || args.mode === 'voltage_drop') {
    const value = readVoltage(args.scenario, args.keyState, redNode, blackNode, {
      noise: args.noise ?? false,
      random: args.random,
    });
    if (args.mode === 'voltage_drop') {
      const spec = voltageDropSpec(redNode, blackNode);
      const dropMv = value * 1000;
      return {
        mode: args.mode,
        value,
        display: `${dropMv.toFixed(0)} mV`,
        unit: 'mV',
        error: null,
        redNode,
        blackNode,
        voltageDrop: { ...spec, inSpec: Math.abs(dropMv) <= spec.limitMv },
      };
    }
    return {
      mode: args.mode,
      value,
      display: formatVoltage(value),
      unit: 'V',
      error: null,
      redNode,
      blackNode,
    };
  }

  // Resistance and continuity are only safe with the circuit de-energised.
  if (args.keyState !== 'off') {
    return {
      mode: args.mode,
      value: null,
      display: '----',
      unit: args.mode === 'resistance' ? 'Ω' : '',
      error: 'Turn the ignition OFF before measuring resistance or continuity.',
      redNode,
      blackNode,
    };
  }

  if (args.mode === 'resistance') {
    const value = readResistance(args.scenario, redNode, blackNode);
    return {
      mode: args.mode,
      value: Number.isFinite(value) ? value : null,
      display: formatResistance(value),
      unit: 'Ω',
      error: null,
      redNode,
      blackNode,
    };
  }

  const beep = readContinuity(args.scenario, redNode, blackNode);
  return {
    mode: args.mode,
    value: beep,
    display: beep ? 'BEEP' : 'OPEN',
    unit: '',
    error: null,
    redNode,
    blackNode,
  };
}

export interface DtcClearResult {
  cleared: boolean;
  remaining: string[];
  message: string;
}

/**
 * DTCs are stored by the simulated ECU for as long as the physical fault is
 * present. Clearing is therefore only allowed when the scenario has no codes
 * left (i.e. the circuit has been repaired). This mirrors the real rule that a
 * scan tool cannot permanently erase a code while the fault keeps re-tripping.
 */
export function attemptClearDtcs(scenario: Scenario): DtcClearResult {
  if (scenario.dtcs.length > 0) {
    return {
      cleared: false,
      remaining: [...scenario.dtcs],
      message: `Cannot clear ${scenario.dtcs.join(', ')}: the physical fault is still present. Repair the circuit first.`,
    };
  }
  return { cleared: true, remaining: [], message: 'DTC memory cleared. No stored codes.' };
}

export function shouldShowBatteryWarning(
  scenario: Scenario,
  keyState: KeyState,
  voltage: number,
): boolean {
  if (scenario.dtcs.length > 0) return true;
  if (keyState === 'off' || keyState === 'acc') return voltage < 12.4;
  if (keyState === 'cranking') return voltage < 9.6;
  return voltage < 13.8 || voltage > 14.7;
}
