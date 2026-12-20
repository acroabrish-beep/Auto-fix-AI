/**
 * AutoFix AI - Lighting circuit engine (Level 1 electrical diagnostics).
 *
 * SIMULATED DATA: educational model, not live vehicle measurements.
 *
 * Topology (series loop when the lamp switch is ON):
 *   BAT_POS --[battery]-- FUSE_IN --[fuse]-- FUSE_OUT
 *           --[relay contact]-- RELAY_OUT --[lamp switch]-- SWITCH_OUT
 *           --[bulb]-- BULB_NEG/CHASSIS_GND --[ground]-- BAT_NEG
 *
 * Open elements are solved as a very large resistance so a meter sees the
 * real symptoms: no current, full supply voltage across the open element and
 * 0 V downstream (or a floating ground when the ground path is open).
 */

export type LightingNodeId =
  | 'BAT_POS'
  | 'BAT_NEG'
  | 'FUSE_IN'
  | 'FUSE_OUT'
  | 'RELAY_IN'
  | 'RELAY_OUT'
  | 'SWITCH_IN'
  | 'SWITCH_OUT'
  | 'BULB_POS'
  | 'BULB_NEG'
  | 'CHASSIS_GND';

export const LIGHTING_NODES: readonly LightingNodeId[] = [
  'BAT_POS',
  'BAT_NEG',
  'FUSE_IN',
  'FUSE_OUT',
  'RELAY_IN',
  'RELAY_OUT',
  'SWITCH_IN',
  'SWITCH_OUT',
  'BULB_POS',
  'BULB_NEG',
  'CHASSIS_GND',
] as const;

export const LIGHTING_NODE_LABELS: Record<
  LightingNodeId,
  { label: string; labelAm: string; element: string }
> = {
  BAT_POS: { label: 'Battery +', labelAm: 'ባትሪ +', element: 'Battery positive post' },
  BAT_NEG: { label: 'Battery -', labelAm: 'ባትሪ -', element: 'Battery negative post' },
  FUSE_IN: { label: 'Fuse in', labelAm: 'ፊውዝ መግቢያ', element: 'Headlamp fuse supply' },
  FUSE_OUT: { label: 'Fuse out', labelAm: 'ፊውዝ መውጫ', element: 'Headlamp fuse output' },
  RELAY_IN: { label: 'Relay in', labelAm: 'ሪሌይ መግቢያ', element: 'Relay contact supply' },
  RELAY_OUT: { label: 'Relay out', labelAm: 'ሪሌይ መውጫ', element: 'Relay contact output' },
  SWITCH_IN: { label: 'Switch in', labelAm: 'ስዊች መግቢያ', element: 'Lamp switch input' },
  SWITCH_OUT: { label: 'Switch out', labelAm: 'ስዊች መውጫ', element: 'Lamp switch output' },
  BULB_POS: { label: 'Bulb +', labelAm: 'ቡልብ +', element: 'Headlamp bulb supply' },
  BULB_NEG: { label: 'Bulb -', labelAm: 'ቡልብ -', element: 'Headlamp bulb ground side' },
  CHASSIS_GND: { label: 'Chassis ground', labelAm: 'የቻሲስ መሬት', element: 'Chassis ground point' },
};

export type LightingScenarioKey =
  | 'healthy'
  | 'openFuse'
  | 'faultyRelay'
  | 'openBulb'
  | 'badGround'
  | 'openGround'
  | 'highResistanceSwitch'
  | 'weakBattery';

export const LIGHTING_SCENARIO_KEYS: readonly LightingScenarioKey[] = [
  'healthy',
  'openFuse',
  'faultyRelay',
  'openBulb',
  'badGround',
  'openGround',
  'highResistanceSwitch',
  'weakBattery',
] as const;

export interface LightingScenario {
  key: LightingScenarioKey;
  emf: number;
  batteryR: number;
  fuseR: number;
  relayR: number;
  switchR: number;
  bulbR: number;
  groundR: number;
}

export const LIGHTING_SCENARIO_LABELS: Record<
  LightingScenarioKey,
  { label: string; labelAm: string; hint: string }
> = {
  healthy: { label: 'Healthy lighting circuit', labelAm: 'ጤናማ የመብራት ዑደት', hint: 'The lamp should shine brightly.' },
  openFuse: { label: 'Open headlamp fuse', labelAm: 'የተቦረቦረ የመብራት ፊውዝ', hint: 'No lamp, no voltage after the fuse.' },
  faultyRelay: { label: 'Faulty relay contact', labelAm: 'የተበላሸ ሪሌይ', hint: 'Voltage at the relay input but not at its output.' },
  openBulb: { label: 'Open bulb filament', labelAm: 'የተቦረቦረ ቡልብ', hint: 'Full voltage at the bulb supply but no light.' },
  badGround: { label: 'Corroded ground', labelAm: 'የተበላሸ መሬት', hint: 'The bulb ground sits above 0 V under load.' },
  openGround: { label: 'Open ground strap', labelAm: 'የተቋረጠ መሬት', hint: 'The ground point floats at supply voltage.' },
  highResistanceSwitch: { label: 'High-resistance switch', labelAm: 'ከፍተኛ ተቃውሞ ያለው ስዊች', hint: 'A large drop across the switch dims the lamp.' },
  weakBattery: { label: 'Weak battery', labelAm: 'ደካማ ባትሪ', hint: 'Low supply voltage in every state.' },
};

const BASE: Omit<LightingScenario, 'key'> = {
  emf: 12.6,
  batteryR: 0.01,
  fuseR: 0.05,
  relayR: 0.02,
  switchR: 0.01,
  bulbR: 2.4,
  groundR: 0.01,
};

const OPEN_R = 1e9;

const SCENARIOS: Record<LightingScenarioKey, LightingScenario> = {
  healthy: { key: 'healthy', ...BASE },
  openFuse: { key: 'openFuse', ...BASE, fuseR: OPEN_R },
  faultyRelay: { key: 'faultyRelay', ...BASE, relayR: OPEN_R },
  openBulb: { key: 'openBulb', ...BASE, bulbR: OPEN_R },
  badGround: { key: 'badGround', ...BASE, groundR: 0.1 },
  openGround: { key: 'openGround', ...BASE, groundR: OPEN_R },
  highResistanceSwitch: { key: 'highResistanceSwitch', ...BASE, switchR: 0.5 },
  weakBattery: { key: 'weakBattery', ...BASE, emf: 11.2 },
};

export function getLightingScenario(key: LightingScenarioKey): LightingScenario {
  const scenario = SCENARIOS[key];
  if (!scenario) throw new Error(`Unknown lighting scenario: ${String(key)}`);
  return { ...scenario };
}

export interface LightingState {
  voltages: Record<LightingNodeId, number>;
  currentA: number;
  fuseDropV: number;
  relayDropV: number;
  switchDropV: number;
  bulbDropV: number;
  groundDropV: number;
  bulbLit: boolean;
}

export function solveLighting(scenario: LightingScenario, switchOn: boolean): LightingState {
  const effectiveSwitchR = switchOn ? scenario.switchR : OPEN_R;
  const totalR =
    scenario.batteryR +
    scenario.fuseR +
    scenario.relayR +
    effectiveSwitchR +
    scenario.bulbR +
    scenario.groundR;
  const currentA = scenario.emf / totalR;

  const batPos = scenario.emf - currentA * scenario.batteryR;
  const fuseIn = batPos;
  const fuseOut = fuseIn - currentA * scenario.fuseR;
  const relayIn = fuseOut;
  const relayOut = relayIn - currentA * scenario.relayR;
  const switchIn = relayOut;
  const switchOut = switchIn - currentA * effectiveSwitchR;
  const bulbPos = switchOut;
  const bulbNeg = bulbPos - currentA * scenario.bulbR;
  const chassisGnd = bulbNeg;

  const bulbDropV = bulbPos - bulbNeg;
  return {
    voltages: {
      BAT_POS: batPos,
      BAT_NEG: 0,
      FUSE_IN: fuseIn,
      FUSE_OUT: fuseOut,
      RELAY_IN: relayIn,
      RELAY_OUT: relayOut,
      SWITCH_IN: switchIn,
      SWITCH_OUT: switchOut,
      BULB_POS: bulbPos,
      BULB_NEG: bulbNeg,
      CHASSIS_GND: chassisGnd,
    },
    currentA,
    fuseDropV: currentA * scenario.fuseR,
    relayDropV: currentA * scenario.relayR,
    switchDropV: currentA * effectiveSwitchR,
    bulbDropV,
    groundDropV: currentA * scenario.groundR,
    bulbLit: bulbDropV > 6 && currentA > 0.5,
  };
}

export function readLightingVoltage(
  scenario: LightingScenario,
  switchOn: boolean,
  red: LightingNodeId,
  black: LightingNodeId
): number {
  if (red === black) return 0;
  const { voltages } = solveLighting(scenario, switchOn);
  return voltages[red] - voltages[black];
}

/** Resistance measurements are only meaningful with the lamp switch OFF. */
export function readLightingResistance(
  scenario: LightingScenario,
  red: LightingNodeId,
  black: LightingNodeId
): number {
  const pair = (a: LightingNodeId, b: LightingNodeId): boolean =>
    (red === a && black === b) || (red === b && black === a);

  if (red === black) return 0;
  if (pair('FUSE_IN', 'FUSE_OUT')) return scenario.fuseR;
  if (pair('RELAY_IN', 'RELAY_OUT')) return scenario.relayR;
  if (pair('BULB_POS', 'BULB_NEG')) return scenario.bulbR;
  if (pair('CHASSIS_GND', 'BAT_NEG')) return scenario.groundR;
  return 999; // not modelled as a resistance path
}

export function readLightingContinuity(
  scenario: LightingScenario,
  red: LightingNodeId,
  black: LightingNodeId
): boolean {
  const resistance = readLightingResistance(scenario, red, black);
  return Number.isFinite(resistance) && resistance < 2;
}

export interface LightingDiagnosisOption {
  key: LightingScenarioKey;
  label: string;
  labelAm: string;
}

export const LIGHTING_DIAGNOSIS_OPTIONS: readonly LightingDiagnosisOption[] = (
  LIGHTING_SCENARIO_KEYS.filter((key) => key !== 'healthy') as LightingScenarioKey[]
).map((key) => ({
  key,
  label: LIGHTING_SCENARIO_LABELS[key].label,
  labelAm: LIGHTING_SCENARIO_LABELS[key].labelAm,
}));

export function checkLightingDiagnosis(
  actual: LightingScenarioKey,
  guess: LightingScenarioKey
): { correct: boolean; explanation: string; explanationAm: string } {
  if (actual === guess) {
    return {
      correct: true,
      explanation: `Correct: ${LIGHTING_SCENARIO_LABELS[actual].label}. ${LIGHTING_SCENARIO_LABELS[actual].hint}`,
      explanationAm: `ትክክል፦ ${LIGHTING_SCENARIO_LABELS[actual].labelAm}።`,
    };
  }
  return {
    correct: false,
    explanation: `Not quite. Measured symptoms point to ${LIGHTING_SCENARIO_LABELS[actual].label}, not ${LIGHTING_SCENARIO_LABELS[guess].label}.`,
    explanationAm: `ትክክል አይደለም። ምልክቶቹ የሚያመለክቱት ${LIGHTING_SCENARIO_LABELS[actual].labelAm} ነው፣ ${LIGHTING_SCENARIO_LABELS[guess].labelAm} አይደለም።`,
  };
}

/** Deterministic-friendly random fault picker for the student exercise. */
export function pickRandomLightingFault(random: () => number = Math.random): LightingScenarioKey {
  const faults = LIGHTING_SCENARIO_KEYS.filter((key) => key !== 'healthy');
  return faults[Math.floor(random() * faults.length) % faults.length];
}
