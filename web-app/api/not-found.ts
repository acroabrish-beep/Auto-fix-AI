import type { IncomingMessage, ServerResponse } from 'node:http';

/** JSON 404 for unknown /api paths so the SPA rewrite never returns HTML to API clients. */
export default function handler(_request: IncomingMessage, response: ServerResponse): void {
  response.statusCode = 404;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.end(JSON.stringify({ error: 'Unknown API route.' }));
}
