import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowLeft,
  BatteryCharging,
  Box,
  CheckCircle2,
  CircleDot,
  Droplets,
  Eye,
  EyeOff,
  Filter,
  Gauge,
  GraduationCap,
  Hand,
  Info,
  KeyRound,
  ListChecks,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  Wrench,
  Zap,
} from 'lucide-react';

import { useAuth } from '../contexts/AuthContext';
import { labService } from '../services/lab/labService';
import {
  getScenario,
  type KeyState,
  type ScenarioKey,
} from '../lab/engine/circuit';
import {
  CAMERA_VIEW_LABELS,
  DTC_INFO,
  INSPECTION_TARGETS,
  KEY_STATE_LABELS,
  OIL_CHANGE_STEPS,
  OIL_PASS_SCORE,
  SCENARIO_LABELS,
  SYSTEMS,
  VITZ_TRAINING_MODEL,
  WORKSHOP_PARTS,
  WORKSHOP_TOOLS,
  getTool,
  getWorkshopPart,
  partsForSystem,
  type CameraView,
  type WorkshopPartId,
  type WorkshopSystemId,
  type WorkshopToolId,
} from './workshopData';
import {
  ELECTRICAL_TEST_POINTS,
  attemptClearDtcs,
  attemptEngineStart,
  batteryVoltage,
  measureMeter,
  nodeForPart,
  shouldShowBatteryWarning,
  type MeterMode,
  type MeterReading,
  type StartAttempt,
} from './workshopEngine';
import { ANATOMY_GROUPS, pickAnatomyText } from './anatomy';
import { getComponentInspection } from './componentInspectionData';
import { TrainingPanel } from './TrainingPanel';
import { useTrainingStore } from './trainingStore';
import { getTrainingTask } from './trainingTasks';
import {
  attemptOilChangeAction,
  clearOilChangeState,
  createOilChangeState,
  loadOilChangeState,
  oilChangePassed,
  oilChangeProgress,
  oilChangeScore,
  saveOilChangeState,
  type OilChangeState,
  type TaskFeedback,
} from './oilChange';
import {
  VITZ_FAULTS,
  VITZ_SPECS,
  computeVitzTelemetry,
  vitzFaultLabel,
  type VitzFaultId,
} from './vitz/vitzData';
import {
  addStoredFaultCode,
  clearObdBlockedReason,
  clearSimulatedObdCodes,
  scanSimulatedObd,
} from './vitz/obdDiagnostics';
import { computeElectricalSnapshot } from './vitz/electricalSystem';
import type { SceneViewMode } from './WorkshopScene';
import type { LabelMode } from './scene/componentLabels';
import {
  createInspectionState,
  inspectPart,
  inspectionPassed,
  inspectionProgress,
  inspectionScore,
} from './inspection';
import { isWebGLAvailable } from './webgl';
import { toggleHiddenPart } from './sceneControls';
import { toggleWorkshopFullscreen } from './fullscreen';
import { useVitzAudio } from './useEngineAudio';
import {
  VITZ_DASHBOARD_CONFIG,
  computeDashboardState,
  type DashboardKeyState,
} from './instrumentation/dashboardModel';
import { DashboardCluster } from './instrumentation/DashboardCluster';
import { EngineAudioControls } from './instrumentation/EngineAudioControls';
import { DiagnosticSystemPanel } from './instrumentation/DiagnosticSystemPanel';
import {
  VITZ_DIAGNOSTIC_VEHICLE,
  buildDiagnosticReport,
  createFreezeFrame,
  type DiagnosticFreezeFrame,
} from './instrumentation/diagnosticSystem';
import {
  VitzDashboardPanel,
  VitzOscilloscopePanel,
  VitzSensorsPanel,
} from './vitz/VitzDashboardPanel';

const WorkshopScene = React.lazy(() => import('./WorkshopScene'));
const GuidedWorkshopPanel = React.lazy(() =>
  import('./GuidedWorkshopPanel').then((module) => ({ default: module.GuidedWorkshopPanel })),
);
const DzireSimulatorPanel = React.lazy(() =>
  import('./DzireSimulatorPanel').then((module) => ({ default: module.DzireSimulatorPanel })),
);
const SharedElectricalWorkbench = React.lazy(() =>
  import('./electrical/SharedElectricalWorkbench').then((module) => ({
    default: module.SharedElectricalWorkbench,
  })),
);
// The 2D lab is only the fallback when WebGL is unavailable.
const LabEngine = React.lazy(() =>
  import('../pages/LabEngine').then((module) => ({ default: module.LabEngine })),
);

const SIMULATED_NOTICE = 'SIMULATED TRAINING DATA — NOT LIVE VEHICLE READINGS';

/** Engine parts that can be removed/installed in the 3D bay for inspection. */
const SERVICEABLE_ENGINE_PARTS = new Set<WorkshopPartId>([
  'valveCover',
  'sparkPlug',
  'pistons',
  'crankshaft',
  'valves',
]);

type WorkshopMode =
  | 'explore'
  | 'guided'
  | 'training'
  | 'inspect'
  | 'oil'
  | 'diagnostics'
  | 'multimeter'
  | 'electrical'
  | 'dashboard'
  | 'oscilloscope'
  | 'sensors'
  | 'dzire';

const MODES: Array<{ id: WorkshopMode; label: string; icon: React.ReactNode }> = [
  { id: 'explore', label: 'Explore', icon: <Eye className="h-4 w-4" /> },
  { id: 'guided', label: 'Guided training', icon: <GraduationCap className="h-4 w-4" /> },
  { id: 'training', label: 'Training tasks', icon: <ListChecks className="h-4 w-4" /> },
  { id: 'inspect', label: 'Inspect', icon: <CircleDot className="h-4 w-4" /> },
  { id: 'oil', label: 'Oil change', icon: <Droplets className="h-4 w-4" /> },
  { id: 'diagnostics', label: 'Diagnostics', icon: <Gauge className="h-4 w-4" /> },
  { id: 'multimeter', label: 'Multimeter', icon: <Zap className="h-4 w-4" /> },
  { id: 'electrical', label: 'Circuit twin', icon: <Zap className="h-4 w-4" /> },
  { id: 'dashboard', label: 'Dashboard', icon: <Gauge className="h-4 w-4" /> },
  { id: 'oscilloscope', label: 'Oscilloscope', icon: <ScanLine className="h-4 w-4" /> },
  { id: 'sensors', label: 'Sensors', icon: <CircleDot className="h-4 w-4" /> },
  { id: 'dzire', label: 'Dzire Lab', icon: <ScanLine className="h-4 w-4" /> },
];

const TOOL_ICON: Record<WorkshopToolId, React.ReactNode> = {
  jack: <Wrench className="h-4 w-4" />,
  jackStand: <ShieldCheck className="h-4 w-4" />,
  drainPan: <Droplets className="h-4 w-4" />,
  wrench: <Wrench className="h-4 w-4" />,
  filterWrench: <Filter className="h-4 w-4" />,
  funnel: <Droplets className="h-4 w-4" />,
  hand: <Hand className="h-4 w-4" />,
  ignitionKey: <KeyRound className="h-4 w-4" />,
  screwdriver: <Wrench className="h-4 w-4" />,
  torqueWrench: <Gauge className="h-4 w-4" />,
  engineHoist: <Box className="h-4 w-4" />,
  multimeter: <Zap className="h-4 w-4" />,
  obdScanner: <ScanLine className="h-4 w-4" />,
};

const PILL_TONES: Record<string, string> = {
  slate: 'border-white/10 bg-white/5 text-slate-300',
  cyan: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-200',
  amber: 'border-amber-400/30 bg-amber-400/10 text-amber-200',
  green: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
  red: 'border-red-400/30 bg-red-400/10 text-red-200',
};

function Pill({
  children,
  tone = 'slate',
}: {
  children: React.ReactNode;
  tone?: 'slate' | 'cyan' | 'amber' | 'green' | 'red';
}): React.ReactElement {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${PILL_TONES[tone]}`}
    >
      {children}
    </span>
  );
}

function ProgressBar({ value, className = '' }: { value: number; className?: string }): React.ReactElement {
  const percent = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div className={`h-2 w-full overflow-hidden rounded-full bg-white/10 ${className}`}>
      <div className="h-full rounded-full bg-cyan-400 transition-all" style={{ width: `${percent}%` }} />
    </div>
  );
}

function FeedbackBox({
  feedback,
  language = 'en',
}: {
  feedback: TaskFeedback | null;
  language?: 'en' | 'am';
}): React.ReactElement | null {
  if (!feedback) return null;
  const tone =
    feedback.type === 'success'
      ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-100'
      : feedback.type === 'error'
        ? 'border-red-400/30 bg-red-400/10 text-red-100'
        : 'border-white/10 bg-white/5 text-slate-200';
  const message = language === 'am' && feedback.messageAm ? feedback.messageAm : feedback.message;
  return (
    <div className={`rounded-lg border p-2 text-[11px] leading-relaxed ${tone}`} role="status">
      {message}
    </div>
  );
}

function systemLabel(systemId: WorkshopSystemId): string {
  return SYSTEMS.find((system) => system.id === systemId)?.label ?? systemId;
}

const METER_MODE_LABELS: Record<MeterMode, string> = {
  dc_voltage: 'DC voltage',
  voltage_drop: 'Voltage drop',
  resistance: 'Resistance',
  continuity: 'Continuity',
  ac_voltage: 'AC ripple voltage',
  diode: 'Diode test',
};

function interpretMeter(meter: MeterReading, keyState: KeyState, language: string): string {
  if (meter.mode === 'ac_voltage' || meter.mode === 'diode') {
    const explanation =
      language === 'am' ? meter.explanationAm ?? meter.explanationEn : meter.explanationEn;
    if (explanation) return explanation;
  }
  if (meter.error) return meter.error;
  if (meter.mode === 'dc_voltage' && typeof meter.value === 'number') {
    if (meter.value < 0) return 'Negative reading: the red and black probes are reversed.';
    if (keyState === 'running' && meter.value >= 13.8 && meter.value <= 14.7) {
      return 'Charging voltage is within the expected running range.';
    }
    if (keyState === 'off' && meter.value >= 12.4 && meter.value <= 12.8) {
      return 'Resting voltage is within the healthy range.';
    }
    if (keyState === 'cranking' && meter.value >= 9.6) {
      return 'Cranking voltage is above the minimum.';
    }
    return 'Reading is outside the expected range for this key state.';
  }
  if (meter.mode === 'voltage_drop' && typeof meter.value === 'number') {
    const drop = meter.voltageDrop;
    if (!drop) return 'Voltage drop measured between the two probes.';
    return `${drop.isGroundPath ? 'Ground' : 'Positive'} path drop is ${
      drop.inSpec ? 'within' : 'above'
    } the ${drop.limitMv} mV limit.`;
  }
  if (meter.mode === 'resistance') {
    if (meter.display === 'OL') {
      return 'Open circuit: the measured path has no continuity.';
    }
    if (typeof meter.value === 'number' && meter.value >= 999) {
      return 'This pair is not modelled as a resistance path.';
    }
    if (typeof meter.value === 'number') {
      return 'Resistance measured with the circuit de-energised.';
    }
  }
  if (meter.mode === 'continuity') {
    if (meter.value === true) return 'Continuity: the circuit is closed.';
    if (meter.value === false) return 'Open circuit: no continuity.';
    return 'This pair is not modelled for continuity testing.';
  }
  return 'Place both probes on electrical test points.';
}

class SceneErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state: { failed: boolean } = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('3D workshop scene failed:', error, info);
  }

  render(): React.ReactNode {
    if (this.state.failed) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
          <AlertTriangle className="h-8 w-8 text-amber-300" />
          <p className="text-sm font-bold text-white">The 3D scene could not start.</p>
          <p className="max-w-sm text-xs text-slate-400">
            Your browser may have blocked WebGL. The 2D electrical lab is still available.
          </p>
          <Link
            to="/lab/engine-basics"
            className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-xs font-bold text-cyan-200"
          >
            Open the 2D lab
          </Link>
        </div>
      );
    }
    return this.props.children;
  }
}

export interface WorkshopPageProps {
  /** Test-only hook so unit tests do not need a real WebGL context. */
  forceWebGL?: boolean;
}

function InspectionTextList({
  items,
  testId,
}: {
  items: string[];
  testId: string;
}): React.ReactElement {
  return (
    <ul data-testid={testId} className="list-disc space-y-0.5 pl-4 text-[10px] leading-relaxed text-slate-400">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

export function WorkshopPage({ forceWebGL }: WorkshopPageProps): React.ReactElement {
  const { t, i18n } = useTranslation();
  const langCode = (['en', 'am', 'om', 'sid'].includes(i18n.language) ? i18n.language : 'en') as
    | 'en'
    | 'am'
    | 'om'
    | 'sid';
  const { user } = useAuth();
  const [webglAvailable] = useState(() => forceWebGL ?? isWebGLAvailable());

  const [mode, setMode] = useState<WorkshopMode>('explore');
  const [activeSystem, setActiveSystem] = useState<WorkshopSystemId>('electrical');
  const [selectedPart, setSelectedPart] = useState<WorkshopPartId | null>('battery');
  const [inspectionLanguage, setInspectionLanguage] = useState<'en' | 'am'>(
    langCode === 'am' ? 'am' : 'en',
  );
  const [cameraView, setCameraView] = useState<CameraView>('engine');
  const [labelMode, setLabelMode] = useState<LabelMode>('all');
  const [labelSystem, setLabelSystem] = useState<WorkshopSystemId | 'all'>('all');
  const [openHood, setOpenHood] = useState(true);
  const [openDoors, setOpenDoors] = useState(false);
  const [openTrunk, setOpenTrunk] = useState(false);
  const [xray, setXray] = useState(false);
  const [exploded, setExploded] = useState(false);
  const [hiddenParts, setHiddenParts] = useState<Set<WorkshopPartId>>(() => new Set());
  const [resetCameraTrigger, setResetCameraTrigger] = useState(0);
  const [focusCameraTrigger, setFocusCameraTrigger] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const centerPanelRef = useRef<HTMLElement | null>(null);
  const fallbackFullscreenRef = useRef(false);
  const [removedEngineParts, setRemovedEngineParts] = useState<Set<WorkshopPartId>>(
    () => new Set(),
  );

  const [scenarioKey, setScenarioKey] = useState<ScenarioKey>('healthy');
  const [keyState, setKeyState] = useState<KeyState>('off');
  const [startFeedback, setStartFeedback] = useState<StartAttempt | null>(null);
  const [scanResult, setScanResult] = useState<string[] | null>(null);
  const [scanMessage, setScanMessage] = useState<{
    tone: 'ok' | 'error' | 'info';
    en: string;
    am: string;
  } | null>(null);
  const [vitzFault, setVitzFault] = useState<VitzFaultId>('healthy');
  const [throttlePct, setThrottlePct] = useState(0);
  const [simSeconds, setSimSeconds] = useState(120);
  const [storedCodes, setStoredCodes] = useState<string[]>([]);
  const [headlightsOn, setHeadlightsOn] = useState(false);
  const [hazardOn, setHazardOn] = useState(false);
  const [sceneMode, setSceneMode] = useState<SceneViewMode>('normal');
  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [diagnosticFreezeFrame, setDiagnosticFreezeFrame] = useState<DiagnosticFreezeFrame | null>(
    null,
  );
  const [dashboardBulbCheck, setDashboardBulbCheck] = useState(true);
  const [shutdownActive, setShutdownActive] = useState(false);
  const previousKeyStateRef = useRef<KeyState>('off');

  const [meterMode, setMeterMode] = useState<MeterMode>('dc_voltage');
  const [activeProbe, setActiveProbe] = useState<'red' | 'black' | null>(null);
  const [redProbe, setRedProbe] = useState<WorkshopPartId | null>('batteryPositive');
  const [blackProbe, setBlackProbe] = useState<WorkshopPartId | null>('batteryNegative');
  const [probeMessage, setProbeMessage] = useState<string | null>(null);

  const [selectedTool, setSelectedTool] = useState<WorkshopToolId | null>(null);
  const trainingActiveTaskId = useTrainingStore((state) => state.activeTaskId);
  const trainingAttempts = useTrainingStore((state) => state.attempts);
  const trainingTask = getTrainingTask(trainingActiveTaskId);
  const trainingAttempt = trainingTask ? trainingAttempts[trainingTask.id] : undefined;
  const [oilState, setOilState] = useState<OilChangeState>(
    () => loadOilChangeState() ?? createOilChangeState(),
  );
  const [inspectionState, setInspectionState] = useState(() => createInspectionState());
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const oilViewStepRef = useRef<string | null>(null);
  const savedOilRef = useRef(oilState.completed);
  const savedInspectionRef = useRef(false);

  const simulationNote = t('lab.simulation_notice', {
    defaultValue:
      'Educational simulation only. These values are not real vehicle measurements or OBD-II data.',
  });

  const scenario = useMemo(() => getScenario(scenarioKey), [scenarioKey]);
  const battery = useMemo(() => batteryVoltage(scenario, keyState), [scenario, keyState]);
  const warningOn = useMemo(
    () => shouldShowBatteryWarning(scenario, keyState, battery),
    [scenario, keyState, battery],
  );
  const vitzTelemetry = useMemo(
    () =>
      computeVitzTelemetry({
        engineOn: keyState === 'running',
        throttlePct,
        fault: vitzFault,
        secondsSinceStart: simSeconds,
      }),
    [keyState, throttlePct, vitzFault, simSeconds],
  );
  const vitzFaultName = vitzFaultLabel(vitzFault, langCode === 'am' ? 'am' : 'en');
  const vitzDashboardKeyState: DashboardKeyState =
    keyState === 'off' && shutdownActive
      ? 'shutdown'
      : keyState === 'acc'
        ? 'ignition_on'
        : keyState === 'running' && vitzTelemetry.rpm <= 0
          ? 'stalled'
          : keyState;
  const vitzDashboardState = useMemo(
    () =>
      computeDashboardState({
        config: VITZ_DASHBOARD_CONFIG,
        keyState: vitzDashboardKeyState,
        rpm: vitzTelemetry.rpm,
        throttlePct,
        coolantC: vitzTelemetry.coolantC,
        batteryV: vitzTelemetry.batteryV,
        fuelPct: 62,
        batteryWarning:
          vitzFault === 'weak_battery' ||
          vitzFault === 'main_fuse_blown' ||
          vitzFault === 'loose_ground' ||
          vitzFault === 'alternator_overcharge',
        checkEngine: vitzFault !== 'healthy' && keyState !== 'off',
        coolantWarning: vitzFault === 'stuck_thermostat',
        bulbCheck: dashboardBulbCheck,
        faultLabel: vitzFault === 'healthy' ? undefined : vitzFaultName,
      }),
    [
      vitzDashboardKeyState,
      vitzTelemetry.rpm,
      vitzTelemetry.coolantC,
      vitzTelemetry.batteryV,
      throttlePct,
      vitzFault,
      keyState,
      dashboardBulbCheck,
      vitzFaultName,
    ],
  );
  const vitzAudioKeyState = vitzDashboardState.keyState === 'shutdown' ? 'off' : vitzDashboardState.keyState;
  const vitzAudio = useVitzAudio({
    keyState: vitzAudioKeyState,
    rpm: vitzTelemetry.rpm,
    throttlePct,
    faultActive: vitzFault !== 'healthy',
    misfire: vitzTelemetry.misfire,
  });
  const diagnosticsActive = mode === 'diagnostics';
  const displayBatteryV = diagnosticsActive ? vitzTelemetry.batteryV : battery;
  const displayBatteryWarning = diagnosticsActive
    ? vitzTelemetry.warningLights.includes('battery') ||
      vitzTelemetry.warningLights.includes('check_engine') ||
      vitzTelemetry.warningLights.includes('coolant_temp')
    : warningOn;
  const sceneWarningOn = diagnosticsActive ? vitzTelemetry.warningLights.length > 0 : warningOn;
  const sceneElectrical = useMemo(
    () =>
      computeElectricalSnapshot({
        keyState,
        fault: diagnosticsActive ? vitzFault : 'healthy',
        throttlePct,
        rpm: diagnosticsActive ? vitzTelemetry.rpm : 0,
      }),
    [keyState, diagnosticsActive, vitzFault, throttlePct, vitzTelemetry.rpm],
  );
  const oilDraining =
    mode === 'oil' && !oilState.completed && OIL_CHANGE_STEPS[oilState.stepIndex]?.id === 'drain-oil';
  // Warning-lamp self-check runs briefly when the simulated key moves to ACC/ON.
  useEffect(() => {
    if (keyState !== 'acc') return;
    setDashboardBulbCheck(true);
    const timer = window.setTimeout(() => setDashboardBulbCheck(false), 1600);
    return () => window.clearTimeout(timer);
  }, [keyState]);

  // Holding the starter briefly gives a visible/audible cranking phase for the Vitz.
  useEffect(() => {
    if (keyState !== 'cranking') return;
    const outcome = startFeedback?.outcome;
    const timer = window.setTimeout(() => {
      setKeyState(outcome === 'started' || outcome === 'started_with_warning' ? 'running' : 'off');
    }, 850);
    return () => window.clearTimeout(timer);
  }, [keyState, startFeedback]);

  // Show a brief SHUTDOWN state after the running engine is keyed OFF.
  useEffect(() => {
    const previous = previousKeyStateRef.current;
    previousKeyStateRef.current = keyState;
    if (keyState === 'off' && (previous === 'running' || previous === 'cranking')) {
      setShutdownActive(true);
      const timer = window.setTimeout(() => setShutdownActive(false), 1800);
      return () => window.clearTimeout(timer);
    }
    if (keyState !== 'off') setShutdownActive(false);
    return undefined;
  }, [keyState]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'h' && event.key !== 'H') return;
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      setHudCollapsed((value) => !value);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  const clearBlockReason = clearObdBlockedReason({
    keyState,
    activeFault: vitzFault,
    hasScanned: scanResult !== null,
    storedCodes,
  });
  const showOilText = (en: string, am: string): string =>
    inspectionLanguage === 'am' ? am : en;
  const meter = useMemo(
    () =>
      measureMeter({
        mode: meterMode,
        scenario,
        keyState,
        redPart: redProbe,
        blackPart: blackProbe,
        noise: true,
      }),
    [meterMode, scenario, keyState, redProbe, blackProbe],
  );

  const selectedPartInfo = useMemo(() => getWorkshopPart(selectedPart), [selectedPart]);
  const selectedInspection = useMemo(
    () => getComponentInspection(selectedPart),
    [selectedPart],
  );
  const anatomyForSelected = useMemo(
    () =>
      ANATOMY_GROUPS.flatMap((group) => group.entries).find(
        (entry) => entry.partId === selectedPart,
      ),
    [selectedPart],
  );
  const selectedToolInfo = useMemo(() => getTool(selectedTool), [selectedTool]);
  const currentOilStep = OIL_CHANGE_STEPS[oilState.stepIndex];
  const currentInspectionTarget = INSPECTION_TARGETS[inspectionState.targetIndex];
  const systemParts = useMemo(() => partsForSystem(activeSystem), [activeSystem]);
  const taskTargetPart: WorkshopPartId | null =
    mode === 'oil' && !oilState.completed
      ? currentOilStep?.part ?? null
      : mode === 'inspect' && !inspectionState.completed
        ? currentInspectionTarget?.part ?? null
        : mode === 'training' && trainingTask && trainingAttempt && !trainingAttempt.completed
          ? (trainingTask.steps[trainingAttempt.stepIndex]?.targetPart as WorkshopPartId | undefined) ?? null
          : null;

  // Keep the current task target visible so a visibility toggle can never make
  // a required component impossible to click.
  useEffect(() => {
    if (!taskTargetPart) return;
    setHiddenParts((previous) =>
      previous.has(taskTargetPart) ? toggleHiddenPart(previous, taskTargetPart) : previous,
    );
  }, [taskTargetPart]);

  // In training mode, follow the current step's system so its part is in the
  // accessible left-hand list as well as the 3D scene.
  useEffect(() => {
    if (mode !== 'training' || !trainingTask || !trainingAttempt) return;
    const target = trainingTask.steps[trainingAttempt.stepIndex]?.targetPart;
    const part = target ? getWorkshopPart(target as WorkshopPartId) : null;
    if (part) setActiveSystem(part.system);
    if (target) {
      setSelectedPart(target as WorkshopPartId);
      setFocusCameraTrigger((value) => value + 1);
    }
  }, [mode, trainingTask, trainingAttempt?.stepIndex]);

  useEffect(() => {
    setInspectionLanguage(langCode === 'am' ? 'am' : 'en');
  }, [langCode]);

  useEffect(() => {
    saveOilChangeState(oilState);
  }, [oilState]);

  // Guide the camera to the area relevant to the current oil-change step.
  // Only runs when the step changes so the student remains free to orbit.
  useEffect(() => {
    if (mode !== 'oil') return;
    if (oilState.completed) {
      if (oilViewStepRef.current === 'completed') return;
      oilViewStepRef.current = 'completed';
      setCameraView('engine');
      setOpenHood(true);
      setXray(false);
      setActiveSystem('engine');
      return;
    }
    const currentId = OIL_CHANGE_STEPS[oilState.stepIndex]?.id ?? null;
    if (!currentId || oilViewStepRef.current === currentId) return;
    oilViewStepRef.current = currentId;
    if (currentId === 'inspect') {
      setCameraView('engine');
      setOpenHood(false);
      setXray(false);
      setActiveSystem('engine');
    } else if (
      currentId === 'lift' ||
      currentId === 'stands' ||
      currentId === 'lower'
    ) {
      setCameraView('underbody');
      setXray(true);
      setOpenHood(false);
      setActiveSystem('underbody');
    } else if (
      currentId === 'drain-pan' ||
      currentId === 'remove-drain-plug' ||
      currentId === 'drain-oil' ||
      currentId === 'refit-drain-plug'
    ) {
      setCameraView('underbody');
      setXray(true);
      setOpenHood(false);
      setActiveSystem('lubrication');
    } else if (
      currentId === 'remove-filter' ||
      currentId === 'install-filter' ||
      currentId === 'fill' ||
      currentId === 'dipstick'
    ) {
      setCameraView('engine');
      setOpenHood(true);
      setXray(false);
      setActiveSystem('lubrication');
    } else if (currentId === 'start') {
      setCameraView('interior');
      setOpenHood(true);
      setXray(false);
      setActiveSystem('engine');
    }
  }, [mode, oilState.stepIndex, oilState.completed]);

  // Sync fullscreen state when the user exits with Esc or the browser refuses
  // a transition. Native fullscreen and the CSS fallback share one flag.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncFullscreen = (): void => {
      const native =
        centerPanelRef.current !== null &&
        document.fullscreenElement === centerPanelRef.current;
      setIsFullscreen(native || fallbackFullscreenRef.current);
    };
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('fullscreenerror', syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('fullscreenerror', syncFullscreen);
    };
  }, []);

  useEffect(() => {
    if (!isFullscreen || !fallbackFullscreenRef.current || typeof window === 'undefined') {
      return;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      fallbackFullscreenRef.current = false;
      setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const previousOverflow = document.body.style.overflow;
    if (isFullscreen) document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isFullscreen]);

  const togglePartVisibility = useCallback(
    (partId: WorkshopPartId): void => {
      if (partId === taskTargetPart) return;
      setHiddenParts((previous) => toggleHiddenPart(previous, partId));
    },
    [taskTargetPart],
  );

  const showAllParts = useCallback((): void => {
    setHiddenParts(new Set());
  }, []);

  const isolatePart = useCallback(
    (partId: WorkshopPartId): void => {
      const keep = new Set<WorkshopPartId>([partId]);
      if (taskTargetPart) keep.add(taskTargetPart);
      setHiddenParts(new Set(WORKSHOP_PARTS.map((part) => part.id).filter((id) => !keep.has(id))));
    },
    [taskTargetPart],
  );

  const handlePartListKeyDown = useCallback((event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[data-part-nav]'));
    if (buttons.length === 0) return;
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (current < 0) return;
    event.preventDefault();
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? buttons.length - 1
          : event.key === 'ArrowDown'
            ? Math.min(buttons.length - 1, current + 1)
            : Math.max(0, current - 1);
    buttons[next]?.focus();
  }, []);

  const saveAttempt = useCallback(
    async (exerciseId: string, score: number, mistakes: number, startedAt: number): Promise<void> => {
      if (!user?.$id) {
        setSaveMessage('Sign in to save this attempt to your account.');
        return;
      }
      try {
        const result = await labService.saveLabAttempt({
          userId: user.$id,
          moduleId: 'engine-basics',
          exerciseId,
          score,
          durationSec: Math.max(1, Math.round((Date.now() - startedAt) / 1000)),
          mistakes,
          passed: score >= 75,
          completedAt: new Date().toISOString(),
        });
        setSaveMessage(
          result.savedRemotely
            ? 'Attempt saved to your account.'
            : 'Attempt saved on this device. Online sync is still needed.',
        );
      } catch (error) {
        console.error('Could not save workshop attempt:', error);
        setSaveMessage('The attempt could not be saved. Please try again later.');
      }
    },
    [user],
  );

  useEffect(() => {
    if (!oilState.completed) return;
    setKeyState('running');
    if (savedOilRef.current) return;
    savedOilRef.current = true;
    void saveAttempt(
      'workshop-oil-change',
      oilChangeScore(oilState),
      oilState.mistakes,
      oilState.startedAt,
    );
  }, [oilState, saveAttempt]);

  useEffect(() => {
    if (!inspectionState.completed || savedInspectionRef.current) return;
    savedInspectionRef.current = true;
    void saveAttempt(
      'workshop-engine-inspection',
      inspectionScore(inspectionState),
      inspectionState.mistakes,
      inspectionState.startedAt,
    );
  }, [inspectionState, saveAttempt]);

  const toggleEnginePart = useCallback((partId: WorkshopPartId): void => {
    setRemovedEngineParts((prev) => {
      const next = new Set(prev);
      if (next.has(partId)) next.delete(partId);
      else next.add(partId);
      return next;
    });
  }, []);

  const changeMode = useCallback((next: WorkshopMode): void => {
    setMode(next);
    if (next === 'oil') {
      oilViewStepRef.current = null;
      setCameraView('engine');
      setXray(false);
      setOpenHood(false);
      setActiveSystem('engine');
    } else if (next === 'inspect' || next === 'multimeter') {
      setCameraView('engine');
      setOpenHood(true);
      setXray(false);
      setActiveSystem('electrical');
    } else if (next === 'electrical') {
      setCameraView('engine');
      setOpenHood(true);
      setXray(false);
      setActiveSystem('electrical');
    } else if (next === 'training') {
      const definition = getTrainingTask(useTrainingStore.getState().activeTaskId);
      setCameraView(definition?.cameraView ?? 'engine');
      setOpenHood(true);
      setXray(false);
      setActiveSystem('engine');
    } else if (next === 'diagnostics') {
      setCameraView('interior');
      setOpenHood(false);
      setXray(false);
    } else if (next === 'dashboard' || next === 'oscilloscope' || next === 'sensors') {
      setCameraView('engine');
      setOpenHood(true);
      setXray(false);
      if (next === 'sensors') setActiveSystem('engine');
    } else if (next === 'guided') {
      setCameraView('engine');
      setOpenHood(true);
      setXray(false);
      setActiveSystem('electrical');
    } else {
      setCameraView('exterior');
      setXray(false);
      setOpenHood(false);
    }
  }, []);

  const handleSelectPart = useCallback(
    (partId: WorkshopPartId, source: 'scene' | 'list' = 'scene'): void => {
      setSelectedPart(partId);
      const part = getWorkshopPart(partId);
      if (part) setActiveSystem(part.system);
      if (source === 'list') return;

      if (mode === 'multimeter' && activeProbe) {
        if (!nodeForPart(partId)) {
          setProbeMessage(
            'That component is not an electrical test point. Choose a battery, starter or alternator terminal.',
          );
          return;
        }
        if (activeProbe === 'red') setRedProbe(partId);
        else setBlackProbe(partId);
        setActiveProbe(null);
        setProbeMessage(null);
        return;
      }

      if (mode === 'oil') {
        if (!selectedTool) {
          setOilState((prev) => ({
            ...prev,
            feedback: {
              type: 'info',
              message: 'Select a tool from the bottom tray first.',
              messageAm: 'መጀመሪያ ከታችኛው የመሳሪያ ትሪ ውስጥ መሳሪያ ይምረጡ።',
            },
          }));
          return;
        }
        setOilState((prev) => attemptOilChangeAction(prev, selectedTool, partId));
        return;
      }

      if (mode === 'training' && trainingTask) {
        if (!selectedTool) return;
        useTrainingStore.getState().act(trainingTask.id, selectedTool, partId);
        return;
      }

      if (mode === 'inspect') {
        setInspectionState((prev) => inspectPart(prev, partId));
      }
    },
    [mode, activeProbe, selectedTool, trainingTask],
  );

  const handleToolSelect = (toolId: WorkshopToolId): void => {
    if (mode === 'training') {
      const tool = getTool(toolId);
      if (!tool || !tool.implemented) return;
      setSelectedTool(toolId);
      return;
    }
    if (toolId === 'multimeter') {
      changeMode('multimeter');
      return;
    }
    if (toolId === 'obdScanner') {
      changeMode('diagnostics');
      return;
    }

    const tool = getTool(toolId);
    if (!tool || !tool.implemented) return;
    setSelectedTool(toolId);
    if (mode !== 'oil') changeMode('oil');
  };

  const placeProbe = (color: 'red' | 'black'): void => {
    setActiveProbe(color);
    setProbeMessage('Click an electrical test point in the 3D vehicle, or use a test-point button below.');
  };

  const assignProbe = (color: 'red' | 'black', partId: WorkshopPartId): void => {
    if (color === 'red') setRedProbe(partId);
    else setBlackProbe(partId);
    setActiveProbe(null);
    setProbeMessage(null);
  };

  const clearProbes = (): void => {
    setRedProbe(null);
    setBlackProbe(null);
    setActiveProbe(null);
    setProbeMessage(null);
  };

  const armMultimeterAtTestPoint = (partId: WorkshopPartId): void => {
    if (!nodeForPart(partId)) {
      setProbeMessage('This component is not an electrical test point.');
      return;
    }

    setSelectedPart(partId);
    changeMode('multimeter');
    setRedProbe(partId);
    setActiveProbe('black');
    setProbeMessage(
      'Red probe connected to this test point. Choose the black probe test point to complete the measurement.',
    );
  };

  const resetOil = (): void => {
    clearOilChangeState();
    oilViewStepRef.current = null;
    setOilState(createOilChangeState());
    setSelectedTool(null);
    setSaveMessage(null);
    setCameraView('engine');
    setOpenHood(false);
    setXray(false);
    setActiveSystem('engine');
    if (keyState === 'running') {
      setKeyState('off');
      setStartFeedback(null);
    }
    savedOilRef.current = false;
  };

  const resetInspection = (): void => {
    setInspectionState(createInspectionState());
    setSaveMessage(null);
    savedInspectionRef.current = false;
  };

  const handleScenarioChange = (event: React.ChangeEvent<HTMLSelectElement>): void => {
    setScenarioKey(event.target.value as ScenarioKey);
    setScanResult(null);
    setScanMessage(null);
  };

  const handleVitzFaultChange = (event: React.ChangeEvent<HTMLSelectElement>): void => {
    const next = event.target.value as VitzFaultId;
    setVitzFault(next);
    setStartFeedback(null);
    if (next === 'healthy') {
      setDiagnosticFreezeFrame(null);
    } else {
      // Capture a freeze-frame-style snapshot when the simulated fault is selected.
      const nextTelemetry = computeVitzTelemetry({
        engineOn: keyState === 'running',
        throttlePct,
        fault: next,
        secondsSinceStart: simSeconds,
      });
      const nextKeyState: DashboardKeyState =
        keyState === 'acc'
          ? 'ignition_on'
          : keyState === 'running' && nextTelemetry.rpm <= 0
            ? 'stalled'
            : keyState;
      const nextDashboard = computeDashboardState({
        config: VITZ_DASHBOARD_CONFIG,
        keyState: nextKeyState,
        rpm: nextTelemetry.rpm,
        throttlePct,
        coolantC: nextTelemetry.coolantC,
        batteryV: nextTelemetry.batteryV,
        fuelPct: 62,
      });
      setDiagnosticFreezeFrame(
        createFreezeFrame({
          keyStateLabel: nextDashboard.engineStateLabel,
          rpm: nextTelemetry.rpm,
          coolantC: nextTelemetry.coolantC,
          batteryV: nextTelemetry.batteryV,
          throttlePct,
          faultLabel: vitzFaultLabel(next, 'en'),
        }),
      );
    }
    const definition = VITZ_FAULTS[next];
    if (definition?.dtc) {
      setStoredCodes((previous) => addStoredFaultCode(previous, next));
    }
    if (next === 'weak_battery') {
      setScenarioKey('weakBattery');
    } else if (scenarioKey === 'weakBattery' || scenarioKey === 'healthy') {
      setScenarioKey('healthy');
    }
    setScanResult(null);
    setScanMessage(null);
  };

  const runScan = (): void => {
    const result = scanSimulatedObd(keyState, storedCodes);
    if (result.ok) {
      setScanResult(result.codes);
    } else {
      setScanResult(null);
    }
    setScanMessage({
      tone: result.ok ? (result.codes.length > 0 ? 'info' : 'ok') : 'error',
      en: result.message,
      am: result.messageAm,
    });
  };

  const clearDtcs = (): void => {
    const result = clearSimulatedObdCodes({
      keyState,
      activeFault: vitzFault,
      hasScanned: scanResult !== null,
      storedCodes,
    });
    setScanMessage({
      tone: result.cleared ? 'ok' : 'error',
      en: result.message,
      am: result.messageAm,
    });
    if (result.cleared) {
      setStoredCodes(result.remainingCodes);
      setScanResult([]);
    }
  };

  const focusVitzPart = (partId: WorkshopPartId): void => {
    handleSelectPart(partId, 'list');
    setOpenHood(true);
    setCameraView('engine');
    setXray(false);
    setFocusCameraTrigger((value) => value + 1);
  };

  const showVitzHarnessForSensor = (): void => {
    handleSelectPart('mainHarness', 'list');
    setSceneMode('wire');
    setXray(false);
    setOpenHood(true);
    setCameraView('engine');
    setFocusCameraTrigger((value) => value + 1);
  };

  const handleVitzKeySelect = (state: KeyState): void => {
    if (state === 'cranking') {
      const attempt = attemptEngineStart(scenario);
      setStartFeedback(attempt);
      setKeyState('cranking');
      return;
    }
    setStartFeedback(null);
    setKeyState(state);
  };

  const clearDiagnosticSystemFault = (): void => {
    setVitzFault('healthy');
    setStartFeedback(null);
    setDiagnosticFreezeFrame(null);
    setStoredCodes([]);
    setScanResult(null);
    setScanMessage({
      tone: 'ok',
      en: 'Simulated diagnostic fault and DTCs cleared in the workshop simulation only — no vehicle ECU was modified.',
      am: 'የተመሰለ የምርመራ ብልሽት እና ኮዶች በሥልጠናው ማስመሰያ ውስጥ ብቻ ተሰርዘዋል።',
    });
  };

  const renderLeftPanel = (): React.ReactNode => (
    <aside className="order-2 flex min-h-0 flex-col gap-3 overflow-y-auto rounded-2xl border border-white/10 bg-[#0b1520] p-3 xl:order-1 xl:h-full">
      <div>
        <h2 className="text-xs font-bold uppercase tracking-widest text-slate-400">
          Vehicle systems
        </h2>
        <p className="mt-1 text-[10px] text-slate-500">Select a system, then a component.</p>
      </div>

      <div className="grid grid-cols-2 gap-1">
        {SYSTEMS.map((system) => (
          <button
            key={system.id}
            type="button"
            onClick={() => setActiveSystem(system.id)}
            className={`rounded-lg border px-2 py-2 text-left text-[10px] font-semibold leading-tight transition-colors ${
              activeSystem === system.id
                ? 'border-cyan-400/50 bg-cyan-400/10 text-cyan-100'
                : 'border-white/5 bg-white/[0.03] text-slate-400 hover:bg-white/5'
            }`}
          >
            <span className="flex items-center justify-between gap-1">
              {system.label}
              {system.informationOnly && (
                <Info className="h-3 w-3 shrink-0 text-slate-500" />
              )}
            </span>
          </button>
        ))}
      </div>

      <div className="rounded-lg border border-white/5 bg-white/[0.02] p-2">
        <p className="text-[10px] leading-relaxed text-slate-400">
          {SYSTEMS.find((system) => system.id === activeSystem)?.summary}
        </p>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
            Components
          </h3>
          {hiddenParts.size > 0 && (
            <button
              type="button"
              onClick={showAllParts}
              className="rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 text-[9px] font-bold text-cyan-200 hover:bg-cyan-400/15"
            >
              Show all ({hiddenParts.size})
            </button>
          )}
        </div>
        <div className="space-y-1" onKeyDown={handlePartListKeyDown}>
          {systemParts.map((part) => {
            const isHidden = hiddenParts.has(part.id);
            const isTaskTarget = part.id === taskTargetPart;
            return (
              <div
                key={part.id}
                className={`flex items-stretch gap-1 rounded-lg border transition-colors ${
                  selectedPart === part.id
                    ? 'border-cyan-400/50 bg-cyan-400/10'
                    : 'border-white/5 bg-white/[0.02]'
                }`}
              >
                <button
                  type="button"
                  data-part-nav
                  onClick={() => handleSelectPart(part.id, mode === 'training' ? 'scene' : 'list')}
                  className="min-w-0 flex-1 px-2 py-2 text-left hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400"
                >
                  <span className={`flex items-start gap-1.5 ${isHidden ? 'opacity-50' : ''}`}>
                    {part.testPoint ? (
                      <Zap className="mt-0.5 h-3 w-3 shrink-0 text-cyan-400" />
                    ) : (
                      <CircleDot className="mt-0.5 h-3 w-3 shrink-0 text-slate-600" />
                    )}
                    <span className="min-w-0">
                      <span className="block text-[11px] font-semibold leading-tight text-slate-200">
                        {part.label}
                      </span>
                      {part.informationOnly && (
                        <span className="mt-0.5 block text-[9px] uppercase tracking-wide text-slate-500">
                          Information only
                        </span>
                      )}
                      {isHidden && (
                        <span className="mt-0.5 block text-[9px] font-bold uppercase tracking-wide text-amber-300">
                          Hidden in 3D
                        </span>
                      )}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => togglePartVisibility(part.id)}
                  disabled={isTaskTarget}
                  aria-label={isHidden ? `Show ${part.label}` : `Hide ${part.label}`}
                  aria-pressed={isHidden}
                  title={
                    isTaskTarget
                      ? 'Task target stays visible'
                      : isHidden
                        ? 'Show component'
                        : 'Hide component'
                  }
                  className={`flex w-8 shrink-0 items-center justify-center rounded-r-lg border-l border-white/5 text-slate-400 transition-colors ${
                    isHidden
                      ? 'bg-amber-400/10 text-amber-300'
                      : 'hover:bg-white/5 hover:text-slate-100'
                  } disabled:cursor-not-allowed disabled:opacity-30`}
                >
                  {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">
          Body controls
        </h3>
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => setOpenHood((value) => !value)}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-2 text-[10px] font-semibold text-slate-300 hover:bg-white/10"
          >
            {openHood ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            {openHood ? 'Close hood' : 'Open hood'}
          </button>
          <button
            type="button"
            onClick={() => setOpenDoors((value) => !value)}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-2 text-[10px] font-semibold text-slate-300 hover:bg-white/10"
          >
            {openDoors ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            {openDoors ? 'Close doors' : 'Open doors'}
          </button>
          <button
            type="button"
            onClick={() => setOpenTrunk((value) => !value)}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-2 text-[10px] font-semibold text-slate-300 hover:bg-white/10"
          >
            {openTrunk ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            {openTrunk ? 'Close trunk' : 'Open trunk'}
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !xray;
              setXray(next);
              setSceneMode(next ? 'ghost' : 'normal');
            }}
            className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[10px] font-semibold ${
              xray
                ? 'border-cyan-400/40 bg-cyan-400/10 text-cyan-200'
                : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <Eye className="h-3 w-3" /> {xray ? 'Solid body' : 'X-ray body'}
          </button>
          <button
            type="button"
            aria-pressed={headlightsOn}
            onClick={() => setHeadlightsOn((value) => !value)}
            className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[10px] font-semibold ${
              headlightsOn
                ? 'border-amber-400/40 bg-amber-400/10 text-amber-200'
                : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            {headlightsOn ? 'Lights on' : 'Lights off'}
          </button>
          <button
            type="button"
            aria-pressed={hazardOn}
            onClick={() => setHazardOn((value) => !value)}
            className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[10px] font-semibold ${
              hazardOn
                ? 'border-amber-400/40 bg-amber-400/10 text-amber-200'
                : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            {hazardOn ? 'Hazards on' : 'Hazards off'}
          </button>
        </div>
      </div>
    </aside>
  );
  const renderCenterPanel = (): React.ReactNode => {
    const toggleFullscreen = async (): Promise<void> => {
      if (typeof document === 'undefined') return;
      const result = await toggleWorkshopFullscreen(
        centerPanelRef.current,
        document,
        fallbackFullscreenRef.current,
      );
      fallbackFullscreenRef.current = result.mode === 'fallback' && result.active;
      setIsFullscreen(result.active);
    };

    return (
      <section
        ref={centerPanelRef}
        data-testid="workshop-center-panel"
        data-fullscreen={isFullscreen ? 'true' : 'false'}
        className={`relative order-1 overflow-hidden rounded-2xl border border-white/10 bg-[#050a10] xl:order-2 ${
          isFullscreen
            ? 'fixed inset-0 z-50 h-screen w-screen rounded-none'
            : 'h-[58vh] min-h-[360px] xl:h-full xl:min-h-[420px]'
        }`}
      >
        <SceneErrorBoundary>
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading 3D workshop…
              </div>
            }
          >
            <WorkshopScene
              selectedPart={selectedPart}
              taskTargetPart={taskTargetPart}
              redProbe={redProbe}
              blackProbe={blackProbe}
              openHood={openHood}
              openDoors={openDoors}
              openTrunk={openTrunk}
              xray={xray}
              sceneMode={sceneMode}
              cameraView={cameraView}
              warningOn={sceneWarningOn}
              keyState={keyState}
              vitzFault={diagnosticsActive ? vitzFault : 'healthy'}
              throttlePct={throttlePct}
              coolantC={diagnosticsActive ? vitzTelemetry.coolantC : 88}
              fanSpeedPct={
                diagnosticsActive ? vitzTelemetry.fanSpeedPct : keyState === 'running' ? 40 : 0
              }
              oilDraining={oilDraining}
              engineRunning={keyState === 'running'}
              headlightsOn={headlightsOn}
              hazardOn={hazardOn}
              removedParts={removedEngineParts}
              exploded={exploded}
              hiddenParts={hiddenParts}
              resetCameraTrigger={resetCameraTrigger}
              focusCameraTrigger={focusCameraTrigger}
              labelMode={labelMode}
              labelSystem={labelSystem}
              onSelectPart={(part) => handleSelectPart(part, 'scene')}
            />
          </Suspense>
        </SceneErrorBoundary>

        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2 sm:p-3">
          <div className="pointer-events-auto rounded-xl border border-white/10 bg-black/60 p-2 backdrop-blur sm:p-3">
            <div className="flex items-center gap-1.5 text-[8px] font-bold uppercase tracking-widest text-slate-400 sm:text-[9px]">
              <BatteryCharging className="h-3.5 w-3.5 text-cyan-400" /> Battery voltage
            </div>
            <div
              className={`mt-1 font-mono text-xl font-bold sm:text-2xl ${
                displayBatteryWarning ? 'text-amber-300' : 'text-cyan-300'
              }`}
            >
              {displayBatteryV.toFixed(2)} <span className="text-sm">V</span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[8px] text-slate-400 sm:text-[9px]">
              <span className="rounded bg-white/10 px-1.5 py-0.5 font-bold text-slate-200">
                {KEY_STATE_LABELS[keyState]}
              </span>
              <span>{diagnosticsActive ? vitzFaultName : SCENARIO_LABELS[scenarioKey]}</span>
            </div>
          </div>

          <div className="pointer-events-auto max-w-[52%] rounded-xl border border-white/10 bg-black/60 p-2 text-right backdrop-blur sm:max-w-[48%] sm:p-3">
            <div className="text-[8px] font-bold uppercase tracking-widest text-slate-500 sm:text-[9px]">
              Selected component
            </div>
            <div className="mt-0.5 text-[10px] font-bold text-white sm:text-xs">
              {selectedPartInfo?.label ?? 'None'}
            </div>
            {selectedPartInfo?.testPoint && (
              <div className="mt-1 text-[8px] font-bold text-cyan-300 sm:text-[9px]">
                Test point · {selectedPartInfo.electricalNode}
              </div>
            )}
            {taskTargetPart && (
              <div className="mt-1 inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[8px] font-bold uppercase text-amber-200 sm:text-[9px]">
                <CircleDot className="h-2.5 w-2.5" /> Task target
              </div>
            )}
          </div>
        </div>

        {displayBatteryWarning && (
          <div className="pointer-events-none absolute left-2 top-[104px] inline-flex items-center gap-1 rounded-full border border-red-400/30 bg-red-500/15 px-2 py-1 text-[8px] font-bold uppercase tracking-wide text-red-200 sm:left-3 sm:top-[118px] sm:text-[9px]">
            <AlertTriangle className="h-3 w-3" /> Warning · check simulated vehicle
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-2 bg-gradient-to-t from-black/80 to-transparent p-2 pt-10 sm:p-3">
          <div
            data-testid="active-mode-indicators"
            className="pointer-events-auto flex flex-wrap items-center gap-1"
          >
            <span className="rounded-full border border-cyan-400/30 bg-black/50 px-2 py-0.5 text-[8px] font-bold uppercase tracking-wide text-cyan-200 sm:text-[9px]">
              View: {CAMERA_VIEW_LABELS[cameraView]}
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[8px] font-bold uppercase tracking-wide sm:text-[9px] ${
                xray
                  ? 'border-cyan-400/40 bg-cyan-400/15 text-cyan-200'
                  : 'border-white/10 bg-black/50 text-slate-400'
              }`}
            >
              {xray ? 'X-ray ON' : 'X-ray off'}
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[8px] font-bold uppercase tracking-wide sm:text-[9px] ${
                exploded
                  ? 'border-amber-400/40 bg-amber-400/15 text-amber-200'
                  : 'border-white/10 bg-black/50 text-slate-400'
              }`}
            >
              {exploded ? 'Exploded ON' : 'Exploded off'}
            </span>
            {hiddenParts.size > 0 && (
              <span className="rounded-full border border-amber-400/40 bg-amber-400/15 px-2 py-0.5 text-[8px] font-bold uppercase tracking-wide text-amber-200 sm:text-[9px]">
                {hiddenParts.size} hidden
              </span>
            )}
            <span
              className={`rounded-full border px-2 py-0.5 text-[8px] font-bold uppercase tracking-wide sm:text-[9px] ${
                isFullscreen
                  ? 'border-emerald-400/40 bg-emerald-400/15 text-emerald-200'
                  : 'border-white/10 bg-black/50 text-slate-400'
              }`}
            >
              {isFullscreen ? 'Full screen ON' : 'Full screen off'}
            </span>
            <button
              type="button"
              aria-pressed={hudCollapsed}
              onClick={() => setHudCollapsed((v) => !v)}
              className="rounded-full border border-white/15 bg-black/50 px-2 py-0.5 text-[8px] font-bold uppercase tracking-wide text-slate-300 hover:bg-black/70 sm:text-[9px]"
            >
              {hudCollapsed ? 'Show HUD (H)' : 'Hide HUD (H)'}
            </button>
          </div>

          <div
            className={`pointer-events-auto flex-wrap items-center gap-1 ${
              hudCollapsed ? 'hidden' : 'flex'
            }`}
          >
            {(
              [
                ['normal', 'Normal view'],
                ['ghost', 'Ghost X-ray'],
                ['cutaway', 'Engine cutaway'],
                ['wire', 'Wire flow'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={sceneMode === value}
                onClick={() => {
                  setSceneMode(value);
                  setXray(value === 'ghost');
                }}
                className={`min-h-[30px] touch-manipulation rounded-lg border px-2 py-1 text-[10px] font-semibold ${
                  sceneMode === value
                    ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                    : 'border-white/10 bg-black/40 text-slate-300 hover:bg-black/60'
                }`}
              >
                {label}
              </button>
            ))}
            <span className="ml-1 rounded-full border border-emerald-400/25 bg-black/60 px-2 py-0.5 font-mono text-[8px] text-emerald-200 sm:text-[9px]">
              SIM · {sceneElectrical.batteryV.toFixed(1)} V · start{' '}
              {sceneElectrical.starterCurrentA.toFixed(0)} A · alt{' '}
              {sceneElectrical.alternatorA.toFixed(0)} A · ripple{' '}
              {sceneElectrical.rippleMvAc} mV ·{' '}
              {sceneElectrical.mainFuseOk ? 'fuse OK' : 'FUSE OPEN'}
            </span>
          </div>

          <div
            className={`${
              hudCollapsed ? 'hidden' : 'flex'
            } flex-wrap items-end justify-between gap-2`}
          >
            <div className="pointer-events-auto flex max-w-full flex-wrap gap-1">
              {(Object.keys(CAMERA_VIEW_LABELS) as CameraView[]).map((view) => (
                <button
                  key={view}
                  type="button"
                  onClick={() => setCameraView(view)}
                  aria-pressed={cameraView === view}
                  className={`min-h-[34px] touch-manipulation rounded-lg border px-2 py-1.5 text-[10px] font-semibold ${
                    cameraView === view
                      ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                      : 'border-white/10 bg-black/40 text-slate-300 hover:bg-black/60'
                  }`}
                >
                  {CAMERA_VIEW_LABELS[view]}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setExploded((v) => !v)}
                aria-pressed={exploded}
                className={`min-h-[34px] touch-manipulation rounded-lg border px-2 py-1.5 text-[10px] font-semibold ${
                  exploded
                    ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                    : 'border-white/10 bg-black/40 text-slate-300 hover:bg-black/60'
                }`}
              >
                {exploded ? 'Exploded: ON' : 'Explode'}
              </button>
              <button
                type="button"
                aria-label="Reset camera"
                onClick={() => setResetCameraTrigger((n) => n + 1)}
                className="inline-flex min-h-[34px] touch-manipulation items-center gap-1 rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-[10px] font-semibold text-slate-300 hover:bg-black/60"
              >
                <RotateCcw className="h-3 w-3" /> Reset cam
              </button>
              <button
                type="button"
                data-testid="fullscreen-toggle"
                aria-pressed={isFullscreen}
                onClick={() => {
                  void toggleFullscreen();
                }}
                className={`inline-flex min-h-[34px] touch-manipulation items-center gap-1 rounded-lg border px-2 py-1.5 text-[10px] font-semibold ${
                  isFullscreen
                    ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                    : 'border-white/10 bg-black/40 text-slate-300 hover:bg-black/60'
                }`}
              >
                {isFullscreen ? (
                  <Minimize2 className="h-3 w-3" />
                ) : (
                  <Maximize2 className="h-3 w-3" />
                )}
                {isFullscreen ? 'Exit full' : 'Fullscreen'}
              </button>
              <span className="mx-1 self-center text-[8px] font-bold uppercase tracking-wide text-slate-500">
                Labels
              </span>
              {(
                [
                  ['all', 'All'],
                  ['selected', 'Selected'],
                  ['hidden', 'Off'],
                ] as Array<[LabelMode, string]>
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-label={`Labels: ${label}`}
                  aria-pressed={labelMode === value}
                  onClick={() => setLabelMode(value)}
                  className={`min-h-[34px] touch-manipulation rounded-lg border px-2 py-1.5 text-[10px] font-semibold ${
                    labelMode === value
                      ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                      : 'border-white/10 bg-black/40 text-slate-300 hover:bg-black/60'
                  }`}
                >
                  {label}
                </button>
              ))}
              <select
                aria-label="Label system filter"
                value={labelSystem}
                onChange={(event) => setLabelSystem(event.target.value as WorkshopSystemId | 'all')}
                className="min-h-[34px] rounded-lg border border-white/10 bg-black/40 px-1.5 text-[10px] font-semibold text-slate-300 outline-none focus:border-cyan-400/60"
              >
                <option value="all">All systems</option>
                {SYSTEMS.map((system) => (
                  <option key={system.id} value={system.id}>
                    {system.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="pointer-events-none text-right text-[8px] text-slate-400 sm:text-[9px]">
              <div>Drag orbit · right-drag / Shift-drag pan · scroll or pinch zoom · click a part</div>
              <div>Explode separates parts outward; reset restores camera view.</div>
            </div>
          </div>
        </div>
      </section>
    );
  };
  const inspectionPick = (en: string, am: string): string =>
    inspectionLanguage === 'am' ? am : en;
  const renderDetailsPanel = (): React.ReactNode => (
    <div className="rounded-2xl border border-white/10 bg-[#0b1520] p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
          Component details
        </h2>
        {selectedPartInfo?.testPoint && (
          <Pill tone="cyan">
            <Zap className="h-2.5 w-2.5" /> Test point
          </Pill>
        )}
      </div>

      {selectedPartInfo ? (
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-white/5 bg-black/20 px-2 py-1.5">
            <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
              {inspectionPick('Inspection data', 'የመርማሪያ መረጃ')}
            </span>
            <div
              role="group"
              aria-label="Inspection language"
              className="flex items-center gap-1"
            >
              <button
                type="button"
                aria-pressed={inspectionLanguage === 'en'}
                onClick={() => setInspectionLanguage('en')}
                className={`rounded px-2 py-0.5 text-[9px] font-bold ${
                  inspectionLanguage === 'en'
                    ? 'bg-cyan-400/20 text-cyan-200'
                    : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                English
              </button>
              <button
                type="button"
                aria-pressed={inspectionLanguage === 'am'}
                onClick={() => setInspectionLanguage('am')}
                className={`rounded px-2 py-0.5 text-[9px] font-bold ${
                  inspectionLanguage === 'am'
                    ? 'bg-cyan-400/20 text-cyan-200'
                    : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                አማርኛ
              </button>
            </div>
          </div>
          <div>
            <h3 className="text-sm font-bold leading-tight text-white">
              {pickAnatomyText(langCode, selectedPartInfo.label, anatomyForSelected?.labelAm)}
            </h3>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-cyan-300">
              {systemLabel(selectedPartInfo.system)}
            </p>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-300">
            <span className="font-bold text-slate-100">
              {langCode === 'am' ? 'ተግባር: ' : 'Function: '}
            </span>
            {pickAnatomyText(langCode, selectedPartInfo.function, anatomyForSelected?.functionAm)}
          </p>
          <p className="text-[11px] leading-relaxed text-slate-400">
            {selectedPartInfo.explanation}
          </p>
          <div className="flex flex-wrap gap-1">
            {removedEngineParts.has(selectedPartInfo.id) && (
              <Pill tone="amber">Removed from bay</Pill>
            )}
            {selectedPartInfo.informationOnly && (
              <Pill tone="amber">
                <Info className="h-2.5 w-2.5" /> Information only
              </Pill>
            )}
            {selectedPartInfo.electricalNode && (
              <Pill tone="cyan">Node {selectedPartInfo.electricalNode}</Pill>
            )}
          </div>
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setFocusCameraTrigger((value) => value + 1)}
              className="inline-flex items-center gap-1 rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 text-[9px] font-bold text-cyan-200 hover:bg-cyan-400/20"
            >
              <CircleDot className="h-3 w-3" /> Focus camera
            </button>
            <button
              type="button"
              onClick={() => isolatePart(selectedPartInfo.id)}
              className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[9px] font-bold text-slate-300 hover:bg-white/10"
            >
              <EyeOff className="h-3 w-3" /> Isolate
            </button>
            <button
              type="button"
              disabled={hiddenParts.size === 0}
              onClick={showAllParts}
              className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[9px] font-bold text-slate-300 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw className="h-3 w-3" /> Reset visibility
            </button>
          </div>
          {selectedPartInfo.testPoint && (
            <button
              type="button"
              onClick={() => armMultimeterAtTestPoint(selectedPartInfo.id)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-[11px] font-bold text-cyan-200 hover:bg-cyan-400/15"
            >
              <Zap className="h-3.5 w-3.5" /> Use with multimeter
            </button>
          )}
          {SERVICEABLE_ENGINE_PARTS.has(selectedPartInfo.id) && (
            <button
              type="button"
              onClick={() => toggleEnginePart(selectedPartInfo.id)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[11px] font-bold text-amber-200 hover:bg-amber-400/15"
            >
              <Wrench className="h-3.5 w-3.5" />
              {removedEngineParts.has(selectedPartInfo.id)
                ? 'Install part in bay'
                : 'Remove part from bay'}
            </button>
          )}
          {selectedPartInfo.informationOnly && (
            <p className="text-[9px] leading-relaxed text-slate-500">
              This system is not electrically modelled. No measured value is shown.
            </p>
          )}
          {selectedInspection && (
            <div
              data-testid="component-inspection"
              data-language={inspectionLanguage}
              className="space-y-2 border-t border-white/10 pt-2"
            >
              <h4
                data-testid="inspection-name"
                className="text-[11px] font-bold text-cyan-100"
              >
                {inspectionPick(selectedInspection.nameEn, selectedInspection.nameAm)}
              </h4>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                  {inspectionPick('Location', 'ቦታ')}
                </p>
                <p data-testid="inspection-location" className="text-[10px] leading-relaxed text-slate-300">
                  {inspectionPick(selectedInspection.locationEn, selectedInspection.locationAm)}
                </p>
              </div>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                  {inspectionPick('Operating principle', 'የአሰራር መርህ')}
                </p>
                <p data-testid="inspection-principle" className="text-[10px] leading-relaxed text-slate-300">
                  {inspectionPick(
                    selectedInspection.operatingPrincipleEn,
                    selectedInspection.operatingPrincipleAm,
                  )}
                </p>
              </div>
              <div className="rounded-lg border border-amber-400/20 bg-amber-400/5 p-2">
                <p className="text-[9px] font-bold uppercase tracking-wider text-amber-300">
                  {inspectionPick('General reference values', 'አጠቃላይ ማጣቀሻ እሴቶች')}
                </p>
                <p data-testid="inspection-reference" className="text-[10px] leading-relaxed text-amber-100/80">
                  {inspectionPick(
                    selectedInspection.generalReferenceValues,
                    selectedInspection.generalReferenceValuesAm,
                  )}
                </p>
              </div>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                  {inspectionPick('Electrical connections', 'የኤሌክትሪክ ግንኙነቶች')}
                </p>
                <InspectionTextList
                  items={
                    inspectionLanguage === 'am'
                      ? selectedInspection.electricalConnectionsAm
                      : selectedInspection.electricalConnections
                  }
                  testId="inspection-electrical"
                />
              </div>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                  {inspectionPick('Common symptoms', 'የተለመዱ ምልክቶች')}
                </p>
                <InspectionTextList
                  items={
                    inspectionLanguage === 'am'
                      ? selectedInspection.commonSymptomsAm
                      : selectedInspection.commonSymptoms
                  }
                  testId="inspection-symptoms"
                />
              </div>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                  {inspectionPick('Possible causes', 'ሊሆኑ የሚችሉ መንስኤዎች')}
                </p>
                <InspectionTextList
                  items={
                    inspectionLanguage === 'am'
                      ? selectedInspection.possibleCausesAm
                      : selectedInspection.possibleCauses
                  }
                  testId="inspection-causes"
                />
              </div>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                  {inspectionPick('Diagnostic procedure', 'የምርመራ ሂደት')}
                </p>
                <InspectionTextList
                  items={
                    inspectionLanguage === 'am'
                      ? selectedInspection.diagnosticProcedureAm
                      : selectedInspection.diagnosticProcedure
                  }
                  testId="inspection-diagnostic"
                />
              </div>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                  {inspectionPick('Repair procedure', 'የጥገና ሂደት')}
                </p>
                <InspectionTextList
                  items={
                    inspectionLanguage === 'am'
                      ? selectedInspection.repairProcedureAm
                      : selectedInspection.repairProcedure
                  }
                  testId="inspection-repair"
                />
              </div>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                  {inspectionPick('Safety precautions', 'የደህንነት ጥንቃቄዎች')}
                </p>
                <InspectionTextList
                  items={
                    inspectionLanguage === 'am'
                      ? selectedInspection.safetyPrecautionsAm
                      : selectedInspection.safetyPrecautions
                  }
                  testId="inspection-safety"
                />
              </div>
            </div>
          )}
        </div>
      ) : (
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          Select a component in the 3D vehicle or in the left panel to see its function and
          practical explanation.
        </p>
      )}
    </div>
  );
  const renderExplorePanel = (): React.ReactNode => (
    <div className="rounded-2xl border border-white/10 bg-[#0b1520] p-4">
      <h2 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
        Explore the vehicle
      </h2>
      <p className="mt-2 text-[11px] leading-relaxed text-slate-300">
        Rotate, zoom and click any component. The 3D layer is the view and input; the electrical
        readings come from the verified lab circuit engine.
      </p>
      <ul className="mt-3 space-y-2 text-[11px] leading-relaxed text-slate-300">
        <li>
          <span className="font-bold text-white">Engine bay:</span> open the hood, then select the
          battery, starter and alternator.
        </li>
        <li>
          <span className="font-bold text-white">Electrical:</span> use the multimeter with the six
          test points.
        </li>
        <li>
          <span className="font-bold text-white">Oil change:</span> follow the ten-step practical
          with the tool tray.
        </li>
        <li>
          <span className="font-bold text-white">Diagnostics:</span> read battery voltage, warning
          lights and OBD-II codes.
        </li>
      </ul>
      <div className="mt-3 grid gap-2">
        <button
          type="button"
          onClick={() => changeMode('inspect')}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-[11px] font-bold text-cyan-200 hover:bg-cyan-400/15"
        >
          <CircleDot className="h-3.5 w-3.5" /> Start component inspection
        </button>
        <button
          type="button"
          onClick={() => changeMode('oil')}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[11px] font-bold text-slate-200 hover:bg-white/10"
        >
          <Droplets className="h-3.5 w-3.5" /> Start oil change practical
        </button>
        <button
          type="button"
          onClick={() => changeMode('diagnostics')}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[11px] font-bold text-slate-200 hover:bg-white/10"
        >
          <Gauge className="h-3.5 w-3.5" /> Open diagnostics
        </button>
      </div>
      <div className="mt-3 rounded-lg border border-amber-400/20 bg-amber-400/5 p-2 text-[10px] leading-relaxed text-amber-200/80">
        <Info className="mr-1 inline h-3 w-3" /> Electrical readings come from the verified circuit
        engine. Mechanical, cooling, brake and lubrication values are information only.
      </div>
    </div>
  );
  const renderInspectPanel = (): React.ReactNode => {
    const score = inspectionScore(inspectionState);
    const found = inspectionState.found.length;
    const total = INSPECTION_TARGETS.length;

    return (
      <div className="rounded-2xl border border-white/10 bg-[#0b1520] p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Component inspection
          </h2>
          <Pill tone={inspectionState.completed ? 'green' : 'cyan'}>
            {found}/{total} found
          </Pill>
        </div>
        <ProgressBar value={inspectionProgress(inspectionState)} className="mt-3" />

        {inspectionState.completed ? (
          <div className="mt-3 space-y-2">
            <div className="flex items-center gap-2 rounded-lg border border-emerald-400/20 bg-emerald-400/10 p-2 text-[11px] font-semibold text-emerald-100">
              <CheckCircle2 className="h-4 w-4" /> All target components identified.
            </div>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2">
                <div className="text-[9px] uppercase tracking-wide text-slate-500">Score</div>
                <div className="text-lg font-bold text-cyan-300">{score}%</div>
              </div>
              <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2">
                <div className="text-[9px] uppercase tracking-wide text-slate-500">Mistakes</div>
                <div className="text-lg font-bold text-amber-300">{inspectionState.mistakes}</div>
              </div>
            </div>
            <Pill tone={inspectionPassed(inspectionState) ? 'green' : 'amber'}>
              {inspectionPassed(inspectionState) ? 'Passed' : 'Keep practising'}
            </Pill>
            {saveMessage && <p className="text-[10px] text-slate-400">{saveMessage}</p>}
            <button
              type="button"
              onClick={resetInspection}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[11px] font-bold text-slate-200 hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset inspection
            </button>
          </div>
        ) : currentInspectionTarget ? (
          <div className="mt-3 space-y-2">
            <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500">
              Current target
            </div>
            <h3 className="text-sm font-bold text-white">
              {getWorkshopPart(currentInspectionTarget.part)?.label}
            </h3>
            <p className="text-[11px] leading-relaxed text-slate-300">
              {currentInspectionTarget.hint}
            </p>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2">
                <div className="text-[9px] uppercase tracking-wide text-slate-500">Score</div>
                <div className="text-base font-bold text-cyan-300">{score}%</div>
              </div>
              <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2">
                <div className="text-[9px] uppercase tracking-wide text-slate-500">Mistakes</div>
                <div className="text-base font-bold text-amber-300">{inspectionState.mistakes}</div>
              </div>
            </div>
            <FeedbackBox feedback={inspectionState.feedback} />
            <button
              type="button"
              onClick={resetInspection}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[11px] font-bold text-slate-200 hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset inspection
            </button>
          </div>
        ) : null}
      </div>
    );
  };
  const renderOilPanel = (): React.ReactNode => {
    const score = oilChangeScore(oilState);
    const total = OIL_CHANGE_STEPS.length;
    const recentAttempts = oilState.attempts.slice(-4).reverse();
    const outcomeTone = (outcome: string): string => {
      if (outcome === 'advanced') return 'text-emerald-300';
      if (outcome === 'safety-violation') return 'text-red-300';
      return 'text-amber-300';
    };

    return (
      <div className="rounded-2xl border border-white/10 bg-[#0b1520] p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Oil change practical
          </h2>
          <Pill tone={oilState.completed ? 'green' : 'amber'}>
            {oilState.completed
              ? 'Complete'
              : `Step ${Math.min(oilState.stepIndex + 1, total)} / ${total}`}
          </Pill>
        </div>
        <div
          role="group"
          aria-label="Oil-change language"
          className="mt-2 flex items-center justify-end gap-1"
        >
          <button
            type="button"
            aria-pressed={inspectionLanguage === 'en'}
            onClick={() => setInspectionLanguage('en')}
            className={`rounded px-2 py-0.5 text-[9px] font-bold ${
              inspectionLanguage === 'en'
                ? 'bg-cyan-400/20 text-cyan-200'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            English
          </button>
          <button
            type="button"
            aria-pressed={inspectionLanguage === 'am'}
            onClick={() => setInspectionLanguage('am')}
            className={`rounded px-2 py-0.5 text-[9px] font-bold ${
              inspectionLanguage === 'am'
                ? 'bg-cyan-400/20 text-cyan-200'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            አማርኛ
          </button>
        </div>
        <ProgressBar value={oilChangeProgress(oilState)} className="mt-3" />

        {oilState.completed ? (
          <div className="mt-3 space-y-2">
            <div className="flex items-center gap-2 rounded-lg border border-emerald-400/20 bg-emerald-400/10 p-2 text-[11px] font-semibold text-emerald-100">
              <CheckCircle2 className="h-4 w-4" /> {'Oil change complete.'}
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2">
                <div className="text-[9px] uppercase tracking-wide text-slate-500">Score</div>
                <div className="text-base font-bold text-cyan-300">{score}%</div>
              </div>
              <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2">
                <div className="text-[9px] uppercase tracking-wide text-slate-500">Mistakes</div>
                <div className="text-base font-bold text-amber-300">{oilState.mistakes}</div>
              </div>
              <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2">
                <div className="text-[9px] uppercase tracking-wide text-slate-500">Safety</div>
                <div className="text-base font-bold text-red-200">{oilState.safetyViolations}</div>
              </div>
            </div>
            <Pill tone={oilChangePassed(oilState) ? 'green' : 'amber'}>
              {oilChangePassed(oilState)
                ? `Passed (${OIL_PASS_SCORE}% required)`
                : `Keep practising (${OIL_PASS_SCORE}% required)`}
            </Pill>
            <p className="text-[10px] leading-relaxed text-slate-400">
              The simulated engine is now running. In a real workshop, verify the oil-pressure light
              and check for leaks before returning the vehicle.
            </p>
            {saveMessage && <p className="text-[10px] text-slate-400">{saveMessage}</p>}
            <button
              type="button"
              onClick={resetOil}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[11px] font-bold text-slate-200 hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset oil change
            </button>
          </div>
        ) : currentOilStep ? (
          <div className="mt-3 space-y-2">
            <h3 className="text-sm font-bold leading-tight text-white">
              {showOilText(currentOilStep.title, currentOilStep.titleAm)}
            </h3>
            <p className="text-[11px] leading-relaxed text-slate-300">
              {showOilText(currentOilStep.instruction, currentOilStep.instructionAm)}
            </p>
            <div className="rounded-lg border border-cyan-400/20 bg-cyan-400/5 p-2 text-[10px] leading-relaxed text-cyan-100">
              <Info className="mr-1 inline h-3 w-3" />{' '}
              {showOilText(currentOilStep.hint, currentOilStep.hintAm)}
            </div>
            <div className="rounded-lg border border-amber-400/25 bg-amber-400/5 p-2 text-[10px] leading-relaxed text-amber-100">
              <ShieldCheck className="mr-1 inline h-3 w-3" />{' '}
              {showOilText(currentOilStep.safety, currentOilStep.safetyAm)}
            </div>
            <div className="rounded-lg border border-white/5 bg-white/[0.02] p-2">
              <div className="text-[9px] font-bold uppercase tracking-wide text-slate-500">
                {showOilText('Before this step', 'ከዚህ ደረጃ በፊት')}
              </div>
              <ul className="mt-1 list-inside list-disc space-y-0.5 text-[10px] leading-relaxed text-slate-400">
                {(inspectionLanguage === 'am'
                  ? currentOilStep.preconditionsAm
                  : currentOilStep.preconditions
                ).map((condition) => (
                  <li key={condition}>{condition}</li>
                ))}
              </ul>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[10px]">
              <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2 leading-relaxed">
                Required tool:{' '}
                <span className="font-bold text-white">{getTool(currentOilStep.tool)?.label}</span>
              </div>
              <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2 leading-relaxed">
                Selected:{' '}
                <span className="font-bold text-white">{selectedToolInfo?.label ?? 'None'}</span>
              </div>
            </div>
            <FeedbackBox feedback={oilState.feedback} language={inspectionLanguage} />
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2">
                <div className="text-[9px] uppercase tracking-wide text-slate-500">Score</div>
                <div className="text-base font-bold text-cyan-300">{score}%</div>
              </div>
              <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2">
                <div className="text-[9px] uppercase tracking-wide text-slate-500">Mistakes</div>
                <div className="text-base font-bold text-amber-300">{oilState.mistakes}</div>
              </div>
              <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2">
                <div className="text-[9px] uppercase tracking-wide text-slate-500">Safety</div>
                <div className="text-base font-bold text-red-200">{oilState.safetyViolations}</div>
              </div>
            </div>
            {recentAttempts.length > 0 && (
              <div className="rounded-lg border border-white/5 bg-white/[0.02] p-2">
                <div className="text-[9px] font-bold uppercase tracking-wide text-slate-500">
                  Attempt log (latest first)
                </div>
                <ul className="mt-1 space-y-0.5 text-[9px] leading-relaxed">
                  {recentAttempts.map((entry) => (
                    <li key={entry.id} className="flex items-start justify-between gap-2">
                      <span className="min-w-0 text-slate-400">
                        {getTool(entry.tool)?.short ?? entry.tool} →{' '}
                        {getWorkshopPart(entry.part)?.label ?? entry.part}
                      </span>
                      <span className={`shrink-0 font-bold ${outcomeTone(entry.outcome)}`}>
                        {entry.outcome.replace(/-/g, ' ')}
                        {entry.penalty > 0 ? ` −${entry.penalty}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="text-[10px] leading-relaxed text-slate-500">
              Pick the required tool from the bottom tray, then click the amber-highlighted component
              in the 3D vehicle. Progress, attempts and scores are saved locally on this device.
            </p>
            <button
              type="button"
              onClick={resetOil}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[11px] font-bold text-slate-200 hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset oil change
            </button>
          </div>
        ) : null}
      </div>
    );
  };
  const renderDiagnosticsPanel = (): React.ReactNode => {
    const warningLightLabels: Record<string, string> = {
      check_engine: 'Check engine',
      battery: 'Battery',
      coolant_temp: 'Coolant temp',
    };
    const faultCodes = vitzTelemetry.dtcs;
    const diagnosticReport = buildDiagnosticReport({
      vehicle: 'vitz',
      vehicleInfo: VITZ_DIAGNOSTIC_VEHICLE,
      fault: vitzFault,
      faultLabel: vitzFaultName,
      keyState,
      freezeFrame: diagnosticFreezeFrame,
    });
    const scanMessageTone =
      scanMessage?.tone === 'ok'
        ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-200'
        : scanMessage?.tone === 'error'
          ? 'border-red-400/20 bg-red-400/10 text-red-200'
          : 'border-cyan-400/20 bg-cyan-400/5 text-cyan-100';

    return (
      <div className="rounded-2xl border border-white/10 bg-[#0b1520] p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Vehicle diagnostics
          </h2>
          <Pill tone="amber">Simulated</Pill>
        </div>
        <p
          data-testid="obd-simulation-label"
          className="mt-2 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2 py-1.5 text-[9px] font-bold uppercase tracking-wider text-amber-200"
        >
          SIMULATED — NOT REAL OBD-II DATA
        </p>
        <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
          Deterministic Vitz 1NR-FE training model ({VITZ_SPECS.engine}). Every reading and code
          below is calculated from the selected state and fault, never scanned from a real vehicle.
        </p>

        <label className="mt-3 block text-[10px] font-bold uppercase tracking-wide text-slate-500">
          Vehicle fault scenario
          <select
            value={vitzFault}
            onChange={handleVitzFaultChange}
            className="mt-1 w-full rounded-lg border border-white/10 bg-[#070d14] px-2 py-2 text-[11px] font-medium text-slate-200 outline-none focus:border-cyan-400/50"
          >
            {(Object.keys(VITZ_FAULTS) as VitzFaultId[]).map((key) => {
              const fault = VITZ_FAULTS[key];
              return (
                <option key={key} value={key}>
                  {vitzFaultLabel(key, langCode === 'am' ? 'am' : 'en')}
                  {fault.dtc ? ` (${fault.dtc})` : ''}
                </option>
              );
            })}
          </select>
        </label>
        <p className="mt-1 text-[9px] leading-relaxed text-slate-500">
          Active simulated fault: {vitzFaultName}
          {VITZ_FAULTS[vitzFault].affectedPart !== 'none'
            ? ` · affected part: ${VITZ_FAULTS[vitzFault].affectedPart.replace(/_/g, ' ')}`
            : ''}
          {faultCodes.length > 0 ? ` · active code: ${faultCodes.join(', ')}` : ' · no active code'}
        </p>

        <div className="mt-3 grid grid-cols-4 gap-1">
          {(['off', 'acc', 'cranking', 'running'] as KeyState[]).map((state) => (
            <button
              key={state}
              type="button"
              data-testid={`vitz-diag-key-${state}`}
              aria-pressed={keyState === state}
              onClick={() => handleVitzKeySelect(state)}
              className={`rounded-lg border px-1 py-2 text-[9px] font-bold ${
                keyState === state
                  ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                  : 'border-white/10 bg-white/5 text-slate-400 hover:bg-white/10'
              }`}
            >
              {KEY_STATE_LABELS[state]}
            </button>
          ))}
        </div>

        {startFeedback && (
          <div
            className={`mt-2 rounded-lg border p-2 text-[10px] leading-relaxed ${
              startFeedback.outcome === 'started'
                ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
                : startFeedback.outcome === 'started_with_warning'
                  ? 'border-amber-400/30 bg-amber-400/10 text-amber-200'
                  : 'border-red-400/30 bg-red-400/10 text-red-200'
            }`}
            role="status"
          >
            <p className="font-bold uppercase tracking-wide">
              {startFeedback.outcome.replace(/_/g, ' ')}
            </p>
            <p className="mt-0.5">
              {langCode === 'am' ? startFeedback.messageAm : startFeedback.message}
            </p>
            <p className="mt-0.5 font-mono text-[9px] opacity-80">
              {startFeedback.batteryUnderLoadV.toFixed(2)} V ·{' '}
              {startFeedback.starterCurrentA.toFixed(0)} A ·{' '}
              {startFeedback.dtcs.length > 0 ? startFeedback.dtcs.join(', ') : 'no DTCs'}
            </p>
          </div>
        )}

        <div className="mt-3 rounded-xl border border-white/10 bg-[#070d14] p-3">
          <div className="flex items-center justify-between gap-2 text-[9px] font-bold uppercase tracking-widest text-slate-500">
            <span>Simulated instrument panel</span>
            <span className="font-mono normal-case tracking-normal text-slate-500">
              {KEY_STATE_LABELS[keyState]}
            </span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2">
              <div className="text-[8px] uppercase tracking-wide text-slate-500">Engine speed</div>
              <div className="font-mono text-sm font-bold text-cyan-200" data-testid="vitz-rpm">
                {vitzTelemetry.rpm.toFixed(0)} <span className="text-[9px]">rpm</span>
              </div>
            </div>
            <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2">
              <div className="text-[8px] uppercase tracking-wide text-slate-500">Coolant</div>
              <div
                className={`font-mono text-sm font-bold ${
                  vitzTelemetry.coolantC >= 105 ? 'text-red-300' : 'text-emerald-300'
                }`}
                data-testid="vitz-coolant"
              >
                {vitzTelemetry.coolantC.toFixed(1)} <span className="text-[9px]">°C</span>
              </div>
            </div>
            <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2">
              <div className="text-[8px] uppercase tracking-wide text-slate-500">Battery</div>
              <div
                className={`font-mono text-sm font-bold ${
                  vitzTelemetry.batteryV < 12.2 || vitzTelemetry.batteryV < 13.2 && keyState === 'running'
                    ? 'text-amber-300'
                    : 'text-cyan-200'
                }`}
                data-testid="vitz-battery"
              >
                {vitzTelemetry.batteryV.toFixed(1)} <span className="text-[9px]">V</span>
              </div>
            </div>
            <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2">
              <div className="text-[8px] uppercase tracking-wide text-slate-500">Charging</div>
              <div
                className={`font-mono text-sm font-bold ${
                  keyState === 'running' && (sceneElectrical.alternatorV < 13.8 || sceneElectrical.alternatorV > 14.7)
                    ? 'text-amber-300'
                    : 'text-emerald-300'
                }`}
                data-testid="vitz-charging"
              >
                {sceneElectrical.alternatorV.toFixed(1)} <span className="text-[9px]">V</span>
                <span className="ml-1 text-[8px] text-slate-500">{sceneElectrical.alternatorA.toFixed(0)} A</span>
              </div>
            </div>
            <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2">
              <div className="text-[8px] uppercase tracking-wide text-slate-500">Engine load</div>
              <div className="font-mono text-sm font-bold text-slate-200" data-testid="vitz-load">
                {vitzTelemetry.engineLoadPct} <span className="text-[9px]">%</span>
              </div>
            </div>
            <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2">
              <div className="text-[8px] uppercase tracking-wide text-slate-500">MAF</div>
              <div className="font-mono text-sm font-bold text-slate-200" data-testid="vitz-maf">
                {vitzTelemetry.mafGps.toFixed(2)} <span className="text-[9px]">g/s</span>
              </div>
            </div>
            <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2">
              <div className="text-[8px] uppercase tracking-wide text-slate-500">STFT</div>
              <div className="font-mono text-sm font-bold text-slate-200" data-testid="vitz-stft">
                {vitzTelemetry.stftPct >= 0 ? '+' : ''}
                {vitzTelemetry.stftPct.toFixed(1)} <span className="text-[9px]">%</span>
              </div>
            </div>
            <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2">
              <div className="text-[8px] uppercase tracking-wide text-slate-500">Cooling fan</div>
              <div className="font-mono text-sm font-bold text-slate-200" data-testid="vitz-fan">
                {vitzTelemetry.fanSpeedPct} <span className="text-[9px]">%</span>
              </div>
            </div>
            <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2">
              <div className="text-[8px] uppercase tracking-wide text-slate-500">Fuel rail</div>
              <div className="font-mono text-sm font-bold text-slate-200" data-testid="vitz-fuel">
                {vitzTelemetry.fuelBar.toFixed(1)} <span className="text-[9px]">bar</span>
              </div>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1" aria-label="Warning lamps">
            {vitzTelemetry.warningLights.length === 0 ? (
              <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2 py-0.5 text-[8px] font-bold uppercase tracking-wide text-emerald-200">
                No warning lamps
              </span>
            ) : (
              vitzTelemetry.warningLights.map((lamp) => (
                <span
                  key={lamp}
                  className="rounded-full border border-red-400/30 bg-red-500/15 px-2 py-0.5 text-[8px] font-bold uppercase tracking-wide text-red-200"
                >
                  {warningLightLabels[lamp] ?? lamp}
                </span>
              ))
            )}
            {vitzTelemetry.misfire && (
              <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[8px] font-bold uppercase tracking-wide text-amber-200">
                Misfire: coil #2 (simulated)
              </span>
            )}
          </div>

          <div className="mt-3 space-y-2">
            <label className="block text-[9px] font-bold uppercase tracking-wide text-slate-500">
              Simulated throttle: <span className="text-slate-200">{throttlePct}%</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={throttlePct}
                onChange={(event) => setThrottlePct(Number(event.target.value))}
                className="mt-1 w-full accent-cyan-400"
              />
            </label>
            <label className="block text-[9px] font-bold uppercase tracking-wide text-slate-500">
              Simulated time since start: <span className="text-slate-200">{simSeconds}s</span>
              <input
                type="range"
                min={0}
                max={120}
                step={5}
                value={simSeconds}
                onChange={(event) => setSimSeconds(Number(event.target.value))}
                className="mt-1 w-full accent-cyan-400"
              />
            </label>
            <p className="text-[9px] leading-relaxed text-slate-500">
              Throttle raises RPM, load and airflow; time warms coolant toward 88 °C. A stuck
              thermostat raises coolant to 109.5 °C and turns the fan on. Battery voltage depends
              on engine state and the weak-battery fault.
            </p>
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-cyan-400/15 bg-[#070d14] p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
              OBD-II scanner (simulated)
            </div>
            <ScanLine className="h-4 w-4 text-cyan-300" />
          </div>
          <button
            type="button"
            onClick={runScan}
            className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-[11px] font-bold text-cyan-200 hover:bg-cyan-400/15"
          >
            <ScanLine className="h-3.5 w-3.5" /> Scan OBD-II (simulated)
          </button>
          <p className="mt-1 text-[9px] leading-relaxed text-slate-500">
            The simulated DLC has power in Accessory or Running. With the engine off, the scan tool
            can still read stored codes.
          </p>

          {scanResult === null ? (
            <p className="mt-2 text-[10px] text-slate-500">
              Run a scan to read codes stored in simulated ECU memory.
              {storedCodes.length > 0
                ? ` ${storedCodes.length} simulated code(s) are recorded and awaiting a scan.`
                : ''}
            </p>
          ) : scanResult.length === 0 ? (
            <p className="mt-2 rounded-lg border border-emerald-400/20 bg-emerald-400/10 p-2 text-[10px] text-emerald-200">
              No stored DTCs in the simulated ECU.
            </p>
          ) : (
            <div className="mt-2 space-y-1" data-testid="obd-scan-results">
              {scanResult.map((code) => {
                const info = DTC_INFO[code];
                return (
                  <div key={code} className="rounded-lg border border-amber-400/20 bg-amber-400/5 p-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-amber-200">{code}</span>
                      <Pill tone={info?.severity === 'high' ? 'red' : 'amber'}>
                        {info?.severity ?? 'stored'}
                      </Pill>
                    </div>
                    <div className="text-[10px] font-semibold text-slate-200">
                      {langCode === 'am' && info?.titleAm ? info.titleAm : info?.title ?? 'Stored code'}
                    </div>
                    <div className="text-[9px] leading-relaxed text-slate-400">
                      {langCode === 'am' && info?.descriptionAm
                        ? info.descriptionAm
                        : info?.description ?? 'Consult the workshop manual.'}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {scanResult !== null && (
            <button
              type="button"
              onClick={clearDtcs}
              disabled={clearBlockReason !== null}
              title={clearBlockReason ?? 'Clear stored simulated DTCs'}
              className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[11px] font-bold text-amber-200 hover:bg-amber-400/15 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Clear stored DTCs
            </button>
          )}
          {scanResult !== null && clearBlockReason && (
            <p className="mt-1 text-[9px] leading-relaxed text-amber-200/80" data-testid="clear-blocked-reason">
              Clear unavailable: {clearBlockReason}
            </p>
          )}
          {scanMessage && (
            <p
              className={`mt-2 rounded-lg border p-2 text-[10px] leading-relaxed ${scanMessageTone}`}
              role="status"
            >
              {langCode === 'am' ? scanMessage.am : scanMessage.en}
            </p>
          )}
        </div>

        <div className="mt-3" data-testid="vitz-diagnostic-system">
          <DiagnosticSystemPanel
            report={diagnosticReport}
            keyStateLabel={KEY_STATE_LABELS[keyState]}
            onClearFault={clearDiagnosticSystemFault}
            testIdPrefix="vitz-diag"
          />
        </div>

        <details className="mt-3 rounded-xl border border-white/10 bg-white/[0.02] p-3">
          <summary className="cursor-pointer text-[9px] font-bold uppercase tracking-widest text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400">
            Electrical bench (starter &amp; multimeter solver)
          </summary>
          <label className="mt-2 block text-[10px] font-bold uppercase tracking-wide text-slate-500">
            Electrical bench scenario
            <select
              value={scenarioKey}
              onChange={handleScenarioChange}
              className="mt-1 w-full rounded-lg border border-white/10 bg-[#070d14] px-2 py-2 text-[11px] font-medium text-slate-200 outline-none focus:border-cyan-400/50"
            >
              {(Object.keys(SCENARIO_LABELS) as ScenarioKey[]).map((key) => (
                <option key={key} value={key}>
                  {SCENARIO_LABELS[key]}
                </option>
              ))}
            </select>
          </label>
          <p className="mt-2 rounded-lg border border-white/5 bg-white/[0.03] p-2 font-mono text-[10px] text-slate-300">
            Circuit supply: {battery.toFixed(2)} V · {KEY_STATE_LABELS[keyState]}
          </p>
          <p className="mt-1 text-[9px] leading-relaxed text-slate-500">
            This bench drives the multimeter and starter attempt below. It is separate from the
            Vitz telemetry gauges above, which use the vehicle fault scenario.
          </p>
          <ul className="mt-2 list-inside list-disc space-y-0.5 text-[10px] text-slate-400">
            {scenario.symptoms.map((symptom) => (
              <li key={symptom}>{symptom}</li>
            ))}
          </ul>
        </details>
      </div>
    );
  };
  const selectMeterMode = (nextMode: MeterMode): void => {
    setMeterMode(nextMode);
    setActiveProbe(null);
    setProbeMessage(null);

    if (nextMode === 'ac_voltage') {
      const validPair =
        (redProbe === 'alternatorBPlus' &&
          (blackProbe === 'batteryNegative' || blackProbe === 'alternatorCase')) ||
        (blackProbe === 'alternatorBPlus' &&
          (redProbe === 'batteryNegative' || redProbe === 'alternatorCase'));
      if (!validPair) {
        setRedProbe('alternatorBPlus');
        setBlackProbe('batteryNegative');
      }
    }
  };

  const renderMultimeterPanel = (): React.ReactNode => {
    const compactLabel = (partId: WorkshopPartId | null): string => {
      if (!partId) return 'Not placed';
      return (getWorkshopPart(partId)?.label ?? partId).replace(/\s*\(.*\)$/, '');
    };
    const meterModes: MeterMode[] = [
      'dc_voltage',
      'voltage_drop',
      'ac_voltage',
      'diode',
      'resistance',
      'continuity',
    ];
    const meterTone =
      meter.error || meter.status === 'high_ripple' || meter.status === 'shorted'
        ? 'red'
        : meter.status === 'open' ||
            meter.status === 'no_output' ||
            meter.status === 'energized_warning' ||
            meter.status === 'unsupported'
          ? 'amber'
          : meter.status === 'normal' || meter.status === 'reverse_blocking'
            ? 'green'
            : 'cyan';
    const meterStatus = meter.error
      ? 'Check setup'
      : meter.status
        ? meter.status.replace(/_/g, ' ')
        : 'Ready';

    return (
      <div className="rounded-2xl border border-white/10 bg-[#0b1520] p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Multimeter
          </h2>
          <Pill tone={meterTone}>{meterStatus}</Pill>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-1">
          {meterModes.map((nextMode) => (
            <button
              key={nextMode}
              type="button"
              onClick={() => selectMeterMode(nextMode)}
              aria-pressed={meterMode === nextMode}
              className={`rounded-lg border px-1 py-2 text-[9px] font-bold ${
                meterMode === nextMode
                  ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200'
                  : 'border-white/10 bg-white/5 text-slate-400 hover:bg-white/10'
              }`}
            >
              {nextMode === 'dc_voltage'
                ? 'DC V'
                : nextMode === 'voltage_drop'
                  ? 'Drop mV'
                  : nextMode === 'ac_voltage'
                    ? 'AC V'
                    : nextMode === 'diode'
                      ? 'Diode'
                      : nextMode === 'resistance'
                        ? 'Ohms'
                        : 'Continuity'}
            </button>
          ))}
        </div>

        <div className="mt-3 rounded-xl border border-emerald-400/20 bg-black p-3 text-center">
          <div className="font-mono text-3xl font-bold text-emerald-300">{meter.display}</div>
          <div className="mt-0.5 text-[9px] uppercase tracking-widest text-slate-500">
            {METER_MODE_LABELS[meter.mode]}
          </div>
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
          {interpretMeter(meter, keyState, langCode)}
        </p>
        {(meter.mode === 'ac_voltage' || meter.mode === 'diode') &&
          (langCode === 'am' ? meter.explanationEn : meter.explanationAm) && (
            <p className="mt-1 text-[10px] leading-relaxed text-cyan-100/80">
              {langCode === 'am' ? meter.explanationEn : meter.explanationAm}
            </p>
          )}

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => placeProbe('red')}
            className={`rounded-lg border p-2 text-left text-[10px] font-semibold ${
              activeProbe === 'red'
                ? 'border-red-400/50 bg-red-400/10 text-red-100'
                : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <span className="block text-[8px] uppercase tracking-wide text-red-300">Red probe</span>
            {compactLabel(redProbe)}
          </button>
          <button
            type="button"
            onClick={() => placeProbe('black')}
            className={`rounded-lg border p-2 text-left text-[10px] font-semibold ${
              activeProbe === 'black'
                ? 'border-slate-300/40 bg-slate-300/10 text-slate-100'
                : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <span className="block text-[8px] uppercase tracking-wide text-slate-400">
              Black probe
            </span>
            {compactLabel(blackProbe)}
          </button>
        </div>

        {activeProbe && (
          <p className="mt-2 rounded-lg border border-cyan-400/20 bg-cyan-400/5 p-2 text-[10px] text-cyan-100">
            {activeProbe === 'red' ? 'Red' : 'Black'} probe armed. Click a test point in the 3D
            vehicle or choose one below.
          </p>
        )}
        {probeMessage && <p className="mt-1 text-[10px] text-amber-200">{probeMessage}</p>}

        <div className="mt-3 space-y-1">
          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500">
            Electrical test points
          </div>
          {ELECTRICAL_TEST_POINTS.map((partId) => {
            const part = getWorkshopPart(partId);
            const inUse = redProbe === partId || blackProbe === partId;
            return (
              <button
                key={partId}
                type="button"
                onClick={() =>
                  activeProbe
                    ? assignProbe(activeProbe, partId)
                    : setProbeMessage('Choose the red or black probe first.')
                }
                className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-left text-[10px] ${
                  inUse
                    ? 'border-cyan-400/30 bg-cyan-400/10 text-cyan-100'
                    : 'border-white/5 bg-white/[0.02] text-slate-300 hover:bg-white/5'
                }`}
              >
                <span className="min-w-0 truncate">{part?.label ?? partId}</span>
                <span className="shrink-0 font-mono text-[9px] text-cyan-300">
                  {part?.electricalNode}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={clearProbes}
          className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2 py-2 text-[10px] font-bold text-slate-300 hover:bg-white/10"
        >
          <RotateCcw className="h-3 w-3" /> Clear probes
        </button>

        <p className="mt-2 text-[9px] leading-relaxed text-slate-500">
          Readings are simulated from the circuit engine, not real hardware measurements.
          Resistance and continuity require the ignition OFF; AC ripple requires the engine
          RUNNING. AC V expects red on ALT_BPLUS and black on BAT_NEG. Diode testing is
          unsupported because internal rectifier diode junctions are not modelled; no diode
          reading is fabricated.
        </p>
        <p className="mt-1 text-[9px] leading-relaxed text-slate-500" lang="am">
          ንባቦቹ ከወረዳው ሞዴል የተሰሉ ማስመሰያዎች እንጂ እውነተኛ የሃርድዌር መለኪያዎች አይደሉም።
          የመቋቋምና የቀጣይነት ሙከራዎች ቁልፉ OFF ሲሆን ይደረጋሉ፤ የAC ripple ሙከራ
          ደግሞ ሞተሩ RUNNING ሲሆን ይደረጋል። በAC V ላይ Red probe በALT_BPLUS፣
          Black probe በBAT_NEG ላይ ያድርጉ። የዳዮድ ፍተሻ አይደገፍም፤ የውስጥ ሬክቲፋየር
          ዳዮድ መገናኛዎች በሞዴሉ ውስጥ ስላልተካተቱ የዳዮድ ንባብ አይፈጠርም።
        </p>
      </div>
    );
  };
  const renderFooter = (): React.ReactNode => {
    const oilTotal = OIL_CHANGE_STEPS.length;
    const inspectionTotal = INSPECTION_TARGETS.length;

    return (
      <footer className="shrink-0 border-t border-white/10 bg-[#0b1520] px-3 py-2">
        <div className="flex flex-col gap-2 xl:flex-row xl:items-center">
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-[9px] font-bold uppercase tracking-widest text-slate-500">
                Tool tray
              </span>
              <span className="text-[9px] text-slate-500">
                {selectedToolInfo ? `Selected: ${selectedToolInfo.label}` : 'Select a tool'}
              </span>
            </div>
            <div className="flex gap-1 overflow-x-auto pb-1">
              {WORKSHOP_TOOLS.map((tool) => {
                const active =
                  mode === 'training'
                    ? selectedTool === tool.id
                    : tool.id === 'multimeter'
                      ? mode === 'multimeter'
                      : tool.id === 'obdScanner'
                        ? mode === 'diagnostics'
                        : selectedTool === tool.id;

                return (
                  <button
                    key={tool.id}
                    type="button"
                    title={
                      tool.implemented
                        ? tool.description
                        : `Unavailable in this prototype — ${tool.description}`
                    }
                    disabled={!tool.implemented}
                    aria-disabled={!tool.implemented}
                    onClick={() => handleToolSelect(tool.id)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1.5 text-[10px] font-semibold transition-colors ${
                      !tool.implemented
                        ? 'cursor-not-allowed border-white/5 bg-white/[0.02] text-slate-600 line-through'
                        : active
                          ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {TOOL_ICON[tool.id]}
                    {tool.short}
                  </button>
                );
              })}
            </div>
            <p className="mt-0.5 text-[8px] text-slate-600">
              Struck-through tools are unavailable in this prototype; hover or focus them for the
              reason.
            </p>
          </div>

          <div className="w-full shrink-0 rounded-xl border border-white/10 bg-[#070d14] p-2 xl:w-[300px]">
            {mode === 'oil' ? (
              <>
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold uppercase tracking-wide text-slate-400">
                    Oil change
                  </span>
                  <span className="text-slate-300">
                    Step {Math.min(oilState.stepIndex + 1, oilTotal)} / {oilTotal}
                  </span>
                </div>
                <ProgressBar value={oilChangeProgress(oilState)} className="mt-1.5" />
                <div className="mt-1 flex items-center justify-between gap-2 text-[9px] text-slate-500">
                  <span>Score {oilChangeScore(oilState)}%</span>
                  <span>Mistakes {oilState.mistakes}</span>
                  <span>Safety {oilState.safetyViolations}</span>
                </div>
              </>
            ) : mode === 'inspect' ? (
              <>
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold uppercase tracking-wide text-slate-400">
                    Inspection
                  </span>
                  <span className="text-slate-300">
                    {inspectionState.found.length} / {inspectionTotal} found
                  </span>
                </div>
                <ProgressBar value={inspectionProgress(inspectionState)} className="mt-1.5" />
                <div className="mt-1 flex items-center justify-between text-[9px] text-slate-500">
                  <span>Score {inspectionScore(inspectionState)}%</span>
                  <span>Mistakes {inspectionState.mistakes}</span>
                </div>
              </>
            ) : mode === 'training' && trainingTask ? (
              <>
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold uppercase tracking-wide text-slate-400">
                    {trainingTask.unit}
                  </span>
                  <span className="text-slate-300">
                    {trainingAttempt ? Math.min(trainingAttempt.stepIndex + 1, trainingTask.steps.length) : 1} / {trainingTask.steps.length}
                  </span>
                </div>
                <ProgressBar
                  value={trainingAttempt ? Math.min(1, trainingAttempt.stepIndex / trainingTask.steps.length) : 0}
                  className="mt-1.5"
                />
                <div className="mt-1 flex items-center justify-between gap-2 text-[9px] text-slate-500">
                  <span>Points {trainingAttempt?.earned ?? 0}</span>
                  <span>Mistakes {trainingAttempt?.mistakes ?? 0}</span>
                  <span>Safety {trainingAttempt?.safetyViolations ?? 0}</span>
                </div>
              </>
            ) : mode === 'diagnostics' ? (
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span className="font-bold uppercase tracking-wide text-slate-400">
                  Key state
                </span>
                <span className="rounded bg-white/10 px-2 py-0.5 font-bold text-slate-200">
                  {KEY_STATE_LABELS[keyState]}
                </span>
              </div>
            ) : mode === 'multimeter' ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                  Meter
                </span>
                <span className="font-mono text-sm font-bold text-emerald-300">
                  {meter.display}
                </span>
              </div>
            ) : (
              <p className="text-[10px] leading-relaxed text-slate-500">
                Explore freely, or choose a practical from the tabs above. Electrical readings use
                the verified circuit engine.
              </p>
            )}
          </div>
        </div>
      </footer>
    );
  };

  const renderTaskPanel = (): React.ReactNode => {
    if (mode === 'guided') {
      return (
        <Suspense
          fallback={
            <div className="rounded-2xl border border-white/10 bg-[#0b1520] p-4 text-[10px] text-slate-400">
              Loading guided training…
            </div>
          }
        >
          <GuidedWorkshopPanel
            scenario={scenario}
            keyState={keyState}
            redProbe={redProbe}
            blackProbe={blackProbe}
            battery={battery}
            selectedPart={selectedPart}
            meter={meter}
            language={langCode}
            onSelectPart={(partId) => handleSelectPart(partId, 'list')}
            onSetCameraView={setCameraView}
            onSetupCheckpoint={(nextKey, red, black) => {
              setKeyState(nextKey);
              setRedProbe(red);
              setBlackProbe(black);
              setMeterMode('dc_voltage');
            }}
          />
        </Suspense>
      );
    }
    if (mode === 'oil') return renderOilPanel();
    if (mode === 'training') {
      return (
        <TrainingPanel
          language={langCode === 'am' ? 'am' : 'en'}
          selectedTool={selectedTool}
          onSelectTool={setSelectedTool}
          onSetCameraView={setCameraView}
          onSelectPart={(partId) => {
            handleSelectPart(partId, 'list');
            setFocusCameraTrigger((value) => value + 1);
          }}
        />
      );
    }
    if (mode === 'inspect') return renderInspectPanel();
    if (mode === 'diagnostics') return renderDiagnosticsPanel();
    if (mode === 'multimeter') return renderMultimeterPanel();
    if (mode === 'dashboard') {
      return (
        <div className="rounded-2xl border border-white/10 bg-[#0b1520] p-4">
          <VitzDashboardPanel
            dashboardState={vitzDashboardState}
            audio={vitzAudio}
            keyState={keyState}
            onSelectKey={handleVitzKeySelect}
            throttlePct={throttlePct}
            onSetThrottlePct={setThrottlePct}
          />
        </div>
      );
    }
    if (mode === 'oscilloscope') {
      return (
        <div className="rounded-2xl border border-white/10 bg-[#0b1520] p-4">
          <VitzOscilloscopePanel
            keyState={keyState}
            rpm={vitzTelemetry.rpm}
            throttlePct={throttlePct}
            coolantC={vitzTelemetry.coolantC}
            fault={vitzFault}
            selectedPart={selectedPart}
            onSelectPart={(partId) => handleSelectPart(partId, 'list')}
            onFocusPart={focusVitzPart}
            onShowHarness={showVitzHarnessForSensor}
            onOpenSensors={() => changeMode('sensors')}
            onSelectKey={handleVitzKeySelect}
            onSetThrottlePct={setThrottlePct}
          />
        </div>
      );
    }
    if (mode === 'sensors') {
      return (
        <div className="rounded-2xl border border-white/10 bg-[#0b1520] p-4">
          <VitzSensorsPanel
            selectedPart={selectedPart}
            fault={vitzFault}
            keyState={keyState}
            onSelectPart={(partId) => handleSelectPart(partId, 'list')}
            onFocusPart={focusVitzPart}
            onShowHarness={showVitzHarnessForSensor}
            onOpenScope={() => changeMode('oscilloscope')}
          />
        </div>
      );
    }
    if (mode === 'electrical') {
      return (
        <div className="rounded-2xl border border-white/10 bg-[#0b1520] p-3">
          <Suspense
            fallback={
              <div className="p-2 text-[10px] text-slate-400">Loading shared electrical twin…</div>
            }
          >
            <SharedElectricalWorkbench
              vehicleId="vitz-xp130"
              language={langCode === 'am' ? 'am' : 'en'}
              selectedSceneId={selectedPart}
              onSelectSceneObject={(selection) => {
                const mapped =
                  selection.sceneObjectIds.find((id) =>
                    Boolean(getWorkshopPart(id as WorkshopPartId)),
                  ) ??
                  (selection.kind === 'wire' && selection.harnessRouteIds.length > 0
                    ? selection.harnessRouteIds.some((id) => /ground/i.test(id))
                      ? 'engineGround'
                      : 'mainHarness'
                    : undefined);
                if (!mapped) return;
                handleSelectPart(mapped as WorkshopPartId, 'list');
                setFocusCameraTrigger((value) => value + 1);
              }}
            />
          </Suspense>
        </div>
      );
    }
    if (mode === 'dzire') {
      return (
        <Suspense
          fallback={
            <div className="rounded-2xl border border-white/10 bg-[#0b1520] p-4 text-[10px] text-slate-400">
              Loading Dzire simulator…
            </div>
          }
        >
          <DzireSimulatorPanel />
        </Suspense>
      );
    }
    return renderExplorePanel();
  };

  if (!webglAvailable) {
    return (
      <div className="min-h-screen bg-[#070d14] text-slate-100" data-testid="workshop-fallback">
        <div className="mx-auto max-w-5xl p-4 md:p-6">
          <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="rounded-xl border border-cyan-400/30 bg-cyan-400/10 p-2 text-cyan-300">
                <Box className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-[0.25em] text-cyan-400">
                  AutoFix AI · TVET practical training
                </p>
                <h1 className="text-lg font-bold text-white">3D Automotive Workshop</h1>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Link
                to="/lab/engine-basics"
                className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200"
              >
                <ArrowLeft className="mr-1 inline h-3.5 w-3.5" /> 2D lab
              </Link>
              <Link
                to="/electrical-twin?vehicle=vitz-xp130"
                className="rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-3 py-2 text-xs font-semibold text-cyan-100"
              >
                Electrical Twin
              </Link>
              <Link
                to="/dashboard"
                className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200"
              >
                Dashboard
              </Link>
            </div>
          </header>

          <div className="mb-4 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-amber-100">
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="text-xs font-bold" data-testid="simulated-notice">
                  {SIMULATED_NOTICE}
                </p>
                <p className="mt-1 text-[11px] text-amber-200/80">
                  3D is unavailable on this device. Showing the 2D electrical lab instead.
                </p>
                <p className="mt-1 text-[10px] text-amber-200/60">{simulationNote}</p>
              </div>
            </div>
          </div>

          <React.Suspense
            fallback={
              <div className="rounded-xl border border-white/10 bg-white/5 p-6 text-center text-xs text-slate-400">
                Loading 2D electrical lab…
              </div>
            }
          >
            <LabEngine />
          </React.Suspense>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#070d14] text-slate-100 xl:h-screen xl:overflow-hidden">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-cyan-400/30 bg-cyan-400/10 p-2 text-cyan-300">
            <Box className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[9px] font-bold uppercase tracking-[0.25em] text-cyan-400">
              AutoFix AI · TVET practical training
            </p>
            <h1 className="text-lg font-bold leading-tight text-white">3D Automotive Workshop</h1>
            <p className="text-[10px] text-slate-500" data-testid="vehicle-model-note">
              {VITZ_TRAINING_MODEL.name} · {VITZ_TRAINING_MODEL.accuracyNote}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-[9px] font-bold uppercase tracking-wider text-amber-200"
            data-testid="simulated-notice"
          >
            <ShieldCheck className="h-3 w-3" /> {SIMULATED_NOTICE}
          </span>
          <Link
            to="/lab/engine-basics"
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> 2D lab
          </Link>
          <Link
            to="/electrical-twin?vehicle=vitz-xp130"
            className="rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-3 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-400/20"
          >
            Electrical Twin
          </Link>
          <Link
            to="/dashboard"
            className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
          >
            Dashboard
          </Link>
        </div>
      </header>

      <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-white/10 px-3 py-2">
        {MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => changeMode(item.id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
              mode === item.id
                ? 'bg-cyan-400 text-slate-950'
                : 'text-slate-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            {item.icon} {item.label}
          </button>
        ))}
        <span className="ml-auto hidden items-center gap-1 self-center pr-1 text-[10px] text-slate-500 md:flex">
          <Info className="h-3 w-3" /> {simulationNote}
        </span>
      </nav>

      <div className="grid flex-1 min-h-0 grid-cols-1 gap-3 p-3 xl:grid-cols-[250px_minmax(0,1fr)_350px]">
        {renderLeftPanel()}
        {renderCenterPanel()}
        <aside className="order-3 flex min-h-0 flex-col gap-3 overflow-y-auto xl:h-full">
          <div className="shrink-0 space-y-2" data-testid="vitz-fixed-instrument-bar">
            <DashboardCluster
              state={vitzDashboardState}
              variant="strip"
              testIdPrefix="vitz-overlay"
            />
            <EngineAudioControls
              audio={vitzAudio}
              rpm={vitzDashboardState.rpm}
              keyStateLabel={vitzDashboardState.engineStateLabel}
              testIdPrefix="vitz-audio-bar"
              compact
            />
          </div>
          {renderDetailsPanel()}
          {renderTaskPanel()}
        </aside>
      </div>

      {renderFooter()}
    </div>
  );
}

export default WorkshopPage;
