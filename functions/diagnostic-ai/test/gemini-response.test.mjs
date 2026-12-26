import { after, test } from 'node:test';
import assert from 'node:assert/strict';

// Keep the function isolated from any real credentials in the environment.
process.env.APPWRITE_PROJECT_ID = 'test-project';
process.env.APPWRITE_API_KEY = 'test-appwrite-key';
process.env.GEMINI_API_KEY = 'test-gemini-key';

const {
  default: handler,
  DiagnosticAIError,
  extractGeminiResponseText,
  parseDiagnosticJson,
  runDiagnostic,
  validateDiagnosticResponse,
} = await import('../index.js');

const originalFetch = globalThis.fetch;

after(() => {
  globalThis.fetch = originalFetch;
});

function validDiagnostic() {
  return {
    summary: 'Engine misfire under acceleration',
    possibleCauses: [
      {
        title: 'Worn spark plugs',
        description: 'A weak spark can cause misfires under load.',
        probability: 0.72,
      },
    ],
    recommendedChecks: [
      {
        title: 'Inspect spark plugs',
        description: 'Remove and inspect plug condition and gap.',
        toolsRequired: ['Spark plug socket', 'Feeler gauge'],
      },
    ],
    nextSteps: ['Scan for stored DTCs', 'Inspect ignition components'],
    safetyNotes: ['Allow the engine to cool before removing plugs.'],
    confidence: 0.84,
    disclaimer: 'Educational guidance only; consult a qualified mechanic.',
  };
}

function geminiTextResponse(text) {
  return {
    ok: true,
    status: 200,
    async json() {
      return {
        candidates: [
          {
            content: { parts: [{ text }] },
            finishReason: 'STOP',
          },
        ],
      };
    },
  };
}

async function runWithGeminiText(text) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return geminiTextResponse(text);
  };
  const result = await runDiagnostic(
    {
      vehicleId: 'vitz-1',
      description: 'Engine misfires when accelerating',
      symptoms: ['rough idle'],
      warningLights: ['Check Engine'],
      timing: 'Recently',
    },
    { geminiApiKey: 'test-gemini-key', geminiModel: 'test-gemini-model', fetchImpl }
  );
  return { result, calls };
}

test('parseDiagnosticJson accepts plain valid JSON', () => {
  const parsed = parseDiagnosticJson(JSON.stringify(validDiagnostic()));
  assert.deepEqual(parsed, validDiagnostic());
});

test('parseDiagnosticJson accepts Markdown-fenced JSON with a json tag', () => {
  const fenced = `\`\`\`json\n${JSON.stringify(validDiagnostic(), null, 2)}\n\`\`\``;
  assert.deepEqual(parseDiagnosticJson(fenced), validDiagnostic());
});

test('parseDiagnosticJson accepts generic Markdown code fences', () => {
  const fenced = `\`\`\`\n${JSON.stringify(validDiagnostic(), null, 2)}\n\`\`\``;
  assert.deepEqual(parseDiagnosticJson(fenced), validDiagnostic());
});

test('parseDiagnosticJson trims leading/trailing whitespace and extracts from prose', () => {
  const plain = `\uFEFF \n\t ${JSON.stringify(validDiagnostic())} \n\n`;
  assert.deepEqual(parseDiagnosticJson(plain), validDiagnostic());

  const withProse = `Here is the analysis:\n\`\`\`json\n${JSON.stringify(validDiagnostic())}\n\`\`\`\nThanks.`;
  assert.deepEqual(parseDiagnosticJson(withProse), validDiagnostic());
});

test('parseDiagnosticJson rejects malformed JSON without fabricating output', () => {
  assert.throws(
    () => parseDiagnosticJson('{"summary": "broken"'),
    (error) => error instanceof DiagnosticAIError && error.statusCode === 502 && /malformed JSON/.test(error.message)
  );
  assert.throws(
    () => parseDiagnosticJson('```json\n{"summary": }\n```'),
    (error) => error instanceof DiagnosticAIError && /malformed JSON/.test(error.message)
  );
});

test('validateDiagnosticResponse rejects missing or invalid required fields', () => {
  for (const field of ['summary', 'possibleCauses', 'recommendedChecks', 'nextSteps', 'safetyNotes', 'confidence', 'disclaimer']) {
    const incomplete = validDiagnostic();
    delete incomplete[field];
    assert.throws(
      () => validateDiagnosticResponse(incomplete),
      (error) =>
        error instanceof DiagnosticAIError &&
        error.code === 'invalid_diagnostic_response' &&
        /incomplete diagnostic response/.test(error.message) &&
        error.message.includes(field),
      `expected missing ${field} to be rejected`
    );
  }

  const badCause = validDiagnostic();
  badCause.possibleCauses[0].probability = 'high';
  assert.throws(() => validateDiagnosticResponse(badCause), /incomplete diagnostic response/);

  const emptySummary = validDiagnostic();
  emptySummary.summary = '   ';
  assert.throws(() => validateDiagnosticResponse(emptySummary), /summary/);
});

test('validateDiagnosticResponse normalizes values while preserving the response contract', () => {
  const raw = validDiagnostic();
  raw.summary = '  Engine misfire  ';
  raw.confidence = 1.4;
  raw.possibleCauses[0].probability = -0.2;
  raw.recommendedChecks[0].toolsRequired = ['  Socket  '];

  const normalized = validateDiagnosticResponse(raw);
  assert.equal(normalized.summary, 'Engine misfire');
  assert.equal(normalized.confidence, 1);
  assert.equal(normalized.possibleCauses[0].probability, 0);
  assert.deepEqual(normalized.recommendedChecks[0].toolsRequired, ['Socket']);
  assert.deepEqual(Object.keys(normalized).sort(), [
    'confidence',
    'disclaimer',
    'nextSteps',
    'possibleCauses',
    'recommendedChecks',
    'safetyNotes',
    'summary',
  ]);
});

test('extractGeminiResponseText rejects unexpected Gemini response formats', () => {
  assert.throws(() => extractGeminiResponseText(null), /unexpected response format/);
  assert.throws(() => extractGeminiResponseText({}), /empty response/);
  assert.throws(() => extractGeminiResponseText({ candidates: [] }), /empty response/);
  assert.throws(
    () => extractGeminiResponseText({ candidates: [{ content: { parts: [] } }] }),
    /empty response/
  );
  assert.throws(
    () => extractGeminiResponseText({ candidates: [{ content: { parts: [{ text: 42 }] } }] }),
    /empty response/
  );
  assert.throws(
    () => extractGeminiResponseText({ promptFeedback: { blockReason: 'SAFETY' } }),
    /could not produce a diagnostic response/
  );
});

test('runDiagnostic sends structured JSON config and parses a plain JSON Gemini response', async () => {
  const { result, calls } = await runWithGeminiText(JSON.stringify(validDiagnostic()));
  assert.deepEqual(result, validDiagnostic());
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /models\/test-gemini-model:generateContent$/);
  assert.equal(calls[0].options.headers['x-goog-api-key'], 'test-gemini-key');
  const body = JSON.parse(calls[0].options.body);
  assert.equal(body.generationConfig.responseMimeType, 'application/json');
  assert.equal(body.generationConfig.responseSchema.type, 'OBJECT');
  assert.ok(body.generationConfig.responseSchema.required.includes('summary'));
  assert.match(body.contents[0].parts[0].text, /Engine misfires when accelerating/);
});

test('runDiagnostic parses a Markdown-fenced Gemini response', async () => {
  const fenced = `\`\`\`json\n${JSON.stringify(validDiagnostic(), null, 2)}\n\`\`\``;
  const { result } = await runWithGeminiText(fenced);
  assert.deepEqual(result, validDiagnostic());
});

test('runDiagnostic rejects malformed, incomplete, and unexpected Gemini output safely', async () => {
  await assert.rejects(
    () => runWithGeminiText('{"summary": "unfinished"'),
    (error) => error instanceof DiagnosticAIError && /malformed JSON/.test(error.message)
  );

  const missingField = validDiagnostic();
  delete missingField.disclaimer;
  await assert.rejects(
    () => runWithGeminiText(JSON.stringify(missingField)),
    (error) => error instanceof DiagnosticAIError && /disclaimer/.test(error.message)
  );

  await assert.rejects(
    () =>
      runDiagnostic(
        { description: 'Engine noise' },
        {
          geminiApiKey: 'test-gemini-key',
          fetchImpl: async () => ({
            ok: true,
            status: 200,
            async json() {
              return { candidates: [] };
            },
          }),
        }
      ),
    (error) => error instanceof DiagnosticAIError && /empty response/.test(error.message)
  );

  await assert.rejects(
    () =>
      runDiagnostic(
        { description: 'Engine noise' },
        {
          geminiApiKey: 'test-gemini-key',
          fetchImpl: async () => ({
            ok: true,
            status: 200,
            async json() {
              throw new SyntaxError('Unexpected token');
            },
          }),
        }
      ),
    (error) => error instanceof DiagnosticAIError && /unexpected response format/.test(error.message)
  );
});

test('runDiagnostic hides upstream provider errors and missing-config details', async () => {
  await assert.rejects(
    () =>
      runDiagnostic(
        { description: 'Engine noise' },
        {
          geminiApiKey: 'test-gemini-key',
          fetchImpl: async () => ({
            ok: false,
            status: 500,
            async json() {
              return { error: { message: 'provider-secret-detail' } };
            },
          }),
        }
      ),
    (error) =>
      error instanceof DiagnosticAIError &&
      /temporarily unavailable/.test(error.message) &&
      !error.message.includes('provider-secret-detail')
  );

  await assert.rejects(
    () => runDiagnostic({ description: 'Engine noise' }, { geminiApiKey: '' }),
    (error) => error.statusCode === 500 && /not configured/.test(error.message)
  );
});

function createEntrypointHarness(geminiPayload, geminiOptions = {}) {
  const identity = {
    userId: 'user-1',
    email: 'student@example.com',
    name: 'Test Student',
  };
  const profile = {
    userId: 'user-1',
    role: 'student',
    institutionId: 'inst-1',
    departmentId: 'dept-1',
  };
  const fetchCalls = [];

  globalThis.fetch = async (url, options = {}) => {
    const target = String(url);
    fetchCalls.push({ url: target, method: options.method || 'GET' });

    if (target.includes('/account')) {
      return {
        ok: true,
        status: 200,
        async json() {
          return { $id: identity.userId, email: identity.email, name: identity.name };
        },
      };
    }
    if (target.includes('/collections/profiles/documents')) {
      const body = JSON.stringify({ total: 1, documents: [profile] });
      return {
        ok: true,
        status: 200,
        async text() {
          return body;
        },
        async json() {
          return JSON.parse(body);
        },
      };
    }
    if (target.includes('generativelanguage.googleapis.com')) {
      if (geminiOptions.throwOnFetch) {
        throw new Error('network down');
      }
      return {
        ok: geminiOptions.ok !== false,
        status: geminiOptions.status || 200,
        async json() {
          return geminiPayload;
        },
      };
    }
    throw new Error(`Unexpected fetch URL: ${target}`);
  };

  const responses = [];
  const errors = [];
  const context = {
    req: {
      method: 'POST',
      headers: { 'x-appwrite-user-jwt': 'test-jwt' },
      body: JSON.stringify({
        vehicleId: 'vitz-1',
        description: 'Engine misfires when accelerating',
        symptoms: ['rough idle'],
        timing: 'Recently',
        warningLights: ['Check Engine'],
      }),
    },
    res: {
      json(body, status = 200) {
        const response = { body, status };
        responses.push(response);
        return response;
      },
    },
    log() {},
    error(message) {
      errors.push(message);
    },
  };

  return { context, responses, errors, fetchCalls };
}

test('diagnostic-ai entrypoint returns a diagnosis for plain JSON Gemini output', async () => {
  const { context, responses, fetchCalls } = createEntrypointHarness({
    candidates: [
      {
        content: { parts: [{ text: JSON.stringify(validDiagnostic()) }] },
        finishReason: 'STOP',
      },
    ],
  });

  await handler(context);

  assert.equal(responses.length, 1);
  assert.equal(responses[0].status, 200);
  assert.deepEqual(responses[0].body, validDiagnostic());
  assert.ok(fetchCalls.some((call) => call.url.includes('/account')));
  assert.ok(fetchCalls.some((call) => call.url.includes('generativelanguage.googleapis.com')));
});

test('diagnostic-ai entrypoint returns a diagnosis for Markdown-fenced Gemini output', async () => {
  const fenced = `\`\`\`json\n${JSON.stringify(validDiagnostic(), null, 2)}\n\`\`\``;
  const { context, responses } = createEntrypointHarness({
    candidates: [
      {
        content: { parts: [{ text: fenced }] },
        finishReason: 'STOP',
      },
    ],
  });

  await handler(context);

  assert.equal(responses.length, 1);
  assert.equal(responses[0].status, 200);
  assert.deepEqual(responses[0].body, validDiagnostic());
});

test('diagnostic-ai entrypoint returns a safe structured error for malformed AI output', async () => {
  const rawText = '{"summary": "this should not be returned raw"';
  const { context, responses, errors } = createEntrypointHarness({
    candidates: [{ content: { parts: [{ text: rawText }] }, finishReason: 'STOP' }],
  });

  await handler(context);

  assert.equal(responses.length, 1);
  assert.equal(responses[0].status, 502);
  assert.equal(typeof responses[0].body.error, 'string');
  assert.match(responses[0].body.error, /malformed JSON/);
  assert.ok(!JSON.stringify(responses[0].body).includes('this should not be returned raw'));
  assert.ok(!JSON.stringify(responses[0].body).includes('test-gemini-key'));
  assert.equal(errors.length, 1);
  assert.ok(!errors[0].includes('this should not be returned raw'));
});

test('diagnostic-ai entrypoint returns a safe structured error for unexpected Gemini formats', async () => {
  const { context, responses } = createEntrypointHarness({ candidates: [] });

  await handler(context);

  assert.equal(responses.length, 1);
  assert.equal(responses[0].status, 502);
  assert.match(responses[0].body.error, /empty response/);
});

test('diagnostic-ai entrypoint does not leak upstream provider error details', async () => {
  const { context, responses } = createEntrypointHarness(
    { error: { message: 'sensitive-provider-error' } },
    { ok: false, status: 500 }
  );

  await handler(context);

  assert.equal(responses.length, 1);
  assert.equal(responses[0].status, 502);
  assert.match(responses[0].body.error, /temporarily unavailable/);
  assert.ok(!JSON.stringify(responses[0].body).includes('sensitive-provider-error'));
});

test('runDiagnostic classifies Gemini HTTP 503 as an external capacity failure', async () => {
  await assert.rejects(
    () =>
      runDiagnostic(
        { description: 'Engine noise' },
        {
          geminiApiKey: 'test-gemini-key',
          fetchImpl: async () => ({
            ok: false,
            status: 503,
            async json() {
              return { error: { message: 'provider-capacity-secret' } };
            },
          }),
        }
      ),
    (error) =>
      error instanceof DiagnosticAIError &&
      error.statusCode === 503 &&
      error.code === 'ai_provider_capacity' &&
      /capacity \(HTTP 503\)/.test(error.message) &&
      !error.message.includes('provider-capacity-secret')
  );
});

test('diagnostic-ai entrypoint preserves the 503 capacity classification', async () => {
  const { context, responses, errors } = createEntrypointHarness(
    { error: { message: 'sensitive-provider-error' } },
    { ok: false, status: 503 }
  );

  await handler(context);

  assert.equal(responses.length, 1);
  assert.equal(responses[0].status, 503);
  assert.match(responses[0].body.error, /capacity \(HTTP 503\)/);
  assert.ok(errors.some((entry) => entry.includes('ai_provider_capacity')));
  assert.ok(!JSON.stringify(responses[0].body).includes('sensitive-provider-error'));
});

test('diagnostic-ai entrypoint accepts a verified body JWT when the header is absent', async () => {
  const { context, responses } = createEntrypointHarness({
    candidates: [
      {
        content: { parts: [{ text: JSON.stringify(validDiagnostic()) }] },
        finishReason: 'STOP',
      },
    ],
  });
  const originalBody = JSON.parse(context.req.body);
  context.req.headers = {};
  context.req.body = JSON.stringify({ ...originalBody, jwt: 'verified-body-jwt' });

  await handler(context);

  assert.equal(responses.length, 1);
  assert.equal(responses[0].status, 200);
  assert.deepEqual(responses[0].body, validDiagnostic());
});

test('diagnostic-ai entrypoint still rejects requests with no verified token', async () => {
  const { context, responses, fetchCalls } = createEntrypointHarness({ candidates: [] });
  context.req.headers = {};

  await handler(context);

  assert.equal(responses.length, 1);
  assert.equal(responses[0].status, 401);
  assert.equal(fetchCalls.length, 0);
});
