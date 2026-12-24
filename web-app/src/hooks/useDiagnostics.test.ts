// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DiagnosticRequest, DiagnosticResponse } from '../types';

const mocks = vi.hoisted(() => ({
  analyzeSymptoms: vi.fn(),
  saveSession: vi.fn(),
  listUserSessions: vi.fn(),
}));

const auth = vi.hoisted(() => ({
  user: { $id: 'user-1' },
  profile: { institutionId: 'inst-1' },
}));

vi.mock('../services/ai', () => ({
  diagnosticService: { analyzeSymptoms: mocks.analyzeSymptoms },
}));

vi.mock('../services/database/diagnostics', () => ({
  diagnosticsService: {
    saveSession: mocks.saveSession,
    listUserSessions: mocks.listUserSessions,
  },
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => auth,
}));

import { useDiagnostics } from './useDiagnostics';

const request: DiagnosticRequest = {
  vehicleId: 'vitz-1',
  description: 'Engine misfires when accelerating',
  symptoms: ['rough idle'],
  timing: 'Recently',
  warningLights: ['Check Engine'],
};

const result: DiagnosticResponse = {
  summary: 'Engine misfire under load',
  possibleCauses: [{ title: 'Worn spark plugs', description: 'Weak spark.', probability: 0.7 }],
  recommendedChecks: [{ title: 'Inspect plugs', description: 'Check gap.', toolsRequired: [] }],
  nextSteps: ['Scan for stored DTCs'],
  safetyNotes: ['Allow engine to cool.'],
  confidence: 0.8,
  disclaimer: 'Educational guidance only.',
};

describe('useDiagnostics.analyzeSymptoms error handling', () => {
  beforeEach(() => {
    mocks.analyzeSymptoms.mockReset();
    mocks.saveSession.mockReset();
    mocks.listUserSessions.mockReset();
    mocks.listUserSessions.mockResolvedValue([]);
  });

  it('catches a rejected analysis, stores a useful error, and resolves without an unhandled rejection', async () => {
    mocks.analyzeSymptoms.mockRejectedValue(
      new Error('The diagnostic service returned an invalid response. Please try again.')
    );

    const { result: hook } = renderHook(() => useDiagnostics());
    await waitFor(() => expect(mocks.listUserSessions).toHaveBeenCalled());

    let returned: unknown;
    await act(async () => {
      returned = await hook.current.analyzeSymptoms(request);
    });

    expect(returned).toBeNull();
    expect(hook.current.error).toBe(
      'The diagnostic service returned an invalid response. Please try again.'
    );
    expect(hook.current.loading).toBe(false);
    expect(hook.current.currentSession).toBeNull();
  });

  it('clears the previous error and stores the session on success', async () => {
    const session = {
      $id: 'session-1',
      userId: 'user-1',
      vehicleId: 'vitz-1',
      description: request.description,
      aiResponse: JSON.stringify(result),
      userInput: request.description,
      requestData: request,
      result,
      status: 'active' as const,
    };

    mocks.analyzeSymptoms.mockRejectedValueOnce(new Error('Temporary failure.'));
    mocks.analyzeSymptoms.mockResolvedValueOnce(result);
    mocks.saveSession.mockResolvedValue(session);

    const { result: hook } = renderHook(() => useDiagnostics());
    await waitFor(() => expect(mocks.listUserSessions).toHaveBeenCalled());

    await act(async () => {
      await hook.current.analyzeSymptoms(request);
    });
    expect(hook.current.error).toBe('Temporary failure.');

    await act(async () => {
      await hook.current.analyzeSymptoms(request);
    });
    expect(hook.current.error).toBeNull();
    expect(hook.current.currentSession).toEqual(session);
  });
});
