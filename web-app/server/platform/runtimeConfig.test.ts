import { describe, expect, it } from 'vitest';
import { createPlatformFromEnv } from './appwritePlatform.js';
import { resolveGeminiConfig, resolvePlatformConfig, resolveServerEnvironment } from './runtimeConfig.js';

const staging = {
  APP_ENV: 'staging',
  STAGING_APPWRITE_ENDPOINT: 'https://staging.invalid/v1',
  STAGING_APPWRITE_PROJECT_ID: 'staging-project',
  STAGING_APPWRITE_API_KEY: 'staging-test-key',
  STAGING_APPWRITE_DATABASE_ID: 'staging-db',
};

describe('server runtimeConfig environment separation', () => {
  it('resolves staging only from STAGING_APPWRITE_* values', () => {
    const result = resolvePlatformConfig({
      ...staging,
      APPWRITE_ENDPOINT: 'https://legacy.invalid/v1',
      APPWRITE_PROJECT_ID: 'legacy-project',
      APPWRITE_DATABASE_ID: 'legacy-db',
      APPWRITE_API_KEY: 'legacy-key',
    });
    expect(result.error).toBeNull();
    expect(result.config).toEqual({
      environment: 'staging',
      endpoint: 'https://staging.invalid/v1',
      projectId: 'staging-project',
      apiKey: 'staging-test-key',
      databaseId: 'staging-db',
    });
  });

  it('fails closed for incomplete staging config and never reads legacy fallbacks', () => {
    const result = resolvePlatformConfig({
      APP_ENV: 'staging',
      APPWRITE_ENDPOINT: 'https://legacy.invalid/v1',
      APPWRITE_PROJECT_ID: 'legacy-project',
      APPWRITE_API_KEY: 'legacy-key',
      APPWRITE_DATABASE_ID: 'legacy-db',
    });
    expect(result.config).toBeNull();
    expect(result.error).toMatch(/STAGING_APPWRITE_ENDPOINT/);
    expect(result.error).toMatch(/STAGING_APPWRITE_PROJECT_ID/);
    expect(result.error).toMatch(/STAGING_APPWRITE_API_KEY/);
    expect(result.error).toMatch(/STAGING_APPWRITE_DATABASE_ID/);
    expect(result.error).not.toContain('legacy-key');
  });

  it('returns null platform services when staging is incomplete', () => {
    expect(createPlatformFromEnv({ APP_ENV: 'staging' })).toBeNull();
  });

  it('rejects staging reusing legacy project/database IDs', () => {
    expect(
      resolvePlatformConfig({ ...staging, APPWRITE_PROJECT_ID: 'staging-project' }).error
    ).toMatch(/must not reuse/);
    expect(
      resolvePlatformConfig({ ...staging, APPWRITE_DATABASE_ID: 'staging-db' }).error
    ).toMatch(/must not reuse/);
  });

  it('uses NODE_ENV=staging as staging when APP_ENV is not set', () => {
    expect(resolveServerEnvironment({ NODE_ENV: 'staging' })).toBe('staging');
    expect(resolvePlatformConfig({ NODE_ENV: 'staging' }).config).toBeNull();
  });

  it('rejects an invalid APP_ENV', () => {
    expect(() => resolveServerEnvironment({ APP_ENV: 'preview' })).toThrow(/Invalid APP_ENV/);
    expect(resolvePlatformConfig({ APP_ENV: 'preview' }).config).toBeNull();
  });

  it('preserves legacy production configuration names', () => {
    const result = resolvePlatformConfig({
      APP_ENV: 'production',
      APPWRITE_ENDPOINT: 'https://legacy.invalid/v1',
      APPWRITE_PROJECT_ID: 'legacy-project',
      APPWRITE_API_KEY: 'legacy-key',
      APPWRITE_DATABASE_ID: 'legacy-db',
    });
    expect(result.error).toBeNull();
    expect(result.config).toEqual({
      environment: 'production',
      endpoint: 'https://legacy.invalid/v1',
      projectId: 'legacy-project',
      apiKey: 'legacy-key',
      databaseId: 'legacy-db',
    });
  });

  it('returns no config when legacy credentials are missing', () => {
    const result = resolvePlatformConfig({ APP_ENV: 'production' });
    expect(result.config).toBeNull();
    expect(result.error).toMatch(/incomplete/);
  });

  it('resolves staging Gemini only from STAGING_GEMINI_* names', () => {
    const result = resolveGeminiConfig({
      APP_ENV: 'staging',
      STAGING_GEMINI_API_KEY: 'staging-gemini-key',
      STAGING_GEMINI_MODEL: 'staging-model',
      GEMINI_API_KEY: 'legacy-gemini-key',
      GEMINI_MODEL: 'legacy-model',
    });
    expect(result).toEqual({
      apiKey: 'staging-gemini-key',
      model: 'staging-model',
      error: null,
    });
  });

  it('fails staging Gemini closed without legacy fallback', () => {
    const result = resolveGeminiConfig({
      APP_ENV: 'staging',
      GEMINI_API_KEY: 'legacy-gemini-key',
    });
    expect(result.apiKey).toBe('');
    expect(result.error).toMatch(/STAGING_GEMINI_API_KEY/);
    expect(result.error).not.toContain('legacy-gemini-key');
  });

  it('preserves legacy Gemini names outside staging', () => {
    const result = resolveGeminiConfig({
      APP_ENV: 'production',
      GEMINI_API_KEY: 'legacy-gemini-key',
      GEMINI_MODEL: 'legacy-model',
    });
    expect(result).toEqual({
      apiKey: 'legacy-gemini-key',
      model: 'legacy-model',
      error: null,
    });
  });
});
