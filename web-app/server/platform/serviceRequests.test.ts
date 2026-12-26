import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../server.js';
import { authorize } from './authorization.js';
import {
  PlatformError,
  type AuditEventRecord,
  type MembershipRecord,
  type OrganizationRecord,
  type PlatformServices,
  type PlatformStore,
  type ProfileRecord,
  type ServiceRequestCreateData,
  type ServiceRequestEventRecord,
  type ServiceRequestRecord,
  type ServiceRequestUpdateData,
  type VehicleRecord,
  type VerifiedActor,
} from './model.js';
import {
  createServiceRequestService,
  type ServiceRequestService,
} from './serviceRequests.js';

class MemoryPlatformStore implements PlatformStore {
  readonly vehicles = new Map<string, VehicleRecord>();
  readonly requests = new Map<string, ServiceRequestRecord>();
  readonly organizations = new Map<string, OrganizationRecord>();
  readonly memberships = new Map<string, MembershipRecord>();
  readonly profiles = new Map<string, ProfileRecord>();
  readonly events = new Map<string, ServiceRequestEventRecord[]>();
  readonly audits: AuditEventRecord[] = [];

  async getVehicle(id: string): Promise<VehicleRecord | null> {
    const vehicle = this.vehicles.get(id);
    return vehicle ? { ...vehicle } : null;
  }

  async listVehiclesByUser(userId: string): Promise<VehicleRecord[]> {
    return [...this.vehicles.values()]
      .filter((vehicle) => vehicle.userId === userId)
      .map((vehicle) => ({ ...vehicle }));
  }

  async getServiceRequest(id: string): Promise<ServiceRequestRecord | null> {
    const request = this.requests.get(id);
    return request ? { ...request } : null;
  }

  async listServiceRequestsByVehicleIds(vehicleIds: string[]): Promise<ServiceRequestRecord[]> {
    const ids = new Set(vehicleIds);
    return [...this.requests.values()]
      .filter((request) => ids.has(request.vehicleId))
      .map((request) => ({ ...request }));
  }

  async listServiceRequestsByGarageIds(
    garageIds: string[],
    assignedMechanicId?: string,
  ): Promise<ServiceRequestRecord[]> {
    const ids = new Set(garageIds);
    return [...this.requests.values()]
      .filter(
        (request) =>
          ids.has(request.garageId) &&
          (!assignedMechanicId || request.assignedMechanicId === assignedMechanicId),
      )
      .map((request) => ({ ...request }));
  }

  async createServiceRequest(
    id: string,
    data: ServiceRequestCreateData,
  ): Promise<ServiceRequestRecord> {
    const request: ServiceRequestRecord = { $id: id, ...data };
    this.requests.set(id, request);
    return { ...request };
  }

  async updateServiceRequest(
    id: string,
    data: ServiceRequestUpdateData,
  ): Promise<ServiceRequestRecord> {
    const existing = this.requests.get(id);
    if (!existing) throw new Error(`Unknown request: ${id}`);
    const updated: ServiceRequestRecord = { ...existing };
    if (data.status !== undefined) updated.status = data.status;
    if (data.assignedMechanicId !== undefined) {
      updated.assignedMechanicId = data.assignedMechanicId;
    }
    if (data.finalCost !== undefined) updated.finalCost = data.finalCost;
    if (data.notes !== undefined) updated.notes = data.notes;
    this.requests.set(id, updated);
    return { ...updated };
  }

  async getOrganization(id: string): Promise<OrganizationRecord | null> {
    const organization = this.organizations.get(id);
    return organization ? { ...organization } : null;
  }

  async findGarageOrganization(garageId: string): Promise<OrganizationRecord | null> {
    const organization = [...this.organizations.values()].find(
      (candidate) => candidate.type === 'garage' && candidate.sourceId === garageId,
    );
    return organization ? { ...organization } : null;
  }

  async listOrganizationsByIds(ids: string[]): Promise<OrganizationRecord[]> {
    const organizations: OrganizationRecord[] = [];
    for (const id of new Set(ids)) {
      const organization = this.organizations.get(id);
      if (organization) organizations.push({ ...organization });
    }
    return organizations;
  }

  async listMembershipsByUser(userId: string): Promise<MembershipRecord[]> {
    return [...this.memberships.values()]
      .filter((membership) => membership.userId === userId)
      .map((membership) => ({ ...membership }));
  }

  async listActiveMechanicMemberships(orgId: string): Promise<MembershipRecord[]> {
    return [...this.memberships.values()]
      .filter(
        (membership) =>
          membership.orgId === orgId &&
          membership.role === 'mechanic' &&
          membership.status === 'active',
      )
      .map((membership) => ({ ...membership }));
  }

  async getProfileByUserId(userId: string): Promise<ProfileRecord | null> {
    const profile = [...this.profiles.values()].find(
      (candidate) => candidate.userId === userId,
    );
    return profile ? { ...profile } : null;
  }

  async listProfilesByUserIds(userIds: string[]): Promise<ProfileRecord[]> {
    const requested = new Set(userIds);
    return [...this.profiles.values()]
      .filter((profile) => requested.has(profile.userId))
      .map((profile) => ({ ...profile }));
  }

  async createServiceRequestEvent(event: ServiceRequestEventRecord): Promise<void> {
    const existing = this.events.get(event.requestId) ?? [];
    existing.push({ ...event });
    this.events.set(event.requestId, existing);
  }

  async listServiceRequestEvents(requestId: string): Promise<ServiceRequestEventRecord[]> {
    return (this.events.get(requestId) ?? []).map((event) => ({ ...event }));
  }

  async createAuditEvent(event: AuditEventRecord): Promise<void> {
    this.audits.push({ ...event });
  }
}

interface Fixture {
  store: MemoryPlatformStore;
  platform: PlatformServices;
  service: ServiceRequestService;
  tokens: Map<string, string>;
}

function createFixture(): Fixture {
  const store = new MemoryPlatformStore();

  store.organizations.set('org-a', {
    $id: 'org-a',
    name: 'Garage A',
    type: 'garage',
    status: 'active',
    sourceId: 'garage-a',
  });
  store.organizations.set('org-b', {
    $id: 'org-b',
    name: 'Garage B',
    type: 'garage',
    status: 'active',
    sourceId: 'garage-b',
  });
  store.organizations.set('org-suspended', {
    $id: 'org-suspended',
    name: 'Suspended Garage',
    type: 'garage',
    status: 'suspended',
    sourceId: 'garage-suspended',
  });

  store.vehicles.set('vehicle-a', {
    $id: 'vehicle-a',
    userId: 'customer-a',
    make: 'Toyota',
    model: 'Corolla',
    year: 2004,
    engine: '1ZZ-FE',
  });
  store.vehicles.set('vehicle-b', {
    $id: 'vehicle-b',
    userId: 'customer-b',
    make: 'Toyota',
    model: 'Vitz',
    year: 2014,
    engine: '1NR-FE',
  });

  const profiles: ProfileRecord[] = [
    {
      $id: 'profile-customer-a',
      userId: 'customer-a',
      fullName: 'Customer A',
      email: 'customer-a@example.test',
      phone: '+000-000-0001',
    },
    {
      $id: 'profile-customer-b',
      userId: 'customer-b',
      fullName: 'Customer B',
      email: 'customer-b@example.test',
      phone: '+000-000-0002',
    },
    {
      $id: 'profile-owner-a',
      userId: 'owner-a',
      fullName: 'Owner A',
      email: 'owner-a@example.test',
    },
    {
      $id: 'profile-mechanic-a1',
      userId: 'mechanic-a1',
      fullName: 'Mechanic A1',
      email: 'mechanic-a1@example.test',
      phone: '+000-000-0011',
      specialization: 'Brakes',
    },
    {
      $id: 'profile-mechanic-a2',
      userId: 'mechanic-a2',
      fullName: 'Mechanic A2',
      email: 'mechanic-a2@example.test',
    },
    {
      $id: 'profile-mechanic-inactive',
      userId: 'mechanic-inactive',
      fullName: 'Inactive Mechanic',
      email: 'mechanic-inactive@example.test',
    },
    {
      $id: 'profile-mechanic-b',
      userId: 'mechanic-b',
      fullName: 'Mechanic B',
      email: 'mechanic-b@example.test',
    },
    {
      $id: 'profile-owner-b',
      userId: 'owner-b',
      fullName: 'Owner B',
      email: 'owner-b@example.test',
      phone: '+000-000-0002',
      status: 'active',
    },
  ];
  for (const profile of profiles) store.profiles.set(profile.$id ?? profile.userId, profile);

  const memberships: MembershipRecord[] = [
    {
      $id: 'membership-owner-a',
      userId: 'owner-a',
      orgId: 'org-a',
      role: 'garage_owner',
      status: 'active',
    },
    {
      $id: 'membership-mechanic-a1',
      userId: 'mechanic-a1',
      orgId: 'org-a',
      role: 'mechanic',
      status: 'active',
    },
    {
      $id: 'membership-mechanic-a2',
      userId: 'mechanic-a2',
      orgId: 'org-a',
      role: 'mechanic',
      status: 'active',
    },
    {
      $id: 'membership-mechanic-inactive',
      userId: 'mechanic-inactive',
      orgId: 'org-a',
      role: 'mechanic',
      status: 'revoked',
    },
    {
      $id: 'membership-owner-b',
      userId: 'owner-b',
      orgId: 'org-b',
      role: 'garage_owner',
      status: 'active',
    },
    {
      $id: 'membership-mechanic-b',
      userId: 'mechanic-b',
      orgId: 'org-b',
      role: 'mechanic',
      status: 'active',
    },
  ];
  for (const membership of memberships) store.memberships.set(membership.$id, membership);

  const tokens = new Map<string, string>([
    ['token-customer-a', 'customer-a'],
    ['token-customer-b', 'customer-b'],
    ['token-owner-a', 'owner-a'],
    ['token-mechanic-a1', 'mechanic-a1'],
  ]);

  let idSequence = 0;
  let clock = 0;
  const platform: PlatformServices = {
    store,
    auth: {
      async verifyJwt(token: string): Promise<{ userId: string } | null> {
        const userId = tokens.get(token.trim());
        return userId ? { userId } : null;
      },
    },
    now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, clock++)),
    newId: (prefix: string) => `${prefix}-${++idSequence}`,
  };

  return {
    store,
    platform,
    service: createServiceRequestService(platform),
    tokens,
  };
}

function actor(userId: string): VerifiedActor {
  return { userId, correlationId: `corr-${userId}` };
}

async function expectPlatformError(
  promise: Promise<unknown>,
  status: number,
  message?: string | RegExp,
): Promise<PlatformError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(PlatformError);
    if (!(error instanceof PlatformError)) throw error;
    expect(error.status).toBe(status);
    if (message !== undefined) expect(error.message).toMatch(message);
    return error;
  }
  throw new Error(`Expected PlatformError with status ${status}.`);
}

function ids(requests: Array<{ $id: string }>): string[] {
  return requests.map((request) => request.$id).sort();
}

function parseAuditDetails(audit: AuditEventRecord): Record<string, unknown> {
  return JSON.parse(audit.details) as Record<string, unknown>;
}

describe('Phase 1A service request security', () => {
  let fixture: Fixture;

  beforeEach(() => {
    fixture = createFixture();
  });

  it('creates requests with server-controlled fields and writes creation audit', async () => {
    const customerA = actor('customer-a');
    const created = await fixture.service.create(customerA, {
      vehicleId: 'vehicle-a',
      garageId: 'garage-a',
      description: 'Brakes squeak when stopping',
      urgency: 'high',
      title: 'Brake check',
      status: 'completed',
      assignedMechanicId: 'mechanic-a1',
      finalCost: '0',
      notes: 'forged note',
      userId: 'owner-a',
      createdAt: '1999-01-01T00:00:00.000Z',
    });

    expect(created).toMatchObject({
      title: 'Brake check',
      description: 'Urgency: high. Brakes squeak when stopping',
      vehicleId: 'vehicle-a',
      garageId: 'garage-a',
      status: 'pending',
    });
    expect(created.assignedMechanicId).toBeUndefined();
    expect(created.finalCost).toBeUndefined();
    expect(created.notes).toBeUndefined();

    const events = await fixture.store.listServiceRequestEvents(created.$id);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: 'request_created',
      actorId: 'customer-a',
      organizationId: 'org-a',
      correlationId: 'corr-customer-a',
    });

    expect(fixture.store.audits).toHaveLength(1);
    expect(fixture.store.audits[0]).toMatchObject({
      actorId: 'customer-a',
      organizationId: 'org-a',
      action: 'service_request.create',
      resourceType: 'service_request',
      resourceId: created.$id,
      outcome: 'allowed',
      correlationId: 'corr-customer-a',
    });
  });

  it('denies creating requests for another customer vehicle or unavailable garages', async () => {
    await expectPlatformError(
      fixture.service.create(actor('customer-b'), {
        vehicleId: 'vehicle-a',
        garageId: 'garage-a',
        description: 'Not my vehicle',
      }),
      404,
      'Vehicle not found.',
    );
    await expectPlatformError(
      fixture.service.create(actor('customer-a'), {
        vehicleId: 'vehicle-a',
        garageId: 'garage-suspended',
        description: 'Suspended garage',
      }),
      404,
      'Garage not found or unavailable.',
    );
    await expectPlatformError(
      fixture.service.create(actor('customer-a'), {
        vehicleId: 'vehicle-a',
        garageId: 'garage-missing',
        description: 'Missing garage',
      }),
      404,
      'Garage not found or unavailable.',
    );

    expect(fixture.store.requests.size).toBe(0);
    expect(fixture.store.events.size).toBe(0);
    expect(fixture.store.audits).toHaveLength(3);
    for (const audit of fixture.store.audits) {
      expect(audit).toMatchObject({
        action: 'service_request.create',
        resourceType: 'vehicle',
        outcome: 'denied',
      });
    }
    expect(parseAuditDetails(fixture.store.audits[0])).toMatchObject({
      reason: 'vehicle_not_owned',
    });
    expect(parseAuditDetails(fixture.store.audits[1])).toMatchObject({
      reason: 'garage_unavailable',
    });
    expect(parseAuditDetails(fixture.store.audits[2])).toMatchObject({
      reason: 'garage_unavailable',
    });
  });

  it('lists only records visible through ownership, active garage ownership, or active assignment', async () => {
    const first = await fixture.service.create(actor('customer-a'), {
      vehicleId: 'vehicle-a',
      garageId: 'garage-a',
      description: 'First request',
    });
    const second = await fixture.service.create(actor('customer-b'), {
      vehicleId: 'vehicle-b',
      garageId: 'garage-a',
      description: 'Second request',
    });
    const otherGarage = await fixture.service.create(actor('customer-b'), {
      vehicleId: 'vehicle-b',
      garageId: 'garage-b',
      description: 'Other garage request',
    });
    await fixture.service.assignMechanic(actor('owner-a'), first.$id, {
      mechanicUserId: 'mechanic-a1',
    });

    expect(ids(await fixture.service.list(actor('customer-a')))).toEqual([first.$id]);
    expect(ids(await fixture.service.list(actor('customer-b')))).toEqual(
      [second.$id, otherGarage.$id].sort(),
    );
    expect(ids(await fixture.service.list(actor('owner-a')))).toEqual(
      [first.$id, second.$id].sort(),
    );
    expect(ids(await fixture.service.list(actor('owner-b')))).toEqual([otherGarage.$id]);
    expect(ids(await fixture.service.list(actor('mechanic-a1')))).toEqual([first.$id]);
    expect(await fixture.service.list(actor('mechanic-a2'))).toEqual([]);
    expect(await fixture.service.list(actor('mechanic-b'))).toEqual([]);

    const membership = fixture.store.memberships.get('membership-mechanic-a1');
    if (!membership) throw new Error('Missing mechanic membership');
    fixture.store.memberships.set('membership-mechanic-a1', {
      ...membership,
      status: 'revoked',
    });
    expect(await fixture.service.list(actor('mechanic-a1'))).toEqual([]);
    await expectPlatformError(fixture.service.get(actor('mechanic-a1'), first.$id), 404);
    await expectPlatformError(
      fixture.service.addNote(actor('mechanic-a1'), first.$id, { note: 'Still working' }),
      404,
    );

    const organization = fixture.store.organizations.get('org-a');
    if (!organization) throw new Error('Missing organization');
    fixture.store.organizations.set('org-a', { ...organization, status: 'suspended' });
    expect(await fixture.service.list(actor('owner-a'))).toEqual([]);
    await expectPlatformError(fixture.service.get(actor('owner-a'), first.$id), 404);
    expect(ids(await fixture.service.list(actor('customer-a')))).toEqual([first.$id]);
  });

  it('enforces role permissions, status transitions, final-cost validation, and privacy', async () => {
    const customerA = actor('customer-a');
    const ownerA = actor('owner-a');
    const mechanicA1 = actor('mechanic-a1');
    const created = await fixture.service.create(customerA, {
      vehicleId: 'vehicle-a',
      garageId: 'garage-a',
      description: 'Front brake service',
    });

    const detail = await fixture.service.get(customerA, created.$id);
    expect(detail.request.$id).toBe(created.$id);
    expect(detail.vehicle).toMatchObject({
      $id: 'vehicle-a',
      make: 'Toyota',
      model: 'Corolla',
      year: 2004,
      engine: '1ZZ-FE',
    });
    expect(detail.customer).toEqual({
      fullName: 'Customer A',
      email: 'customer-a@example.test',
      phone: '+000-000-0001',
    });
    expect(detail.history.map((event) => event.type)).toEqual(['request_created']);
    const history = await fixture.service.getHistory(customerA, created.$id);
    expect(history).toHaveLength(1);
    expect(history[0].details).toEqual({ status: 'pending' });

    await expectPlatformError(
      fixture.service.updateStatus(customerA, created.$id, { status: 'in_progress' }),
      403,
    );
    await expectPlatformError(
      fixture.service.assignMechanic(customerA, created.$id, { mechanicUserId: 'mechanic-a1' }),
      403,
    );
    await expectPlatformError(
      fixture.service.addNote(customerA, created.$id, { note: 'Customer note' }),
      403,
    );
    const denied = fixture.store.audits.filter((audit) => audit.outcome === 'denied');
    expect(denied.map((audit) => audit.action)).toEqual([
      'service_request.status_changed',
      'service_request.mechanic_assigned',
      'service_request.note_added',
    ]);
    expect(ids(await fixture.service.list(customerA))).toEqual([created.$id]);
    const unchanged = await fixture.service.get(customerA, created.$id);
    expect(unchanged.request.status).toBe('pending');
    expect(unchanged.request.assignedMechanicId).toBeUndefined();
    expect(unchanged.request.notes).toBeUndefined();
    expect(unchanged.history).toHaveLength(1);

    await expectPlatformError(
      fixture.service.updateStatus(ownerA, created.$id, { status: 'completed' }),
      409,
    );
    await expectPlatformError(
      fixture.service.updateStatus(ownerA, created.$id, { status: 'pending' }),
      409,
    );
    const started = await fixture.service.updateStatus(ownerA, created.$id, {
      status: 'in_progress',
    });
    expect(started.status).toBe('in_progress');

    for (const finalCost of ['abc', '-1', '1,23', 'Infinity', '1e3', '1.2.3']) {
      await expectPlatformError(
        fixture.service.updateStatus(ownerA, created.$id, {
          status: 'completed',
          finalCost,
        }),
        400,
        'Final cost must be a valid non-negative amount.',
      );
    }
    expect((await fixture.service.get(ownerA, created.$id)).request.status).toBe('in_progress');

    const assigned = await fixture.service.assignMechanic(ownerA, created.$id, {
      mechanicUserId: 'mechanic-a1',
    });
    expect(assigned.status).toBe('in_progress');
    const mechanicDetail = await fixture.service.get(mechanicA1, created.$id);
    expect(mechanicDetail.customer).toBeNull();

    await expectPlatformError(
      fixture.service.updateStatus(mechanicA1, created.$id, {
        status: 'completed',
        finalCost: '100',
      }),
      403,
      'Only the garage owner can set the final cost.',
    );
    await expectPlatformError(
      fixture.service.updateStatus(mechanicA1, created.$id, { status: 'pending' }),
      403,
    );

    const noted = await fixture.service.addNote(mechanicA1, created.$id, {
      note: 'Replaced front pads',
    });
    expect(noted.notes).toContain('Mechanic A1: Replaced front pads');

    const completed = await fixture.service.updateStatus(ownerA, created.$id, {
      status: 'completed',
      finalCost: ' 1,500.50 ',
    });
    expect(completed).toMatchObject({
      status: 'completed',
      finalCost: '1,500.50',
    });

    const finalHistory = await fixture.service.getHistory(ownerA, created.$id);
    expect(finalHistory.map((event) => event.type)).toEqual([
      'request_created',
      'status_changed',
      'mechanic_assigned',
      'note_added',
      'status_changed',
    ]);
    await expectPlatformError(
      fixture.service.updateStatus(ownerA, created.$id, { status: 'in_progress' }),
      409,
      'Completed service requests cannot be changed.',
    );
    await expectPlatformError(
      fixture.service.assignMechanic(ownerA, created.$id, { mechanicUserId: 'mechanic-a2' }),
      409,
      'Completed service requests cannot be reassigned.',
    );
  });

  it('supports assignment lifecycle and rejects cross-tenant, unauthorized, and inactive mechanics', async () => {
    const ownerA = actor('owner-a');
    const ownerB = actor('owner-b');
    const mechanicA1 = actor('mechanic-a1');
    const mechanicA2 = actor('mechanic-a2');
    const created = await fixture.service.create(actor('customer-a'), {
      vehicleId: 'vehicle-a',
      garageId: 'garage-a',
      description: 'Assignment test',
    });

    await expectPlatformError(
      fixture.service.assignMechanic(ownerB, created.$id, { mechanicUserId: 'mechanic-b' }),
      404,
    );
    await expectPlatformError(
      fixture.service.assignMechanic(mechanicA1, created.$id, { mechanicUserId: 'mechanic-a1' }),
      404,
    );
    await expectPlatformError(
      fixture.service.assignMechanic(ownerA, created.$id, { mechanicUserId: 'mechanic-b' }),
      422,
      'Mechanic is not an active member of this garage.',
    );
    await expectPlatformError(
      fixture.service.assignMechanic(ownerA, created.$id, { mechanicUserId: 'mechanic-inactive' }),
      422,
    );
    await expectPlatformError(
      fixture.service.assignMechanic(ownerA, created.$id, { mechanicUserId: 'mechanic-missing' }),
      422,
    );
    await expectPlatformError(fixture.service.assignMechanic(ownerA, created.$id, {}), 400);
    await expectPlatformError(
      fixture.service.assignMechanic(ownerA, created.$id, { mechanicUserId: 42 }),
      400,
    );

    const noOp = await fixture.service.assignMechanic(ownerA, created.$id, {
      mechanicUserId: null,
    });
    expect(noOp.status).toBe('pending');
    expect(noOp.assignedMechanicId).toBeUndefined();
    expect(await fixture.store.listServiceRequestEvents(created.$id)).toHaveLength(1);

    const first = await fixture.service.assignMechanic(ownerA, created.$id, {
      mechanicUserId: 'mechanic-a1',
    });
    expect(first).toMatchObject({
      status: 'in_progress',
      assignedMechanicId: 'mechanic-a1',
    });
    await expectPlatformError(fixture.service.get(mechanicA2, created.$id), 404);
    expect(await fixture.service.list(mechanicA2)).toEqual([]);

    const reassigned = await fixture.service.assignMechanic(ownerA, created.$id, {
      mechanicUserId: 'mechanic-a2',
    });
    expect(reassigned).toMatchObject({
      status: 'in_progress',
      assignedMechanicId: 'mechanic-a2',
    });
    await expectPlatformError(fixture.service.get(mechanicA1, created.$id), 404);
    await expectPlatformError(
      fixture.service.addNote(mechanicA1, created.$id, { note: 'Stale note' }),
      404,
    );
    const noted = await fixture.service.addNote(mechanicA2, created.$id, {
      note: 'Working on it',
    });
    expect(noted.notes).toContain('Mechanic A2: Working on it');

    const unassigned = await fixture.service.assignMechanic(ownerA, created.$id, {
      mechanicUserId: null,
    });
    expect(unassigned.status).toBe('pending');
    expect(unassigned.assignedMechanicId).toBeUndefined();
    await expectPlatformError(fixture.service.get(mechanicA2, created.$id), 404);

    await fixture.service.assignMechanic(ownerA, created.$id, {
      mechanicUserId: 'mechanic-a1',
    });
    const completed = await fixture.service.updateStatus(ownerA, created.$id, {
      status: 'completed',
      finalCost: '0',
    });
    expect(completed.finalCost).toBe('0');
    await expectPlatformError(
      fixture.service.assignMechanic(ownerA, created.$id, { mechanicUserId: 'mechanic-a2' }),
      409,
    );

    const events = await fixture.store.listServiceRequestEvents(created.$id);
    expect(events.map((event) => event.type)).toEqual([
      'request_created',
      'mechanic_assigned',
      'mechanic_reassigned',
      'note_added',
      'mechanic_unassigned',
      'mechanic_assigned',
      'status_changed',
    ]);
    const allowedActions = fixture.store.audits
      .filter((audit) => audit.outcome === 'allowed')
      .map((audit) => audit.action);
    expect(allowedActions).toEqual([
      'service_request.create',
      'service_request.mechanic_assigned',
      'service_request.mechanic_reassigned',
      'service_request.note_added',
      'service_request.mechanic_unassigned',
      'service_request.mechanic_assigned',
      'service_request.status_changed',
    ]);
    const lastDenied = fixture.store.audits.at(-1);
    expect(lastDenied).toMatchObject({
      action: 'service_request.mechanic_assigned',
      outcome: 'denied',
      actorId: 'owner-a',
    });
    if (lastDenied) {
      expect(parseAuditDetails(lastDenied)).toMatchObject({ reason: 'request_completed' });
    }
  });

  it('audits denied read and history access without leaking another tenant record', async () => {
    const created = await fixture.service.create(actor('customer-a'), {
      vehicleId: 'vehicle-a',
      garageId: 'garage-a',
      description: 'Private customer request',
    });

    await expectPlatformError(
      fixture.service.get(actor('customer-b'), created.$id),
      404,
      'Service request not found.',
    );
    await expectPlatformError(
      fixture.service.getHistory(actor('customer-b'), created.$id),
      404,
      'Service request not found.',
    );
    await expectPlatformError(fixture.service.get(actor('owner-b'), created.$id), 404);
    await expectPlatformError(fixture.service.get(actor('mechanic-a1'), created.$id), 404);

    const denied = fixture.store.audits.filter((audit) => audit.outcome === 'denied');
    expect(denied).toHaveLength(4);
    expect(denied.map((audit) => audit.action)).toEqual([
      'service_request.read',
      'service_request.read_history',
      'service_request.read',
      'service_request.read',
    ]);
    for (const audit of denied) {
      expect(audit).toMatchObject({
        resourceType: 'service_request',
        resourceId: created.$id,
        outcome: 'denied',
      });
      expect(parseAuditDetails(audit)).toMatchObject({ reason: 'not_visible' });
    }

    await fixture.service.get(actor('customer-a'), created.$id);
    await fixture.service.getHistory(actor('customer-a'), created.$id);
    expect(fixture.store.audits.filter((audit) => audit.outcome === 'denied')).toHaveLength(4);
  });

  it('lists only active mechanics for authenticated garage owners', async () => {
    const ownerA = actor('owner-a');
    const mechanicsA = await fixture.service.listAssignableMechanics(ownerA);
    expect(mechanicsA.map((mechanic) => mechanic.userId).sort()).toEqual([
      'mechanic-a1',
      'mechanic-a2',
    ]);
    expect(
      mechanicsA.every(
        (mechanic) => mechanic.garageId === 'garage-a' && mechanic.organizationId === 'org-a',
      ),
    ).toBe(true);
    expect(mechanicsA.find((mechanic) => mechanic.userId === 'mechanic-a1')).toMatchObject({
      fullName: 'Mechanic A1',
      email: 'mechanic-a1@example.test',
      phone: '+000-000-0011',
      specialization: 'Brakes',
    });

    const mechanicsB = await fixture.service.listAssignableMechanics(actor('owner-b'));
    expect(mechanicsB.map((mechanic) => mechanic.userId)).toEqual(['mechanic-b']);

    await expectPlatformError(
      fixture.service.listAssignableMechanics(actor('customer-a')),
      403,
      'You are not allowed to perform this action.',
    );
    const deniedAudit = fixture.store.audits.at(-1);
    expect(deniedAudit).toMatchObject({
      actorId: 'customer-a',
      action: 'garage.list_mechanics',
      resourceType: 'garage',
      outcome: 'denied',
    });

    const membership = fixture.store.memberships.get('membership-owner-a');
    if (!membership) throw new Error('Missing owner membership');
    fixture.store.memberships.set('membership-owner-a', {
      ...membership,
      status: 'revoked',
    });
    await expectPlatformError(fixture.service.listAssignableMechanics(ownerA), 403);
  });

  it('keeps garage-owner privileges when the user also has an active mechanic membership', async () => {
    const local = createFixture();
    const ownerMembership = local.store.memberships.get('membership-owner-a');
    if (!ownerMembership) throw new Error('Missing owner membership');
    local.store.memberships.delete('membership-owner-a');
    local.store.memberships.set('membership-owner-a-mechanic', {
      ...ownerMembership,
      $id: 'membership-owner-a-mechanic',
      role: 'mechanic',
    });
    local.store.memberships.set('membership-owner-a', ownerMembership);

    const created = await local.service.create(actor('customer-a'), {
      vehicleId: 'vehicle-a',
      garageId: 'garage-a',
      description: 'Multiple membership test',
    });
    const assigned = await local.service.assignMechanic(actor('owner-a'), created.$id, {
      mechanicUserId: 'mechanic-a1',
    });
    expect(assigned).toMatchObject({
      status: 'in_progress',
      assignedMechanicId: 'mechanic-a1',
    });

    const decision = await authorize(
      actor('owner-a'),
      'service_request:assign',
      { type: 'service_request', id: created.$id },
      local.store,
    );
    expect(decision.allowed).toBe(true);
    if (decision.allowed) {
      expect(decision.context.relationships).toMatchObject({
        isGarageOwner: true,
        isAssignedMechanic: false,
      });
    }
  });

  it('enforces JWT auth and tenant isolation through the /api/v1 HTTP routes', async () => {
    const app = createApp({ platform: fixture.platform });
    const server: Server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address() as AddressInfo;
    const base = `http://127.0.0.1:${address.port}`;

    try {
      const unauthenticated = await fetch(`${base}/api/v1/service-requests`);
      expect(unauthenticated.status).toBe(401);
      expect(await unauthenticated.json()).toEqual({ error: 'Authentication required.' });

      const invalidToken = await fetch(`${base}/api/v1/service-requests`, {
        headers: { Authorization: 'Bearer invalid-token' },
      });
      expect(invalidToken.status).toBe(401);
      expect(await invalidToken.json()).toEqual({
        error: 'Invalid or expired authentication token.',
      });

      const createResponse = await fetch(`${base}/api/v1/service-requests`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer token-customer-a',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          vehicleId: 'vehicle-a',
          garageId: 'garage-a',
          description: 'Brakes squeak',
          urgency: 'high',
          status: 'completed',
        }),
      });
      expect(createResponse.status).toBe(201);
      const created = (await createResponse.json()) as {
        request: { $id: string; status: string; description: string; assignedMechanicId?: string };
      };
      expect(created.request).toMatchObject({
        status: 'pending',
        description: 'Urgency: high. Brakes squeak',
      });
      expect(created.request.assignedMechanicId).toBeUndefined();
      const requestId = created.request.$id;

      const crossTenantRead = await fetch(`${base}/api/v1/service-requests/${requestId}`, {
        headers: { Authorization: 'Bearer token-customer-b' },
      });
      expect(crossTenantRead.status).toBe(404);
      expect(await crossTenantRead.json()).toEqual({ error: 'Service request not found.' });

      const crossTenantHistory = await fetch(
        `${base}/api/v1/service-requests/${requestId}/history`,
        { headers: { Authorization: 'Bearer token-customer-b' } },
      );
      expect(crossTenantHistory.status).toBe(404);

      const customerPatch = await fetch(
        `${base}/api/v1/service-requests/${requestId}/status`,
        {
          method: 'PATCH',
          headers: {
            Authorization: 'Bearer token-customer-a',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ status: 'in_progress' }),
        },
      );
      expect(customerPatch.status).toBe(403);
      expect(await customerPatch.json()).toEqual({
        error: 'You are not allowed to perform this action.',
      });

      const ownerAssign = await fetch(`${base}/api/v1/service-requests/${requestId}/assign`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer token-owner-a',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ mechanicUserId: 'mechanic-a1' }),
      });
      expect(ownerAssign.status).toBe(200);
      const assigned = (await ownerAssign.json()) as {
        request: { status: string; assignedMechanicId?: string };
      };
      expect(assigned.request).toMatchObject({
        status: 'in_progress',
        assignedMechanicId: 'mechanic-a1',
      });

      const mechanicRead = await fetch(`${base}/api/v1/service-requests/${requestId}`, {
        headers: { Authorization: 'Bearer token-mechanic-a1' },
      });
      expect(mechanicRead.status).toBe(200);
      const mechanicDetail = (await mechanicRead.json()) as { customer: unknown };
      expect(mechanicDetail.customer).toBeNull();

      const mechanicCost = await fetch(
        `${base}/api/v1/service-requests/${requestId}/status`,
        {
          method: 'PATCH',
          headers: {
            Authorization: 'Bearer token-mechanic-a1',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ status: 'completed', finalCost: '100' }),
        },
      );
      expect(mechanicCost.status).toBe(403);
      expect(await mechanicCost.json()).toEqual({
        error: 'Only the garage owner can set the final cost.',
      });

      const ownerComplete = await fetch(
        `${base}/api/v1/service-requests/${requestId}/status`,
        {
          method: 'PATCH',
          headers: {
            Authorization: 'Bearer token-owner-a',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ status: 'completed', finalCost: '250.00' }),
        },
      );
      expect(ownerComplete.status).toBe(200);
      const completed = (await ownerComplete.json()) as {
        request: { status: string; finalCost?: string };
      };
      expect(completed.request).toMatchObject({
        status: 'completed',
        finalCost: '250.00',
      });

      const deniedAudits = fixture.store.audits.filter((audit) => audit.outcome === 'denied');
      expect(deniedAudits.map((audit) => audit.action)).toEqual([
        'service_request.read',
        'service_request.read_history',
        'service_request.status_changed',
        'service_request.status_changed',
      ]);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });
});
