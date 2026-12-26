import {
  authorize,
  listVisibleServiceRequests,
  type AuthorizationDecision,
  type PlatformAction,
} from './authorization.js';
import {
  PlatformError,
  type AuditEventRecord,
  type AuditOutcome,
  type MembershipRecord,
  type OrganizationRecord,
  type PlatformServices,
  type ServiceRequestCreateData,
  type ServiceRequestEventRecord,
  type ServiceRequestEventType,
  type ServiceRequestRecord,
  type ServiceRequestStatus,
  type ServiceRequestUpdateData,
  type VerifiedActor,
} from './model.js';

export interface ServiceRequestView {
  $id: string;
  title: string;
  description: string;
  vehicleId: string;
  garageId: string;
  status: string;
  createdAt: string;
  assignedMechanicId?: string;
  finalCost?: string;
  notes?: string;
}

export interface ServiceRequestHistoryView {
  $id: string;
  type: string;
  actorId: string;
  createdAt: string;
  correlationId: string;
  details: unknown;
}

export interface ServiceRequestVehicleView {
  $id: string;
  make: string;
  model: string;
  year: string | number | null;
  engine: string;
}

export interface ServiceRequestCustomerView {
  fullName: string;
  email: string;
  phone: string;
}

export interface ServiceRequestDetailView {
  request: ServiceRequestView;
  history: ServiceRequestHistoryView[];
  vehicle: ServiceRequestVehicleView | null;
  customer: ServiceRequestCustomerView | null;
}

export interface AssignableMechanicView {
  userId: string;
  garageId: string;
  organizationId: string;
  fullName: string;
  email: string;
  phone: string;
  specialization: string;
}

const MAX_TITLE_LENGTH = 255;
const MAX_DESCRIPTION_LENGTH = 1000;
const MAX_NOTES_LENGTH = 2000;
const MAX_FINAL_COST_LENGTH = 50;
const MAX_ID_LENGTH = 255;
const FORBIDDEN_MESSAGE = 'You are not allowed to perform this action.';
const REQUEST_NOT_FOUND_MESSAGE = 'Service request not found.';

const ALLOWED_STATUSES: ServiceRequestStatus[] = ['pending', 'in_progress', 'completed'];
const ALLOWED_URGENCIES = ['low', 'medium', 'high'];
const FINAL_COST_PATTERN = /^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function requireBody(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new PlatformError(400, 'A JSON object request body is required.');
  }
  return value;
}

function parseRequestId(value: unknown): string {
  if (typeof value !== 'string') throw new PlatformError(404, REQUEST_NOT_FOUND_MESSAGE);
  const id = value.trim();
  if (!id || id.length > MAX_ID_LENGTH) {
    throw new PlatformError(404, REQUEST_NOT_FOUND_MESSAGE);
  }
  return id;
}

function toPublicRequest(record: ServiceRequestRecord): ServiceRequestView {
  const view: ServiceRequestView = {
    $id: record.$id,
    title: record.title,
    description: record.description,
    vehicleId: record.vehicleId,
    garageId: record.garageId,
    status: record.status,
    createdAt: record.createdAt,
  };
  if (record.assignedMechanicId) view.assignedMechanicId = record.assignedMechanicId;
  if (record.finalCost) view.finalCost = record.finalCost;
  if (record.notes) view.notes = record.notes;
  return view;
}

function parseEventDetails(raw: string): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function toHistoryView(event: ServiceRequestEventRecord): ServiceRequestHistoryView {
  return {
    $id: event.$id,
    type: event.type,
    actorId: event.actorId,
    createdAt: event.createdAt,
    correlationId: event.correlationId,
    details: parseEventDetails(event.details),
  };
}

function sortHistory(events: ServiceRequestEventRecord[]): ServiceRequestEventRecord[] {
  return events
    .slice()
    .sort((left, right) => {
      const leftTime = new Date(left.createdAt).getTime();
      const rightTime = new Date(right.createdAt).getTime();
      if (leftTime !== rightTime) return leftTime - rightTime;
      return left.$id.localeCompare(right.$id);
    });
}

function encodeDetails(value: Record<string, unknown>): string {
  const serialized = JSON.stringify(value);
  return serialized.length > 2000 ? serialized.slice(0, 2000) : serialized;
}

function encodeAuditDetails(value: Record<string, unknown>): string {
  const serialized = JSON.stringify(value);
  return serialized.length > 1000 ? serialized.slice(0, 1000) : serialized;
}

function parseFinalCost(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'number' && typeof value !== 'string') {
    throw new PlatformError(400, 'Final cost must be a valid non-negative amount.');
  }
  const cost = typeof value === 'number' ? String(value) : value.trim();
  const normalized = cost.replace(/,/g, '');
  if (
    !cost ||
    cost.length > MAX_FINAL_COST_LENGTH ||
    /[\r\n\0]/.test(cost) ||
    !FINAL_COST_PATTERN.test(cost) ||
    !Number.isFinite(Number(normalized))
  ) {
    throw new PlatformError(400, 'Final cost must be a valid non-negative amount.');
  }
  return cost;
}

export function createServiceRequestService(platform: PlatformServices) {
  const { store } = platform;

  async function writeAudit(
    actor: VerifiedActor,
    input: {
      organizationId?: string;
      action: string;
      resourceType: string;
      resourceId: string;
      outcome: AuditOutcome;
      details?: Record<string, unknown>;
    },
    bestEffort = false,
  ): Promise<void> {
    const event: AuditEventRecord = {
      $id: platform.newId('audit'),
      actorId: actor.userId,
      organizationId: input.organizationId ?? '',
      action: input.action,
      resourceType: input.resourceType,
      resourceId: String(input.resourceId ?? '').slice(0, MAX_ID_LENGTH),
      outcome: input.outcome,
      timestamp: platform.now().toISOString(),
      correlationId: actor.correlationId,
      details: encodeAuditDetails(input.details ?? {}),
    };
    try {
      await store.createAuditEvent(event);
    } catch (error) {
      if (!bestEffort) throw error;
      console.error('[platform-api] Failed to write denied audit event:', error instanceof Error ? error.message : error);
    }
  }

  async function writeRequestEvent(
    actor: VerifiedActor,
    request: ServiceRequestRecord,
    organizationId: string,
    type: ServiceRequestEventType,
    details: Record<string, unknown>,
  ): Promise<void> {
    const event: ServiceRequestEventRecord = {
      $id: platform.newId('event'),
      requestId: request.$id,
      garageId: request.garageId,
      organizationId,
      type,
      actorId: actor.userId,
      details: encodeDetails(details),
      createdAt: platform.now().toISOString(),
      correlationId: actor.correlationId,
    };
    await store.createServiceRequestEvent(event);
  }

  async function denyMutation(
    actor: VerifiedActor,
    decision: Extract<AuthorizationDecision, { allowed: false }>,
    action: string,
    resourceType: string,
    resourceId: string,
  ): Promise<never> {
    await writeAudit(
      actor,
      {
        action,
        resourceType,
        resourceId,
        outcome: 'denied',
        details: { reason: decision.reason },
      },
      true,
    );
    throw new PlatformError(decision.status, decision.message);
  }

  async function denyRead(
    actor: VerifiedActor,
    decision: Extract<AuthorizationDecision, { allowed: false }>,
    action: string,
    requestId: string,
  ): Promise<never> {
    await writeAudit(
      actor,
      {
        action,
        resourceType: 'service_request',
        resourceId: requestId,
        outcome: 'denied',
        details: { reason: decision.reason },
      },
      true,
    );
    throw new PlatformError(decision.status, decision.message);
  }

  async function getAuthorizedRequest(
    actor: VerifiedActor,
    rawId: unknown,
    action: PlatformAction,
  ) {
    const requestId = parseRequestId(rawId);
    const decision = await authorize(
      actor,
      action,
      { type: 'service_request', id: requestId },
      store,
    );
    return { requestId, decision } as const;
  }

  return {
    async list(actor: VerifiedActor): Promise<ServiceRequestView[]> {
      const requests = await listVisibleServiceRequests(actor, store);
      return requests.map(toPublicRequest);
    },

    async create(actor: VerifiedActor, rawInput: unknown): Promise<ServiceRequestView> {
      const body = requireBody(rawInput);
      const vehicleId = typeof body.vehicleId === 'string' ? body.vehicleId.trim() : '';
      if (!vehicleId || vehicleId.length > MAX_ID_LENGTH) {
        throw new PlatformError(400, 'A valid vehicleId is required.');
      }
      const garageId = typeof body.garageId === 'string' ? body.garageId.trim() : '';
      if (garageId.length > MAX_ID_LENGTH) {
        throw new PlatformError(400, 'A valid garageId is required.');
      }
      const rawTitle =
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim()
          : 'Mechanic Request';
      if (rawTitle.length > MAX_TITLE_LENGTH) {
        throw new PlatformError(400, 'Title is too long.');
      }
      const rawDescription =
        typeof body.description === 'string' ? body.description.trim() : '';
      if (!rawDescription) {
        throw new PlatformError(400, 'A problem description is required.');
      }
      let description = rawDescription;
      if (body.urgency !== undefined && body.urgency !== null && body.urgency !== '') {
        if (typeof body.urgency !== 'string') {
          throw new PlatformError(400, 'Invalid urgency.');
        }
        const urgency = body.urgency.trim().toLowerCase();
        if (!ALLOWED_URGENCIES.includes(urgency)) {
          throw new PlatformError(400, 'Invalid urgency.');
        }
        description = `Urgency: ${urgency}. ${rawDescription}`;
      }
      if (description.length > MAX_DESCRIPTION_LENGTH) {
        throw new PlatformError(400, 'Description is too long.');
      }

      const decision = await authorize(
        actor,
        'service_request:create',
        { type: 'vehicle', id: vehicleId, garageId },
        store,
      );
      if (decision.allowed === false) {
        await denyMutation(
          actor,
          decision,
          'service_request.create',
          'vehicle',
          vehicleId,
        );
        // Keep the denial branch explicitly terminating for TypeScript narrowing.
        throw new PlatformError(decision.status, decision.message);
      }
      const organization = decision.context.organization ?? null;

      // Authorization-controlled fields only: status, assignment, notes,
      // timestamps and ownership are never accepted from the client.
      const createData: ServiceRequestCreateData = {
        title: rawTitle,
        description,
        vehicleId,
        garageId,
        status: 'pending',
        createdAt: platform.now().toISOString(),
      };
      const created = await store.createServiceRequest(
        platform.newId('request'),
        createData,
      );

      await writeRequestEvent(
        actor,
        created,
        organization?.$id ?? '',
        'request_created',
        { status: created.status },
      );
      await writeAudit(actor, {
        organizationId: organization?.$id ?? '',
        action: 'service_request.create',
        resourceType: 'service_request',
        resourceId: created.$id,
        outcome: 'allowed',
        details: { status: created.status, garageId: created.garageId },
      });
      return toPublicRequest(created);
    },

    async get(actor: VerifiedActor, rawId: unknown): Promise<ServiceRequestDetailView> {
      const { requestId, decision } = await getAuthorizedRequest(
        actor,
        rawId,
        'service_request:read',
      );
      if (!decision.allowed) {
        return denyRead(actor, decision, 'service_request.read', requestId);
      }
      const { request, vehicle, relationships } = decision.context;
      if (!request || !vehicle || !relationships) {
        throw new PlatformError(404, REQUEST_NOT_FOUND_MESSAGE);
      }
      const events = sortHistory(await store.listServiceRequestEvents(request.$id));
      let customer: ServiceRequestCustomerView | null = null;
      if (relationships.isGarageOwner || relationships.isVehicleOwner) {
        const profile = await store.getProfileByUserId(vehicle.userId);
        if (profile) {
          customer = {
            fullName: profile.fullName ?? '',
            email: profile.email ?? '',
            phone: profile.phone ?? '',
          };
        }
      }
      return {
        request: toPublicRequest(request),
        history: events.map(toHistoryView),
        vehicle: {
          $id: vehicle.$id,
          make: vehicle.make ?? '',
          model: vehicle.model ?? '',
          year: vehicle.year ?? null,
          engine: vehicle.engine ?? '',
        },
        customer,
      };
    },

    async getHistory(
      actor: VerifiedActor,
      rawId: unknown,
    ): Promise<ServiceRequestHistoryView[]> {
      const { requestId, decision } = await getAuthorizedRequest(
        actor,
        rawId,
        'service_request:read_history',
      );
      if (!decision.allowed) {
        return denyRead(actor, decision, 'service_request.read_history', requestId);
      }
      const request = decision.context.request;
      if (!request) throw new PlatformError(404, REQUEST_NOT_FOUND_MESSAGE);
      const events = sortHistory(await store.listServiceRequestEvents(request.$id));
      return events.map(toHistoryView);
    },

    async updateStatus(
      actor: VerifiedActor,
      rawId: unknown,
      rawInput: unknown,
    ): Promise<ServiceRequestView> {
      const body = requireBody(rawInput);
      const status = typeof body.status === 'string' ? body.status.trim() : '';
      if (!ALLOWED_STATUSES.includes(status as ServiceRequestStatus)) {
        throw new PlatformError(400, 'Unsupported service request status.');
      }
      const nextStatus = status as ServiceRequestStatus;
      const finalCost = parseFinalCost(body.finalCost);

      const requestId = parseRequestId(rawId);
      const decision = await authorize(
        actor,
        'service_request:update_status',
        { type: 'service_request', id: requestId },
        store,
      );
      if (decision.allowed === false) {
        await denyMutation(
          actor,
          decision,
          'service_request.status_changed',
          'service_request',
          requestId,
        );
        // Keep the denial branch explicitly terminating for TypeScript narrowing.
        throw new PlatformError(decision.status, decision.message);
      }
      const request = decision.context.request;
      const relationships = decision.context.relationships;
      const organization = decision.context.organization;
      if (!request || !relationships || !organization) {
        throw new PlatformError(404, REQUEST_NOT_FOUND_MESSAGE);
      }
      const isGarageOwner = relationships.isGarageOwner;
      const isAssignedMechanic = relationships.isAssignedMechanic;

      if (finalCost !== undefined && !isGarageOwner) {
        await writeAudit(
          actor,
          {
            organizationId: organization.$id,
            action: 'service_request.status_changed',
            resourceType: 'service_request',
            resourceId: request.$id,
            outcome: 'denied',
            details: { reason: 'final_cost_forbidden', from: request.status, to: nextStatus },
          },
          true,
        );
        throw new PlatformError(403, 'Only the garage owner can set the final cost.');
      }
      if (finalCost !== undefined && nextStatus !== 'completed') {
        throw new PlatformError(400, 'Final cost can only be set when completing a request.');
      }
      if (request.status === nextStatus) {
        throw new PlatformError(409, 'Service request is already in that status.');
      }
      if (request.status === 'completed') {
        throw new PlatformError(409, 'Completed service requests cannot be changed.');
      }
      const fromStatus = request.status;
      const garageOwnerTransition =
        isGarageOwner &&
        ((fromStatus === 'pending' && nextStatus === 'in_progress') ||
          (fromStatus === 'in_progress' && nextStatus === 'completed'));
      const mechanicTransition =
        isAssignedMechanic &&
        fromStatus === 'in_progress' &&
        nextStatus === 'completed';
      if (!garageOwnerTransition && !mechanicTransition) {
        await writeAudit(
          actor,
          {
            organizationId: organization.$id,
            action: 'service_request.status_changed',
            resourceType: 'service_request',
            resourceId: request.$id,
            outcome: 'denied',
            details: {
              reason: 'invalid_transition',
              from: fromStatus,
              to: nextStatus,
              isGarageOwner,
              isAssignedMechanic,
            },
          },
          true,
        );
        if (isAssignedMechanic && !isGarageOwner) {
          throw new PlatformError(403, FORBIDDEN_MESSAGE);
        }
        throw new PlatformError(409, 'Invalid service request status transition.');
      }

      const update: ServiceRequestUpdateData = { status: nextStatus };
      if (finalCost !== undefined) update.finalCost = finalCost;
      const updated = await store.updateServiceRequest(request.$id, update);
      await writeRequestEvent(actor, updated, organization.$id, 'status_changed', {
        from: fromStatus,
        to: nextStatus,
        ...(finalCost !== undefined ? { finalCost } : {}),
      });
      await writeAudit(actor, {
        organizationId: organization.$id,
        action: 'service_request.status_changed',
        resourceType: 'service_request',
        resourceId: request.$id,
        outcome: 'allowed',
        details: { from: fromStatus, to: nextStatus },
      });
      return toPublicRequest(updated);
    },

    async assignMechanic(
      actor: VerifiedActor,
      rawId: unknown,
      rawInput: unknown,
    ): Promise<ServiceRequestView> {
      const body = requireBody(rawInput);
      if (!Object.prototype.hasOwnProperty.call(body, 'mechanicUserId')) {
        throw new PlatformError(400, 'mechanicUserId is required (use null to unassign).');
      }
      const rawMechanic = body.mechanicUserId;
      let mechanicUserId: string | null;
      if (rawMechanic === null || rawMechanic === '') {
        mechanicUserId = null;
      } else if (
        typeof rawMechanic === 'string' &&
        rawMechanic.trim() &&
        rawMechanic.trim().length <= MAX_ID_LENGTH
      ) {
        mechanicUserId = rawMechanic.trim();
      } else {
        throw new PlatformError(400, 'A valid mechanicUserId or null is required.');
      }

      const requestId = parseRequestId(rawId);
      const decision = await authorize(
        actor,
        'service_request:assign',
        { type: 'service_request', id: requestId },
        store,
      );
      if (decision.allowed === false) {
        await denyMutation(
          actor,
          decision,
          'service_request.mechanic_assigned',
          'service_request',
          requestId,
        );
        // Keep the denial branch explicitly terminating for TypeScript narrowing.
        throw new PlatformError(decision.status, decision.message);
      }
      const request = decision.context.request;
      const organization = decision.context.organization;
      if (!request || !organization) {
        throw new PlatformError(404, REQUEST_NOT_FOUND_MESSAGE);
      }
      if (request.status === 'completed') {
        await writeAudit(
          actor,
          {
            organizationId: organization.$id,
            action: 'service_request.mechanic_assigned',
            resourceType: 'service_request',
            resourceId: request.$id,
            outcome: 'denied',
            details: { reason: 'request_completed' },
          },
          true,
        );
        throw new PlatformError(409, 'Completed service requests cannot be reassigned.');
      }
      if (mechanicUserId) {
        const mechanics = await store.listActiveMechanicMemberships(organization.$id);
        const target = mechanics.find(
          (membership: MembershipRecord) =>
            membership.userId === mechanicUserId &&
            membership.orgId === organization.$id &&
            membership.role === 'mechanic' &&
            membership.status === 'active',
        );
        if (!target) {
          await writeAudit(
            actor,
            {
              organizationId: organization.$id,
              action: 'service_request.mechanic_assigned',
              resourceType: 'service_request',
              resourceId: request.$id,
              outcome: 'denied',
              details: { reason: 'mechanic_not_in_garage' },
            },
            true,
          );
          throw new PlatformError(422, 'Mechanic is not an active member of this garage.');
        }
      }

      const previous = request.assignedMechanicId ?? '';
      const next = mechanicUserId ?? '';
      const nextStatus: ServiceRequestStatus = next ? 'in_progress' : 'pending';
      if (previous === next && request.status === nextStatus) {
        return toPublicRequest(request);
      }
      const update: ServiceRequestUpdateData = {
        assignedMechanicId: next,
        status: nextStatus,
      };
      const updated = await store.updateServiceRequest(request.$id, update);
      const eventType: ServiceRequestEventType = !next
        ? 'mechanic_unassigned'
        : previous
          ? 'mechanic_reassigned'
          : 'mechanic_assigned';
      const action = !next
        ? 'service_request.mechanic_unassigned'
        : previous
          ? 'service_request.mechanic_reassigned'
          : 'service_request.mechanic_assigned';
      await writeRequestEvent(actor, updated, organization.$id, eventType, {
        previousMechanicId: previous,
        mechanicUserId: next,
        status: nextStatus,
      });
      await writeAudit(actor, {
        organizationId: organization.$id,
        action,
        resourceType: 'service_request',
        resourceId: request.$id,
        outcome: 'allowed',
        details: { previousMechanicId: previous, mechanicUserId: next },
      });
      return toPublicRequest(updated);
    },

    async addNote(
      actor: VerifiedActor,
      rawId: unknown,
      rawInput: unknown,
    ): Promise<ServiceRequestView> {
      const body = requireBody(rawInput);
      const note = typeof body.note === 'string' ? body.note.trim() : '';
      if (!note) throw new PlatformError(400, 'A note is required.');
      if (note.length > MAX_NOTES_LENGTH) {
        throw new PlatformError(400, 'Note is too long.');
      }

      const requestId = parseRequestId(rawId);
      const decision = await authorize(
        actor,
        'service_request:add_note',
        { type: 'service_request', id: requestId },
        store,
      );
      if (decision.allowed === false) {
        await denyMutation(
          actor,
          decision,
          'service_request.note_added',
          'service_request',
          requestId,
        );
        // Keep the denial branch explicitly terminating for TypeScript narrowing.
        throw new PlatformError(decision.status, decision.message);
      }
      const request = decision.context.request;
      const organization = decision.context.organization;
      if (!request || !organization) {
        throw new PlatformError(404, REQUEST_NOT_FOUND_MESSAGE);
      }
      const profile = await store.getProfileByUserId(actor.userId);
      const author = profile?.fullName?.trim() || 'Garage team';
      const line = `[${platform.now().toISOString()}] ${author}: ${note}`;
      const updatedNotes = request.notes ? `${request.notes}\n${line}` : line;
      if (updatedNotes.length > MAX_NOTES_LENGTH) {
        throw new PlatformError(
          400,
          'Note would exceed the maximum service request notes length.',
        );
      }
      const updated = await store.updateServiceRequest(request.$id, {
        notes: updatedNotes,
      });
      await writeRequestEvent(actor, updated, organization.$id, 'note_added', {
        note,
      });
      await writeAudit(actor, {
        organizationId: organization.$id,
        action: 'service_request.note_added',
        resourceType: 'service_request',
        resourceId: request.$id,
        outcome: 'allowed',
        details: {},
      });
      return toPublicRequest(updated);
    },

    async listAssignableMechanics(actor: VerifiedActor): Promise<AssignableMechanicView[]> {
      const decision = await authorize(
        actor,
        'garage:list_mechanics',
        { type: 'garage' },
        store,
      );
      if (!decision.allowed) {
        await denyMutation(
          actor,
          decision,
          'garage.list_mechanics',
          'garage',
          '',
        );
        throw new PlatformError(decision.status, decision.message);
      }
      const ownerOrganizations = decision.context.garageOwnerOrganizations ?? [];
      const rows: Array<{ organization: OrganizationRecord; membership: MembershipRecord }> = [];
      for (const owner of ownerOrganizations) {
        const mechanicMemberships = await store.listActiveMechanicMemberships(
          owner.organization.$id,
        );
        for (const membership of mechanicMemberships) {
          if (
            membership.role === 'mechanic' &&
            membership.status === 'active' &&
            membership.orgId === owner.organization.$id
          ) {
            rows.push({ organization: owner.organization, membership });
          }
        }
      }
      const userIds = Array.from(new Set(rows.map((row) => row.membership.userId)));
      const profiles = await store.listProfilesByUserIds(userIds);
      const profileByUser = new Map(profiles.map((profile) => [profile.userId, profile]));
      return rows.map(({ organization, membership }) => {
        const profile = profileByUser.get(membership.userId);
        return {
          userId: membership.userId,
          garageId: organization.sourceId,
          organizationId: organization.$id,
          fullName: profile?.fullName || profile?.email || 'Mechanic',
          email: profile?.email ?? '',
          phone: profile?.phone ?? '',
          specialization: profile?.specialization ?? '',
        };
      });
    },
  };
}

export type ServiceRequestService = ReturnType<typeof createServiceRequestService>;
