import {
  CHARGING_MAX_V,
  CHARGING_MIN_V,
  MIN_CRANKING_VOLTAGE_V,
  type KeyState,
  type Scenario,
} from '../lab/engine/circuit';
import { measureDcVoltage } from './workshopEngine';
import type { WorkshopPartId } from './workshopData';

/**
 * Guided hands-on checkpoints. Each one requires the student to select the
 * right key state and probe pair; the value is then produced by the verified
 * circuit engine (never a hardcoded number).
 */
export interface CheckpointDef {
  id: string;
  title: string;
  titleAm: string;
  keyState: KeyState;
  redPart: WorkshopPartId;
  blackPart: WorkshopPartId;
  minV: number;
  maxV: number;
  hint: string;
  hintAm: string;
}

export const CHECKPOINTS: readonly CheckpointDef[] = [
  {
    id: 'resting-voltage', title: 'Battery resting voltage', titleAm: 'የባትሪ እረፍት ቮልቴጅ',
    keyState: 'off', redPart: 'batteryPositive', blackPart: 'batteryNegative',
    minV: 12.4, maxV: 12.8,
    hint: 'Key OFF, red probe on BAT_POS and black on BAT_NEG.',
    hintAm: 'ቁልፉ OFF ላይ፣ ቀዩ ፕሮብ BAT_POS ላይ ጥቁሩ BAT_NEG ላይ።',
  },
  {
    id: 'cranking-voltage', title: 'Cranking voltage', titleAm: 'በሚነሳበት ጊዜ ቮልቴጅ',
    keyState: 'cranking', redPart: 'batteryPositive', blackPart: 'batteryNegative',
    minV: MIN_CRANKING_VOLTAGE_V, maxV: 13.5,
    hint: 'Crank the engine and watch the battery drop under starter load (must stay above 9.6 V).',
    hintAm: 'ሞተሩን በማሽከርከር በስታርተር ጫና ስር የባትሪ ቮልቴጅ መቀነስን ይከታተሉ (ከ9.6V በታች መውረድ የለበትም)።',
  },
  {
    id: 'charging-voltage', title: 'Charging voltage', titleAm: 'የቻርጅ ቮልቴጅ',
    keyState: 'running', redPart: 'batteryPositive', blackPart: 'batteryNegative',
    minV: CHARGING_MIN_V, maxV: CHARGING_MAX_V,
    hint: 'Engine running, probes on the battery posts. Expect 13.8–14.7 V.',
    hintAm: 'ሞተሩ ሲሰራ ፕሮቦቹን በባትሪ ተርሚናሎች ላይ ያድርጉ። 13.8–14.7V ይጠብቁ።',
  },
  {
    id: 'positive-cable-drop', title: 'Positive feed voltage drop', titleAm: 'የአዎንታዊ መስመር ቮልቴጅ መቀነስ',
    keyState: 'cranking', redPart: 'batteryPositive', blackPart: 'starterSolenoid',
    minV: 0, maxV: 0.7,
    hint: 'While cranking, red on BAT_POS and black on STARTER_POS. This path includes the main fuse plus the cable.',
    hintAm: 'በሚነሳበት ጊዜ ቀዩ BAT_POS ጥቁሩ STARTER_POS ላይ። መንገዱ ዋናውን ፊውዝና ገመዱን ያካትታል።',
  },
  {
    id: 'ground-drop', title: 'Ground return voltage drop', titleAm: 'የመሬት መመለሻ ቮልቴጅ መቀነስ',
    keyState: 'cranking', redPart: 'starterCase', blackPart: 'batteryNegative',
    minV: 0, maxV: 0.3,
    hint: 'While cranking, red on STARTER_BODY and black on BAT_NEG. More than 0.3 V means a bad ground.',
    hintAm: 'በሚነሳበት ጊዜ ቀዩ STARTER_BODY ጥቁሩ BAT_NEG ላይ። ከ0.3V በላይ ማለት መሬቱ ተበላሽቷል።',
  },
  {
    id: 'charging-circuit-drop', title: 'Alternator-to-battery drop', titleAm: 'ከአልተርኔተር ወደ ባትሪ ቮልቴጅ መቀነስ',
    keyState: 'running', redPart: 'alternatorBPlus', blackPart: 'batteryPositive',
    minV: 0, maxV: 0.5,
    hint: 'Engine running, red on ALT_BPLUS and black on BAT_POS. A high drop means a resistive charging cable.',
    hintAm: 'ሞተሩ ሲሰራ ቀዩ ALT_BPLUS ጥቁሩ BAT_POS ላይ። ከፍተኛ መቀነስ ማለት የቻርጅ ገመድ ተቋርጧል።',
  },
  {
    id: 'alternator-output', title: 'Alternator regulated output', titleAm: 'የአልተርኔተር የተቆጣጠረ ውጤት',
    keyState: 'running', redPart: 'alternatorBPlus', blackPart: 'alternatorCase',
    minV: CHARGING_MIN_V, maxV: CHARGING_MAX_V,
    hint: 'Engine running, red on ALT_BPLUS and black on ALT_GND.',
    hintAm: 'ሞተሩ ሲሰራ ቀዩ ALT_BPLUS ጥቁሩ ALT_GND ላይ።',
  },
];

export type CheckpointStatus = 'setup' | 'pass' | 'fail';

export interface CheckpointResult {
  id: string;
  status: CheckpointStatus;
  valueV: number | null;
  message: string;
  messageAm: string;
}

export interface CheckpointState {
  scenario: Scenario;
  keyState: KeyState;
  redPart: WorkshopPartId | null;
  blackPart: WorkshopPartId | null;
}

export function checkpointById(id: string): CheckpointDef | undefined {
  return CHECKPOINTS.find((checkpoint) => checkpoint.id === id);
}

export function evaluateCheckpoint(
  checkpoint: CheckpointDef,
  state: CheckpointState,
): CheckpointResult {
  if (state.keyState !== checkpoint.keyState) {
    return {
      id: checkpoint.id,
      status: 'setup',
      valueV: null,
      message: `Set the ignition to "${checkpoint.keyState}" first.`,
      messageAm: `መጀመሪያ ቁልፉን ወደ "${checkpoint.keyState}" ያድርጉ።`,
    };
  }

  if (state.redPart !== checkpoint.redPart || state.blackPart !== checkpoint.blackPart) {
    return {
      id: checkpoint.id,
      status: 'setup',
      valueV: null,
      message: `Place the RED probe on ${checkpoint.redPart} and the BLACK probe on ${checkpoint.blackPart}.`,
      messageAm: `ቀዩን ፕሮብ በ${checkpoint.redPart} እና ጥቁሩን በ${checkpoint.blackPart} ላይ ያድርጉ።`,
    };
  }

  const valueV = measureDcVoltage(
    state.scenario,
    state.keyState,
    state.redPart,
    state.blackPart,
  );
  if (valueV === null) {
    return {
      id: checkpoint.id,
      status: 'setup',
      valueV: null,
      message: 'Both probes must be on electrical test points.',
      messageAm: 'ሁለቱም ፕሮቦች በኤሌክትሪክ የመለኪያ ነጥቦች ላይ መሆን አለባቸው።',
    };
  }

  const pass = valueV >= checkpoint.minV && valueV <= checkpoint.maxV;
  const range = `${checkpoint.minV.toFixed(1)}–${checkpoint.maxV.toFixed(1)} V`;
  return {
    id: checkpoint.id,
    status: pass ? 'pass' : 'fail',
    valueV,
    message: pass
      ? `Pass: ${valueV.toFixed(2)} V is within ${range}.`
      : `Fail: ${valueV.toFixed(2)} V is outside ${range}. Inspect the circuit.`,
    messageAm: pass
      ? `አልፏል፦ ${valueV.toFixed(2)}V በ${range} ውስጥ ነው።`
      : `አልተሳካም፦ ${valueV.toFixed(2)}V ከ${range} ውጭ ነው። ዑደቱን ይመርምሩ።`,
  };
}
