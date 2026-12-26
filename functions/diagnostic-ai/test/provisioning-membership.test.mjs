import { after, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.APPWRITE_ENDPOINT = 'https://appwrite.test/v1';
process.env.APPWRITE_PROJECT_ID = 'test-project';
process.env.APPWRITE_API_KEY = 'test-appwrite-key';
process.env.APPWRITE_DATABASE_ID = 'autofix-ai-db';
process.env.GEMINI_API_KEY = 'test-gemini-key';

const { default: handler } = await import('../index.js');
const originalFetch = globalThis.fetch;

after(() => {
  globalThis.fetch = originalFetch;
});

function parseQueries(url) {
  const queries = Array.isArray(url.searchParams.getAll('queries[]'))
    ? url.searchParams.getAll('queries[]')
    : [];
  return queries.map((raw) => {
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  });
}

function matchesQuery(document, queries, attribute, value) {
  return queries.some(
    (query) =>
      query &&
      query.method === 'equal' &&
      query.attribute === attribute &&
      Array.isArray(query.values) &&
      query.values.includes(String(value)),
  );
}

function makeResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function createProvisioningHarness({ actorProfile, profileByEmail = null }) {
  const state = {
    organizations: [],
    memberships: [],
    createdProfiles: [],
    auditLogs: [],
    patchedProfiles: [],
    createdGarages: [],
  };

  const fetchMock = async (input, options = {}) => {
    const url = new URL(String(input));
    const path = url.pathname;
    const method = (options.method || 'GET').toUpperCase();
    const body = options.body ? JSON.parse(options.body) : null;
    const queries = parseQueries(url);

    if (path === '/v1/account' && method === 'GET') {
      return makeResponse({
        $id: actorProfile.userId,
        email: actorProfile.email || 'actor@example.com',
        name: actorProfile.fullName || 'Actor',
      });
    }

    if (path.endsWith('/collections/profiles/documents') && method === 'GET') {
      if (matchesQuery(null, queries, 'userId', actorProfile.userId)) {
        return makeResponse({ total: 1, documents: [actorProfile] });
      }
      if (profileByEmail && queries.some((query) => query.attribute === 'email')) {
        const emailQuery = queries.find((query) => query.attribute === 'email');
        const email = emailQuery.values?.[0];
        const found = profileByEmail[email];
        return makeResponse({ total: found ? 1 : 0, documents: found ? [found] : [] });
      }
      return makeResponse({ total: 0, documents: [] });
    }

    if (path.endsWith('/collections/profiles/documents') && method === 'POST') {
      const created = {
        $id: `profile-${state.createdProfiles.length + 1}`,
        ...body.data,
      };
      state.createdProfiles.push({ body, created });
      return makeResponse(created, 201);
    }

    if (path.match(/\/collections\/profiles\/documents\/[^/]+$/) && method === 'PATCH') {
      state.patchedProfiles.push({ path, body });
      return makeResponse({ $id: path.split('/').pop(), ...body.data });
    }

    if (path.endsWith('/collections/garages/documents') && method === 'POST') {
      const garage = { $id: 'garage-new', ...body.data };
      state.createdGarages.push({ body, garage });
      return makeResponse(garage, 201);
    }

    if (path.match(/\/collections\/garages\/documents\/[^/]+$/) && method === 'GET') {
      return makeResponse({
        $id: path.split('/').pop(),
        name: 'Addis Auto',
        status: 'active',
      });
    }

    if (path.endsWith('/collections/organizations/documents') && method === 'GET') {
      const sourceId = queries.find((query) => query.attribute === 'sourceId')?.values?.[0];
      const found = state.organizations.filter((org) => org.sourceId === sourceId);
      return makeResponse({ total: found.length, documents: found });
    }

    if (path.endsWith('/collections/organizations/documents') && method === 'POST') {
      const organization = { $id: `org-${state.organizations.length + 1}`, ...body.data };
      state.organizations.push(organization);
      return makeResponse(organization, 201);
    }

    if (path.endsWith('/collections/org_memberships/documents') && method === 'GET') {
      const userId = queries.find((query) => query.attribute === 'userId')?.values?.[0];
      const orgId = queries.find((query) => query.attribute === 'orgId')?.values?.[0];
      const found = state.memberships.filter(
        (membership) => membership.userId === userId && membership.orgId === orgId,
      );
      return makeResponse({ total: found.length, documents: found });
    }

    if (path.endsWith('/collections/org_memberships/documents') && method === 'POST') {
      const membership = {
        $id: `membership-${state.memberships.length + 1}`,
        ...body.data,
      };
      state.memberships.push(membership);
      return makeResponse(membership, 201);
    }

    if (path.endsWith('/collections/audit_logs/documents') && method === 'POST') {
      state.auditLogs.push(body);
      return makeResponse({ $id: `audit-${state.auditLogs.length}` }, 201);
    }

    throw new Error(`Unexpected Appwrite mock request: ${method} ${path}`);
  };

  return { state, fetchMock };
}

async function invokeAction(fetchMock, payload) {
  globalThis.fetch = fetchMock;
  const responses = [];
  const errors = [];
  await handler({
    req: {
      method: 'POST',
      headers: { 'x-appwrite-user-jwt': 'verified-jwt' },
      body: JSON.stringify(payload),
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
  return { responses, errors };
}

test('create_managed_profile provisions a mechanic organization membership', async () => {
  const harness = createProvisioningHarness({
    actorProfile: {
      $id: 'owner-profile',
      userId: 'owner-1',
      fullName: 'Garage Owner',
      email: 'owner@example.com',
      role: 'garage_admin',
      garageId: 'garage-1',
      status: 'active',
    },
  });

  const { responses, errors } = await invokeAction(harness.fetchMock, {
    action: 'create_managed_profile',
    payload: {
      role: 'mechanic',
      fullName: 'New Mechanic',
      email: 'mechanic@example.com',
      phone: '+251900000000',
      specialization: 'Engine diagnostics',
    },
  });

  assert.deepEqual(errors, []);
  assert.equal(responses.length, 1);
  assert.equal(responses[0].status, 200);
  assert.equal(responses[0].body.success, true);
  assert.equal(harness.state.createdProfiles.length, 1);
  assert.equal(harness.state.organizations.length, 1);
  assert.equal(harness.state.organizations[0].sourceId, 'garage-1');
  assert.equal(harness.state.organizations[0].type, 'garage');
  assert.equal(harness.state.organizations[0].name, 'Addis Auto');
  assert.equal(harness.state.memberships.length, 1);
  assert.equal(harness.state.memberships[0].userId, responses[0].body.data.userId);
  assert.equal(harness.state.memberships[0].orgId, harness.state.organizations[0].$id);
  assert.equal(harness.state.memberships[0].role, 'mechanic');
  assert.equal(harness.state.memberships[0].status, 'active');
});

test('create_institution provisions an organization and garage_owner membership', async () => {
  const targetProfile = {
    $id: 'target-profile',
    userId: 'target-user',
    fullName: 'New Garage Owner',
    email: 'new-owner@example.com',
    role: 'student',
    status: 'active',
  };
  const harness = createProvisioningHarness({
    actorProfile: {
      $id: 'global-profile',
      userId: 'global-1',
      fullName: 'Global Admin',
      email: 'global@example.com',
      role: 'global_admin',
      status: 'active',
    },
    profileByEmail: { 'new-owner@example.com': targetProfile },
  });

  const { responses, errors } = await invokeAction(harness.fetchMock, {
    action: 'create_institution',
    payload: {
      name: 'Bole Auto Garage',
      location: 'Addis Ababa',
      type: 'garage',
      adminEmail: 'new-owner@example.com',
    },
  });

  assert.deepEqual(errors, []);
  assert.equal(responses.length, 1);
  assert.equal(responses[0].status, 200);
  assert.equal(responses[0].body.success, true);
  assert.equal(harness.state.createdGarages.length, 1);
  assert.equal(harness.state.organizations.length, 1);
  assert.equal(harness.state.organizations[0].sourceId, 'garage-new');
  assert.equal(harness.state.organizations[0].name, 'Bole Auto Garage');
  assert.equal(harness.state.memberships.length, 1);
  assert.equal(harness.state.memberships[0].userId, 'target-user');
  assert.equal(harness.state.memberships[0].role, 'garage_owner');
  assert.equal(harness.state.memberships[0].status, 'active');
  assert.equal(harness.state.patchedProfiles.length, 1);
  assert.equal(harness.state.patchedProfiles[0].body.data.role, 'garage_admin');
  assert.equal(harness.state.patchedProfiles[0].body.data.garageId, 'garage-new');
});
