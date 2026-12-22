/** Local Node entry point for the AutoFix Campus API. */
import { app, PORT } from './server';

app.listen(PORT, () => {
  console.log(`AutoFix Campus API listening on http://localhost:${PORT}`);
  if (!process.env.GEMINI_API_KEY) {
    console.log('GEMINI_API_KEY is not set: quiz suggestion will return an honest 503; PDF extraction and RAG still work.');
  }
});
