import { Account, Client, Databases, ID, Query } from 'node-appwrite';
import type {
  AuditEventRecord,
  AuthVerifier,
  MembershipRecord,
  OrganizationRecord,
  PlatformServices,
  PlatformStore,
  ProfileRecord,
  ServiceRequestCreateData,
  ServiceRequestEventRecord,
  ServiceRequestRecord,
  ServiceRequestUpdateData,
  VehicleRecord,
} from './model.js';

const PAGE_SIZE = 100;
const ID_CHUNK_SIZE = 50;

function isNotFound(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const record = error as { code?: unknown; status?: unknown };
  return record.code === 404 || record.status === 404;
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

/**
 * Verifies an Appwrite JWT by asking Appwrite's Account API who the token
 * belongs to. The user ID is never read from request bodies or client headers.
 */
export class AppwriteJwtVerifier implements AuthVerifier {
  private readonly endpoint: string;
  private readonly projectId: string;

  constructor(endpoint: string, projectId: string) {
    this.endpoint = endpoint;
    this.projectId = projectId;
  }

  async verifyJwt(token: string): Promise<{ userId: string } | null> {
    if (typeof token !== 'string' || !token.trim()) return null;
    try {
      const client = new Client()
        .setEndpoint(this.endpoint)
        .setProject(this.projectId)
        .setJWT(token.trim());
      const account = new Account(client);
      const user = await account.get();
      return typeof user?.$id === 'string' && user.$id ? { userId: user.$id } : null;
    } catch {
      return null;
    }
  }
}

/**
 * Appwrite-backed store used only by server-side code with APPWRITE_API_KEY.
 * Collections are configured server-only (permissions: []) and every document
 * created or updated here also receives empty document permissions.
 */
export class AppwritePlatformStore implements PlatformStore {
  private readonly databases: Databases;
  private readonly databaseId: string;

  constructor(databases: Databases, databaseId: string) {
    this.databases = databases;
    this.databaseId = databaseId;
  }

  private async listAll<T>(collectionId: string, queries: string[] = []): Promise<T[]> {
    const documents: T[] = [];
    let offset = 0;
    for (;;) {
      const response = await this.databases.listDocuments(
        this.databaseId,
        collectionId,
        [...queries, Query.limit(PAGE_SIZE), Query.offset(offset)],
      );
      const page = response.documents as unknown as T[];
      documents.push(...page);
      offset += page.length;
      const total = typeof response.total === 'number' ? response.total : documents.length;
      if (page.length === 0 || documents.length >= total) break;
    }
    return documents;
  }

  private async getById<T>(collectionId: string, id: string): Promise<T | null> {
    try {
      const document = await this.databases.getDocument(
        this.databaseId,
        collectionId,
        id,
      );
      return document as unknown as T;
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  }

  async getVehicle(id: string): Promise<VehicleRecord | null> {
    return this.getById<VehicleRecord>('vehicles', id);
  }

  async listVehiclesByUser(userId: string): Promise<VehicleRecord[]> {
    return this.listAll<VehicleRecord>('vehicles', [Query.equal('userId', userId)]);
  }

  async getServiceRequest(id: string): Promise<ServiceRequestRecord | null> {
    return this.getById<ServiceRequestRecord>('service_requests', id);
  }

  async listServiceRequestsByVehicleIds(
    vehicleIds: string[],
  ): Promise<ServiceRequestRecord[]> {
    const results: ServiceRequestRecord[] = [];
    for (const ids of chunk(vehicleIds, ID_CHUNK_SIZE)) {
      const page = await this.listAll<ServiceRequestRecord>('service_requests', [
        Query.equal('vehicleId', ids),
      ]);
      results.push(...page);
    }
    return results;
  }

  async listServiceRequestsByGarageIds(
    garageIds: string[],
    assignedMechanicId?: string,
  ): Promise<ServiceRequestRecord[]> {
    const results: ServiceRequestRecord[] = [];
    for (const ids of chunk(garageIds, ID_CHUNK_SIZE)) {
      const queries = [Query.equal('garageId', ids)];
      if (assignedMechanicId) {
        queries.push(Query.equal('assignedMechanicId', assignedMechanicId));
      }
      const page = await this.listAll<ServiceRequestRecord>('service_requests', queries);
      results.push(...page);
    }
    return results;
  }

  async createServiceRequest(
    id: string,
    data: ServiceRequestCreateData,
  ): Promise<ServiceRequestRecord> {
    const document = await this.databases.createDocument(
      this.databaseId,
      'service_requests',
      id,
      data,
      [],
    );
    return document as unknown as ServiceRequestRecord;
  }

  async updateServiceRequest(
    id: string,
    data: ServiceRequestUpdateData,
  ): Promise<ServiceRequestRecord> {
    const document = await this.databases.updateDocument(
      this.databaseId,
      'service_requests',
      id,
      data,
      [],
    );
    return document as unknown as ServiceRequestRecord;
  }

  async getOrganization(id: string): Promise<OrganizationRecord | null> {
    return this.getById<OrganizationRecord>('organizations', id);
  }

  async findGarageOrganization(garageId: string): Promise<OrganizationRecord | null> {
    const organizations = await this.listAll<OrganizationRecord>('organizations', [
      Query.equal('sourceId', garageId),
      Query.equal('type', 'garage'),
    ]);
    return organizations[0] ?? null;
  }

  async listOrganizationsByIds(ids: string[]): Promise<OrganizationRecord[]> {
    const unique = Array.from(new Set(ids.filter(Boolean)));
    const organizations = await Promise.all(
      unique.map((id) => this.getOrganization(id)),
    );
    return organizations.filter(
      (organization): organization is OrganizationRecord => organization !== null,
    );
  }

  async listMembershipsByUser(userId: string): Promise<MembershipRecord[]> {
    return this.listAll<MembershipRecord>('org_memberships', [
      Query.equal('userId', userId),
    ]);
  }

  async listActiveMechanicMemberships(orgId: string): Promise<MembershipRecord[]> {
    return this.listAll<MembershipRecord>('org_memberships', [
      Query.equal('orgId', orgId),
      Query.equal('role', 'mechanic'),
      Query.equal('status', 'active'),
    ]);
  }

  async getProfileByUserId(userId: string): Promise<ProfileRecord | null> {
    const profiles = await this.listAll<ProfileRecord>('profiles', [
      Query.equal('userId', userId),
    ]);
    return profiles[0] ?? null;
  }

  async listProfilesByUserIds(userIds: string[]): Promise<ProfileRecord[]> {
    const results: ProfileRecord[] = [];
    for (const ids of chunk(Array.from(new Set(userIds)), ID_CHUNK_SIZE)) {
      const page = await this.listAll<ProfileRecord>('profiles', [
        Query.equal('userId', ids),
      ]);
      results.push(...page);
    }
    return results;
  }

  async createServiceRequestEvent(event: ServiceRequestEventRecord): Promise<void> {
    const { $id, ...payload } = event;
    await this.databases.createDocument(
      this.databaseId,
      'service_request_events',
      $id,
      payload,
      [],
    );
  }

  async listServiceRequestEvents(requestId: string): Promise<ServiceRequestEventRecord[]> {
    return this.listAll<ServiceRequestEventRecord>('service_request_events', [
      Query.equal('requestId', requestId),
      Query.orderAsc('createdAt'),
    ]);
  }

  async createAuditEvent(event: AuditEventRecord): Promise<void> {
    const { $id, ...payload } = event;
    await this.databases.createDocument(
      this.databaseId,
      'audit_events',
      $id,
      payload,
      [],
    );
  }
}

/**
 * Builds the production Platform services from server-side environment
 * variables. Returns null when required server credentials/config are absent so
 * the API fails closed with 503 instead of falling back to client access.
 */
export function createPlatformFromEnv(): PlatformServices | null {
  const endpoint = (
    process.env.APPWRITE_ENDPOINT ||
    process.env.VITE_APPWRITE_ENDPOINT ||
    'https://fra.cloud.appwrite.io/v1'
  ).trim();
  const projectId = (
    process.env.APPWRITE_PROJECT_ID ||
    process.env.VITE_APPWRITE_PROJECT_ID ||
    ''
  ).trim();
  const apiKey = (
    process.env.APPWRITE_API_KEY ||
    process.env.AUTOFIX_APPWRITE_API_KEY ||
    ''
  ).trim();
  const databaseId = (
    process.env.APPWRITE_DATABASE_ID ||
    process.env.VITE_APPWRITE_DATABASE_ID ||
    'autofix-ai-db'
  ).trim();

  if (!projectId || !apiKey) return null;

  const adminClient = new Client()
    .setEndpoint(endpoint)
    .setProject(projectId)
    .setKey(apiKey);
  const databases = new Databases(adminClient);
  return {
    store: new AppwritePlatformStore(databases, databaseId),
    auth: new AppwriteJwtVerifier(endpoint, projectId),
    now: () => new Date(),
    newId: () => ID.unique(),
  };
}
