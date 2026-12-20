/**
 * AutoFix AI - Suzuki Dzire electrical diagnostic work orders.
 *
 * SIMULATED DATA: educational training model, not connected to a real ECU.
 * Faults alter readings, waveforms, DTCs and engine behaviour deterministically
 * so a diagnosis can be scored and logged.
 */

export type DzireFaultType =
  | 'open'
  | 'short_ground'
  | 'short_power'
  | 'high_resistance'
  | 'dead_sensor'
  | 'clogged_injector'
  | 'weak_battery'
  | 'bad_ground';

export const DZIRE_FAULT_LABELS: Record<DzireFaultType, { en: string; am: string }> = {
  open: { en: 'Open circuit', am: 'የተቋረጠ ዑደት' },
  short_ground: { en: 'Short to ground', am: 'ወደ መሬት አጭር ዑደት' },
  short_power: { en: 'Short to power', am: 'ወደ ኃይል አጭር ዑደት' },
  high_resistance: { en: 'High resistance', am: 'ከፍተኛ ተቃውሞ' },
  dead_sensor: { en: 'Dead sensor', am: 'የሞተ ሴንሰር' },
  clogged_injector: { en: 'Clogged injector', am: 'የተዘጋ ኢንጀክተር' },
  weak_battery: { en: 'Weak battery', am: 'ደካማ ባትሪ' },
  bad_ground: { en: 'Bad ground', am: 'የተበላሸ መሬት' },
};

export interface DzireWorkOrderCase {
  id: string;
  componentId: string;
  componentName: string;
  componentNameAm: string;
  faultType: DzireFaultType;
  dtc: string;
  noStart: boolean;
  complaint: string;
  complaintAm: string;
  symptom: string;
  allowedTools: Array<'multimeter' | 'oscilloscope' | 'breakout_box' | 'scan_tool'>;
  timeLimitMin: number;
}

export const DZIRE_WORK_ORDERS: readonly DzireWorkOrderCase[] = [
  {
    id: 'ckp-open',
    componentId: 'ckp',
    componentName: 'Crankshaft Position Sensor (CKP)',
    componentNameAm: 'የክራንክሻፍት ቦታ ሴንሰር (CKP)',
    faultType: 'open',
    dtc: 'P0335',
    noStart: true,
    complaint: 'Engine cranks but will not start.',
    complaintAm: 'ሞተሩ ይሽከረከራል ግን አይነሳም።',
    symptom: 'No spark, no injector pulse, tachometer dead while cranking.',
    allowedTools: ['multimeter', 'oscilloscope', 'breakout_box', 'scan_tool'],
    timeLimitMin: 15,
  },
  {
    id: 'ckp-short-ground',
    componentId: 'ckp',
    componentName: 'Crankshaft Position Sensor (CKP)',
    componentNameAm: 'የክራንክሻፍት ቦታ ሴንሰር (CKP)',
    faultType: 'short_ground',
    dtc: 'P0335',
    noStart: true,
    complaint: 'Intermittent stall then no start.',
    complaintAm: 'አልፎ አልፎ ይቆማል፤ ከዚያ አይነሳም።',
    symptom: 'CKP signal pinned at 0 V; no RPM on scan tool while cranking.',
    allowedTools: ['multimeter', 'oscilloscope', 'breakout_box'],
    timeLimitMin: 15,
  },
  {
    id: 'ect-high-resistance',
    componentId: 'ect',
    componentName: 'Engine Coolant Temperature (ECT)',
    componentNameAm: 'የሞተር ቀዘቀዣ ሙቀት ሴንሰር (ECT)',
    faultType: 'high_resistance',
    dtc: 'P0118',
    noStart: false,
    complaint: 'Temperature gauge reads cold and the fan runs constantly.',
    complaintAm: 'የሙቀት መለኪያ ቀዝቃዛ ያሳያል፤ ማራገቢያው ሁልጊዜ ይሰራል።',
    symptom: 'ECT signal stuck near 5 V reference.',
    allowedTools: ['multimeter', 'breakout_box', 'scan_tool'],
    timeLimitMin: 12,
  },
  {
    id: 'map-bad-ground',
    componentId: 'map',
    componentName: 'Manifold Absolute Pressure (MAP)',
    componentNameAm: 'የማኒፎልድ ግፊት ሴንሰር (MAP)',
    faultType: 'bad_ground',
    dtc: 'P0107',
    noStart: false,
    complaint: 'Rough idle and poor acceleration.',
    complaintAm: 'ያልተረጋጋ አስነሳሽና ደካማ ማፋጠን።',
    symptom: 'MAP signal low and ground-side voltage drop above 0.3 V.',
    allowedTools: ['multimeter', 'breakout_box', 'scan_tool'],
    timeLimitMin: 12,
  },
  {
    id: 'injector-clogged',
    componentId: 'injector_1',
    componentName: 'Fuel Injector #1',
    componentNameAm: 'የነዳጅ ኢንጀክተር #1',
    faultType: 'clogged_injector',
    dtc: 'P0301',
    noStart: false,
    complaint: 'Misfire at idle, check-engine light flashing.',
    complaintAm: 'በአስነሳሽ ጊዜ ሚስፋየር፤ የሞተር ማስጠንቀቂያ መብራት ይብልጨልጫል።',
    symptom: 'Cylinder 1 contribution low; injector pulse present but fuel flow restricted.',
    allowedTools: ['multimeter', 'oscilloscope', 'scan_tool'],
    timeLimitMin: 15,
  },
  {
    id: 'battery-weak',
    componentId: 'battery',
    componentName: '12 V Battery',
    componentNameAm: '12V ባትሪ',
    faultType: 'weak_battery',
    dtc: 'P0562',
    noStart: false,
    complaint: 'Slow crank and dim lights at idle.',
    complaintAm: 'ዝግ ማሽከርከርና በአስነሳሽ ጊዜ ደብዘዝ ያሉ መብራቶች።',
    symptom: 'Resting battery voltage below 12.0 V and charging voltage low.',
    allowedTools: ['multimeter', 'scan_tool'],
    timeLimitMin: 10,
  },
] as const;

export function getDzireWorkOrder(id: string): DzireWorkOrderCase {
  const found = DZIRE_WORK_ORDERS.find((item) => item.id === id);
  if (!found) throw new Error(`Unknown Dzire work order: ${id}`);
  return found;
}

export interface DzireMeasurementState {
  batteryV: number;
  ckpResistanceOhm: number | 'OL';
  ckpSignalVpp: number;
  ectSignalV: number;
  mapSignalV: number;
  injectorPulseMs: number;
  groundDropV: number;
  dtcs: string[];
  engineRuns: boolean;
}

export function evaluateDzireCase(caseDef: DzireWorkOrderCase): DzireMeasurementState {
  const state: DzireMeasurementState = {
    batteryV: 12.6,
    ckpResistanceOhm: 500,
    ckpSignalVpp: 4.2,
    ectSignalV: 2.2,
    mapSignalV: 1.4,
    injectorPulseMs: 3.0,
    groundDropV: 0.05,
    dtcs: [caseDef.dtc],
    engineRuns: !caseDef.noStart,
  };

  switch (caseDef.faultType) {
    case 'open':
      if (caseDef.componentId === 'ckp') {
        state.ckpResistanceOhm = 'OL';
        state.ckpSignalVpp = 0;
        state.engineRuns = false;
      }
      break;
    case 'short_ground':
      if (caseDef.componentId === 'ckp') {
        state.ckpResistanceOhm = 0.4;
        state.ckpSignalVpp = 0;
        state.engineRuns = false;
      }
      break;
    case 'short_power':
      state.ectSignalV = 4.95;
      break;
    case 'high_resistance':
      state.ectSignalV = 4.6;
      break;
    case 'dead_sensor':
      state.ckpSignalVpp = 0;
      state.engineRuns = false;
      break;
    case 'clogged_injector':
      state.injectorPulseMs = 0.8;
      break;
    case 'weak_battery':
      state.batteryV = 10.8;
      break;
    case 'bad_ground':
      state.groundDropV = 0.45;
      state.mapSignalV = 0.2;
      break;
  }
  return state;
}

export type DzireProbeTarget =
  | 'ckp'
  | 'ect'
  | 'map'
  | 'injector_1'
  | 'battery'
  | 'ground';

export interface DzireProbeResult {
  target: DzireProbeTarget;
  mode: 'dc_volts' | 'resistance' | 'continuity' | 'scope';
  value: number | 'OL' | 'BEEP' | 'OPEN';
  unit: string;
  status: 'ok' | 'fault';
  note: string;
}

/**
 * Probing any target returns a real reading - a healthy value for the wrong
 * component, or the faulted value for the affected one. It never returns an
 * "invalid pin" error.
 */
export function probeDzire(
  caseDef: DzireWorkOrderCase,
  target: DzireProbeTarget,
  mode: DzireProbeResult['mode']
): DzireProbeResult {
  const state = evaluateDzireCase(caseDef);
  const isAffected = caseDef.componentId === target;
  const fault = isAffected ? 'fault' : 'ok';

  if (target === 'ckp') {
    if (mode === 'resistance') {
      return { target, mode, value: state.ckpResistanceOhm, unit: 'Ω', status: fault, note: 'CKP winding resistance, key OFF.' };
    }
    if (mode === 'continuity') {
      const closed = state.ckpResistanceOhm !== 'OL' && (state.ckpResistanceOhm as number) < 2;
      return { target, mode, value: closed ? 'BEEP' : 'OPEN', unit: '', status: fault, note: 'CKP winding continuity.' };
    }
    if (mode === 'scope') {
      return { target, mode, value: state.ckpSignalVpp, unit: 'Vpp', status: fault, note: state.ckpSignalVpp === 0 ? 'Missing CKP waveform.' : 'CKP square waveform present.' };
    }
    return { target, mode, value: state.ckpSignalVpp > 0 ? 2.4 : 0, unit: 'V', status: fault, note: 'Average CKP signal voltage.' };
  }

  switch (target) {
    case 'battery':
      return { target, mode, value: state.batteryV, unit: 'V', status: state.batteryV < 12 ? 'fault' : 'ok', note: 'Battery terminal voltage.' };
    case 'ect':
      return { target, mode, value: state.ectSignalV, unit: 'V', status: isAffected ? 'fault' : 'ok', note: 'ECT signal voltage, key ON.' };
    case 'map':
      return { target, mode, value: state.mapSignalV, unit: 'V', status: isAffected ? 'fault' : 'ok', note: 'MAP signal voltage at idle.' };
    case 'injector_1':
      return { target, mode, value: state.injectorPulseMs, unit: 'ms', status: isAffected ? 'fault' : 'ok', note: 'Injector #1 pulse width.' };
    default:
      return { target, mode, value: state.groundDropV, unit: 'V', status: state.groundDropV > 0.3 ? 'fault' : 'ok', note: 'Ground-side voltage drop under load.' };
  }
}

/** 60-sample CKP trace for the oscilloscope; all zeros when the signal is missing. */
export function ckpWaveformSamples(caseDef: DzireWorkOrderCase, count = 60): number[] {
  const state = evaluateDzireCase(caseDef);
  if (state.ckpSignalVpp === 0) return Array.from({ length: count }, () => 0);
  return Array.from({ length: count }, (_, index) =>
    Math.sin((index / count) * Math.PI * 8) >= 0 ? state.ckpSignalVpp : 0
  );
}

export interface DzireDiagnosisAnswer {
  componentId: string;
  faultType: DzireFaultType;
}

export interface DzireScore {
  correct: boolean;
  score: number;
  feedback: string;
  feedbackAm: string;
}

export function scoreDzireDiagnosis(
  caseDef: DzireWorkOrderCase,
  answer: DzireDiagnosisAnswer,
  measurements: number,
  elapsedSec: number
): DzireScore {
  const correct =
    answer.componentId === caseDef.componentId && answer.faultType === caseDef.faultType;
  if (!correct) {
    return {
      correct: false,
      score: 0,
      feedback: 'Incorrect diagnosis. Re-measure the circuit and check the DTC before submitting again.',
      feedbackAm: 'ምርመራው ትክክል አይደለም። እንደገና ይለኩ፣ DTCውን ያረጋግጡ፣ ከዚያ በድጋሚ ያስገቡ።',
    };
  }
  const measurementPenalty = Math.min(20, Math.max(0, measurements - 3) * 2);
  const timePenalty = Math.min(20, Math.max(0, elapsedSec - caseDef.timeLimitMin * 60) / 30);
  const score = Math.max(60, Math.round(100 - measurementPenalty - timePenalty));
  return {
    correct: true,
    score,
    feedback: `Correct diagnosis: ${caseDef.componentName} - ${DZIRE_FAULT_LABELS[caseDef.faultType].en}. Work order closed.`,
    feedbackAm: `ትክክለኛ ምርመራ፦ ${caseDef.componentNameAm} - ${DZIRE_FAULT_LABELS[caseDef.faultType].am}። የሥራ ትዕዛዙ ተዘግቷል።`,
  };
}

export interface DzireAttempt {
  id: string;
  studentName: string;
  caseId: string;
  componentId: string;
  faultType: DzireFaultType;
  correct: boolean;
  score: number;
  measurements: number;
  elapsedSec: number;
  createdAt: string;
  classCode?: string;
}

export interface DzireClassAssignment {
  classCode: string;
  caseId: string;
  assignedAt: string;
}

export interface DzireClassSummary {
  caseId: string;
  attemptCount: number;
  uniqueStudents: number;
  averageScore: number;
  passRate: number;
  attempts: DzireAttempt[];
}

export function summarizeClassResults(
  attempts: readonly DzireAttempt[],
  assignment: DzireClassAssignment
): DzireClassSummary {
  const relevant = attempts.filter(
    (attempt) =>
      attempt.caseId === assignment.caseId &&
      (!attempt.classCode || attempt.classCode === assignment.classCode)
  );
  const students = new Set(relevant.map((attempt) => attempt.studentName));
  const averageScore = relevant.length
    ? Math.round(relevant.reduce((sum, attempt) => sum + attempt.score, 0) / relevant.length)
    : 0;
  const passed = relevant.filter((attempt) => attempt.correct).length;
  return {
    caseId: assignment.caseId,
    attemptCount: relevant.length,
    uniqueStudents: students.size,
    averageScore,
    passRate: relevant.length ? Math.round((passed / relevant.length) * 100) : 0,
    attempts: relevant,
  };
}

export const DZIRE_ATTEMPTS_STORAGE_KEY = 'autofix:dzire:attempts:v1';
export const DZIRE_ASSIGNMENT_STORAGE_KEY = 'autofix:dzire:assignment:v1';
