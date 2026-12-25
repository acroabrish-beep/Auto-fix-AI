import { account } from '../../lib/appwrite';

/**
 * Browser client for the server-enforced Phase 1A Platform API.
 *
 * Every request mints a short-lived Appwrite JWT and sends it to the server,
 * which verifies identity and resolves tenant authorization from trusted
 * database relationships. No client-supplied user/role/garage ID is trusted.
 */

export interface ServiceRequestItem {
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

export interface ServiceRequestHistoryEvent {
  $id: string;
  type: string;
  actorId: string;
  createdAt: string;
  correlationId: string;
  details: unknown;
}

export interface ServiceRequestVehicle {
  $id: string;
  make: string;
  model: string;
  year: string | number | null;
  engine: string;
}

export interface ServiceRequestCustomer {
  fullName: string;
  email: string;
  phone: string;
}

export interface ServiceRequestDetail {
  request: ServiceRequestItem;
  history: ServiceRequestHistoryEvent[];
  vehicle: ServiceRequestVehicle | null;
  customer: ServiceRequestCustomer | null;
}

export interface AssignableMechanic {
  userId: string;
  garageId: string;
  organizationId: string;
  fullName: string;
  email: string;
  phone: string;
  specialization: string;
}

export interface CreateServiceRequestInput {
  vehicleId: string;
  garageId?: string;
  description: string;
  urgency?: 'low' | 'medium' | 'high';
  title?: string;
}

export class ServiceRequestApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ServiceRequestApiError';
    this.status = status;
  }
}

function messageForStatus(status: number): string {
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403) return 'You are not allowed to perform this action.';
  if (status === 404) return 'The requested item was not found.';
  if (status === 503) return 'The service request API is temporarily unavailable.';
  return 'The request could not be completed. Please try again.';
}

function serviceErrorStatus(message: string, status: number): never {
  throw new ServiceRequestApiError(message || messageForStatus(status), status);
}

async function platformRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  let jwt: string;
  try {
    const result = await account.createJWT();
    jwt = result.jwt;
  } catch {
    serviceErrorStatus('Your session has expired. Please sign in again.', 401);
  }

  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${jwt}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    serviceErrorStatus('Network error. Please check your connection and try again.', 0);
  }

  let payload: any = null;
  try {
    const text = await response.text();
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const serverMessage =
      payload && typeof payload.error === 'string' ? payload.error : '';
    serviceErrorStatus(serverMessage || messageForStatus(response.status), response.status);
  }
  if (payload === null) {
    serviceErrorStatus('The server returned an invalid response. Please try again.', 500);
  }
  return payload as T;
}

export const serviceRequestsApi = {
  async listMine(): Promise<ServiceRequestItem[]> {
    const result = await platformRequest<{ requests: ServiceRequestItem[] }>('/service-requests');
    return Array.isArray(result.requests) ? result.requests : [];
  },

  async get(id: string): Promise<ServiceRequestDetail> {
    return await platformRequest<ServiceRequestDetail>(
      `/service-requests/${encodeURIComponent(id)}`,
    );
  },

  async getHistory(id: string): Promise<ServiceRequestHistoryEvent[]> {
    const result = await platformRequest<{ history: ServiceRequestHistoryEvent[] }>(
      `/service-requests/${encodeURIComponent(id)}/history`,
    );
    return Array.isArray(result.history) ? result.history : [];
  },

  async create(input: CreateServiceRequestInput): Promise<ServiceRequestItem> {
    const body: Record<string, unknown> = {
      vehicleId: input.vehicleId,
      garageId: input.garageId ?? '',
      description: input.description,
    };
    if (input.urgency) body.urgency = input.urgency;
    if (input.title) body.title = input.title;
    const result = await platformRequest<{ request: ServiceRequestItem }>('/service-requests', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return result.request;
  },

  async updateStatus(
    id: string,
    input: { status: string; finalCost?: string },
  ): Promise<ServiceRequestItem> {
    const body: Record<string, unknown> = { status: input.status };
    if (input.finalCost !== undefined) body.finalCost = input.finalCost;
    const result = await platformRequest<{ request: ServiceRequestItem }>(
      `/service-requests/${encodeURIComponent(id)}/status`,
      { method: 'PATCH', body: JSON.stringify(body) },
    );
    return result.request;
  },

  async assignMechanic(id: string, mechanicUserId: string | null): Promise<ServiceRequestItem> {
    const result = await platformRequest<{ request: ServiceRequestItem }>(
      `/service-requests/${encodeURIComponent(id)}/assign`,
      {
        method: 'POST',
        body: JSON.stringify({ mechanicUserId: mechanicUserId || null }),
      },
    );
    return result.request;
  },

  async addNote(id: string, note: string): Promise<ServiceRequestItem> {
    const result = await platformRequest<{ request: ServiceRequestItem }>(
      `/service-requests/${encodeURIComponent(id)}/notes`,
      { method: 'POST', body: JSON.stringify({ note }) },
    );
    return result.request;
  },

  async listAssignableMechanics(): Promise<AssignableMechanic[]> {
    const result = await platformRequest<{ mechanics: AssignableMechanic[] }>(
      '/garages/mechanics',
    );
    return Array.isArray(result.mechanics) ? result.mechanics : [];
  },
};
