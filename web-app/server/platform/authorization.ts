import type {
  MembershipRecord,
  OrganizationRecord,
  PlatformStore,
  ServiceRequestRecord,
  VehicleRecord,
  VerifiedActor,
} from './model.js';

export type PlatformAction =
  | 'service_request:create'
  | 'service_request:read'
  | 'service_request:update_status'
  | 'service_request:assign'
  | 'service_request:add_note'
  | 'service_request:read_history'
  | 'garage:list_mechanics';

export type AuthorizationResource =
  | { type: 'service_request'; id: string }
  | { type: 'vehicle'; id: string; garageId?: string }
  | { type: 'garage' };

export interface ServiceRequestRelationships {
  isVehicleOwner: boolean;
  isGarageOwner: boolean;
  isAssignedMechanic: boolean;
  isVisible: boolean;
}

export interface AuthorizationContext {
  request?: ServiceRequestRecord;
  vehicle?: VehicleRecord;
  organization?: OrganizationRecord | null;
  relationships?: ServiceRequestRelationships;
  garageOwnerOrganizations?: Array<{
    organization: OrganizationRecord;
    membership: MembershipRecord;
  }>;
}

export type AuthorizationDenialStatus = 401 | 403 | 404;

export type AuthorizationDecision =
  | { allowed: true; action: PlatformAction; context: AuthorizationContext }
  | {
      allowed: false;
      status: AuthorizationDenialStatus;
      reason: string;
      message: string;
    };

const FORBIDDEN_MESSAGE = 'You are not allowed to perform this action.';
const REQUEST_NOT_FOUND_MESSAGE = 'Service request not found.';
const VEHICLE_NOT_FOUND_MESSAGE = 'Vehicle not found.';
const GARAGE_UNAVAILABLE_MESSAGE = 'Garage not found or unavailable.';

function deny(
  status: AuthorizationDenialStatus,
  reason: string,
  message: string,
): AuthorizationDecision {
  return { allowed: false, status, reason, message };
}

function isActiveMembership(membership: MembershipRecord, orgId: string): boolean {
  return membership.orgId === orgId && membership.status === 'active';
}

/**
 * Reusable server-side authorization entry point.
 *
 * Contract:
 * - `actor` MUST carry a userId derived from a verified Appwrite JWT.
 * - The store is loaded server-side with privileged credentials.
 * - Resource relationships are derived from trusted database records only.
 * - Missing or ambiguous information fails closed with a controlled error.
 */
export async function authorize(
  actor: VerifiedActor,
  action: PlatformAction,
  resource: AuthorizationResource,
  store: PlatformStore,
): Promise<AuthorizationDecision> {
  if (!actor || typeof actor.userId !== 'string' || !actor.userId.trim()) {
    return deny(401, 'unauthenticated', 'Authentication required.');
  }

  // --- Profile status & authorization check ---
  // A privileged operation must not be permitted for suspended, disabled,
  // or inactive profiles, and a missing profile must also be rejected.
  // Profiles without an explicit status (undefined) are treated as active.
  const profile = await store.getProfileByUserId(actor.userId);
  if (!profile) {
    return deny(403, 'profile_missing', 'User profile not found.');
  }
  const badStatuses = new Set(['suspended', 'disabled', 'inactive']);
  const status = profile.status;
  if (status !== undefined && badStatuses.has(status)) {
    if (profile.status === 'suspended') {
      return deny(403, 'profile_suspended', 'Your account is suspended.');
    }
    if (profile.status === 'disabled') {
      return deny(403, 'profile_disabled', 'Your account is disabled.');
    }
    if (profile.status === 'inactive') {
      return deny(403, 'profile_inactive', 'Your account is inactive.');
    }
  }
  // Any other status (including undefined / 'active') is allowed.

  if (action === 'service_request:create') {
    if (resource.type !== 'vehicle') {
      return deny(403, 'invalid_resource', FORBIDDEN_MESSAGE);
    }
    const vehicle = await store.getVehicle(resource.id);
    // A vehicle the caller does not own is indistinguishable from one that does not exist.
    if (!vehicle || vehicle.userId !== actor.userId) {
      return deny(404, 'vehicle_not_owned', VEHICLE_NOT_FOUND_MESSAGE);
    }
    const garageId = typeof resource.garageId === 'string' ? resource.garageId.trim() : '';
    let organization: OrganizationRecord | null = null;
    if (garageId) {
      const garageOrganization = await store.findGarageOrganization(garageId);
      if (
        !garageOrganization ||
        garageOrganization.type !== 'garage' ||
        garageOrganization.status !== 'active'
      ) {
        return deny(404, 'garage_unavailable', GARAGE_UNAVAILABLE_MESSAGE);
      }
      organization = garageOrganization;
    }
    return {
      allowed: true,
      action,
      context: { vehicle, organization },
    };
  }

  if (action === 'garage:list_mechanics') {
    if (resource.type !== 'garage') {
      return deny(403, 'invalid_resource', FORBIDDEN_MESSAGE);
    }
    const memberships = await store.listMembershipsByUser(actor.userId);
    const ownerMemberships = memberships.filter(
      (membership) => membership.role === 'garage_owner' && membership.status === 'active',
    );
    const organizations = await store.listOrganizationsByIds(
      Array.from(new Set(ownerMemberships.map((membership) => membership.orgId))),
    );
    const activeGarages = organizations.filter(
      (organization) =>
        organization.type === 'garage' && organization.status === 'active',
    );
    const garageOwnerOrganizations = activeGarages.flatMap((organization) => {
      const membership = ownerMemberships.find(
        (candidate) => candidate.orgId === organization.$id,
      );
      return membership ? [{ organization, membership }] : [];
    });
    if (garageOwnerOrganizations.length === 0) {
      return deny(403, 'not_garage_owner', FORBIDDEN_MESSAGE);
    }
    return {
      allowed: true,
      action,
      context: { garageOwnerOrganizations },
    };
  }

  if (resource.type !== 'service_request') {
    return deny(403, 'invalid_resource', FORBIDDEN_MESSAGE);
  }

  const request = await store.getServiceRequest(resource.id);
  if (!request) {
    return deny(404, 'request_not_found', REQUEST_NOT_FOUND_MESSAGE);
  }
  const vehicle = await store.getVehicle(request.vehicleId);
  if (!vehicle) {
    // Fail closed when the ownership relationship cannot be established.
    return deny(404, 'vehicle_missing', REQUEST_NOT_FOUND_MESSAGE);
  }

  const organization = request.garageId
    ? await store.findGarageOrganization(request.garageId)
    : null;
  const activeGarageOrganization =
    organization &&
    organization.type === 'garage' &&
    organization.status === 'active'
      ? organization
      : null;

  const memberships = await store.listMembershipsByUser(actor.userId);
  const activeMemberships = activeGarageOrganization
    ? memberships.filter((membership) =>
        isActiveMembership(membership, activeGarageOrganization.$id),
      )
    : [];

  const isGarageOwner = activeMemberships.some(
    (membership) => membership.role === 'garage_owner',
  );
  const isAssignedMechanic =
    activeMemberships.some((membership) => membership.role === 'mechanic') &&
    typeof request.assignedMechanicId === 'string' &&
    request.assignedMechanicId.length > 0 &&
    request.assignedMechanicId === actor.userId;
  const isVehicleOwner = vehicle.userId === actor.userId;
  const isVisible = isVehicleOwner || isGarageOwner || isAssignedMechanic;

  if (!isVisible) {
    // Do not disclose whether another tenant's request exists.
    return deny(404, 'not_visible', REQUEST_NOT_FOUND_MESSAGE);
  }

  const relationships: ServiceRequestRelationships = {
    isVehicleOwner,
    isGarageOwner,
    isAssignedMechanic,
    isVisible,
  };
  const context: AuthorizationContext = {
    request,
    vehicle,
    organization: activeGarageOrganization,
    relationships,
  };

  switch (action) {
    case 'service_request:read':
    case 'service_request:read_history':
      return { allowed: true, action, context };
    case 'service_request:update_status':
    case 'service_request:add_note':
      if (!isGarageOwner && !isAssignedMechanic) {
        return deny(403, 'role_not_allowed', FORBIDDEN_MESSAGE);
      }
      return { allowed: true, action, context };
    case 'service_request:assign':
      if (!isGarageOwner) {
        return deny(403, 'role_not_allowed', FORBIDDEN_MESSAGE);
      }
      return { allowed: true, action, context };
    default:
      return deny(403, 'unknown_action', FORBIDDEN_MESSAGE);
  }
}

/**
 * Returns only the service requests an authenticated user may see:
 * - requests for vehicles they own;
 * - all requests belonging to garages where they hold an active garage_owner membership in an active organization;
 * - requests explicitly assigned to them in garages where they hold an active mechanic membership in an active organization.
 */
export async function listVisibleServiceRequests(
  actor: VerifiedActor,
  store: PlatformStore,
): Promise<ServiceRequestRecord[]> {
  if (!actor || typeof actor.userId !== 'string' || !actor.userId.trim()) {
    throw new Error('A verified actor is required.');
  }

  const memberships = await store.listMembershipsByUser(actor.userId);
  const activeMemberships = memberships.filter(
    (membership) => membership.status === 'active',
  );
  const orgIds = Array.from(new Set(activeMemberships.map((membership) => membership.orgId)));
  const organizations = await store.listOrganizationsByIds(orgIds);
  const activeGarages = new Map(
    organizations
      .filter(
        (organization) =>
          organization.type === 'garage' && organization.status === 'active',
      )
      .map((organization) => [organization.$id, organization]),
  );

  const garageOwnerGarageIds = Array.from(
    new Set(
      activeMemberships
        .filter(
          (membership) =>
            membership.role === 'garage_owner' &&
            activeGarages.has(membership.orgId),
        )
        .map((membership) => activeGarages.get(membership.orgId)!.sourceId)
        .filter(Boolean),
    ),
  );
  const mechanicGarageIds = Array.from(
    new Set(
      activeMemberships
        .filter(
          (membership) =>
            membership.role === 'mechanic' && activeGarages.has(membership.orgId),
        )
        .map((membership) => activeGarages.get(membership.orgId)!.sourceId)
        .filter(Boolean),
    ),
  );

  const ownedVehicles = await store.listVehiclesByUser(actor.userId);
  const ownedVehicleIds = ownedVehicles.map((vehicle) => vehicle.$id);

  const [ownedRequests, garageOwnerRequests, assignedRequests] = await Promise.all([
    ownedVehicleIds.length
      ? store.listServiceRequestsByVehicleIds(ownedVehicleIds)
      : Promise.resolve([]),
    garageOwnerGarageIds.length
      ? store.listServiceRequestsByGarageIds(garageOwnerGarageIds)
      : Promise.resolve([]),
    mechanicGarageIds.length
      ? store.listServiceRequestsByGarageIds(mechanicGarageIds, actor.userId)
      : Promise.resolve([]),
  ]);

  const byId = new Map<string, ServiceRequestRecord>();
  for (const request of [...ownedRequests, ...garageOwnerRequests, ...assignedRequests]) {
    byId.set(request.$id, request);
  }
  return Array.from(byId.values()).sort((left, right) => {
    const rightTime = new Date(right.createdAt).getTime();
    const leftTime = new Date(left.createdAt).getTime();
    return (Number.isFinite(rightTime) ? rightTime : 0) - (Number.isFinite(leftTime) ? leftTime : 0);
  });
}
