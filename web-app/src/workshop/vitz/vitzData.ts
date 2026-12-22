/**
 * Toyota Vitz (XP130) 1NR-FE 1.3L Dual VVT-i simulation core.
 *
 * SIMULATED DATA: documented educational rules, not live vehicle readings.
 * The future VitzSimulationScene reads telemetry from here; every value is
 * derived deterministically from engine state, throttle and the active fault.
 */

export type VitzFaultId =
  | 'healthy'
  | 'clogged_air_filter'
  | 'faulty_coil_2'
  | 'stuck_thermostat'
  | 'weak_battery'
  | 'main_fuse_blown'
  | 'loose_ground'
  | 'alternator_overcharge'
  | 'open_ckp'
  | 'faulty_fuel_pump';

export interface VitzFaultDefinition {
  id: VitzFaultId;
  dtc: string | null;
  labelEn: string;
  labelAm: string;
  affectedPart: string;
}

export const VITZ_SPECS = {
  make: 'Toyota',
  model: 'Vitz (XP130)',
  engine: '1NR-FE 1.3L Dual VVT-i',
  transmission: 'CVT / 5MT',
  idleRpm: 750,
  wotRpm: 5500,
  redlineRpm: 6000,
  healthyCoolantC: 88,
  overheatCoolantC: 109.5,
  ambientC: 28,
  batteryRestingV: 12.6,
  batteryChargingV: 14.1,
} as const;

export const VITZ_FAULTS: Record<VitzFaultId, VitzFaultDefinition> = {
  healthy: {
    id: 'healthy',
    dtc: null,
    labelEn: 'Healthy baseline',
    labelAm: 'ጤናማ መነሻ',
    affectedPart: 'none',
  },
  clogged_air_filter: {
    id: 'clogged_air_filter',
    dtc: 'P0101',
    labelEn: 'Clogged air filter',
    labelAm: 'የተዘጋ የአየር ማጣሪያ',
    affectedPart: 'air_filter',
  },
  faulty_coil_2: {
    id: 'faulty_coil_2',
    dtc: 'P0302',
    labelEn: 'Faulty ignition coil #2',
    labelAm: 'የተበላሸ ኢግኒሽን ኮይል #2',
    affectedPart: 'ignition_coils',
  },
  stuck_thermostat: {
    id: 'stuck_thermostat',
    dtc: 'P0128',
    labelEn: 'Stuck closed thermostat',
    labelAm: 'የተዘጋ ተርሞስታት',
    affectedPart: 'thermostat_housing',
  },
  weak_battery: {
    id: 'weak_battery',
    dtc: 'P0562',
    labelEn: 'Weak 12V battery / charging',
    labelAm: 'ደካማ 12V ባትሪ / ቻርጅ',
    affectedPart: 'battery',
  },
  main_fuse_blown: {
    id: 'main_fuse_blown',
    dtc: 'P0562',
    labelEn: 'Blown 40A main fuse',
    labelAm: 'የተቃጠለ 40A ዋና ፊውዝ',
    affectedPart: 'fuse_box',
  },
  loose_ground: {
    id: 'loose_ground',
    dtc: 'P0562',
    labelEn: 'Loose / high-resistance ground strap',
    labelAm: 'የላላ ወይም ከፍተኛ ተቃውሞ ያለው የመሬት ገመድ',
    affectedPart: 'batteryNegative',
  },
  alternator_overcharge: {
    id: 'alternator_overcharge',
    dtc: 'P0563',
    labelEn: 'Alternator overcharging',
    labelAm: 'አልተርኔተር ከመጠን በላይ እየሞላ',
    affectedPart: 'alternator',
  },
  open_ckp: {
    id: 'open_ckp',
    dtc: 'P0335',
    labelEn: 'Open crankshaft position sensor',
    labelAm: 'የተቋረጠ የክራንክሻፍት ፖዚሽን ሴንሰር',
    affectedPart: 'ckp_sensor',
  },
  faulty_fuel_pump: {
    id: 'faulty_fuel_pump',
    dtc: 'P0087',
    labelEn: 'Faulty fuel pump (low rail pressure)',
    labelAm: 'የተበላሸ የነዳጅ ፓምፕ (ዝቅተኛ የሬል ግፊት)',
    affectedPart: 'fuel_pump',
  },
};

export interface VitzTelemetryInput {
  engineOn: boolean;
  throttlePct: number;
  fault: VitzFaultId;
  /** Seconds since the engine started (drives warm-up). */
  secondsSinceStart?: number;
}

export interface VitzTelemetry {
  rpm: number;
  coolantC: number;
  batteryV: number;
  stftPct: number;
  mafGps: number;
  fuelBar: number;
  fanSpeedPct: number;
  misfire: boolean;
  dtcs: string[];
  warningLights: Array<'check_engine' | 'battery' | 'coolant_temp'>;
  engineLoadPct: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round(value: number, digits = 1): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/**
 * Documented rules:
 *  - RPM = idle + (WOT - idle) * throttle, 0 when off; coil #2 fault loses 3%.
 *  - Coolant warms 0.8 C/s from ambient to 88 C; a stuck thermostat reaches 109.5 C.
 *  - Battery: 12.6 V resting, 14.1 V charging; weak battery 11.8 V / 12.9 V.
 *  - STFT: +/-1.5% healthy; +18.5% with a clogged filter (lean correction).
 *  - MAF = 2.2 + 0.18 * throttle g/s; a clogged filter reduces it by 28%.
 *  - Fan runs at 100% at/above 88 C; brake/fuel values stay at documented specs.
 */
export function computeVitzTelemetry(input: VitzTelemetryInput): VitzTelemetry {
  const throttle = clamp(Number.isFinite(input.throttlePct) ? input.throttlePct : 0, 0, 100);
  const seconds = Math.max(0, input.secondsSinceStart ?? 0);
  const fault = VITZ_FAULTS[input.fault] ?? VITZ_FAULTS.healthy;
  // Electrical supply, ground, CKP and fuel-pump faults keep the engine from
  // running even when the key is held in the Running position.
  const blocksRun =
    input.fault === 'main_fuse_blown' ||
    input.fault === 'loose_ground' ||
    input.fault === 'open_ckp' ||
    input.fault === 'faulty_fuel_pump';
  const engineOn = input.engineOn && !blocksRun;

  let rpm = engineOn ? VITZ_SPECS.idleRpm + (VITZ_SPECS.wotRpm - VITZ_SPECS.idleRpm) * (throttle / 100) : 0;
  if (engineOn && input.fault === 'faulty_coil_2') rpm *= 0.97;
  rpm = round(clamp(rpm, 0, VITZ_SPECS.redlineRpm), 0);

  let coolantC: number;
  if (!engineOn) coolantC = VITZ_SPECS.ambientC;
  else if (input.fault === 'stuck_thermostat') coolantC = VITZ_SPECS.overheatCoolantC;
  else coolantC = Math.min(VITZ_SPECS.healthyCoolantC, VITZ_SPECS.ambientC + seconds * 0.8);

  const weak = input.fault === 'weak_battery';
  const overcharge = input.fault === 'alternator_overcharge';
  const fuseBlown = input.fault === 'main_fuse_blown';
  const looseGround = input.fault === 'loose_ground';
  let batteryV: number;
  if (engineOn) {
    if (overcharge) batteryV = 15.4;
    else if (weak) batteryV = 12.9;
    else if (fuseBlown) batteryV = 12.5;
    else if (looseGround) batteryV = 12.2;
    else batteryV = VITZ_SPECS.batteryChargingV;
  } else if (weak) {
    batteryV = 11.8;
  } else if (looseGround) {
    batteryV = 11.9;
  } else if (fuseBlown) {
    batteryV = 12.3;
  } else {
    batteryV = VITZ_SPECS.batteryRestingV;
  }

  const stftPct = engineOn
    ? input.fault === 'clogged_air_filter'
      ? 18.5
      : round(1.5 * Math.sin(throttle / 12), 1)
    : 0;

  const mafBase = engineOn ? 2.2 + throttle * 0.18 : 0;
  const mafGps = round(input.fault === 'clogged_air_filter' ? mafBase * 0.72 : mafBase, 2);

  const dtcs = fault.dtc ? [fault.dtc] : [];
  const warningLights: VitzTelemetry['warningLights'] = [];
  if (dtcs.length > 0) warningLights.push('check_engine');
  if (weak || overcharge || fuseBlown || looseGround) warningLights.push('battery');
  if (coolantC >= 105) warningLights.push('coolant_temp');

  return {
    rpm,
    coolantC: round(coolantC, 1),
    batteryV: round(batteryV, 1),
    stftPct,
    mafGps,
    fuelBar: 3.8,
    fanSpeedPct: coolantC >= VITZ_SPECS.healthyCoolantC ? 100 : 0,
    misfire: engineOn && input.fault === 'faulty_coil_2',
    dtcs,
    warningLights,
    engineLoadPct: Math.round(throttle),
  };
}

export function vitzFaultLabel(fault: VitzFaultId, language: 'en' | 'am'): string {
  const def = VITZ_FAULTS[fault] ?? VITZ_FAULTS.healthy;
  return language === 'am' ? def.labelAm : def.labelEn;
}
