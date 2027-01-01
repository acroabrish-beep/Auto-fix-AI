import { after, afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { TablesDB } from 'node-appwrite';

// Configure the function before importing it: environment variables are read
// once when the module loads.
process.env.APPWRITE_FUNCTION_API_ENDPOINT = 'https://appwrite.test/v1';
process.env.APPWRITE_FUNCTION_PROJECT_ID = 'test-project';
process.env.APPWRITE_DATABASE_ID = 'autofix-ai-db';
process.env.GEMINI_API_KEY = 'test-gemini-key';

// The real function uses node-appwrite's undici-based TablesDB client. Stub
// the row operations so these tests exercise the real handler and rate-limit
// path without making network calls to Appwrite.
const originalGetRow = TablesDB.prototype.getRow;
const originalUpsertRow = TablesDB.prototype.upsertRow;
const originalIncrementRowColumn = TablesDB.prototype.incrementRowColumn;

TablesDB.prototype.getRow = async function getRowStub() {
  const error = new Error('Row not found');
  error.code = 404;
  throw error;
};
TablesDB.prototype.upsertRow = async function upsertRowStub(params) {
  return { $id: params.rowId, ...params.data };
};
TablesDB.prototype.incrementRowColumn = async function incrementRowColumnStub(params) {
  return { $id: params.rowId, count: 1 };
};

const { default: handler } = await import('../index.js');
const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

after(() => {
  TablesDB.prototype.getRow = originalGetRow;
  TablesDB.prototype.upsertRow = originalUpsertRow;
  TablesDB.prototype.incrementRowColumn = originalIncrementRowColumn;
});

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function runChat(geminiResponse, payload = { message: 'Engine misfires under load' }, extraHeaders = {}) {
  const requestedUrls = [];
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    requestedUrls.push(address);
    if (address.includes('generativelanguage.googleapis.com')) {
      return geminiResponse;
    }
    if (address.endsWith('/account')) {
      const headers = options.headers || {};
      if (headers['X-Appwrite-JWT'] === 'valid-test-jwt') {
        return jsonResponse({ $id: 'verified-user', email: 'user@example.test' });
      }
      return jsonResponse({ message: 'Invalid or expired JWT' }, 401);
    }
    if (address.includes('/collections/profiles/documents')) {
      return jsonResponse({
        documents: [
          {
            $id: 'profile-1',
            userId: 'verified-user',
            role: 'student',
            status: 'active',
          },
        ],
      });
    }
    throw new Error(`Unexpected fetch URL in test: ${address}`);
  };

  const responses = [];
  const errors = [];
  const logs = [];
  const context = {
    req: {
      method: 'POST',
      headers: {
        'x-appwrite-user-jwt': 'valid-test-jwt',
        'x-appwrite-key': 'execution-key',
        ...extraHeaders,
      },
      body: JSON.stringify(payload),
    },
    res: {
      json(body, status = 200) {
        const response = { body, status };
        responses.push(response);
        return response;
      },
    },
    log(message) {
      logs.push(message);
    },
    error(message) {
      errors.push(message);
    },
  };

  await handler(context);
  return { responses, errors, logs, requestedUrls };
}

test('chat-ai returns a reply for a valid Gemini response', async () => {
  const { responses, errors } = await runChat(
    jsonResponse({
      candidates: [{ content: { parts: [{ text: 'Inspect the spark plugs first.' }] } }],
    }),
  );

  assert.deepEqual(errors, []);
  assert.equal(responses.length, 1);
  assert.equal(responses[0].status, 200);
  assert.deepEqual(responses[0].body, { reply: 'Inspect the spark plugs first.' });
});

test('chat-ai reports Gemini HTTP 503 as external capacity, not a configuration defect', async () => {
  const { responses, errors } = await runChat(
    jsonResponse({ error: { message: 'The model is overloaded.' } }, 503),
  );

  assert.equal(responses.length, 1);
  assert.equal(responses[0].status, 503);
  assert.match(responses[0].body.error, /temporarily at capacity \(HTTP 503\)/);
  assert.doesNotMatch(responses[0].body.error, /GEMINI_API_KEY|GEMINI_MODEL|unreachable/i);
  assert.ok(errors.some((entry) => entry.includes('status=503')));
});

test('chat-ai reports Gemini HTTP 429 as a rate limit or quota failure', async () => {
  const { responses } = await runChat(
    jsonResponse({ error: { message: 'Quota exceeded.' } }, 429),
  );

  assert.equal(responses.length, 1);
  assert.equal(responses[0].status, 429);
  assert.match(responses[0].body.error, /rate limit or quota exceeded/i);
  assert.doesNotMatch(responses[0].body.error, /GEMINI_API_KEY|GEMINI_MODEL/);
});

test('chat-ai keeps other upstream errors as provider configuration failures', async () => {
  const { responses } = await runChat(
    jsonResponse({ error: { message: 'Invalid API key.' } }, 400),
  );

  assert.equal(responses.length, 1);
  assert.equal(responses[0].status, 502);
  assert.match(responses[0].body.error, /Gemini API request failed \(400\)/);
  assert.match(responses[0].body.error, /GEMINI_API_KEY/);
});

test('chat-ai reports malformed Gemini JSON as invalid response rather than unreachable', async () => {
  const { responses } = await runChat(
    new Response('not-json', {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  );

  assert.equal(responses.length, 1);
  assert.equal(responses[0].status, 502);
  assert.match(responses[0].body.error, /invalid response/i);
  assert.doesNotMatch(responses[0].body.error, /unreachable|GEMINI_API_KEY/);
});
