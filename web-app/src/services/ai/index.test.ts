import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createExecution: vi.fn(),
  createJWT: vi.fn(),
}));

vi.mock('../../lib/appwrite/client', () => ({
  client: {},
  account: { createJWT: mocks.createJWT },
}));
vi.mock('appwrite', () => ({
  Functions: class {
    createExecution(...args: unknown[]) {
      return mocks.createExecution(...args);
    }
  },
  ExecutionMethod: {},
}));

import { diagnosticService } from './index';

const request = {
  vehicleId: 'vitz-1',
  description: 'Engine misfires when accelerating',
  symptoms: ['rough idle'],
  timing: 'Recently',
  warningLights: ['Check Engine'],
};

const response = {
  summary: 'Engine misfire under load',
  possibleCauses: [
    { title: 'Worn spark plugs', description: 'Weak spark under load.', probability: 0.7 },
  ],
  recommendedChecks: [
    { title: 'Inspect spark plugs', description: 'Check gap and condition.', toolsRequired: ['Socket'] },
  ],
  nextSteps: ['Scan for stored DTCs'],
  safetyNotes: ['Allow the engine to cool.'],
  confidence: 0.8,
  disclaimer: 'Educational guidance only; consult a qualified mechanic.',
};

function completed(responseBody: string, responseStatusCode = 200) {
  return { status: 'completed', responseStatusCode, responseBody };
}

describe('diagnosticService.analyzeSymptoms response parsing', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_APPWRITE_DIAGNOSTIC_FUNCTION_ID', 'diagnostic-fn');
    mocks.createExecution.mockReset();
    mocks.createJWT.mockReset();
    mocks.createJWT.mockResolvedValue({ jwt: 'fresh-diagnostic-jwt' });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('accepts plain JSON responses and preserves the DiagnosticResponse contract', async () => {
    mocks.createExecution.mockResolvedValue(completed(JSON.stringify(response)));

    await expect(diagnosticService.analyzeSymptoms(request)).resolves.toEqual(response);
    expect(mocks.createExecution).toHaveBeenCalledWith(
      'diagnostic-fn',
      expect.stringContaining('"vehicleId":"vitz-1"')
    );
    const requestBody = JSON.parse(String(mocks.createExecution.mock.calls[0][1])) as Record<string, unknown>;
    expect(requestBody.jwt).toBe('fresh-diagnostic-jwt');
  });

  it('still invokes the function when a JWT cannot be minted so the function can reject or use injected auth', async () => {
    mocks.createJWT.mockRejectedValueOnce(new Error('no session'));
    mocks.createExecution.mockResolvedValue(completed(JSON.stringify(response)));

    await expect(diagnosticService.analyzeSymptoms(request)).resolves.toEqual(response);
    const requestBody = JSON.parse(String(mocks.createExecution.mock.calls[0][1])) as Record<string, unknown>;
    expect(requestBody).not.toHaveProperty('jwt');
  });

  it('surfaces a distinct capacity failure from Gemini HTTP 503 instead of a local defect', async () => {
    mocks.createExecution.mockResolvedValue(
      completed(
        JSON.stringify({
          error: 'The diagnostic AI service is temporarily at capacity (HTTP 503). Please try again shortly.',
        }),
        503
      )
    );

    await expect(diagnosticService.analyzeSymptoms(request)).rejects.toThrow(
      /temporarily at capacity \(HTTP 503\)/
    );
  });

  it('accepts Markdown-fenced JSON responses, including envelope replies', async () => {
    const fenced = `\`\`\`json\n${JSON.stringify(response, null, 2)}\n\`\`\``;

    mocks.createExecution.mockResolvedValueOnce(completed(fenced));
    await expect(diagnosticService.analyzeSymptoms(request)).resolves.toEqual(response);

    mocks.createExecution.mockResolvedValueOnce(completed(JSON.stringify({ reply: fenced })));
    await expect(diagnosticService.analyzeSymptoms(request)).resolves.toEqual(response);
  });

  it('surfaces safe structured server errors with status codes', async () => {
    mocks.createExecution.mockResolvedValue(
      completed(
        JSON.stringify({ error: 'The AI service returned malformed JSON. Please try again.' }),
        502
      )
    );

    await expect(diagnosticService.analyzeSymptoms(request)).rejects.toThrow(
      'The AI service returned malformed JSON. Please try again.'
    );
  });

  it('rejects malformed, incomplete, or non-diagnostic responses instead of showing raw text', async () => {
    for (const body of ['not json at all', '{"summary": ""}', '{"possibleCauses": []}', '```json\n{"summary":\n```']) {
      mocks.createExecution.mockResolvedValueOnce(completed(body));
      await expect(diagnosticService.analyzeSymptoms(request)).rejects.toThrow(
        'The diagnostic service returned an invalid response. Please try again.'
      );
    }
  });

  it('maps failed execution errors without exposing raw upstream details', async () => {
    mocks.createExecution.mockRejectedValue({ code: 500, message: 'internal stack trace secret' });

    await expect(diagnosticService.analyzeSymptoms(request)).rejects.toThrow(
      'Something went wrong on our side. Please try again later.'
    );
  });
});
