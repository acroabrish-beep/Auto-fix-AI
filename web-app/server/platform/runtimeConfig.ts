/**
 * Environment-aware server configuration for Appwrite Platform API access.
 *
 * APP_ENV selects the namespace:
 *   development -> existing APPWRITE_* / VITE_APPWRITE_* names (local dev)
 *   staging     -> STAGING_APPWRITE_* only; never reads production names
 *   production  -> existing APPWRITE_* / VITE_APPWRITE_* names
 *
 * Missing staging configuration resolves to no configuration (the server router
 * fails closed with HTTP 503) and never falls back to production identifiers.
 */

export const SERVER_ENVIRONMENTS = ['development', 'staging', 'production'] as const;
export type ServerEnvironment = (typeof SERVER_ENVIRONMENTS)[number];

export interface ServerAppwriteConfig {
  environment: ServerEnvironment;
  endpoint: string;
  projectId: string;
  apiKey: string;
  databaseId: string;
}

export interface PlatformConfigResolution {
  config: ServerAppwriteConfig | null;
  error: string | null;
}

export interface GeminiConfigResolution {
  apiKey: string;
  model: string;
  error: string | null;
}

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

type Env = Readonly<Record<string, string | undefined>>;

const STAGING_KEYS = [
  'STAGING_APPWRITE_ENDPOINT',
  'STAGING_APPWRITE_PROJECT_ID',
  'STAGING_APPWRITE_API_KEY',
  'STAGING_APPWRITE_DATABASE_ID',
] as const;

function read(env: Env, key: string): string {
  const value = env[key];
  return typeof value === 'string' ? value.trim() : '';
}

export function resolveServerEnvironment(env: Env = process.env): ServerEnvironment {
  const explicit = read(env, 'APP_ENV').toLowerCase();
  if (explicit) {
    if ((SERVER_ENVIRONMENTS as readonly string[]).includes(explicit)) {
      return explicit as ServerEnvironment;
    }
    throw new Error(
      `Invalid APP_ENV. Expected one of: ${SERVER_ENVIRONMENTS.join(', ')}.`
    );
  }

  const nodeEnv = read(env, 'NODE_ENV').toLowerCase();
  if (nodeEnv === 'staging') return 'staging';
  if (nodeEnv === 'development' || nodeEnv === 'test') return 'development';
  return 'production';
}

export function resolvePlatformConfig(env: Env = process.env): PlatformConfigResolution {
  let environment: ServerEnvironment;
  try {
    environment = resolveServerEnvironment(env);
  } catch (error) {
    return {
      config: null,
      error: error instanceof Error ? error.message : 'Invalid server environment.',
    };
  }

  if (environment === 'staging') {
    const missing = STAGING_KEYS.filter((key) => !read(env, key));
    if (missing.length > 0) {
      return {
        config: null,
        error: `Staging server Appwrite configuration is incomplete. Missing: ${missing.join(', ')}.`,
      };
    }

    const projectId = read(env, 'STAGING_APPWRITE_PROJECT_ID');
    const databaseId = read(env, 'STAGING_APPWRITE_DATABASE_ID');
    const legacyProjectId = read(env, 'APPWRITE_PROJECT_ID') || read(env, 'VITE_APPWRITE_PROJECT_ID');
    const legacyDatabaseId =
      read(env, 'APPWRITE_DATABASE_ID') || read(env, 'VITE_APPWRITE_DATABASE_ID');

    if (legacyProjectId && legacyProjectId === projectId) {
      return {
        config: null,
        error: 'Staging server configuration must not reuse the production/legacy project ID.',
      };
    }
    if (legacyDatabaseId && legacyDatabaseId === databaseId) {
      return {
        config: null,
        error: 'Staging server configuration must not reuse the production/legacy database ID.',
      };
    }

    return {
      config: {
        environment,
        endpoint: read(env, 'STAGING_APPWRITE_ENDPOINT'),
        projectId,
        apiKey: read(env, 'STAGING_APPWRITE_API_KEY'),
        databaseId,
      },
      error: null,
    };
  }

  const endpoint = (
    read(env, 'APPWRITE_ENDPOINT') ||
    read(env, 'VITE_APPWRITE_ENDPOINT') ||
    'https://fra.cloud.appwrite.io/v1'
  ).trim();
  const projectId = (
    read(env, 'APPWRITE_PROJECT_ID') || read(env, 'VITE_APPWRITE_PROJECT_ID')
  ).trim();
  const apiKey = (
    read(env, 'APPWRITE_API_KEY') || read(env, 'AUTOFIX_APPWRITE_API_KEY')
  ).trim();
  const databaseId = (
    read(env, 'APPWRITE_DATABASE_ID') ||
    read(env, 'VITE_APPWRITE_DATABASE_ID') ||
    'autofix-ai-db'
  ).trim();

  if (!projectId || !apiKey) {
    return {
      config: null,
      error: `Server Appwrite configuration is incomplete for environment: ${environment}.`,
    };
  }

  return {
    config: { environment, endpoint, projectId, apiKey, databaseId },
    error: null,
  };
}

/**
 * Resolve server-side Gemini configuration per environment. Staging reads only
 * STAGING_GEMINI_* and reports a missing-key error instead of using GEMINI_*.
 */
export function resolveGeminiConfig(env: Env = process.env): GeminiConfigResolution {
  let environment: ServerEnvironment;
  try {
    environment = resolveServerEnvironment(env);
  } catch (error) {
    return {
      apiKey: '',
      model: DEFAULT_GEMINI_MODEL,
      error: error instanceof Error ? error.message : 'Invalid server environment.',
    };
  }

  if (environment === 'staging') {
    const apiKey = read(env, 'STAGING_GEMINI_API_KEY');
    const model = read(env, 'STAGING_GEMINI_MODEL') || DEFAULT_GEMINI_MODEL;
    if (!apiKey) {
      return {
        apiKey: '',
        model,
        error: 'Staging Gemini configuration is incomplete. Missing: STAGING_GEMINI_API_KEY.',
      };
    }
    return { apiKey, model, error: null };
  }

  const apiKey = read(env, 'GEMINI_API_KEY');
  const model = read(env, 'GEMINI_MODEL') || DEFAULT_GEMINI_MODEL;
  return {
    apiKey,
    model,
    error: apiKey ? null : 'GEMINI_API_KEY is missing',
  };
}
