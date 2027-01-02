import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Box,
  Droplets,
  Eye,
  EyeOff,
  Filter,
  Gauge,
  Hand,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  COROLLA_COMPONENTS,
  COROLLA_DEFAULT_CONFIG,
  COROLLA_STORAGE_KEY,
  filterCorollaComponents,
  getUnavailableReason,
  type CorollaEquipmentState,
  type CorollaGradeSelection,
  type CorollaTransmission,
  type CorollaVehicleConfig,
} from './corollaData';
import { filterCorollaCircuits, type CorollaCircuitId } from './corollaElectrical';
import { filterCorollaTrainingTasks } from './corollaTrainingTasks';
import { COROLLA_TRANSLATIONS, type CorollaLang } from './corollaTranslations';
import {
  CorollaWorkshopScene,
  type CorollaCameraPreset,
  type CorollaCameraPresetRequest,
  type CorollaSceneViewModeRequest,
} from './CorollaWorkshopScene';
import type { CorollaSceneViewMode } from './scene/corollaSceneBuilder';
import type { CorollaHarnessMode } from './corollaHarness';
import { CorollaModePanel } from './CorollaModePanel';
import {
  filterCorollaComponentsBySystem,
  getCorollaSystemForComponent,
  COROLLA_SYSTEMS,
  COROLLA_TOOLS,
  COROLLA_WORKSHOP_MODES,
  type CorollaSystemId,
  type CorollaToolDefinition,
  type CorollaToolId,
  type CorollaWorkshopMode,
} from './corollaWorkshopData';
import {
  COROLLA_CRANK_DURATION_MS,
  COROLLA_SIMULATION_FAULT_OPTIONS,
  computeCorollaSimulation,
  defaultCorollaGear,
  evaluateCorollaStartConditions,
  measureCorollaDcVoltage,
  resolveCorollaStartAttempt,
  validateCorollaGearShift,
  type CorollaGear,
  type CorollaKeyState,
  type CorollaSimulationFault,
  type CorollaTestPointId,
} from './corollaSimulation';
import {
  COROLLA_HARNESS_DISCLAIMER,
  getCorollaHarnessBranch,
  getCorollaHarnessConnector,
  getHarnessBranchIdsForComponent,
  getHarnessCircuitIdsForComponent,
  isCorollaHarnessSelection,
} from './corollaHarness';
import { getCorollaSensorDetails } from './corollaSensors';
import {
  COROLLA_PRACTICAL_WORKFLOWS,
  getCorollaPracticalWorkflow,
} from './corollaPracticalWorkflows';
import { getCorollaComponentDiagnosticLinks } from '../../diagnostics/corollaDiagnosticIntegration';
import {
  normalizeCorollaProgress,
  type CorollaMeterMode,
  type CorollaModePanelProps,
  type CorollaProgress,
} from './corollaPageShared';
import { useCorollaAudio } from '../useEngineAudio';
import {
  COROLLA_DASHBOARD_CONFIG,
  computeDashboardState,
} from '../instrumentation/dashboardModel';
import { DashboardCluster } from '../instrumentation/DashboardCluster';
import { EngineAudioControls } from '../instrumentation/EngineAudioControls';
import {
  COROLLA_FAULT_LABELS,
  createFreezeFrame,
  type DiagnosticFreezeFrame,
} from '../instrumentation/diagnosticSystem';
import { getScopeSignalForComponent } from '../instrumentation/oscilloscopeModel';

function loadStoredProgress(): CorollaProgress {
  try {
    const raw = window.localStorage.getItem(COROLLA_STORAGE_KEY);
    if (!raw) return normalizeCorollaProgress(null);
    const parsed = JSON.parse(raw) as Partial<CorollaProgress>;
    return normalizeCorollaProgress(parsed);
  } catch {
    return normalizeCorollaProgress(null);
  }
}

function saveStoredProgress(progress: CorollaProgress): void {
  try {
    window.localStorage.setItem(COROLLA_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

const TOOL_ICONS: Record<CorollaToolId, React.ReactNode> = {
  hand: <Hand className="h-3.5 w-3.5" />,
  inspection_light: <Eye className="h-3.5 w-3.5" />,
  multimeter: <Gauge className="h-3.5 w-3.5" />,
  scan_tool: <ScanLine className="h-3.5 w-3.5" />,
  wiring_probe: <Zap className="h-3.5 w-3.5" />,
  filter_wrench: <Wrench className="h-3.5 w-3.5" />,
  coolant_funnel: <Droplets className="h-3.5 w-3.5" />,
  brake_tool: <ShieldCheck className="h-3.5 w-3.5" />,
  jack: <Box className="h-3.5 w-3.5" />,
};

export const CorollaWorkshopPage: React.FC = () => {
  const [lang, setLang] = useState<CorollaLang>('en');
  const activeTranslations = COROLLA_TRANSLATIONS[lang];
  const [mode, setMode] = useState<CorollaWorkshopMode>('explore');
  const [config, setConfig] = useState<CorollaVehicleConfig>(COROLLA_DEFAULT_CONFIG);
  const [activeSystem, setActiveSystem] = useState<CorollaSystemId | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string | null>('cor_edu_body_shell');
  const [hiddenComponentIds, setHiddenComponentIds] = useState<Set<string>>(() => new Set());
  const [selectedCircuitId, setSelectedCircuitId] = useState<CorollaCircuitId>('circuit_52');
  const [progress, setProgress] = useState<CorollaProgress>(() => loadStoredProgress());
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const [selectedTool, setSelectedTool] = useState<CorollaToolId>('hand');

  const [keyState, setKeyState] = useState<CorollaKeyState>('off');
  const [fault, setFault] = useState<CorollaSimulationFault>('none');
  const [gear, setGear] = useState<CorollaGear>(() =>
    defaultCorollaGear(COROLLA_DEFAULT_CONFIG.transmission),
  );
  const [clutchPressed, setClutchPressed] = useState(false);
  const [drivingEnabled, setDrivingEnabled] = useState(false);
  const [startFeedback, setStartFeedback] = useState(
    'Engine OFF. Press Key ON to enable ignition, prepare the start interlock, then press Key START.',
  );
  const [shiftFeedback, setShiftFeedback] = useState(
    'C59 requires the clutch pedal for gear changes; A245E requires P or N to start.',
  );
  const [throttlePct, setThrottlePct] = useState(0);
  const [runSeconds, setRunSeconds] = useState(0);
  const [brakePct, setBrakePct] = useState(0);
  const [bouncePct, setBouncePct] = useState(0);
  const [redProbe, setRedProbe] = useState<CorollaTestPointId>('battery_pos');
  const [blackProbe, setBlackProbe] = useState<CorollaTestPointId>('battery_neg');
  const [meterMode, setMeterMode] = useState<CorollaMeterMode>('dcv');
  const [diagnosticFreezeFrame, setDiagnosticFreezeFrame] = useState<DiagnosticFreezeFrame | null>(
    null,
  );
  const [dashboardBulbCheck, setDashboardBulbCheck] = useState(true);
  const [shutdownActive, setShutdownActive] = useState(false);
  const previousKeyStateRef = useRef<CorollaKeyState>('off');
  const [guidedStep, setGuidedStep] = useState(0);
  const [activeWorkflowId, setActiveWorkflowId] = useState<string | null>('wf_start_engine');
  const [workflowFeedback, setWorkflowFeedback] = useState(
    'Workflow A selected. Open Engine Service and follow the start sequence.',
  );

  const [focusTrigger, setFocusTrigger] = useState(0);
  const [focusComponentId, setFocusComponentId] = useState<string | null>(null);
  const [cameraPresetRequest, setCameraPresetRequest] = useState<CorollaCameraPresetRequest | null>(
    null,
  );
  const cameraNonceRef = useRef(0);
  const [viewModeRequest, setViewModeRequest] = useState<CorollaSceneViewModeRequest | null>(null);
  const [harnessViewTrigger, setHarnessViewTrigger] = useState(0);
  const [sceneViewMode, setSceneViewMode] = useState<CorollaSceneViewMode>('normal');
  const [harnessMode, setHarnessMode] = useState<CorollaHarnessMode>('normal');
  const viewModeNonceRef = useRef(0);
  const crankTimerRef = useRef<number | null>(null);
  const keyStateHistoryRef = useRef<CorollaKeyState[]>(['off']);

  const components = useMemo(() => filterCorollaComponents(config, false), [config]);
  const circuits = useMemo(() => filterCorollaCircuits(config), [config]);
  const tasks = useMemo(() => filterCorollaTrainingTasks(config), [config]);
  const selectedComponent = useMemo(
    () => components.find((component) => component.id === selectedId) ?? null,
    [components, selectedId],
  );
  const activeCircuit = useMemo(
    () => circuits.find((circuit) => circuit.id === selectedCircuitId) ?? circuits[0] ?? null,
    [circuits, selectedCircuitId],
  );
  const selectedLinks = useMemo(
    () => (selectedComponent ? getCorollaComponentDiagnosticLinks(selectedComponent, config) : null),
    [selectedComponent, config],
  );
  const selectedSensorDetails = selectedComponent
    ? getCorollaSensorDetails(selectedComponent.id)
    : undefined;
  const selectedHarnessBranch = getCorollaHarnessBranch(selectedId);
  const selectedHarnessConnector = getCorollaHarnessConnector(selectedId);
  const simulation = useMemo(
    () =>
      computeCorollaSimulation({
        keyState,
        throttlePct,
        secondsRunning: runSeconds,
        fault,
        transmission: config.transmission,
        gear,
        clutchPressed,
        drivingEnabled,
      }),
    [keyState, throttlePct, runSeconds, fault, config.transmission, gear, clutchPressed, drivingEnabled],
  );
  const startConditions = useMemo(
    () =>
      evaluateCorollaStartConditions({
        keyState,
        fault,
        clutchPressed,
        transmission: config.transmission,
        gear,
      }).conditions,
    [keyState, fault, clutchPressed, config.transmission, gear],
  );
  const meterReading = useMemo(
    () => measureCorollaDcVoltage(redProbe, blackProbe, keyState, fault),
    [redProbe, blackProbe, keyState, fault],
  );
  const corollaDashboardKeyState = keyState === 'off' && shutdownActive ? 'shutdown' : keyState;
  const corollaDashboardState = useMemo(
    () =>
      computeDashboardState({
        config: COROLLA_DASHBOARD_CONFIG,
        keyState: corollaDashboardKeyState,
        rpm: simulation.rpm,
        throttlePct: simulation.throttlePct,
        coolantC: simulation.coolantC,
        batteryV: simulation.batteryV,
        oilPressureKpa: simulation.oilPressureKpa,
        fuelPct: 58,
        batteryWarning: fault === 'weak_battery',
        checkEngine: fault !== 'none' && corollaDashboardKeyState !== 'off' && corollaDashboardKeyState !== 'shutdown',
        starterEngaged: simulation.starterEngaged,
        bulbCheck: dashboardBulbCheck,
        faultLabel:
          fault === 'none' || corollaDashboardKeyState === 'off' || corollaDashboardKeyState === 'shutdown'
            ? undefined
            : COROLLA_FAULT_LABELS[fault],
      }),
    [corollaDashboardKeyState, simulation, fault, dashboardBulbCheck],
  );
  const corollaAudio = useCorollaAudio({
    keyState: simulation.keyState,
    rpm: simulation.rpm,
    throttlePct: simulation.throttlePct,
    faultActive: fault !== 'none',
    misfire: fault === 'fuel_ignition',
  });
  const systemComponents = useMemo(
    () => filterCorollaComponentsBySystem(components, activeSystem),
    [components, activeSystem],
  );
  const activeIds = useMemo(() => new Set(components.map((component) => component.id)), [components]);
  const unavailableComponents = useMemo(
    () => COROLLA_COMPONENTS.filter((component) => component.status !== 'Unverified' && !activeIds.has(component.id)),
    [activeIds],
  );
  const activeHiddenCount = useMemo(
    () => components.reduce((count, component) => count + (hiddenComponentIds.has(component.id) ? 1 : 0), 0),
    [components, hiddenComponentIds],
  );
  const selectedToolDefinition = useMemo(
    () => COROLLA_TOOLS.find((tool) => tool.id === selectedTool) ?? COROLLA_TOOLS[0],
    [selectedTool],
  );

  const commitProgress = useCallback(
    (next: CorollaProgress): void => {
      progressRef.current = next;
      setProgress(next);
      saveStoredProgress(next);
    },
    [],
  );

  const updateProgress = useCallback(
    (updater: (previous: CorollaProgress) => CorollaProgress): void => {
      commitProgress(updater(progressRef.current));
    },
    [commitProgress],
  );

  const markWorkflowStep = useCallback(
    (workflowId: string, stepId: string, feedbackMessage?: string): void => {
      const workflow = getCorollaPracticalWorkflow(workflowId);
      const workflowStep = workflow?.steps.find((step) => step.id === stepId);
      if (!workflow || !workflowStep) return;
      const existing = progressRef.current.workflowSteps[workflowId] ?? [];
      if (existing.includes(stepId)) return;
      const completed = [...existing, stepId];
      const next: CorollaProgress = {
        ...progressRef.current,
        workflowSteps: {
          ...progressRef.current.workflowSteps,
          [workflowId]: completed,
        },
      };
      commitProgress(next);
      if (feedbackMessage) {
        setWorkflowFeedback(feedbackMessage);
      } else if (completed.length === workflow.steps.length) {
        setWorkflowFeedback(`Workflow ${workflow.code} complete — ${workflow.titleEn}.`);
      } else {
        setWorkflowFeedback(`✓ ${workflowStep.titleEn}. ${workflowStep.instructionEn}`);
      }
    },
    [commitProgress],
  );

  const recordViewModeWorkflow = useCallback(
    (nextMode: CorollaSceneViewMode): void => {
      if (nextMode === 'cutaway') {
        markWorkflowStep(
          'wf_inspect_internal',
          'open_cutaway',
          'Cutaway view opened — casing transparency reveals the animated internal mechanism.',
        );
      } else if (nextMode === 'engineInternal') {
        markWorkflowStep(
          'wf_inspect_internal',
          'open_internal',
          'Internal mechanism view opened — pistons, crankshaft, cams, valves, timing chain and oil circulation are visible.',
        );
      } else if (nextMode === 'xray' || nextMode === 'exploded') {
        markWorkflowStep(
          'wf_inspect_internal',
          'open_xray_or_exploded',
          `${nextMode === 'xray' ? 'X-ray' : 'Exploded'} view opened. Internal geometry is an educational approximation — not OEM CAD.`,
        );
      }
    },
    [markWorkflowStep],
  );

  useEffect(() => {
    if (keyState !== 'running') return;
    const timer = window.setInterval(() => {
      setRunSeconds((seconds) => Math.min(60, seconds + 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [keyState]);

  // Warning-lamp bulb self-check runs briefly after the key moves to ON.
  useEffect(() => {
    if (keyState !== 'ignition_on') return;
    setDashboardBulbCheck(true);
    const timer = window.setTimeout(() => setDashboardBulbCheck(false), 1600);
    return () => window.clearTimeout(timer);
  }, [keyState]);

  // Show a brief SHUTDOWN state after the running engine is keyed OFF.
  useEffect(() => {
    const previous = previousKeyStateRef.current;
    previousKeyStateRef.current = keyState;
    if (
      keyState === 'off' &&
      (previous === 'running' || previous === 'cranking' || previous === 'stalled')
    ) {
      setShutdownActive(true);
      const timer = window.setTimeout(() => setShutdownActive(false), 1800);
      return () => window.clearTimeout(timer);
    }
    if (keyState !== 'off') setShutdownActive(false);
    return undefined;
  }, [keyState]);

  // Engine start sequence coordinator: manages crank timer, state transitions,
  // and guided step progression. Tracks key state history for proper
  // OFF→IGNITION_ON→CRANKING→RUNNING→STALLED→SHUTDOWN flow.
  useEffect(() => {
    // Track key state history for multi-step transitions
    keyStateHistoryRef.current.push(keyState);
    if (keyStateHistoryRef.current.length > 5) keyStateHistoryRef.current = keyStateHistoryRef.current.slice(-5);

    // Crank timer: holds starter engaged for the simulated crank window.
    if (keyState === 'cranking' && crankTimerRef.current === null) {
      crankTimerRef.current = window.setTimeout(() => {
        // After crank duration, transition based on start conditions.
        // If engine started successfully, go to running; otherwise stalled.
        const evaluation = evaluateCorollaStartConditions({
          keyState: 'cranking',
          fault,
          clutchPressed,
          transmission: config.transmission,
          gear,
        });
        const hasStartCondition =
          evaluation.conditions.some((c) => c.id === 'ignition_state' && c.satisfied);
        if (hasStartCondition && evaluation.canStart) {
          setKeyState('running');
          setRunSeconds(0);
          setStartFeedback('Engine started — driving simulation active.');
          // Reset crank timer ref
          crankTimerRef.current = null;
        } else {
          // Start failed — go to stalled
          setKeyState('stalled');
          setStartFeedback(
            evaluation.explanation ||
              'Engine failed to start. Check the fault indicators and restart.',
          );
          crankTimerRef.current = null;
        }
      }, COROLLA_CRANK_DURATION_MS);
    }

    // If key state changed away from cranking, clear the timer.
    if (keyState !== 'cranking') {
      if (crankTimerRef.current !== null) {
        window.clearTimeout(crankTimerRef.current);
        crankTimerRef.current = null;
      }
      // If we were cranking and now are off, start shutdown sequence.
      if (keyState === 'off' && previousKeyStateRef.current === 'cranking') {
        setShutdownActive(true);
        const shutdownTimer = window.setTimeout(() => setShutdownActive(false), 1800);
        // Clear on unmount
        return () => window.clearTimeout(shutdownTimer);
      }
    }

    // Guided step progression based on key state
    const updateGuidedStep = (): void => {
      if (keyState === 'ignition_on' && guidedStep < 1) {
        setGuidedStep((g) => g + 1);
        markWorkflowStep('wf_start_engine', 'key_on', 'Ignition switched ON — dashboard self-check active.');
      }
      if (keyState === 'cranking' && guidedStep < 2) {
        setGuidedStep((g) => g + 1);
        markWorkflowStep('wf_start_engine', 'cranking', 'Starter engaged — cranking phase active.');
      }
      if (keyState === 'running' && guidedStep < 3) {
        setGuidedStep((g) => g + 1);
        markWorkflowStep('wf_start_engine', 'running', 'Engine running — monitoring instruments.');
      }
      if (keyState === 'stalled' && guidedStep < 4) {
        setGuidedStep((g) => g + 1);
        markWorkflowStep('wf_start_engine', 'stalled', 'Engine stalled — diagnose and restart.');
      }
      if (keyState === 'off' && guidedStep < 5) {
        setGuidedStep((g) => g + 1);
        markWorkflowStep('wf_start_engine', 'off_done', 'Engine off — session reset.');
      }
    };
    updateGuidedStep();
  }, [keyState, fault, config.transmission, gear, clutchPressed, guidedStep, markWorkflowStep]);

  useEffect(
    () => () => {
      if (crankTimerRef.current !== null) {
        window.clearTimeout(crankTimerRef.current);
        crankTimerRef.current = null;
      }
    },
    [],
  );

  useEffect(() => {
    if (
      selectedId &&
      (components.some((component) => component.id === selectedId) ||
        isCorollaHarnessSelection(selectedId))
    ) {
      return;
    }
    const fallback = components.find((component) => component.id === 'cor_eng_1zzfe') ?? components[0] ?? null;
    setSelectedId(fallback ? fallback.id : null);
  }, [components, selectedId]);

  useEffect(() => {
    if (circuits.some((circuit) => circuit.id === selectedCircuitId)) return;
    setSelectedCircuitId(circuits[0]?.id ?? 'circuit_52');
  }, [circuits, selectedCircuitId]);

  useEffect(() => {
    if (keyState === 'ignition_on') {
      markWorkflowStep(
        'wf_start_engine',
        'key_on',
        'Ignition is ON. Prepare the start interlock (C59: hold clutch; A245E: select P or N) and ensure the simulated fault is None.',
      );
    }
    if (keyState === 'ignition_on' && fault === 'none') {
      const interlockReady =
        config.transmission === 'C59'
          ? clutchPressed
          : gear === 'P' || gear === 'N';
      if (interlockReady) {
        markWorkflowStep(
          'wf_start_engine',
          'prepare_interlock',
          config.transmission === 'C59'
            ? 'C59 clutch pedal is pressed (start interlock satisfied). Press Key START.'
            : `A245E selector is in ${gear} (park/neutral interlock satisfied). Press Key START.`,
        );
      }
    }
    if (simulation.starterEngaged) {
      markWorkflowStep(
        'wf_start_engine',
        'starter_engaged',
        'Starter engaged — CRANKING. Watch the starter pinion, RPM and internal mechanism below.',
      );
    }
    if (keyState === 'running') {
      markWorkflowStep(
        'wf_start_engine',
        'engine_running',
        'Engine RUNNING — starter disengaged and the animated engine mechanism is active.',
      );
      markWorkflowStep(
        'wf_inspect_internal',
        'engine_running',
        'Engine RUNNING. Switch view modes and raise throttle to observe the animated internals.',
      );
      if (fault === 'none') {
        markWorkflowStep(
          'wf_diagnose_start',
          'recover_running',
          'Fault cleared and engine recovered to RUNNING. Workflow D complete.',
        );
      }
      if (throttlePct > 0) {
        markWorkflowStep(
          'wf_inspect_internal',
          'adjust_throttle',
          `Throttle raised to ${throttlePct}% — RPM and piston/crankshaft motion speed up.`,
        );
      }
    }
    if (keyState === 'stalled') {
      markWorkflowStep(
        'wf_diagnose_start',
        'observe_stalled',
        'Observed STALLED / FAILED TO START. Review the failed condition, inspect a related 3D component or branch, then clear the fault and retry.',
      );
    }
  }, [
    keyState,
    fault,
    clutchPressed,
    gear,
    config.transmission,
    throttlePct,
    simulation.starterEngaged,
    markWorkflowStep,
  ]);

  useEffect(() => {
    if (sceneViewMode === 'engineInternal' && harnessMode === 'overlay') {
      markWorkflowStep(
        'wf_inspect_harness',
        'open_harness_view',
        'Engine harness overlay is active in Internal mechanism view.',
      );
    }
  }, [sceneViewMode, harnessMode, markWorkflowStep]);

  useEffect(() => {
    if (mode !== 'wiring' || !selectedId || !activeCircuit) return;
    if (!isCorollaHarnessSelection(selectedId) && !getCorollaSensorDetails(selectedId)) return;
    if (!selectedLinks?.relatedCircuits.some((circuit) => circuit.id === activeCircuit.id)) return;
    markWorkflowStep(
      'wf_inspect_harness',
      'sync_diagram',
      `Synchronized selected component/branch with EWD533U Circuit #${activeCircuit.number} (${activeCircuit.pdfFilename}).`,
    );
  }, [mode, selectedId, activeCircuit, selectedLinks, markWorkflowStep]);

  const toggleTask = (taskId: string): void => {
    updateProgress((previous) => ({
      ...previous,
      completedTasks: previous.completedTasks.includes(taskId)
        ? previous.completedTasks.filter((id) => id !== taskId)
        : [...previous.completedTasks, taskId],
    }));
  };

  const toggleInspected = (componentId: string): void => {
    updateProgress((previous) => ({
      ...previous,
      inspectedComponents: previous.inspectedComponents.includes(componentId)
        ? previous.inspectedComponents.filter((id) => id !== componentId)
        : [...previous.inspectedComponents, componentId],
    }));
  };

  const requestCameraPreset = (preset: CorollaCameraPreset): void => {
    cameraNonceRef.current += 1;
    setCameraPresetRequest({ preset, nonce: cameraNonceRef.current });
  };

  const focusOnComponent = (componentId: string): void => {
    setFocusComponentId(componentId);
    setFocusTrigger((value) => value + 1);
  };

  const faultRelatedIds: Record<CorollaSimulationFault, readonly string[]> = {
    none: [],
    weak_battery: ['cor_start_battery', 'cor_harness_power', 'cor_harness_ground', 'cor_conn_battery', 'cor_chg_alternator'],
    starter_circuit: [
      'cor_start_starter',
      'cor_elec_er_rb',
      'cor_harness_starter',
      'cor_harness_main',
      'cor_conn_starter',
      'cor_conn_relay',
      'cor_mt_clutch_start_sw',
      'cor_at_pnp_sw',
    ],
    fuel_ignition: [
      'cor_ign_coils',
      'cor_fuel_injectors',
      'cor_harness_ignition',
      'cor_harness_injector',
      'cor_conn_coils',
      'cor_conn_injectors',
    ],
    sensor_signal: [
      'cor_elec_ecm',
      'cor_harness_sensor',
      'cor_harness_o2',
      'cor_conn_sensors',
      'cor_sensor_ckp',
      'cor_sensor_cmp',
      'cor_sensor_ect',
      'cor_sensor_maf',
      'cor_sensor_tps',
      'cor_sensor_knock',
      'cor_sensor_o2_up',
      'cor_sensor_o2_down',
    ],
  };

  const selectComponent = (componentId: string): void => {
    if (!components.some((component) => component.id === componentId)) return;
    const sensor = getCorollaSensorDetails(componentId);
    const branch = getCorollaHarnessBranch(componentId);
    const connector = getCorollaHarnessConnector(componentId);
    setSelectedId(componentId);

    if (sensor) {
      if (sensor.id === 'cor_sensor_ckp') {
        markWorkflowStep('wf_identify_sensors', 'select_ckp_3d', 'CKP selected — approximate right-hand block placement. Review its function, signal, failure symptoms and testing method.');
      } else if (sensor.id === 'cor_sensor_cmp') {
        markWorkflowStep('wf_identify_sensors', 'select_cmp_3d', 'CMP selected — approximate cylinder-head placement near the camshaft.');
      } else if (sensor.id === 'cor_sensor_ect') {
        markWorkflowStep('wf_identify_sensors', 'select_ect_3d', 'ECT selected — approximate thermostat/water-outlet placement.');
      } else if (sensor.id === 'cor_sensor_maf' || sensor.id === 'cor_sensor_tps') {
        markWorkflowStep('wf_identify_sensors', 'select_air_3d', `${sensor.code} selected — intake sensor located.`);
      } else if (sensor.id === 'cor_sensor_o2_up' || sensor.id === 'cor_sensor_o2_down') {
        markWorkflowStep('wf_identify_sensors', 'select_o2_3d', `${sensor.code} selected — approximate exhaust oxygen-sensor placement.`);
      }
      markWorkflowStep('wf_inspect_harness', 'select_sensor_3d', `${sensor.code} selected — connected harness branch highlights amber while the selected object remains cyan.`);
    }
    if (branch) {
      markWorkflowStep('wf_inspect_harness', 'select_wire_3d', `${branch.shortName} selected — review circuit name, purpose, source/destination and connected components.`);
    }
    if (connector) {
      markWorkflowStep('wf_inspect_harness', 'select_connector_3d', `${connector.shortName} selected — approximate connector marker; branch highlights amber.`);
    }
    if (keyState === 'stalled' && fault !== 'none' && faultRelatedIds[fault].includes(componentId)) {
      const inspectedRecord = components.find((component) => component.id === componentId);
      markWorkflowStep(
        'wf_diagnose_start',
        'inspect_related_3d',
        `Inspected ${inspectedRecord?.name ?? componentId} related to the simulated fault.`,
      );
    }
    if (sensor || branch || connector) {
      const relatedCircuits = getHarnessCircuitIdsForComponent(componentId).filter((id) =>
        circuits.some((circuit) => circuit.id === id),
      );
      if (relatedCircuits.length > 0) {
        const preferred = relatedCircuits.includes('circuit_58') ? 'circuit_58' : relatedCircuits[0];
        setSelectedCircuitId(preferred);
      }
    }
  };

  const selectSceneEntity = (sceneId: string): void => {
    if (components.some((component) => component.id === sceneId)) {
      selectComponent(sceneId);
      focusOnComponent(sceneId);
      return;
    }
    const branch = getCorollaHarnessBranch(sceneId);
    const connector = getCorollaHarnessConnector(sceneId);
    setSelectedId(sceneId);
    if (branch) {
      setActiveSystem('electrical');
      markWorkflowStep(
        'wf_inspect_harness',
        'select_wire_3d',
        `${branch.shortName} selected from the shared electrical twin.`,
      );
    }
    if (connector) {
      markWorkflowStep(
        'wf_inspect_harness',
        'select_connector_3d',
        `${connector.shortName} selected from the shared electrical twin.`,
      );
    }
    focusOnComponent(sceneId);
  };

  const revealComponent = (componentId: string, cameraPreset?: CorollaCameraPreset): void => {
    if (!components.some((component) => component.id === componentId)) return;
    selectComponent(componentId);
    setActiveSystem(getCorollaSystemForComponent(componentId));
    if (hiddenComponentIds.has(componentId)) {
      setHiddenComponentIds((previous) => {
        const next = new Set(previous);
        next.delete(componentId);
        return next;
      });
    }
    if (cameraPreset) requestCameraPreset(cameraPreset);
    focusOnComponent(componentId);
  };

  const selectWorkflow = (workflowId: string): void => {
    const workflow = getCorollaPracticalWorkflow(workflowId);
    if (!workflow) return;
    setActiveWorkflowId(workflowId);
    const completed = progressRef.current.workflowSteps[workflowId]?.length ?? 0;
    if (completed >= workflow.steps.length) {
      setWorkflowFeedback(`Workflow ${workflow.code} is complete. Reset it to repeat the practical sequence.`);
    } else {
      setWorkflowFeedback(`Workflow ${workflow.code} selected: ${workflow.objectiveEn}`);
    }
  };

  const resetWorkflow = (workflowId: string): void => {
    const workflow = getCorollaPracticalWorkflow(workflowId);
    if (!workflow) return;
    updateProgress((previous) => ({
      ...previous,
      workflowSteps: { ...previous.workflowSteps, [workflowId]: [] },
    }));
    setWorkflowFeedback(`Workflow ${workflow.code} reset. Follow each step in the 3D workshop.`);
  };

  const requestViewMode = (nextMode: CorollaSceneViewMode): void => {
    viewModeNonceRef.current += 1;
    setViewModeRequest({ mode: nextMode, nonce: viewModeNonceRef.current });
    setSceneViewMode(nextMode);
    recordViewModeWorkflow(nextMode);
  };

  const enterWiringHarnessView = (fromScene: boolean): void => {
    setSelectedId('cor_harness_main');
    setActiveSystem('electrical');
    const circuitIds = circuits.map((circuit) => circuit.id);
    setSelectedCircuitId(
      circuitIds.includes('circuit_58') ? 'circuit_58' : circuitIds[0] ?? 'circuit_52',
    );
    setMode('wiring');
    recordViewModeWorkflow('engineInternal');
    markWorkflowStep(
      'wf_inspect_harness',
      'open_harness_view',
      'Wiring Harness View opened — overlay harness active with synchronized EWD533U Circuit 58 source and selectable branch chips.',
    );
    if (!fromScene) {
      viewModeNonceRef.current += 1;
      setViewModeRequest({ mode: 'engineInternal', nonce: viewModeNonceRef.current });
      setHarnessViewTrigger((value) => value + 1);
    }
  };

  const handleOpenDiagramForComponent = (circuitId: CorollaCircuitId): void => {
    setSelectedCircuitId(circuitId);
    setMode('wiring');
  };

  const selectMode = (nextMode: CorollaWorkshopMode): void => {
    setMode(nextMode);
    if (nextMode === 'engine') {
      markWorkflowStep(
        'wf_start_engine',
        'open_engine_service',
        'Engine Service opened — use Key ON, prepare the interlock and press Key START.',
      );
    }
    if (nextMode === 'electricalTwin') {
      setActiveSystem('electrical');
      return;
    }
    const definition = COROLLA_WORKSHOP_MODES.find((item) => item.id === nextMode);
    if (!definition?.targetSystem) return;
    const targetSystem = definition.targetSystem;
    setActiveSystem(targetSystem);
    const firstComponent = components.find(
      (component) => getCorollaSystemForComponent(component.id) === targetSystem,
    );
    if (!firstComponent) return;
    setSelectedId(firstComponent.id);
    let cameraRequested = false;
    if (
      nextMode === 'engine' ||
      nextMode === 'cooling' ||
      nextMode === 'lubrication' ||
      nextMode === 'air' ||
      nextMode === 'electrical'
    ) {
      requestCameraPreset('engineBay');
      cameraRequested = true;
    } else if (nextMode === 'brakes' || nextMode === 'suspension' || nextMode === 'undercarriage') {
      requestCameraPreset('undercarriage');
      cameraRequested = true;
    }
    if (!cameraRequested) focusOnComponent(firstComponent.id);
  };

  const selectTool = (tool: CorollaToolDefinition): void => {
    setSelectedTool(tool.id);
    selectMode(tool.linkedMode);
  };

  const toggleComponentVisibility = (componentId: string): void => {
    setHiddenComponentIds((previous) => {
      const next = new Set(previous);
      if (next.has(componentId)) next.delete(componentId);
      else next.add(componentId);
      return next;
    });
  };

  const isolateSelected = (): void => {
    if (!selectedComponent) return;
    const next = new Set<string>();
    for (const component of components) {
      if (component.id !== selectedComponent.id) next.add(component.id);
    }
    setHiddenComponentIds(next);
  };

  const resetVisibility = (): void => {
    setHiddenComponentIds(new Set());
  };

  const handleFocusSelected = (): void => {
    if (!selectedComponent) return;
    focusOnComponent(selectedComponent.id);
    if (getCorollaSensorDetails(selectedComponent.id)) {
      markWorkflowStep(
        'wf_identify_sensors',
        'focus_sensor',
        `Focused camera on ${selectedComponent.name} at its approximate educational 3D placement.`,
      );
    }
  };

  const clearCrankTimer = (): void => {
    if (crankTimerRef.current !== null) {
      window.clearTimeout(crankTimerRef.current);
      crankTimerRef.current = null;
    }
  };

  const keyOnPrompt = (): string => {
    if (config.transmission === 'C59') {
      return 'IGNITION ON. Press and hold the clutch pedal, then press Key START.';
    }
    return `IGNITION ON. Select P or N (currently ${gear}), then press Key START.`;
  };

  const ignitionOnEducationalNote = (): string => {
    if (config.transmission === 'C59') {
      return 'C59: clutch start switch (C8) requires the clutch pedal to be pressed before cranking.';
    }
    return `A245E: park/neutral position switch (A2) requires P or N before cranking.`;
  };

  const handleKeyOff = (): void => {
    clearCrankTimer();
    setKeyState('off');
    setRunSeconds(0);
    setStartFeedback('Key OFF — ignition and engine are OFF. Starter disengaged.');
  };

  const handleKeyOn = (): void => {
    if (keyState === 'off' || keyState === 'stalled') {
      setKeyState('ignition_on');
      setRunSeconds(0);
      // Dashboard warning-light self-check simulation
      setStartFeedback(`${keyOnPrompt()} ${ignitionOnEducationalNote()}\nDashboard warning lights self-check activated. ECU activated. Fuel-pump priming sequence initiated. Sensor status indicators online.`);
      return;
    }
    if (keyState === 'ignition_on') {
      setStartFeedback(keyOnPrompt());
    } else if (keyState === 'running') {
      setStartFeedback('Engine is RUNNING; ignition is already ON.');
    } else {
      setStartFeedback('Starter is already cranking.');
    }
  };

  const handleKeyStart = (): void => {
    if (keyState === 'running') {
      setStartFeedback('Engine is already RUNNING — starter is disengaged.');
      return;
    }
    if (keyState === 'cranking') {
      setStartFeedback('Starter is already cranking the engine.');
      return;
    }
    const attemptInput = {
      keyState,
      fault,
      clutchPressed,
      transmission: config.transmission,
      gear,
    };
    const resolution = resolveCorollaStartAttempt(attemptInput);
    if (keyState === 'ignition_on' && fault !== 'none') {
      markWorkflowStep(
        'wf_diagnose_start',
        'attempt_start',
        `Start attempted with ${fault.replace(/_/g, ' ')} fault active — observe starter and engine response.`,
      );
    }
    if (keyState !== 'ignition_on') {
      setStartFeedback(resolution.explanation);
      return;
    }
    if (resolution.outcome === 'blocked') {
      clearCrankTimer();
      setStartFeedback(resolution.explanation);
      if (resolution.immediateState === 'stalled') {
        setKeyState('stalled');
        setRunSeconds(0);
      }
      return;
    }
    clearCrankTimer();
    setKeyState('cranking');
    setRunSeconds(0);
    // Educational starter engagement feedback
    setStartFeedback(
      resolution.outcome === 'start_cranking'
        ? 'Starter engaged — CRANKING. Starter pinion drives the flywheel; crankshaft begins rotating. Pistons and connecting rods move. Camshaft and valve movement synchronized with engine rotation.'
        : `Starter engaged — CRANKING. A fault is active: the engine will stall because combustion or control cannot be sustained. ${resolution.explanation}`,
    );
    const outcome = resolution.outcome;
    crankTimerRef.current = window.setTimeout(() => {
      crankTimerRef.current = null;
      if (outcome === 'start_cranking') {
        setKeyState('running');
        setStartFeedback(
          'Engine RUNNING — starter disengaged. Watch the pistons, crankshaft, camshafts, valves, timing chain and oil circulation; adjust throttle to change speed. Alternator charging active.',
        );
      } else {
        setKeyState('stalled');
        setRunSeconds(0);
        setStartFeedback(`${resolution.explanation} Cranking ended without a sustained run — STALLED / FAILED TO START.`);
      }
    }, COROLLA_CRANK_DURATION_MS);
  };

  const handleEngineStop = (): void => {
    const wasCranking = keyState === 'cranking';
    clearCrankTimer();
    setKeyState('off');
    setRunSeconds(0);
    // Educational shutdown feedback
    setStartFeedback(
      wasCranking
        ? 'Engine STOP pressed — cranking aborted; starter disengaged and state is OFF. Engine rotation decelerates.'
        : 'Engine STOP — ignition and fuel/ignition off. Engine rotation decelerates and stops. Dashboard returns to OFF state.',
    );
  };

  const resetSimulation = (): void => {
    clearCrankTimer();
    setKeyState('off');
    setFault('none');
    setDiagnosticFreezeFrame(null);
    setGear(defaultCorollaGear(config.transmission));
    setClutchPressed(false);
    setDrivingEnabled(false);
    setThrottlePct(0);
    setRunSeconds(0);
    setStartFeedback('Simulation reset — state OFF, fault None, throttle 0%, driving simulation disabled.');
    setShiftFeedback('Simulation reset — selector returned to the default gate position.');
  };

  const handleSetFault = (nextFault: CorollaSimulationFault): void => {
    setFault(nextFault);
    if (nextFault === 'none') {
      setDiagnosticFreezeFrame(null);
      setStartFeedback('Simulated fault cleared. Turn Key ON (if needed) and retry Key START.');
      return;
    }
    const option = COROLLA_SIMULATION_FAULT_OPTIONS.find((item) => item.id === nextFault);
    // Capture a freeze-frame-style snapshot at the moment the simulated fault
    // is selected, mimicking a stored freeze frame without any real ECU.
    const faultSnapshot = computeCorollaSimulation({
      keyState,
      throttlePct,
      secondsRunning: runSeconds,
      fault: nextFault,
      transmission: config.transmission,
      gear,
      clutchPressed,
      drivingEnabled,
    });
    setDiagnosticFreezeFrame(
      createFreezeFrame({
        keyStateLabel: faultSnapshot.engineStateLabel,
        rpm: faultSnapshot.rpm,
        coolantC: faultSnapshot.coolantC,
        batteryV: faultSnapshot.batteryV,
        throttlePct: faultSnapshot.throttlePct,
        faultLabel: COROLLA_FAULT_LABELS[nextFault],
      }),
    );
    setStartFeedback(`Simulated fault injected: ${option?.label ?? nextFault}. ${option?.summary ?? ''}`);
    markWorkflowStep(
      'wf_diagnose_start',
      'inject_fault',
      `Injected simulated fault: ${option?.label ?? nextFault}. Now turn Key ON and press Key START to observe the outcome.`,
    );
  };

  const handleSetGear = (targetGear: CorollaGear): void => {
    const validation = validateCorollaGearShift({
      transmission: config.transmission,
      currentGear: gear,
      targetGear,
      clutchPressed,
      speedKph: simulation.speedKph,
    });
    setShiftFeedback(validation.reason);
    if (validation.allowed) setGear(targetGear);
  };

  const handleSetClutchPressed = (pressed: boolean): void => {
    if (config.transmission !== 'C59') {
      setClutchPressed(false);
      setShiftFeedback('A245E automatic transaxle has no clutch pedal workflow; use P/R/N/D/2/L gated selector positions.');
      return;
    }
    setClutchPressed(pressed);
    setShiftFeedback(
      pressed
        ? 'C59 clutch pedal pressed and held — gear changes permitted while pressed; vehicle speed is held at 0 while clutch is pressed.'
        : 'C59 clutch pedal released — vehicle can drive in gear when driving simulation is enabled.',
    );
  };

  const handleSetDrivingEnabled = (enabled: boolean): void => {
    setDrivingEnabled(enabled);
    setShiftFeedback(
      enabled
        ? 'Driving simulation enabled — speed rises only with engine RUNNING, a valid drive/reverse gear, throttle applied, and (C59) clutch released.'
        : 'Driving simulation disabled — vehicle speed is held at 0 km/h even if the engine is running.',
    );
  };

  const handleTransmissionChange = (nextTransmission: CorollaTransmission): void => {
    if (nextTransmission === config.transmission) return;
    clearCrankTimer();
    setConfig((previous) => ({ ...previous, transmission: nextTransmission }));
    setKeyState('off');
    setFault('none');
    setDiagnosticFreezeFrame(null);
    setGear(defaultCorollaGear(nextTransmission));
    setClutchPressed(false);
    setDrivingEnabled(false);
    setThrottlePct(0);
    setRunSeconds(0);
    setStartFeedback(
      nextTransmission === 'C59'
        ? 'Configuration changed to C59 5-speed manual — simulation reset to OFF, Neutral. Clutch pedal interaction is available.'
        : 'Configuration changed to A245E automatic — simulation reset to OFF, Park. Use P/R/N/D/2/L gate; no clutch workflow.',
    );
    setShiftFeedback(
      nextTransmission === 'C59'
        ? 'C59 gate active: N, 1–5, R. Press the clutch before changing gear.'
        : 'A245E gate active: P, R, N, D, 2, L. Starter interlock requires P or N.',
    );
  };

  const modePanelProps: CorollaModePanelProps = {
    lang,
    t: activeTranslations,
    config,
    components,
    tasks,
    circuits,
    mode,
    selectedId,
    selectedComponent,
    selectedCircuitId,
    activeCircuit,
    simulation,
    keyState,
    fault,
    gear,
    clutchPressed,
    drivingEnabled,
    startConditions,
    startFeedback,
    shiftFeedback,
    throttlePct,
    brakePct,
    bouncePct,
    runSeconds,
    redProbe,
    blackProbe,
    meterMode,
    meterReading,
    completedTasks: progress.completedTasks,
    inspectedComponents: progress.inspectedComponents,
    guidedStep,
    workflowSteps: progress.workflowSteps,
    activeWorkflowId,
    workflowFeedback,
    onSetMode: selectMode,
    onKeyOff: handleKeyOff,
    onKeyOn: handleKeyOn,
    onKeyStart: handleKeyStart,
    onEngineStop: handleEngineStop,
    onResetSimulation: resetSimulation,
    onSetFault: handleSetFault,
    onSetGear: handleSetGear,
    onSetClutchPressed: handleSetClutchPressed,
    onSetDrivingEnabled: handleSetDrivingEnabled,
    onSetThrottlePct: setThrottlePct,
    onSetBrakePct: setBrakePct,
    onSetBouncePct: setBouncePct,
    onSetRedProbe: setRedProbe,
    onSetBlackProbe: setBlackProbe,
    onSetMeterMode: setMeterMode,
    onSetCircuitId: setSelectedCircuitId,
    onToggleTask: toggleTask,
    onToggleInspected: toggleInspected,
    onSetGuidedStep: setGuidedStep,
    onRevealComponent: revealComponent,
    onRequestPreset: requestCameraPreset,
    onSelectComponent: selectComponent,
    onSelectSceneEntity: selectSceneEntity,
    onRequestViewMode: requestViewMode,
    onOpenWiringHarness: () => enterWiringHarnessView(false),
    onSelectWorkflow: selectWorkflow,
    onResetWorkflow: resetWorkflow,
    onFocusSelected: handleFocusSelected,
    onSelectCircuitForComponent: setSelectedCircuitId,
    onOpenDiagramForComponent: handleOpenDiagramForComponent,
    dashboardState: corollaDashboardState,
    audio: corollaAudio,
    onFocusComponent: (componentId: string) => {
      selectComponent(componentId);
      focusOnComponent(componentId);
    },
    diagnosticFreezeFrame,
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#060b13] text-slate-100 xl:h-screen xl:overflow-hidden">
      <header className="shrink-0 border-b border-white/10 bg-[#08111d]/95 px-4 py-2.5">
        <div className="mx-auto flex max-w-[1700px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-400/10 text-[10px] font-black tracking-wider text-cyan-200">
              E120
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white sm:text-lg">
                {activeTranslations.pageTitle}
              </h1>
              <p className="text-[11px] text-slate-400">{activeTranslations.pageSubtitle}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <a
              href="/workshops"
              className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-slate-900/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
              All workshops
            </a>
            <a
              href="/workshop"
              className="rounded-md border border-white/10 bg-slate-900/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
            >
              Vitz XP130 workshop
            </a>
            <a
              href="/electrical-twin?vehicle=corolla-zze130"
              className="rounded-md border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-1.5 text-[11px] font-medium text-cyan-100 hover:bg-cyan-400/20"
            >
              Electrical Twin
            </a>
            <a
              href="/workshop/corolla-2004/diagnostics"
              className="rounded-md border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-1.5 text-[11px] font-medium text-cyan-100 hover:bg-cyan-400/20"
            >
              OBD-II Diagnostic Workbench (Simulation)
            </a>
            <button
              type="button"
              onClick={() => setLang((previous) => (previous === 'en' ? 'am' : 'en'))}
              className="rounded-md border border-white/10 bg-slate-900/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
            >
              {lang === 'en' ? 'አማርኛ (AM)' : 'English (EN)'}
            </button>
          </div>
        </div>
      </header>

      <nav
        aria-label="Corolla workshop services"
        className="shrink-0 border-b border-white/10 bg-[#060e18]/95 px-3 py-2"
      >
        <div className="mx-auto flex max-w-[1700px] flex-wrap gap-1">
          {COROLLA_WORKSHOP_MODES.map((workshopMode) => (
            <button
              key={workshopMode.id}
              type="button"
              title={workshopMode.description}
              aria-current={mode === workshopMode.id ? 'page' : undefined}
              onClick={() => selectMode(workshopMode.id)}
              className={`shrink-0 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                mode === workshopMode.id
                  ? 'border-cyan-400/60 bg-cyan-400/15 text-cyan-50 shadow-[0_0_18px_rgba(34,211,238,0.12)]'
                  : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/20 hover:bg-white/[0.07]'
              }`}
            >
              {workshopMode.label}
            </button>
          ))}
        </div>
      </nav>

      <main className="min-h-0 flex-1 overflow-y-auto p-3 xl:overflow-hidden">
        <div className="mx-auto grid h-full min-h-0 max-w-[1700px] grid-cols-1 gap-3 xl:grid-cols-[280px_minmax(0,1fr)_390px]">
          <aside className="order-2 min-h-0 space-y-3 xl:order-1 xl:h-full xl:overflow-y-auto xl:pr-1">
            <section
              aria-label={activeTranslations.configSection}
              className="rounded-2xl border border-white/10 bg-[#0a1420]/90 p-3"
            >
              <h2 className="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                {activeTranslations.configSection}
              </h2>
              <div className="space-y-2.5 text-[11px]">
                <div>
                  <label htmlFor="corolla-tx" className="mb-1 block text-slate-300">
                    {activeTranslations.transmissionLabel}
                  </label>
                  <select
                    id="corolla-tx"
                    value={config.transmission}
                    onChange={(event) =>
                      handleTransmissionChange(event.target.value as CorollaTransmission)
                    }
                    className="w-full rounded-md border border-white/10 bg-slate-950 px-2.5 py-1.5 text-slate-100"
                  >
                    <option value="C59">C59 (5-Speed Manual)</option>
                    <option value="A245E">A245E (4-Speed Automatic)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="corolla-grade" className="mb-1 block text-slate-300">
                    {activeTranslations.gradeLabel}
                  </label>
                  <select
                    id="corolla-grade"
                    value={config.grade}
                    onChange={(event) =>
                      setConfig((previous) => ({
                        ...previous,
                        grade: event.target.value as CorollaGradeSelection,
                      }))
                    }
                    className="w-full rounded-md border border-white/10 bg-slate-950 px-2.5 py-1.5 text-slate-100"
                  >
                    <option value="Select Grade">Select Grade</option>
                    <option value="CE">CE</option>
                    <option value="LE">LE</option>
                    <option value="S">S</option>
                    <option value="All">All (Filter Only)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="corolla-abs" className="mb-1 block text-slate-300">
                    {activeTranslations.absLabel}
                  </label>
                  <select
                    id="corolla-abs"
                    value={config.abs}
                    onChange={(event) =>
                      setConfig((previous) => ({
                        ...previous,
                        abs: event.target.value as CorollaEquipmentState,
                      }))
                    }
                    className="w-full rounded-md border border-white/10 bg-slate-950 px-2.5 py-1.5 text-slate-100"
                  >
                    <option value="unknown">{activeTranslations.unknownOption}</option>
                    <option value="equipped">{activeTranslations.equippedOption}</option>
                    <option value="not_equipped">{activeTranslations.notEquippedOption}</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="corolla-moonroof" className="mb-1 block text-slate-300">
                    {activeTranslations.moonRoofLabel}
                  </label>
                  <select
                    id="corolla-moonroof"
                    value={config.moonRoof}
                    onChange={(event) =>
                      setConfig((previous) => ({
                        ...previous,
                        moonRoof: event.target.value as CorollaEquipmentState,
                      }))
                    }
                    className="w-full rounded-md border border-white/10 bg-slate-950 px-2.5 py-1.5 text-slate-100"
                  >
                    <option value="unknown">{activeTranslations.unknownOption}</option>
                    <option value="equipped">{activeTranslations.equippedOption}</option>
                    <option value="not_equipped">{activeTranslations.notEquippedOption}</option>
                  </select>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-white/10 bg-[#0a1420]/90 p-3">
              <h2 className="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                Systems
              </h2>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  aria-label={activeTranslations.allSystems}
                  aria-pressed={activeSystem === 'all'}
                  onClick={() => setActiveSystem('all')}
                  className={`rounded-lg border px-2 py-1.5 text-left text-[10px] font-semibold transition ${
                    activeSystem === 'all'
                      ? 'border-cyan-400/60 bg-cyan-400/15 text-cyan-50'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]'
                  }`}
                >
                  <span className="flex items-center justify-between gap-1">
                    <span>{lang === 'am' ? 'ሁሉም' : 'All systems'}</span>
                    <span className="text-[9px] text-slate-500" aria-hidden>
                      {components.length}
                    </span>
                  </span>
                </button>
                {COROLLA_SYSTEMS.map((system) => {
                  const count = filterCorollaComponentsBySystem(components, system.id).length;
                  const systemLabel = lang === 'am' ? system.labelAm : system.label;
                  return (
                    <button
                      key={system.id}
                      type="button"
                      aria-label={`${systemLabel} system filter`}
                      title={system.summary}
                      aria-pressed={activeSystem === system.id}
                      onClick={() => setActiveSystem(system.id)}
                      className={`rounded-lg border px-2 py-1.5 text-left text-[10px] font-semibold transition ${
                        activeSystem === system.id
                          ? 'border-cyan-400/60 bg-cyan-400/15 text-cyan-50'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]'
                      }`}
                    >
                      <span className="flex items-center justify-between gap-1">
                        <span className="truncate">{systemLabel}</span>
                        <span className="text-[9px] text-slate-500" aria-hidden>
                          {count}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-2xl border border-white/10 bg-[#0a1420]/90 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  {activeTranslations.componentsHeading} ({systemComponents.length})
                </h2>
                {activeHiddenCount > 0 && (
                  <button
                    type="button"
                    onClick={resetVisibility}
                    className="rounded border border-white/10 px-1.5 py-0.5 text-[9px] font-semibold text-slate-300 hover:bg-white/10"
                  >
                    Show all
                  </button>
                )}
              </div>
              <div className="max-h-[42vh] space-y-1 overflow-y-auto pr-1 xl:max-h-[44vh]" role="list">
                {systemComponents.length === 0 && (
                  <p className="rounded-lg border border-white/10 bg-slate-950/50 p-2 text-[11px] text-slate-400">
                    No active components in this system for the current configuration.
                  </p>
                )}
                {systemComponents.map((component) => {
                  const displayName = lang === 'am' ? component.nameAm : component.name;
                  const selected = component.id === selectedId;
                  const hidden = hiddenComponentIds.has(component.id);
                  return (
                    <div
                      key={component.id}
                      role="listitem"
                      className={`flex items-center gap-1 rounded-lg border transition ${
                        selected
                          ? 'border-cyan-400/60 bg-cyan-400/15'
                          : 'border-white/5 bg-slate-950/45 hover:border-white/15'
                      }`}
                    >
                      <button
                        type="button"
                        aria-label={displayName}
                        aria-pressed={selected}
                        onClick={() => selectComponent(component.id)}
                        className={`min-w-0 flex-1 rounded-lg px-2 py-1.5 text-left text-[11px] leading-snug ${
                          hidden ? 'text-slate-500 line-through' : selected ? 'text-cyan-50' : 'text-slate-300'
                        }`}
                      >
                        <span className="block truncate">{displayName}</span>
                        <span className="mt-0.5 block text-[9px] uppercase tracking-wider text-slate-500">
                          {component.classification}
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={`${hidden ? 'Show' : 'Hide'} ${displayName}`}
                        title={hidden ? 'Show in 3D' : 'Hide in 3D'}
                        onClick={() => toggleComponentVisibility(component.id)}
                        className="mr-1 rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                      >
                        {hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {unavailableComponents.length > 0 && (
              <section className="rounded-2xl border border-white/10 bg-[#0a1420]/70 p-3">
                <h2 className="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  {activeTranslations.unavailableHeading}
                </h2>
                <ul className="space-y-1.5 text-[10px] leading-snug text-slate-400">
                  {unavailableComponents.map((component) => (
                    <li key={component.id} className="rounded-md border border-white/5 bg-slate-950/40 px-2 py-1">
                      <div className="font-semibold text-slate-300">{component.name}</div>
                      <div className="mt-0.5 text-slate-500">{getUnavailableReason(component, config)}</div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </aside>

          <section className="order-1 h-[640px] min-h-0 xl:order-2 xl:h-full">
            <CorollaWorkshopScene
              lang={lang}
              config={config}
              components={components}
              circuits={circuits}
              selectedId={selectedId}
              onSelectComponent={selectComponent}
              hiddenComponentIds={hiddenComponentIds}
              focusComponentId={focusComponentId}
              focusTrigger={focusTrigger}
              cameraPresetRequest={cameraPresetRequest}
              simulation={simulation}
              viewModeRequest={viewModeRequest}
              harnessViewTrigger={harnessViewTrigger}
              onViewModeChange={(nextMode) => {
                setSceneViewMode(nextMode);
                recordViewModeWorkflow(nextMode);
              }}
              onHarnessModeChange={(nextHarnessMode) => {
                setHarnessMode(nextHarnessMode);
                if (nextHarnessMode === 'overlay' && sceneViewMode === 'engineInternal') {
                  markWorkflowStep(
                    'wf_inspect_harness',
                    'open_harness_view',
                    'Harness Overlay active in Internal mechanism view.',
                  );
                }
              }}
              onHarnessViewTriggered={() => enterWiringHarnessView(true)}
            />
          </section>

          <aside
            aria-label="Inspection and training panel"
            className="order-3 min-h-0 space-y-3 xl:h-full xl:overflow-y-auto xl:pr-1"
          >
            <section
              className="space-y-2 rounded-2xl border border-white/10 bg-[#0a1420]/90 p-2.5"
              data-testid="corolla-fixed-instrument-bar"
            >
              <DashboardCluster
                state={corollaDashboardState}
                variant="strip"
                testIdPrefix="corolla-overlay"
              />
              <EngineAudioControls
                audio={corollaAudio}
                rpm={corollaDashboardState.rpm}
                keyStateLabel={corollaDashboardState.engineStateLabel}
                testIdPrefix="corolla-audio-bar"
                compact
              />
            </section>
            <section className="rounded-2xl border border-white/10 bg-[#0a1420]/90 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  Component Details
                </h2>
                {selectedComponent && (
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-slate-300">
                    {getCorollaSystemForComponent(selectedComponent.id).replace('_', ' ')}
                  </span>
                )}
              </div>
              {selectedComponent ? (
                <div className="text-[11px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="text-sm font-bold text-white">
                      {lang === 'am' ? selectedComponent.nameAm : selectedComponent.name}
                    </h3>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-slate-300">
                      {selectedComponent.classification}
                    </span>
                    <span className="rounded bg-cyan-400/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-cyan-200">
                      {selectedComponent.status}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
                    {lang === 'am' ? selectedComponent.descriptionAm : selectedComponent.descriptionEn}
                  </p>
                  <div className="mt-1.5 break-words text-[10px] leading-relaxed text-slate-400">
                    {activeTranslations.sourceRefLabel}:{' '}
                    {selectedComponent.sources
                      .map((source) => `${source.manualId} (${source.pdfFilename}, ${source.printedPage})`)
                      .join(' · ')}
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={handleFocusSelected}
                      className="inline-flex items-center justify-center gap-1 rounded-md border border-cyan-400/40 bg-cyan-400/10 px-1.5 py-1.5 text-[10px] font-semibold text-cyan-100 hover:bg-cyan-400/20"
                    >
                      <ScanLine className="h-3.5 w-3.5" /> Focus Camera
                    </button>
                    <button
                      type="button"
                      onClick={isolateSelected}
                      aria-pressed={activeHiddenCount > 0}
                      className={`inline-flex items-center justify-center gap-1 rounded-md border px-1.5 py-1.5 text-[10px] font-semibold ${
                        activeHiddenCount > 0
                          ? 'border-violet-400/50 bg-violet-400/15 text-violet-100'
                          : 'border-white/10 bg-slate-950/70 text-slate-200 hover:bg-white/[0.06]'
                      }`}
                    >
                      <Filter className="h-3.5 w-3.5" /> Isolate
                    </button>
                    <button
                      type="button"
                      onClick={resetVisibility}
                      disabled={activeHiddenCount === 0 && hiddenComponentIds.size === 0}
                      className="inline-flex items-center justify-center gap-1 rounded-md border border-white/10 bg-slate-950/70 px-1.5 py-1.5 text-[10px] font-semibold text-slate-200 hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Reset Visibility
                    </button>
                  </div>
                  {selectedSensorDetails && (
                    <div className="mt-2.5 space-y-1.5 rounded-lg border border-cyan-400/25 bg-cyan-400/[0.06] p-2.5 text-[10px] leading-relaxed text-slate-200">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-cyan-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-cyan-100">
                          {selectedSensorDetails.code}
                        </span>
                        <span className="text-[9px] font-semibold uppercase tracking-wider text-cyan-200">
                          Sensor details · {selectedSensorDetails.system}
                        </span>
                        <span className="rounded border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-semibold text-amber-100">
                          {selectedSensorDetails.locationAccuracy}
                        </span>
                      </div>
                      <p><span className="font-semibold text-white">Function:</span> {selectedSensorDetails.functionEn}</p>
                      <p><span className="font-semibold text-white">Location:</span> {selectedSensorDetails.locationEn}</p>
                      <p><span className="font-semibold text-white">Signal:</span> {selectedSensorDetails.signal}</p>
                      <p><span className="font-semibold text-white">ECU purpose:</span> {selectedSensorDetails.ecuPurpose}</p>
                      <div>
                        <span className="font-semibold text-white">Failure symptoms:</span>
                        <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-slate-300">
                          {selectedSensorDetails.failureSymptoms.map((symptom) => (
                            <li key={symptom}>{symptom}</li>
                          ))}
                        </ul>
                      </div>
                      <p><span className="font-semibold text-white">Testing method:</span> {selectedSensorDetails.testingMethod}</p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => selectComponent(selectedSensorDetails.harnessBranchId)}
                          className="rounded border border-amber-400/40 bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-semibold text-amber-100 hover:bg-amber-400/20"
                        >
                          Connected harness branch: {getCorollaHarnessBranch(selectedSensorDetails.harnessBranchId)?.shortName ?? selectedSensorDetails.harnessBranchId}
                        </button>
                        {selectedSensorDetails.circuits
                          .filter((circuitId) => circuits.some((circuit) => circuit.id === circuitId))
                          .map((circuitId) => (
                            <button
                              key={circuitId}
                              type="button"
                              onClick={() => handleOpenDiagramForComponent(circuitId)}
                              className="rounded border border-blue-400/40 bg-blue-400/10 px-1.5 py-0.5 text-[9px] font-semibold text-blue-100 hover:bg-blue-400/20"
                            >
                              Open diagram {circuitId.replace('circuit_', '#')}
                            </button>
                          ))}
                      </div>
                      {getScopeSignalForComponent('corolla', selectedSensorDetails.id) && (
                        <div className="pt-0.5">
                          <button
                            type="button"
                            data-testid="corolla-open-scope-for-sensor"
                            onClick={() => selectMode('oscilloscope')}
                            className="rounded border border-cyan-400/40 bg-cyan-400/10 px-1.5 py-0.5 text-[9px] font-semibold text-cyan-100 hover:bg-cyan-400/20"
                          >
                            Open oscilloscope channel for {selectedSensorDetails.code}
                          </button>
                        </div>
                      )}
                      <p className="text-[9px] text-slate-400">
                        No connector pin numbers, terminal voltages or resistance values are invented. Sources:{' '}
                        {selectedSensorDetails.sourceRefs
                          .map((source) => `${source.manualId} ${source.pdfFilename} pp. ${source.printedPage}`)
                          .join(' · ')}
                      </p>
                    </div>
                  )}
                  {selectedHarnessBranch && (
                    <div className="mt-2.5 space-y-1.5 rounded-lg border border-amber-400/25 bg-amber-400/[0.06] p-2.5 text-[10px] leading-relaxed text-amber-50">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-100">
                          Harness branch
                        </span>
                        <span className="text-[9px] font-semibold text-amber-200">{selectedHarnessBranch.circuitGroup}</span>
                      </div>
                      <p><span className="font-semibold text-white">Circuit name:</span> {selectedHarnessBranch.circuitName}</p>
                      <p><span className="font-semibold text-white">Purpose:</span> {selectedHarnessBranch.purpose}</p>
                      <p>
                        <span className="font-semibold text-white">Source → destination:</span>{' '}
                        {selectedHarnessBranch.source} → {selectedHarnessBranch.destination}
                      </p>
                      <p>
                        <span className="font-semibold text-white">Related component:</span>{' '}
                        <button
                          type="button"
                          onClick={() => selectComponent(selectedHarnessBranch.relatedComponent)}
                          className="rounded border border-cyan-400/40 bg-cyan-400/10 px-1.5 py-0.5 text-[9px] font-semibold text-cyan-100 hover:bg-cyan-400/20"
                        >
                          {selectedHarnessBranch.relatedComponent}
                        </button>
                      </p>
                      <p><span className="font-semibold text-white">Routing note:</span> {selectedHarnessBranch.routingNote}</p>
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="font-semibold text-white">Connected items:</span>
                        {selectedHarnessBranch.connectedComponentIds
                          .filter((id) => components.some((component) => component.id === id))
                          .map((id) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => selectComponent(id)}
                              className="rounded border border-white/15 bg-slate-950/60 px-1.5 py-0.5 text-[9px] text-amber-100 hover:bg-white/10"
                            >
                              {components.find((component) => component.id === id)?.name ?? id}
                            </button>
                          ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {selectedHarnessBranch.circuits
                          .filter((circuitId) => circuits.some((circuit) => circuit.id === circuitId))
                          .map((circuitId) => (
                            <button
                              key={circuitId}
                              type="button"
                              onClick={() => handleOpenDiagramForComponent(circuitId)}
                              className="rounded border border-blue-400/40 bg-blue-400/10 px-1.5 py-0.5 text-[9px] font-semibold text-blue-100 hover:bg-blue-400/20"
                            >
                              Open Circuit #{circuitId.replace('circuit_', '')}
                            </button>
                          ))}
                      </div>
                      <p className="text-[9px] text-amber-200/80">{selectedHarnessBranch.sourceReference}</p>
                      <p className="text-[9px] text-amber-200/75">{COROLLA_HARNESS_DISCLAIMER}</p>
                    </div>
                  )}
                  {selectedHarnessConnector && (
                    <div className="mt-2.5 space-y-1.5 rounded-lg border border-cyan-400/25 bg-cyan-400/[0.06] p-2.5 text-[10px] leading-relaxed text-cyan-50">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-cyan-400/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-cyan-100">
                          Harness connector marker
                        </span>
                        <span className="text-[9px] font-semibold text-cyan-200">
                          Approximate geometry · not an OEM connector ID
                        </span>
                      </div>
                      <p>{selectedHarnessConnector.locationNote}</p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => selectComponent(selectedHarnessConnector.branchId)}
                          className="rounded border border-amber-400/40 bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-semibold text-amber-100 hover:bg-amber-400/20"
                        >
                          Parent branch: {getCorollaHarnessBranch(selectedHarnessConnector.branchId)?.shortName ?? selectedHarnessConnector.branchId}
                        </button>
                        {selectedHarnessConnector.connectedComponentIds
                          .filter((id) => components.some((component) => component.id === id))
                          .map((id) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => selectComponent(id)}
                              className="rounded border border-white/15 bg-slate-950/60 px-1.5 py-0.5 text-[9px] text-cyan-100 hover:bg-white/10"
                            >
                              {components.find((component) => component.id === id)?.name ?? id}
                            </button>
                          ))}
                      </div>
                      <p className="text-[9px] text-cyan-200/80">{selectedHarnessConnector.sourceReference}</p>
                    </div>
                  )}
                  {selectedLinks && (
                    <div className="mt-2.5 space-y-2 border-t border-white/10 pt-2.5">
                      {selectedLinks.locationReference && (
                        <p className="text-[10px] leading-relaxed text-slate-400">
                          <span className="font-semibold text-slate-300">Location reference:</span>{' '}
                          {selectedLinks.locationReference.label} — {selectedLinks.locationReference.note}
                        </p>
                      )}
                      {selectedLinks.relatedDtcCodes.length > 0 && (
                        <div className="text-[10px]">
                          <span className="font-semibold text-slate-300">Related DTCs:</span>{' '}
                          <span className="font-mono text-amber-300">
                            {selectedLinks.relatedDtcCodes.join(', ')}
                          </span>
                        </div>
                      )}
                      {selectedLinks.relatedScenarios.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="font-semibold text-slate-300">Diagnostic training:</span>
                          {selectedLinks.relatedScenarios.map((scenario) => (
                            <a
                              key={scenario.id}
                              href={`/workshop/corolla-2004/diagnostics?scenario=${encodeURIComponent(scenario.id)}`}
                              className="rounded border border-cyan-500/40 bg-cyan-500/10 px-1.5 py-0.5 text-cyan-200 hover:bg-cyan-500/20"
                            >
                              {scenario.title}
                            </a>
                          ))}
                        </div>
                      )}
                      {selectedLinks.relatedCircuits.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="font-semibold text-slate-300">Wiring diagrams:</span>
                          {selectedLinks.relatedCircuits.map((circuit) => (
                            <button
                              key={circuit.id}
                              type="button"
                              onClick={() => handleOpenDiagramForComponent(circuit.id)}
                              className="rounded border border-blue-500/40 bg-blue-500/10 px-1.5 py-0.5 text-blue-200 hover:bg-blue-500/20"
                            >
                              EWD533U #{circuit.number}
                            </button>
                          ))}
                        </div>
                      )}
                      {selectedLinks.sensorReferences.length > 0 && (
                        <p className="text-[10px] leading-relaxed text-slate-400">
                          <span className="font-semibold text-slate-300">Sensor / circuit reference:</span>{' '}
                          {selectedLinks.sensorReferences.join(' ')}
                        </p>
                      )}
                      {selectedLinks.repairProcedureStatus === 'source_unavailable' && (
                        <p role="alert" className="text-[10px] font-semibold leading-relaxed text-amber-300">
                          SOURCE NOT AVAILABLE — specific verified repair procedure page is not bundled for
                          a related scenario; consult the cited RM1037U section.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">{activeTranslations.selectComponentPrompt}</p>
              )}
            </section>

            <section
              aria-label="Workshop service panel"
              className="rounded-2xl border border-white/10 bg-[#0a1420]/90 p-3"
            >
              <CorollaModePanel {...modePanelProps} />
            </section>
          </aside>
        </div>
      </main>

      <footer className="shrink-0 border-t border-white/10 bg-[#08111d]/95 px-3 py-2">
        <div className="mx-auto max-w-[1700px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[9px] font-bold uppercase tracking-widest text-slate-500">
              Workshop tool tray
            </span>
            {COROLLA_TOOLS.map((tool) => (
              <button
                key={tool.id}
                type="button"
                aria-label={`Tool: ${tool.label}`}
                aria-pressed={selectedTool === tool.id}
                title={tool.shortHint}
                onClick={() => selectTool(tool)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-semibold transition ${
                  selectedTool === tool.id
                    ? 'border-cyan-400/60 bg-cyan-400/15 text-cyan-50'
                    : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.08]'
                }`}
              >
                {TOOL_ICONS[tool.id]}
                <span>{tool.label}</span>
              </button>
            ))}
            <span className="ml-auto hidden text-[10px] text-slate-400 lg:inline">
              {selectedToolDefinition.shortHint}
            </span>
          </div>
          <p className="mt-1 text-[9px] leading-snug text-slate-500">
            {selectedToolDefinition.educationalNote}
          </p>
        </div>
      </footer>
    </div>
  );
};

export default CorollaWorkshopPage;
