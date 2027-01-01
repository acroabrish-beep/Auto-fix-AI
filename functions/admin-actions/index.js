/*
  APPWRITE FUNCTION: admin-actions
  Privileged admin operations executed with a server API key.

  Environment variables:
    APPWRITE_ENDPOINT
    APPWRITE_PROJECT_ID
    APPWRITE_API_KEY
    APPWRITE_DATABASE_ID

  Input (POST JSON):
    { "action": "change_role", "payload": { "userId": "...", "role": "instructor" } }

  Output (JSON):
    { "success": true, "data": { ... } }
*/

// Environment isolation: APP_ENV=staging requires STAGING_APPWRITE_* values
// and never falls back to production/legacy APPWRITE_* values or defaults.
const APP_ENV = (process.env.APP_ENV || '').trim().toLowerCase();
const IS_STAGING = APP_ENV === 'staging';
function requiredStagingEnv(name) {
  const value = (process.env[name] || '').trim();
  if (!value) throw new Error(`Missing required staging environment variable: ${name}.`);
  return value;
}
const endpoint = IS_STAGING
  ? requiredStagingEnv('STAGING_APPWRITE_ENDPOINT')
  : process.env.APPWRITE_ENDPOINT || 'https://fra.cloud.appwrite.io/v1';
const projectId = IS_STAGING
  ? requiredStagingEnv('STAGING_APPWRITE_PROJECT_ID')
  : process.env.APPWRITE_PROJECT_ID;
const apiKey = IS_STAGING
  ? requiredStagingEnv('STAGING_APPWRITE_API_KEY')
  : process.env.APPWRITE_API_KEY || process.env.AUTOFIX_APPWRITE_API_KEY;
const databaseId = IS_STAGING
  ? requiredStagingEnv('STAGING_APPWRITE_DATABASE_ID')
  : process.env.APPWRITE_DATABASE_ID || 'autofix-ai-db';

export const ALLOWED_ROLE_ASSIGNMENTS = Object.freeze([
  'tvet_admin',
  'department_admin',
  'instructor',
  'student',
  'garage_admin',
  'mechanic',
]);
export const ALLOWED_INSTITUTION_STATUSES = Object.freeze(['active', 'suspended', 'disabled']);
export const ALLOWED_INSTITUTION_COLLECTIONS = Object.freeze(['schools', 'garages']);
export const ALLOWED_APPLICATION_TYPES = Object.freeze(['school', 'garage']);

const INACTIVE_PROFILE_STATUSES = new Set(['suspended', 'disabled', 'inactive']);

export function isAllowedRoleAssignment(role) {
  return typeof role === 'string' && ALLOWED_ROLE_ASSIGNMENTS.includes(role);
}

export function isAllowedInstitutionStatus(status) {
  return typeof status === 'string' && ALLOWED_INSTITUTION_STATUSES.includes(status);
}

export function isAllowedApplicationType(type) {
  return typeof type === 'string' && ALLOWED_APPLICATION_TYPES.includes(type);
}

function httpError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function text(value, maxLength = 255) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

async function appwriteRequest(path, options = {}) {
  if (!projectId || !apiKey) {
    throw new Error('Missing APPWRITE_PROJECT_ID or APPWRITE_API_KEY.');
  }

  const response = await fetch(`${endpoint}${path}`, {
    ...options,
    headers: {
      'X-Appwrite-Project': projectId,
      'X-Appwrite-Key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(options.headers || {}),
    },
  });

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    const requestError = new Error(
      data?.message || data?.error || text || `Appwrite request failed with ${response.status}`
    );
    requestError.statusCode =
      response.status >= 400 && response.status < 500 ? response.status : 502;
    throw requestError;
  }

  return data;
}

function queryEqual(field, value) {
  const values = Array.isArray(value) ? value.map((item) => String(item)) : [String(value)];
  return encodeURIComponent(JSON.stringify({ method: 'equal', attribute: field, values }));
}

async function findProfile(userId) {
  const result = await appwriteRequest(
    `/databases/${databaseId}/collections/profiles/documents?queries[]=${queryEqual('userId', userId)}&limit=1`
  );
  return result?.documents?.[0] || null;
}

function organizationStatusForGarage(status) {
  const normalized = typeof status === 'string' ? status.trim().toLowerCase() : '';
  return ['suspended', 'disabled', 'inactive'].includes(normalized) ? 'suspended' : 'active';
}

async function ensureGarageMembership(garageId, userId, role, garageInfo = null) {
  if (typeof garageId !== 'string' || !garageId.trim()) return null;
  if (typeof userId !== 'string' || !userId.trim()) return null;

  const normalizedGarageId = garageId.trim();
  const normalizedUserId = userId.trim();
  const organizationQuery = [
    queryEqual('sourceId', normalizedGarageId),
    queryEqual('type', 'garage'),
  ].join('&queries[]=');
  const existingOrganizations = await appwriteRequest(
    `/databases/${databaseId}/collections/organizations/documents?queries[]=${organizationQuery}&limit=1`
  );
  let organization = existingOrganizations?.documents?.[0] || null;

  if (!organization) {
    let garage = garageInfo;
    if (!garage) {
      try {
        garage = await appwriteRequest(
          `/databases/${databaseId}/collections/garages/documents/${encodeURIComponent(normalizedGarageId)}`
        );
      } catch {
        garage = null;
      }
    }
    const now = new Date().toISOString();
    organization = await appwriteRequest(
      `/databases/${databaseId}/collections/organizations/documents`,
      {
        method: 'POST',
        body: JSON.stringify({
          documentId: 'unique()',
          data: {
            name: typeof garage?.name === 'string' && garage.name.trim() ? garage.name.trim().slice(0, 255) : normalizedGarageId,
            type: 'garage',
            status: organizationStatusForGarage(garage?.status),
            sourceId: normalizedGarageId,
            createdAt: now,
          },
          permissions: [],
        }),
      }
    );
  }

  if (!organization?.$id) {
    throw new Error('Could not resolve the garage organization for membership.');
  }

  const membershipQuery = [
    queryEqual('orgId', organization.$id),
    queryEqual('userId', normalizedUserId),
    queryEqual('role', role),
  ].join('&queries[]=');
  const existingMemberships = await appwriteRequest(
    `/databases/${databaseId}/collections/org_memberships/documents?queries[]=${membershipQuery}&limit=1`
  );
  const existing = existingMemberships?.documents?.[0];
  if (existing) return existing;

  const now = new Date().toISOString();
  return appwriteRequest(
    `/databases/${databaseId}/collections/org_memberships/documents`,
    {
      method: 'POST',
      body: JSON.stringify({
        documentId: 'unique()',
        data: {
          userId: normalizedUserId,
          orgId: organization.$id,
          role,
          status: 'active',
          createdAt: now,
          updatedAt: now,
        },
        permissions: [],
      }),
    }
  );
}

// Verify the caller's Appwrite JWT using the Account API.
// Never trust a caller-supplied user ID as authentication.
async function verifyCaller(req, bodyJwt) {
  const headerJwt = req.headers?.['x-appwrite-user-jwt'];
  const jwt =
    typeof headerJwt === 'string' && headerJwt.trim()
      ? headerJwt.trim()
      : typeof bodyJwt === 'string' && bodyJwt.trim()
        ? bodyJwt.trim()
        : '';

  if (!jwt) {
    return null;
  }

  try {
    const response = await fetch(
      `${endpoint.replace(/\/+$/, '')}/account`,
      {
        method: 'GET',
        headers: {
          'X-Appwrite-Project': projectId,
          'X-Appwrite-JWT': jwt,
          Accept: 'application/json',
        },
      }
    );

    if (!response.ok) return null;

    const account = await response.json();
    return typeof account?.$id === 'string' ? account.$id : null;
  } catch {
    return null;
  }
}

async function writeAuditLog(actorId, action, targetId, details) {
  if (!actorId) throw new Error('Verified actorId is required for audit logging.');
  await appwriteRequest(`/databases/${databaseId}/collections/audit_logs/documents`, {
    method: 'POST',
    body: JSON.stringify({
      documentId: 'unique()',
      data: {
        actorId,
        action,
        targetId,
        details,
        timestamp: new Date().toISOString(),
      },
      permissions: [],
    }),
  });
}

async function changeRole(payload) {
  const userId = text(payload?.userId, 255);
  const role = text(payload?.role, 50);
  const actorId = payload?.actorId;
  if (!userId || !role) throw httpError('userId and role are required.', 400);

  if (!isAllowedRoleAssignment(role)) {
    throw httpError('This role is not allowed through the standard role assignment process.', 403);
  }

  const profile = await findProfile(userId);
  if (!profile) throw httpError('Profile not found.', 404);
  if (profile.role === 'global_admin') {
    throw httpError('Global administrator roles cannot be changed through this action.', 403);
  }

  await appwriteRequest(`/databases/${databaseId}/collections/profiles/documents/${profile.$id}`, {
    method: 'PATCH',
    body: JSON.stringify({
      data: { role },
    }),
  });

  await writeAuditLog(actorId, 'change_role', profile.$id, `Changed role from ${profile.role} to ${role}`);
  return { userId, role };
}

async function setProfileStatus(userId, status, actorId, action) {
  if (!userId || !status) throw httpError('userId and status are required.', 400);

  const profile = await findProfile(userId);
  if (!profile) throw httpError('Profile not found.', 404);
  if (profile.role === 'global_admin' && status !== 'active') {
    throw httpError('Global administrator accounts cannot be suspended through this action.', 403);
  }

  await appwriteRequest(`/databases/${databaseId}/collections/profiles/documents/${profile.$id}`, {
    method: 'PATCH',
    body: JSON.stringify({
      data: { status },
    }),
  });

  await writeAuditLog(actorId, action, profile.$id, `Set user status to ${status}`);
  return { userId, status };
}

function validatePendingApplication(application) {
  if (!isAllowedApplicationType(application?.type)) {
    throw httpError('Unsupported application type.', 400);
  }
  if (typeof application?.applicantId !== 'string' || !application.applicantId.trim()) {
    throw httpError('Application applicant is missing.', 400);
  }
  const currentStatus =
    typeof application.status === 'string' ? application.status.trim().toLowerCase() : '';
  if (currentStatus && currentStatus !== 'pending') {
    throw httpError('Application has already been processed.', 409);
  }
  return application.type;
}

async function approveApplication(payload) {
  const applicationId = text(payload?.applicationId, 255);
  const actorId = payload?.actorId;
  if (!applicationId) throw httpError('applicationId is required.', 400);

  const application = await appwriteRequest(
    `/databases/${databaseId}/collections/applications/documents/${encodeURIComponent(applicationId)}`
  );
  const type = validatePendingApplication(application);

  const collectionId = type === 'garage' ? 'garages' : 'schools';
  const ownerField = type === 'garage' ? 'ownerId' : 'adminId';

  const created = await appwriteRequest(`/databases/${databaseId}/collections/${collectionId}/documents`, {
    method: 'POST',
    body: JSON.stringify({
      documentId: 'unique()',
      data: {
        name: text(application.details, 255) || `${type} application`,
        location: '',
        [ownerField]: application.applicantId,
        status: 'active',
      },
      permissions: [],
    }),
  });

  await appwriteRequest(
    `/databases/${databaseId}/collections/applications/documents/${encodeURIComponent(applicationId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        data: { status: 'approved' },
      }),
    }
  );

  if (type === 'garage' && typeof application.applicantId === 'string') {
    await ensureGarageMembership(created.$id, application.applicantId, 'garage_owner', {
      name: application.details || 'Garage',
      status: 'active',
    });
  }

  await writeAuditLog(actorId, 'approve_application', applicationId, `Approved ${type} application`);
  return { applicationId, createdId: created.$id, type };
}

async function rejectApplication(payload) {
  const applicationId = text(payload?.applicationId, 255);
  const actorId = payload?.actorId;
  if (!applicationId) throw httpError('applicationId is required.', 400);

  const application = await appwriteRequest(
    `/databases/${databaseId}/collections/applications/documents/${encodeURIComponent(applicationId)}`
  );
  validatePendingApplication(application);

  await appwriteRequest(
    `/databases/${databaseId}/collections/applications/documents/${encodeURIComponent(applicationId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        data: { status: 'rejected' },
      }),
    }
  );

  await writeAuditLog(actorId, 'reject_application', applicationId, 'Rejected application');
  return { applicationId, status: 'rejected' };
}

async function setInstitutionStatus(payload) {
  const collectionId = text(payload?.collectionId, 50);
  const id = text(payload?.id, 255);
  const status = text(payload?.status, 50);
  const actorId = payload?.actorId;
  if (!collectionId || !id || !status) {
    throw httpError('collectionId, id, and status are required.', 400);
  }
  if (!ALLOWED_INSTITUTION_COLLECTIONS.includes(collectionId)) {
    throw httpError('Only schools and garages can be updated.', 400);
  }
  if (!isAllowedInstitutionStatus(status)) {
    throw httpError('Unsupported institution status.', 400);
  }

  await appwriteRequest(
    `/databases/${databaseId}/collections/${collectionId}/documents/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        data: { status },
      }),
    }
  );

  await writeAuditLog(actorId, 'set_institution_status', id, `Set ${collectionId} ${id} to ${status}`);
  return { collectionId, id, status };
}

async function createInstitution(payload) {
  const name = text(payload?.name, 255);
  const location = text(payload?.location, 255);
  const type = text(payload?.type, 50);
  const adminEmail = text(payload?.adminEmail, 255).toLowerCase();
  const actorId = payload?.actorId;
  if (!name || !type || !adminEmail) {
    throw httpError('name, type, and adminEmail are required.', 400);
  }
  if (!isAllowedApplicationType(type)) {
    throw httpError('type must be either "school" or "garage".', 400);
  }

  const profiles = await appwriteRequest(
    `/databases/${databaseId}/collections/profiles/documents?queries[]=${queryEqual('email', adminEmail)}&limit=1`
  );
  const adminProfile = profiles?.documents?.[0];
  if (!adminProfile || typeof adminProfile.userId !== 'string' || !adminProfile.userId.trim()) {
    throw httpError('No profile found for the provided admin email.', 404);
  }

  const collectionId = type === 'garage' ? 'garages' : 'schools';
  const ownerField = type === 'garage' ? 'ownerId' : 'adminId';
  const role = type === 'garage' ? 'garage_admin' : 'tvet_admin';

  const created = await appwriteRequest(`/databases/${databaseId}/collections/${collectionId}/documents`, {
    method: 'POST',
    body: JSON.stringify({
      documentId: 'unique()',
      data: {
        name,
        location,
        [ownerField]: adminProfile.userId,
        status: 'active',
      },
      permissions: [],
    }),
  });

  await appwriteRequest(
    `/databases/${databaseId}/collections/profiles/documents/${adminProfile.$id}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        data: {
          role,
          [type === 'garage' ? 'garageId' : 'institutionId']: created.$id,
        },
      }),
    }
  );

  if (type === 'garage' && typeof adminProfile.userId === 'string') {
    await ensureGarageMembership(created.$id, adminProfile.userId, 'garage_owner', {
      name,
      status: 'active',
    });
  }

  await writeAuditLog(
    actorId,
    'create_institution',
    created.$id,
    `Created ${type} "${name}" (${collectionId}) and assigned ${adminEmail} as ${role}`
  );

  return { collectionId, createdId: created.$id, type, adminId: adminProfile.userId };
}
export default async (context) => {
  const { req, res, log, error } = context;

  if (req.method !== 'POST') {
    return res.json({ error: 'Method not allowed. Use POST.' }, 405);
  }

  let payload;
  try {
    payload = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  } catch {
    return res.json({ error: 'Invalid JSON payload.' }, 400);
  }

  const action = payload?.action;
  const actionPayload = payload?.payload || {};

  const actorId = await verifyCaller(req, payload?.jwt);
  if (!actorId) {
    return res.json({ error: 'Authentication required or session expired.' }, 401);
  }

  try {
    const actorProfileResult = await appwriteRequest(
      `/databases/${databaseId}/collections/profiles/documents?queries[]=${queryEqual('userId', actorId)}&limit=1`
    );
    const actorProfile = actorProfileResult?.documents?.[0];
    if (!actorProfile || actorProfile.role !== 'global_admin') {
      return res.json({ error: 'Global admin access required.' }, 403);
    }
    const actorStatus =
      typeof actorProfile.status === 'string' ? actorProfile.status.trim().toLowerCase() : '';
    if (INACTIVE_PROFILE_STATUSES.has(actorStatus)) {
      return res.json({ error: 'Your account is not active.' }, 403);
    }

    log(`Admin action: ${action} by ${actorId}`);

    let result;
    switch (action) {
      case 'change_role':
        result = await changeRole({ ...actionPayload, actorId });
        break;
      case 'suspend_user':
        result = await setProfileStatus(actionPayload.userId, 'suspended', actorId, 'suspend_user');
        break;
      case 'activate_user':
        result = await setProfileStatus(actionPayload.userId, 'active', actorId, 'activate_user');
        break;
      case 'approve_application':
        result = await approveApplication({ ...actionPayload, actorId });
        break;
      case 'reject_application':
        result = await rejectApplication({ ...actionPayload, actorId });
        break;
      case 'create_institution':
        result = await createInstitution({ ...actionPayload, actorId });
        break;
      case 'set_institution_status':
        result = await setInstitutionStatus({ ...actionPayload, actorId });
        break;
      default:
        return res.json({ error: `Unknown action: ${action}` }, 400);
    }

    return res.json({ success: true, data: result });
  } catch (err) {
    const status = Number.isInteger(err?.statusCode) ? err.statusCode : 500;
    error(err?.message || 'Admin action failed.');
    if (status >= 400 && status < 500 && typeof err?.message === 'string' && err.message) {
      return res.json({ error: err.message }, status);
    }
    return res.json({ error: 'Admin action failed.' }, 500);
  }
};
