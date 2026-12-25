/**
 * Server-side domain model for the Phase 1A Platform API.
 *
 * These types describe the Appwrite documents the server reads and writes.
 * They are intentionally server-only: browser clients never receive database
 * credentials or raw document permissions.
 */

export type OrganizationType = 'tvet_institution' | 'garage';
export type OrganizationStatus = 'active' | 'suspended' | 'disabled';
export type MembershipRole =
  | 'garage_owner'
  | 'mechanic'
  | 'institution_admin'
  | 'instructor'
  | 'student';
export type MembershipStatus = 'active' | 'revoked' | 'invited';

export type ServiceRequestStatus = 'pending' | 'in_progress' | 'completed';
export type ServiceRequestEventType =
  | 'request_created'
  | 'status_changed'
  | 'mechanic_assigned'
  | 'mechanic_reassigned'
  | 'mechanic_unassigned'
  | 'note_added';

export type AuditOutcome = 'allowed' | 'denied';

export interface ProfileRecord {
  $id?: string;
  userId: string;
  fullName?: string;
  email?: string;
  phone?: string;
  specialization?: string;
  role?: string;
  garageId?: string;
  institutionId?: string;
  status?: string;
}

export interface VehicleRecord {
  $id: string;
  userId: string;
  make?: string;
  model?: string;
  year?: string | number;
  engine?: string;
  institutionId?: string;
}

export interface GarageRecord {
  $id: string;
  name?: string;
  ownerId?: string;
  status?: string;
}

export interface OrganizationRecord {
  $id: string;
  name: string;
  type: OrganizationType;
  status: OrganizationStatus | string;
  /** Existing garages.$id or schools.$id that this organization represents. */
  sourceId: string;
  createdAt?: string;
}

export interface MembershipRecord {
  $id: string;
  userId: string;
  orgId: string;
  role: MembershipRole | string;
  status: MembershipStatus | string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ServiceRequestRecord {
  $id: string;
  title: string;
  description: string;
  vehicleId: string;
  garageId: string;
  status: ServiceRequestStatus | string;
  assignedMechanicId?: string;
  finalCost?: string;
  notes?: string;
  createdAt: string;
}

export interface ServiceRequestEventRecord {
  $id: string;
  requestId: string;
  garageId: string;
  organizationId: string;
  type: ServiceRequestEventType | string;
  actorId: string;
  details: string;
  createdAt: string;
  correlationId: string;
}

export interface AuditEventRecord {
  $id: string;
  actorId: string;
  organizationId: string;
  action: string;
  resourceType: string;
  resourceId: string;
  outcome: AuditOutcome;
  timestamp: string;
  correlationId: string;
  details: string;
}

export interface VerifiedActor {
  /** Derived only from a verified Appwrite JWT, never from request data. */
  userId: string;
  correlationId: string;
}

export interface AuthVerifier {
  /** Returns the verified Appwrite user ID, or null for a missing/invalid/expired token. */
  verifyJwt(token: string): Promise<{ userId: string } | null>;
}

export interface ServiceRequestCreateData {
  title: string;
  description: string;
  vehicleId: string;
  garageId: string;
  status: ServiceRequestStatus;
  createdAt: string;
}

export interface ServiceRequestUpdateData {
  status?: ServiceRequestStatus;
  assignedMechanicId?: string;
  finalCost?: string;
  notes?: string;
}

/**
 * Minimal persistence contract used by the authorization policy and service
 * operations. The production implementation uses Appwrite with a server API
 * key; tests use an in-memory implementation.
 */
export interface PlatformStore {
  getVehicle(id: string): Promise<VehicleRecord | null>;
  listVehiclesByUser(userId: string): Promise<VehicleRecord[]>;

  getServiceRequest(id: string): Promise<ServiceRequestRecord | null>;
  listServiceRequestsByVehicleIds(vehicleIds: string[]): Promise<ServiceRequestRecord[]>;
  listServiceRequestsByGarageIds(
    garageIds: string[],
    assignedMechanicId?: string,
  ): Promise<ServiceRequestRecord[]>;
  createServiceRequest(
    id: string,
    data: ServiceRequestCreateData,
  ): Promise<ServiceRequestRecord>;
  updateServiceRequest(
    id: string,
    data: ServiceRequestUpdateData,
  ): Promise<ServiceRequestRecord>;

  getOrganization(id: string): Promise<OrganizationRecord | null>;
  findGarageOrganization(garageId: string): Promise<OrganizationRecord | null>;
  listOrganizationsByIds(ids: string[]): Promise<OrganizationRecord[]>;

  listMembershipsByUser(userId: string): Promise<MembershipRecord[]>;
  listActiveMechanicMemberships(orgId: string): Promise<MembershipRecord[]>;

  getProfileByUserId(userId: string): Promise<ProfileRecord | null>;
  listProfilesByUserIds(userIds: string[]): Promise<ProfileRecord[]>;

  createServiceRequestEvent(event: ServiceRequestEventRecord): Promise<void>;
  listServiceRequestEvents(requestId: string): Promise<ServiceRequestEventRecord[]>;
  createAuditEvent(event: AuditEventRecord): Promise<void>;
}

export interface PlatformServices {
  store: PlatformStore;
  auth: AuthVerifier;
  now: () => Date;
  newId: (prefix: string) => string;
}

export class PlatformError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'PlatformError';
    this.status = status;
  }
}
