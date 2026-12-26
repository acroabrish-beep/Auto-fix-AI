import { after, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.APPWRITE_ENDPOINT = 'https://appwrite.test/v1';
process.env.APPWRITE_PROJECT_ID = 'test-project';
process.env.APPWRITE_API_KEY = 'test-appwrite-key';
process.env.APPWRITE_DATABASE_ID = 'autofix-ai-db';

const { default: handler } = await import('../index.js');
const originalFetch = globalThis.fetch;

after(() => {
  globalThis.fetch = originalFetch;
});

function makeResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('admin-actions create_institution provisions organization and garage_owner membership', async () => {
  const actorProfile = {
    $id: 'global-profile',
    userId: 'global-1',
    fullName: 'Global Admin',
    email: 'global@example.com',
    role: 'global_admin',
    status: 'active',
  };
  const targetProfile = {
    $id: 'owner-profile',
    userId: 'owner-user',
    fullName: 'Future Garage Owner',
    email: 'owner@example.com',
    role: 'student',
    status: 'active',
  };

  const state = {
    organizations: [],
    memberships: [],
    patchedProfiles: [],
    auditLogs: [],
  };

  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(String(input));
    const path = url.pathname;
    const method = (options.method || 'GET').toUpperCase();
    const decodedUrl = decodeURIComponent(String(input));
    const body = options.body ? JSON.parse(options.body) : null;

    if (path === '/v1/account' && method === 'GET') {
      return makeResponse({ $id: actorProfile.userId, email: actorProfile.email, name: actorProfile.fullName });
    }

    if (path.endsWith('/collections/profiles/documents') && method === 'GET') {
      if (decodedUrl.includes('userId') && decodedUrl.includes(actorProfile.userId)) {
        return makeResponse({ total: 1, documents: [actorProfile] });
      }
      if (decodedUrl.includes('email') && decodedUrl.includes(targetProfile.email)) {
        return makeResponse({ total: 1, documents: [targetProfile] });
      }
      return makeResponse({ total: 0, documents: [] });
    }

    if (path.endsWith('/collections/garages/documents') && method === 'POST') {
      return makeResponse({ $id: 'garage-new', ...body.data }, 201);
    }

    if (path.match(/\/collections\/profiles\/documents\/[^/]+$/) && method === 'PATCH') {
      state.patchedProfiles.push({ path, body });
      return makeResponse({ $id: 'owner-profile', ...body.data });
    }

    if (path.endsWith('/collections/organizations/documents') && method === 'GET') {
      return makeResponse({ total: state.organizations.length, documents: state.organizations });
    }

    if (path.endsWith('/collections/organizations/documents') && method === 'POST') {
      const organization = { $id: `org-${state.organizations.length + 1}`, ...body.data };
      state.organizations.push(organization);
      return makeResponse(organization, 201);
    }

    if (path.endsWith('/collections/org_memberships/documents') && method === 'GET') {
      return makeResponse({ total: state.memberships.length, documents: state.memberships });
    }

    if (path.endsWith('/collections/org_memberships/documents') && method === 'POST') {
      const membership = { $id: `membership-${state.memberships.length + 1}`, ...body.data };
      state.memberships.push(membership);
      return makeResponse(membership, 201);
    }

    if (path.endsWith('/collections/audit_logs/documents') && method === 'POST') {
      state.auditLogs.push(body);
      return makeResponse({ $id: `audit-${state.auditLogs.length}` }, 201);
    }

    throw new Error(`Unexpected Appwrite mock request: ${method} ${path}`);
  };

  const responses = [];
  const errors = [];
  await handler({
    req: {
      method: 'POST',
      headers: { 'x-appwrite-user-jwt': 'verified-jwt' },
      body: JSON.stringify({
        action: 'create_institution',
        payload: {
          name: 'Bole Auto Garage',
          location: 'Addis Ababa',
          type: 'garage',
          adminEmail: 'owner@example.com',
        },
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
  });

  assert.deepEqual(errors, []);
  assert.equal(responses.length, 1);
  assert.equal(responses[0].status, 200);
  assert.equal(responses[0].body.success, true);
  assert.equal(state.organizations.length, 1);
  assert.equal(state.organizations[0].sourceId, 'garage-new');
  assert.equal(state.organizations[0].name, 'Bole Auto Garage');
  assert.equal(state.organizations[0].type, 'garage');
  assert.equal(state.memberships.length, 1);
  assert.equal(state.memberships[0].userId, 'owner-user');
  assert.equal(state.memberships[0].orgId, 'org-1');
  assert.equal(state.memberships[0].role, 'garage_owner');
  assert.equal(state.memberships[0].status, 'active');
  assert.equal(state.patchedProfiles.length, 1);
  assert.equal(state.patchedProfiles[0].body.data.role, 'garage_admin');
  assert.equal(state.patchedProfiles[0].body.data.garageId, 'garage-new');
});
