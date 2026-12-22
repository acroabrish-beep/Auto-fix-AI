import { describe, expect, it } from 'vitest';
import {
  addStoredFaultCode,
  clearObdBlockedReason,
  clearSimulatedObdCodes,
  scanSimulatedObd,
  scannerHasPower,
} from './obdDiagnostics';

describe('simulated OBD-II rules', () => {
  it('requires ignition power to scan', () => {
    expect(scannerHasPower('off')).toBe(false);
    expect(scannerHasPower('cranking')).toBe(false);
    expect(scannerHasPower('acc')).toBe(true);
    expect(scannerHasPower('running')).toBe(true);

    expect(scanSimulatedObd('off', ['P0302'])).toMatchObject({
      ok: false,
      codes: [],
    });
    expect(scanSimulatedObd('cranking', ['P0302']).ok).toBe(false);
  });

  it('scans stored simulated codes in Accessory or Running', () => {
    expect(scanSimulatedObd('acc', ['P0302', 'P0302', 'P0101'])).toMatchObject({
      ok: true,
      codes: ['P0302', 'P0101'],
    });
    expect(scanSimulatedObd('running', [])).toMatchObject({
      ok: true,
      codes: [],
    });
    expect(scanSimulatedObd('acc', []).message).toMatch(/no stored DTCs/i);
  });

  it('records each fault code once', () => {
    const first = addStoredFaultCode([], 'faulty_coil_2');
    expect(first).toEqual(['P0302']);
    expect(addStoredFaultCode(first, 'faulty_coil_2')).toEqual(['P0302']);
    expect(addStoredFaultCode(first, 'clogged_air_filter')).toEqual(['P0302', 'P0101']);
    expect(addStoredFaultCode(first, 'healthy')).toEqual(['P0302']);
  });

  it('refuses to clear before a scan, while running, or with an active fault', () => {
    const codes = ['P0302'];

    const unscanned = clearSimulatedObdCodes({
      keyState: 'acc',
      activeFault: 'healthy',
      hasScanned: false,
      storedCodes: codes,
    });
    expect(unscanned.cleared).toBe(false);
    expect(unscanned.remainingCodes).toEqual(codes);
    expect(unscanned.message).toMatch(/scan before/i);

    const running = clearSimulatedObdCodes({
      keyState: 'running',
      activeFault: 'healthy',
      hasScanned: true,
      storedCodes: codes,
    });
    expect(running.cleared).toBe(false);
    expect(running.remainingCodes).toEqual(codes);
    expect(running.message).toMatch(/engine OFF/i);

    const activeFault = clearSimulatedObdCodes({
      keyState: 'acc',
      activeFault: 'faulty_coil_2',
      hasScanned: true,
      storedCodes: codes,
    });
    expect(activeFault.cleared).toBe(false);
    expect(activeFault.remainingCodes).toEqual(codes);
    expect(activeFault.message).toMatch(/P0302/);
    expect(activeFault.message).toMatch(/still active/i);
  });

  it('clears repaired stored codes in Accessory and reports an already-empty memory', () => {
    const cleared = clearSimulatedObdCodes({
      keyState: 'acc',
      activeFault: 'healthy',
      hasScanned: true,
      storedCodes: ['P0302', 'P0101'],
    });
    expect(cleared.cleared).toBe(true);
    expect(cleared.remainingCodes).toEqual([]);
    expect(cleared.message).toMatch(/Cleared 2/);

    const empty = clearSimulatedObdCodes({
      keyState: 'acc',
      activeFault: 'healthy',
      hasScanned: true,
      storedCodes: [],
    });
    expect(empty.cleared).toBe(true);
    expect(empty.remainingCodes).toEqual([]);
    expect(empty.message).toMatch(/already empty/i);
  });

  it('explains why the clear control is blocked', () => {
    expect(
      clearObdBlockedReason({
        keyState: 'acc',
        activeFault: 'healthy',
        hasScanned: false,
        storedCodes: [],
      }),
    ).toMatch(/scan first/i);
    expect(
      clearObdBlockedReason({
        keyState: 'running',
        activeFault: 'healthy',
        hasScanned: true,
        storedCodes: [],
      }),
    ).toMatch(/Accessory/i);
    expect(
      clearObdBlockedReason({
        keyState: 'acc',
        activeFault: 'stuck_thermostat',
        hasScanned: true,
        storedCodes: ['P0128'],
      }),
    ).toMatch(/P0128/);
    expect(
      clearObdBlockedReason({
        keyState: 'acc',
        activeFault: 'healthy',
        hasScanned: true,
        storedCodes: [],
      }),
    ).toBeNull();
  });
});
