import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { SimulationDiagnosticAdapter } from '../../diagnostics/simulationAdapter';
import { DIAGNOSTIC_SCENARIOS, SIMULATION_SOURCE_NOTE } from '../../diagnostics/simulationData';
import { COROLLA_DIAGNOSTIC_VEHICLE_ID } from '../../diagnostics/workflow';
import type {
  ClearDtcsResult,
  DiagnosticConnectionState,
  DiagnosticScenario,
  DiagnosticSessionEvent,
  FreezeFrame,
  ManualSourceReference,
  PidReading,
  ReadinessMonitor,
} from '../../diagnostics/types';
import { DiagnosticScenarioPanel } from './DiagnosticScenarioPanel';
import { RepairWorkflowPanel } from './RepairWorkflowPanel';
import { ManualReferenceView } from './ManualReferenceView';

const COROLLA_SCENARIO_IDS = [
  'misfire_cyl1',
  'lean_bank1',
  'ect_sensor_circuit',
  'catalyst_efficiency',
] as const;

export type CorollaScenarioId = (typeof COROLLA_SCENARIO_IDS)[number];

const COROLLA_SCENARIOS: DiagnosticScenario[] = COROLLA_SCENARIO_IDS
  .map((id) => DIAGNOSTIC_SCENARIOS.find((scenario) => scenario.id === id))
  .filter((scenario): scenario is DiagnosticScenario => scenario !== undefined);

function isCorollaScenarioId(value: string | null): value is CorollaScenarioId {
  return value !== null && (COROLLA_SCENARIO_IDS as readonly string[]).includes(value);
}

function dedupeManualReferences(references: ManualSourceReference[]): ManualSourceReference[] {
  const seen = new Set<string>();
  return references.filter((reference) => {
    const key = `${reference.manualId}|${reference.pdfFilename}|${reference.printedPage}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const CONNECTION_STATE_LABELS: Record<DiagnosticConnectionState, string> = {
  disconnected: 'Disconnected — simulation idle',
  connecting: 'Connecting — simulation only',
  connected: 'Connected — OBD-II simulation only (not a real ECU)',
  connection_error: 'Simulated connection error — no hardware contacted',
};

const READINESS_STATUS_LABELS: Record<ReadinessMonitor['status'], string> = {
  complete: 'Complete',
  incomplete: 'Incomplete',
  not_supported: 'Not supported',
};

export const Corolla2004Diagnostics: React.FC = () => {
  const { user } = useAuth();
  const userId = user?.$id ?? null;
  const [searchParams, setSearchParams] = useSearchParams();

  const rawScenarioParam = searchParams.get('scenario');
  const isKnownScenario = isCorollaScenarioId(rawScenarioParam);
  const selectedScenarioId: CorollaScenarioId = isKnownScenario
    ? rawScenarioParam
    : COROLLA_SCENARIO_IDS[0];
  const hasInvalidScenarioParam = rawScenarioParam !== null && !isKnownScenario;

  const selectedScenario = useMemo(
    () => COROLLA_SCENARIOS.find((scenario) => scenario.id === selectedScenarioId) ?? null,
    [selectedScenarioId],
  );

  const manualReferences = useMemo(
    () =>
      selectedScenario
        ? dedupeManualReferences([
            ...selectedScenario.references,
            ...selectedScenario.repairProcedure.references,
          ])
        : [],
    [selectedScenario],
  );

  const [adapter, setAdapter] = useState<SimulationDiagnosticAdapter | null>(null);
  const [connectionState, setConnectionState] =
    useState<DiagnosticConnectionState>('disconnected');
  const [dtcs, setDtcs] = useState<string[]>([]);
  const [livePids, setLivePids] = useState<PidReading[]>([]);
  const [freezeFrame, setFreezeFrame] = useState<FreezeFrame | null>(null);
  const [readinessMonitors, setReadinessMonitors] = useState<ReadinessMonitor[]>([]);
  const [sessionHistory, setSessionHistory] = useState<DiagnosticSessionEvent[]>([]);
  const [clearResult, setClearResult] = useState<ClearDtcsResult | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [adapterError, setAdapterError] = useState<string | null>(null);

  useEffect(() => {
    const nextAdapter = new SimulationDiagnosticAdapter({ scenarioId: selectedScenarioId });
    setAdapter(nextAdapter);
    setConnectionState(nextAdapter.getConnectionState());
    setDtcs([]);
    setLivePids([]);
    setFreezeFrame(null);
    setReadinessMonitors([]);
    setSessionHistory(nextAdapter.getSessionHistory());
    setClearResult(null);
    setShowClearConfirm(false);
    setStatusMessage(null);
    setAdapterError(null);

    const unsubscribe = nextAdapter.onStateChange((state) => {
      setConnectionState(state);
    });

    return () => {
      unsubscribe();
      void nextAdapter.disconnect().catch(() => undefined);
    };
  }, [selectedScenarioId]);

  const loadSimulatedData = useCallback(async (activeAdapter: SimulationDiagnosticAdapter) => {
    if (activeAdapter.getConnectionState() !== 'connected') return;
    try {
      const [codes, pids, freeze, monitors] = await Promise.all([
        activeAdapter.readDtcs(),
        activeAdapter.readLiveData(),
        activeAdapter.readFreezeFrame(),
        activeAdapter.readReadinessMonitors(),
      ]);
      setDtcs(codes);
      setLivePids(pids);
      setFreezeFrame(freeze);
      setReadinessMonitors(monitors);
      setSessionHistory(activeAdapter.getSessionHistory());
      setAdapterError(null);
    } catch (error) {
      setAdapterError(
        error instanceof Error ? error.message : 'Simulated OBD-II read failed.',
      );
      setSessionHistory(activeAdapter.getSessionHistory());
    }
  }, []);

  const handleConnect = async () => {
    if (!adapter) return;
    setAdapterError(null);
    setStatusMessage('Connecting to the local OBD-II simulation…');
    try {
      await adapter.connect();
      setConnectionState(adapter.getConnectionState());
      await loadSimulatedData(adapter);
      setSessionHistory(adapter.getSessionHistory());
      setStatusMessage(
        'Simulation connected. No vehicle ECU, Bluetooth, USB, or hardware adapter was contacted.',
      );
    } catch (error) {
      setConnectionState(adapter.getConnectionState());
      setStatusMessage(null);
      setAdapterError(
        error instanceof Error ? error.message : 'Simulated connection failed.',
      );
      setSessionHistory(adapter.getSessionHistory());
    }
  };

  const handleDisconnect = async () => {
    if (!adapter) return;
    try {
      await adapter.disconnect();
      setConnectionState(adapter.getConnectionState());
      setDtcs([]);
      setLivePids([]);
      setFreezeFrame(null);
      setReadinessMonitors([]);
      setClearResult(null);
      setShowClearConfirm(false);
      setAdapterError(null);
      setSessionHistory(adapter.getSessionHistory());
      setStatusMessage(
        'Disconnected from the OBD-II simulation. No vehicle hardware was involved.',
      );
    } catch (error) {
      setAdapterError(
        error instanceof Error ? error.message : 'Simulated disconnect failed.',
      );
      setSessionHistory(adapter.getSessionHistory());
    }
  };

  const handleReadSimulatedData = async () => {
    if (!adapter || connectionState !== 'connected') return;
    setStatusMessage('Reading simulated OBD-II data…');
    await loadSimulatedData(adapter);
    setStatusMessage(
      'Simulated scan complete. All values are training data, not readings from a real vehicle.',
    );
  };

  const handleConfirmClear = async () => {
    if (!adapter || connectionState !== 'connected') return;
    try {
      const result = await adapter.clearDtcs({ confirmed: true });
      setClearResult(result);
      if (result.cleared) {
        setDtcs([]);
        setFreezeFrame(null);
        const monitors = await adapter.readReadinessMonitors();
        setReadinessMonitors(monitors);
      }
      setSessionHistory(adapter.getSessionHistory());
      setAdapterError(null);
      setShowClearConfirm(false);
      setStatusMessage(result.message);
    } catch (error) {
      setShowClearConfirm(false);
      setAdapterError(
        error instanceof Error ? error.message : 'Simulated DTC clear failed.',
      );
      setSessionHistory(adapter.getSessionHistory());
    }
  };

  if (!userId) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-slate-200">
        <p role="alert">Sign in to access the Toyota Corolla diagnostic workbench.</p>
      </div>
    );
  }

  if (!selectedScenario) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-slate-200">
        <p role="alert">Unable to load the requested Corolla training scenario.</p>
      </div>
    );
  }

  const isConnected = connectionState === 'connected';
  const isConnecting = connectionState === 'connecting';
  const panelKeyPrefix = `${userId}:${COROLLA_DIAGNOSTIC_VEHICLE_ID}:${selectedScenario.id}`;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <header className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <a
              href="/workshop/corolla-2004"
              className="inline-flex items-center gap-1 text-xs font-medium text-cyan-300 hover:text-cyan-200"
            >
              ← Back to Toyota Corolla 2004–2008 workshop
            </a>
            <a
              href="/electrical-twin?vehicle=corolla-zze130"
              className="inline-flex items-center gap-1 text-xs font-medium text-amber-300 hover:text-amber-200"
            >
              Open shared Electrical Circuit Twin →
            </a>
          </div>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-white sm:text-3xl">
                Toyota Corolla 2004–2008 OBD-II Diagnostic Workbench
              </h1>
              <p className="mt-1 max-w-3xl text-sm text-slate-400">
                Guided diagnostic training for the 2004–2008 Corolla (ZZE130 / 1ZZ-FE). This
                workbench is simulation-only: it never connects to a real ECU, vehicle network, or
                OBD-II hardware adapter.
              </p>
            </div>
            <span
              data-testid="simulation-badge"
              className="rounded-md border border-amber-500/50 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-amber-200"
            >
              Simulation only · training data
            </span>
          </div>
        </header>

        <section
          aria-label="Corolla training scenario selection"
          className="rounded-xl border border-slate-800 bg-slate-900/70 p-4"
        >
          <h2 className="text-sm font-semibold text-white">
            Corolla training scenarios ({COROLLA_SCENARIOS.length})
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Only the four verified Corolla diagnostic scenarios are shown. Choose one to load its
            training panels and OBD-II simulation.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {COROLLA_SCENARIOS.map((scenario) => {
              const isSelected = scenario.id === selectedScenarioId;
              return (
                <button
                  key={scenario.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSearchParams({ scenario: scenario.id })}
                  className={`rounded-lg border px-3 py-2 text-left text-xs transition ${
                    isSelected
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                      : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span className="block font-semibold">{scenario.title}</span>
                  <span className="mt-0.5 block font-mono text-[11px] text-amber-300">
                    {scenario.dtcCode}
                  </span>
                </button>
              );
            })}
          </div>
          {hasInvalidScenarioParam && (
            <p
              role="alert"
              className="mt-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
            >
              Unknown scenario parameter “{rawScenarioParam}”. The workbench supports only
              misfire_cyl1, lean_bank1, ect_sensor_circuit, and catalyst_efficiency. Showing the
              default Corolla training scenario instead.
            </p>
          )}
        </section>

        <section
          aria-label="OBD-II simulation controls"
          className="rounded-xl border border-slate-800 bg-slate-900/70 p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                OBD-II Simulation Mode — {selectedScenario.title}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Simulated DTC: <span className="font-mono text-amber-300">{selectedScenario.dtcCode}</span>{' '}
                · {selectedScenario.captureLabel}
              </p>
            </div>
            <div
              data-testid="connection-state"
              role="status"
              className={`rounded-md border px-3 py-1.5 text-xs font-semibold ${
                isConnected
                  ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-100'
                  : connectionState === 'connection_error'
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                    : 'border-slate-700 bg-slate-950 text-slate-300'
              }`}
            >
              {CONNECTION_STATE_LABELS[connectionState]}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {!isConnected && (
              <button
                type="button"
                onClick={handleConnect}
                disabled={isConnecting || !adapter}
                className="rounded-md border border-cyan-500/60 bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/30 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isConnecting ? 'Connecting simulation…' : 'Connect simulation'}
              </button>
            )}
            {isConnected && (
              <button
                type="button"
                onClick={handleDisconnect}
                className="rounded-md border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-700"
              >
                Disconnect simulation
              </button>
            )}
            {isConnected && (
              <button
                type="button"
                onClick={handleReadSimulatedData}
                className="rounded-md border border-cyan-500/60 bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/30"
              >
                Read simulated OBD-II data
              </button>
            )}
            {isConnected && (
              <button
                type="button"
                onClick={() => setShowClearConfirm(true)}
                className="rounded-md border border-rose-500/50 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
              >
                Clear simulated DTCs…
              </button>
            )}
          </div>

          {showClearConfirm && (
            <div
              role="alertdialog"
              aria-label="Confirm simulated DTC clear"
              className="mt-4 rounded-lg border border-rose-500/50 bg-rose-500/10 p-3 text-xs text-rose-100"
            >
              <p className="font-semibold">Confirm simulated DTC clear</p>
              <p className="mt-1">
                This resets the training simulation only: stored simulated DTCs, the simulated
                freeze frame, and readiness monitors are cleared. No real vehicle ECU is contacted
                or modified.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleConfirmClear}
                  className="rounded-md border border-rose-400/60 bg-rose-500/30 px-3 py-1.5 font-semibold text-white hover:bg-rose-500/40"
                >
                  Confirm simulated clear
                </button>
                <button
                  type="button"
                  onClick={() => setShowClearConfirm(false)}
                  className="rounded-md border border-slate-600 bg-slate-900 px-3 py-1.5 font-semibold text-slate-200 hover:bg-slate-800"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {statusMessage && (
            <p
              role="status"
              className="mt-3 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
            >
              {statusMessage}
            </p>
          )}
          {adapterError && (
            <p
              role="alert"
              className="mt-3 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
            >
              {adapterError}
            </p>
          )}
          {clearResult && (
            <div
              data-testid="clear-result"
              className="mt-3 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
            >
              <span className="font-semibold">
                {clearResult.cleared
                  ? 'Simulated DTC clear completed'
                  : 'Simulated DTC clear not performed'}
                :
              </span>{' '}
              {clearResult.message}
            </div>
          )}
        </section>

        <section
          aria-label="Simulated OBD-II data"
          className="grid gap-4 lg:grid-cols-2"
        >
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
            <h2 className="text-sm font-semibold text-white">Confirmed DTCs (simulated)</h2>
            {!isConnected ? (
              <p className="mt-2 text-slate-400">
                Connect the simulation to read simulated DTCs.
              </p>
            ) : dtcs.length === 0 ? (
              <p className="mt-2 text-slate-400">No stored simulated DTCs.</p>
            ) : (
              <ul data-testid="dtc-list" className="mt-2 space-y-1.5">
                {dtcs.map((code) => (
                  <li
                    key={code}
                    data-testid={`dtc-${code}`}
                    className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-1 font-mono text-amber-200"
                  >
                    {code}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-[10px] text-slate-500">{SIMULATION_SOURCE_NOTE}</p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
            <h2 className="text-sm font-semibold text-white">Simulated session history</h2>
            {sessionHistory.length === 0 ? (
              <p className="mt-2 text-slate-400">No simulated session events yet.</p>
            ) : (
              <ul data-testid="session-history" className="mt-2 max-h-56 space-y-1.5 overflow-y-auto">
                {sessionHistory.map((event) => (
                  <li
                    key={event.id}
                    className="rounded border border-slate-800 bg-slate-950 px-2 py-1 text-slate-300"
                  >
                    <span className="font-mono text-[10px] text-slate-500">
                      {event.at} · {event.kind} · SIMULATED
                    </span>
                    <span className="mt-0.5 block">{event.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
            <h2 className="text-sm font-semibold text-white">Simulated live PID data</h2>
            {!isConnected ? (
              <p className="mt-2 text-slate-400">
                Connect the simulation to view simulated live PID readings.
              </p>
            ) : livePids.length === 0 ? (
              <p className="mt-2 text-slate-400">No simulated live PID data loaded.</p>
            ) : (
              <ul data-testid="live-pid-data" className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {livePids.map((pid) => (
                  <li
                    key={pid.id}
                    data-testid={`pid-${pid.id}`}
                    className="rounded border border-slate-800 bg-slate-950 px-2 py-1"
                  >
                    <span className="text-slate-400">{pid.name}: </span>
                    <span className="font-mono text-cyan-200">
                      {pid.value} {pid.unit}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-[10px] text-slate-500">{SIMULATION_SOURCE_NOTE}</p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
            <h2 className="text-sm font-semibold text-white">Simulated freeze frame</h2>
            {!isConnected ? (
              <p className="mt-2 text-slate-400">
                Connect the simulation to view the simulated freeze frame.
              </p>
            ) : !freezeFrame ? (
              <p className="mt-2 text-slate-400">
                No simulated freeze frame stored. It is cleared after a simulated DTC clear.
              </p>
            ) : (
              <div data-testid="freeze-frame" className="mt-2 space-y-2">
                <p className="text-slate-300">
                  <span className="font-mono text-amber-300">{freezeFrame.dtcCode}</span> ·{' '}
                  {freezeFrame.captureLabel} · SIMULATED
                </p>
                <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {freezeFrame.pids.map((pid) => (
                    <li
                      key={pid.id}
                      className="rounded border border-slate-800 bg-slate-950 px-2 py-1"
                    >
                      <span className="text-slate-400">{pid.name}: </span>
                      <span className="font-mono text-cyan-200">
                        {pid.value} {pid.unit}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="mt-2 text-[10px] text-slate-500">{SIMULATION_SOURCE_NOTE}</p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs lg:col-span-2">
            <h2 className="text-sm font-semibold text-white">
              Readiness monitors (simulated)
            </h2>
            {!isConnected ? (
              <p className="mt-2 text-slate-400">
                Connect the simulation to view simulated readiness monitors.
              </p>
            ) : readinessMonitors.length === 0 ? (
              <p className="mt-2 text-slate-400">No simulated readiness monitors loaded.</p>
            ) : (
              <ul data-testid="readiness-monitors" className="mt-2 grid gap-1.5 md:grid-cols-2">
                {readinessMonitors.map((monitor) => (
                  <li
                    key={monitor.id}
                    data-testid={`readiness-${monitor.id}`}
                    className="rounded border border-slate-800 bg-slate-950 px-2 py-1"
                  >
                    <span className="font-semibold text-slate-200">{monitor.name}: </span>
                    <span
                      className={
                        monitor.status === 'complete'
                          ? 'font-mono text-emerald-300'
                          : monitor.status === 'incomplete'
                            ? 'font-mono text-amber-300'
                            : 'font-mono text-slate-400'
                      }
                    >
                      {READINESS_STATUS_LABELS[monitor.status]}
                    </span>
                    <span className="mt-0.5 block text-[10px] text-slate-500">{monitor.note}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-[10px] text-slate-500">{SIMULATION_SOURCE_NOTE}</p>
          </div>
        </section>

        <section className="space-y-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
            <h2 className="text-sm font-semibold text-white">Training panels for this scenario</h2>
            <p className="mt-1 text-slate-400">
              Scenario progress, repair workflow notes, and generated training reports are stored
              in this browser’s local storage, isolated by signed-in user, vehicle, and scenario.
              They are not saved to Appwrite from this workbench.
            </p>
          </div>
          <DiagnosticScenarioPanel
            key={`scenario-panel:${panelKeyPrefix}`}
            userId={userId}
            vehicleId={COROLLA_DIAGNOSTIC_VEHICLE_ID}
            scenario={selectedScenario}
          />
          <RepairWorkflowPanel
            key={`workflow-panel:${panelKeyPrefix}`}
            userId={userId}
            vehicleId={COROLLA_DIAGNOSTIC_VEHICLE_ID}
            scenario={selectedScenario}
          />
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
          <h2 className="text-sm font-semibold text-white">Manual references for this scenario</h2>
          <p className="mt-1 text-slate-400">
            Only bundled source references from the scenario data are shown. No connector pinouts,
            torque values, or factory specifications are invented here.
          </p>
          {manualReferences.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {manualReferences.map((reference) => (
                <ManualReferenceView
                  key={`${reference.manualId}|${reference.pdfFilename}|${reference.printedPage}`}
                  reference={reference}
                />
              ))}
            </div>
          ) : (
            <p className="mt-2 text-amber-200">No source references are attached to this scenario.</p>
          )}
        </section>
      </div>
    </div>
  );
};

export default Corolla2004Diagnostics;
