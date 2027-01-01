import { after, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.APPWRITE_ENDPOINT = 'https://appwrite.test/v1';
process.env.APPWRITE_PROJECT_ID = 'test-project';
process.env.APPWRITE_API_KEY = 'test-appwrite-key';
process.env.APPWRITE_DATABASE_ID = 'autofix-ai-db';
process.env.GEMINI_API_KEY = 'test-gemini-key';

const originalFetch = globalThis.fetch;
after(() => {
  globalThis.fetch = originalFetch;
});

const {
  default: handler,
  ALLOWED_ROLE_ASSIGNMENTS,
  isAllowedRoleAssignment,
  isAllowedInstitutionStatus,
  isAllowedApplicationType,
  isProfileActive,
  authorizeMaterialAccess,
  authorizeMaterialUpdate,
} = await import('../index.js');

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function createHarness({ actorStatus = 'active' } = {}) {
  const state = {
    patchedProfiles: [],
    createdInstitutions: [],
    auditLogs: [],
    patches: [],
  };

  const actorProfile = {
    $id: 'global-profile',
    userId: 'global-1',
    fullName: 'Global Admin',
    email: 'global@example.com',
    role: 'global_admin',
    status: actorStatus,
  };

  const targetProfile = {
    $id: 'target-profile',
    userId: 'target-user',
    fullName: 'Target User',
    email: 'owner@example.com',
    role: 'student',
    status: 'active',
  };

  const fetchMock = async (input, options = {}) => {
    const address = String(input);
    const url = new URL(address);
    const path = url.pathname;
    const method = (options.method || 'GET').toUpperCase();
    const body = options.body ? JSON.parse(options.body) : null;
    const decoded = decodeURIComponent(address);

    if (path === '/v1/account' && method === 'GET') {
      if (options.headers?.['X-Appwrite-JWT'] === 'valid-jwt') {
        return jsonResponse({ $id: 'global-1', email: actorProfile.email, name: actorProfile.fullName });
      }
      return jsonResponse({ message: 'Invalid or expired JWT' }, 401);
    }

    if (path.endsWith('/collections/profiles/documents') && method === 'GET') {
      if (decoded.includes('userId') && decoded.includes('global-1')) {
        return jsonResponse({ documents: [actorProfile] });
      }
      if (decoded.includes('userId') && decoded.includes('target-user')) {
        return jsonResponse({ documents: [targetProfile] });
      }
      if (decoded.includes('email') && decoded.includes('owner@example.com')) {
        return jsonResponse({ documents: [targetProfile] });
      }
      return jsonResponse({ documents: [] });
    }

    if (path.match(/\/collections\/profiles\/documents\/[^/]+$/) && method === 'PATCH') {
      state.patchedProfiles.push({ path, body });
      return jsonResponse({ $id: 'target-profile', ...body.data });
    }

    if (path.includes('/collections/applications/documents/') && method === 'GET') {
      if (path.endsWith('app-pending')) {
        return jsonResponse({
          $id: 'app-pending',
          type: 'school',
          applicantId: 'target-user',
          status: 'pending',
          details: 'Pending School',
        });
      }
      if (path.endsWith('app-bad-type')) {
        return jsonResponse({
          $id: 'app-bad-type',
          type: 'hospital',
          applicantId: 'target-user',
          status: 'pending',
        });
      }
      if (path.endsWith('app-done')) {
        return jsonResponse({
          $id: 'app-done',
          type: 'school',
          applicantId: 'target-user',
          status: 'approved',
        });
      }
      return jsonResponse({ message: 'Not found' }, 404);
    }

    if (path.match(/\/collections\/(schools|garages)\/documents$/) && method === 'POST') {
      const created = { $id: 'institution-new', ...body.data };
      state.createdInstitutions.push({ path, body, created });
      return jsonResponse(created, 201);
    }

    if (path.endsWith('/collections/audit_logs/documents') && method === 'POST') {
      state.auditLogs.push(body);
      return jsonResponse({ $id: `audit-${state.auditLogs.length}` }, 201);
    }

    if (method === 'PATCH') {
      state.patches.push({ path, body });
      return jsonResponse({ $id: 'patched', ...(body?.data || {}) });
    }

    throw new Error(`Unexpected Appwrite request in test: ${method} ${path}`);
  };

  return { state, fetchMock, actorProfile, targetProfile };
}

async function invoke(harness, { jwt = 'valid-jwt', payload, headers = {} }) {
  globalThis.fetch = harness.fetchMock;
  const responses = [];
  const errors = [];
  await handler({
    req: {
      method: 'POST',
      headers: {
        ...(jwt ? { 'x-appwrite-user-jwt': jwt } : {}),
        ...headers,
      },
      body: JSON.stringify(payload),
    },
    res: {
      json(body, status = 200) {
        const entry = { body, status };
        responses.push(entry);
        return entry;
      },
    },
    log() {},
    error(message) {
      errors.push(message);
    },
  });
  return { responses, errors };
}

test('diagnostic-ai rejects missing, invalid and expired JWTs', async () => {
  const harness = createHarness();
  for (const jwt of [null, 'invalid-jwt', 'expired-jwt']) {
    const { responses } = await invoke(harness, {
      jwt,
      payload: { action: 'change_role', payload: { userId: 'target-user', role: 'instructor' } },
    });
    assert.equal(responses[0].status, 401);
  }
  assert.equal(harness.state.patchedProfiles.length, 0);
});

test('diagnostic-ai blocks suspended actors from every action', async () => {
  const harness = createHarness({ actorStatus: 'suspended' });
  const { responses } = await invoke(harness, {
    payload: { action: 'change_role', payload: { userId: 'target-user', role: 'instructor' } },
  });
  assert.equal(responses[0].status, 403);
  assert.match(responses[0].body.error, /not active/i);
  assert.equal(harness.state.patchedProfiles.length, 0);
});

test('diagnostic-ai blocks privilege escalation and demotion of global admins', async () => {
  const harness = createHarness();

  const escalate = await invoke(harness, {
    payload: { action: 'change_role', payload: { userId: 'target-user', role: 'global_admin' } },
  });
  assert.equal(escalate.responses[0].status, 403);
  assert.equal(harness.state.patchedProfiles.length, 0);

  const arbitrary = await invoke(harness, {
    payload: { action: 'change_role', payload: { userId: 'target-user', role: 'super_admin' } },
  });
  assert.equal(arbitrary.responses[0].status, 403);
  assert.equal(harness.state.patchedProfiles.length, 0);

  assert.ok(!ALLOWED_ROLE_ASSIGNMENTS.includes('global_admin'));
  assert.equal(isAllowedRoleAssignment('instructor'), true);
  assert.equal(isAllowedRoleAssignment('global_admin'), false);
  assert.equal(isAllowedRoleAssignment('super_admin'), false);
});

test('diagnostic-ai uses verified actor identity and server-only audit permissions', async () => {
  const harness = createHarness();
  const { responses, errors } = await invoke(harness, {
    payload: {
      action: 'change_role',
      actorId: 'forged-actor',
      userId: 'target-user',
      role: 'forged-role',
      payload: { userId: 'target-user', role: 'instructor', actorId: 'forged-actor' },
    },
  });

  assert.deepEqual(errors, []);
  assert.equal(responses[0].status, 200);
  assert.equal(harness.state.patchedProfiles.length, 1);
  assert.equal(harness.state.patchedProfiles[0].body.data.role, 'instructor');

  const audit = harness.state.auditLogs.at(-1);
  assert.equal(audit.data.actorId, 'global-1');
  assert.deepEqual(audit.permissions, []);
});

test('diagnostic-ai validates role and status allowlists', () => {
  assert.equal(isAllowedRoleAssignment('teacher'), false);
  assert.equal(isAllowedRoleAssignment('admin'), false);
  assert.equal(isAllowedInstitutionStatus('active'), true);
  assert.equal(isAllowedInstitutionStatus('suspended'), true);
  assert.equal(isAllowedInstitutionStatus('disabled'), true);
  assert.equal(isAllowedInstitutionStatus('deleted'), false);
  assert.equal(isAllowedApplicationType('school'), true);
  assert.equal(isAllowedApplicationType('garage'), true);
  assert.equal(isAllowedApplicationType('hospital'), false);
  assert.equal(isProfileActive({ status: undefined }), true);
  assert.equal(isProfileActive({ status: 'suspended' }), false);
});

test('diagnostic-ai rejects invalid institution statuses without patching', async () => {
  const harness = createHarness();
  const { responses } = await invoke(harness, {
    payload: {
      action: 'set_institution_status',
      payload: { collectionId: 'schools', id: 'school-1', status: 'anything' },
    },
  });
  assert.equal(responses[0].status, 400);
  assert.equal(harness.state.patches.length, 0);
});

test('diagnostic-ai rejects malformed and already-processed applications', async () => {
  const harness = createHarness();

  const badType = await invoke(harness, {
    payload: { action: 'approve_application', payload: { applicationId: 'app-bad-type' } },
  });
  assert.equal(badType.responses[0].status, 400);
  assert.equal(harness.state.createdInstitutions.length, 0);

  const alreadyDone = await invoke(harness, {
    payload: { action: 'approve_application', payload: { applicationId: 'app-done' } },
  });
  assert.equal(alreadyDone.responses[0].status, 409);
  assert.equal(harness.state.createdInstitutions.length, 0);
});

test('diagnostic-ai create_institution binds ownership to the resolved profile', async () => {
  const harness = createHarness();
  const { responses } = await invoke(harness, {
    payload: {
      action: 'create_institution',
      payload: {
        name: 'Ownership School',
        location: 'Addis Ababa',
        type: 'school',
        adminEmail: 'OWNER@example.com',
      },
    },
  });

  assert.equal(responses[0].status, 200);
  assert.equal(harness.state.createdInstitutions.length, 1);
  const created = harness.state.createdInstitutions[0];
  assert.equal(created.body.data.adminId, 'target-user');
});

test('material cross-institution access is denied for tenants but allowed for global admins', () => {
  const course = { programId: 'program-1' };
  const program = { $id: 'program-1', institutionId: 'inst-A' };
  const material = { institutionId: 'inst-A', instructorId: 'instructor-1' };

  const instructorOtherInstitution = {
    userId: 'instructor-2',
    role: 'instructor',
    institutionId: 'inst-B',
  };
  assert.throws(
    () => authorizeMaterialAccess(instructorOtherInstitution, material, course, program),
    (error) => error?.statusCode === 403
  );
  assert.throws(
    () => authorizeMaterialUpdate(instructorOtherInstitution, material),
    (error) => error?.statusCode === 403
  );

  const globalAdmin = { userId: 'global-1', role: 'global_admin' };
  assert.equal(authorizeMaterialAccess(globalAdmin, material, course, program), true);
  assert.equal(authorizeMaterialUpdate(globalAdmin, material), true);

  const instructorSameInstitution = {
    userId: 'instructor-1',
    role: 'instructor',
    institutionId: 'inst-A',
  };
  assert.equal(
    authorizeMaterialAccess(instructorSameInstitution, material, course, program),
    true
  );
  assert.equal(authorizeMaterialUpdate(instructorSameInstitution, material), true);

  const misboundMaterial = { institutionId: 'inst-B', instructorId: 'instructor-1' };
  assert.throws(
    () => authorizeMaterialAccess(globalAdmin, misboundMaterial, course, program),
    (error) => error?.statusCode === 403
  );
});
