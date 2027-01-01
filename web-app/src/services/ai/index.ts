import { account, client } from "../../lib/appwrite/client";
import { resolveAppwriteFunctionId } from "../../lib/appwriteConfig";
import { Functions, ExecutionMethod, type Models } from "appwrite";
import { DiagnosticRequest, DiagnosticResponse } from "../../types";

const functions = new Functions(client);

export function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function toPossibleCauses(value: unknown): { title: string; description: string; probability: number }[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const cause = item as Record<string, unknown>;
      if (typeof cause.title !== "string" || !cause.title.trim()) return null;
      return {
        title: cause.title.trim(),
        description: typeof cause.description === "string" ? cause.description.trim() : "",
        probability: typeof cause.probability === "number" ? Math.min(1, Math.max(0, cause.probability)) : 0.5,
      };
    })
    .filter((item): item is { title: string; description: string; probability: number } => item != null);
}

function toRecommendedChecks(value: unknown): { title: string; description: string; toolsRequired: string[] }[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const check = item as Record<string, unknown>;
      if (typeof check.title !== "string" || !check.title.trim()) return null;
      return {
        title: check.title.trim(),
        description: typeof check.description === "string" ? check.description.trim() : "",
        toolsRequired: toStringArray(check.toolsRequired),
      };
    })
    .filter((item): item is { title: string; description: string; toolsRequired: string[] } => item != null);
}

const DIAGNOSTIC_DISCLAIMER_FALLBACK =
  "Diagnostic disclaimer: AI-generated analysis is for informational purposes only.";
const INVALID_DIAGNOSTIC_RESPONSE_MESSAGE =
  "The diagnostic service returned an invalid response. Please try again.";

function extractFirstBalancedJsonObject(text: string): string | null {
  const start = text.indexOf("{");
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

function extractJsonObject(reply: string): Record<string, unknown> | null {
  const trimmed = reply.replace(/^\uFEFF/, "").trim();
  if (!trimmed) return null;

  const candidates = [trimmed];
  const fencePattern = /```[a-zA-Z0-9_-]*[ \t]*\r?\n?([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  while ((match = fencePattern.exec(trimmed)) !== null) {
    const block = match[1].trim();
    if (block) candidates.push(block);
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Try the next candidate or the balanced-object extraction below.
    }
  }

  for (const candidate of candidates) {
    const objectCandidate = extractFirstBalancedJsonObject(candidate);
    if (!objectCandidate || objectCandidate === candidate) continue;
    try {
      const parsed = JSON.parse(objectCandidate);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Fall through to the controlled error in analyzeSymptoms().
    }
  }

  return null;
}

function normalizeDiagnosticObject(data: Record<string, unknown>): DiagnosticResponse | null {
  if (typeof data.summary !== "string" || !data.summary.trim()) return null;
  const confidence =
    typeof data.confidence === "number" && Number.isFinite(data.confidence)
      ? Math.min(1, Math.max(0, data.confidence))
      : 0.5;
  return {
    summary: data.summary.trim(),
    possibleCauses: toPossibleCauses(data.possibleCauses),
    recommendedChecks: toRecommendedChecks(data.recommendedChecks),
    nextSteps: toStringArray(data.nextSteps),
    safetyNotes: toStringArray(data.safetyNotes),
    confidence,
    disclaimer:
      typeof data.disclaimer === "string" && data.disclaimer.trim()
        ? data.disclaimer.trim()
        : DIAGNOSTIC_DISCLAIMER_FALLBACK,
  };
}

function parseStructuredDiagnosis(reply: string): DiagnosticResponse | null {
  const data = extractJsonObject(reply);
  return data ? normalizeDiagnosticObject(data) : null;
}

function toSafeServerErrorMessage(text: string): string | null {
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const message = (parsed as Record<string, unknown>).error;
    if (typeof message !== "string") return null;
    const trimmed = message.trim();
    if (!trimmed || trimmed.length > 300 || /[\r\n]/.test(trimmed)) return null;
    if (/stack|eyJ|bearer\s|api[_-]?key|secret/i.test(trimmed)) return null;
    return trimmed;
  } catch {
    return null;
  }
}

const MAX_DIAGNOSTIC_PAYLOAD_SIZE = 10 * 1024; // 10KB

function validateDiagnosticRequest(request: DiagnosticRequest): { valid: boolean; error?: string } {
  const payloadString = JSON.stringify(request);
  if (payloadString.length > MAX_DIAGNOSTIC_PAYLOAD_SIZE) {
    return { valid: false, error: 'Request payload exceeds maximum size (10KB).' };
  }

  if (!request.vehicleId || typeof request.vehicleId !== 'string' || request.vehicleId.trim().length === 0) {
    return { valid: false, error: 'vehicleId is required and must be a non-empty string.' };
  }
  if (!request.description || typeof request.description !== 'string' || request.description.trim().length === 0) {
    return { valid: false, error: 'description is required and must be a non-empty string.' };
  }
  if (!Array.isArray(request.symptoms) || request.symptoms.length > 10) {
    return { valid: false, error: 'symptoms must be an array with at most 10 items.' };
  }
  for (const s of request.symptoms) {
    if (typeof s !== 'string' || s.trim().length === 0) {
      return { valid: false, error: 'Each symptom must be a non-empty string.' };
    }
  }
  if (!request.timing || typeof request.timing !== 'string' || request.timing.trim().length === 0) {
    return { valid: false, error: 'timing is required and must be a non-empty string.' };
  }
  if (!Array.isArray(request.warningLights)) {
    return { valid: false, error: 'warningLights must be an array.' };
  }
  for (const wl of request.warningLights) {
    if (typeof wl !== 'string' || wl.trim().length === 0) {
      return { valid: false, error: 'Each warning light must be a non-empty string.' };
    }
  }
  return { valid: true };
}

function classifyExecutionError(error: unknown, statusCode?: number): { message: string; status: number } {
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
  console.error('[diagnostics] execution error', { code, status: statusCode });

  const msg = rawMessage.toLowerCase();
  if (code === 401 || /unauthorized|authentication required|not allowed/.test(msg)) {
    return { message: 'You are not allowed to run diagnostics. Please sign in.', status: 401 };
  }
  if (code === 404 || /not found/.test(msg)) {
    return { message: 'The diagnostic service is not available right now.', status: 404 };
  }
  if (/network|cors|failed to fetch|load failed/.test(msg)) {
    return { message: 'Network error. Please check your connection and try again.', status: 0 };
  }
  if (code >= 500 || code === 0) {
    return { message: 'Something went wrong on our side. Please try again later.', status: 500 };
  }
  return { message: 'Something went wrong. Please try again.', status: code || 500 };
}

export const diagnosticService = {
  async analyzeSymptoms(request: DiagnosticRequest): Promise<DiagnosticResponse> {
    const functionId = resolveAppwriteFunctionId('diagnostic').trim();
    if (!functionId) {
      console.error('Diagnostic function ID is not configured for this environment.');
      throw new Error('Diagnostic service is not configured. Please contact your administrator.');
    }

    const validation = validateDiagnosticRequest(request);
    if (!validation.valid) {
      throw new Error(validation.error);
    }
    try {
      // Mint a fresh JWT so the function can authenticate this caller even if
      // Appwrite does not auto-forward the x-appwrite-user-jwt header. The
      // function still verifies it with Appwrite's Account API; missing tokens
      // yield 401, never a bypass.
      let jwt: string | undefined;
      try {
        jwt = (await account.createJWT()).jwt;
      } catch {
        // Proceed without a body token so Appwrite's injected headers or a
        // controlled 401 response decide authentication.
      }

      let execution: Models.Execution;
      try {
        execution = await functions.createExecution(functionId, JSON.stringify({
          vehicleId: request.vehicleId,
          description: request.description,
          symptoms: request.symptoms,
          timing: request.timing,
          warningLights: request.warningLights,
          ...(jwt ? { jwt } : {}),
        }));
      } catch (error: unknown) {
        const { message } = classifyExecutionError(error);
        throw new Error(message);
      }

      const reply = typeof execution?.responseBody === "string" ? execution.responseBody : "";
      const statusCode = execution?.responseStatusCode ?? 0;
      if (execution?.status === 'failed' || (statusCode > 0 && statusCode >= 400)) {
        const serverMessage = toSafeServerErrorMessage(reply);
        if (serverMessage) throw new Error(serverMessage);
        const { message } = classifyExecutionError(new Error(''), statusCode);
        throw new Error(message);
      }

      const structured = parseStructuredDiagnosis(reply);
      if (structured) return structured;

      let envelope: unknown = null;
      try {
        envelope = JSON.parse(reply);
      } catch {
        envelope = null;
      }
      if (envelope && typeof envelope === "object" && !Array.isArray(envelope)) {
        const record = envelope as Record<string, unknown>;
        if (typeof record.reply === "string") {
          const nested = parseStructuredDiagnosis(record.reply);
          if (nested) return nested;
        }
        if (typeof record.error === "string") {
          const safeMessage = toSafeServerErrorMessage(reply);
          if (safeMessage) throw new Error(safeMessage);
        }
      }

      throw new Error(INVALID_DIAGNOSTIC_RESPONSE_MESSAGE);
    } catch (error) {
      console.error(
        '[diagnostics] AI service error:',
        error instanceof Error ? error.message : 'unknown error'
      );
      throw error instanceof Error ? error : new Error('Something went wrong. Please try again later.');
    }
  },
};
