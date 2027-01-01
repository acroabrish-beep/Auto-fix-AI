import { Functions, type Models } from 'appwrite';
import { account, client } from '../../lib/appwrite/client';
import { resolveAppwriteFunctionId } from '../../lib/appwriteConfig';

const functions = new Functions(client);

export class EducationActionError extends Error {
  status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = 'EducationActionError';
    this.status = status;
  }
}

function getEducationFunctionId(): string {
  const functionId = resolveAppwriteFunctionId('education').trim();

  if (!functionId) {
    throw new EducationActionError(
      'The education service is not configured. Please contact your administrator.',
      0
    );
  }
  return functionId;
}

function toStatusCode(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function safeServerMessage(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, 300) : '';
}

function mapExecutionError(statusCode: number, serverMessage: string): EducationActionError {
  if (statusCode === 401) {
    return new EducationActionError(
      'Your session has expired. Please sign in again.',
      401
    );
  }
  if (statusCode === 403) {
    return new EducationActionError(
      serverMessage || 'You do not have permission to perform this action.',
      403
    );
  }
  if (statusCode === 404) {
    return new EducationActionError(
      serverMessage || 'The requested record was not found.',
      404
    );
  }
  if (statusCode === 400 || statusCode === 409 || statusCode === 413) {
    return new EducationActionError(
      serverMessage || 'The request could not be completed.',
      statusCode
    );
  }
  if (statusCode >= 500) {
    return new EducationActionError(
      'The education service is temporarily unavailable. Please try again later.',
      500
    );
  }
  return new EducationActionError(
    serverMessage ||
      'The education service returned an unexpected response. Please try again.',
    statusCode || 500
  );
}

function mapExecutionFailure(error: unknown): EducationActionError {
  const details =
    error && typeof error === 'object'
      ? (error as { message?: unknown; code?: unknown; status?: unknown })
      : null;
  const rawMessage =
    typeof details?.message === 'string'
      ? details.message
      : typeof error === 'string'
        ? error
        : '';
  const code = toStatusCode(details?.code ?? details?.status);
  const lowerMessage = rawMessage.toLowerCase();

  if (/network|cors|failed to fetch|load failed|typeerror/.test(lowerMessage)) {
    return new EducationActionError(
      'Network error. Please check your connection and try again.',
      0
    );
  }
  if (code === 401 || /unauthorized|authentication/.test(lowerMessage)) {
    return new EducationActionError(
      'Your session has expired. Please sign in again.',
      401
    );
  }
  if (code === 403 || /forbidden/.test(lowerMessage)) {
    return new EducationActionError(
      'You do not have permission to perform this action.',
      403
    );
  }
  if (code === 404 || /not found|no matching/.test(lowerMessage)) {
    return new EducationActionError(
      'The education service is not available right now.',
      404
    );
  }
  return new EducationActionError(
    'The education service is temporarily unavailable. Please try again later.',
    500
  );
}

/**
 * Execute an authorized LMS action. Every request carries a freshly minted
 * Appwrite JWT; the server derives the caller profile, role, institution,
 * department and ownership from that verified identity. There is no client
 * fallback to direct Appwrite database access.
 */
export async function runEducationAction<T = unknown>(
  action: string,
  payload: Record<string, unknown> = {}
): Promise<T> {
  const functionId = getEducationFunctionId();

  let jwt: string | undefined;
  try {
    jwt = (await account.createJWT()).jwt;
  } catch {
    // Let the function reject the unauthenticated request with 401 instead of
    // masking it as a client-side configuration failure.
  }

  let execution: Models.Execution;
  try {
    execution = await functions.createExecution(
      functionId,
      JSON.stringify({ action, payload, ...(jwt ? { jwt } : {}) })
    );
  } catch (error) {
    throw mapExecutionFailure(error);
  }

  const statusCode = execution.responseStatusCode ?? 0;
  let parsed: unknown = null;
  if (execution.responseBody) {
    try {
      parsed = JSON.parse(execution.responseBody);
    } catch {
      parsed = null;
    }
  }
  const bodyRecord =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  const serverMessage = safeServerMessage(bodyRecord?.error);

  if (execution.status === 'failed' || statusCode >= 400) {
    throw mapExecutionError(statusCode, serverMessage);
  }
  if (serverMessage) {
    throw mapExecutionError(statusCode, serverMessage);
  }
  if (!execution.responseBody || !bodyRecord) {
    throw new EducationActionError(
      'The education service returned an unexpected response. Please try again.',
      500
    );
  }
  if ('data' in bodyRecord) {
    return bodyRecord.data as T;
  }
  throw new EducationActionError(
    'The education service returned an unexpected response. Please try again.',
    500
  );
}
