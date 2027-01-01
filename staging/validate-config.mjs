#!/usr/bin/env node
/**
 * Local-only Phase 2.4 staging validator.
 *
 * This script never contacts Appwrite, Gemini, or any remote endpoint. It
 * validates local example env files, the TablesDB staging blueprint, synthetic
 * fixture manifest, security test plan, and staging fail-closed function guards.
 *
 * Usage: node staging/validate-config.mjs [--skip-function-imports]
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = join(scriptDir, '..');
const skipFunctionImports = process.argv.includes('--skip-function-imports');

const failures = [];
const checks = [];
function check(condition, label, detail = '') {
  if (condition) {
    checks.push(label);
  } else {
    failures.push(detail ? `${label}: ${detail}` : label);
  }
}

function readEnvExample(relativePath) {
  const text = readFileSync(join(root, relativePath), 'utf8');
  const values = new Map();
  const duplicates = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const index = line.indexOf('=');
    if (index <= 0) continue;
    const key = line.slice(0, index).trim();
    const value = line.slice(index + 1).trim();
    if (values.has(key)) duplicates.push(key);
    values.set(key, value);
  }
  return { values, duplicates };
}

function isPlaceholder(value) {
  return /your-|placeholder|change-me|<[^>]+>/i.test(value);
}

// 1. Frontend staging env example
const frontendRequired = [
  'VITE_APP_ENV',
  'VITE_STAGING_APPWRITE_ENDPOINT',
  'VITE_STAGING_APPWRITE_PROJECT_ID',
  'VITE_STAGING_APPWRITE_DATABASE_ID',
  'VITE_STAGING_APPWRITE_DIAGNOSTIC_FUNCTION_ID',
  'VITE_STAGING_APPWRITE_ADMIN_FUNCTION_ID',
  'VITE_STAGING_APPWRITE_CHAT_FUNCTION_ID',
  'VITE_STAGING_APPWRITE_EDUCATION_FUNCTION_ID',
  'VITE_STAGING_APPWRITE_DEPARTMENT_FUNCTION_ID',
  'VITE_STAGING_APPWRITE_PDF_EXTRACT_FUNCTION_ID',
];
const frontend = readEnvExample('web-app/.env.staging.example');
check(frontend.duplicates.length === 0, 'frontend env example has no duplicate keys', frontend.duplicates.join(', '));
check(frontend.values.get('VITE_APP_ENV') === 'staging', 'frontend staging example sets VITE_APP_ENV=staging');
for (const key of frontendRequired) {
  check(Boolean(frontend.values.get(key)), `frontend staging example defines ${key}`);
}
const frontendKeys = [...frontend.values.keys()];
const frontendLegacyKeys = frontendKeys.filter(
  (key) => key.startsWith('VITE_APPWRITE_') || key.startsWith('VITE_GEMINI_')
);
check(
  frontendLegacyKeys.length === 0,
  'frontend staging example contains no legacy/production variable names',
  frontendLegacyKeys.join(', ')
);
const frontendSecretKeys = frontendKeys.filter((key) => /API_KEY|SECRET|GEMINI|PASSWORD|TOKEN/i.test(key));
check(
  frontendSecretKeys.length === 0,
  'frontend staging example contains no server secret variable names',
  frontendSecretKeys.join(', ')
);
for (const key of frontendKeys) {
  if (key === 'VITE_APP_ENV') continue;
  const value = frontend.values.get(key);
  if (key === 'VITE_STAGING_APPWRITE_COLLECTION_ID' || key === 'VITE_STAGING_LAB_ATTEMPTS_TABLE_ID') {
    check(/^[a-z0-9_-]+$/i.test(value), `frontend staging example ${key} uses a logical staging identifier`);
  } else {
    check(isPlaceholder(value), `frontend staging example ${key} is a placeholder only`);
  }
}

// 2. Server/functions staging env example
const serverRequired = [
  'APP_ENV',
  'STAGING_APPWRITE_ENDPOINT',
  'STAGING_APPWRITE_PROJECT_ID',
  'STAGING_APPWRITE_DATABASE_ID',
  'STAGING_APPWRITE_API_KEY',
  'STAGING_GEMINI_API_KEY',
];
const server = readEnvExample('staging/staging.env.example');
check(server.duplicates.length === 0, 'server env example has no duplicate keys', server.duplicates.join(', '));
check(server.values.get('APP_ENV') === 'staging', 'server staging example sets APP_ENV=staging');
for (const key of serverRequired) {
  check(Boolean(server.values.get(key)), `server staging example defines ${key}`);
}
const serverKeys = [...server.values.keys()];
const serverLegacyKeys = serverKeys.filter(
  (key) =>
    key !== 'APP_ENV' &&
    !key.startsWith('STAGING_APPWRITE_') &&
    !key.startsWith('STAGING_GEMINI_')
);
check(
  serverLegacyKeys.length === 0,
  'server staging example contains no legacy/production variable names',
  serverLegacyKeys.join(', ')
);
for (const key of serverKeys) {
  if (key === 'APP_ENV') continue;
  const value = server.values.get(key);
  if (key === 'STAGING_GEMINI_MODEL') {
    check(/^gemini-[a-z0-9.-]+$/i.test(value), 'server staging example model name is non-secret');
  } else {
    check(isPlaceholder(value), `server staging example ${key} is a placeholder only`);
  }
}

// 3. Existing frontend .env.example keeps legacy variable names and placeholders
const legacyExample = readEnvExample('web-app/.env.example');
const legacyExpected = [
  'VITE_APPWRITE_ENDPOINT',
  'VITE_APPWRITE_PROJECT_ID',
  'VITE_APPWRITE_DATABASE_ID',
  'VITE_APPWRITE_COLLECTION_ID',
  'VITE_APPWRITE_DIAGNOSTIC_FUNCTION_ID',
  'VITE_APPWRITE_ADMIN_FUNCTION_ID',
  'VITE_APPWRITE_CHAT_FUNCTION_ID',
  'VITE_APPWRITE_EDUCATION_FUNCTION_ID',
  'VITE_APPWRITE_DEPARTMENT_FUNCTION_ID',
  'VITE_APPWRITE_PDF_EXTRACT_FUNCTION_ID',
  'GEMINI_API_KEY',
  'PORT',
  'APPWRITE_API_KEY',
];
for (const key of legacyExpected) {
  check(legacyExample.values.has(key), `web-app/.env.example preserves ${key}`);
}
check(legacyExample.values.get('VITE_APP_ENV') === 'development', 'web-app/.env.example defaults to development');
check(
  isPlaceholder(legacyExample.values.get('VITE_APPWRITE_ENDPOINT') || ''),
  'web-app/.env.example endpoint is a placeholder, not a live URL'
);

// 4. TablesDB staging blueprint
const blueprint = JSON.parse(readFileSync(join(root, 'staging/tablesdb.blueprint.json'), 'utf8'));
const requiredTables = [
  ...blueprint.verification.verifiedLiveTables,
  ...blueprint.verification.proposedMissingLiveTables,
];
check(blueprint.verification.verifiedLiveTables.length === 25, 'blueprint records 25 verified live tables');
check(blueprint.verification.proposedMissingLiveTables.length === 6, 'blueprint proposes 6 missing live tables');
check(blueprint.verification.verifiedLiveTableCount === 25, 'blueprint verified live table count matches list');
check(blueprint.globalRules?.rowSecurity === true, 'blueprint default row security is enabled');
const tables = Array.isArray(blueprint.tables) ? blueprint.tables : [];
const tableIds = tables.map((table) => table.id);
check(new Set(tableIds).size === tableIds.length, 'blueprint table IDs are unique');
check(
  requiredTables.every((id) => tableIds.includes(id)),
  'blueprint includes every required table',
  requiredTables.filter((id) => !tableIds.includes(id)).join(', ')
);
check(tables.length === requiredTables.length, 'blueprint table count matches required table list');
for (const table of tables) {
  check(
    table.attributes && typeof table.attributes === 'object' && Object.keys(table.attributes).length > 0,
    `blueprint table ${table.id} declares attributes and types`
  );
  check(Array.isArray(table.indexes) && table.indexes.length > 0, `blueprint table ${table.id} declares indexes`);
  check(Array.isArray(table.tablePermissions), `blueprint table ${table.id} declares table permissions`);
  check(
    table.rowPermissions && typeof table.rowPermissions === 'object',
    `blueprint table ${table.id} declares row permission design`
  );
  check(typeof table.ownership === 'string' && table.ownership.length > 0, `blueprint table ${table.id} declares ownership`);
  check(typeof table.status === 'string' && table.status.length > 0, `blueprint table ${table.id} marks verification status`);
  check(typeof table.purpose === 'string' && table.purpose.length > 0, `blueprint table ${table.id} documents purpose`);
  check(table.rowSecurityRequired === true, `blueprint table ${table.id} declares row-security requirement`);
  check(
    typeof table.backendAuthorization === 'string' && table.backendAuthorization.length > 0,
    `blueprint table ${table.id} names backend authorization`
  );
  check(
    typeof table.localSchemaCompatibility === 'string' && table.localSchemaCompatibility.length > 0,
    `blueprint table ${table.id} documents local schema compatibility`
  );
  check(
    table.missingAttributesOrIndexes &&
      Array.isArray(table.missingAttributesOrIndexes.missingLiveAttributes) &&
      typeof table.missingAttributesOrIndexes.missingLiveIndexes === 'string',
    `blueprint table ${table.id} documents missing attributes/indexes`
  );
  check(
    typeof table.unresolvedOwnershipQuestions === 'string' && table.unresolvedOwnershipQuestions.length > 0,
    `blueprint table ${table.id} documents unresolved ownership questions`
  );
}
check(
  ['tableLevel', 'rowLevel', 'serverSide'].every((key) => Boolean(blueprint.documentation?.permissionLayers?.[key])),
  'blueprint distinguishes table-level, row-level, and server-side authorization'
);
const orgMembershipTable = tables.find((table) => table.id === 'org_memberships');
check(
  /userId/.test(orgMembershipTable?.ownership ?? '') && /status/.test(orgMembershipTable?.ownership ?? ''),
  'blueprint fixes org_memberships ownership documentation'
);
const tableById = new Map(tables.map((table) => [table.id, table]));
check(tableById.get('profiles')?.proposedAttributes?.departmentId, 'blueprint adds proposed profiles.departmentId');
check(tableById.get('assignments')?.proposedAttributes?.departmentId, 'blueprint adds proposed assignments.departmentId');
check(tableById.get('service_requests')?.proposedAttributes?.requesterId, 'blueprint adds proposed service_requests.requesterId');
check(
  tableById.get('submissions')?.indexes?.some(
    (index) => index.unique && index.attributes.includes('assignmentId') && index.attributes.includes('studentId')
  ),
  'blueprint proposes unique submission index per assignment/student'
);
check(
  tableById.get('certificates')?.tablePermissions?.length === 0 &&
    Object.values(tableById.get('certificates')?.rowPermissions ?? {}).every((value) => Array.isArray(value) && value.length === 0),
  'blueprint makes certificates server-only/private'
);
check(
  !Object.prototype.hasOwnProperty.call(tableById.get('course_materials')?.attributes ?? {}, 'bucketId') &&
    !Object.prototype.hasOwnProperty.call(tableById.get('course_materials')?.proposedAttributes ?? {}, 'bucketId'),
  'blueprint mirrors live absence of course_materials.bucketId'
);
check(
  tableById.get('learning_modules')?.rowPermissions?.read?.some((entry) => /published/i.test(entry)),
  'blueprint restricts learning_modules row reads to published rows'
);

// 5. Synthetic test data manifest
const manifest = JSON.parse(readFileSync(join(root, 'staging/test-data.design.json'), 'utf8'));
const sevenRoles = [
  'global_admin',
  'tvet_admin',
  'department_admin',
  'instructor',
  'student',
  'garage_admin',
  'mechanic',
];
check(JSON.stringify([...manifest.scope.roles].sort()) === JSON.stringify([...sevenRoles].sort()), 'test data covers all seven roles');
const users = Array.isArray(manifest.users) ? manifest.users : [];
const actualRoleCounts = Object.fromEntries(sevenRoles.map((role) => [role, users.filter((user) => user.role === role).length]));
for (const role of sevenRoles) {
  check(actualRoleCounts[role] > 0, `test data includes role ${role}`);
  check(
    actualRoleCounts[role] === manifest.expectedUserCountsByRole[role],
    `test data role count matches expected for ${role}`
  );
}
check(new Set(users.map((user) => user.authUserId)).size === users.length, 'test data auth user IDs are unique');
check(new Set(users.map((user) => user.profileId)).size === users.length, 'test data profile IDs are unique');
check(users.some((user) => user.profileStatus === 'suspended' && user.membershipStatus === 'revoked'), 'test data includes suspended/revoked account');
check(users.some((user) => user.profileStatus === 'inactive' && user.membershipStatus === 'inactive'), 'test data includes inactive account');
check(manifest.scope.institutions.length === 2, 'test data defines two institutions');
check(
  manifest.scope.institutions.every((institution) => institution.departments.length === 2),
  'test data defines two departments per institution'
);
check(manifest.scope.garages.length === 2, 'test data defines two garages');
const mechanicIds = new Set(users.filter((user) => user.role === 'mechanic').map((user) => user.authUserId));
const assignedMechanics = new Set(
  manifest.fixtures.serviceRequests
    .map((request) => request.assignedMechanicAuthUserId)
    .filter(Boolean)
);
check(
  [...mechanicIds].some((id) => assignedMechanics.has(id)),
  'test data includes an assigned mechanic'
);
check(
  [...mechanicIds].some((id) => !assignedMechanics.has(id)),
  'test data includes an unassigned mechanic'
);
check(
  manifest.fixtures.serviceRequests.some((request) => request.assignedMechanicAuthUserId === null),
  'test data includes an unassigned service request'
);
const modules = manifest.fixtures.learningModules;
check(modules.some((module) => module.isPublished === true), 'test data includes published learning content');
check(modules.some((module) => module.isPublished === false), 'test data includes draft learning content');
check(
  modules.some((module) => module.central === true && module.isPublished === true && module.institutionId === null),
  'test data includes published central learning module'
);
check(
  modules.some((module) => module.central === true && module.isPublished === false && module.institutionId === null),
  'test data includes draft central learning module'
);
check(
  manifest.fixtures.courseMaterials.length > 0 &&
    manifest.fixtures.courseMaterials.every((material) => material.ownershipScope === 'institution' && material.institutionId),
  'test data includes institution-owned course materials'
);
check(
  Array.isArray(manifest.fixtures.learningProgress) &&
    manifest.fixtures.learningProgress.length === manifest.expectedFixtureCounts.learningProgress &&
    manifest.fixtures.learningProgress.every(
      (record) => record.userId && record.studentId === record.userId && record.moduleId && record.courseId === record.moduleId
    ),
  'test data includes canonical/alias learning progress fixtures'
);
check(
  manifest.fixtures.assignments.every((assignment) => assignment.departmentId && assignment.institutionId),
  'test data assignments are department-scoped'
);
const submissions = manifest.fixtures.submissions;
check(submissions.length > 0 && submissions.every((submission) => submission.visibility === 'private'), 'test data submissions are private');
check(submissions.some((submission) => submission.status === 'pending') && submissions.some((submission) => submission.status === 'graded'), 'test data includes pending and graded submissions');
const certificates = manifest.fixtures.certificates;
check(certificates.length > 0 && certificates.every((certificate) => certificate.visibility === 'private'), 'test data certificates are private');
check(manifest.safety.remoteActionsAuthorized === false && manifest.safety.containsRealAccounts === false, 'test data manifest is design-only, no real accounts');
const serializedManifest = JSON.stringify(manifest);
check(!/@[a-z0-9.-]+\.[a-z]{2,}/i.test(serializedManifest), 'test data manifest contains no email addresses');
check(!/"(password|passwd|apiKey|secret|jwt)"\s*:/i.test(serializedManifest), 'test data manifest contains no credential fields');
check(manifest.fixtures.vehicles.some((vehicle) => /Vitz XP130/i.test(vehicle.model)), 'test data includes Toyota Vitz XP130');
check(manifest.fixtures.vehicles.some((vehicle) => /Corolla 2004/i.test(vehicle.model)), 'test data includes Toyota Corolla 2004');
check(manifest.featurePreservationFixtures.vehicleSelector && manifest.featurePreservationFixtures.workshops3d, 'test data records vehicle selector and 3D workshop fixtures');

// 6. Security test plan
const plan = JSON.parse(readFileSync(join(root, 'staging/security-test-plan.json'), 'utf8'));
const requiredCategories = [
  'cross_user_access',
  'cross_institution_access',
  'cross_department_access',
  'cross_garage_access',
  'unauthorized_role_changes',
  'missing_or_invalid_jwt',
  'jwt_identity_mismatch',
  'suspended_accounts',
  'inactive_accounts',
  'duplicate_submissions',
  'certificate_privacy',
  'lms_authorization',
  'admin_action_authorization',
  'ai_prompt_integrity',
  'rate_limiting',
  'audit_and_billing',
  'config_fail_closed',
];
check(
  JSON.stringify([...plan.categoriesCovered].sort()) === JSON.stringify([...requiredCategories].sort()),
  'security plan covers every required category'
);
const cases = Array.isArray(plan.cases) ? plan.cases : [];
check(new Set(cases.map((testCase) => testCase.id)).size === cases.length, 'security plan case IDs are unique');
for (const category of requiredCategories) {
  const categoryCases = cases.filter((testCase) => testCase.category === category);
  check(categoryCases.length >= 2, `security plan has multiple cases for ${category}`);
  check(categoryCases.some((testCase) => testCase.expectation === 'allow'), `security plan has positive allow case for ${category}`);
  check(categoryCases.some((testCase) => testCase.expectation === 'deny'), `security plan has denial case for ${category}`);
  check(
    categoryCases.every((testCase) => testCase.expectedStatus !== undefined && testCase.expectedResult),
    `security plan cases for ${category} declare expected status/result`
  );
}
for (const testCase of cases) {
  check(
    typeof testCase.resource === 'string' && testCase.resource.length > 0 &&
      typeof testCase.securityRule === 'string' && testCase.securityRule.length > 0 &&
      typeof testCase.actualResult === 'string' && testCase.actualResult.length > 0 &&
      typeof testCase.evidence === 'string' && testCase.evidence.length > 0,
    `security case ${testCase.id} documents resource/rule/actual result/evidence`
  );
  check(
    testCase.category === 'config_fail_closed' || testCase.actualResult === 'NOT EXECUTED AGAINST STAGING',
    `security case ${testCase.id} does not claim unexecuted staging success`
  );
}
check(plan.status === 'prepared_not_executed_against_staging', 'security plan correctly records not executed against staging');

// 7. Function staging guard smoke tests (module import only; no network)
const functions = [
  'admin-actions',
  'department-actions',
  'education-actions',
  'pdf-extract',
  'chat-ai',
  'diagnostic-ai',
];
if (!skipFunctionImports) {
  for (const fn of functions) {
    const moduleUrl = pathToFileURL(join(root, 'functions', fn, 'index.js')).href;
    const importCode = `await import(${JSON.stringify(moduleUrl)});`;
    const baseEnv = { ...process.env };
    for (const key of Object.keys(baseEnv)) {
      if (
        key === 'APP_ENV' ||
        key.startsWith('APPWRITE_') ||
        key.startsWith('AUTOFIX_APPWRITE_') ||
        key.startsWith('STAGING_') ||
        key.startsWith('GEMINI_')
      ) {
        delete baseEnv[key];
      }
    }

    let missingFailedAsExpected = false;
    try {
      execFileSync(process.execPath, ['--input-type=module', '-e', importCode], {
        cwd: root,
        env: { ...baseEnv, APP_ENV: 'staging' },
        encoding: 'utf8',
        timeout: 15000,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      const output = `${error.stdout || ''}\n${error.stderr || ''}`;
      missingFailedAsExpected = output.includes('Missing required staging environment variable');
    }
    check(
      missingFailedAsExpected,
      `${fn} fails closed at import when staging env is incomplete`
    );

    let completeImportOk = false;
    let completeImportDetail = '';
    try {
      execFileSync(process.execPath, ['--input-type=module', '-e', importCode], {
        cwd: root,
        env: {
          ...baseEnv,
          APP_ENV: 'staging',
          STAGING_APPWRITE_ENDPOINT: 'https://staging.invalid/v1',
          STAGING_APPWRITE_PROJECT_ID: 'staging-validation-project',
          STAGING_APPWRITE_API_KEY: 'staging-validation-dummy-key',
          STAGING_APPWRITE_DATABASE_ID: 'staging-validation-db',
          STAGING_GEMINI_API_KEY: 'staging-validation-dummy-gemini-key',
          STAGING_GEMINI_MODEL: 'gemini-validation-model',
        },
        encoding: 'utf8',
        timeout: 15000,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      completeImportOk = true;
    } catch (error) {
      completeImportDetail = `${error.stdout || ''}\n${error.stderr || ''}`.trim().slice(0, 300);
    }
    check(
      completeImportOk,
      `${fn} imports with complete dummy staging env (local resolution only)`,
      completeImportDetail
    );
  }
} else {
  checks.push('function staging guard smoke tests skipped by flag');
}

// Result
if (failures.length > 0) {
  console.error(`Staging validation FAILED (${failures.length} failure(s), ${checks.length} passed):`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`Staging validation passed: ${checks.length} checks.`);
console.log('Remote services were not contacted; values were not printed.');
