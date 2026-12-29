import type { DiagnosticAdapter } from './adapter';
import {
  buildPidReadings,
  getDiagnosticScenario,
} from './simulationData';
import type {
  ClearDtcsInput,
  ClearDtcsResult,
  DiagnosticConnectionState,
  DiagnosticSessionEvent,
  FreezeFrame,
  PidReading,
  ReadinessMonitor,
} from './types';

export class DiagnosticAdapterError extends Error {
  constructor(
    readonly code: 'NOT_CONNECTED' | 'UNKNOWN_SCENARIO' | 'SIMULATED_CONNECTION_ERROR',
    message: string,
  ) {
    super(message);
    this.name = 'DiagnosticAdapterError';
  }
}

export interface SimulationAdapterOptions {
  scenarioId?: string;
  connectDelayMs?: number;
  simulateConnectionError?: boolean;
  now?: () => Date;
}

/**
 * Deterministic, in-memory OBD-II training adapter.
 *
 * It never accesses Bluetooth, USB, a serial port, or a vehicle ECU. Every
 * reading comes from a fixed scenario snapshot so renders and rescans remain
 * repeatable, and all session events are labelled as simulation.
 */
export class SimulationDiagnosticAdapter implements DiagnosticAdapter {
  readonly transport = 'simulation' as const;
  readonly isSimulation = true as const;

  private readonly scenarioId: string;
  private readonly connectDelayMs: number;
  private readonly now: () => Date;
  private simulateConnectionError: boolean;
  private state: DiagnosticConnectionState = 'disconnected';
  private readonly listeners = new Set<(state: DiagnosticConnectionState) => void>();
  private readonly history: DiagnosticSessionEvent[] = [];
  private dtcsCleared = false;
  private eventCounter = 0;

  constructor(options: SimulationAdapterOptions = {}) {
    this.scenarioId = options.scenarioId ?? 'misfire_cyl1';
    if (!getDiagnosticScenario(this.scenarioId)) {
      throw new DiagnosticAdapterError('UNKNOWN_SCENARIO', `Unknown simulation scenario: ${this.scenarioId}`);
    }
    this.connectDelayMs = Math.max(0, Math.floor(options.connectDelayMs ?? 0));
    this.simulateConnectionError = options.simulateConnectionError === true;
    this.now = options.now ?? (() => new Date());
    // Validate the scenario reference immediately.
    this.getScenario();
  }

  private getScenario() {
    const scenario = getDiagnosticScenario(this.scenarioId);
    if (!scenario) {
      throw new DiagnosticAdapterError('UNKNOWN_SCENARIO', `Unknown simulation scenario: ${this.scenarioId}`);
    }
    return scenario;
  }

  private setState(next: DiagnosticConnectionState): void {
    this.state = next;
    for (const listener of this.listeners) listener(next);
  }

  private pushEvent(
    kind: DiagnosticSessionEvent['kind'],
    message: string,
    codes?: string[],
  ): void {
    this.eventCounter += 1;
    this.history.push({
      id: `sim-event-${this.eventCounter}`,
      kind,
      message,
      simulated: true,
      at: this.now().toISOString(),
      ...(codes ? { codes: [...codes] } : {}),
    });
  }

  getConnectionState(): DiagnosticConnectionState {
    return this.state;
  }

  getScenarioId(): string {
    return this.scenarioId;
  }

  setSimulateConnectionError(enabled: boolean): void {
    this.simulateConnectionError = enabled;
  }

  onStateChange(listener: (state: DiagnosticConnectionState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async connect(): Promise<void> {
    if (this.state === 'connected') return;
    this.setState('connecting');

    if (this.connectDelayMs > 0) {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, this.connectDelayMs);
      });
    }

    if (this.simulateConnectionError) {
      this.setState('connection_error');
      this.pushEvent(
        'connection_error',
        'Simulated connection failed. No Bluetooth, USB, or vehicle ECU was contacted.',
      );
      throw new DiagnosticAdapterError(
        'SIMULATED_CONNECTION_ERROR',
        'Simulated adapter connection failed. No vehicle hardware was contacted.',
      );
    }

    this.setState('connected');
    this.pushEvent(
      'connect',
      `Connected to deterministic OBD-II simulation (${this.getScenario().dtcCode} scenario). No vehicle hardware was contacted.`,
    );
  }

  async disconnect(): Promise<void> {
    if (this.state === 'disconnected') return;
    this.setState('disconnected');
    this.pushEvent('disconnect', 'Simulation adapter disconnected. No vehicle hardware was involved.');
  }

  private requireConnected(): void {
    if (this.state !== 'connected') {
      throw new DiagnosticAdapterError(
        'NOT_CONNECTED',
        'Simulation adapter is not connected. Connect the simulation first.',
      );
    }
  }

  async readDtcs(): Promise<string[]> {
    this.requireConnected();
    const codes = this.dtcsCleared ? [] : [...this.getScenario().simulatedDtcCodes];
    this.pushEvent(
      'scan',
      codes.length > 0
        ? `Simulated scan returned ${codes.length} stored DTC(s): ${codes.join(', ')}.`
        : 'Simulated scan returned no stored DTCs.',
      codes,
    );
    return codes;
  }

  async readLiveData(): Promise<PidReading[]> {
    this.requireConnected();
    return buildPidReadings(this.getScenario().snapshot, this.scenarioId);
  }

  async readFreezeFrame(): Promise<FreezeFrame | null> {
    this.requireConnected();
    if (this.dtcsCleared) return null;
    const scenario = this.getScenario();
    return {
      scenarioId: scenario.id,
      dtcCode: scenario.dtcCode,
      captureLabel: scenario.captureLabel,
      simulated: true,
      pids: buildPidReadings(scenario.snapshot, scenario.id),
    };
  }

  async readReadinessMonitors(): Promise<ReadinessMonitor[]> {
    this.requireConnected();
    const monitors = this.getScenario().readiness;
    if (!this.dtcsCleared) {
      return monitors.map((monitor) => ({ ...monitor }));
    }
    return monitors.map((monitor) => ({
      ...monitor,
      status: monitor.status === 'not_supported' ? 'not_supported' : 'incomplete',
      note:
        monitor.status === 'not_supported'
          ? monitor.note
          : 'Reset to incomplete after clearing simulated DTCs; drive patterns required to complete.',
    }));
  }

  async clearDtcs(input: ClearDtcsInput): Promise<ClearDtcsResult> {
    this.requireConnected();
    const performedAt = (input.now ?? this.now()).toISOString();

    if (!input.confirmed) {
      return {
        cleared: false,
        clearedCodes: [],
        message: 'Confirmation is required. Simulated DTC memory was not changed.',
        simulated: true,
        performedAt,
      };
    }

    const codes = this.dtcsCleared ? [] : [...this.getScenario().simulatedDtcCodes];
    if (codes.length === 0) {
      return {
        cleared: false,
        clearedCodes: [],
        message: 'No stored simulated DTCs are available to clear.',
        simulated: true,
        performedAt,
      };
    }

    this.dtcsCleared = true;
    this.pushEvent(
      'clear_dtcs',
      `SIMULATED ACTION: cleared ${codes.join(', ')} from training adapter memory. Freeze frame and readiness monitors were reset. No real vehicle ECU was contacted or modified.`,
      codes,
    );

    return {
      cleared: true,
      clearedCodes: codes,
      message: `Simulated DTC memory cleared (${codes.join(', ')}). Freeze frame and readiness monitors were reset. No real vehicle ECU was contacted or modified.`,
      simulated: true,
      performedAt,
    };
  }

  getSessionHistory(): DiagnosticSessionEvent[] {
    return this.history.map((event) => ({
      ...event,
      ...(event.codes ? { codes: [...event.codes] } : {}),
    }));
  }
}
