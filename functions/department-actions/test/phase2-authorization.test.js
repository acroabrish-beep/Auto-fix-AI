import test from 'node:test';
import assert from 'node:assert/strict';

process.env.APPWRITE_ENDPOINT = 'https://appwrite.test/v1';
process.env.APPWRITE_PROJECT_ID = 'test-project';
process.env.APPWRITE_API_KEY = 'test-key';
process.env.APPWRITE_DATABASE_ID = 'autofix-ai-db';

const { default: handler } = await import('../index.js');

function mockResponse(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
    text: async () => JSON.stringify(data),
  };
}

async function invoke({ jwt, headers = {}, body, fetchMock }) {
  global.fetch = fetchMock;
  let result;
  let status;

  await handler({
    req: {
      method: 'POST',
      headers: {
        ...(jwt ? { 'x-appwrite-user-jwt': jwt } : {}),
        ...headers,
      },
      body: JSON.stringify(body),
    },
    res: {
      json(data, code = 200) {
        result = data;
        status = code;
        return { data, status };
      },
    },
    log() {},
    error() {},
  });

  return { status, result };
}

function baseActorResponse({ role = 'department_admin', status = 'active' } = {}) {
  return {
    documents: [
      {
        $id: 'admin-profile',
        userId: 'admin-user-1',
        role,
        status,
        institutionId: 'institution-A',
        departmentId: 'department-A',
      },
    ],
  };
}

function createFetchMock(options = {}) {
  const state = {
    assignments: [],
    collectionReads: 0,
  };
  let profileLookups = 0;

  const fetchMock = async (url, init = {}) => {
    const address = String(url);
    const method = (init.method || 'GET').toUpperCase();

    if (address.endsWith('/account')) {
      if (init.headers?.['X-Appwrite-JWT'] === 'valid-token') {
        return mockResponse({ $id: 'admin-user-1' });
      }
      return mockResponse({ message: 'Invalid JWT' }, 401);
    }

    if (address.includes('/collections/profiles/documents')) {
      state.collectionReads++;
      if (address.includes('instructor-1')) {
        return mockResponse({
          documents: [
            {
              $id: 'instructor-profile',
              userId: 'instructor-1',
              role: 'instructor',
              status: 'active',
              institutionId: 'institution-A',
              departmentId: 'department-A',
            },
          ],
        });
      }
      profileLookups++;
      return mockResponse(baseActorResponse(options.actor || {}));
    }

    if (address.includes('/collections/learning_modules/documents/')) {
      const courseId = address.split('/').pop();
      if (courseId === 'course-valid') {
        return mockResponse({ $id: 'course-valid', programId: 'program-A' });
      }
      if (courseId === 'course-other-dept') {
        return mockResponse({ $id: 'course-other-dept', programId: 'program-B' });
      }
      if (courseId === 'course-other-inst') {
        return mockResponse({ $id: 'course-other-inst', programId: 'program-C' });
      }
      return mockResponse({ message: 'Not found' }, 404);
    }

    if (address.includes('/collections/programs/documents/')) {
      const programId = address.split('/').pop();
      if (programId === 'program-A') {
        return mockResponse({
          $id: 'program-A',
          institutionId: 'institution-A',
          departmentId: 'department-A',
        });
      }
      if (programId === 'program-B') {
        return mockResponse({
          $id: 'program-B',
          institutionId: 'institution-A',
          departmentId: 'department-B',
        });
      }
      if (programId === 'program-C') {
        return mockResponse({
          $id: 'program-C',
          institutionId: 'institution-B',
          departmentId: 'department-A',
        });
      }
      if (programId === 'program-ambiguous') {
        return mockResponse({ $id: 'program-ambiguous', institutionId: 'institution-A' });
      }
      return mockResponse({ message: 'Not found' }, 404);
    }

    if (address.includes('/collections/assignments/documents') && method === 'POST') {
      const created = JSON.parse(init.body).data;
      state.assignments.push(created);
      return mockResponse({ $id: 'assignment-1', ...created }, 201);
    }

    if (address.includes('/collections/audit_logs/documents') && method === 'POST') {
      const created = JSON.parse(init.body).data;
      return mockResponse({ $id: 'audit-1', ...created }, 201);
    }

    throw new Error(`Unexpected Appwrite request: ${method} ${address}`);
  };

  return { fetchMock, state };
}

test('department-actions ignores x-appwrite-user-id without a JWT', async () => {
  const { fetchMock, state } = createFetchMock();
  const response = await invoke({
    headers: { 'x-appwrite-user-id': 'admin-user-1' },
    body: { action: 'list_instructors' },
    fetchMock,
  });

  assert.equal(response.status, 401);
  assert.equal(state.collectionReads, 0);
});

test('department-actions rejects suspended department admins', async () => {
  const { fetchMock, state } = createFetchMock({ actor: { status: 'suspended' } });
  const response = await invoke({
    jwt: 'valid-token',
    body: { action: 'list_instructors' },
    fetchMock,
  });

  assert.equal(response.status, 403);
  assert.match(response.result.error, /not active/i);
  assert.equal(state.collectionReads, 1);
});

test('department-actions accepts a body JWT when no header is present', async () => {
  const { fetchMock } = createFetchMock();
  const response = await invoke({
    body: { action: 'list_instructors', jwt: 'valid-token' },
    fetchMock,
  });

  assert.equal(response.status, 200);
  assert.equal(response.result.success, true);
});

test('department-actions denies a non-department-admin role', async () => {
  const { fetchMock, state } = createFetchMock({ actor: { role: 'student' } });
  const response = await invoke({
    jwt: 'valid-token',
    body: { action: 'create_instructor_assignment', payload: { instructorId: 'instructor-1', title: 'X' } },
    fetchMock,
  });

  assert.equal(response.status, 403);
  assert.equal(state.assignments.length, 0);
});

test('department-actions denies instructor assignments linked to another department or institution', async () => {
  for (const courseId of ['course-other-dept', 'course-other-inst']) {
    const { fetchMock, state } = createFetchMock();
    const response = await invoke({
      jwt: 'valid-token',
      body: {
        action: 'create_instructor_assignment',
        payload: { instructorId: 'instructor-1', title: 'Scoped Assignment', courseId },
      },
      fetchMock,
    });

    assert.equal(response.status, 403);
    assert.equal(state.assignments.length, 0);
  }
});

test('department-actions allows an assignment in the caller department and records verified scope', async () => {
  const { fetchMock, state } = createFetchMock();
  const response = await invoke({
    jwt: 'valid-token',
    body: {
      action: 'create_instructor_assignment',
      payload: {
        instructorId: 'instructor-1',
        title: 'Electrical Systems',
        courseId: 'course-valid',
        institutionId: 'attacker-institution',
        departmentId: 'attacker-department',
      },
    },
    fetchMock,
  });

  assert.equal(response.status, 200);
  assert.equal(state.assignments.length, 1);
  assert.equal(state.assignments[0].courseId, 'course-valid');
  assert.equal(state.assignments[0].institutionId, 'institution-A');
  assert.equal(state.assignments[0].departmentId, 'department-A');
  assert.equal(state.assignments[0].instructorId, 'instructor-1');
});
