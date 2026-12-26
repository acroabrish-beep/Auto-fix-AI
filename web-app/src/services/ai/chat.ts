import { client, account } from '../../lib/appwrite';
import { Functions, type Models } from 'appwrite';

const functions = new Functions(client);

const CHAT_FUNCTION_ID = (import.meta.env.VITE_APPWRITE_CHAT_FUNCTION_ID as string | undefined)?.trim() || '';

/**
 * The chat service is powered exclusively by the real Gemini API through the
 * chat-ai Appwrite function. It never fabricates a demo answer: failures are
 * surfaced as errors so the UI can ask the user/admin to check the Gemini
 * configuration.
 */

export function parseChatResponse(responseBody?: string | null): string | null {
  if (!responseBody) return null;

  const trimmed = responseBody.trim();
  if (!trimmed) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    if (trimmed.includes('Chat AI is temporarily unavailable')) {
      return null;
    }
    return trimmed;
  }

  if (typeof parsed === 'string') {
    return parsed.trim() || null;
  }

  if (!parsed || typeof parsed !== 'object') {
    return null;
  }

  const data = parsed as Record<string, unknown>;

  const directFields = ['reply', 'response', 'message', 'text', 'answer', 'content', 'output'];
  for (const field of directFields) {
    const value = data[field];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }

  if (Array.isArray(data.choices)) {
    const content = (data.choices[0] as { message?: { content?: unknown } } | undefined)
      ?.message?.content;
    if (typeof content === 'string' && content.trim()) {
      return content.trim();
    }
  }

  // A "fallback" field is a legacy canned reply, never a genuine AI answer.
  return null;
}

export async function generateChatReply(message: string, systemPrompt?: string): Promise<string> {
  const trimmed = message.trim();
  if (!trimmed) {
    throw new Error('Please enter a question for the AI tutor.');
  }
  if (trimmed.length > 2000) {
    throw new Error('The question is too long. Keep it under 2,000 characters.');
  }

  if (!CHAT_FUNCTION_ID) {
    throw new Error(
      'The Gemini AI chat service is not configured (missing chat function ID). Please contact your administrator.'
    );
  }

  // Mint a fresh JWT so the chat-ai function can authenticate the caller
  // regardless of whether Appwrite auto-forwards the `x-appwrite-user-jwt`
  // header. The auth check in the function is preserved — a missing or
  // invalid JWT yields 401, never a bypass.
  let jwt: string | undefined;
  try {
    const jwtRes = await account.createJWT();
    jwt = jwtRes.jwt;
  } catch {
    // User is not authenticated; proceed without a JWT so the function
    // returns 401 and the caller sees a sign-in prompt.
  }

  let execution: Models.Execution;
  try {
    execution = await functions.createExecution(
      CHAT_FUNCTION_ID,
      JSON.stringify({
        message: trimmed,
        systemPrompt: systemPrompt?.trim() || undefined,
        ...(jwt ? { jwt } : {}),
      })
    );
  } catch (error: unknown) {
    const details =
      error && typeof error === 'object'
        ? (error as { code?: unknown; status?: unknown; message?: unknown })
        : null;
    const rawMessage = typeof details?.message === 'string' ? details.message : '';
    console.error('[chat-ai] execution error', {
      code: details?.code ?? details?.status,
      message: rawMessage || 'Unknown error',
    });
    const msg = rawMessage.toLowerCase();
    if (/network|cors|failed to fetch|load failed/.test(msg)) {
      throw new Error('Network error. Please check your connection and try again.');
    }
    if (details?.code === 404 || /not found/.test(msg)) {
      throw new Error('The chat service is not available right now.');
    }
    if (details?.code === 401 || /unauthorized|authentication/.test(msg)) {
      throw new Error('You are not allowed to use the chat. Please sign in.');
    }
    throw new Error('Something went wrong. Please try again later.');
  }

  const statusCode = execution.responseStatusCode ?? 0;
  const failed = execution.status === 'failed' || (statusCode > 0 && statusCode >= 400);

  if (failed) {
    let serverMessage = '';
    try {
      const parsed = execution.responseBody ? JSON.parse(execution.responseBody) : null;
      serverMessage = parsed?.error || '';
    } catch { /* ignore */ }
    console.error('[chat-ai] execution failed', { status: statusCode, body: execution.responseBody });
    if (statusCode === 401) throw new Error('You are not allowed to use the chat. Please sign in.');
    if (statusCode === 404) throw new Error('The chat service is not available right now.');
    if (statusCode === 503) {
      throw new Error(
        serverMessage || 'The Gemini AI service is temporarily at capacity. Please try again shortly.'
      );
    }
    if (statusCode >= 500) {
      throw new Error(
        serverMessage ||
          'The Gemini AI service is unavailable. Check the Gemini API configuration with your administrator.'
      );
    }
    throw new Error(serverMessage || 'Something went wrong. Please try again.');
  }

  if (execution.responseBody) {
    const parsed = parseChatResponse(execution.responseBody);
    if (parsed) {
      return parsed;
    }
  }

  console.warn('[chat-ai] Unexpected response:', execution.status, execution.responseStatusCode);
  throw new Error(
    'The Gemini AI service returned an unexpected response. Please try again or check the Gemini API configuration.'
  );
}
