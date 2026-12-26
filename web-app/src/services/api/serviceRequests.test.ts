import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createJWT: vi.fn(),
}));

vi.mock('../../lib/appwrite', () => ({
  account: { createJWT: mocks.createJWT },
}));

import { ServiceRequestApiError, serviceRequestsApi } from './serviceRequests';

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  };
}

describe('serviceRequestsApi', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    mocks.createJWT.mockReset();
    mocks.createJWT.mockResolvedValue({ jwt: 'platform-api-jwt' });
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('mints a fresh JWT and sends it as a bearer token to the Platform API', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { requests: [{ $id: 'req-1' }] }));

    const result = await serviceRequestsApi.listMine();

    expect(result).toEqual([{ $id: 'req-1' }]);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/service-requests',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer platform-api-jwt',
          Accept: 'application/json',
        }),
      }),
    );
  });

  it('sends JSON bodies and validates created/updated request envelopes', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, { request: { $id: 'req-2', status: 'pending' } }));

    const created = await serviceRequestsApi.create({
      vehicleId: 'veh-1',
      garageId: 'garage-1',
      description: 'Brake noise',
    });

    expect(created).toEqual({ $id: 'req-2', status: 'pending' });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/v1/service-requests');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({
      vehicleId: 'veh-1',
      garageId: 'garage-1',
      description: 'Brake noise',
    });
  });

  it('surfaces server error messages with their HTTP status', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(403, { error: 'You are not allowed to perform this action.' }),
    );

    await expect(serviceRequestsApi.addNote('req-1', 'note')).rejects.toMatchObject({
      name: 'ServiceRequestApiError',
      message: 'You are not allowed to perform this action.',
      status: 403,
    });
  });

  it('rejects malformed or structurally invalid success responses', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => 'not json',
    });
    await expect(serviceRequestsApi.listMine()).rejects.toBeInstanceOf(ServiceRequestApiError);

    fetchMock.mockResolvedValueOnce(jsonResponse(200, { requests: 'not-an-array' }));
    await expect(serviceRequestsApi.listMine()).rejects.toThrow(/invalid response/i);

    fetchMock.mockResolvedValueOnce(jsonResponse(200, {}));
    await expect(
      serviceRequestsApi.create({ vehicleId: 'veh-1', description: 'Noise' }),
    ).rejects.toThrow(/invalid response/i);
  });

  it('fails with a controlled 401 when a JWT cannot be minted', async () => {
    mocks.createJWT.mockRejectedValueOnce(new Error('session expired'));

    await expect(serviceRequestsApi.listMine()).rejects.toMatchObject({
      status: 401,
      message: 'Your session has expired. Please sign in again.',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
