import type { CorollaTransmission } from './corollaData';

export type CorollaKeyState = 'off' | 'ignition_on' | 'cranking' | 'running' | 'stalled';
export type CorollaEngineState = CorollaKeyState;
export type CorollaSimulationFault =
  | 'none'
  | 'weak_battery'
  | 'starter_circuit'
  | 'fuel_ignition'
  | 'sensor_signal';

export type CorollaManualGear = 'N' | '1' | '2' | '3' | '4' | '5' | 'R';
export type CorollaAutomaticGear = 'P' | 'R' | 'N' | 'D' | '2' | 'L';
export type CorollaGear = CorollaManualGear | CorollaAutomaticGear;

export const COROLLA_MANUAL_GEARS: readonly CorollaManualGear[] = ['N', '1', '2', '3', '4', '5', 'R'];
export const COROLLA_AUTOMATIC_GEARS: readonly CorollaAutomaticGear[] = ['P', 'R', 'N', 'D', '2', 'L'];

export const COROLLA_CRANK_DURATION_MS = 900;
/** Simulated educational threshold only; not a Toyota specification. */
export const COROLLA_SIMULATED_START_BATTERY_MIN_V = 11.5;

const EDUCATIONAL_FINAL_DRIVE = 4.0;
const EDUCATIONAL_TIRE_CIRCUMFERENCE_M = 1.9;
const EDUCATIONAL_DRIVE_RATIOS: Record<string, number> = {
  '1': 3.6,
  '2': 2.1,
  '3': 1.45,
  '4': 1.0,
  '5': 0.8,
  R: 3.7,
  D: 0.78,
  L: 2.4,
};

export const COROLLA_DRIVE_RATIO_NOTE =
  'Educational ratio approximation only — not verified C59/A245E gear-ratio specifications.';

export const COROLLA_SIMULATION_FAULT_OPTIONS: readonly { id: CorollaSimulationFault; label: string; summary: string }[] = [
  { id: 'none', label: 'None — healthy start', summary: 'All simulated start conditions are available.' },
  { id: 'weak_battery', label: 'Weak battery', summary: 'Battery can power ignition but cannot sustain starter cranking.' },
  { id: 'starter_circuit', label: 'Starter control circuit fault', summary: 'Starter relay/control path does not engage the starter.' },
  { id: 'fuel_ignition', label: 'Fuel or ignition unavailable', summary: 'Starter cranks but the engine does not fire and stalls.' },
  { id: 'sensor_signal', label: 'Required sensor signal missing', summary: 'Cranks normally but ECM lacks a required start signal and stalls.' },
];

export interface CorollaSimulationInput {
  keyState: CorollaKeyState;
  throttlePct: number;
  secondsRunning?: number;
  fault?: CorollaSimulationFault;
  transmission?: CorollaTransmission;
  gear?: CorollaGear;
  clutchPressed?: boolean;
  drivingEnabled?: boolean;
}

export interface CorollaSimulationSnapshot {
  sourceLabel: 'EDUCATIONAL_SIMULATION';
  keyState: CorollaKeyState;
  engineStateLabel: string;
  throttlePct: number;
  rpm: number;
  speedKph: number;
  coolantC: number;
  oilPressureKpa: number;
  batteryV: number;
  alternatorA: number;
  starterCurrentA: number;
  intakeGps: number;
  fuelTrimPct: number;
  fanOn: boolean;
  starterEngaged: boolean;
  fault: CorollaSimulationFault;
  transmission: CorollaTransmission;
  gear: CorollaGear;
  clutchPressed: boolean;
  drivingEnabled: boolean;
  driving: boolean;
}

export const COROLLA_SIMULATION_DISCLAIMER =
  'Educational simulation data only — not live ECU telemetry, not a real vehicle measurement.';

export function getCorollaEngineStateLabel(state: CorollaKeyState): string {
  switch (state) {
    case 'off':
      return 'OFF';
    case 'ignition_on':
      return 'IGNITION ON';
    case 'cranking':
      return 'CRANKING';
    case 'running':
      return 'RUNNING';
    case 'stalled':
      return 'STALLED / FAILED TO START';
  }
}

export function defaultCorollaGear(transmission: CorollaTransmission): CorollaGear {
  return transmission === 'A245E' ? 'P' : 'N';
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round(value: number, digits = 1): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export type CorollaStartConditionId =
  | 'ignition_state'
  | 'battery'
  | 'starter_circuit'
  | 'fuel_ignition'
  | 'sensor_signals';

export interface CorollaStartCondition {
  id: CorollaStartConditionId;
  label: string;
  satisfied: boolean;
  detail: string;
}

export interface CorollaStartAttemptInput {
  keyState: CorollaKeyState;
  fault?: CorollaSimulationFault;
  clutchPressed?: boolean;
  transmission?: CorollaTransmission;
  gear?: CorollaGear;
}

export interface CorollaStartEvaluation {
  conditions: CorollaStartCondition[];
  canStart: boolean;
  failedConditions: CorollaStartCondition[];
  explanation: string;
}

export function evaluateCorollaStartConditions(input: CorollaStartAttemptInput): CorollaStartEvaluation {
  const fault = input.fault ?? 'none';
  const transmission = input.transmission ?? 'C59';
  const gear = input.gear ?? defaultCorollaGear(transmission);
  const clutchPressed = Boolean(input.clutchPressed);

  const ignitionSatisfied = input.keyState === 'ignition_on';
  const batterySatisfied = fault !== 'weak_battery';
  const gearInterlockSatisfied =
    transmission === 'C59' ? clutchPressed : gear === 'P' || gear === 'N';
  const starterSatisfied = fault !== 'starter_circuit' && gearInterlockSatisfied;
  const fuelIgnitionSatisfied = fault !== 'fuel_ignition';
  const sensorSatisfied = fault !== 'sensor_signal';

  const starterDetail =
    fault === 'starter_circuit'
      ? 'Starter control circuit fault is active; starter relay/signal path does not engage.'
      : transmission === 'C59' && !clutchPressed
        ? 'C59 clutch start switch (C8) requires the clutch pedal to be pressed before cranking.'
        : transmission === 'A245E' && gear !== 'P' && gear !== 'N'
          ? `A245E park/neutral position switch (A2) requires P or N before cranking (currently ${gear}).`
          : transmission === 'C59'
            ? 'Clutch pedal is pressed; C59 start interlock is satisfied.'
            : `A245E selector is in ${gear}; park/neutral start interlock is satisfied.`;

  const conditions: CorollaStartCondition[] = [
    {
      id: 'ignition_state',
      label: 'Ignition state',
      satisfied: ignitionSatisfied,
      detail: ignitionSatisfied
        ? 'Ignition switch is at IGNITION ON; START request can be accepted.'
        : `Key state is ${getCorollaEngineStateLabel(input.keyState)}. Turn the ignition ON before pressing START.`,
    },
    {
      id: 'battery',
      label: 'Battery',
      satisfied: batterySatisfied,
      detail: batterySatisfied
        ? 'Simulated battery voltage is above the educational cranking threshold (11.5 V).'
        : 'Weak battery selected: simulated voltage is below the educational cranking threshold, so the starter cannot crank normally.',
    },
    {
      id: 'starter_circuit',
      label: 'Starter circuit & interlock',
      satisfied: starterSatisfied,
      detail: starterDetail,
    },
    {
      id: 'fuel_ignition',
      label: 'Fuel & ignition availability',
      satisfied: fuelIgnitionSatisfied,
      detail: fuelIgnitionSatisfied
        ? 'Simulated fuel injection and ignition are available.'
        : 'Fuel/ignition fault is active: the starter may crank but combustion cannot sustain RUNNING.',
    },
    {
      id: 'sensor_signals',
      label: 'Required sensor signals',
      satisfied: sensorSatisfied,
      detail: sensorSatisfied
        ? 'CKP/CMP and required engine-control signals are available to the ECM.'
        : 'Required sensor signal fault is active: cranking may occur, but the ECM cannot synchronise/run the engine.',
    },
  ];

  const failedConditions = conditions.filter((condition) => !condition.satisfied);
  const canStart = failedConditions.length === 0;
  const explanation = buildStartExplanation({ conditions, failedConditions, canStart, transmission, gear, clutchPressed, fault });
  return { conditions, canStart, failedConditions, explanation };
}

function buildStartExplanation(args: {
  conditions: CorollaStartCondition[];
  failedConditions: CorollaStartCondition[];
  canStart: boolean;
  transmission: CorollaTransmission;
  gear: CorollaGear;
  clutchPressed: boolean;
  fault: CorollaSimulationFault;
}): string {
  const { failedConditions, canStart, transmission, gear, clutchPressed, fault } = args;
  if (canStart) {
    return 'All simulated start conditions are satisfied: correct ignition state, battery, starter circuit/interlock, fuel/ignition and required sensor signals. The starter engages and the engine can transition to RUNNING.';
  }
  const ids = new Set(failedConditions.map((condition) => condition.id));
  if (ids.has('ignition_state')) {
    return 'START was not accepted: turn the ignition switch to IGNITION ON first, then press Key START.';
  }
  const parts: string[] = [];
  if (ids.has('battery')) {
    parts.push('Battery voltage is too low for reliable cranking (weak battery fault). Check battery state/charging and connections before retrying.');
  }
  if (ids.has('starter_circuit')) {
    if (fault === 'starter_circuit') {
      parts.push('The starter control circuit fault prevents starter engagement. Inspect the starter relay/control path and related circuit 52 wiring.');
    } else if (transmission === 'C59' && !clutchPressed) {
      parts.push('The C59 clutch start switch circuit is open because the clutch pedal is released. Press the clutch pedal, then retry from IGNITION ON.');
    } else if (transmission === 'A245E') {
      parts.push(`The A245E park/neutral position switch does not permit cranking in ${gear}. Move the selector to P or N, then retry from IGNITION ON.`);
    }
  }
  if (ids.has('fuel_ignition') || ids.has('sensor_signals')) {
    const reasons: string[] = [];
    if (ids.has('fuel_ignition')) reasons.push('fuel/ignition is unavailable');
    if (ids.has('sensor_signals')) reasons.push('a required engine sensor signal is missing');
    parts.push(`The starter can crank, but the engine will stall because ${reasons.join(' and ')}. The ECM cannot sustain combustion; inspect the related ignition/fuel/sensor branch.`);
  }
  return `Failed to start: ${parts.join(' ')}`;
}

export interface CorollaStartAttemptResolution {
  outcome: 'start_cranking' | 'crank_then_stall' | 'blocked';
  immediateState: 'cranking' | 'stalled' | null;
  evaluation: CorollaStartEvaluation;
  explanation: string;
}

/**
 * Pure start-request resolver. A blocked battery/starter/interlock fault goes
 * immediately to STALLED (no starter engagement); a crank-but-no-fire fault
 * enters CRANKING and should later be transitioned to STALLED by the caller.
 */
export function resolveCorollaStartAttempt(input: CorollaStartAttemptInput): CorollaStartAttemptResolution {
  const evaluation = evaluateCorollaStartConditions(input);
  if (!evaluation.conditions.find((condition) => condition.id === 'ignition_state')?.satisfied) {
    return {
      outcome: 'blocked',
      immediateState: null,
      evaluation,
      explanation: evaluation.explanation,
    };
  }
  const ids = new Set(evaluation.failedConditions.map((condition) => condition.id));
  if (ids.has('battery') || ids.has('starter_circuit')) {
    return {
      outcome: 'blocked',
      immediateState: 'stalled',
      evaluation,
      explanation: evaluation.explanation,
    };
  }
  if (ids.has('fuel_ignition') || ids.has('sensor_signals')) {
    return {
      outcome: 'crank_then_stall',
      immediateState: 'cranking',
      evaluation,
      explanation: evaluation.explanation,
    };
  }
  return {
    outcome: 'start_cranking',
    immediateState: 'cranking',
    evaluation,
    explanation: evaluation.explanation,
  };
}

export interface CorollaGearShiftValidationInput {
  transmission: CorollaTransmission;
  currentGear: CorollaGear;
  targetGear: CorollaGear;
  clutchPressed?: boolean;
  speedKph?: number;
}

export interface CorollaGearShiftValidation {
  allowed: boolean;
  reason: string;
}

export function validateCorollaGearShift(input: CorollaGearShiftValidationInput): CorollaGearShiftValidation {
  const { transmission, currentGear, targetGear } = input;
  const clutchPressed = Boolean(input.clutchPressed);
  const speedKph = Math.max(0, input.speedKph ?? 0);
  if (transmission === 'C59') {
    if (!COROLLA_MANUAL_GEARS.includes(targetGear as CorollaManualGear)) {
      return { allowed: false, reason: `A245E selector position ${targetGear} is not part of the C59 5-speed manual gate.` };
    }
    if (targetGear === currentGear) {
      return { allowed: true, reason: `C59 remains in ${targetGear}.` };
    }
    if (!clutchPressed) {
      return { allowed: false, reason: 'Press the clutch pedal before changing a C59 manual gear. Shifting without clutch depression is blocked in this training simulation.' };
    }
    if (targetGear === 'R' && speedKph > 2) {
      return { allowed: false, reason: 'Stop the vehicle before selecting Reverse in the C59 transaxle.' };
    }
    if (currentGear === 'R' && targetGear !== 'R' && speedKph > 2) {
      return { allowed: false, reason: 'Stop the vehicle before leaving Reverse in the C59 transaxle.' };
    }
    return { allowed: true, reason: `Clutch pressed: C59 shifted ${currentGear} → ${targetGear}.` };
  }
  if (!COROLLA_AUTOMATIC_GEARS.includes(targetGear as CorollaAutomaticGear)) {
    return { allowed: false, reason: `Gear ${targetGear} is not part of the A245E automatic selector (P/R/N/D/2/L).` };
  }
  if (targetGear === currentGear) {
    return { allowed: true, reason: `A245E remains in ${targetGear}.` };
  }
  if ((targetGear === 'P' || targetGear === 'R') && speedKph > 2) {
    return { allowed: false, reason: `Stop the vehicle before selecting ${targetGear} in the A245E automatic transaxle.` };
  }
  return { allowed: true, reason: `A245E selector moved ${currentGear} → ${targetGear}.` };
}

export function computeEducationalSpeedKph(rpm: number, gear: CorollaGear, throttlePct: number): number {
  const ratio = EDUCATIONAL_DRIVE_RATIOS[gear];
  if (!ratio || throttlePct <= 0) return 0;
  const drivingRpm = Math.max(0, rpm - 700);
  const wheelKph = (drivingRpm / (ratio * EDUCATIONAL_FINAL_DRIVE)) * EDUCATIONAL_TIRE_CIRCUMFERENCE_M * 60 / 1000;
  return round(clamp(wheelKph, 0, 220), 1);
}

const IDLE_RPM = 750;
const REDLINE_RPM = 6000;

/**
 * Deterministic educational simulation for the 2004 Corolla workshop.
 * These rules are intentionally simple, visible and clearly labeled as
 * simulated. They are not documented OEM calibration values.
 */
export function computeCorollaSimulation(input: CorollaSimulationInput): CorollaSimulationSnapshot {
  const throttlePct = round(clamp(Number.isFinite(input.throttlePct) ? input.throttlePct : 0, 0, 100), 0);
  const secondsRunning = Math.max(0, input.secondsRunning ?? 0);
  const keyState = input.keyState;
  const fault = input.fault ?? 'none';
  const transmission = input.transmission ?? 'C59';
  const gear = input.gear ?? defaultCorollaGear(transmission);
  const clutchPressed = Boolean(input.clutchPressed);
  const drivingEnabled = Boolean(input.drivingEnabled);
  const engineStateLabel = getCorollaEngineStateLabel(keyState);

  const base = {
    sourceLabel: 'EDUCATIONAL_SIMULATION' as const,
    keyState,
    engineStateLabel,
    throttlePct,
    fault,
    transmission,
    gear,
    clutchPressed,
    drivingEnabled,
  };

  if (keyState === 'off' || keyState === 'ignition_on' || keyState === 'stalled') {
    const batteryV =
      keyState === 'off'
        ? fault === 'weak_battery' ? 11.4 : 12.6
        : keyState === 'ignition_on'
          ? fault === 'weak_battery' ? 10.8 : 12.3
          : fault === 'weak_battery' ? 10.6 : 12.0;
    return {
      ...base,
      rpm: 0,
      speedKph: 0,
      coolantC: 28,
      oilPressureKpa: 0,
      batteryV,
      alternatorA: 0,
      starterCurrentA: 0,
      intakeGps: 0,
      fuelTrimPct: 0,
      fanOn: false,
      starterEngaged: false,
      driving: false,
    };
  }

  if (keyState === 'cranking') {
    return {
      ...base,
      rpm: 260,
      speedKph: 0,
      coolantC: 28,
      oilPressureKpa: 45,
      batteryV: fault === 'weak_battery' ? 8.8 : 10.2,
      alternatorA: 0,
      starterCurrentA: fault === 'weak_battery' ? 110 : 185,
      intakeGps: 1.8,
      fuelTrimPct: 0,
      fanOn: false,
      starterEngaged: true,
      driving: false,
    };
  }

  const rpm = Math.round(IDLE_RPM + (REDLINE_RPM - IDLE_RPM) * (throttlePct / 100));
  const coolantC = round(Math.min(90, 28 + secondsRunning * 2), 1);
  const oilPressureKpa =
    rpm >= 2600
      ? Math.round(294 + ((rpm - 2600) / (REDLINE_RPM - 2600)) * 160)
      : Math.round(145 + (rpm / 2600) * 140);
  const alternatorA = round(Math.min(90, 32 + throttlePct * 0.32), 0);
  const manualDrivingAllowed =
    transmission === 'C59' && !clutchPressed && ['1', '2', '3', '4', '5', 'R'].includes(gear);
  const automaticDrivingAllowed =
    transmission === 'A245E' && ['D', '2', 'L', 'R'].includes(gear);
  const driving = drivingEnabled && (manualDrivingAllowed || automaticDrivingAllowed);
  const speedKph = driving ? computeEducationalSpeedKph(rpm, gear, throttlePct) : 0;

  return {
    ...base,
    rpm,
    speedKph,
    coolantC,
    oilPressureKpa,
    batteryV: round(14.1 - throttlePct * 0.002, 1),
    alternatorA,
    starterCurrentA: 0,
    intakeGps: round(2.4 + throttlePct * 0.18, 2),
    fuelTrimPct: round(1.5 * Math.sin(secondsRunning / 2), 1),
    fanOn: coolantC >= 90 || throttlePct >= 65,
    starterEngaged: false,
    driving,
  };
}

export type CorollaTestPointId =
  | 'battery_pos'
  | 'battery_neg'
  | 'generator_bplus'
  | 'starter_s2'
  | 'engine_ground'
  | 'chassis_ground';

export interface CorollaTestPointDefinition {
  id: CorollaTestPointId;
  label: string;
  description: string;
  sourceNote: string;
}

export const COROLLA_TEST_POINTS: readonly CorollaTestPointDefinition[] = [
  {
    id: 'battery_pos',
    label: 'Battery positive (+)',
    description: 'Positive battery terminal / main supply point.',
    sourceNote: 'Circuits 52 & 56 — simulated probe location',
  },
  {
    id: 'battery_neg',
    label: 'Battery negative (−)',
    description: 'Negative battery terminal / reference ground.',
    sourceNote: 'Circuits 52 & 56 — simulated probe location',
  },
  {
    id: 'generator_bplus',
    label: 'Generator B+ output',
    description: 'Charging output from Generator G1/G2.',
    sourceNote: 'EWD533U charging — simulated probe location',
  },
  {
    id: 'starter_s2',
    label: 'Starter S2/S3 feed',
    description: 'Starter solenoid terminal referenced in Circuit 52.',
    sourceNote: 'EWD533U starting — simulated probe location',
  },
  {
    id: 'engine_ground',
    label: 'Engine ground (EC/IE)',
    description: 'Engine ground path referenced in Circuit 52.',
    sourceNote: 'EWD533U starting — simulated probe location',
  },
  {
    id: 'chassis_ground',
    label: 'Chassis ground reference',
    description: 'Body/chassis reference point for voltage drop exercises.',
    sourceNote: 'Educational simulation reference point',
  },
] as const;

export interface CorollaMeterReading {
  voltage: number;
  probePair: string;
  note: string;
}

const TEST_POINT_GAUGE_VOLTAGES: Record<CorollaTestPointId, Record<CorollaKeyState, number>> = {
  battery_pos: { off: 12.6, ignition_on: 12.3, cranking: 10.2, running: 14.1, stalled: 12.0 },
  battery_neg: { off: 0, ignition_on: 0, cranking: 0, running: 0, stalled: 0 },
  generator_bplus: { off: 12.5, ignition_on: 12.2, cranking: 10.1, running: 14.1, stalled: 11.9 },
  starter_s2: { off: 0, ignition_on: 0, cranking: 10.0, running: 14.0, stalled: 0 },
  engine_ground: { off: 0.02, ignition_on: 0.02, cranking: 0.35, running: 0.02, stalled: 0.02 },
  chassis_ground: { off: 0, ignition_on: 0, cranking: 0, running: 0, stalled: 0 },
};

function gaugeVoltage(
  point: CorollaTestPointId,
  keyState: CorollaKeyState,
  fault: CorollaSimulationFault,
): number {
  const base = TEST_POINT_GAUGE_VOLTAGES[point][keyState];
  if (fault !== 'weak_battery') return base;
  if (point === 'battery_pos' || point === 'generator_bplus') {
    if (keyState === 'ignition_on' || keyState === 'stalled' || keyState === 'cranking') {
      return Math.max(0, base - 1.8);
    }
  }
  return base;
}

/**
 * Simulated probe-to-probe DC voltage. Values are deliberately generated
 * from the same key-state simulation and are never presented as live data.
 * No connector pinout or real test-point geometry is claimed.
 */
export function measureCorollaDcVoltage(
  red: CorollaTestPointId,
  black: CorollaTestPointId,
  keyState: CorollaKeyState,
  fault: CorollaSimulationFault = 'none',
): CorollaMeterReading {
  const voltage = round(
    gaugeVoltage(red, keyState, fault) - gaugeVoltage(black, keyState, fault),
    2,
  );
  return {
    voltage: Object.is(voltage, -0) ? 0 : voltage,
    probePair: `${red} → ${black}`,
    note: 'Simulated DC voltage from the educational workshop model; not a live vehicle measurement.',
  };
}

export interface CorollaResistanceReading {
  probePair: string;
  resistanceLabel: string;
  continuity: boolean;
  ohms: number | null;
  warning: string | null;
  note: string;
}

/**
 * Educational connectivity/resistance model for the simulated Corolla test
 * points. The tiny ohm values below are illustrative continuity-model values
 * for teaching meter usage only; they are NOT Toyota resistance specifications
 * and must never be used as service data.
 */
const EDUCATIONAL_CONNECTIVITY_GROUPS: readonly (readonly CorollaTestPointId[])[] = [
  ['battery_pos', 'generator_bplus'],
  ['battery_neg', 'engine_ground', 'chassis_ground'],
  ['starter_s2'],
];

const EDUCATIONAL_PATH_OHMS: Partial<Record<string, number>> = {
  'battery_pos|generator_bplus': 0.1,
  'battery_neg|engine_ground': 0.25,
  'engine_ground|chassis_ground': 0.35,
  'battery_neg|chassis_ground': 0.15,
};

function educationalPathOhms(red: CorollaTestPointId, black: CorollaTestPointId): number | null {
  if (red === black) return 0;
  const group = EDUCATIONAL_CONNECTIVITY_GROUPS.find(
    (members) => members.includes(red) && members.includes(black),
  );
  if (!group) return null;
  const key = `${red}|${black}`;
  const reverse = `${black}|${red}`;
  return EDUCATIONAL_PATH_OHMS[key] ?? EDUCATIONAL_PATH_OHMS[reverse] ?? 0.2;
}

/**
 * Simulated resistance/continuity reading with probe-misconnection checks.
 * Resistance and continuity must only be measured on an unpowered circuit.
 */
export function measureCorollaResistance(
  red: CorollaTestPointId,
  black: CorollaTestPointId,
  keyState: CorollaKeyState,
): CorollaResistanceReading {
  const probePair = `${red} → ${black}`;
  const note =
    'Educational continuity/resistance approximation from the workshop model — not a verified OEM resistance specification and not a live measurement.';
  if (red === black) {
    return {
      probePair,
      resistanceLabel: '0.00 Ω (same point)',
      continuity: false,
      ohms: 0,
      warning: 'Probe misconnection: both probes are on the same test point. Move one probe to a different point.',
      note,
    };
  }
  if (keyState === 'ignition_on' || keyState === 'cranking' || keyState === 'running') {
    return {
      probePair,
      resistanceLabel: 'Invalid — circuit energized',
      continuity: false,
      ohms: null,
      warning:
        'Unsafe probe condition: the simulated circuit is energized. Switch the ignition OFF and isolate the circuit before resistance or continuity testing.',
      note,
    };
  }
  const ohms = educationalPathOhms(red, black);
  if (ohms === null) {
    return {
      probePair,
      resistanceLabel: 'O.L. (open circuit)',
      continuity: false,
      ohms: null,
      warning: null,
      note: `${note} No conductive path between the selected points in this educational model.`,
    };
  }
  return {
    probePair,
    resistanceLabel: `${ohms.toFixed(2)} Ω (educational model)`,
    continuity: true,
    ohms,
    warning: null,
    note,
  };
}
