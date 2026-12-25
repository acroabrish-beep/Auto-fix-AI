import { Router, type Request, type RequestHandler, type Response } from 'express';
import type { PlatformServices, VerifiedActor } from './model.js';
import {
  createServiceRequestService,
  type ServiceRequestService,
} from './serviceRequests.js';

const UNAUTHENTICATED_MESSAGE = 'Authentication required.';
const INVALID_TOKEN_MESSAGE = 'Invalid or expired authentication token.';

function readBearerToken(request: Request): string | null {
  const header = request.headers.authorization;
  if (typeof header !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  const token = match?.[1]?.trim();
  return token || null;
}

/**
 * Versioned Platform API for service requests. Mounted at /api/v1.
 * Every route requires an Appwrite JWT verified server-side.
 */
export function createPlatformRouter(platform: PlatformServices | null): Router {
  const router = Router();

  if (!platform) {
    router.use((_request: Request, response: Response) => {
      response.status(503).json({
        error: 'The service request API is not configured on this server.',
      });
    });
    return router;
  }

  const service: ServiceRequestService = createServiceRequestService(platform);
  const actors = new WeakMap<Request, VerifiedActor>();

  const requireActor: RequestHandler = (request, response, next) => {
    response.setHeader('Cache-Control', 'no-store');
    const token = readBearerToken(request);
    if (!token) {
      response.status(401).json({ error: UNAUTHENTICATED_MESSAGE });
      return;
    }
    const correlationId = platform.newId('corr');
    Promise.resolve()
      .then(() => platform.auth.verifyJwt(token))
      .then((verified) => {
        if (!verified || typeof verified.userId !== 'string' || !verified.userId.trim()) {
          response.status(401).json({ error: INVALID_TOKEN_MESSAGE });
          return;
        }
        actors.set(request, { userId: verified.userId, correlationId });
        next();
      })
      .catch(() => {
        response.status(401).json({ error: INVALID_TOKEN_MESSAGE });
      });
  };

  const wrap = (
    handler: (
      request: Request,
      response: Response,
      actor: VerifiedActor,
    ) => Promise<void>,
  ): RequestHandler => {
    return (request, response, next) => {
      const actor = actors.get(request);
      if (!actor) {
        response.status(401).json({ error: UNAUTHENTICATED_MESSAGE });
        return;
      }
      handler(request, response, actor).catch(next);
    };
  };

  router.use(requireActor);

  router.get(
    '/service-requests',
    wrap(async (request, response, actor) => {
      const requests = await service.list(actor);
      response.json({ requests });
    }),
  );

  router.post(
    '/service-requests',
    wrap(async (request, response, actor) => {
      const created = await service.create(actor, request.body);
      response.status(201).json({ request: created });
    }),
  );

  router.get(
    '/garages/mechanics',
    wrap(async (_request, response, actor) => {
      const mechanics = await service.listAssignableMechanics(actor);
      response.json({ mechanics });
    }),
  );

  router.get(
    '/service-requests/:id/history',
    wrap(async (request, response, actor) => {
      const history = await service.getHistory(actor, request.params.id);
      response.json({ history });
    }),
  );

  router.get(
    '/service-requests/:id',
    wrap(async (request, response, actor) => {
      const detail = await service.get(actor, request.params.id);
      response.json(detail);
    }),
  );

  router.patch(
    '/service-requests/:id/status',
    wrap(async (request, response, actor) => {
      const updated = await service.updateStatus(actor, request.params.id, request.body);
      response.json({ request: updated });
    }),
  );

  router.post(
    '/service-requests/:id/assign',
    wrap(async (request, response, actor) => {
      const updated = await service.assignMechanic(
        actor,
        request.params.id,
        request.body,
      );
      response.json({ request: updated });
    }),
  );

  router.post(
    '/service-requests/:id/notes',
    wrap(async (request, response, actor) => {
      const updated = await service.addNote(actor, request.params.id, request.body);
      response.json({ request: updated });
    }),
  );

  return router;
}
