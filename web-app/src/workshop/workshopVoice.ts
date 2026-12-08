/**
 * Voice helpers for the bilingual AI tutor.
 *
 * Text-to-speech and speech recognition are browser features; the pure
 * helpers here are unit-tested and the UI degrades honestly when a browser
 * does not support them.
 */

export function voiceLangFor(language: string): string {
  if (language === 'am') return 'am-ET';
  if (language === 'om') return 'om-ET';
  if (language === 'sid') return 'sid-ET';
  return 'en-US';
}

/** Strips markdown noise and caps length so long tutor replies stay speakable. */
export function buildSpeechText(text: string, maxChars = 1200): string {
  const cleaned = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#*_`>]+/g, ' ')
    .replace(/^\s*[-•]\s*/gm, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= maxChars) return cleaned;

  const cut = cleaned.slice(0, maxChars);
  const lastStop = Math.max(
    cut.lastIndexOf('. '),
    cut.lastIndexOf('! '),
    cut.lastIndexOf('? ')
  );
  return (lastStop > maxChars * 0.6 ? cut.slice(0, lastStop + 1) : cut).trim();
}

export interface VoiceOption {
  lang: string;
  name: string;
  localService?: boolean;
}

/** Picks an exact language voice first, then a language-family voice. */
export function pickVoice<T extends VoiceOption>(
  voices: readonly T[],
  language: string
): T | undefined {
  const target = voiceLangFor(language).toLowerCase();
  const normalize = (voice: T): string => voice.lang.toLowerCase().replace('_', '-');
  const exact = voices.filter((voice) => normalize(voice) === target);
  const family = voices.filter((voice) => normalize(voice).startsWith(target.split('-')[0]));
  const pool = exact.length > 0 ? exact : family;
  return pool.find((voice) => voice.localService) ?? pool[0];
}

export interface SpeakDeps {
  supported: boolean;
  speak: (utterance: { text: string; lang: string; rate: number }) => void;
  cancel?: () => void;
}

export interface SpeakResult {
  spoken: boolean;
  lang: string;
  text: string;
  reason?: 'unsupported' | 'empty';
}

export function speakWorkshopText(
  text: string,
  language: string,
  deps: SpeakDeps
): SpeakResult {
  const speechText = buildSpeechText(text);
  const lang = voiceLangFor(language);
  if (!deps.supported) return { spoken: false, lang, text: speechText, reason: 'unsupported' };
  if (!speechText) return { spoken: false, lang, text: speechText, reason: 'empty' };
  deps.cancel?.();
  deps.speak({ text: speechText, lang, rate: language === 'am' ? 0.9 : 1 });
  return { spoken: true, lang, text: speechText };
}

export function normalizeTranscript(transcript: string): string {
  return transcript.replace(/\s+/g, ' ').trim();
}
