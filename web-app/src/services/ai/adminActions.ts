import { account, client } from '../../lib/appwrite/client';
import { resolveAdminActionFunctionId } from '../../lib/appwriteConfig';
import { Functions, type Models } from 'appwrite';

const functions = new Functions(client);

function getServerFunctionId(): string {
  const functionId = resolveAdminActionFunctionId().trim();

  if (!functionId) {
    throw new Error(
      'The administrative actions service is not configured. Please contact your administrator.'
    );
  }
  return functionId;
}

function classifyError(error: unknown, statusCode?: number): { message: string; status: number } {
  const details =
    error && typeof error === 'object'
      ? (error as { message?: unknown; code?: unknown; status?: unknown })
      : null;
  const rawMessage =
    details && typeof details.message === 'string'
      ? details.message
      : typeof error === 'string'
        ? error
        : '';
  const rawCode = details?.code ?? details?.status ?? statusCode ?? 0;
  const numericCode = typeof rawCode === 'number' ? rawCode : Number(rawCode);
  const code = Number.isFinite(numericCode) ? numericCode : 0;
  // Log real details for operators; never surface them to users.
  // eslint-disable-next-line no-console
  console.error('[adminActions] execution error', { code, status: statusCode, message: rawMessage });

  const msg = rawMessage.toLowerCase();
  if (code === 401 || /unauthorized|authentication required|not allowed/.test(msg)) {
    return { message: 'You are not allowed to perform this action. Please sign in and try again.', status: 401 };
  }
  if (code === 404 || /not found|function.*not.*found|no matching/.test(msg)) {
    return { message: 'The requested service is not available. Please try again later.', status: 404 };
  }
  if (/network|cors|failed to fetch|load failed|typeerror/.test(msg)) {
    return { message: 'Network error. Please check your connection and try again.', status: 0 };
  }
  if (code >= 500 || code === 0) {
    return { message: 'Something went wrong on our side. Please try again later.', status: 500 };
  }
  return { message: 'Something went wrong. Please try again.', status: code || 500 };
}

export async function runAdminAction<T = unknown>(
  action: string,
  payload: Record<string, unknown> = {}
): Promise<T> {
  // Mint a fresh JWT so the server function can verify the caller regardless
  // of whether Appwrite auto-forwards the x-appwrite-user-jwt header.
  let jwt: string | undefined;
  try {
    jwt = (await account.createJWT()).jwt;
  } catch {
    // The function will verify Appwrite's injected headers or return 401.
  }

  let execution: Models.Execution;
  try {
    execution = await functions.createExecution(
      getServerFunctionId(),
      JSON.stringify({ action, payload, ...(jwt ? { jwt } : {}) })
    );
  } catch (error: unknown) {
    const { message } = classifyError(error);
    throw new Error(message);
  }

  const statusCode = execution.responseStatusCode ?? 0;

  const parseBody = (): unknown => {
    if (!execution.responseBody) return null;
    try {
      return JSON.parse(execution.responseBody);
    } catch {
      return null;
    }
  };

  const parsedBody = parseBody();
  const bodyRecord =
    parsedBody && typeof parsedBody === 'object' && !Array.isArray(parsedBody)
      ? (parsedBody as Record<string, unknown>)
      : null;

  if (execution.status === 'failed' || statusCode >= 400) {
    const serverError = typeof bodyRecord?.error === 'string' ? bodyRecord.error : '';
    const { message } = classifyError(new Error(serverError), statusCode);
    throw new Error(message);
  }

  if (!execution.responseBody) {
    throw new Error('Something went wrong. Please try again.');
  }

  if (typeof bodyRecord?.error === 'string') {
    const { message } = classifyError(new Error(bodyRecord.error), statusCode);
    throw new Error(message);
  }

  if (bodyRecord && typeof bodyRecord === 'object' && 'data' in bodyRecord) {
    return bodyRecord.data as T;
  }

  return parsedBody as T;
}
