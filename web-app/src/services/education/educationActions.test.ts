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
}));

import { EducationActionError, runEducationAction } from './educationActions';

function completed(body: unknown, responseStatusCode = 200) {
  return {
    status: 'completed',
    responseStatusCode,
    responseBody: typeof body === 'string' ? body : JSON.stringify(body),
  };
}

describe('education-actions client', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_APPWRITE_EDUCATION_FUNCTION_ID', 'education-fn');
    mocks.createExecution.mockReset();
    mocks.createJWT.mockReset();
    mocks.createJWT.mockResolvedValue({ jwt: 'fresh-education-jwt' });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('sends the action, payload, and a fresh JWT, then unwraps server data', async () => {
    mocks.createExecution.mockResolvedValue(
      completed({ success: true, data: [{ $id: 'assignment-a' }] })
    );

    await expect(
      runEducationAction('list_assignments', { courseId: 'course-1' })
    ).resolves.toEqual([{ $id: 'assignment-a' }]);

    expect(mocks.createExecution).toHaveBeenCalledTimes(1);
    expect(mocks.createExecution.mock.calls[0][0]).toBe('education-fn');
    const requestBody = JSON.parse(String(mocks.createExecution.mock.calls[0][1])) as Record<
      string,
      unknown
    >;
    expect(requestBody).toEqual({
      action: 'list_assignments',
      payload: { courseId: 'course-1' },
      jwt: 'fresh-education-jwt',
    });
  });

  it('fails closed when the education function is not configured and never calls the SDK', async () => {
    vi.stubEnv('VITE_APPWRITE_EDUCATION_FUNCTION_ID', '');

    await expect(runEducationAction('list_assignments')).rejects.toMatchObject({
      name: 'EducationActionError',
      status: 0,
      message: expect.stringMatching(/not configured/i),
    });
    expect(mocks.createJWT).not.toHaveBeenCalled();
    expect(mocks.createExecution).not.toHaveBeenCalled();
  });

  it('still invokes the function without a JWT when token minting fails so the server can reject with 401', async () => {
    mocks.createJWT.mockRejectedValueOnce(new Error('no session'));
    mocks.createExecution.mockResolvedValue(completed({ success: true, data: [] }));

    await expect(runEducationAction('list_assignments', {})).resolves.toEqual([]);
    const requestBody = JSON.parse(String(mocks.createExecution.mock.calls[0][1])) as Record<
      string,
      unknown
    >;
    expect(requestBody).not.toHaveProperty('jwt');
  });

  it('maps unauthorized, forbidden, missing, validation, and server failures accurately', async () => {
    const cases = [
      {
        status: 401,
        body: { error: 'Authentication required or session expired.' },
        expectedStatus: 401,
        pattern: /session has expired/i,
      },
      {
        status: 403,
        body: { error: 'Assignment belongs to a different institution.' },
        expectedStatus: 403,
        pattern: /different institution/i,
      },
      {
        status: 404,
        body: { error: 'Assignment not found.' },
        expectedStatus: 404,
        pattern: /Assignment not found/,
      },
      {
        status: 409,
        body: { error: 'You have already submitted this assignment.' },
        expectedStatus: 409,
        pattern: /already submitted/i,
      },
      {
        status: 500,
        body: { error: 'internal stack trace secret' },
        expectedStatus: 500,
        pattern: /temporarily unavailable/i,
      },
    ];

    for (const testCase of cases) {
      mocks.createExecution.mockResolvedValueOnce(completed(testCase.body, testCase.status));
      let caught: unknown;
      try {
        await runEducationAction('list_assignments');
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(EducationActionError);
      expect(caught).toMatchObject({
        status: testCase.expectedStatus,
        message: expect.stringMatching(testCase.pattern),
      });
    }
  });

  it('maps network and function-not-found execution errors without exposing internals', async () => {
    mocks.createExecution.mockRejectedValueOnce(new Error('Failed to fetch'));
    await expect(runEducationAction('list_assignments')).rejects.toMatchObject({
      status: 0,
      message: expect.stringMatching(/Network error/i),
    });

    mocks.createExecution.mockRejectedValueOnce({ code: 404, message: 'function not found' });
    await expect(runEducationAction('list_assignments')).rejects.toMatchObject({
      status: 404,
      message: expect.stringMatching(/not available/i),
    });
  });

  it('rejects malformed or incomplete responses instead of returning fallback data', async () => {
    for (const body of ['not json', '', { success: true }, { success: false }]) {
      mocks.createExecution.mockResolvedValueOnce(completed(body));
      await expect(runEducationAction('list_assignments')).rejects.toMatchObject({
        status: 500,
        message: expect.stringMatching(/unexpected response/i),
      });
    }
  });
});
