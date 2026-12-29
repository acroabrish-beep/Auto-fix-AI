import { COROLLA_VEHICLE_IDENTITY } from '../workshop/corolla/corollaData';
import type { DiagnosticScenario } from './types';
import type { StorageLike } from './storage';
import { storageKeySegment } from './storage';
import { Query } from 'appwrite';

export const COROLLA_DIAGNOSTIC_VEHICLE_ID = 'corolla-2004-1zz-fe';
export const DIAGNOSTIC_WORKFLOW_STORAGE_PREFIX = 'autofix.diagnostic-workflow.v1';
export const DIAGNOSTIC_REPORTS_STORAGE_PREFIX = 'autofix.diagnostic-reports.v1';

export const WORKFLOW_STAGES = [
  {
    id: 'customer_complaint',
    label: 'Customer Complaint',
    description: 'Record the customer concern and operating conditions.',
  },
  {
    id: 'vehicle_identification',
    label: 'Vehicle Identification',
    description: 'Confirm 2004 Corolla ZZE130 / 1ZZ-FE and the current vehicle configuration.',
  },
  {
    id: 'initial_inspection',
    label: 'Initial Inspection',
    description: 'Complete safe visual and basic checks before testing.',
  },
  {
    id: 'obd_scan',
    label: 'OBD-II Scan',
    description: 'Use the Simulation Mode adapter to capture simulated DTCs and data.',
  },
  {
    id: 'dtc_interpretation',
    label: 'DTC Interpretation',
    description: 'Read the DTC meaning and avoid treating a code as proof of a failed part.',
  },
  {
    id: 'diagnostic_testing',
    label: 'Diagnostic Testing',
    description: 'Follow manual-guided checks and measurements for the trouble areas.',
  },
  {
    id: 'fault_confirmation',
    label: 'Fault Confirmation',
    description: 'Confirm the root cause with repeatable evidence before repair.',
  },
  {
    id: 'repair_planning',
    label: 'Repair Planning',
    description: 'Plan the repair from the confirmed cause and verified sources.',
  },
  {
    id: 'repair_procedure',
    label: 'Repair Procedure',
    description: 'Use the applicable verified source procedure; mark unavailable sources honestly.',
  },
  {
    id: 'post_repair_scan',
    label: 'Post-Repair Scan',
    description: 'Perform simulated post-repair scan checks after the verified repair.',
  },
  {
    id: 'verification',
    label: 'Verification',
    description: 'Verify repair outcome, readiness monitors, and absence of returning DTCs.',
  },
  {
    id: 'final_service_report',
    label: 'Final Service Report',
    description: 'Generate and save the clearly labelled simulated training service report.',
  },
] as const;

export type WorkflowStageId = (typeof WORKFLOW_STAGES)[number]['id'];

export interface DiagnosticWorkflowState {
  version: 1;
  userId: string;
  vehicleId: string;
  workflowId: string;
  completedStages: WorkflowStageId[];
  notes: Partial<Record<WorkflowStageId, string>>;
  updatedAt: string;
  simulated: true;
}

export interface CompleteStageResult {
  state: DiagnosticWorkflowState;
  completed: boolean;
  message: string;
}

export function workflowStorageKey(
  userId: string,
  vehicleId: string,
  workflowId: string,
): string {
  return `${DIAGNOSTIC_WORKFLOW_STORAGE_PREFIX}:${storageKeySegment(userId)}:${storageKeySegment(vehicleId)}:${storageKeySegment(workflowId)}`;
}

export function serviceReportsStorageKey(userId: string, vehicleId: string): string {
  return `${DIAGNOSTIC_REPORTS_STORAGE_PREFIX}:${storageKeySegment(userId)}:${storageKeySegment(vehicleId)}`;
}

export function createWorkflowState(input: {
  userId: string;
  vehicleId: string;
  workflowId: string;
  now?: Date;
}): DiagnosticWorkflowState {
  return {
    version: 1,
    userId: input.userId,
    vehicleId: input.vehicleId,
    workflowId: input.workflowId,
    completedStages: [],
    notes: {},
    updatedAt: (input.now ?? new Date()).toISOString(),
    simulated: true,
  };
}

export function getNextWorkflowStage(state: DiagnosticWorkflowState) {
  return WORKFLOW_STAGES.find((stage) => !state.completedStages.includes(stage.id)) ?? null;
}

export function completeWorkflowStage(
  state: DiagnosticWorkflowState,
  stageId: WorkflowStageId,
  now: Date = new Date(),
): CompleteStageResult {
  if (state.completedStages.includes(stageId)) {
    return { state, completed: false, message: 'That workflow stage is already complete.' };
  }
  const next = getNextWorkflowStage(state);
  if (!next || next.id !== stageId) {
    return {
      state,
      completed: false,
      message: next
        ? `Complete "${next.label}" next; workflow stages must progress in order.`
        : 'All workflow stages are already complete.',
    };
  }
  return {
    state: {
      ...state,
      completedStages: [...state.completedStages, stageId],
      updatedAt: now.toISOString(),
      simulated: true,
    },
    completed: true,
    message: `Completed stage: ${next.label}.`,
  };
}

export function setWorkflowNote(
  state: DiagnosticWorkflowState,
  stageId: WorkflowStageId,
  note: string,
  now: Date = new Date(),
): DiagnosticWorkflowState {
  return {
    ...state,
    notes: {
      ...state.notes,
      [stageId]: note.slice(0, 2000),
    },
    updatedAt: now.toISOString(),
    simulated: true,
  };
}

export function isWorkflowComplete(state: DiagnosticWorkflowState): boolean {
  return WORKFLOW_STAGES.every((stage) => state.completedStages.includes(stage.id));
}

/** ----------------------------------------------------------------------
 *  LocalStorage helpers (identical to the original implementation).
 *  Kept for backwards compatibility; the new Appwrite‑backed functions
 *  are in the `saveWorkflowStateToAppwrite` / `loadWorkflowStateFromAppwrite`
 *  pair below.
 * ---------------------------------------------------------------------- */

/** Persist the workflow state to localStorage. */
export function saveWorkflowStateLocal(
  storage: StorageLike | null,
  state: DiagnosticWorkflowState,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(workflowStorageKey(state.userId, state.vehicleId, state.workflowId), JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** Load the workflow state from localStorage. */
export function loadWorkflowStateLocal(
  storage: StorageLike | null,
  userId: string,
  vehicleId: string,
  workflowId: string,
): DiagnosticWorkflowState | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(workflowStorageKey(userId, vehicleId, workflowId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DiagnosticWorkflowState>;
    if (
      parsed.version !== 1 ||
      parsed.userId !== userId ||
      parsed.vehicleId !== vehicleId ||
      parsed.workflowId !== workflowId ||
      !Array.isArray(parsed.completedStages) ||
      !parsed.completedStages.every((id) => typeof id === 'string' && /^(customer_complaint|vehicle_identification|initial_inspection|obd_scan|dtc_interpretation|diagnostic_testing|fault_confirmation|repair_planning|repair_procedure|post_repair_scan|verification|final_service_report)$/.test(id))
    ) {
      return null;
    }
    const notes: Partial<Record<WorkflowStageId, string>> = {};
    if (parsed.notes && typeof parsed.notes === 'object') {
      for (const [key, value] of Object.entries(parsed.notes)) {
        if (/^(customer_complaint|vehicle_identification|initial_inspection|obd_scan|dtc_interpretation|diagnostic_testing|fault_confirmation|repair_planning|repair_procedure|post_repair_scan|verification|final_service_report)$/.test(key) && typeof value === 'string') {
          notes[key as WorkflowStageId] = value.slice(0, 2000);
        }
      }
    }
    return {
      version: 1,
      userId,
      vehicleId,
      workflowId: parsed.workflowId,
      completedStages: [...parsed.completedStages] as WorkflowStageId[],
      notes,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      simulated: true,
    };
  } catch {
    return null;
  }
}

/** ----------------------------------------------------------------------
 *  Appwrite‑backed operations for the repair workflow.
 *
 *  The same pattern as the scenario‑progress adapter is used:
 *  * `saveWorkflowStateToAppwrite` – create or update the document.
 *  * `loadWorkflowStateFromAppwrite` – read the document for the
 *    authenticated user.
 *  * `deleteWorkflowStateFromAppwrite` – remove the document.
 *  * `migrateLocalWorkflowToAppwrite` – move existing local data to
 *    the server after login.
 * ---------------------------------------------------------------------- */

import { ID } from 'appwrite';

export interface AppwriteWorkflowResult {
  state: DiagnosticWorkflowState;
  created: boolean; // true if a new document was created
}

/**
 * Persist the workflow state to Appwrite (`repair_workflow` collection).
 *
 * The function first checks whether a document already exists for the
 * given user / vehicle / workflow. If it does, the document is updated;
 * otherwise a new document is created. Ownership is encoded via the
 * `userId` field, and the caller must supply the authenticated user's
 * `$id` obtained from `appwriteAuth.getCurrentUser()`.
 *
 * The payload uses `workflowId` (stable identifier) and `workflowData`
 * (JSON-serialised workflow state) to match the Appwrite table schema.
 */
export async function saveWorkflowStateToAppwrite(
  databases: import('appwrite').Databases,
  databaseId: string,
  userId: string,
  workflowId: string,  // stable workflow identifier
  vehicleId: string,
  state: DiagnosticWorkflowState,
): Promise<AppwriteWorkflowResult> {
  // Build the document payload matching the exact Appwrite table schema:
  // userId, vehicleId, workflowId, workflowData (longtext), status, createdAt, updatedAt
  const now = new Date();
  const payload = {
    userId,
    vehicleId,
    workflowId,
    workflowData: JSON.stringify({
      version: state.version,
      completedStages: [...state.completedStages],
      notes: { ...state.notes },
      simulated: state.simulated,
    }),
    status: undefined,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    simulated: true,
  };

  // Check for an existing document matching user/vehicle/workflow.
  const existing = await databases.listDocuments(
    databaseId,
    'repair_workflow',
    [Query.equal('userId', userId), Query.equal('vehicleId', vehicleId), Query.equal('workflowId', workflowId)]
  );

  if (existing.documents.length > 0) {
    const docId = existing.documents[0].$id;
    await databases.updateDocument(databaseId, 'repair_workflow', docId, payload);
    return { state, created: false };
  } else {
    // Use a deterministic ID so we can reference it later without a separate lookup.
    const docId = `workflow-${userId}-${vehicleId}-${workflowId}`;
    await databases.createDocument(databaseId, 'repair_workflow', docId, payload);
    return { state, created: true };
  }
}

/** Load the workflow state from Appwrite for the authenticated user. */
export async function loadWorkflowStateFromAppwrite(
  databases: import('appwrite').Databases,
  databaseId: string,
  userId: string,
  vehicleId: string,
  workflowId: string,
): Promise<DiagnosticWorkflowState | null> {
  const { documents } = await databases.listDocuments(
    databaseId,
    'repair_workflow',
    [Query.equal('userId', userId), Query.equal('vehicleId', vehicleId), Query.equal('workflowId', workflowId)]
  );
  if (documents.length === 0) return null;

  const doc = documents[0];
  if (doc.userId !== userId) return null; // ownership check

  // Parse workflowData JSON if present.
  if (doc.workflowData && typeof doc.workflowData === 'string') {
    try {
      const data = JSON.parse(doc.workflowData);
      // All fields explicitly set with definite values
      return {
        version: data.version != null ? data.version : 1,
        userId: doc.userId,
        vehicleId: doc.vehicleId,
        workflowId: data.workflowId != null ? data.workflowId : doc.workflowId,
        completedStages: data.completedStages != null ? [...data.completedStages] : [],
        // Re-build notes from parsed data
        notes: (() => {
          const n: Record<string, string> = {};
          if (data.notes && typeof data.notes === 'object') {
            for (const [key, value] of Object.entries(data.notes)) {
              if (/^(customer_complaint|vehicle_identification|initial_inspection|obd_scan|dtc_interpretation|diagnostic_testing|fault_confirmation|repair_planning|repair_procedure|post_repair_scan|verification|final_service_report)$/.test(key) && typeof value === 'string') {
                n[key] = value.slice(0, 2000);
              }
            }
          }
          return n;
        })(),
        updatedAt: doc.updatedAt != null ? doc.updatedAt : new Date().toISOString(),
        simulated: true,
      };
    } catch {
      // If JSON parsing fails, fall through to defaults below.
    }
  }

  // Default return when no workflowData or JSON parse failure.
  return {
    version: 1,
    userId: doc.userId,
    vehicleId: doc.vehicleId,
    workflowId: doc.workflowId,
    completedStages: [],
    notes: {},
    updatedAt: doc.updatedAt || new Date().toISOString(),
    simulated: true,
  };
}

/** Delete the workflow document from Appwrite (if it exists). */
export async function deleteWorkflowStateFromAppwrite(
  databases: import('appwrite').Databases,
  databaseId: string,
  userId: string,
  vehicleId: string,
  workflowId: string
): Promise<boolean> {
  const { documents } = await databases.listDocuments(
    databaseId,
    'repair_workflow',
    [Query.equal('userId', userId), Query.equal('vehicleId', vehicleId), Query.equal('workflowId', workflowId)]
  );
  if (documents.length === 0) return false;

  const docId = documents[0].$id;
  try {
    await databases.deleteDocument(databaseId, 'repair_workflow', docId);
    return true;
  } catch {
    return false;
  }
}

/** ----------------------------------------------------------------------
 *  Safe migration of existing local workflow data to Appwrite.
 *
 *  Recommended flow after a user logs in:
 *    1. `loadWorkflowStateLocal` reads the browser copy.
 *    2. `migrateLocalWorkflowToAppwrite` attempts to write to Appwrite.
 *    3. If the server write succeeds, the UI can optionally clear the
 *       local copy; otherwise the local copy remains as a fallback.
 * ---------------------------------------------------------------------- */
export async function migrateLocalWorkflowToAppwrite(
  databases: import('appwrite').Databases,
  databaseId: string,
  userId: string,
  vehicleId: string,
  workflowId: string,
  localStorage: StorageLike | null,
  now: Date = new Date()
): Promise<{ migrated: boolean; fromLocal: boolean; message: string }> {
  // Step 1: read local workflow state
  const localState = loadWorkflowStateLocal(localStorage, userId, vehicleId, workflowId);
  if (!localState) {
    return { migrated: false, fromLocal: false, message: 'No local workflow record found.' };
  }

  // Step 2: attempt to persist to Appwrite
  try {
    const result = await saveWorkflowStateToAppwrite(
      databases,
      databaseId,
      userId,
      workflowId,
      vehicleId,
      localState
    );
    // Success – the local copy may now be considered synced.
    // The caller can decide to keep or discard the local copy.
    return {
      migrated: true,
      fromLocal: true,
      message: `Workflow migrated to Appwrite ${result.created ? 'created' : 'updated'}. Local copy preserved for fallback.`,
    };
  } catch (err: any) {
    // Preserve the local record – retry later if desired.
    return {
      migrated: false,
      fromLocal: true,
      message: `Migration failed: ${err.message}. Local workflow data is preserved.`,
    };
  }
}

/** ----------------------------------------------------------------------
 *  Service‑report persistence (Appwrite `service_reports` collection).
 *  The same pattern is followed: create / update / load / delete, all
 *  keyed by `userId` so that RBAC can enforce per‑user ownership.
 * ---------------------------------------------------------------------- */

export interface AppwriteReportResult {
  report: import('./workflow').ServiceReportRecord;
  created: boolean;
}

/** Persist a service report to Appwrite. */
export async function saveServiceReportToAppwrite(
  databases: import('appwrite').Databases,
  databaseId: string,
  userId: string,
  vehicleId: string,
  workflowId: string,  // stable report identifier
  report: import('./workflow').ServiceReportRecord,
): Promise<AppwriteReportResult> {
  const payload = {
    userId,
    vehicleId,
    reportId: workflowId,  // Use workflowId field as reportId in the schema
    title: report.title,
    reportData: JSON.stringify({
      id: report.id,
      userId: report.userId,
      vehicleId: report.vehicleId,
      workflowId: report.workflowId,
      scenarioTitle: report.scenarioTitle,
      title: report.title,
      createdAt: report.createdAt,
      status: report.status,
      simulated: report.simulated,
      sections: report.sections,
      disclaimer: report.disclaimer,
    }),
    createdAt: report.createdAt,
    status: report.status,
    simulated: report.simulated,
  };

  const existing = await databases.listDocuments(
    databaseId,
    'service_reports',
    [Query.equal('userId', userId), Query.equal('vehicleId', vehicleId), Query.equal('reportId', workflowId)]
  );

  if (existing.documents.length > 0) {
    const docId = existing.documents[0].$id;
    await databases.updateDocument(databaseId, 'service_reports', docId, payload);
    return { report, created: false };
  } else {
    const docId = `report-${userId}-${vehicleId}-${workflowId}`;
    await databases.createDocument(databaseId, 'service_reports', docId, payload);
    return { report, created: true };
  }
}

/** Load the most recent service report for the authenticated user. */
export async function loadLastServiceReportFromAppwrite(
  databases: import('appwrite').Databases,
  databaseId: string,
  userId: string,
  vehicleId: string,
  workflowId: string,
): Promise<import('./workflow').ServiceReportRecord | null> {
  const { documents } = await databases.listDocuments(
    databaseId,
    'service_reports',
    [Query.equal('userId', userId), Query.equal('vehicleId', vehicleId), Query.equal('reportId', workflowId)]
  );
  if (documents.length === 0) return null;
  const doc = documents[0];
  if (doc.userId !== userId) return null;

  // Parse reportData JSON if present.
  if (doc.reportData && typeof doc.reportData === 'string') {
    try {
      const data = JSON.parse(doc.reportData);
      // All fields explicitly set with definite values
      return {
        id: data.id || doc.$id,
        userId: data.userId || doc.userId,
        vehicleId: data.vehicleId || doc.vehicleId,
        workflowId: data.workflowId || doc.reportId,
        scenarioTitle: data.scenarioTitle || doc.scenarioTitle || '',
        title: data.title || doc.title,
        createdAt: data.createdAt || doc.createdAt,
        status: data.status || doc.status,
        simulated: true,
        sections: data.sections || doc.sections || [],
        disclaimer: data.disclaimer || doc.disclaimer,
      };
    } catch {
      // Keep defaults below.
    }
  }

  // Default return when no reportData or JSON parse failure.
  return {
    id: doc.$id,
    userId: doc.userId,
    vehicleId: doc.vehicleId,
    workflowId: doc.reportId,
    scenarioTitle: doc.scenarioTitle || '',
    title: doc.title,
    createdAt: doc.createdAt,
    status: doc.status,
    simulated: doc.simulated,
    sections: doc.sections || [],
    disclaimer: doc.disclaimer,
  };
}

/** Service report record generated from the workflow. */
export interface ServiceReportRecord {
  id: string;
  userId: string;
  vehicleId: string;
  workflowId: string;
  scenarioTitle: string;
  title: string;
  createdAt: string;
  status: string;
  simulated: true;
  sections: unknown[];
  disclaimer: string;
}

/** Generate a service report from the workflow state and scenario. */
export function generateServiceReport(
  state: DiagnosticWorkflowState,
  scenario: DiagnosticScenario
): ServiceReportRecord | null {
  if (!isWorkflowComplete(state)) {
    return null;
  }
  return {
    id: `report-${state.userId}-${state.vehicleId}-${state.workflowId}`,
    userId: state.userId,
    vehicleId: state.vehicleId,
    workflowId: state.workflowId,
    scenarioTitle: scenario.title,
    title: `Service Report: ${scenario.title}`,
    createdAt: new Date().toISOString(),
    status: 'completed',
    simulated: true,
    sections: [],
    disclaimer:
      'SIMULATION MODE: This is a training record only. No real vehicle repair order was created.',
  };
}

/** Save the service report to localStorage (original behaviour, kept for API compatibility). */
export function saveServiceReport(
  storage: import('./storage').StorageLike | null,
  report: import('./workflow').ServiceReportRecord
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(
      serviceReportsStorageKey(report.userId, report.vehicleId),
      JSON.stringify(report)
    );
    return true;
  } catch {
    return false;
  }
}

/** Load the most recent service report from localStorage (original behaviour). */
export function loadLastServiceReportLocal(
  storage: import('./storage').StorageLike | null,
  userId: string,
  vehicleId: string
): import('./workflow').ServiceReportRecord | null {
  if (!storage) return null;
  try {
    const key = serviceReportsStorageKey(userId, vehicleId);
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ServiceReportRecord>;
    if (
      !parsed.title ||
      !parsed.disclaimer ||
      !parsed.workflowId
    ) {
      return null;
    }
    return {
      id: parsed.id || '',
      userId: parsed.userId || userId,
      vehicleId: parsed.vehicleId || vehicleId,
      workflowId: parsed.workflowId,
      scenarioTitle: parsed.scenarioTitle || '',
      title: parsed.title,
      createdAt: parsed.createdAt || new Date().toISOString(),
      status: parsed.status || 'completed',
      simulated: true,
      sections: parsed.sections || [],
      disclaimer: parsed.disclaimer,
    } as ServiceReportRecord;
  } catch {
    return null;
  }
}

/** Delete a service report from localStorage (original behaviour). */
export function deleteServiceReportLocal(
  storage: import('./storage').StorageLike | null,
  userId: string,
  vehicleId: string
): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(serviceReportsStorageKey(userId, vehicleId));
    return true;
  } catch {
    return false;
  }
}

/** Load the workflow state from localStorage (original behaviour, kept for API compatibility). */
export function loadWorkflowState(
  storage: import('./storage').StorageLike | null,
  userId: string,
  vehicleId: string,
  workflowId: string
): import('./workflow').DiagnosticWorkflowState | null {
  return loadWorkflowStateLocal(storage, userId, vehicleId, workflowId);
}

/** Save the workflow state to localStorage (original behaviour, kept for API compatibility). */
export function saveWorkflowState(
  storage: import('./storage').StorageLike | null,
  state: import('./workflow').DiagnosticWorkflowState
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(workflowStorageKey(state.userId, state.vehicleId, state.workflowId), JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** Delete a service report document from Appwrite. */
export async function deleteServiceReportFromAppwrite(
  databases: import('appwrite').Databases,
  databaseId: string,
  userId: string,
  vehicleId: string,
  workflowId: string
): Promise<boolean> {
  const { documents } = await databases.listDocuments(
    databaseId,
    'service_reports',
    [Query.equal('userId', userId), Query.equal('vehicleId', vehicleId), Query.equal('reportId', workflowId)]
  );
  if (documents.length === 0) return false;

  const docId = documents[0].$id;
  try {
    await databases.deleteDocument(databaseId, 'service_reports', docId);
    return true;
  } catch {
    return false;
  }
}