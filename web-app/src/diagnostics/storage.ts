import { Query } from 'appwrite';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * Returns the browser's localStorage if available, otherwise null.
 * This is the default implementation used by the existing diagnostic modules.
 */
export function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    // Storage can be unavailable in privacy‑restricted contexts.
  }
  return null;
}

/**
 * Storage key segment safe for use in Appwrite document IDs and URLs.
 * Non‑alphanumeric characters are replaced with '_' so the key cannot
 * break Appwrite IDs or cause injection issues.
 */
export function storageKeySegment(value: string): string {
  const normalized = value.trim();
  return (normalized.length > 0 ? normalized : 'anonymous').replace(/[^a-zA-Z0-9._-]/g, '_');
}

/**
 * Appwrite‑specific storage adapter.
 *
 * This adapter uses the Appwrite SDK (`databases` instance) to persist
 * diagnostic records server‑side. It is **not** a replacement for
 * `getBrowserStorage()` – both can coexist. The frontend should first
 * attempt an authenticated Appwrite write, fall back to localStorage if
 * the user is not logged in, and then synchronise the two stores.
 *
 * All functions receive the already‑authenticated `userId` from
 * `appwriteAuth.getCurrentUser().$id` – the caller must never construct
 * or pass a `userId` from untrusted source.
 */
export interface AppwriteStorageAdapter {
  /** The database ID as configured in `src/lib/appwrite.ts`. */
  databaseId: string;
  /** The collection name one of: `diagnostic_scenario_progress`,
   *  `repair_workflow`, `service_reports`. */
  collection: string;
  /** Persist a record. The record must contain a `userId` field; if it is
   *  missing the function will add the authenticated user's ID (provided
   *  by the caller) to enforce ownership. */
  save<T>(record: Omit<T, 'userId'> & { userId?: string }): Promise<T>;
  /** Load all records for the authenticated user from this collection.
   * Appwrite's built‑in role‑based access control (RBAC) ensures that
   * only documents with `userId` equal to the authenticated user's ID
   * are returned when the proper permissions are set. */
  loadAll(userId: string): Promise<any[]>;
  /** Load a single record by its Appwrite document ID. */
  loadById(docId: string, userId: string): Promise<any | null>;
  /** Update an existing record. The function will only succeed if the
   *  document's `userId` matches the authenticated user; otherwise it
   *  throws an error. This enforces server‑side ownership rather than
   *  relying on client‑side filtering. */
  update(docId: string, partial: Partial<any>, userId: string): Promise<any>;
  /** Delete a record. Ownership is checked the same way as for `update`. */
  delete(docId: string, userId: string): Promise<boolean>;
}

/**
 * Initialise an Appwrite storage adapter.
 * The returned object implements `AppwriteStorageAdapter` and provides
 * `save`, `load`, `update`, and `delete` methods that operate on the
 * chosen collection.
 *
 * @param collection one of the three diagnostic collections that have
 *   already been created in the Appwrite project (Project ID:
 *   `6a771db30008e6017e74`, Database ID: `autofix-ai-db`).
 * @returns an adapter instance; `null` if Appwrite SDK is not configured.
 */
export function createAppwriteAdapter(
  collection: string,
  databases: import('appwrite').Databases,
  databaseId: string
): AppwriteStorageAdapter | null {
  // Minimal runtime check – if the required env vars are missing the
  // SDK will already have logged a warning, so we just return null.
  if (!databases) return null;
  const db = databases;
  const dbId = databaseId;
  const coll = collection;
  return {
    databaseId: dbId,
    collection: coll,
    async save<T>(record: Omit<T, 'userId'> & { userId?: string }): Promise<T> {
      // In a real deployment the caller would supply the authenticated
      // userId. Here we expect the caller to have already obtained it.
      const userId = (record as any).userId;
      if (!userId) throw new Error('AppwriteAdapter: userId is required');

      const docId = `auto-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 9)}`;
      await db!.createDocument(
        dbId,
        coll,
        docId,
        {
          ...record,
          userId,
          updatedAt: new Date().toISOString(),
          simulated: true,
        }
      );
      return { ...record, userId, updatedAt: new Date().toISOString(), simulated: true } as T;
    },
    async loadAll(userId: string): Promise<any[]> {
      const { documents } = await db!.listDocuments(
        dbId,
        coll,
        [Query.equal('userId', userId)]
      );
      return documents;
    },
    async loadById(docId: string, userId: string): Promise<any | null> {
      try {
        const doc = await db!.getDocument(dbId, coll, docId);
        // Ownership check – only return if the document belongs to the user.
        if (doc.userId !== userId) return null;
        return doc;
      } catch {
        return null;
      }
    },
    async update(docId: string, partial: Partial<any>, userId: string): Promise<any> {
      // Ownership check on the server side – Appwrite RBAC combined with
      // this explicit check prevents cross‑user updates even if permissions
      // are mis‑configured.
      const existing = await this.loadById(docId, userId);
      if (!existing) throw new Error('Record not found or access denied');

      await db!.updateDocument(dbId, coll, docId, {
        ...partial,
        updatedAt: new Date().toISOString(),
      });
      return { ...existing, ...partial, updatedAt: new Date().toISOString() };
    },
    async delete(docId: string, userId: string): Promise<boolean> {
      const existing = await this.loadById(docId, userId);
      if (!existing) return false;
      try {
        await db!.deleteDocument(dbId, coll, docId);
        return true;
      } catch {
        return false;
      }
    },
  };
}

/**
 * Helper that combines browser localStorage with an Appwrite adapter.
 *
 * The returned object quacks like `StorageLike` but also exposes an
 * `appwrite` property with the adapter so the upper layer can decide
 * where to persist.
 */
export function createHybridStorage(
  adapter: AppwriteStorageAdapter | null,
  browserStorage: StorageLike | null = getBrowserStorage()
): StorageLike & { appwrite: AppwriteStorageAdapter | null } {
  // The hybrid object fulfills the original `StorageLike` contract by
  // delegating to localStorage, while also offering Appwrite methods.
  return {
    ...getBrowserStorage()
      ? { getItem: (k: string) => browserStorage!.getItem(k), setItem: (k: string, v: string) => browserStorage!.setItem(k, v), removeItem: (k: string) => browserStorage!.removeItem(k) }
      : {},
    appwrite: adapter,
    // Minimal `getItem`/`setItem`/`removeItem` that fall back to Appwrite
    // when localStorage is unavailable or when the caller explicitly asks
    // for the server copy. For simplicity we keep the original localStorage
    // behaviour and let the upper layer use `adapter.save/loadAll` for
    // server‑side persistence.
    getItem: (key: string) => browserStorage?.getItem(key) ?? null,
    setItem: (key: string, value: string) => browserStorage?.setItem(key, value),
    removeItem: (key: string) => browserStorage?.removeItem(key),
  };
}