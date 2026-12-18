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
 *   BAT_POS --[Rc positive cable]--[FUSE_IN--FUSE_OUT]-- JUNCTION
 *   JUNCTION = STARTER_POS = ALT_BPLUS
 *   Starter motor (Rs) sits between JUNCTION and STARTER_BODY.
 *
 * Key states:
 *   off      - no current; every positive node sits at battery EMF.
 *   acc      - accessories on; small constant load, no starter, no alternator.
 *   cranking - one series loop: I = EMF / (Rb + Rfuse + Rc + Rs + Rg).
 *   running  - starter disconnected; alternator drives the junction and
 *              pushes a charging current into the battery. If the alternator
 *              is dead the battery alone feeds the loads.
 *
 * Fuse-open: fuseOpen=true collapses the current to 0 in cranking/running
 * and all downstream nodes read 0 V when the ignition is on.
 */

export type KeyState = 'off' | 'acc' | 'cranking' | 'running';

export type NodeId =
  | 'BAT_NEG'
  | 'BAT_POS'
  | 'FUSE_IN'
  | 'FUSE_OUT'
  | 'STARTER_POS'
  | 'STARTER_BODY'
  | 'ALT_BPLUS'
  | 'ALT_GND';

/** Alias kept for code that imports `Node`. */
export type Node = NodeId;

export const NODES: readonly NodeId[] = [
  'BAT_NEG',
  'BAT_POS',
  'FUSE_IN',
  'FUSE_OUT',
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
export const NORMAL_FUSE_R = 0.001;       // negligible when intact
export const LOOSE_TERMINAL_CABLE_R = 0.1;
export const HIGH_RESISTANCE_TERMINAL_R = 0.5; // severe loose terminal
export const BAD_GROUND_STRAP_R = 0.1;
export const CHARGING_CIRCUIT_DROP_R = 0.3; // extra cable resistance while running

// ---- Operating constants ----
export const ALTERNATOR_VOLTAGE = 14.2;    // regulated output, healthy alternator
export const ALTERNATOR_OVERVOLTAGE = 15.5; // faulty regulator
export const ALTERNATOR_RIPPLE_V = 0.12;    // healthy AC ripple at running output
export const ALTERNATOR_HIGH_RIPPLE_V = 1.35; // explicit rectifier/diode fault ripple
export const MAX_NORMAL_AC_RIPPLE_V = 0.5;  // above this indicates excessive AC ripple
export const CHARGING_CURRENT_A = 10;      // current into battery when charging
export const LOAD_CURRENT_A = 15;          // vehicle loads when alternator is dead
export const ACC_LOAD_CURRENT_A = 3;       // accessories only (radio, lights)
export const NOISE_V = 0.02;               // +/- measurement noise when enabled

// ---- Typical limits used by the exercises ----
export const RESTING_HEALTHY_MIN_V = 12.4;
export const RESTING_HEALTHY_MAX_V = 12.8;
export const MIN_CRANKING_VOLTAGE_V = 9.6;
export const MAX_CABLE_DROP_V = 0.5;        // positive side drop while cranking
export const MAX_GROUND_DROP_V = 0.3;       // ground side drop while cranking
export const CHARGING_MIN_V = 13.8;
export const CHARGING_MAX_V = 14.7;

export type ScenarioKey =
  | 'healthy'
  | 'weakBattery'
  | 'dischargedBattery'
  | 'looseTerminal'
  | 'highResistanceTerminal'
  | 'badGround'
  | 'openFuse'
  | 'brokenWire'
  | 'badAlternator'
  | 'alternatorOvercharging'
  | 'alternatorRectifierFault'
  | 'chargingCircuitVoltageDrop';

export const SCENARIO_KEYS: readonly ScenarioKey[] = [
  'healthy',
  'weakBattery',
  'dischargedBattery',
  'looseTerminal',
  'highResistanceTerminal',
  'badGround',
  'openFuse',
  'brokenWire',
  'badAlternator',
  'alternatorOvercharging',
  'alternatorRectifierFault',
  'chargingCircuitVoltageDrop',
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
  /** Fuse resistance (ohm). Infinity = open/blown fuse. */
  fuseR: number;
  /** True when the main fuse is blown or wire is severed (open circuit). */
  fuseOpen: boolean;
  /** Alternator works (true) or has no output (false). */
  alternatorOk: boolean;
  /** Override alternator voltage (default: ALTERNATOR_VOLTAGE). */
  alternatorVoltage?: number;
  /** AC ripple voltage (V AC) when running (default: ALTERNATOR_RIPPLE_V). */
  alternatorRippleV?: number;
  /** Extra cable resistance added only during the running state. */
  runningCableR?: number;
  /** Human-readable description. */
  description: string;
  /** Short symptom list for educational display. */
  symptoms: string[];
  /** Expected DTC codes (empty if no codes set). */
  dtcs: string[];
}

const BASE: Omit<Scenario, 'key' | 'description' | 'symptoms' | 'dtcs'> = {
  emf: 12.6,
  batteryR: NORMAL_BATTERY_R,
  cableR: NORMAL_CABLE_R,
  starterR: NORMAL_STARTER_R,
  groundR: NORMAL_GROUND_R,
  fuseR: NORMAL_FUSE_R,
  fuseOpen: false,
  alternatorOk: true,
  alternatorRippleV: ALTERNATOR_RIPPLE_V,
};

const SCENARIOS: Record<ScenarioKey, Scenario> = {
  healthy: {
    key: 'healthy',
    ...BASE,
    description: 'Healthy battery and charging system',
    symptoms: ['No abnormal symptoms'],
    dtcs: [],
  },
  weakBattery: {
    key: 'weakBattery',
    ...BASE,
    emf: 12.2,
    batteryR: 0.02,
    description: 'Weak battery — low resting voltage and higher internal resistance',
    symptoms: ['Engine cranks slowly', 'Battery warning light'],
    dtcs: ['P0562'],
  },
  dischargedBattery: {
    key: 'dischargedBattery',
    ...BASE,
    emf: 11.0,
    batteryR: 0.05,
    description: 'Discharged battery — very low state of charge',
    symptoms: ['Engine will not crank', 'All warning lights on', 'Electrical accessories dead'],
    dtcs: ['P0562'],
  },
  looseTerminal: {
    key: 'looseTerminal',
    ...BASE,
    cableR: LOOSE_TERMINAL_CABLE_R,
    description: 'Loose/corroded positive cable or terminal',
    symptoms: ['Intermittent no-start', 'Voltage drop on positive cable while cranking'],
    dtcs: [],
  },
  highResistanceTerminal: {
    key: 'highResistanceTerminal',
    ...BASE,
    cableR: HIGH_RESISTANCE_TERMINAL_R,
    description: 'Severely corroded positive terminal — high resistance connection',
    symptoms: ['Battery reads OK but starter barely turns', 'Large voltage drop across positive cable'],
    dtcs: ['P0562'],
  },
  badGround: {
    key: 'badGround',
    ...BASE,
    groundR: BAD_GROUND_STRAP_R,
    description: 'Bad ground strap — high resistance in the negative return path',
    symptoms: ['Erratic electrical behaviour', 'Large voltage drop on ground side while cranking'],
    dtcs: [],
  },
  openFuse: {
    key: 'openFuse',
    ...BASE,
    fuseR: Infinity,
    fuseOpen: true,
    description: 'Blown main fuse — open circuit between battery and starter/alternator',
    symptoms: ['Engine will not crank', 'No power to starter circuit', 'Battery tests good in isolation'],
    dtcs: ['P0620'],
  },
  brokenWire: {
    key: 'brokenWire',
    ...BASE,
    fuseR: Infinity,   // models an open circuit identically to a blown fuse
    fuseOpen: true,
    description: 'Broken or severed positive cable — open circuit',
    symptoms: ['No crank, no start', 'Battery fully charged but starter dead'],
    dtcs: [],
  },
  badAlternator: {
    key: 'badAlternator',
    ...BASE,
    alternatorOk: false,
    description: 'Faulty alternator — not charging the battery',
    symptoms: ['Battery warning light on', 'Battery drains while driving', 'Charging voltage below 13.8 V'],
    dtcs: ['P0620'],
  },
  alternatorOvercharging: {
    key: 'alternatorOvercharging',
    ...BASE,
    alternatorOk: true,
    alternatorVoltage: ALTERNATOR_OVERVOLTAGE,
    description: 'Faulty voltage regulator — alternator overcharging with normal AC ripple',
    symptoms: ['Battery boiling / swelling', 'Bulbs burning out early', 'Charging voltage above 14.7 V'],
    dtcs: ['P0563'],
  },
  alternatorRectifierFault: {
    key: 'alternatorRectifierFault',
    ...BASE,
    alternatorOk: true,
    alternatorRippleV: ALTERNATOR_HIGH_RIPPLE_V,
    description: 'Faulty alternator rectifier diode — normal DC regulation with excessive AC ripple',
    symptoms: ['Lights flicker or audio whine', 'Charging voltage may look normal', 'AC ripple above 0.5 V AC at B+'],
    dtcs: ['P0620'],
  },
  chargingCircuitVoltageDrop: {
    key: 'chargingCircuitVoltageDrop',
    ...BASE,
    runningCableR: CHARGING_CIRCUIT_DROP_R,
    description: 'High resistance in charging circuit cable — voltage drop while running',
    symptoms: ['Undercharging even though alternator output is correct', 'Battery slowly discharges over time'],
    dtcs: ['P0620'],
  },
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
  /** True when the fuse is open (blown/broken wire). */
  fuseOpen: boolean;
  /** Voltage drop across the fuse (V). 0 for intact fuse, equals upstream voltage when blown. */
  fuseDropV: number;
}

/** Solve the circuit for a scenario and key state (noise-free). */
export function solveCircuit(scenario: Scenario, keyState: KeyState): CircuitState {
  const {
    emf,
    batteryR: Rb,
    cableR: Rc,
    starterR: Rs,
    groundR: Rg,
    fuseOpen,
    alternatorOk,
  } = scenario;

  // --- Open circuit (blown fuse / broken wire) ---
  // Battery and FUSE_IN still at EMF. Everything downstream reads 0 V when energized.
  if (fuseOpen && keyState !== 'off') {
    const batPos = emf; // no current yet
    return {
      voltages: {
        BAT_NEG: 0,
        BAT_POS: batPos,
        FUSE_IN: batPos,
        FUSE_OUT: 0,   // open circuit — no path to downstream
        STARTER_POS: 0,
        STARTER_BODY: 0,
        ALT_BPLUS: 0,
        ALT_GND: 0,
      },
      currentA: 0,
      cableDropV: 0,
      groundDropV: 0,
      starterVoltageV: 0,
      fuseOpen: true,
      fuseDropV: batPos, // entire battery voltage appears across the open fuse
    };
  }

  if (keyState === 'off') {
    return {
      voltages: {
        BAT_NEG: 0,
        BAT_POS: emf,
        FUSE_IN: emf,
        FUSE_OUT: emf,
        STARTER_POS: emf,
        STARTER_BODY: 0,
        ALT_BPLUS: emf,
        ALT_GND: 0,
      },
      currentA: 0,
      cableDropV: 0,
      groundDropV: 0,
      starterVoltageV: 0,
      fuseOpen,
      fuseDropV: 0,
    };
  }

  if (keyState === 'acc') {
    // Small constant load; no starter, no alternator; fuse in circuit
    const i = ACC_LOAD_CURRENT_A;
    const batPos = emf - i * Rb;
    const fuseIn = batPos;
    const fuseOut = fuseIn - i * (NORMAL_FUSE_R); // negligible
    const junction = fuseOut - i * Rc;
    const body = i * Rg;
    return {
      voltages: {
        BAT_NEG: 0,
        BAT_POS: batPos,
        FUSE_IN: fuseIn,
        FUSE_OUT: fuseOut,
        STARTER_POS: junction,
        STARTER_BODY: body,
        ALT_BPLUS: junction,
        ALT_GND: body,
      },
      currentA: i,
      cableDropV: i * Rc,
      groundDropV: i * Rg,
      starterVoltageV: 0,
      fuseOpen: false,
      fuseDropV: i * NORMAL_FUSE_R,
    };
  }

  if (keyState === 'cranking') {
    // Single series loop: EMF → Rb → (Rfuse negligible) → Rc → Rs → Rg → back
    const i = emf / (Rb + NORMAL_FUSE_R + Rc + Rs + Rg);
    const batPos = emf - i * Rb;
    const fuseIn = batPos;
    const fuseOut = fuseIn - i * NORMAL_FUSE_R;
    const junction = fuseOut - i * Rc;
    const body = i * Rg;
    return {
      voltages: {
        BAT_NEG: 0,
        BAT_POS: batPos,
        FUSE_IN: fuseIn,
        FUSE_OUT: fuseOut,
        STARTER_POS: junction,
        STARTER_BODY: body,
        ALT_BPLUS: junction,
        ALT_GND: body,
      },
      currentA: i,
      cableDropV: i * Rc,
      groundDropV: i * Rg,
      starterVoltageV: i * Rs,
      fuseOpen: false,
      fuseDropV: i * NORMAL_FUSE_R,
    };
  }

  // running: starter is disconnected
  const altVoltage = scenario.alternatorVoltage ?? ALTERNATOR_VOLTAGE;
  const extraRunR = scenario.runningCableR ?? 0;

  if (alternatorOk) {
    const i = CHARGING_CURRENT_A;
    const junction = altVoltage;
    // Simplified: B+ is the alternator terminal; cable drop is from alternator to battery
    const batPosCalc = junction - i * (Rc + extraRunR);
    const body = i * Rg;
    return {
      voltages: {
        BAT_NEG: 0,
        BAT_POS: batPosCalc,
        FUSE_IN: batPosCalc + i * NORMAL_FUSE_R,
        FUSE_OUT: junction - i * (Rc + extraRunR - NORMAL_FUSE_R),
        STARTER_POS: junction,
        STARTER_BODY: body,
        ALT_BPLUS: junction,
        ALT_GND: body,
      },
      currentA: i,
      cableDropV: i * (Rc + extraRunR),
      groundDropV: i * Rg,
      starterVoltageV: 0,
      fuseOpen: false,
      fuseDropV: i * NORMAL_FUSE_R,
    };
  }

  // running with a dead alternator: the battery feeds the loads
  const i = LOAD_CURRENT_A;
  const batPos = emf - i * Rb;
  const fuseIn = batPos;
  const fuseOut = fuseIn - i * NORMAL_FUSE_R;
  const junction = fuseOut - i * Rc;
  const body = i * Rg;
  return {
    voltages: {
      BAT_NEG: 0,
      BAT_POS: batPos,
      FUSE_IN: fuseIn,
      FUSE_OUT: fuseOut,
      STARTER_POS: junction,
      STARTER_BODY: body,
      ALT_BPLUS: junction,
      ALT_GND: body,
    },
    currentA: i,
    cableDropV: i * Rc,
    groundDropV: i * Rg,
    starterVoltageV: 0,
    fuseOpen: false,
    fuseDropV: i * NORMAL_FUSE_R,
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

/**
 * Resistance reading between two points.
 * Only valid when the circuit is de-energized (keyState === 'off').
 * Returns Infinity for an open circuit (blown fuse path).
 */
export function readResistance(
  scenario: Scenario,
  red: NodeId,
  black: NodeId,
): number {
  if (red === black) return 0;
  // Fuse path: FUSE_IN to FUSE_OUT
  if (
    (red === 'FUSE_IN' && black === 'FUSE_OUT') ||
    (red === 'FUSE_OUT' && black === 'FUSE_IN')
  ) {
    return scenario.fuseOpen ? Infinity : scenario.fuseR + NORMAL_FUSE_R;
  }
  // For the cable drop path, return the cable resistance
  if (
    (red === 'BAT_POS' && black === 'STARTER_POS') ||
    (red === 'STARTER_POS' && black === 'BAT_POS')
  ) {
    return scenario.fuseOpen ? Infinity : scenario.cableR + NORMAL_FUSE_R;
  }
  // Ground path
  if (
    (red === 'STARTER_BODY' && black === 'BAT_NEG') ||
    (red === 'BAT_NEG' && black === 'STARTER_BODY')
  ) {
    return scenario.groundR;
  }
  // All other pairs: not modelled — return a notional large value
  return 999;
}

/**
 * Continuity reading: true (beep) when resistance < 2 Ω.
 * Only valid with key off (safe, de-energized circuit).
 */
export function readContinuity(
  scenario: Scenario,
  red: NodeId,
  black: NodeId,
): boolean {
  const r = readResistance(scenario, red, black);
  return isFinite(r) && r < 2;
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

export interface AcVoltageResult {
  acRippleV: number;
  status: 'normal' | 'high_ripple' | 'no_output';
  explanationEn: string;
  explanationAm: string;
}

/**
 * Simulated AC ripple voltage across the charging circuit (red on ALT_BPLUS, black on BAT_NEG/ALT_GND).
 * Healthy alternator ripple is <= 0.5 V AC; a failing diode bridge produces > 1.0 V AC ripple.
 * Ripple is taken from scenario.alternatorRippleV and is independent of regulator DC voltage.
 */
export function readAcVoltage(
  scenario: Scenario,
  keyState: KeyState,
  red: NodeId,
  black: NodeId,
): AcVoltageResult {
  const validPair =
    (red === 'ALT_BPLUS' && (black === 'BAT_NEG' || black === 'ALT_GND')) ||
    (black === 'ALT_BPLUS' && (red === 'BAT_NEG' || red === 'ALT_GND'));

  if (!validPair) {
    return {
      acRippleV: 0,
      status: 'no_output',
      explanationEn:
        '0.00 V AC — AC ripple is measured between the alternator B+ output and a ground return (BAT_NEG or ALT_GND).',
      explanationAm:
        '0.00 V AC — የAC ሪፕል የሚለካው ከአልተርኔተር B+ ውጤት እና ከመሬት መመለሻ (BAT_NEG ወይም ALT_GND) መካከል ነው።',
    };
  }
  if (keyState !== 'running' || scenario.fuseOpen) {
    return {
      acRippleV: 0,
      status: 'no_output',
      explanationEn: '0.00 V AC — No AC ripple because the engine is not running or the circuit is open.',
      explanationAm: '0.00 V AC — ሞተሩ ስላልተነሳ ወይም ሰርኪውቱ ክፍት ስለሆነ የAC ሪፕል የለም።',
    };
  }
  if (!scenario.alternatorOk) {
    return {
      acRippleV: 0.02,
      status: 'no_output',
      explanationEn: '0.02 V AC — Alternator has no output.',
      explanationAm: '0.02 V AC — አልተርኔተሩ ምንም ኃይል እያመነጨ አይደለም።',
    };
  }
  const ripple = scenario.alternatorRippleV ?? ALTERNATOR_RIPPLE_V;
  if (ripple > MAX_NORMAL_AC_RIPPLE_V) {
    return {
      acRippleV: ripple,
      status: 'high_ripple',
      explanationEn: `${ripple.toFixed(2)} V AC — Excessive AC ripple (>${MAX_NORMAL_AC_RIPPLE_V} V AC) indicates a faulty alternator rectifier diode; evaluate DC charging voltage and the voltage regulator separately.`,
      explanationAm: `${ripple.toFixed(2)} V AC — ከፍተኛ የAC ሪፕል (>${MAX_NORMAL_AC_RIPPLE_V} V AC) የአልተርኔተር ሬክቲፋየር ዳዮድ መበላሸትን ያሳያል፤ የDC የመሙላት ቮልቴጅንና የቮልቴጅ ተቆጣጣሪውን ለየብቻ ይመዝኑ።`,
    };
  }
  return {
    acRippleV: ripple,
    status: 'normal',
    explanationEn: `${ripple.toFixed(2)} V AC — Normal alternator AC ripple (<${MAX_NORMAL_AC_RIPPLE_V} V AC); evaluate DC charging voltage and the voltage regulator separately.`,
    explanationAm: `${ripple.toFixed(2)} V AC — ትክክለኛ የአልተርኔተር AC ሪፕል (<${MAX_NORMAL_AC_RIPPLE_V} V AC)፤ የDC የመሙላት ቮልቴጅንና የቮልቴጅ ተቆጣጣሪውን ለየብቻ ይመዝኑ።`,
  };
}

export type DiodeTestStatus =
  | 'normal'
  | 'reverse_blocking'
  | 'open'
  | 'shorted'
  | 'energized_warning'
  | 'unsupported';

export interface DiodeTestResult {
  forwardDropV: number | 'OL' | null;
  status: DiodeTestStatus;
  explanationEn: string;
  explanationAm: string;
}

/**
 * Simulated diode test (must be performed with key OFF).
 *
 * The circuit model only exposes external battery/starting/charging nodes. It
 * does not model internal alternator rectifier diode junctions, so diode tests
 * across external nodes (including ALT_BPLUS/BAT_POS and fuse terminals) return
 * an explicit unsupported result rather than a fabricated voltage drop.
 */
export function readDiodeTest(
  scenario: Scenario,
  keyState: KeyState,
  red: NodeId,
  black: NodeId,
): DiodeTestResult {
  if (keyState !== 'off') {
    return {
      forwardDropV: 'OL',
      status: 'energized_warning',
      explanationEn: 'Turn the ignition key OFF before performing a diode test.',
      explanationAm: 'የዳዮድ ፍተሻ ከማድረግዎ በፊት ቁልፉን (Ignition) ያጥፉ።',
    };
  }

  // The Scenario parameter is part of the shared meter API but diode junctions
  // are not modelled, so no scenario property can produce a valid reading.
  void scenario;
  const testPath = `${red} → ${black}`;

  return {
    forwardDropV: null,
    status: 'unsupported',
    explanationEn:
      `Unsupported test (${testPath}) — internal alternator rectifier diode junctions are not modelled, so no diode reading is shown. ALT_BPLUS/BAT_POS is an external circuit path, and a fuse (FUSE_IN/FUSE_OUT) is not a diode. Test fuses with continuity or resistance mode (ignition OFF).`,
    explanationAm:
      `የማይደገፍ ፍተሻ (${testPath}) — የአልተርኔተር ውስጣዊ ሬክቲፋየር ዳዮድ መገናኛዎች በሞዴሉ ውስጥ አልተካተቱም፤ ስለዚህ የዳዮድ ንባብ አይታይም። ALT_BPLUS/BAT_POS የውጭ ዑደት መስመር ነው፤ ፊውዝ (FUSE_IN/FUSE_OUT) ደግሞ ዳዮድ አይደለም። ፊውዞችን በቀጣይነት ወይም በመቋቋም ሁኔታ (ቁልፍ OFF) ይፈትሹ።`,
  };
}
