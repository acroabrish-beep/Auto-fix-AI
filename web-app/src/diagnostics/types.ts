import type { CorollaCircuitId } from '../workshop/corolla/corollaElectrical';

export type DiagnosticConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'connection_error';

/**
 * Adapter boundary for future hardware transports. Only SimulationDiagnosticAdapter
 * is implemented in this build; Bluetooth and USB remain future implementations.
 */
export type DiagnosticTransportKind = 'simulation' | 'bluetooth' | 'usb';

export interface ManualSourceReference {
  manualId: 'RM1037U' | 'EWD533U' | 'Educational';
  pdfFilename: string;
  printedPage: string;
  assetPath?: string;
}

export type DtcSystem = 'Ignition / Misfire' | 'Fuel & Air Metering' | 'Cooling / Sensors' | 'Emissions / Catalyst';
export type DtcSeverity = 'High' | 'Medium' | 'Low';

export interface DtcDefinition {
  code: string;
  title: string;
  description: string;
  system: DtcSystem;
  severity: DtcSeverity;
  possibleCauses: string[];
  requiredChecks: string[];
  references: ManualSourceReference[];
  repairVerificationSteps: string[];
  educationalNote: string;
  scenarioId?: string;
}

export type PidId =
  | 'rpm'
  | 'vehicleSpeed'
  | 'coolantTemp'
  | 'intakeAirTemp'
  | 'engineLoad'
  | 'throttlePosition'
  | 'maf'
  | 'shortFuelTrim'
  | 'longFuelTrim'
  | 'o2Bank1Sensor1'
  | 'o2Bank1Sensor2'
  | 'controlModuleVoltage';

export interface PidDefinition {
  id: PidId;
  name: string;
  unit: string;
  category: 'Engine' | 'Air & Fuel' | 'Temperature' | 'Oxygen Sensor' | 'Electrical';
  description: string;
}

export interface PidReading extends PidDefinition {
  value: number;
  scenarioId: string;
  simulated: true;
  sourceNote: string;
}

export interface PidSnapshot {
  rpm: number;
  speedKph: number;
  coolantTempC: number;
  intakeAirTempC: number;
  engineLoadPct: number;
  throttlePositionPct: number;
  mafGps: number;
  shortFuelTrimPct: number;
  longFuelTrimPct: number;
  o2Bank1Sensor1V: number;
  o2Bank1Sensor2V: number;
  controlModuleVoltageV: number;
}

export interface FreezeFrame {
  scenarioId: string;
  dtcCode: string;
  captureLabel: string;
  simulated: true;
  pids: PidReading[];
}

export type ReadinessStatus = 'complete' | 'incomplete' | 'not_supported';

export interface ReadinessMonitor {
  id: string;
  name: string;
  status: ReadinessStatus;
  note: string;
}

export interface ClearDtcsInput {
  confirmed: boolean;
  now?: Date;
}

export interface ClearDtcsResult {
  cleared: boolean;
  clearedCodes: string[];
  message: string;
  simulated: true;
  performedAt: string;
}

export interface DiagnosticSessionEvent {
  id: string;
  kind: 'connect' | 'disconnect' | 'scan' | 'clear_dtcs' | 'connection_error';
  message: string;
  simulated: true;
  at: string;
  codes?: string[];
}

export interface ScenarioChoice {
  id: string;
  label: string;
  isCorrect: boolean;
  feedback: string;
}

export interface ScenarioDecisionStep {
  id: string;
  title: string;
  prompt: string;
  hint: string;
  choices: ScenarioChoice[];
}

export interface ScenarioRepairProcedure {
  status: 'source_referenced' | 'source_unavailable';
  summary: string;
  references: ManualSourceReference[];
}

export interface DiagnosticScenario {
  id: string;
  dtcCode: string;
  title: string;
  complaint: string;
  initialInspection: string[];
  simulatedDtcCodes: string[];
  dtcInterpretation: string;
  relevantPidIds: PidId[];
  snapshot: PidSnapshot;
  captureLabel: string;
  readiness: ReadinessMonitor[];
  decisionTree: ScenarioDecisionStep[];
  requiredChecks: string[];
  rootCauseConfirmation: string;
  repairProcedure: ScenarioRepairProcedure;
  postRepairVerification: string[];
  sensorReference: string;
  componentIds: string[];
  wiringCircuitIds: CorollaCircuitId[];
  references: ManualSourceReference[];
}
