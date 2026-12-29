import type { DiagnosticScenario } from './types';
import type { StorageLike } from './storage';
import { storageKeySegment } from './storage';
import { Query } from 'appwrite';

export const SCENARIO_PROGRESS_STORAGE_PREFIX = 'autofix.diagnostic-scenario.v1';

export interface ScenarioProgressState {
  version: 1;
  userId: string;
  vehicleId: string;
  scenarioId: string;
  currentStepIndex: number;
  completedStepIds: string[];
  updatedAt: string;
  simulated: true;
}

/**
 * Key used by localStorage when the Appwrite adapter is not yet initialised
 * or when the user is offline.  The format mirrors the Appwrite document
 * key structure so that a later migration can recognise matching records.
 */
export function scenarioProgressStorageKey(
  userId: string,
  vehicleId: string,
  scenarioId: string,
): string {
  return `${SCENARIO_PROGRESS_STORAGE_PREFIX}:${storageKeySegment(userId)}:${storageKeySegment(vehicleId)}:${storageKeySegment(scenarioId)}`;
}

/** Build a new empty progress state for a given user / vehicle / scenario. */
export function createScenarioProgressState(input: {
  userId: string;
  vehicleId: string;
  scenarioId: string;
  now?: Date;
}): ScenarioProgressState {
  return {
    version: 1,
    userId: input.userId,
    vehicleId: input.vehicleId,
    scenarioId: input.scenarioId,
    currentStepIndex: 0,
    completedStepIds: [],
    updatedAt: (input.now ?? new Date()).toISOString(),
    simulated: true,
  };
}

/** Advance the scenario step in **localStorage** only.  Callers that want
 *  server‑side persistence should use `saveScenarioProgressToAppwrite`
 *  (below) after obtaining the authenticated `userId`. */
export function advanceScenarioProgress(
  progress: ScenarioProgressState,
  scenario: DiagnosticScenario,
  stepId: string,
  now: Date = new Date(),
): { progress: ScenarioProgressState; advanced: boolean; message: string } {
  if (progress.scenarioId !== scenario.id) {
    return { progress, advanced: false, message: 'Progress belongs to a different scenario.' };
  }
  if (progress.completedStepIds.includes(stepId)) {
    return { progress, advanced: false, message: 'That scenario step is already complete.' };
  }
  const expected = scenario.decisionTree[progress.currentStepIndex];
  if (!expected || expected.id !== stepId) {
    return {
      progress,
      advanced: false,
      message: 'Complete scenario decisions in order.',
    };
  }
  const completedStepIds = [...progress.completedStepIds, stepId];
  const nextIndex = Math.min(completedStepIds.length, Math.max(scenario.decisionTree.length - 1, 0));
  return {
    progress: {
      ...progress,
      completedStepIds,
      currentStepIndex: nextIndex,
      updatedAt: now.toISOString(),
    },
    advanced: true,
    message: 'Decision recorded.',
  };
}

export function isScenarioProgressComplete(
  progress: ScenarioProgressState,
  scenario: DiagnosticScenario,
): boolean {
  return scenario.decisionTree.every((step) => progress.completedStepIds.includes(step.id));
}

/**
 * Save the progress state to **localStorage** (the original behaviour).
 * Returns `true` on success, `false` if storage is unavailable.
 */
export function saveScenarioProgressLocal(storage: StorageLike | null, progress: ScenarioProgressState): boolean {
  if (!storage) return false;
  try {
    storage.setItem(
      scenarioProgressStorageKey(progress.userId, progress.vehicleId, progress.scenarioId),
      JSON.stringify(progress),
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Load progress from **localStorage**.
 */
export function loadScenarioProgressLocal(
  storage: StorageLike | null,
  userId: string,
  vehicleId: string,
  scenarioId: string,
): ScenarioProgressState | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(scenarioProgressStorageKey(userId, vehicleId, scenarioId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ScenarioProgressState>;
    if (
      parsed.version !== 1 ||
      parsed.userId !== userId ||
      parsed.vehicleId !== vehicleId ||
      parsed.scenarioId !== scenarioId ||
      typeof parsed.currentStepIndex !== 'number' ||
      !Array.isArray(parsed.completedStepIds) ||
      !parsed.completedStepIds.every((id) => typeof id === 'string')
    ) {
      return null;
    }
    return {
      version: 1,
      userId,
      vehicleId,
      scenarioId,
      currentStepIndex: Math.max(0, Math.floor(parsed.currentStepIndex)),
      completedStepIds: [...parsed.completedStepIds],
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      simulated: true,
    };
  } catch {
    return null;
  }
}

/**
 * ----------------------------------------------------------------------------------------------
 * Appwrite‑backed operations.
 *
 * These functions use the Appwrite SDK (`databases` instance) to persist
 * the progress state server‑side.  The `userId` is derived from the
 * authenticated Appwrite session – callers must obtain it via
 * `appwriteAuth.getCurrentUser()` before invoking these functions.
 *
 * Ownership is enforced by including `userId` in every document and
 * checking it on every read/write.  The Appwrite collection RBAC should
 * be set to `read/write` only for `$owner` (the authenticated user).
 *
 * Migration note: if a user already has progress in localStorage, the
 * recommended flow is:
 *   1. Log in / obtain `userId` from Appwrite.
 *   2. Call `loadScenarioProgressFromAppwrite`.  If a document exists,
 *      keep the server copy and optionally delete the local copy.
 *   3. If no server document exists, call `saveScenarioProgressToAppwrite`
 *      which will create one; the UI may then choose to clear the local
 *      record or keep it as a fallback.
 * ---------------------------------------------------------------------------------------------- */

import { ID } from 'appwrite';

export interface AppwriteProgressResult {
  progress: ScenarioProgressState;
  created: boolean; // `true` if a new document was created, `false` if an existing one was updated
}

/**
 * Persist the progress state to Appwrite.
 *
 * @param databases   the Appwrite `Databases` instance (from `src/lib/appwrite.ts`).
 * @param databaseId  the Appwrite database ID (e.g. `'autofix-ai-db'`).
 * @param userId      authenticated user's `$id`; must not be `undefined`.
 * @param vehicleId   the vehicle identifier (e.g. `'corolla-2004-1zz-fe'`).
 * @param scenarioId  the scenario identifier (e.g. `'misfire_cyl1'`).
 * @param progress    the progress state to persist.
 *
 * @returns an object with the persisted `progress` and a boolean `created`
 *          indicating whether a new document was created (`true`) or an
 *          existing one was updated (`false`).
 */
export async function saveScenarioProgressToAppwrite(
  databases: import('appwrite').Databases,
  databaseId: string,
  userId: string,
  vehicleId: string,
  scenarioId: string,
  progress: ScenarioProgressState
): Promise<AppwriteProgressResult> {
  // Build the document data matching the exact Appwrite table schema:
  // userId, vehicleId, scenarioId, progressData (longtext), status (optional), createdAt, updatedAt
  const now = new Date();
  const document = {
    userId,
    vehicleId,
    scenarioId,
    progressData: JSON.stringify({
      version: progress.version,
      currentStepIndex: progress.currentStepIndex,
      completedStepIds: [...progress.completedStepIds],
      simulated: progress.simulated,
    }),
    status: undefined,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    simulated: true,
  };

  // Try to find an existing document for this user/vehicle/scenario
  // so we can update it instead of creating a duplicate.
  const existing = await databases.listDocuments(
    databaseId,
    'diagnostic_scenario_progress',
    [Query.equal('userId', userId), Query.equal('vehicleId', vehicleId), Query.equal('scenarioId', scenarioId)]
  );

  if (existing.documents.length > 0) {
    // Update the first matching document.
    const existingId = existing.documents[0].$id;
    await databases.updateDocument(databaseId, 'diagnostic_scenario_progress', existingId, document);
    return { progress, created: false };
  } else {
    // Create a new document with a deterministic ID format.
    const docId = `scenario-prog-${userId}-${vehicleId}-${scenarioId}`;
    await databases.createDocument(databaseId, 'diagnostic_scenario_progress', docId, document);
    return { progress, created: true };
  }
}

/**
 * Load the progress state from Appwrite for the authenticated user.
 *
 * If no document matches the user/vehicle/scenario combination, returns
 * `null` – the caller can then fall back to localStorage or create a fresh
 * state.
 */
export async function loadScenarioProgressFromAppwrite(
  databases: import('appwrite').Databases,
  databaseId: string,
  userId: string,
  vehicleId: string,
  scenarioId: string,
): Promise<ScenarioProgressState | null> {
  const { documents } = await databases.listDocuments(
    databaseId,
    'diagnostic_scenario_progress',
    [Query.equal('userId', userId), Query.equal('vehicleId', vehicleId), Query.equal('scenarioId', scenarioId)]
  );
  if (documents.length === 0) return null;

  const doc = documents[0];
  // Ownership sanity‑check – Appwrite RBAC should already prevent cross‑user
  // reads, but we double‑check here as defense‑in‑depth.
  if (doc.userId !== userId) return null;

  // Parse progressData JSON if present, otherwise build a default state.
  if (doc.progressData && typeof doc.progressData === 'string') {
    try {
      const data = JSON.parse(doc.progressData);
      // All fields explicitly set with definite values
      return {
        version: data.version != null ? data.version : 1,
        userId: doc.userId,
        vehicleId: doc.vehicleId,
        scenarioId: doc.scenarioId,
        currentStepIndex: data.currentStepIndex != null ? data.currentStepIndex : 0,
        completedStepIds: data.completedStepIds != null ? [...data.completedStepIds] : [],
        updatedAt: doc.updatedAt != null ? doc.updatedAt : new Date().toISOString(),
        simulated: true,
      };
    } catch {
      // If JSON parsing fails, fall through to default below.
    }
  }

  // Default return when no progressData or JSON parse failure.
  return {
    version: 1,
    userId: doc.userId,
    vehicleId: doc.vehicleId,
    scenarioId: doc.scenarioId,
    currentStepIndex: 0,
    completedStepIds: [],
    updatedAt: doc.updatedAt || new Date().toISOString(),
    simulated: true,
  };
}

/**
 * Load progress from localStorage (original behaviour, kept for API compatibility).
 * UI components import `loadScenarioProgress` from this module.
 */
export function loadScenarioProgress(
  storage: import('./storage').StorageLike | null,
  userId: string,
  vehicleId: string,
  scenarioId: string
): ScenarioProgressState | null {
  return loadScenarioProgressLocal(storage, userId, vehicleId, scenarioId);
}

/** Save progress to localStorage (original behaviour, kept for API compatibility). */
export function saveScenarioProgress(
  storage: import('./storage').StorageLike | null,
  progress: ScenarioProgressState
): boolean {
  return saveScenarioProgressLocal(storage, progress);
}

/** Delete the progress document from Appwrite (if it exists). */
export async function deleteScenarioProgressFromAppwrite(
  databases: import('appwrite').Databases,
  databaseId: string,
  userId: string,
  vehicleId: string,
  scenarioId: string
): Promise<boolean> {
  const { documents } = await databases.listDocuments(
    databaseId,
    'diagnostic_scenario_progress',
    [Query.equal('userId', userId), Query.equal('vehicleId', vehicleId), Query.equal('scenarioId', scenarioId)]
  );
  if (documents.length === 0) return false;

  const docId = documents[0].$id;
  try {
    await databases.deleteDocument(databaseId, 'diagnostic_scenario_progress', docId);
    return true;
  } catch {
    return false;
  }
}

/** ----------------------------------------------------------------------
 *  Helper: merge local progress into Appwrite (safe migration).
 *
 *  This function is intended for the "post‑login migration" flow:
 *  1. Read the user's local progress (via `loadScenarioProgressLocal`).
 *  2. If a local record exists, attempt `saveScenarioProgressToAppwrite`.
 *  3. If the server write succeeds, the caller may optionally remove the
 *     local record (or keep it as a fallback until the next sync).
 * 4. If the write fails, keep the local record untouched and surface a
 *    transient error; the next retry will attempt again.
 * ---------------------------------------------------------------------- */
export async function migrateLocalProgressToAppwrite(
  databases: import('appwrite').Databases,
  databaseId: string,
  userId: string,
  vehicleId: string,
  scenarioId: string,
  localStorage: StorageLike | null,
  now: Date = new Date()
): Promise<{ migrated: boolean; fromLocal: boolean; message: string }> {
  // Step 1: read local progress
  const localProgress = loadScenarioProgressLocal(localStorage, userId, vehicleId, scenarioId);
  if (!localProgress) {
    return { migrated: false, fromLocal: false, message: 'No local progress record found.' };
  }

  // Step 2: attempt to persist to Appwrite
  try {
    const result = await saveScenarioProgressToAppwrite(
      databases,
      databaseId,
      userId,
      vehicleId,
      scenarioId,
      localProgress
    );
    // If the server created a new document or updated an existing one,
    // we consider the migration successful.
    if (result.created || !result.created) {
      // Optionally remove the local record now that it is on the server.
      // We do NOT remove it automatically – the UI can offer a "Clear
      // local data" button, but doing it here would risk data loss if the
      // server write was only partially successful.
      return {
        migrated: true,
        fromLocal: true,
        message: `Progress migrated to Appwrite (document ${result.created ? 'created' : 'updated'}). Local copy preserved for fallback.`,
      };
    } else {
      return { migrated: false, fromLocal: true, message: 'Unexpected result from Appwrite write.' };
    }
  } catch (err: any) {
    // Preserve the local record – the user can retry later.
    return {
      migrated: false,
      fromLocal: true,
      message: `Migration failed: ${err.message}. Local progress is preserved.`,
    };
  }
}