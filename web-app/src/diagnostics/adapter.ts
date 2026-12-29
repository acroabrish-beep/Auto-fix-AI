import type {
  ClearDtcsInput,
  ClearDtcsResult,
  DiagnosticConnectionState,
  DiagnosticSessionEvent,
  DiagnosticTransportKind,
  FreezeFrame,
  PidReading,
  ReadinessMonitor,
} from './types';

export interface DiagnosticAdapter {
  readonly transport: DiagnosticTransportKind;
  readonly isSimulation: boolean;
  getConnectionState(): DiagnosticConnectionState;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  onStateChange(listener: (state: DiagnosticConnectionState) => void): () => void;
  readDtcs(): Promise<string[]>;
  readLiveData(): Promise<PidReading[]>;
  readFreezeFrame(): Promise<FreezeFrame | null>;
  readReadinessMonitors(): Promise<ReadinessMonitor[]>;
  clearDtcs(input: ClearDtcsInput): Promise<ClearDtcsResult>;
  getSessionHistory(): DiagnosticSessionEvent[];
}
