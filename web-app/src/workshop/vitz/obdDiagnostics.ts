import type { KeyState } from '../../lab/engine/circuit';
import { VITZ_FAULTS, type VitzFaultId } from './vitzData';

/**
 * Deterministic simulated OBD-II behaviour for the Vitz training scenario.
 *
 * This module never talks to a vehicle or a real scan tool. It models only the
 * educational rules: the DLC needs ignition power to scan, codes clear only
 * after a scan when the physical fault is repaired and the engine is stopped,
 * and clearing does not hide an active fault.
 */

export interface ObdScanResult {
  ok: boolean;
  codes: string[];
  message: string;
  messageAm: string;
}

export interface ObdClearResult {
  cleared: boolean;
  remainingCodes: string[];
  message: string;
  messageAm: string;
}

function uniqueCodes(codes: readonly string[]): string[] {
  return Array.from(new Set(codes.filter((code) => typeof code === 'string' && code.trim().length > 0)));
}

export function addStoredFaultCode(codes: readonly string[], faultId: VitzFaultId): string[] {
  const next = uniqueCodes(codes);
  const dtc = VITZ_FAULTS[faultId]?.dtc;
  if (!dtc || next.includes(dtc)) return next;
  return [...next, dtc];
}

export function scannerHasPower(keyState: KeyState): boolean {
  return keyState === 'acc' || keyState === 'running';
}

export function scanSimulatedObd(
  keyState: KeyState,
  storedCodes: readonly string[],
): ObdScanResult {
  const codes = uniqueCodes(storedCodes);
  if (keyState === 'cranking') {
    return {
      ok: false,
      codes: [],
      message:
        'Scan aborted while cranking: supply voltage is unstable. Scan in Accessory or with the engine Running.',
      messageAm:
        'ሞተሩ እየተሽከረከረ ሳለ ስካኑ ተቋርጧል፦ የኃይል ቮልቴጅ የተረጋጋ አይደለም። በAccessory ወይም ሞተሩ Running ሆኖ ይስካኑ።',
    };
  }
  if (!scannerHasPower(keyState)) {
    return {
      ok: false,
      codes: [],
      message:
        'No communication with the simulated ECU. Turn the ignition to Accessory or Running so the DLC has power.',
      messageAm:
        'ከማስመሰያው ኢሲዩ ጋር ግንኙነት አልተፈጠረም። የDLC ኃይል እንዲያገኝ ቁልፉን Accessory ወይም Running ያድርጉ።',
    };
  }
  if (codes.length === 0) {
    return {
      ok: true,
      codes: [],
      message: 'Simulated ECU returned no stored DTCs.',
      messageAm: 'ማስመሰያው ኢሲዩ ምንም የተከማቸ DTC አልመለሰም።',
    };
  }
  return {
    ok: true,
    codes,
    message: `Simulated ECU returned ${codes.length} stored DTC(s).`,
    messageAm: `ማስመሰያው ኢሲዩ ${codes.length} የተከማቹ DTC መልሷል።`,
  };
}

export interface ObdClearInput {
  keyState: KeyState;
  activeFault: VitzFaultId;
  hasScanned: boolean;
  storedCodes: readonly string[];
}

export function clearSimulatedObdCodes(input: ObdClearInput): ObdClearResult {
  const codes = uniqueCodes(input.storedCodes);
  if (!input.hasScanned) {
    return {
      cleared: false,
      remainingCodes: codes,
      message: 'Run an OBD-II scan before attempting to clear stored codes.',
      messageAm: 'የተከማቹ ኮዶችን ለማጥፋት መጀመሪያ የOBD-II ስካን ያካሂዱ።',
    };
  }

  if (input.keyState !== 'acc') {
    return {
      cleared: false,
      remainingCodes: codes,
      message:
        'To clear stored codes, turn the ignition to Accessory (ignition ON, engine OFF).',
      messageAm:
        'የተከማቹ ኮዶችን ለማጥፋት ቁልፉን Accessory ያድርጉ (እንጀን ON፣ ሞተሩ OFF)።',
    };
  }

  const fault = VITZ_FAULTS[input.activeFault] ?? VITZ_FAULTS.healthy;
  if (fault.dtc) {
    return {
      cleared: false,
      remainingCodes: codes,
      message: `Cannot clear ${fault.dtc}: the fault is still active. Repair the cause first, then rescan and clear.`,
      messageAm: `${fault.dtc} ማጥፋት አይቻልም፦ ስህተቱ አሁንም ንቁ ነው። መጀመሪያ መንስኤውን ያስተካክሉ፣ ከዚያ እንደገና ይስካኑና ያጥፉ።`,
    };
  }

  if (codes.length === 0) {
    return {
      cleared: true,
      remainingCodes: [],
      message: 'No stored codes to clear. DTC memory is already empty.',
      messageAm: 'የሚጠፋ የተከማቸ ኮድ የለም። የDTC ማህደረ ትውስታው አስቀድሞ ባዶ ነው።',
    };
  }

  return {
    cleared: true,
    remainingCodes: [],
    message: `Cleared ${codes.length} stored DTC(s) from simulated ECU memory.`,
    messageAm: `ከማስመሰያው ኢሲዩ ማህደረ ትውስታ ${codes.length} የተከማቹ DTC ጠፍተዋል።`,
  };
}

/** Reason the clear button is unavailable, or null when it may be attempted. */
export function clearObdBlockedReason(input: ObdClearInput): string | null {
  if (!input.hasScanned) return 'Run a scan first.';
  if (input.keyState !== 'acc') {
    return 'Switch to Accessory (ignition ON, engine OFF) to clear codes.';
  }
  const fault = VITZ_FAULTS[input.activeFault] ?? VITZ_FAULTS.healthy;
  if (fault.dtc) {
    return `Repair the active fault (${fault.dtc}) before clearing codes.`;
  }
  return null;
}
