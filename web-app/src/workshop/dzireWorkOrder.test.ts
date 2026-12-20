import { describe, expect, it } from 'vitest';
import {
  DZIRE_WORK_ORDERS,
  ckpWaveformSamples,
  evaluateDzireCase,
  getDzireWorkOrder,
  probeDzire,
  scoreDzireDiagnosis,
  summarizeClassResults,
  type DzireAttempt,
  type DzireClassAssignment,
} from './dzireWorkOrder';

describe('Suzuki Dzire electrical work orders', () => {
  it('CKP open circuit: no-start and P0335, with a missing scope waveform', () => {
    const ckp = getDzireWorkOrder('ckp-open');
    const state = evaluateDzireCase(ckp);
    expect(state.engineRuns).toBe(false);
    expect(state.dtcs).toContain('P0335');

    const scope = probeDzire(ckp, 'ckp', 'scope');
    expect(scope.value).toBe(0);
    expect(scope.note).toMatch(/missing/i);
    expect(ckpWaveformSamples(ckp).every((sample) => sample === 0)).toBe(true);

    const resistance = probeDzire(ckp, 'ckp', 'resistance');
    expect(resistance.value).toBe('OL');
    expect(resistance.status).toBe('fault');
  });

  it('a healthy CKP trace is not flat', () => {
    const healthySamples = ckpWaveformSamples(getDzireWorkOrder('ect-high-resistance'));
    expect(healthySamples.some((sample) => sample > 0)).toBe(true);
  });

  it('bad ground produces a measurable voltage drop on the multimeter', () => {
    const map = getDzireWorkOrder('map-bad-ground');
    const state = evaluateDzireCase(map);
    expect(state.groundDropV).toBeGreaterThan(0.3);

    const reading = probeDzire(map, 'ground', 'dc_volts');
    expect(reading.value).toBeCloseTo(0.45, 2);
    expect(reading.unit).toBe('V');
    expect(reading.status).toBe('fault');
  });

  it('probing the wrong component gives a real healthy reading, never an error', () => {
    const ckp = getDzireWorkOrder('ckp-open');
    const wrongPin = probeDzire(ckp, 'ect', 'dc_volts');
    expect(wrongPin.value).toBeCloseTo(2.2, 1);
    expect(wrongPin.status).toBe('ok');
    expect(wrongPin.note.length).toBeGreaterThan(5);
  });

  it('rejects a wrong diagnosis and accepts the correct one, closing the work order', () => {
    const injector = getDzireWorkOrder('injector-clogged');
    const wrong = scoreDzireDiagnosis(
      injector,
      { componentId: 'injector_1', faultType: 'open' },
      4,
      120
    );
    expect(wrong.correct).toBe(false);
    expect(wrong.score).toBe(0);

    const right = scoreDzireDiagnosis(
      injector,
      { componentId: 'injector_1', faultType: 'clogged_injector' },
      4,
      120
    );
    expect(right.correct).toBe(true);
    expect(right.score).toBeGreaterThanOrEqual(60);
    expect(right.feedback).toMatch(/Work order closed/i);
    expect(right.feedbackAm).toMatch(/ተዘግቷል/);
  });

  it('penalises excessive measurements and time over the limit', () => {
    const battery = getDzireWorkOrder('battery-weak');
    const efficient = scoreDzireDiagnosis(battery, { componentId: 'battery', faultType: 'weak_battery' }, 2, 60);
    const inefficient = scoreDzireDiagnosis(battery, { componentId: 'battery', faultType: 'weak_battery' }, 14, 60 * 20);
    expect(efficient.score).toBe(100);
    expect(inefficient.score).toBeLessThan(efficient.score);
    expect(inefficient.score).toBeGreaterThanOrEqual(60);
  });

  it('assigns one fault to a class and summarizes the results', () => {
    const assignment: DzireClassAssignment = {
      classCode: 'TVET-AUTO-2A',
      caseId: 'ckp-open',
      assignedAt: '2026-12-20T00:00:00.000Z',
    };
    const attempts: DzireAttempt[] = [
      { id: 'a1', studentName: 'Abebe', caseId: 'ckp-open', componentId: 'ckp', faultType: 'open', correct: true, score: 94, measurements: 5, elapsedSec: 300, createdAt: '2026-12-20T01:00:00.000Z', classCode: 'TVET-AUTO-2A' },
      { id: 'a2', studentName: 'Sara', caseId: 'ckp-open', componentId: 'ect', faultType: 'open', correct: false, score: 0, measurements: 8, elapsedSec: 500, createdAt: '2026-12-20T01:10:00.000Z', classCode: 'TVET-AUTO-2A' },
      { id: 'a3', studentName: 'Other class', caseId: 'ckp-open', componentId: 'ckp', faultType: 'open', correct: true, score: 100, measurements: 2, elapsedSec: 100, createdAt: '2026-12-20T01:20:00.000Z', classCode: 'TVET-AUTO-3B' },
    ];
    const summary = summarizeClassResults(attempts, assignment);
    expect(summary.caseId).toBe('ckp-open');
    expect(summary.attemptCount).toBe(2);
    expect(summary.uniqueStudents).toBe(2);
    expect(summary.averageScore).toBe(47);
    expect(summary.passRate).toBe(50);
  });

  it('ships every work order with an allowed-tool list and a time limit', () => {
    expect(DZIRE_WORK_ORDERS.length).toBeGreaterThanOrEqual(5);
    for (const order of DZIRE_WORK_ORDERS) {
      expect(order.allowedTools.length).toBeGreaterThan(0);
      expect(order.timeLimitMin).toBeGreaterThan(0);
      expect(order.dtc).toMatch(/^[PBCU]\d{4}$/);
    }
  });
});
