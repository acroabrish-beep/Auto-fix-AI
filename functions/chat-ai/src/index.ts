/*
  APPWRITE FUNCTION: chat-ai

  Secure proxy between the AutoFix AI chat UI and the Gemini API.

  GEMINI_API_KEY (and optionally GEMINI_MODEL) must be stored in the Appwrite
  Function environment variables. They must never be exposed to the browser.

  Input  (POST JSON): { "message": "...", "systemPrompt": "..." }
  Output (JSON):      { "reply": "..." } | { "error": "..." }
*/

export default async (context: any) => {
  const { req, res, log, error } = context;

  const geminiApiKey = process.env.GEMINI_API_KEY || '';
  const geminiModel = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

  if (!geminiApiKey) {
    error('Missing GEMINI_API_KEY environment variable.');
    return res.json(
      { error: 'Gemini AI is not configured. Set GEMINI_API_KEY for the chat-ai function.' },
      503
    );
  }

  if (req.method !== 'POST') {
    return res.json({ error: 'Method not allowed. Use POST.' }, 405);
  }

  let payload: any;
  try {
    payload = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  } catch {
    return res.json({ error: 'Invalid JSON payload' }, 400);
  }

  const message: string | undefined = payload?.message;
  if (!message || typeof message !== 'string' || !message.trim()) {
    return res.json({ error: 'A "message" string is required.' }, 400);
  }
  const systemPrompt: string | undefined =
    typeof payload?.systemPrompt === 'string' ? payload.systemPrompt : undefined;

  log('Chat message received: ' + message.slice(0, 80));

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': geminiApiKey,
        },
        body: JSON.stringify({
          ...(systemPrompt ? { systemInstruction: { parts: [{ text: systemPrompt }] } } : {}),
          contents: [{ role: 'user', parts: [{ text: message.trim() }] }],
        }),
      }
    );

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      error(`Gemini API error status=${response.status} body=${errorText}`);
      return res.json(
        { error: `Gemini API request failed (${response.status}). Check GEMINI_API_KEY and GEMINI_MODEL.` },
        502
      );
    }

    const aiData = await response.json();
    const reply = aiData?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!reply) {
      error('Gemini returned an empty response.');
      return res.json({ error: 'Gemini returned an empty response. Check GEMINI_MODEL.' }, 502);
    }

    return res.json({ reply });
  } catch (err: any) {
    error('Gemini call error: ' + (err?.message || err));
    return res.json(
      { error: 'Gemini API is unreachable. Check the network and Gemini API configuration.' },
      502
    );
  }
};
