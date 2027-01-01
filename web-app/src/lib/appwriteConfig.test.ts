import { describe, expect, it } from 'vitest';
import {
  resolveAdminActionFunctionId,
  resolveAppEnvironment,
  resolveAppwriteConfig,
  resolveAppwriteFunctionId,
} from './appwriteConfig';

const stagingEnv = {
  VITE_APP_ENV: 'staging',
  VITE_STAGING_APPWRITE_ENDPOINT: 'https://staging.invalid/v1',
  VITE_STAGING_APPWRITE_PROJECT_ID: 'staging-project',
  VITE_STAGING_APPWRITE_DATABASE_ID: 'staging-db',
  VITE_STAGING_APPWRITE_COLLECTION_ID: 'staging_chat_history',
  VITE_STAGING_LAB_ATTEMPTS_TABLE_ID: 'staging_lab_attempts',
  VITE_STAGING_APPWRITE_ADMIN_FUNCTION_ID: 'staging-admin-fn',
  VITE_STAGING_APPWRITE_DIAGNOSTIC_FUNCTION_ID: 'staging-diagnostic-fn',
  VITE_STAGING_APPWRITE_CHAT_FUNCTION_ID: 'staging-chat-fn',
  VITE_STAGING_APPWRITE_EDUCATION_FUNCTION_ID: 'staging-education-fn',
  VITE_STAGING_APPWRITE_DEPARTMENT_FUNCTION_ID: 'staging-department-fn',
  VITE_STAGING_APPWRITE_PDF_EXTRACT_FUNCTION_ID: 'staging-pdf-fn',
};

describe('appwriteConfig environment separation', () => {
  it('resolves staging exclusively from staging-prefixed values', () => {
    const config = resolveAppwriteConfig({
      ...stagingEnv,
      VITE_APPWRITE_ENDPOINT: 'https://legacy.invalid/v1',
      VITE_APPWRITE_PROJECT_ID: 'legacy-project',
      VITE_APPWRITE_DATABASE_ID: 'legacy-db',
    });

    expect(config).toEqual({
      environment: 'staging',
      endpoint: 'https://staging.invalid/v1',
      projectId: 'staging-project',
      databaseId: 'staging-db',
      chatCollectionId: 'staging_chat_history',
      labAttemptsTableId: 'staging_lab_attempts',
    });
  });

  it('fails safely with variable names only when staging config is missing', () => {
    expect(() =>
      resolveAppwriteConfig({
        VITE_APP_ENV: 'staging',
        VITE_APPWRITE_ENDPOINT: 'https://legacy.invalid/v1',
        VITE_APPWRITE_PROJECT_ID: 'legacy-project',
        VITE_APPWRITE_DATABASE_ID: 'legacy-db',
      })
    ).toThrow(/VITE_STAGING_APPWRITE_ENDPOINT/);

    try {
      resolveAppwriteConfig({
        VITE_APP_ENV: 'staging',
        VITE_STAGING_APPWRITE_PROJECT_ID: 'secret-staging-project',
      });
      throw new Error('Expected staging config validation to throw');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      expect(message).toMatch(/VITE_STAGING_APPWRITE_ENDPOINT/);
      expect(message).toMatch(/VITE_STAGING_APPWRITE_DATABASE_ID/);
      expect(message).not.toContain('secret-staging-project');
    }
  });

  it('treats Vite staging mode as staging even without VITE_APP_ENV', () => {
    expect(resolveAppEnvironment({ MODE: 'staging' })).toBe('staging');
    expect(() => resolveAppwriteConfig({ MODE: 'staging' })).toThrow(/Staging Appwrite configuration/);
  });

  it('rejects staging reusing legacy production project or database identifiers', () => {
    expect(() =>
      resolveAppwriteConfig({
        ...stagingEnv,
        VITE_APPWRITE_PROJECT_ID: 'staging-project',
      })
    ).toThrow(/must not reuse/);

    expect(() =>
      resolveAppwriteConfig({
        ...stagingEnv,
        VITE_APPWRITE_DATABASE_ID: 'staging-db',
      })
    ).toThrow(/must not reuse/);
  });

  it('rejects an invalid explicit environment', () => {
    expect(() => resolveAppEnvironment({ VITE_APP_ENV: 'prod-ish' })).toThrow(/Invalid VITE_APP_ENV/);
  });

  it('uses staging defaults for collection/table IDs instead of production defaults', () => {
    const config = resolveAppwriteConfig({
      VITE_APP_ENV: 'staging',
      VITE_STAGING_APPWRITE_ENDPOINT: 'https://staging.invalid/v1',
      VITE_STAGING_APPWRITE_PROJECT_ID: 'staging-project',
      VITE_STAGING_APPWRITE_DATABASE_ID: 'staging-db',
    });
    expect(config.chatCollectionId).toBe('chat_history');
    expect(config.labAttemptsTableId).toBe('lab_attempts');
  });

  it('preserves legacy development/production variable names', () => {
    const config = resolveAppwriteConfig({
      VITE_APP_ENV: 'production',
      VITE_APPWRITE_ENDPOINT: 'https://prod.invalid/v1',
      VITE_APPWRITE_PROJECT_ID: 'prod-project',
      VITE_APPWRITE_DATABASE_ID: 'prod-db',
      VITE_APPWRITE_COLLECTION_ID: 'legacy_chat',
      VITE_APPWRITE_LAB_ATTEMPTS_TABLE_ID: 'legacy_lab',
    });
    expect(config.environment).toBe('production');
    expect(config.endpoint).toBe('https://prod.invalid/v1');
    expect(config.databaseId).toBe('prod-db');
    expect(config.chatCollectionId).toBe('legacy_chat');
    expect(config.labAttemptsTableId).toBe('legacy_lab');
  });

  it('does not throw for missing non-staging config (existing local setup behavior)', () => {
    expect(() => resolveAppwriteConfig({ MODE: 'development' })).not.toThrow();
  });

  it('selects function IDs from the active environment namespace only', () => {
    expect(resolveAppwriteFunctionId('chat', stagingEnv)).toBe('staging-chat-fn');
    expect(resolveAppwriteFunctionId('diagnostic', stagingEnv)).toBe('staging-diagnostic-fn');
    expect(resolveAppwriteFunctionId('pdf_extract', stagingEnv)).toBe('staging-pdf-fn');
    expect(resolveAppwriteFunctionId('department', stagingEnv)).toBe('staging-department-fn');

    const stagingWithOnlyDiagnostic = {
      VITE_APP_ENV: 'staging',
      VITE_STAGING_APPWRITE_DIAGNOSTIC_FUNCTION_ID: 'staging-diagnostic-fn',
      VITE_APPWRITE_ADMIN_FUNCTION_ID: 'legacy-admin-fn',
    };
    expect(resolveAppwriteFunctionId('chat', stagingWithOnlyDiagnostic)).toBe('');
    expect(resolveAdminActionFunctionId(stagingWithOnlyDiagnostic)).toBe('');
  });

  it('keeps the legacy admin->diagnostic fallback outside staging', () => {
    const env = {
      MODE: 'production',
      VITE_APPWRITE_DIAGNOSTIC_FUNCTION_ID: 'legacy-diagnostic-fn',
    };
    expect(resolveAdminActionFunctionId(env)).toBe('legacy-diagnostic-fn');
    expect(resolveAppwriteFunctionId('chat', env)).toBe('');
  });

  it('falls back to the production diagnostic function ID when the build variable is missing', () => {
    const productionEnv = { MODE: 'production' };
    expect(resolveAppwriteFunctionId('diagnostic', productionEnv)).toBe('6a7743a8001a7c995501');
    expect(resolveAdminActionFunctionId(productionEnv)).toBe('6a7743a8001a7c995501');
  });

  it('never uses the production diagnostic fallback in staging or development', () => {
    expect(
      resolveAppwriteFunctionId('diagnostic', {
        VITE_APP_ENV: 'staging',
        VITE_STAGING_APPWRITE_DIAGNOSTIC_FUNCTION_ID: '',
      })
    ).toBe('');
    expect(resolveAppwriteFunctionId('diagnostic', { MODE: 'development' })).toBe('');
  });
});
