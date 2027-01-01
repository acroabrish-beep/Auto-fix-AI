/**
 * Environment-aware Appwrite configuration for the browser app.
 *
 * Environment selection is explicit through `VITE_APP_ENV` (or the Vite mode):
 *   development -> VITE_APPWRITE_* (local development names)
 *   staging     -> VITE_STAGING_APPWRITE_* only; no production fallback
 *   production  -> VITE_APPWRITE_* (existing deployment names)
 *
 * Staging is intentionally strict: if any required staging value is missing or
 * if staging reuses the legacy project/database values, module evaluation fails
 * closed instead of silently pointing a staging build at production.
 */

export const APP_ENVIRONMENTS = ['development', 'staging', 'production'] as const;
export type AppEnvironment = (typeof APP_ENVIRONMENTS)[number];

type EnvRecord = Readonly<Record<string, unknown>>;

const STAGING_REQUIRED_KEYS = [
  'VITE_STAGING_APPWRITE_ENDPOINT',
  'VITE_STAGING_APPWRITE_PROJECT_ID',
  'VITE_STAGING_APPWRITE_DATABASE_ID',
] as const;

const LEGACY_REQUIRED_KEYS = [
  'VITE_APPWRITE_ENDPOINT',
  'VITE_APPWRITE_PROJECT_ID',
  'VITE_APPWRITE_DATABASE_ID',
] as const;

export const DEFAULT_CHAT_COLLECTION_ID = 'chat_history';
export const DEFAULT_STAGING_LAB_ATTEMPTS_TABLE_ID = 'lab_attempts';
// Existing production deployments use this opaque table ID. It is kept only
// for legacy/non-staging compatibility and is never used by staging config.
const LEGACY_LAB_ATTEMPTS_TABLE_ID = '6b08396d0033f89c9fc8';

// Public Appwrite Function identifier for the existing diagnostic-ai Function.
// Production builds should provide VITE_APPWRITE_DIAGNOSTIC_FUNCTION_ID, but a
// missing build-time variable previously broke diagnostics in Preview/Vercel
// deployments. This compatibility fallback is restricted to production builds;
// staging must never fall back to production identifiers.
const PRODUCTION_DIAGNOSTIC_FUNCTION_ID = '6a7743a8001a7c995501';

export interface AppwriteRuntimeConfig {
  environment: AppEnvironment;
  endpoint: string;
  projectId: string;
  databaseId: string;
  chatCollectionId: string;
  labAttemptsTableId: string;
}

function readString(env: EnvRecord, key: string): string {
  const value = env[key];
  return typeof value === 'string' ? value.trim() : '';
}

function assertAllowedEnvironment(value: string): AppEnvironment {
  if ((APP_ENVIRONMENTS as readonly string[]).includes(value)) {
    return value as AppEnvironment;
  }
  throw new Error(
    `Invalid VITE_APP_ENV. Expected one of: ${APP_ENVIRONMENTS.join(', ')}.`
  );
}

/** Resolve the selected frontend environment without guessing from secrets. */
export function resolveAppEnvironment(
  env: EnvRecord = import.meta.env,
  viteMode = readString(env, 'MODE')
): AppEnvironment {
  const explicit = readString(env, 'VITE_APP_ENV');
  if (explicit) return assertAllowedEnvironment(explicit.toLowerCase());

  const mode = viteMode.trim().toLowerCase();
  if (mode === 'staging' || mode === 'production' || mode === 'development') {
    return mode;
  }
  // Vite test mode and local tooling default to development.
  return 'development';
}

/**
 * Resolve Appwrite browser configuration. Staging never reads legacy
 * VITE_APPWRITE_* values and throws a value-free error when incomplete.
 */
export function resolveAppwriteConfig(env: EnvRecord = import.meta.env): AppwriteRuntimeConfig {
  const environment = resolveAppEnvironment(env);

  if (environment === 'staging') {
    const missing = STAGING_REQUIRED_KEYS.filter((key) => !readString(env, key));
    if (missing.length > 0) {
      throw new Error(
        `Staging Appwrite configuration is incomplete. Missing required variables: ${missing.join(', ')}.`
      );
    }

    const legacyProjectId = readString(env, 'VITE_APPWRITE_PROJECT_ID');
    const stagingProjectId = readString(env, 'VITE_STAGING_APPWRITE_PROJECT_ID');
    if (legacyProjectId && legacyProjectId === stagingProjectId) {
      throw new Error(
        'Staging configuration must not reuse the production/legacy project ID. Use a dedicated staging project.'
      );
    }

    const legacyDatabaseId = readString(env, 'VITE_APPWRITE_DATABASE_ID');
    const stagingDatabaseId = readString(env, 'VITE_STAGING_APPWRITE_DATABASE_ID');
    if (legacyDatabaseId && legacyDatabaseId === stagingDatabaseId) {
      throw new Error(
        'Staging configuration must not reuse the production/legacy database ID. Use a dedicated staging database.'
      );
    }

    return {
      environment,
      endpoint: readString(env, 'VITE_STAGING_APPWRITE_ENDPOINT'),
      projectId: stagingProjectId,
      databaseId: stagingDatabaseId,
      chatCollectionId:
        readString(env, 'VITE_STAGING_APPWRITE_COLLECTION_ID') || DEFAULT_CHAT_COLLECTION_ID,
      labAttemptsTableId:
        readString(env, 'VITE_STAGING_LAB_ATTEMPTS_TABLE_ID') ||
        DEFAULT_STAGING_LAB_ATTEMPTS_TABLE_ID,
    };
  }

  return {
    environment,
    endpoint: readString(env, LEGACY_REQUIRED_KEYS[0]),
    projectId: readString(env, LEGACY_REQUIRED_KEYS[1]),
    databaseId: readString(env, LEGACY_REQUIRED_KEYS[2]),
    chatCollectionId:
      readString(env, 'VITE_APPWRITE_COLLECTION_ID') || DEFAULT_CHAT_COLLECTION_ID,
    labAttemptsTableId:
      readString(env, 'VITE_APPWRITE_LAB_ATTEMPTS_TABLE_ID') || LEGACY_LAB_ATTEMPTS_TABLE_ID,
  };
}

/** Names of required variables missing for the selected environment. */
export function missingAppwriteConfigKeys(
  config: AppwriteRuntimeConfig,
  env: EnvRecord = import.meta.env
): string[] {
  if (config.environment === 'staging') {
    return STAGING_REQUIRED_KEYS.filter((key) => !readString(env, key));
  }
  return LEGACY_REQUIRED_KEYS.filter((key) => !readString(env, key));
}

export type AppwriteFunctionKey =
  | 'admin'
  | 'diagnostic'
  | 'chat'
  | 'education'
  | 'department'
  | 'pdf_extract';

const FUNCTION_ID_KEYS: Record<AppwriteFunctionKey, string> = {
  admin: 'ADMIN_FUNCTION_ID',
  diagnostic: 'DIAGNOSTIC_FUNCTION_ID',
  chat: 'CHAT_FUNCTION_ID',
  education: 'EDUCATION_FUNCTION_ID',
  department: 'DEPARTMENT_FUNCTION_ID',
  pdf_extract: 'PDF_EXTRACT_FUNCTION_ID',
};

/**
 * Resolve a function ID in the selected environment namespace.
 * Staging never falls back to legacy VITE_APPWRITE_* function IDs.
 */
export function resolveAppwriteFunctionId(
  key: AppwriteFunctionKey,
  env: EnvRecord = import.meta.env
): string {
  const environment = resolveAppEnvironment(env);
  const prefix = environment === 'staging' ? 'VITE_STAGING_APPWRITE_' : 'VITE_APPWRITE_';
  const configured = readString(env, `${prefix}${FUNCTION_ID_KEYS[key]}`);
  if (configured) return configured;

  if (environment === 'production' && key === 'diagnostic') {
    return PRODUCTION_DIAGNOSTIC_FUNCTION_ID;
  }
  return '';
}

/**
 * Admin actions use the dedicated admin function. Legacy non-staging
 * deployments may still temporarily route admin actions to the diagnostic
 * function (prior fallback behavior); staging requires the dedicated ID.
 */
export function resolveAdminActionFunctionId(
  env: EnvRecord = import.meta.env
): string {
  const adminId = resolveAppwriteFunctionId('admin', env);
  if (adminId) return adminId;
  if (resolveAppEnvironment(env) === 'staging') return '';
  return resolveAppwriteFunctionId('diagnostic', env);
}
