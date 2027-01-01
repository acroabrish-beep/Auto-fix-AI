/** Local Node entry point for the AutoFix Campus API. */
import { app, PORT } from './server';
import { resolveGeminiConfig } from './server/platform/runtimeConfig';

app.listen(PORT, () => {
  console.log(`AutoFix Campus API listening on http://localhost:${PORT}`);
  const gemini = resolveGeminiConfig();
  if (!gemini.apiKey) {
    console.log(`${gemini.error || 'GEMINI_API_KEY is not set'}: quiz suggestion will return an honest 503; PDF extraction and RAG still work.`);
  }
});
