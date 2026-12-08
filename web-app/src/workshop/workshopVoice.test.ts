import { describe, expect, it, vi } from 'vitest';
import {
  buildSpeechText,
  normalizeTranscript,
  pickVoice,
  speakWorkshopText,
  voiceLangFor,
} from './workshopVoice';

describe('voice language mapping', () => {
  it('maps the supported UI languages to speech locales', () => {
    expect(voiceLangFor('am')).toBe('am-ET');
    expect(voiceLangFor('en')).toBe('en-US');
    expect(voiceLangFor('om')).toBe('om-ET');
    expect(voiceLangFor('sid')).toBe('sid-ET');
    expect(voiceLangFor('fr')).toBe('en-US');
  });
});

describe('buildSpeechText', () => {
  it('strips markdown and collapses whitespace', () => {
    expect(buildSpeechText('## Check\n\n- **Battery** voltage\n- `BAT_POS` to BAT_NEG')).toBe(
      'Check Battery voltage BAT POS to BAT NEG'
    );
  });

  it('removes fenced code blocks', () => {
    expect(buildSpeechText('Before\n```ts\nconst x = 1;\n```\nAfter')).toBe('Before After');
  });

  it('caps long replies at a sentence boundary', () => {
    const text = 'First sentence. '.repeat(100);
    const result = buildSpeechText(text, 60);
    expect(result.length).toBeLessThanOrEqual(60);
    expect(result.endsWith('.')).toBe(true);
  });
});

describe('pickVoice', () => {
  const voices = [
    { name: 'English Remote', lang: 'en-US' },
    { name: 'English Local', lang: 'en-US', localService: true },
    { name: 'Amharic Remote', lang: 'am-ET' },
    { name: 'French', lang: 'fr-FR' },
  ];

  it('prefers a local exact-language voice', () => {
    expect(pickVoice(voices, 'en')?.name).toBe('English Local');
    expect(pickVoice(voices, 'am')?.name).toBe('Amharic Remote');
  });

  it('returns undefined when no voice matches', () => {
    expect(pickVoice([{ name: 'French', lang: 'fr-FR' }], 'am')).toBeUndefined();
  });

  it('normalizes underscore locales', () => {
    expect(pickVoice([{ name: 'Amharic', lang: 'am_ET' }], 'am')?.name).toBe('Amharic');
  });
});

describe('speakWorkshopText', () => {
  it('speaks cleaned text in the selected language', () => {
    const speak = vi.fn();
    const cancel = vi.fn();
    const result = speakWorkshopText('**Hello** workshop', 'am', {
      supported: true,
      speak,
      cancel,
    });
    expect(result.spoken).toBe(true);
    expect(result.lang).toBe('am-ET');
    expect(result.text).toBe('Hello workshop');
    expect(cancel).toHaveBeenCalled();
    expect(speak).toHaveBeenCalledWith({ text: 'Hello workshop', lang: 'am-ET', rate: 0.9 });
  });

  it('reports unsupported browsers instead of pretending to speak', () => {
    const speak = vi.fn();
    const result = speakWorkshopText('Hello', 'en', { supported: false, speak });
    expect(result.spoken).toBe(false);
    expect(result.reason).toBe('unsupported');
    expect(speak).not.toHaveBeenCalled();
  });

  it('does not speak empty text', () => {
    const speak = vi.fn();
    const result = speakWorkshopText('   ', 'en', { supported: true, speak });
    expect(result.spoken).toBe(false);
    expect(result.reason).toBe('empty');
    expect(speak).not.toHaveBeenCalled();
  });
});

describe('normalizeTranscript', () => {
  it('trims and collapses dictated whitespace', () => {
    expect(normalizeTranscript('  how   do I  test the battery? ')).toBe(
      'how do I test the battery?'
    );
  });
});
