/**
 * Shared, pure instrument-cluster model used by both the Vitz and Corolla
 * workshops. Every value is derived from an explicit vehicle simulation
 * snapshot; nothing here reads a real ECU or claims OEM calibration.
 */

export type DashboardKeyState =
  | 'off'
  | 'ignition_on'
  | 'cranking'
  | 'running'
  | 'stalled'
  | 'shutdown';

export type DashboardVehicleId = 'vitz' | 'corolla';

export interface DashboardVehicleConfig {
  id: DashboardVehicleId;
  label: string;
  engine: string;
  /** Full-scale tachometer reading. */
  maxRpm: number;
  redlineRpm: number;
  /** Coolant gauge span (educational, not an OEM gauge calibration). */
  coolantMinC: number;
  coolantMaxC: number;
  /** Oil-pressure gauge span in kPa (educational). */
  oilMaxKpa: number;
  /** Battery gauge span in volts. */
  batteryMinV: number;
  batteryMaxV: number;
}

export const VITZ_DASHBOARD_CONFIG: DashboardVehicleConfig = {
  id: 'vitz',
  label: 'Toyota Vitz XP130',
  engine: '1NR-FE 1.3L Dual VVT-i',
  maxRpm: 8000,
  redlineRpm: 6000,
  coolantMinC: 40,
  coolantMaxC: 130,
  oilMaxKpa: 500,
  batteryMinV: 8,
  batteryMaxV: 16,
};

export const COROLLA_DASHBOARD_CONFIG: DashboardVehicleConfig = {
  id: 'corolla',
  label: 'Toyota Corolla E120',
  engine: '1ZZ-FE 1.8L',
  maxRpm: 8000,
  redlineRpm: 6000,
  coolantMinC: 40,
  coolantMaxC: 130,
  oilMaxKpa: 500,
  batteryMinV: 8,
  batteryMaxV: 16,
};

export interface DashboardInput {
  config: DashboardVehicleConfig;
  keyState: DashboardKeyState;
  /** Authoritative simulated engine speed (0 when not rotating). */
  rpm: number;
  throttlePct: number;
  coolantC: number;
  batteryV: number;
  /** Simulated oil pressure in kPa; derived from RPM when omitted. */
  oilPressureKpa?: number;
  /** Simulated fuel level percentage (educational). */
  fuelPct?: number;
  /** Simulated fault flags from the vehicle model. */
  batteryWarning?: boolean;
  oilPressureWarning?: boolean;
  checkEngine?: boolean;
  coolantWarning?: boolean;
  starterEngaged?: boolean;
  /** Enable the ignition-ON warning-lamp self-check (default true). */
  bulbCheck?: boolean;
  /** Optional label for the simulated fault shown in the cluster. */
  faultLabel?: string;
}

export interface DashboardWarningLights {
  battery: boolean;
  oil: boolean;
  checkEngine: boolean;
  coolantTemp: boolean;
}

export interface DashboardState {
  vehicleId: DashboardVehicleId;
  keyState: DashboardKeyState;
  engineStateLabel: string;
  isRunning: boolean;
  ignitionOn: boolean;
  starterEngaged: boolean;
  rpm: number;
  rpmText: string;
  tachAngle: number;
  throttlePct: number;
  coolantC: number;
  coolantText: string;
  coolantAngle: number;
  batteryV: number;
  batteryText: string;
  batteryAngle: number;
  oilPressureKpa: number;
  oilPressureText: string;
  oilAngle: number;
  fuelPct: number;
  fuelText: string;
  fuelAngle: number;
  warningLights: DashboardWarningLights;
  bulbCheckActive: boolean;
  faultLabel: string | null;
  tone: 'off' | 'check' | 'crank' | 'run' | 'fault';
}

const STATE_LABELS: Record<DashboardKeyState, string> = {
  off: 'OFF',
  ignition_on: 'IGNITION ON',
  cranking: 'CRANKING',
  running: 'RUNNING',
  stalled: 'STALLED',
  shutdown: 'SHUTDOWN',
};

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/** Map 0..1 onto the -120°..+120° gauge sweep (0° is straight up). */
export function gaugeAngle(ratio: number): number {
  return -120 + clamp(ratio, 0, 1) * 240;
}

export function deriveOilPressureKpa(
  config: DashboardVehicleConfig,
  keyState: DashboardKeyState,
  rpm: number,
): number {
  if (keyState === 'running' && rpm > 0) {
    return Math.round(120 + (clamp(rpm, 0, config.redlineRpm) / config.redlineRpm) * 320);
  }
  if (keyState === 'cranking') return 35;
  return 0;
}

/** Compute the complete cluster state from a simulation snapshot. */
export function computeDashboardState(input: DashboardInput): DashboardState {
  const { config, keyState } = input;
  const running = keyState === 'running';
  const cranking = keyState === 'cranking';
  const off = keyState === 'off' || keyState === 'shutdown';
  const bulbCheck = input.bulbCheck !== false;

  let rpm = 0;
  if (running) rpm = input.rpm;
  else if (cranking) rpm = input.rpm > 0 ? input.rpm : 260;
  rpm = Math.round(clamp(rpm, 0, config.maxRpm));

  const coolantC = clamp(input.coolantC, 0, 150);
  const batteryV = Number.isFinite(input.batteryV) ? input.batteryV : off ? 12.6 : 12.3;
  const oilPressureKpa =
    typeof input.oilPressureKpa === 'number'
      ? Math.round(Math.max(0, input.oilPressureKpa))
      : deriveOilPressureKpa(config, keyState, rpm);
  const fuelPct = clamp(input.fuelPct ?? 60, 0, 100);

  const oilLow = input.oilPressureWarning === true || (running && oilPressureKpa < 60);
  const coolantHot =
    input.coolantWarning === true || (running && coolantC >= 105) || coolantC >= 105;
  const batteryProblem = input.batteryWarning === true;

  let warningLights: DashboardWarningLights;
  if (keyState === 'off' || keyState === 'shutdown') {
    warningLights = { battery: false, oil: false, checkEngine: false, coolantTemp: false };
  } else if (keyState === 'ignition_on') {
    warningLights = bulbCheck
      ? { battery: true, oil: true, checkEngine: true, coolantTemp: true }
      : { battery: true, oil: true, checkEngine: true, coolantTemp: coolantHot };
  } else if (cranking) {
    warningLights = {
      battery: true,
      oil: true,
      checkEngine: true,
      coolantTemp: coolantHot,
    };
  } else if (running) {
    warningLights = {
      battery: batteryProblem || batteryV < 12.4 || batteryV > 15.2,
      oil: oilLow,
      checkEngine: input.checkEngine === true,
      coolantTemp: coolantHot,
    };
  } else {
    // stalled
    warningLights = {
      battery: true,
      oil: true,
      checkEngine: true,
      coolantTemp: coolantHot || input.coolantWarning === true,
    };
  }

  const anyWarning =
    warningLights.battery ||
    warningLights.oil ||
    warningLights.checkEngine ||
    warningLights.coolantTemp;

  const tone: DashboardState['tone'] = off
    ? 'off'
    : keyState === 'ignition_on'
      ? anyWarning
        ? 'check'
        : 'off'
      : cranking
        ? 'crank'
        : running
          ? anyWarning
            ? 'fault'
            : 'run'
          : 'fault';

  const tachAngle = gaugeAngle(rpm / config.maxRpm);
  const coolantAngle = gaugeAngle(
    (coolantC - config.coolantMinC) / (config.coolantMaxC - config.coolantMinC),
  );
  const batteryAngle = gaugeAngle(
    (batteryV - config.batteryMinV) / (config.batteryMaxV - config.batteryMinV),
  );
  const oilAngle = gaugeAngle(oilPressureKpa / config.oilMaxKpa);
  const fuelAngle = gaugeAngle(fuelPct / 100);

  return {
    vehicleId: config.id,
    keyState,
    engineStateLabel: STATE_LABELS[keyState],
    isRunning: running && rpm > 0,
    ignitionOn: !off,
    starterEngaged: cranking && (input.starterEngaged ?? true),
    rpm,
    rpmText: `${rpm} rpm`,
    tachAngle,
    throttlePct: clamp(input.throttlePct, 0, 100),
    coolantC,
    coolantText: `${coolantC.toFixed(0)} °C`,
    coolantAngle,
    batteryV,
    batteryText: `${batteryV.toFixed(1)} V`,
    batteryAngle,
    oilPressureKpa,
    oilPressureText: `${oilPressureKpa} kPa`,
    oilAngle,
    fuelPct,
    fuelText: `${Math.round(fuelPct)}%`,
    fuelAngle,
    warningLights,
    bulbCheckActive: keyState === 'ignition_on' && bulbCheck,
    faultLabel: input.faultLabel ?? null,
    tone,
  };
}

export function countActiveWarnings(state: DashboardState): number {
  return Object.values(state.warningLights).filter(Boolean).length;
}
