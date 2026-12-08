// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  classifyRestingBatteryVoltage,
  isCorrectLabAnswer,
  type LabAnswer,
} from './labLogic';
import { labService } from './labService';
import type { LabAttemptInput } from '../../types';

const { getAccountMock, createRowMock } = vi.hoisted(() => ({
  getAccountMock: vi.fn(),
  createRowMock: vi.fn(),
}));

vi.mock('../../lib/appwrite', () => ({
  account: { get: getAccountMock },
  tablesDB: { createRow: createRowMock },
  ID: { unique: vi.fn(() => 'row-1') },
  Query: { equal: vi.fn(), orderDesc: vi.fn(), limit: vi.fn() },
  DATABASE_ID: 'test-db',
  LAB_ATTEMPTS_TABLE_ID: 'lab_attempts',
}));

const correctAnswer: LabAnswer = {
  mode: 'dc_voltage',
  range: 20,
  probesConnected: true,
  interpretation: 'low',
};

describe('isCorrectLabAnswer', () => {
  it('requires DC voltage mode in step 0', () => {
    expect(isCorrectLabAnswer(0, correctAnswer)).toBe(true);
    expect(isCorrectLabAnswer(0, { ...correctAnswer, mode: 'resistance' })).toBe(false);
  });

  it('requires the 20V range in step 1', () => {
    expect(isCorrectLabAnswer(1, correctAnswer)).toBe(true);
    expect(isCorrectLabAnswer(1, { ...correctAnswer, range: 200 })).toBe(false);
  });

  it('requires connected probes in step 2', () => {
    expect(isCorrectLabAnswer(2, correctAnswer)).toBe(true);
    expect(isCorrectLabAnswer(2, { ...correctAnswer, probesConnected: false })).toBe(false);
  });

  it('requires the low-battery interpretation in step 3', () => {
    expect(isCorrectLabAnswer(3, correctAnswer)).toBe(true);
    expect(isCorrectLabAnswer(3, { ...correctAnswer, interpretation: 'normal' })).toBe(false);
    expect(isCorrectLabAnswer(3, { ...correctAnswer, interpretation: null })).toBe(false);
  });

  it('rejects unknown step numbers', () => {
    expect(isCorrectLabAnswer(4, correctAnswer)).toBe(false);
    expect(isCorrectLabAnswer(-1, correctAnswer)).toBe(false);
  });
});

describe('classifyRestingBatteryVoltage', () => {
  it('classifies the weak-battery training value as low', () => {
    expect(classifyRestingBatteryVoltage(12.2)).toBe('low');
  });

  it('classifies 12.6V as normal for this training exercise', () => {
    expect(classifyRestingBatteryVoltage(12.6)).toBe('normal');
  });

  it('classifies values below 12.4V as low', () => {
    expect(classifyRestingBatteryVoltage(12.39)).toBe('low');
  });

  it('rejects invalid voltage values', () => {
    expect(() => classifyRestingBatteryVoltage(Number.NaN)).toThrow(RangeError);
    expect(() => classifyRestingBatteryVoltage(-1)).toThrow(RangeError);
  });
});

const attempt: LabAttemptInput = {
  userId: 'user-1',
  moduleId: 'engine-basics',
  exerciseId: 'resting-voltage',
  score: 88,
  durationSec: 12,
  mistakes: 1,
  passed: true,
  completedAt: '2026-01-01T00:00:00.000Z',
};

describe('labService.saveLabAttempt', () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    localStorage.clear();
    getAccountMock.mockReset();
    createRowMock.mockReset();
    // The fallback path intentionally warns; keep the test output readable.
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    localStorage.clear();
    warnSpy.mockRestore();
  });

  it('returns savedRemotely true only when the server save succeeds', async () => {
    getAccountMock.mockResolvedValue({ $id: 'user-1' });
    createRowMock.mockResolvedValue({ $id: 'row-1' });

    const result = await labService.saveLabAttempt(attempt);

    expect(result.savedRemotely).toBe(true);
    expect(createRowMock).toHaveBeenCalledTimes(1);
  });

  it('returns savedRemotely false when the server save fails and keeps a local copy', async () => {
    getAccountMock.mockResolvedValue({ $id: 'user-1' });
    createRowMock.mockRejectedValue(new Error('server unavailable'));

    const result = await labService.saveLabAttempt(attempt);

    expect(result.savedRemotely).toBe(false);
    expect(localStorage.getItem('autofix_ai_lab_attempts_v1')).toContain('resting-voltage');
  });

  it('returns savedRemotely false when there is no authenticated session', async () => {
    getAccountMock.mockRejectedValue(new Error('no session'));

    const result = await labService.saveLabAttempt(attempt);

    expect(result.savedRemotely).toBe(false);
  });
});
