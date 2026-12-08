/**
 * Minimal local typings for `react-speech-recognition`, which ships without
 * TypeScript declarations. Only the API used by the workshop tutor is covered.
 */
declare module 'react-speech-recognition' {
  export interface ListeningOptions {
    language?: string;
    continuous?: boolean;
    interimResults?: boolean;
  }

  export interface SpeechRecognitionState {
    transcript: string;
    interimTranscript: string;
    finalTranscript: string;
    listening: boolean;
    resetTranscript: () => void;
    browserSupportsSpeechRecognition: boolean;
    browserSupportsContinuousListening: boolean;
    isMicrophoneAvailable: boolean;
  }

  export function useSpeechRecognition(): SpeechRecognitionState;

  const SpeechRecognition: {
    startListening: (options?: ListeningOptions) => Promise<void>;
    stopListening: () => Promise<void>;
    abortListening: () => Promise<void>;
  };

  export default SpeechRecognition;
}
