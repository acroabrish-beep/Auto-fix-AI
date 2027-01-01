/*
 * APPWRITE FUNCTION: education-actions
 *
 * Server-side authorization boundary for LMS records that were previously
 * read and written directly from the browser:
 *   - submissions (list/get/create/update/grade)
 *   - certificates (list/get/claim)
 *   - assignments (list/get/create/update/assign instructor)
 *
 * Security invariants:
 *   1. Every request must present a valid Appwrite JWT (header or body jwt).
 *      The x-appwrite-user-id header is never trusted as authentication.
 *   2. The caller's profile (role, status, institution, department) is loaded
 *      server-side with the function API key. Suspended/inactive accounts and
 *      unknown roles are rejected.
 *   3. Tenant fields (institutionId, departmentId), ownership fields
 *      (studentId, studentName) and grading/status fields cannot be supplied
 *      by clients and are derived from trusted server data.
 *   4. Records are retained; missing/ambiguous ownership denies access instead
 *      of guessing or rewriting records.
 *
 * Environment variables:
 *   APPWRITE_ENDPOINT (default https://fra.cloud.appwrite.io/v1)
 *   APPWRITE_PROJECT_ID
 *   APPWRITE_API_KEY
 *   APPWRITE_DATABASE_ID (default autofix-ai-db)
 *
 * Input (POST JSON): { "action": "...", "payload": { ... }, "jwt": "..." }
 * Output (JSON):     { "success": true, "data": ... } | { "error": "..." }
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
const endpoint = (IS_STAGING
  ? requiredStagingEnv('STAGING_APPWRITE_ENDPOINT')
  : process.env.APPWRITE_ENDPOINT || 'https://fra.cloud.appwrite.io/v1').replace(/\/+$/, '');
const projectId = IS_STAGING
  ? requiredStagingEnv('STAGING_APPWRITE_PROJECT_ID')
  : process.env.APPWRITE_PROJECT_ID;
const apiKey = IS_STAGING
  ? requiredStagingEnv('STAGING_APPWRITE_API_KEY')
  : process.env.APPWRITE_API_KEY;
const databaseId = IS_STAGING
  ? requiredStagingEnv('STAGING_APPWRITE_DATABASE_ID')
  : process.env.APPWRITE_DATABASE_ID || 'autofix-ai-db';

const MAX_PAYLOAD_BYTES = 32 * 1024;
const MAX_SUBMISSION_LENGTH = 2000;
const MAX_GRADE_LENGTH = 50;
const MAX_FEEDBACK_LENGTH = 1000;
const LIST_LIMIT = 100;
const REFERENCE_LIMIT = 1000;

export const ALLOWED_EDUCATION_ROLES = Object.freeze([
  'global_admin',
  'tvet_admin',
  'department_admin',
  'instructor',
  'teacher',
  'student',
  'garage_admin',
  'mechanic',
]);

const EDUCATION_ROLES = new Set([
  'global_admin',
  'tvet_admin',
  'department_admin',
  'instructor',
  'teacher',
  'student',
]);

const INACTIVE_PROFILE_STATUSES = new Set(['suspended', 'disabled', 'inactive']);

export function httpError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function text(value, maxLength = 255) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

function queryEqual(field, value) {
  const values = Array.isArray(value) ? value.map((item) => String(item)) : [String(value)];
  return encodeURIComponent(
    JSON.stringify({ method: 'equal', attribute: field, values })
  );
}

export function isActiveProfile(profile) {
  if (!profile) return false;
  const status = typeof profile.status === 'string' ? profile.status.trim().toLowerCase() : '';
  return !INACTIVE_PROFILE_STATUSES.has(status);
}

/**
 * Reject any client-supplied field outside the action's allow-list. This is
 * how ownership, tenant, status and grading fields are prevented from being
 * overridden by a client.
 */
export function assertAllowedPayloadFields(payload, allowedFields) {
  if (payload === undefined || payload === null) return {};
  if (typeof payload !== 'object' || Array.isArray(payload)) {
    throw httpError('Invalid payload.', 400);
  }
  const allowed = new Set(allowedFields);
  for (const key of Object.keys(payload)) {
    if (!allowed.has(key)) {
      throw httpError('One or more supplied fields are not permitted for this action.', 403);
    }
  }
  return payload;
}

function assertEducationRole(actor) {
  if (!actor || !EDUCATION_ROLES.has(actor.role)) {
    throw httpError('Your role is not authorized for this education action.', 403);
  }
}

// ---------------------------------------------------------------------------
// Pure authorization policy (unit-testable without network access)
// ---------------------------------------------------------------------------

/** Staff (non-student) access to an assignment record. */
export function canAccessAssignmentAsStaff(actor, assignment) {
  if (!actor || !assignment) return false;
  if (actor.role === 'global_admin') return true;
  if (!actor.institutionId || assignment.institutionId !== actor.institutionId) return false;
  if (actor.role === 'instructor' || actor.role === 'teacher') {
    return assignment.instructorId === actor.userId;
  }
  if (actor.role === 'department_admin') {
    return !!actor.departmentId && assignment.departmentId === actor.departmentId;
  }
  if (actor.role === 'tvet_admin') return true;
  return false;
}

export function canReadAssignment(actor, assignment) {
  if (!actor || !assignment) return false;
  if (actor.role === 'global_admin') return true;
  if (actor.role === 'student') {
    if (!actor.institutionId || assignment.institutionId !== actor.institutionId) return false;
    if (assignment.departmentId) {
      return !!actor.departmentId && assignment.departmentId === actor.departmentId;
    }
    // An assignment without a department is institution-wide; the verified
    // institution match above is the boundary.
    return true;
  }
  return canAccessAssignmentAsStaff(actor, assignment);
}

export function canReadSubmission(actor, submission, assignment) {
  if (!actor || !submission) return false;
  if (actor.role === 'global_admin') return true;
  if (actor.role === 'student') {
    // Ownership alone is authoritative for a student's own submission.
    return submission.studentId === actor.userId;
  }
  if (!assignment) return false;
  if (!submission.institutionId || assignment.institutionId !== submission.institutionId) {
    return false;
  }
  return canAccessAssignmentAsStaff(actor, assignment);
}

export function canModifySubmission(actor, submission) {
  if (!actor || !submission) return false;
  if (actor.role !== 'student') return false;
  if (submission.studentId !== actor.userId) return false;
  const status = typeof submission.status === 'string' ? submission.status.trim().toLowerCase() : '';
  return !status || status === 'pending';
}

export function canGradeSubmission(actor, submission, assignment) {
  if (!actor || !submission || !assignment) return false;
  if (actor.role === 'student') return false;
  return canReadSubmission(actor, submission, assignment);
}

export function canReadCertificate(actor, certificate, studentProfile, instructorCourseIds = []) {
  if (!actor || !certificate) return false;
  if (actor.role === 'global_admin') return true;
  if (actor.role === 'student') {
    return certificate.studentId === actor.userId;
  }
  if (!studentProfile || studentProfile.role !== 'student' || !studentProfile.userId) {
    // Ambiguous or missing certificate ownership is denied for staff.
    return false;
  }
  if (!actor.institutionId || studentProfile.institutionId !== actor.institutionId) {
    return false;
  }
  if (actor.role === 'instructor' || actor.role === 'teacher') {
    const sameDepartment =
      !!actor.departmentId && studentProfile.departmentId === actor.departmentId;
    const teachesCourse =
      Array.isArray(instructorCourseIds) &&
      !!certificate.courseId &&
      instructorCourseIds.includes(certificate.courseId);
    return sameDepartment || teachesCourse;
  }
  if (actor.role === 'department_admin') {
    return !!actor.departmentId && studentProfile.departmentId === actor.departmentId;
  }
  if (actor.role === 'tvet_admin') return true;
  return false;
}

// ---------------------------------------------------------------------------
// Appwrite REST helpers (server-only API key)
// ---------------------------------------------------------------------------

async function appwriteRequest(path, options = {}) {
  if (!projectId || !apiKey) {
    throw httpError('Education service is not configured.', 500);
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

  const raw = await response.text();
  let data = null;
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const requestError = new Error(
      data?.message || `Appwrite request failed (${response.status}).`
    );
    requestError.statusCode =
      response.status >= 400 && response.status < 500 ? response.status : 502;
    throw requestError;
  }

  return data;
}

async function verifyCaller(headers, bodyJwt) {
  const headerJwt = headers?.['x-appwrite-user-jwt'];
  const jwt =
    typeof headerJwt === 'string' && headerJwt.trim()
      ? headerJwt.trim()
      : typeof bodyJwt === 'string'
        ? bodyJwt.trim()
        : '';
  if (!jwt || !projectId) return null;

  try {
    const response = await fetch(`${endpoint}/account`, {
      headers: {
        'X-Appwrite-Project': projectId,
        'X-Appwrite-JWT': jwt,
        Accept: 'application/json',
      },
    });
    if (!response.ok) return null;
    const account = await response.json();
    return typeof account?.$id === 'string' && account.$id.trim() ? account.$id : null;
  } catch {
    return null;
  }
}

async function listDocuments(collectionId, queries = [], limit = LIST_LIMIT) {
  const parts = queries.map((query) => `queries[]=${query}`);
  parts.push(`limit=${limit}`);
  const result = await appwriteRequest(
    `/databases/${databaseId}/collections/${collectionId}/documents?${parts.join('&')}`
  );
  return result?.documents || [];
}

async function getDocument(collectionId, documentId, missingMessage = 'Resource not found.') {
  if (!documentId) throw httpError('Resource id is required.', 400);
  try {
    return await appwriteRequest(
      `/databases/${databaseId}/collections/${collectionId}/documents/${encodeURIComponent(documentId)}`
    );
  } catch (error) {
    if (error?.statusCode === 404) throw httpError(missingMessage, 404);
    throw error;
  }
}

async function findProfileByUserId(userId) {
  const result = await listDocuments(
    'profiles',
    [queryEqual('userId', userId)],
    1
  );
  return result[0] || null;
}

function sanitizeSubmission(record) {
  if (!record) return null;
  return {
    $id: record.$id,
    assignmentId: record.assignmentId || '',
    institutionId: record.institutionId || '',
    studentId: record.studentId || '',
    studentName: record.studentName || '',
    content: record.content || '',
    status: record.status || '',
    grade: record.grade ?? '',
    feedback: record.feedback || '',
    submittedAt: record.submittedAt || '',
  };
}

function sanitizeAssignment(record) {
  if (!record) return null;
  return {
    $id: record.$id,
    title: record.title || '',
    description: record.description || '',
    courseId: record.courseId || '',
    instructorId: record.instructorId || '',
    institutionId: record.institutionId || '',
    departmentId: record.departmentId || '',
    dueDate: record.dueDate || '',
    createdAt: record.createdAt || '',
  };
}

function sanitizeCertificate(record) {
  if (!record) return null;
  return {
    $id: record.$id,
    studentId: record.studentId || '',
    studentName: record.studentName || '',
    courseId: record.courseId || '',
    courseName: record.courseName || '',
    issueDate: record.issueDate || '',
    certificateUrl: record.certificateUrl || '',
  };
}

async function getCourseOrThrow(courseId) {
  return getDocument('learning_modules', courseId, 'Course not found.');
}

async function resolveCourseInstitutionId(course) {
  if (!course) return '';
  const directInstitutionId = text(course.institutionId, 255);
  if (directInstitutionId) return directInstitutionId;

  const programId = text(course.programId, 255);
  if (programId) {
    try {
      const program = await getDocument('programs', programId, 'Program not found.');
      return text(program?.institutionId, 255);
    } catch (error) {
      if (error?.statusCode === 404) return '';
      throw error;
    }
  }

  const departmentId = text(course.departmentId, 255);
  if (departmentId) {
    try {
      const department = await getDocument('departments', departmentId, 'Department not found.');
      return text(department?.institutionId, 255);
    } catch (error) {
      if (error?.statusCode === 404) return '';
      throw error;
    }
  }
  return '';
}

async function findInstructorAssignment(institutionId, instructorId, courseId) {
  const records = await listDocuments(
    'assignments',
    [
      queryEqual('institutionId', institutionId),
      queryEqual('instructorId', instructorId),
      queryEqual('courseId', courseId),
    ],
    1
  );
  return records[0] || null;
}

// ---------------------------------------------------------------------------
// Action handlers
// ---------------------------------------------------------------------------

async function listAssignments(actor, rawPayload) {
  assertEducationRole(actor);
  const allowed = ['courseId'];
  if (actor.role === 'global_admin') allowed.push('institutionId', 'departmentId');
  const payload = assertAllowedPayloadFields(rawPayload, allowed);

  const courseId = text(payload.courseId, 255);
  const queries = [];

  if (actor.role === 'global_admin') {
    const institutionId = text(payload.institutionId, 255);
    const departmentId = text(payload.departmentId, 255);
    if (institutionId) queries.push(queryEqual('institutionId', institutionId));
    if (departmentId) queries.push(queryEqual('departmentId', departmentId));
    if (courseId) queries.push(queryEqual('courseId', courseId));
    const records = await listDocuments('assignments', queries, REFERENCE_LIMIT);
    return records.map(sanitizeAssignment).filter((record) => canReadAssignment(actor, record));
  }

  if (actor.role === 'student' || actor.role === 'instructor' || actor.role === 'teacher' || actor.role === 'tvet_admin') {
    if (!actor.institutionId) {
      throw httpError('Your account is not linked to an institution.', 403);
    }
    queries.push(queryEqual('institutionId', actor.institutionId));
    if (actor.role === 'instructor' || actor.role === 'teacher') {
      queries.push(queryEqual('instructorId', actor.userId));
    }
    if (courseId) queries.push(queryEqual('courseId', courseId));
    const records = await listDocuments('assignments', queries, REFERENCE_LIMIT);
    return records.map(sanitizeAssignment).filter((record) => canReadAssignment(actor, record));
  }

  // department_admin
  if (!actor.institutionId || !actor.departmentId) {
    throw httpError('Your account is not assigned to a department and institution.', 403);
  }
  queries.push(
    queryEqual('institutionId', actor.institutionId),
    queryEqual('departmentId', actor.departmentId)
  );
  if (courseId) queries.push(queryEqual('courseId', courseId));
  const records = await listDocuments('assignments', queries, REFERENCE_LIMIT);
  return records.map(sanitizeAssignment).filter((record) => canReadAssignment(actor, record));
}

async function getAssignment(actor, rawPayload) {
  assertEducationRole(actor);
  const payload = assertAllowedPayloadFields(rawPayload, ['assignmentId']);
  const assignmentId = text(payload.assignmentId, 255);
  if (!assignmentId) throw httpError('assignmentId is required.', 400);

  const assignment = sanitizeAssignment(
    await getDocument('assignments', assignmentId, 'Assignment not found.')
  );
  if (!canReadAssignment(actor, assignment)) {
    throw httpError('You are not authorized to access this assignment.', 403);
  }
  return assignment;
}

async function createAssignment(actor, rawPayload) {
  assertEducationRole(actor);
  if (actor.role !== 'instructor' && actor.role !== 'teacher') {
    throw httpError('Only instructors can create assignments.', 403);
  }
  const payload = assertAllowedPayloadFields(rawPayload, [
    'title',
    'description',
    'courseId',
    'dueDate',
  ]);
  const title = typeof payload.title === 'string' ? payload.title.trim() : '';
  const description = typeof payload.description === 'string' ? payload.description.trim() : '';
  const courseId = text(payload.courseId, 255);
  const dueDate = typeof payload.dueDate === 'string' ? payload.dueDate.trim() : '';

  if (!title) throw httpError('title is required.', 400);
  if (title.length > 255) throw httpError('title must be 255 characters or fewer.', 400);
  if (description.length > 1000) {
    throw httpError('description must be 1000 characters or fewer.', 400);
  }
  if (!courseId) throw httpError('courseId is required.', 400);
  if (dueDate.length > 255) throw httpError('dueDate must be 255 characters or fewer.', 400);
  if (!actor.institutionId) {
    throw httpError('Your account is not linked to an institution.', 403);
  }

  const course = await getCourseOrThrow(courseId);
  const courseInstitutionId = await resolveCourseInstitutionId(course);
  if (!courseInstitutionId || courseInstitutionId !== actor.institutionId) {
    throw httpError('Course is not available in your institution.', 403);
  }
  const linkedAssignment = await findInstructorAssignment(
    actor.institutionId,
    actor.userId,
    courseId
  );
  if (!linkedAssignment) {
    throw httpError('You are not assigned to this course.', 403);
  }

  const created = await appwriteRequest(
    `/databases/${databaseId}/collections/assignments/documents`,
    {
      method: 'POST',
      body: JSON.stringify({
        documentId: 'unique()',
        data: {
          title,
          description,
          courseId: course.$id,
          instructorId: actor.userId,
          institutionId: actor.institutionId,
          dueDate,
        },
        permissions: [`read("user:${actor.userId}")`],
      }),
    }
  );
  return sanitizeAssignment(created);
}

async function updateAssignment(actor, rawPayload) {
  assertEducationRole(actor);
  if (actor.role !== 'instructor' && actor.role !== 'teacher') {
    throw httpError('Only instructors can update assignments.', 403);
  }
  const payload = assertAllowedPayloadFields(rawPayload, [
    'assignmentId',
    'title',
    'description',
    'dueDate',
  ]);
  const assignmentId = text(payload.assignmentId, 255);
  if (!assignmentId) throw httpError('assignmentId is required.', 400);
  if (!actor.institutionId) {
    throw httpError('Your account is not linked to an institution.', 403);
  }

  const existing = sanitizeAssignment(
    await getDocument('assignments', assignmentId, 'Assignment not found.')
  );
  if (
    existing.institutionId !== actor.institutionId ||
    existing.instructorId !== actor.userId
  ) {
    throw httpError('You are not authorized to update this assignment.', 403);
  }

  const updates = {};
  if (Object.prototype.hasOwnProperty.call(payload, 'title')) {
    const title = typeof payload.title === 'string' ? payload.title.trim() : '';
    if (!title) throw httpError('title is required.', 400);
    if (title.length > 255) throw httpError('title must be 255 characters or fewer.', 400);
    updates.title = title;
  }
  if (Object.prototype.hasOwnProperty.call(payload, 'description')) {
    const description =
      typeof payload.description === 'string' ? payload.description.trim() : '';
    if (description.length > 1000) {
      throw httpError('description must be 1000 characters or fewer.', 400);
    }
    updates.description = description;
  }
  if (Object.prototype.hasOwnProperty.call(payload, 'dueDate')) {
    const dueDate = typeof payload.dueDate === 'string' ? payload.dueDate.trim() : '';
    if (dueDate.length > 255) throw httpError('dueDate must be 255 characters or fewer.', 400);
    updates.dueDate = dueDate;
  }
  if (Object.keys(updates).length === 0) {
    throw httpError('No permitted assignment fields were supplied.', 400);
  }

  const updated = await appwriteRequest(
    `/databases/${databaseId}/collections/assignments/documents/${encodeURIComponent(existing.$id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ data: updates }),
    }
  );
  return sanitizeAssignment(updated);
}

async function assignInstructorToCourse(actor, rawPayload) {
  assertEducationRole(actor);
  if (actor.role !== 'tvet_admin') {
    throw httpError('Only a TVET admin can assign instructors to courses.', 403);
  }
  const payload = assertAllowedPayloadFields(rawPayload, ['instructorId', 'courseId']);
  const instructorId = text(payload.instructorId, 255);
  const courseId = text(payload.courseId, 255);
  if (!instructorId) throw httpError('instructorId is required.', 400);
  if (!courseId) throw httpError('courseId is required.', 400);
  if (!actor.institutionId) {
    throw httpError('Your account is not linked to an institution.', 403);
  }

  const instructorProfile = await findProfileByUserId(instructorId);
  if (!instructorProfile) throw httpError('Instructor not found.', 404);
  if (!isActiveProfile(instructorProfile)) {
    throw httpError('Instructor account is not active.', 403);
  }
  if (instructorProfile.role !== 'instructor' && instructorProfile.role !== 'teacher') {
    throw httpError('Target account is not an instructor.', 403);
  }
  if (instructorProfile.institutionId !== actor.institutionId) {
    throw httpError('Instructor belongs to a different institution.', 403);
  }

  const course = await getCourseOrThrow(courseId);
  const courseInstitutionId = await resolveCourseInstitutionId(course);
  if (!courseInstitutionId || courseInstitutionId !== actor.institutionId) {
    throw httpError('Course is not available in your institution.', 403);
  }

  const existing = await findInstructorAssignment(actor.institutionId, instructorId, courseId);
  if (existing) return sanitizeAssignment(existing);

  const created = await appwriteRequest(
    `/databases/${databaseId}/collections/assignments/documents`,
    {
      method: 'POST',
      body: JSON.stringify({
        documentId: 'unique()',
        data: {
          title: 'Instructor Assignment',
          description: 'Instructor assigned to this course by TVET Admin.',
          courseId: course.$id,
          instructorId,
          institutionId: actor.institutionId,
          dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        },
        permissions: [`read("user:${instructorId}")`],
      }),
    }
  );
  return sanitizeAssignment(created);
}

async function listSubmissions(actor, rawPayload) {
  assertEducationRole(actor);
  const allowed = ['assignmentId'];
  if (actor.role !== 'student') allowed.push('studentId');
  if (actor.role === 'global_admin') allowed.push('institutionId');
  const payload = assertAllowedPayloadFields(rawPayload, allowed);

  const assignmentId = text(payload.assignmentId, 255);

  if (actor.role === 'student') {
    const queries = [queryEqual('studentId', actor.userId)];
    if (assignmentId) queries.push(queryEqual('assignmentId', assignmentId));
    const records = await listDocuments('submissions', queries, LIST_LIMIT);
    return records
      .map(sanitizeSubmission)
      .filter((record) => canReadSubmission(actor, record, null));
  }

  if (actor.role === 'global_admin') {
    const queries = [];
    const institutionId = text(payload.institutionId, 255);
    const studentId = text(payload.studentId, 255);
    if (institutionId) queries.push(queryEqual('institutionId', institutionId));
    if (studentId) queries.push(queryEqual('studentId', studentId));
    if (assignmentId) queries.push(queryEqual('assignmentId', assignmentId));
    const records = await listDocuments('submissions', queries, LIST_LIMIT);
    return records.map(sanitizeSubmission);
  }

  // Staff roles need an institution and must hold an assignment relationship
  // for every submission they read.
  if (!actor.institutionId) {
    throw httpError('Your account is not linked to an institution.', 403);
  }
  if (actor.role === 'department_admin' && !actor.departmentId) {
    throw httpError('Your account is not assigned to a department.', 403);
  }

  const assignmentQueries = [queryEqual('institutionId', actor.institutionId)];
  if (actor.role === 'instructor' || actor.role === 'teacher') {
    assignmentQueries.push(queryEqual('instructorId', actor.userId));
  } else if (actor.role === 'department_admin') {
    assignmentQueries.push(queryEqual('departmentId', actor.departmentId));
  }
  const assignments = await listDocuments('assignments', assignmentQueries, REFERENCE_LIMIT);
  const assignmentById = new Map(assignments.map((assignment) => [assignment.$id, assignment]));
  if (assignmentById.size === 0) return [];

  const queries = [queryEqual('institutionId', actor.institutionId)];
  if (assignmentId) queries.push(queryEqual('assignmentId', assignmentId));
  const studentId = text(payload.studentId, 255);
  if (studentId) queries.push(queryEqual('studentId', studentId));

  const records = await listDocuments('submissions', queries, LIST_LIMIT);
  return records
    .map(sanitizeSubmission)
    .filter((record) => {
      const assignment = assignmentById.get(record.assignmentId);
      return canReadSubmission(actor, record, assignment);
    });
}

async function getSubmission(actor, rawPayload) {
  assertEducationRole(actor);
  const payload = assertAllowedPayloadFields(rawPayload, ['submissionId']);
  const submissionId = text(payload.submissionId, 255);
  if (!submissionId) throw httpError('submissionId is required.', 400);

  const submission = sanitizeSubmission(await getDocument('submissions', submissionId, 'Submission not found.'));
  let assignment = null;
  if (submission.assignmentId) {
    try {
      assignment = sanitizeAssignment(
        await getDocument('assignments', submission.assignmentId, 'Assignment not found.')
      );
    } catch {
      assignment = null;
    }
  }
  if (!canReadSubmission(actor, submission, assignment)) {
    throw httpError('You are not authorized to access this submission.', 403);
  }
  return submission;
}

async function createSubmission(actor, rawPayload) {
  assertEducationRole(actor);
  if (actor.role !== 'student') {
    throw httpError('Only students can submit assignments.', 403);
  }
  const payload = assertAllowedPayloadFields(rawPayload, ['assignmentId', 'content']);
  const assignmentId = text(payload.assignmentId, 255);
  const content = typeof payload.content === 'string' ? payload.content.trim() : '';

  if (!assignmentId) throw httpError('assignmentId is required.', 400);
  if (!content) throw httpError('Submission content is required.', 400);
  if (content.length > MAX_SUBMISSION_LENGTH) {
    throw httpError(`Submission content must be ${MAX_SUBMISSION_LENGTH} characters or fewer.`, 400);
  }
  if (!actor.institutionId) {
    throw httpError('Your account is not linked to an institution.', 403);
  }

  const assignment = sanitizeAssignment(
    await getDocument('assignments', assignmentId, 'Assignment not found.')
  );
  if (assignment.institutionId !== actor.institutionId) {
    throw httpError('Assignment belongs to a different institution.', 403);
  }
  if (assignment.departmentId) {
    if (!actor.departmentId || assignment.departmentId !== actor.departmentId) {
      throw httpError('Assignment belongs to a different department.', 403);
    }
  }

  const existingSubmissions = await listDocuments(
    'submissions',
    [
      queryEqual('studentId', actor.userId),
      queryEqual('assignmentId', assignment.$id),
    ],
    1
  );
  if (existingSubmissions.length > 0) {
    throw httpError('You have already submitted this assignment.', 409);
  }

  const created = await appwriteRequest(
    `/databases/${databaseId}/collections/submissions/documents`,
    {
      method: 'POST',
      body: JSON.stringify({
        documentId: 'unique()',
        data: {
          assignmentId: assignment.$id,
          institutionId: assignment.institutionId,
          studentId: actor.userId,
          studentName: text(actor.fullName, 255) || text(actor.email, 255) || 'Student',
          content,
          status: 'pending',
          submittedAt: new Date().toISOString(),
        },
        // Only the submitting student can read the record directly. All other
        // access must go through this authorized function.
        permissions: [`read("user:${actor.userId}")`],
      }),
    }
  );

  return sanitizeSubmission(created);
}

async function updateSubmission(actor, rawPayload) {
  assertEducationRole(actor);
  const payload = assertAllowedPayloadFields(rawPayload, ['submissionId', 'content']);
  const submissionId = text(payload.submissionId, 255);
  const content = typeof payload.content === 'string' ? payload.content.trim() : '';

  if (!submissionId) throw httpError('submissionId is required.', 400);
  if (!content) throw httpError('Submission content is required.', 400);
  if (content.length > MAX_SUBMISSION_LENGTH) {
    throw httpError(`Submission content must be ${MAX_SUBMISSION_LENGTH} characters or fewer.`, 400);
  }

  const existing = sanitizeSubmission(await getDocument('submissions', submissionId, 'Submission not found.'));
  if (!canModifySubmission(actor, existing)) {
    throw httpError('You are not authorized to update this submission.', 403);
  }

  const updated = await appwriteRequest(
    `/databases/${databaseId}/collections/submissions/documents/${encodeURIComponent(existing.$id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ data: { content } }),
    }
  );
  return sanitizeSubmission(updated);
}

async function gradeSubmission(actor, rawPayload) {
  assertEducationRole(actor);
  const payload = assertAllowedPayloadFields(rawPayload, [
    'submissionId',
    'grade',
    'feedback',
    'status',
  ]);
  const submissionId = text(payload.submissionId, 255);
  const rawGrade =
    typeof payload.grade === 'number' && Number.isFinite(payload.grade)
      ? String(payload.grade)
      : typeof payload.grade === 'string'
        ? payload.grade.trim()
        : '';
  const feedback = typeof payload.feedback === 'string' ? payload.feedback.trim() : '';
  const status = text(payload.status, 50).toLowerCase() || 'graded';

  if (!submissionId) throw httpError('submissionId is required.', 400);
  if (!rawGrade) throw httpError('grade is required.', 400);
  if (rawGrade.length > MAX_GRADE_LENGTH) {
    throw httpError(`grade must be ${MAX_GRADE_LENGTH} characters or fewer.`, 400);
  }
  if (feedback.length > MAX_FEEDBACK_LENGTH) {
    throw httpError(`feedback must be ${MAX_FEEDBACK_LENGTH} characters or fewer.`, 400);
  }
  if (!['graded', 'returned'].includes(status)) {
    throw httpError('status must be either "graded" or "returned".', 400);
  }

  const submission = sanitizeSubmission(await getDocument('submissions', submissionId, 'Submission not found.'));
  const assignment = sanitizeAssignment(
    await getDocument('assignments', submission.assignmentId, 'Assignment not found.')
  );
  if (!canGradeSubmission(actor, submission, assignment)) {
    throw httpError('You are not authorized to grade this submission.', 403);
  }

  const updated = await appwriteRequest(
    `/databases/${databaseId}/collections/submissions/documents/${encodeURIComponent(submission.$id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        data: { grade: rawGrade, feedback, status },
      }),
    }
  );
  return sanitizeSubmission(updated);
}

async function listCertificates(actor, rawPayload) {
  assertEducationRole(actor);
  const allowed = ['courseId'];
  if (actor.role !== 'student') allowed.push('studentId');
  const payload = assertAllowedPayloadFields(rawPayload, allowed);
  const courseId = text(payload.courseId, 255);

  if (actor.role === 'student') {
    const queries = [queryEqual('studentId', actor.userId)];
    if (courseId) queries.push(queryEqual('courseId', courseId));
    const records = await listDocuments('certificates', queries, LIST_LIMIT);
    return records
      .map(sanitizeCertificate)
      .filter((record) => canReadCertificate(actor, record, null));
  }

  const studentIdFilter = text(payload.studentId, 255);

  if (actor.role === 'global_admin') {
    const queries = [];
    if (studentIdFilter) queries.push(queryEqual('studentId', studentIdFilter));
    if (courseId) queries.push(queryEqual('courseId', courseId));
    const records = await listDocuments('certificates', queries, REFERENCE_LIMIT);
    return records.map(sanitizeCertificate);
  }

  if (!actor.institutionId) {
    throw httpError('Your account is not linked to an institution.', 403);
  }
  if (actor.role === 'department_admin' && !actor.departmentId) {
    throw httpError('Your account is not assigned to a department.', 403);
  }

  // Resolve student profiles in the caller's institution. Only certificates
  // owned by those verified student profiles can be considered, and each is
  // then re-checked against the pure policy.
  const profileQueries = [
    queryEqual('institutionId', actor.institutionId),
    queryEqual('role', 'student'),
  ];
  if (actor.role === 'department_admin') {
    profileQueries.push(queryEqual('departmentId', actor.departmentId));
  }
  const students = await listDocuments('profiles', profileQueries, REFERENCE_LIMIT);
  const studentById = new Map(students.map((student) => [student.userId, student]));
  if (studentIdFilter && !studentById.has(studentIdFilter)) {
    return [];
  }
  const visibleStudentIds = studentIdFilter
    ? [studentIdFilter]
    : [...studentById.keys()];
  if (visibleStudentIds.length === 0) return [];

  let instructorCourseIds = [];
  if (actor.role === 'instructor' || actor.role === 'teacher') {
    const taughtAssignments = await listDocuments(
      'assignments',
      [queryEqual('institutionId', actor.institutionId), queryEqual('instructorId', actor.userId)],
      REFERENCE_LIMIT
    );
    instructorCourseIds = [
      ...new Set(taughtAssignments.map((assignment) => assignment.courseId).filter(Boolean)),
    ];
  }

  const certificateQueries = [queryEqual('studentId', visibleStudentIds)];
  if (courseId) certificateQueries.push(queryEqual('courseId', courseId));
  const records = await listDocuments('certificates', certificateQueries, REFERENCE_LIMIT);

  return records
    .map(sanitizeCertificate)
    .filter((record) =>
      canReadCertificate(
        actor,
        record,
        studentById.get(record.studentId),
        instructorCourseIds
      )
    );
}

async function claimCertificate(actor, rawPayload) {
  assertEducationRole(actor);
  if (actor.role !== 'student') {
    throw httpError('Only students can claim certificates.', 403);
  }
  const payload = assertAllowedPayloadFields(rawPayload, ['courseId']);
  const courseId = text(payload.courseId, 255);
  if (!courseId) throw httpError('courseId is required.', 400);
  if (!actor.institutionId) {
    throw httpError('Your account is not linked to an institution.', 403);
  }

  const course = await getCourseOrThrow(courseId);
  const courseInstitutionId = await resolveCourseInstitutionId(course);
  if (courseInstitutionId && courseInstitutionId !== actor.institutionId) {
    throw httpError('Course belongs to a different institution.', 403);
  }

  const existing = await listDocuments(
    'certificates',
    [
      queryEqual('studentId', actor.userId),
      queryEqual('courseId', course.$id),
    ],
    1
  );
  if (existing[0]) return sanitizeCertificate(existing[0]);

  const created = await appwriteRequest(
    `/databases/${databaseId}/collections/certificates/documents`,
    {
      method: 'POST',
      body: JSON.stringify({
        documentId: 'unique()',
        data: {
          studentId: actor.userId,
          studentName: text(actor.fullName, 255) || text(actor.email, 255) || 'Student',
          courseId: course.$id,
          courseName: text(course.title, 255) || course.$id,
          issueDate: new Date().toISOString(),
          certificateUrl: '',
        },
        permissions: [`read("user:${actor.userId}")`],
      }),
    }
  );
  return sanitizeCertificate(created);
}

async function getCertificate(actor, rawPayload) {
  assertEducationRole(actor);
  const payload = assertAllowedPayloadFields(rawPayload, ['certificateId']);
  const certificateId = text(payload.certificateId, 255);
  if (!certificateId) throw httpError('certificateId is required.', 400);

  const certificate = sanitizeCertificate(
    await getDocument('certificates', certificateId, 'Certificate not found.')
  );
  if (actor.role === 'global_admin') {
    return certificate;
  }
  if (actor.role === 'student') {
    // A student may only ever read their own certificate.
    if (certificate.studentId === actor.userId) return certificate;
    throw httpError('You are not authorized to access this certificate.', 403);
  }

  const studentProfile = certificate.studentId
    ? await findProfileByUserId(certificate.studentId)
    : null;
  let instructorCourseIds = [];
  if ((actor.role === 'instructor' || actor.role === 'teacher') && actor.institutionId) {
    const taughtAssignments = await listDocuments(
      'assignments',
      [queryEqual('institutionId', actor.institutionId), queryEqual('instructorId', actor.userId)],
      REFERENCE_LIMIT
    ).catch(() => []);
    instructorCourseIds = [
      ...new Set(taughtAssignments.map((assignment) => assignment.courseId).filter(Boolean)),
    ];
  }

  if (!canReadCertificate(actor, certificate, studentProfile, instructorCourseIds)) {
    throw httpError('You are not authorized to access this certificate.', 403);
  }
  return certificate;
}

// ---------------------------------------------------------------------------
// Entrypoint
// ---------------------------------------------------------------------------

export default async function ({ req, res, log, error }) {
  if (req.method !== 'POST') {
    return res.json({ error: 'Method not allowed. Use POST.' }, 405);
  }

  const rawBody =
    typeof req.body === 'string' ? req.body : req.body ? JSON.stringify(req.body) : '';
  if (Buffer.byteLength(rawBody, 'utf8') > MAX_PAYLOAD_BYTES) {
    return res.json({ error: 'Request payload too large.' }, 413);
  }

  let body;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  } catch {
    return res.json({ error: 'Invalid JSON payload.' }, 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.json({ error: 'Invalid request payload.' }, 400);
  }

  const action = typeof body.action === 'string' ? body.action.trim() : '';
  if (!action) {
    return res.json({ error: 'An action is required.' }, 400);
  }

  const actorId = await verifyCaller(req.headers, body.jwt);
  if (!actorId) {
    return res.json({ error: 'Authentication required or session expired.' }, 401);
  }

  try {
    if (!projectId || !apiKey) {
      throw httpError('Education service is not configured.', 500);
    }

    const actorProfile = await findProfileByUserId(actorId);
    if (!actorProfile) {
      return res.json({ error: 'Caller profile not found.' }, 403);
    }
    if (actorProfile.userId !== actorId) {
      return res.json({ error: 'Caller profile could not be verified.' }, 403);
    }
    if (!isActiveProfile(actorProfile)) {
      return res.json({ error: 'Your account is not active.' }, 403);
    }

    const actor = {
      userId: actorId,
      role: typeof actorProfile.role === 'string' ? actorProfile.role.trim() : '',
      status: actorProfile.status || '',
      institutionId: text(actorProfile.institutionId, 255),
      departmentId: text(actorProfile.departmentId, 255),
      garageId: text(actorProfile.garageId, 255),
      fullName: text(actorProfile.fullName, 255),
      email: text(actorProfile.email, 255),
    };
    if (!ALLOWED_EDUCATION_ROLES.includes(actor.role)) {
      return res.json({ error: 'Your role is not authorized for education actions.' }, 403);
    }

    const payload = body.payload;

    switch (action) {
      case 'list_assignments':
        return res.json({ success: true, data: await listAssignments(actor, payload) });
      case 'get_assignment':
        return res.json({ success: true, data: await getAssignment(actor, payload) });
      case 'create_assignment':
        return res.json({ success: true, data: await createAssignment(actor, payload) });
      case 'update_assignment':
        return res.json({ success: true, data: await updateAssignment(actor, payload) });
      case 'assign_instructor_to_course':
        return res.json({ success: true, data: await assignInstructorToCourse(actor, payload) });
      case 'list_submissions':
        return res.json({ success: true, data: await listSubmissions(actor, payload) });
      case 'get_submission':
        return res.json({ success: true, data: await getSubmission(actor, payload) });
      case 'create_submission':
        return res.json({ success: true, data: await createSubmission(actor, payload) });
      case 'update_submission':
        return res.json({ success: true, data: await updateSubmission(actor, payload) });
      case 'grade_submission':
        return res.json({ success: true, data: await gradeSubmission(actor, payload) });
      case 'list_certificates':
        return res.json({ success: true, data: await listCertificates(actor, payload) });
      case 'get_certificate':
        return res.json({ success: true, data: await getCertificate(actor, payload) });
      case 'claim_certificate':
        return res.json({ success: true, data: await claimCertificate(actor, payload) });
      default:
        return res.json({ error: 'Unsupported education action.' }, 400);
    }
  } catch (err) {
    const status = Number.isInteger(err?.statusCode) && err.statusCode >= 400 && err.statusCode < 500
      ? err.statusCode
      : 500;
    error(`Education action ${action} failed: ${err?.message || 'unknown'}`);
    if (status >= 400 && status < 500 && typeof err?.message === 'string' && err.message) {
      return res.json({ error: err.message }, status);
    }
    return res.json({ error: 'Education action failed.' }, 500);
  }
}
