import { describe, expect, it } from 'vitest';
import { generateChatReply, parseChatResponse } from './chat';

describe('parseChatResponse (real Gemini replies only)', () => {
  it('accepts a genuine reply payload', () => {
    expect(parseChatResponse(JSON.stringify({ reply: 'Check the battery ground strap.' }))).toBe(
      'Check the battery ground strap.'
    );
  });

  it('accepts plain text and OpenAI-style choices', () => {
    expect(parseChatResponse('  Measure between BAT_POS and BAT_NEG.  ')).toBe(
      'Measure between BAT_POS and BAT_NEG.'
    );
    expect(
      parseChatResponse(JSON.stringify({ choices: [{ message: { content: 'Inspect the fuse.' } }] }))
    ).toBe('Inspect the fuse.');
  });

  it('never treats a legacy canned fallback as an AI answer', () => {
    expect(
      parseChatResponse(JSON.stringify({ fallback: 'Chat AI is temporarily unavailable.' }))
    ).toBeNull();
  });

  it('rejects the unavailable sentinel', () => {
    expect(parseChatResponse('Chat AI is temporarily unavailable. Please try again shortly.')).toBeNull();
  });

  it('returns null for empty or malformed bodies', () => {
    expect(parseChatResponse('')).toBeNull();
    expect(parseChatResponse('   ')).toBeNull();
    expect(parseChatResponse(JSON.stringify({ nope: true }))).toBeNull();
  });
});

describe('generateChatReply (no fake AI replies)', () => {
  it('rejects an empty question instead of answering with canned text', async () => {
    await expect(generateChatReply('   ')).rejects.toThrow(/enter a question/i);
  });

  it('rejects an over-long question', async () => {
    await expect(generateChatReply('x'.repeat(2001))).rejects.toThrow(/too long/i);
  });

  it.skipIf(Boolean(import.meta.env.VITE_APPWRITE_CHAT_FUNCTION_ID))(
    'throws a configuration error when the Gemini chat function is not configured',
    async () => {
      await expect(generateChatReply('How do I test the alternator?')).rejects.toThrow(
        /Gemini AI chat service is not configured/i
      );
    }
  );
});
