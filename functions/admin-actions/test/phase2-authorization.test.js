import test from 'node:test';
import assert from 'node:assert/strict';

process.env.APPWRITE_ENDPOINT = 'https://appwrite.test/v1';
process.env.APPWRITE_PROJECT_ID = 'test-project';
process.env.APPWRITE_API_KEY = 'test-appwrite-key';
process.env.APPWRITE_DATABASE_ID = 'autofix-ai-db';

const {
  default: handler,
  ALLOWED_ROLE_ASSIGNMENTS,
  isAllowedRoleAssignment,
  isAllowedInstitutionStatus,
  isAllowedApplicationType,
} = await import('../index.js');

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function createHarness({ actorRole = 'global_admin', actorStatus = 'active' } = {}) {
  const state = {
    patches: [],
    creations: [],
    audits: [],
  };

  const profiles = {
    'global-1': { $id: 'actor-profile', userId: 'global-1', role: actorRole, status: actorStatus },
    'target-user': {
      $id: 'target-profile',
      userId: 'target-user',
      role: 'student',
      email: 'target@example.com',
      status: 'active',
    },
    'other-global': { $id: 'other-global-profile', userId: 'other-global', role: 'global_admin', status: 'active' },
  };

  const applications = {
    'app-pending': { $id: 'app-pending', type: 'garage', applicantId: 'target-user', status: 'pending', details: 'New Garage' },
    'app-bad-type': { $id: 'app-bad-type', type: 'hospital', applicantId: 'target-user', status: 'pending' },
    'app-approved': { $id: 'app-approved', type: 'school', applicantId: 'target-user', status: 'approved' },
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
        return jsonResponse({ $id: 'global-1', email: 'global@example.com' });
      }
      return jsonResponse({ message: 'Invalid JWT' }, 401);
    }

    if (path.endsWith('/collections/profiles/documents') && method === 'GET') {
      if (decoded.includes('userId') && decoded.includes('global-1')) {
        return jsonResponse({ documents: [profiles['global-1']] });
      }
      if (decoded.includes('userId')) {
        const match = Object.values(profiles).find((profile) => decoded.includes(profile.userId));
        return jsonResponse({ documents: match ? [match] : [] });
      }
      if (decoded.includes('target@example.com')) {
        return jsonResponse({ documents: [profiles['target-user']] });
      }
      return jsonResponse({ documents: [] });
    }

    if (path.match(/\/collections\/profiles\/documents\/[^/]+$/) && method === 'PATCH') {
      state.patches.push({ path, body });
      return jsonResponse({ $id: path.split('/').pop(), ...body.data });
    }

    if (path.includes('/collections/applications/documents/') && method === 'GET') {
      const id = decodeURIComponent(path.split('/').pop());
      const application = applications[id];
      if (!application) return jsonResponse({ message: 'Not found' }, 404);
      return jsonResponse(application);
    }

    if (path.match(/\/collections\/(schools|garages|applications)\/documents$/) && method === 'POST') {
      state.creations.push({ path, body });
      if (path.includes('/applications/')) {
        return jsonResponse({}, 201);
      }
      return jsonResponse({ $id: 'institution-new', ...body.data }, 201);
    }

    if (path.endsWith('/collections/organizations/documents') && method === 'GET') {
      return jsonResponse({ documents: [] });
    }
    if (path.endsWith('/collections/organizations/documents') && method === 'POST') {
      return jsonResponse({ $id: 'org-1', ...body.data }, 201);
    }
    if (path.endsWith('/collections/org_memberships/documents') && method === 'GET') {
      return jsonResponse({ documents: [] });
    }
    if (path.endsWith('/collections/org_memberships/documents') && method === 'POST') {
      return jsonResponse({ $id: 'membership-1', ...body.data }, 201);
    }

    if (path.endsWith('/collections/audit_logs/documents') && method === 'POST') {
      state.audits.push(body);
      return jsonResponse({ $id: `audit-${state.audits.length}` }, 201);
    }

    if (method === 'PATCH') {
      state.patches.push({ path, body });
      return jsonResponse({});
    }

    throw new Error(`Unexpected Appwrite request in admin-actions test: ${method} ${path}`);
  };

  return { state, fetchMock };
}

async function invoke(harness, { jwt = 'valid-jwt', action, payload = {}, extraPayload = {} }) {
  globalThis.fetch = harness.fetchMock;
  const responses = [];
  await handler({
    req: {
      method: 'POST',
      headers: jwt ? { 'x-appwrite-user-jwt': jwt } : {},
      body: JSON.stringify({ action, payload, ...extraPayload }),
    },
    res: {
      json(body, status = 200) {
        const entry = { body, status };
        responses.push(entry);
        return entry;
      },
    },
    log() {},
    error() {},
  });
  return responses[0];
}

test('admin-actions rejects missing and invalid tokens', async () => {
  const harness = createHarness();
  assert.equal((await invoke(harness, { jwt: null, action: 'change_role' })).status, 401);
  assert.equal((await invoke(harness, { jwt: 'bad-jwt', action: 'change_role' })).status, 401);
});

test('admin-actions blocks non-admins and suspended admins', async () => {
  const student = createHarness({ actorRole: 'student' });
  assert.equal(
    (await invoke(student, { action: 'change_role', payload: { userId: 'target-user', role: 'instructor' } })).status,
    403
  );
  const suspended = createHarness({ actorStatus: 'suspended' });
  assert.equal(
    (await invoke(suspended, { action: 'change_role', payload: { userId: 'target-user', role: 'instructor' } }))
      .status,
    403
  );
  assert.equal(suspended.state.patches.length, 0);
});

test('admin-actions prevents global_admin assignment and global admin demotion', async () => {
  const harness = createHarness();
  const escalate = await invoke(harness, {
    action: 'change_role',
    payload: { userId: 'target-user', role: 'global_admin' },
  });
  assert.equal(escalate.status, 403);

  const demote = await invoke(harness, {
    action: 'change_role',
    payload: { userId: 'other-global', role: 'student' },
  });
  assert.equal(demote.status, 403);
  assert.equal(harness.state.patches.length, 0);
  assert.ok(!ALLOWED_ROLE_ASSIGNMENTS.includes('global_admin'));
  assert.equal(isAllowedRoleAssignment('instructor'), true);
  assert.equal(isAllowedRoleAssignment('global_admin'), false);
});

test('admin-actions validates institution status and institution type', async () => {
  const harness = createHarness();
  const invalidStatus = await invoke(harness, {
    action: 'set_institution_status',
    payload: { collectionId: 'schools', id: 'school-1', status: 'deleted' },
  });
  assert.equal(invalidStatus.status, 400);
  assert.equal(harness.state.patches.length, 0);

  const invalidCollection = await invoke(harness, {
    action: 'set_institution_status',
    payload: { collectionId: 'profiles', id: 'school-1', status: 'active' },
  });
  assert.equal(invalidCollection.status, 400);

  const invalidType = await invoke(harness, {
    action: 'create_institution',
    payload: { name: 'Bad', type: 'hospital', adminEmail: 'target@example.com' },
  });
  assert.equal(invalidType.status, 400);
  assert.equal(harness.state.creations.length, 0);

  assert.equal(isAllowedInstitutionStatus('suspended'), true);
  assert.equal(isAllowedInstitutionStatus('removed'), false);
  assert.equal(isAllowedApplicationType('school'), true);
  assert.equal(isAllowedApplicationType('hospital'), false);
});

test('admin-actions rejects malformed or already processed applications', async () => {
  const harness = createHarness();
  const badType = await invoke(harness, {
    action: 'approve_application',
    payload: { applicationId: 'app-bad-type' },
  });
  assert.equal(badType.status, 400);
  assert.equal(harness.state.creations.length, 0);

  const alreadyApproved = await invoke(harness, {
    action: 'approve_application',
    payload: { applicationId: 'app-approved' },
  });
  assert.equal(alreadyApproved.status, 409);
  assert.equal(harness.state.creations.length, 0);

  const rejectProcessed = await invoke(harness, {
    action: 'reject_application',
    payload: { applicationId: 'app-approved' },
  });
  assert.equal(rejectProcessed.status, 409);
});

test('admin-actions approves a pending application with server-derived ownership and audit identity', async () => {
  const harness = createHarness();
  const result = await invoke(harness, {
    action: 'approve_application',
    payload: { applicationId: 'app-pending', actorId: 'forged-actor', applicantId: 'attacker' },
  });
  assert.equal(result.status, 200);
  const garageCreate = harness.state.creations.find((entry) => entry.path.includes('/garages/'));
  assert.ok(garageCreate);
  assert.equal(garageCreate.body.data.ownerId, 'target-user');
  const audit = harness.state.audits.at(-1);
  assert.equal(audit.data.actorId, 'global-1');
  assert.deepEqual(audit.permissions, []);
});

test('admin-actions create_institution binds owner to resolved admin profile', async () => {
  const harness = createHarness();
  const result = await invoke(harness, {
    action: 'create_institution',
    payload: {
      name: 'Legit School',
      location: 'Addis Ababa',
      type: 'school',
      adminEmail: 'TARGET@example.com',
      actorId: 'forged-actor',
    },
  });
  assert.equal(result.status, 200);
  const schoolCreate = harness.state.creations.find((entry) => entry.path.includes('/schools/'));
  assert.ok(schoolCreate);
  assert.equal(schoolCreate.body.data.adminId, 'target-user');
  const audit = harness.state.audits.at(-1);
  assert.equal(audit.data.actorId, 'global-1');
});
