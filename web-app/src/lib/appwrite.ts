import { Client, Account, Databases, Storage, TablesDB, Query, ID } from 'appwrite';
import {
  missingAppwriteConfigKeys,
  resolveAppwriteConfig,
} from './appwriteConfig';

/**
 * Single source of truth for the Appwrite SDK.
 *
 * Environment variable names:
 *   VITE_APP_ENV=development|staging|production
 *   development/production: VITE_APPWRITE_ENDPOINT, VITE_APPWRITE_PROJECT_ID,
 *     VITE_APPWRITE_DATABASE_ID (existing names)
 *   staging: VITE_STAGING_APPWRITE_ENDPOINT,
 *     VITE_STAGING_APPWRITE_PROJECT_ID, VITE_STAGING_APPWRITE_DATABASE_ID
 *
 * Staging configuration is strict and throws when incomplete. Development and
 * production retain the existing non-throwing setup behavior for compatibility.
 */
const runtimeConfig = resolveAppwriteConfig();
const { endpoint, projectId, databaseId, chatCollectionId, labAttemptsTableId } = runtimeConfig;

if (runtimeConfig.environment !== 'staging') {
  const missing = missingAppwriteConfigKeys(runtimeConfig);
  if (missing.length > 0) {
    // Non-staging keeps the existing warning-only behavior so the landing page
    // still renders during initial local setup.
    console.warn(
      `[Appwrite] Missing ${runtimeConfig.environment} configuration: ${missing.join(', ')}`
    );
  }
}

// Log environment/readiness only. Never print endpoint, project, database, or
// function identifiers to the browser console.
console.log(
  `[Appwrite] Environment: ${runtimeConfig.environment}; configured: ${
    missingAppwriteConfigKeys(runtimeConfig).length === 0
  }`
);

export const client = new Client();

// Only override the SDK defaults when the values exist. Staging never reaches
// this code with empty required values because resolveAppwriteConfig throws.
if (endpoint) {
  client.setEndpoint(endpoint);
}
if (projectId) {
  client.setProject(projectId);
}

export const account = new Account(client);
export const databases = new Databases(client);
export const tablesDB = new TablesDB(client);
export const storage = new Storage(client);

/** Database ID from the selected environment. */
export const DATABASE_ID = databaseId;

/** Collection/table that stores AI chat exchanges. */
export const CHAT_COLLECTION_ID = chatCollectionId;

export { ID, Query };

/** Appwrite TablesDB table for individual automotive lab attempts. */
export const LAB_ATTEMPTS_TABLE_ID = labAttemptsTableId;
