/**
 * AutoFix AI - Battery / Starting / Charging circuit engine.
 *
 * SIMULATED DATA: this is a training simulator. All readings are generated
 * from a simplified Ohm's-law model for education and do not represent
 * real-world measurements. Typical values should be validated by an
 * automotive instructor.
 *
 * Topology (simplified):
 *
 *   BAT_NEG (0 V reference) --[Rg ground strap]-- STARTER_BODY / ALT_GND
 *   BAT_POS --[Rc positive cable]-- JUNCTION (= STARTER_POS = ALT_BPLUS)
 *   Starter motor (Rs) sits between JUNCTION and STARTER_BODY.
 *
 * Three key states:
 *   off      - no current; every positive node sits at battery EMF
 *              (a loose terminal or bad ground is INVISIBLE here).
 *   cranking - one series loop: I = EMF / (Rb + Rc + Rs + Rg).
 *   running  - starter disconnected; the alternator drives the junction and
 *              pushes a charging current into the battery. If the alternator
 *              is dead the battery alone feeds the loads.
 */

export type KeyState = 'off' | 'cranking' | 'running';

export type NodeId =
  | 'BAT_NEG'
  | 'BAT_POS'
  | 'STARTER_POS'
  | 'STARTER_BODY'
  | 'ALT_BPLUS'
  | 'ALT_GND';

/** Alias kept for code that imports `Node`. */
export type Node = NodeId;

export const NODES: readonly NodeId[] = [
  'BAT_NEG',
  'BAT_POS',
  'STARTER_POS',
  'STARTER_BODY',
  'ALT_BPLUS',
  'ALT_GND',
] as const;

// ---- Resistances (ohms) ----
export const NORMAL_BATTERY_R = 0.008;
export const NORMAL_CABLE_R = 0.002;
export const NORMAL_STARTER_R = 0.05;
export const NORMAL_GROUND_R = 0.001;
export const LOOSE_TERMINAL_CABLE_R = 0.1;
export const BAD_GROUND_STRAP_R = 0.1;

// ---- Operating constants ----
export const ALTERNATOR_VOLTAGE = 14.2; // regulated output, healthy alternator
export const CHARGING_CURRENT_A = 10; // current into the battery when charging
export const LOAD_CURRENT_A = 15; // vehicle loads when the alternator is dead
export const NOISE_V = 0.02; // +/- measurement noise when enabled

// ---- Typical limits used by the exercises ----
export const RESTING_HEALTHY_MIN_V = 12.4;
export const RESTING_HEALTHY_MAX_V = 12.8;
export const MIN_CRANKING_VOLTAGE_V = 9.6;
export const MAX_CABLE_DROP_V = 0.5; // positive side drop while cranking
export const MAX_GROUND_DROP_V = 0.3; // ground side drop while cranking
export const CHARGING_MIN_V = 13.8;
export const CHARGING_MAX_V = 14.7;

export type ScenarioKey =
  | 'healthy'
  | 'weakBattery'
  | 'looseTerminal'
  | 'badGround'
  | 'badAlternator';

export const SCENARIO_KEYS: readonly ScenarioKey[] = [
  'healthy',
  'weakBattery',
  'looseTerminal',
  'badGround',
  'badAlternator',
] as const;

export interface Scenario {
  key: ScenarioKey;
  /** Open-circuit battery voltage (V). */
  emf: number;
  /** Battery internal resistance (ohm). */
  batteryR: number;
  /** Positive cable + terminal resistance (ohm). */
  cableR: number;
  /** Starter motor resistance (ohm). */
  starterR: number;
  /** Ground strap resistance (ohm). */
  groundR: number;
  /** Alternator works (true) or has no output (false). */
  alternatorOk: boolean;
}

const BASE: Omit<Scenario, 'key'> = {
  emf: 12.6,
  batteryR: NORMAL_BATTERY_R,
  cableR: NORMAL_CABLE_R,
  starterR: NORMAL_STARTER_R,
  groundR: NORMAL_GROUND_R,
  alternatorOk: true,
};

const SCENARIOS: Record<ScenarioKey, Scenario> = {
  healthy: { key: 'healthy', ...BASE },
  weakBattery: { key: 'weakBattery', ...BASE, emf: 12.2, batteryR: 0.02 },
  looseTerminal: { key: 'looseTerminal', ...BASE, cableR: LOOSE_TERMINAL_CABLE_R },
  badGround: { key: 'badGround', ...BASE, groundR: BAD_GROUND_STRAP_R },
  badAlternator: { key: 'badAlternator', ...BASE, alternatorOk: false },
};

export function getScenario(key: ScenarioKey): Scenario {
  const s = SCENARIOS[key];
  if (!s) throw new Error(`Unknown scenario: ${String(key)}`);
  return { ...s };
}

export interface SolveOptions {
  /** Add +/- NOISE_V random noise to readings (UI only; keep off in tests). */
  noise?: boolean;
  /** Random source in [0,1). Defaults to Math.random. */
  random?: () => number;
}

export interface CircuitState {
  voltages: Record<NodeId, number>;
  /** Main loop current in amps (starter current when cranking, charge current when running). */
  currentA: number;
  /** Voltage lost in the positive cable/terminal (V). */
  cableDropV: number;
  /** Voltage lost in the ground strap (V). */
  groundDropV: number;
  /** Voltage across the starter motor (V). 0 when the starter is not connected. */
  starterVoltageV: number;
}

/** Solve the circuit for a scenario and key state (noise-free). */
export function solveCircuit(scenario: Scenario, keyState: KeyState): CircuitState {
  const { emf, batteryR: Rb, cableR: Rc, starterR: Rs, groundR: Rg } = scenario;

  if (keyState === 'off') {
    return {
      voltages: {
        BAT_NEG: 0,
        BAT_POS: emf,
        STARTER_POS: emf,
        STARTER_BODY: 0,
        ALT_BPLUS: emf,
        ALT_GND: 0,
      },
      currentA: 0,
      cableDropV: 0,
      groundDropV: 0,
      starterVoltageV: 0,
    };
  }

  if (keyState === 'cranking') {
    const i = emf / (Rb + Rc + Rs + Rg);
    const batPos = emf - i * Rb;
    const junction = batPos - i * Rc;
    const body = i * Rg;
    return {
      voltages: {
        BAT_NEG: 0,
        BAT_POS: batPos,
        STARTER_POS: junction,
        STARTER_BODY: body,
        ALT_BPLUS: junction,
        ALT_GND: body,
      },
      currentA: i,
      cableDropV: i * Rc,
      groundDropV: i * Rg,
      starterVoltageV: i * Rs,
    };
  }

  // running: starter is disconnected
  if (scenario.alternatorOk) {
    const i = CHARGING_CURRENT_A;
    const junction = ALTERNATOR_VOLTAGE;
    const batPos = junction - i * Rc;
    const body = i * Rg;
    return {
      voltages: {
        BAT_NEG: 0,
        BAT_POS: batPos,
        STARTER_POS: junction,
        STARTER_BODY: body,
        ALT_BPLUS: junction,
        ALT_GND: body,
      },
      currentA: i,
      cableDropV: i * Rc,
      groundDropV: i * Rg,
      starterVoltageV: 0,
    };
  }

  // running with a dead alternator: the battery feeds the loads
  const i = LOAD_CURRENT_A;
  const batPos = emf - i * Rb;
  const junction = batPos - i * Rc;
  const body = i * Rg;
  return {
    voltages: {
      BAT_NEG: 0,
      BAT_POS: batPos,
      STARTER_POS: junction,
      STARTER_BODY: body,
      ALT_BPLUS: junction,
      ALT_GND: body,
    },
    currentA: i,
    cableDropV: i * Rc,
    groundDropV: i * Rg,
    starterVoltageV: 0,
  };
}

/**
 * DC voltage reading of a meter with the RED probe on `red` and the BLACK
 * probe on `black`: V(red) - V(black). Swapped probes give a negative sign.
 */
export function readVoltage(
  scenario: Scenario,
  keyState: KeyState,
  red: NodeId,
  black: NodeId,
  options: SolveOptions = {},
): number {
  if (red === black) return 0;
  const { voltages } = solveCircuit(scenario, keyState);
  const v = voltages[red] - voltages[black];
  if (!options.noise) return v;
  const rnd = (options.random ?? Math.random)();
  return v + (rnd * 2 - 1) * NOISE_V;
}

export interface ReadingCheck {
  withinTolerance: boolean;
  errorMessage: string | null;
}

/** Compare a student's reading with the expected value. */
export function validateReading(
  measured: number,
  expected: number,
  tolerance = 0.05,
): ReadingCheck {
  const diff = measured - expected;
  if (Math.abs(diff) <= tolerance) return { withinTolerance: true, errorMessage: null };
  return {
    withinTolerance: false,
    errorMessage: diff > 0 ? 'Reading is higher than expected.' : 'Reading is lower than expected.',
  };
}
