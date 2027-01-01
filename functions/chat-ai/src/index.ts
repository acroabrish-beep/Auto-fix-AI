/*
  APPWRITE FUNCTION: chat-ai

  Canonical implementation: ../index.js

  This file previously contained a separate, older proxy that trusted the
  client-supplied systemPrompt and skipped authentication. It now simply
  re-exports the hardened handler so there is a single source of truth for
  authentication, profile checks, rate limiting and the server-owned prompt.
*/
// @ts-expect-error The canonical handler is plain ESM JavaScript without type declarations.
export { default } from '../index.js';
