import { after, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.APPWRITE_ENDPOINT = 'https://appwrite.test/v1';
process.env.APPWRITE_PROJECT_ID = 'test-project';
process.env.APPWRITE_API_KEY = 'test-appwrite-key';
process.env.APPWRITE_DATABASE_ID = 'autofix-ai-db';

const originalFetch = globalThis.fetch;
after(() => {
  globalThis.fetch = originalFetch;
});

const {
  default: handler,
  ALLOWED_EDUCATION_ROLES,
  canReadSubmission,
  canReadCertificate,
  canReadAssignment,
  canModifySubmission,
  canGradeSubmission,
  assertAllowedPayloadFields,
} = await import('../index.js');

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function createHarness() {
  const store = {
    profiles: [
      { $id: 'p-student-1', userId: 'student-1', role: 'student', status: 'active', institutionId: 'inst-A', departmentId: 'dept-A', fullName: 'Student One', email: 's1@example.test' },
      { $id: 'p-student-2', userId: 'student-2', role: 'student', status: 'active', institutionId: 'inst-A', departmentId: 'dept-A', fullName: 'Student Two', email: 's2@example.test' },
      { $id: 'p-student-3', userId: 'student-3', role: 'student', status: 'active', institutionId: 'inst-B', departmentId: 'dept-B', fullName: 'Student Three', email: 's3@example.test' },
      { $id: 'p-student-4', userId: 'student-4', role: 'student', status: 'active', institutionId: 'inst-A', departmentId: 'dept-B', fullName: 'Student Four', email: 's4@example.test' },
      { $id: 'p-instructor-1', userId: 'instructor-1', role: 'instructor', status: 'active', institutionId: 'inst-A', departmentId: 'dept-A', fullName: 'Instructor One', email: 'i1@example.test' },
      { $id: 'p-instructor-2', userId: 'instructor-2', role: 'instructor', status: 'active', institutionId: 'inst-A', departmentId: 'dept-A', fullName: 'Instructor Two', email: 'i2@example.test' },
      { $id: 'p-instructor-3', userId: 'instructor-3', role: 'instructor', status: 'active', institutionId: 'inst-B', departmentId: 'dept-B', fullName: 'Instructor Three', email: 'i3@example.test' },
      { $id: 'p-dept-a', userId: 'dept-admin-1', role: 'department_admin', status: 'active', institutionId: 'inst-A', departmentId: 'dept-A', fullName: 'Dept Admin', email: 'da@example.test' },
      { $id: 'p-dept-empty', userId: 'dept-admin-empty', role: 'department_admin', status: 'active', institutionId: 'inst-A', fullName: 'Dept Admin Empty', email: 'de@example.test' },
      { $id: 'p-tvet-a', userId: 'tvet-admin-1', role: 'tvet_admin', status: 'active', institutionId: 'inst-A', fullName: 'TVET Admin', email: 'ta@example.test' },
      { $id: 'p-garage', userId: 'garage-admin-1', role: 'garage_admin', status: 'active', garageId: 'garage-1', fullName: 'Garage Admin', email: 'ga@example.test' },
      { $id: 'p-mechanic', userId: 'mechanic-1', role: 'mechanic', status: 'active', garageId: 'garage-1', fullName: 'Mechanic', email: 'me@example.test' },
      { $id: 'p-global', userId: 'global-admin-1', role: 'global_admin', status: 'active', fullName: 'Global Admin', email: 'gl@example.test' },
      { $id: 'p-suspended', userId: 'student-suspended', role: 'student', status: 'suspended', institutionId: 'inst-A', departmentId: 'dept-A', fullName: 'Suspended Student', email: 'ss@example.test' },
    ],
    learning_modules: [
      { $id: 'course-1', title: 'Course 1', description: 'Course 1', programId: 'program-A' },
      { $id: 'course-2', title: 'Course 2', description: 'Course 2', programId: 'program-A' },
      { $id: 'course-3', title: 'Course 3', description: 'Course 3', programId: 'program-A' },
      { $id: 'course-4', title: 'Course 4', description: 'Course 4', programId: 'program-A' },
      { $id: 'course-9', title: 'Course 9', description: 'Course 9', programId: 'program-B' },
      { $id: 'course-global', title: 'Global Course', description: 'Global Course' },
    ],
    programs: [
      { $id: 'program-A', name: 'Program A', departmentId: 'dept-A', institutionId: 'inst-A', level: 'beginner' },
      { $id: 'program-B', name: 'Program B', departmentId: 'dept-B', institutionId: 'inst-B', level: 'beginner' },
    ],
    assignments: [
      { $id: 'assignment-a', title: 'Assignment A', courseId: 'course-1', instructorId: 'instructor-1', institutionId: 'inst-A', departmentId: 'dept-A', description: 'A', dueDate: '2027-01-01' },
      { $id: 'assignment-a2', title: 'Assignment A2', courseId: 'course-2', instructorId: 'instructor-1', institutionId: 'inst-A', departmentId: 'dept-A', description: 'A2', dueDate: '2027-01-02' },
      { $id: 'assignment-unassigned', title: 'Assignment Other Instructor', courseId: 'course-3', instructorId: 'instructor-2', institutionId: 'inst-A', departmentId: 'dept-A', description: 'U', dueDate: '2027-01-03' },
      { $id: 'assignment-dept-b', title: 'Assignment Dept B', courseId: 'course-4', instructorId: 'instructor-2', institutionId: 'inst-A', departmentId: 'dept-B', description: 'B', dueDate: '2027-01-04' },
      { $id: 'assignment-other-inst', title: 'Assignment Other Inst', courseId: 'course-9', instructorId: 'instructor-3', institutionId: 'inst-B', departmentId: 'dept-B', description: 'X', dueDate: '2027-01-05' },
    ],
    submissions: [
      { $id: 'sub-1', assignmentId: 'assignment-a', institutionId: 'inst-A', studentId: 'student-1', studentName: 'Student One', content: 'my pending work', status: 'pending', submittedAt: '2026-12-01T00:00:00.000Z' },
      { $id: 'sub-2', assignmentId: 'assignment-a', institutionId: 'inst-A', studentId: 'student-2', studentName: 'Student Two', content: 'other student work', status: 'pending', submittedAt: '2026-12-01T01:00:00.000Z' },
      { $id: 'sub-graded', assignmentId: 'assignment-a', institutionId: 'inst-A', studentId: 'student-1', studentName: 'Student One', content: 'graded work', status: 'graded', grade: 'A', feedback: 'Good', submittedAt: '2026-11-01T00:00:00.000Z' },
      { $id: 'sub-3', assignmentId: 'assignment-unassigned', institutionId: 'inst-A', studentId: 'student-1', studentName: 'Student One', content: 'unassigned to instructor 1', status: 'pending', submittedAt: '2026-12-02T00:00:00.000Z' },
      { $id: 'sub-4', assignmentId: 'assignment-dept-b', institutionId: 'inst-A', studentId: 'student-4', studentName: 'Student Four', content: 'dept b work', status: 'pending', submittedAt: '2026-12-03T00:00:00.000Z' },
      { $id: 'sub-5', assignmentId: 'assignment-other-inst', institutionId: 'inst-B', studentId: 'student-3', studentName: 'Student Three', content: 'inst b work', status: 'pending', submittedAt: '2026-12-04T00:00:00.000Z' },
    ],
    certificates: [
      { $id: 'cert-1', studentId: 'student-1', studentName: 'Student One', courseId: 'course-1', courseName: 'Course 1', issueDate: '2026-10-01' },
      { $id: 'cert-2', studentId: 'student-2', studentName: 'Student Two', courseId: 'course-1', courseName: 'Course 1', issueDate: '2026-10-02' },
      { $id: 'cert-3', studentId: 'student-2', studentName: 'Student Two', courseId: 'course-3', courseName: 'Course 3', issueDate: '2026-10-03' },
      { $id: 'cert-4', studentId: 'student-4', studentName: 'Student Four', courseId: 'course-3', courseName: 'Course 3', issueDate: '2026-10-04' },
      { $id: 'cert-5', studentId: 'student-4', studentName: 'Student Four', courseId: 'course-2', courseName: 'Course 2', issueDate: '2026-10-05' },
      { $id: 'cert-6', studentId: 'student-3', studentName: 'Student Three', courseId: 'course-9', courseName: 'Course 9', issueDate: '2026-10-06' },
    ],
  };

  const writes = { creates: [], patches: [], collectionReads: [], directGets: [] };
  const tokens = {
    'jwt-student-1': 'student-1',
    'jwt-student-2': 'student-2',
    'jwt-student-3': 'student-3',
    'jwt-student-4': 'student-4',
    'jwt-student-suspended': 'student-suspended',
    'jwt-instructor-1': 'instructor-1',
    'jwt-instructor-2': 'instructor-2',
    'jwt-instructor-3': 'instructor-3',
    'jwt-dept-a': 'dept-admin-1',
    'jwt-dept-empty': 'dept-admin-empty',
    'jwt-tvet-a': 'tvet-admin-1',
    'jwt-garage': 'garage-admin-1',
    'jwt-mechanic': 'mechanic-1',
    'jwt-global': 'global-admin-1',
  };

  function parseQueries(url) {
    return url.searchParams.getAll('queries[]').map((raw) => JSON.parse(raw));
  }

  function matches(doc, queries) {
    return queries.every((query) => {
      if (!query || query.method !== 'equal') return false;
      const expected = (query.values || []).map(String);
      return expected.includes(String(doc[query.attribute] ?? ''));
    });
  }

  function collection(name) {
    return store[name];
  }

  const fetchMock = async (input, options = {}) => {
    const address = String(input);
    const url = new URL(address);
    const path = url.pathname;
    const method = (options.method || 'GET').toUpperCase();
    const body = options.body ? JSON.parse(options.body) : null;

    if (path === '/v1/account' && method === 'GET') {
      const jwt = options.headers?.['X-Appwrite-JWT'];
      if (jwt === 'expired-jwt') return jsonResponse({ message: 'JWT expired' }, 401);
      const userId = tokens[jwt];
      if (!userId) return jsonResponse({ message: 'Invalid JWT' }, 401);
      return jsonResponse({ $id: userId, email: `${userId}@example.test` });
    }

    const collectionMatch = path.match(
      /^\/v1\/databases\/[^/]+\/collections\/([^/]+)\/documents(?:\/(.+))?$/
    );
    if (!collectionMatch) {
      throw new Error(`Unexpected Appwrite path in education test: ${method} ${path}`);
    }
    const collectionName = collectionMatch[1];
    const documentId = collectionMatch[2] ? decodeURIComponent(collectionMatch[2]) : null;
    const documents = collection(collectionName);
    if (!documents) {
      throw new Error(`Unknown collection in education test: ${collectionName}`);
    }

    if (documentId) {
      if (method === 'GET') {
        writes.directGets.push(`${collectionName}/${documentId}`);
        const found = documents.find((doc) => doc.$id === documentId);
        if (!found) return jsonResponse({ message: 'Document not found' }, 404);
        return jsonResponse(found);
      }
      if (method === 'PATCH') {
        const found = documents.find((doc) => doc.$id === documentId);
        if (!found) return jsonResponse({ message: 'Document not found' }, 404);
        const data = body?.data || {};
        Object.assign(found, data);
        writes.patches.push({ collectionName, documentId, data, permissions: body?.permissions });
        return jsonResponse(found);
      }
      throw new Error(`Unsupported method ${method} for education test document`);
    }

    if (method === 'GET') {
      writes.collectionReads.push({ collectionName, queries: parseQueries(url) });
      const queries = parseQueries(url);
      const limit = Number(url.searchParams.get('limit') || 100);
      return jsonResponse({
        total: documents.filter((doc) => matches(doc, queries)).length,
        documents: documents.filter((doc) => matches(doc, queries)).slice(0, limit),
      });
    }

    if (method === 'POST') {
      const data = body?.data || {};
      const created = { $id: `created-${documents.length + 1}`, ...data };
      documents.push(created);
      writes.creates.push({ collectionName, data, permissions: body?.permissions });
      return jsonResponse(created, 201);
    }

    throw new Error(`Unsupported method ${method} for education test collection`);
  };

  return { store, writes, fetchMock };
}

async function invoke(harness, { token, action, payload, topLevel = {}, omitBody = false }) {
  globalThis.fetch = harness.fetchMock;
  let result;
  let status;
  const headers = token ? { 'x-appwrite-user-jwt': token } : {};
  if (token === 'jwt-in-body') {
    delete headers['x-appwrite-user-jwt'];
  }
  const body = {};
  if (action !== undefined) body.action = action;
  if (payload !== undefined) body.payload = payload;
  if (token === 'jwt-in-body') body.jwt = 'jwt-student-1';
  Object.assign(body, topLevel);

  await handler({
    req: {
      method: 'POST',
      headers,
      body: omitBody ? undefined : JSON.stringify(body),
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

test('education-actions rejects missing, invalid, expired and suspended identities', async () => {
  const harness = createHarness();

  const missing = await invoke(harness, { action: 'list_assignments' });
  assert.equal(missing.status, 401);

  const invalid = await invoke(harness, { token: 'jwt-invalid', action: 'list_assignments' });
  assert.equal(invalid.status, 401);

  const expired = await invoke(harness, { token: 'expired-jwt', action: 'list_assignments' });
  assert.equal(expired.status, 401);

  const suspended = await invoke(harness, {
    token: 'jwt-student-suspended',
    action: 'list_submissions',
  });
  assert.equal(suspended.status, 403);
  assert.match(suspended.result.error, /not active/i);

  assert.equal(harness.writes.collectionReads.length, 1); // only the suspended profile lookup, no education collections
});

test('education-actions never trusts x-appwrite-user-id for authentication', async () => {
  const harness = createHarness();
  globalThis.fetch = harness.fetchMock;
  let status;
  await handler({
    req: {
      method: 'POST',
      headers: {
        'x-appwrite-user-id': 'student-1',
        'x-appwrite-key': 'execution-key',
      },
      body: JSON.stringify({ action: 'list_submissions', payload: {} }),
    },
    res: {
      json(_data, code = 200) {
        status = code;
        return { data: _data, status: code };
      },
    },
    log() {},
    error() {},
  });
  assert.equal(status, 401);
});

test('education-actions returns private submissions only to their owning student', async () => {
  const harness = createHarness();

  const list = await invoke(harness, { token: 'jwt-student-1', action: 'list_submissions', payload: {} });
  assert.equal(list.status, 200);
  assert.deepEqual(
    list.result.data.map((submission) => submission.$id).sort(),
    ['sub-1', 'sub-3', 'sub-graded']
  );
  assert.ok(list.result.data.every((submission) => submission.studentId === 'student-1'));

  const otherStudentFilter = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'list_submissions',
    payload: { studentId: 'student-2' },
  });
  assert.equal(otherStudentFilter.status, 403);

  const readOther = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'get_submission',
    payload: { submissionId: 'sub-2' },
  });
  assert.equal(readOther.status, 403);

  const readOwn = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'get_submission',
    payload: { submissionId: 'sub-1' },
  });
  assert.equal(readOwn.status, 200);
  assert.equal(readOwn.result.data.studentId, 'student-1');
});

test('education-actions blocks cross-student submission updates and ownership tampering', async () => {
  const harness = createHarness();

  const crossUpdate = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'update_submission',
    payload: { submissionId: 'sub-2', content: 'hacked by student 1' },
  });
  assert.equal(crossUpdate.status, 403);
  assert.equal(harness.writes.patches.length, 0);
  assert.equal(harness.store.submissions.find((s) => s.$id === 'sub-2').content, 'other student work');

  const tamperedOwnUpdate = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'update_submission',
    payload: {
      submissionId: 'sub-1',
      content: 'changed',
      studentId: 'student-2',
      institutionId: 'inst-B',
      status: 'graded',
      grade: 'A',
    },
  });
  assert.equal(tamperedOwnUpdate.status, 403);
  assert.equal(harness.writes.patches.length, 0);

  const gradedUpdate = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'update_submission',
    payload: { submissionId: 'sub-graded', content: 'cannot edit graded work' },
  });
  assert.equal(gradedUpdate.status, 403);

  const ownUpdate = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'update_submission',
    payload: { submissionId: 'sub-1', content: 'legitimately updated work' },
  });
  assert.equal(ownUpdate.status, 200);
  assert.equal(harness.store.submissions.find((s) => s.$id === 'sub-1').content, 'legitimately updated work');
  assert.equal(harness.writes.patches.length, 1);
  assert.deepEqual(Object.keys(harness.writes.patches[0].data), ['content']);

  const gradeAttempt = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'grade_submission',
    payload: { submissionId: 'sub-1', grade: 'A+' },
  });
  assert.equal(gradeAttempt.status, 403);
});

test('education-actions creates submissions with server-derived owner, tenant and permissions', async () => {
  const harness = createHarness();

  const forged = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'create_submission',
    payload: {
      assignmentId: 'assignment-a2',
      content: 'answer',
      studentId: 'student-2',
      institutionId: 'inst-B',
      departmentId: 'dept-B',
      status: 'graded',
      grade: 'A',
    },
  });
  assert.equal(forged.status, 403);
  assert.equal(harness.writes.creates.length, 0);

  const crossInstitution = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'create_submission',
    payload: { assignmentId: 'assignment-other-inst', content: 'answer' },
  });
  assert.equal(crossInstitution.status, 403);

  const crossDepartment = await invoke(harness, {
    token: 'jwt-student-2',
    action: 'create_submission',
    payload: { assignmentId: 'assignment-dept-b', content: 'answer' },
  });
  assert.equal(crossDepartment.status, 403);

  const legitimate = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'create_submission',
    payload: { assignmentId: 'assignment-a2', content: '  My verified answer  ' },
    topLevel: { userId: 'student-2', role: 'global_admin' },
  });
  assert.equal(legitimate.status, 200);
  assert.equal(harness.writes.creates.length, 1);
  const create = harness.writes.creates[0];
  assert.equal(create.collectionName, 'submissions');
  assert.equal(create.data.studentId, 'student-1');
  assert.equal(create.data.institutionId, 'inst-A');
  assert.equal(create.data.studentName, 'Student One');
  assert.equal(create.data.content, 'My verified answer');
  assert.equal(create.data.status, 'pending');
  assert.deepEqual(create.permissions, ['read("user:student-1")']);
  assert.deepEqual(legitimate.result.data.studentId, 'student-1');

  const duplicate = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'create_submission',
    payload: { assignmentId: 'assignment-a2', content: 'second accidental answer' },
  });
  assert.equal(duplicate.status, 409);
  assert.match(duplicate.result.error, /already submitted/i);
  assert.equal(harness.writes.creates.length, 1);
});

test('education-actions limits instructors to assigned courses and their own institution', async () => {
  const harness = createHarness();

  const list = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'list_submissions',
    payload: {},
  });
  assert.equal(list.status, 200);
  assert.deepEqual(
    list.result.data.map((submission) => submission.$id).sort(),
    ['sub-1', 'sub-2', 'sub-graded']
  );

  const unassignedCourse = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'get_submission',
    payload: { submissionId: 'sub-3' },
  });
  assert.equal(unassignedCourse.status, 403);

  const crossInstitution = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'get_submission',
    payload: { submissionId: 'sub-5' },
  });
  assert.equal(crossInstitution.status, 403);

  const gradeUnassigned = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'grade_submission',
    payload: { submissionId: 'sub-3', grade: 'A' },
  });
  assert.equal(gradeUnassigned.status, 403);
  assert.equal(harness.writes.patches.length, 0);

  const tamperedGrade = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'grade_submission',
    payload: { submissionId: 'sub-1', grade: 'A', institutionId: 'inst-B' },
  });
  assert.equal(tamperedGrade.status, 403);
  assert.equal(harness.writes.patches.length, 0);

  const validGrade = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'grade_submission',
    payload: { submissionId: 'sub-1', grade: 95, feedback: 'Well done' },
  });
  assert.equal(validGrade.status, 200);
  assert.equal(validGrade.result.data.grade, '95');
  assert.equal(validGrade.result.data.status, 'graded');
  assert.equal(harness.store.submissions.find((s) => s.$id === 'sub-1').feedback, 'Well done');

  const assignments = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'list_assignments',
    payload: {},
  });
  assert.equal(assignments.status, 200);
  assert.deepEqual(
    assignments.result.data.map((assignment) => assignment.$id).sort(),
    ['assignment-a', 'assignment-a2']
  );
  assert.ok(assignments.result.data.every((a) => a.instructorId === 'instructor-1'));
});

test('education-actions keeps certificates private and scopes staff certificate access', async () => {
  const harness = createHarness();

  const studentList = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'list_certificates',
    payload: {},
  });
  assert.equal(studentList.status, 200);
  assert.deepEqual(studentList.result.data.map((cert) => cert.$id), ['cert-1']);

  const studentReadOther = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'get_certificate',
    payload: { certificateId: 'cert-2' },
  });
  assert.equal(studentReadOther.status, 403);

  const studentReadOwn = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'get_certificate',
    payload: { certificateId: 'cert-1' },
  });
  assert.equal(studentReadOwn.status, 200);
  assert.equal(studentReadOwn.result.data.studentId, 'student-1');

  const studentFilterOther = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'list_certificates',
    payload: { studentId: 'student-2' },
  });
  assert.equal(studentFilterOther.status, 403);

  const instructorList = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'list_certificates',
    payload: {},
  });
  assert.equal(instructorList.status, 200);
  const instructorIds = instructorList.result.data.map((cert) => cert.$id).sort();
  // cert-4 belongs to a dept-B student in a course instructor-1 does not teach -> denied
  assert.ok(!instructorIds.includes('cert-4'));
  // cert-5 belongs to a dept-B student but in course-2 taught by instructor-1 -> allowed
  assert.ok(instructorIds.includes('cert-5'));
  assert.ok(instructorIds.includes('cert-1'));
  assert.ok(instructorIds.includes('cert-2'));

  const instructorCrossInstitution = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'get_certificate',
    payload: { certificateId: 'cert-6' },
  });
  assert.equal(instructorCrossInstitution.status, 403);

  const instructorOtherDeptCourse = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'get_certificate',
    payload: { certificateId: 'cert-4' },
  });
  assert.equal(instructorOtherDeptCourse.status, 403);

  const instructorTaughtCourse = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'get_certificate',
    payload: { certificateId: 'cert-5' },
  });
  assert.equal(instructorTaughtCourse.status, 200);
});

test('education-actions scopes department admins to their department and blocks missing scope', async () => {
  const harness = createHarness();

  const assignments = await invoke(harness, {
    token: 'jwt-dept-a',
    action: 'list_assignments',
    payload: {},
  });
  assert.equal(assignments.status, 200);
  assert.deepEqual(
    assignments.result.data.map((assignment) => assignment.$id).sort(),
    ['assignment-a', 'assignment-a2', 'assignment-unassigned']
  );
  assert.ok(assignments.result.data.every((a) => a.departmentId === 'dept-A'));

  const submissions = await invoke(harness, {
    token: 'jwt-dept-a',
    action: 'list_submissions',
    payload: {},
  });
  assert.equal(submissions.status, 200);
  const submissionIds = submissions.result.data.map((s) => s.$id);
  assert.ok(submissionIds.includes('sub-1'));
  assert.ok(submissionIds.includes('sub-2'));
  assert.ok(submissionIds.includes('sub-3'));
  assert.ok(!submissionIds.includes('sub-4'));
  assert.ok(!submissionIds.includes('sub-5'));

  const crossDept = await invoke(harness, {
    token: 'jwt-dept-a',
    action: 'get_submission',
    payload: { submissionId: 'sub-4' },
  });
  assert.equal(crossDept.status, 403);

  const certificates = await invoke(harness, {
    token: 'jwt-dept-a',
    action: 'list_certificates',
    payload: {},
  });
  assert.equal(certificates.status, 200);
  assert.deepEqual(
    certificates.result.data.map((cert) => cert.$id).sort(),
    ['cert-1', 'cert-2', 'cert-3']
  );

  const missingScope = await invoke(harness, {
    token: 'jwt-dept-empty',
    action: 'list_submissions',
    payload: {},
  });
  assert.equal(missingScope.status, 403);
});

test('education-actions scopes TVET admins to their institution', async () => {
  const harness = createHarness();

  const submissions = await invoke(harness, {
    token: 'jwt-tvet-a',
    action: 'list_submissions',
    payload: {},
  });
  assert.equal(submissions.status, 200);
  const ids = submissions.result.data.map((s) => s.$id);
  for (const id of ['sub-1', 'sub-2', 'sub-3', 'sub-4', 'sub-graded']) {
    assert.ok(ids.includes(id), `expected ${id}`);
  }
  assert.ok(!ids.includes('sub-5'));

  const crossInstitution = await invoke(harness, {
    token: 'jwt-tvet-a',
    action: 'get_submission',
    payload: { submissionId: 'sub-5' },
  });
  assert.equal(crossInstitution.status, 403);

  const certificates = await invoke(harness, {
    token: 'jwt-tvet-a',
    action: 'list_certificates',
    payload: {},
  });
  assert.equal(certificates.status, 200);
  const certIds = certificates.result.data.map((cert) => cert.$id);
  for (const id of ['cert-1', 'cert-2', 'cert-3', 'cert-4', 'cert-5']) {
    assert.ok(certIds.includes(id), `expected ${id}`);
  }
  assert.ok(!certIds.includes('cert-6'));

  const crossInstCert = await invoke(harness, {
    token: 'jwt-tvet-a',
    action: 'get_certificate',
    payload: { certificateId: 'cert-6' },
  });
  assert.equal(crossInstCert.status, 403);
});

test('education-actions denies garage and mechanic roles every education action', async () => {
  const harness = createHarness();
  const actions = [
    ['list_assignments', {}],
    ['list_submissions', {}],
    ['list_certificates', {}],
    ['create_submission', { assignmentId: 'assignment-a', content: 'x' }],
    ['grade_submission', { submissionId: 'sub-1', grade: 'A' }],
  ];

  for (const token of ['jwt-garage', 'jwt-mechanic']) {
    for (const [action, payload] of actions) {
      const response = await invoke(harness, { token, action, payload });
      assert.equal(response.status, 403, `${token} ${action}`);
    }
  }
  assert.equal(harness.writes.creates.length, 0);
  assert.equal(harness.writes.patches.length, 0);
});

test('education-actions rejects role escalation and impersonation payload fields', async () => {
  const harness = createHarness();

  for (const payload of [
    { role: 'global_admin' },
    { actorId: 'instructor-1' },
    { userId: 'student-2' },
    { garageId: 'garage-1' },
  ]) {
    const response = await invoke(harness, {
      token: 'jwt-student-1',
      action: 'list_assignments',
      payload,
    });
    assert.equal(response.status, 403, JSON.stringify(payload));
  }

  const instructorCreate = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'create_submission',
    payload: { assignmentId: 'assignment-a', content: 'x' },
  });
  assert.equal(instructorCreate.status, 403);

  const bodyJwt = await invoke(harness, {
    token: 'jwt-in-body',
    action: 'list_submissions',
    payload: {},
  });
  assert.equal(bodyJwt.status, 200);
  assert.ok(bodyJwt.result.data.every((submission) => submission.studentId === 'student-1'));
});

test('education-actions global admin can read across institutions while retaining filters', async () => {
  const harness = createHarness();

  const all = await invoke(harness, {
    token: 'jwt-global',
    action: 'list_submissions',
    payload: {},
  });
  assert.equal(all.status, 200);
  assert.equal(all.result.data.length, 6);

  const filtered = await invoke(harness, {
    token: 'jwt-global',
    action: 'list_submissions',
    payload: { institutionId: 'inst-B' },
  });
  assert.equal(filtered.status, 200);
  assert.deepEqual(filtered.result.data.map((s) => s.$id), ['sub-5']);

  const getOtherInst = await invoke(harness, {
    token: 'jwt-global',
    action: 'get_submission',
    payload: { submissionId: 'sub-5' },
  });
  assert.equal(getOtherInst.status, 200);

  const allCerts = await invoke(harness, {
    token: 'jwt-global',
    action: 'list_certificates',
    payload: {},
  });
  assert.equal(allCerts.status, 200);
  assert.equal(allCerts.result.data.length, 6);
});

test('education-actions scopes assignment reads, updates, creation and instructor assignment', async () => {
  const harness = createHarness();

  const studentRead = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'get_assignment',
    payload: { assignmentId: 'assignment-a' },
  });
  assert.equal(studentRead.status, 200);
  assert.equal(studentRead.result.data.$id, 'assignment-a');

  const studentCrossDept = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'get_assignment',
    payload: { assignmentId: 'assignment-dept-b' },
  });
  assert.equal(studentCrossDept.status, 403);

  const studentCrossInst = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'get_assignment',
    payload: { assignmentId: 'assignment-other-inst' },
  });
  assert.equal(studentCrossInst.status, 403);

  const instructorUnassigned = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'get_assignment',
    payload: { assignmentId: 'assignment-unassigned' },
  });
  assert.equal(instructorUnassigned.status, 403);

  const nonInstructorCreate = await invoke(harness, {
    token: 'jwt-dept-a',
    action: 'create_assignment',
    payload: { title: 'Nope', description: 'Nope', courseId: 'course-1', dueDate: '2027-02-01' },
  });
  assert.equal(nonInstructorCreate.status, 403);

  const tamperedCreate = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'create_assignment',
    payload: {
      title: 'Tampered',
      description: 'Tampered',
      courseId: 'course-1',
      dueDate: '2027-02-01',
      instructorId: 'instructor-2',
      institutionId: 'inst-B',
    },
  });
  assert.equal(tamperedCreate.status, 403);
  assert.equal(harness.writes.creates.length, 0);

  const unassignedCourse = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'create_assignment',
    payload: { title: 'Unassigned', description: 'No', courseId: 'course-3', dueDate: '2027-02-01' },
  });
  assert.equal(unassignedCourse.status, 403);
  assert.match(unassignedCourse.result.error, /not assigned/i);

  const crossInstCourse = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'create_assignment',
    payload: { title: 'Cross', description: 'No', courseId: 'course-9', dueDate: '2027-02-01' },
  });
  assert.equal(crossInstCourse.status, 403);

  const created = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'create_assignment',
    payload: {
      title: '  New Assignment  ',
      description: '  Read chapter 1  ',
      courseId: 'course-1',
      dueDate: '2027-02-01',
      userId: 'instructor-2',
      role: 'dept_admin',
    },
  });
  assert.equal(created.status, 403);
  assert.equal(harness.writes.creates.length, 0);

  const validCreated = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'create_assignment',
    payload: {
      title: '  New Assignment  ',
      description: '  Read chapter 1  ',
      courseId: 'course-1',
      dueDate: '2027-02-01',
    },
  });
  assert.equal(validCreated.status, 200);
  assert.equal(harness.writes.creates.length, 1);
  const assignmentCreate = harness.writes.creates[0];
  assert.equal(assignmentCreate.collectionName, 'assignments');
  assert.equal(assignmentCreate.data.title, 'New Assignment');
  assert.equal(assignmentCreate.data.description, 'Read chapter 1');
  assert.equal(assignmentCreate.data.instructorId, 'instructor-1');
  assert.equal(assignmentCreate.data.institutionId, 'inst-A');
  assert.equal(assignmentCreate.data.courseId, 'course-1');
  assert.deepEqual(assignmentCreate.permissions, ['read("user:instructor-1")']);

  const updateOther = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'update_assignment',
    payload: { assignmentId: 'assignment-unassigned', title: 'Changed' },
  });
  assert.equal(updateOther.status, 403);
  assert.equal(harness.writes.patches.length, 0);

  const updateTampered = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'update_assignment',
    payload: { assignmentId: 'assignment-a', title: 'Changed', instructorId: 'instructor-2' },
  });
  assert.equal(updateTampered.status, 403);
  assert.equal(harness.writes.patches.length, 0);

  const validUpdate = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'update_assignment',
    payload: { assignmentId: 'assignment-a', title: 'Updated title', description: 'Updated desc' },
  });
  assert.equal(validUpdate.status, 200);
  assert.equal(harness.writes.patches.length, 1);
  assert.deepEqual(Object.keys(harness.writes.patches[0].data).sort(), ['description', 'title']);
  assert.equal(harness.store.assignments.find((a) => a.$id === 'assignment-a').instructorId, 'instructor-1');

  const nonTvetAssign = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'assign_instructor_to_course',
    payload: { instructorId: 'instructor-2', courseId: 'course-3' },
  });
  assert.equal(nonTvetAssign.status, 403);

  const crossInstructor = await invoke(harness, {
    token: 'jwt-tvet-a',
    action: 'assign_instructor_to_course',
    payload: { instructorId: 'instructor-3', courseId: 'course-3' },
  });
  assert.equal(crossInstructor.status, 403);

  const assignStudent = await invoke(harness, {
    token: 'jwt-tvet-a',
    action: 'assign_instructor_to_course',
    payload: { instructorId: 'student-1', courseId: 'course-3' },
  });
  assert.equal(assignStudent.status, 403);

  const assignCrossCourse = await invoke(harness, {
    token: 'jwt-tvet-a',
    action: 'assign_instructor_to_course',
    payload: { instructorId: 'instructor-1', courseId: 'course-9' },
  });
  assert.equal(assignCrossCourse.status, 403);

  const assignTampered = await invoke(harness, {
    token: 'jwt-tvet-a',
    action: 'assign_instructor_to_course',
    payload: { instructorId: 'instructor-1', courseId: 'course-3', institutionId: 'inst-B' },
  });
  assert.equal(assignTampered.status, 403);

  const assignValid = await invoke(harness, {
    token: 'jwt-tvet-a',
    action: 'assign_instructor_to_course',
    payload: { instructorId: 'instructor-1', courseId: 'course-3' },
  });
  assert.equal(assignValid.status, 200);
  assert.equal(harness.writes.creates.length, 2);
  const assignCreate = harness.writes.creates[1];
  assert.equal(assignCreate.collectionName, 'assignments');
  assert.equal(assignCreate.data.title, 'Instructor Assignment');
  assert.equal(assignCreate.data.instructorId, 'instructor-1');
  assert.equal(assignCreate.data.courseId, 'course-3');
  assert.equal(assignCreate.data.institutionId, 'inst-A');
  assert.deepEqual(assignCreate.permissions, ['read("user:instructor-1")']);

  const assignAgain = await invoke(harness, {
    token: 'jwt-tvet-a',
    action: 'assign_instructor_to_course',
    payload: { instructorId: 'instructor-1', courseId: 'course-3' },
  });
  assert.equal(assignAgain.status, 200);
  assert.equal(harness.writes.creates.length, 2);
});

test('education-actions claims certificates only as the verified student with private permissions', async () => {
  const harness = createHarness();

  const existing = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'claim_certificate',
    payload: { courseId: 'course-1' },
  });
  assert.equal(existing.status, 200);
  assert.equal(existing.result.data.$id, 'cert-1');
  assert.equal(harness.writes.creates.length, 0);

  const tampered = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'claim_certificate',
    payload: {
      courseId: 'course-2',
      studentId: 'student-2',
      studentName: 'Other',
      institutionId: 'inst-B',
    },
  });
  assert.equal(tampered.status, 403);
  assert.equal(harness.writes.creates.length, 0);

  const crossInstitution = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'claim_certificate',
    payload: { courseId: 'course-9' },
  });
  assert.equal(crossInstitution.status, 403);
  assert.equal(harness.writes.creates.length, 0);

  const staffClaim = await invoke(harness, {
    token: 'jwt-instructor-1',
    action: 'claim_certificate',
    payload: { courseId: 'course-2' },
  });
  assert.equal(staffClaim.status, 403);

  const claimed = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'claim_certificate',
    payload: { courseId: 'course-2' },
  });
  assert.equal(claimed.status, 200);
  assert.equal(harness.writes.creates.length, 1);
  const create = harness.writes.creates[0];
  assert.equal(create.collectionName, 'certificates');
  assert.equal(create.data.studentId, 'student-1');
  assert.equal(create.data.studentName, 'Student One');
  assert.equal(create.data.courseId, 'course-2');
  assert.equal(create.data.courseName, 'Course 2');
  assert.deepEqual(create.permissions, ['read("user:student-1")']);

  const claimedAgain = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'claim_certificate',
    payload: { courseId: 'course-2' },
  });
  assert.equal(claimedAgain.status, 200);
  assert.equal(harness.writes.creates.length, 1);

  const globalCourseClaim = await invoke(harness, {
    token: 'jwt-student-1',
    action: 'claim_certificate',
    payload: { courseId: 'course-global' },
  });
  assert.equal(globalCourseClaim.status, 200);
  assert.equal(globalCourseClaim.result.data.courseName, 'Global Course');
  assert.equal(harness.writes.creates.length, 2);
});

test('education-actions pure policy helpers deny by default on ambiguous ownership', () => {
  const student = { userId: 's1', role: 'student', institutionId: 'inst-A', departmentId: 'dept-A' };
  const instructor = { userId: 'i1', role: 'instructor', institutionId: 'inst-A', departmentId: 'dept-A' };
  const deptAdmin = { userId: 'd1', role: 'department_admin', institutionId: 'inst-A', departmentId: 'dept-A' };
  const tvetAdmin = { userId: 't1', role: 'tvet_admin', institutionId: 'inst-A' };
  const globalAdmin = { userId: 'g1', role: 'global_admin' };
  const garageAdmin = { userId: 'ga1', role: 'garage_admin', garageId: 'garage-1' };

  const assignment = {
    $id: 'a1',
    instructorId: 'i1',
    institutionId: 'inst-A',
    departmentId: 'dept-A',
    courseId: 'course-1',
  };
  const submission = {
    $id: 'sub',
    studentId: 's1',
    institutionId: 'inst-A',
    assignmentId: 'a1',
    status: 'pending',
  };

  assert.equal(canReadSubmission(student, submission, assignment), true);
  assert.equal(canReadSubmission({ ...student, userId: 's2' }, submission, assignment), false);
  assert.equal(canReadSubmission(instructor, submission, assignment), true);
  assert.equal(canReadSubmission({ ...instructor, userId: 'i2' }, submission, assignment), false);
  assert.equal(canReadSubmission(instructor, { ...submission, institutionId: 'inst-B' }, assignment), false);
  assert.equal(canReadSubmission(deptAdmin, submission, { ...assignment, departmentId: 'dept-B' }), false);
  assert.equal(canReadSubmission(tvetAdmin, submission, assignment), true);
  assert.equal(canReadSubmission({ ...tvetAdmin, institutionId: 'inst-B' }, submission, assignment), false);
  assert.equal(canReadSubmission(globalAdmin, submission, assignment), true);
  assert.equal(canReadSubmission(garageAdmin, submission, assignment), false);
  assert.equal(canReadSubmission(instructor, submission, null), false);

  assert.equal(canModifySubmission(student, submission), true);
  assert.equal(canModifySubmission(student, { ...submission, status: 'graded' }), false);
  assert.equal(canModifySubmission({ ...student, userId: 's2' }, submission), false);
  assert.equal(canModifySubmission(instructor, submission), false);

  assert.equal(canGradeSubmission(instructor, submission, assignment), true);
  assert.equal(canGradeSubmission(student, submission, assignment), false);

  assert.equal(canReadAssignment(student, assignment), true);
  assert.equal(canReadAssignment(student, { ...assignment, departmentId: 'dept-B' }), false);
  assert.equal(canReadAssignment(student, { ...assignment, institutionId: 'inst-B' }), false);
  assert.equal(canReadAssignment(instructor, assignment), true);
  assert.equal(canReadAssignment({ ...instructor, userId: 'i2' }, assignment), false);
  assert.equal(canReadAssignment(deptAdmin, assignment), true);
  assert.equal(canReadAssignment(garageAdmin, assignment), false);

  const studentProfile = { userId: 's1', role: 'student', institutionId: 'inst-A', departmentId: 'dept-A' };
  const certificate = { studentId: 's1', courseId: 'course-1' };
  assert.equal(canReadCertificate(student, certificate, studentProfile), true);
  assert.equal(canReadCertificate({ ...student, userId: 's2' }, certificate, studentProfile), false);
  assert.equal(canReadCertificate(instructor, certificate, studentProfile), true);
  assert.equal(canReadCertificate(instructor, certificate, null), false);
  assert.equal(canReadCertificate(instructor, { ...certificate, courseId: 'course-9' }, { ...studentProfile, departmentId: 'dept-B' }, ['course-1']), false);
  assert.equal(canReadCertificate(instructor, { ...certificate, courseId: 'course-1' }, { ...studentProfile, departmentId: 'dept-B' }, ['course-1']), true);
  assert.equal(canReadCertificate({ ...instructor, institutionId: 'inst-B' }, certificate, studentProfile), false);

  assert.throws(
    () => assertAllowedPayloadFields({ studentId: 's2' }, ['assignmentId', 'content']),
    (error) => error?.statusCode === 403
  );
  assert.deepEqual(
    assertAllowedPayloadFields({ assignmentId: 'a1', content: 'x' }, ['assignmentId', 'content']),
    { assignmentId: 'a1', content: 'x' }
  );
  assert.ok(ALLOWED_EDUCATION_ROLES.includes('global_admin'));
  assert.ok(ALLOWED_EDUCATION_ROLES.includes('garage_admin'));
});
