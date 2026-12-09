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
  Loader2,
  Play,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  Wrench,
  Zap,
} from 'lucide-react';

import { useAuth } from '../contexts/AuthContext';
import { LabEngine } from '../pages/LabEngine';
import { labService } from '../services/lab/labService';
import { DzireSimulatorPanel } from './DzireSimulatorPanel';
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
  batteryVoltage,
  measureMeter,
  nodeForPart,
  shouldShowBatteryWarning,
  type MeterMode,
  type MeterReading,
} from './workshopEngine';
import { ANATOMY_GROUPS, pickAnatomyText } from './anatomy';
import { GuidedWorkshopPanel } from './GuidedWorkshopPanel';
import {
  attemptOilChangeAction,
  createOilChangeState,
  oilChangePassed,
  oilChangeProgress,
  oilChangeScore,
  type TaskFeedback,
} from './oilChange';
import {
  createInspectionState,
  inspectPart,
  inspectionPassed,
  inspectionProgress,
  inspectionScore,
} from './inspection';
import { isWebGLAvailable } from './webgl';

const WorkshopScene = React.lazy(() => import('./WorkshopScene'));

const SIMULATED_NOTICE = 'SIMULATED DATA — NOT REAL OBD-II READINGS';

/** Engine parts that can be removed/installed in the 3D bay for inspection. */
const SERVICEABLE_ENGINE_PARTS = new Set<WorkshopPartId>([
  'valveCover',
  'sparkPlug',
  'pistons',
  'crankshaft',
  'valves',
]);

type WorkshopMode = 'explore' | 'guided' | 'inspect' | 'oil' | 'diagnostics' | 'multimeter' | 'dzire';

const MODES: Array<{ id: WorkshopMode; label: string; icon: React.ReactNode }> = [
  { id: 'explore', label: 'Explore', icon: <Eye className="h-4 w-4" /> },
  { id: 'guided', label: 'Guided training', icon: <GraduationCap className="h-4 w-4" /> },
  { id: 'inspect', label: 'Inspect', icon: <CircleDot className="h-4 w-4" /> },
  { id: 'oil', label: 'Oil change', icon: <Droplets className="h-4 w-4" /> },
  { id: 'diagnostics', label: 'Diagnostics', icon: <Gauge className="h-4 w-4" /> },
  { id: 'multimeter', label: 'Multimeter', icon: <Zap className="h-4 w-4" /> },
  { id: 'dzire', label: 'Dzire Lab', icon: <ScanLine className="h-4 w-4" /> },
];

const TOOL_ICON: Record<WorkshopToolId, React.ReactNode> = {
  jack: <Wrench className="h-4 w-4" />,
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

function FeedbackBox({ feedback }: { feedback: TaskFeedback | null }): React.ReactElement | null {
  if (!feedback) return null;
  const tone =
    feedback.type === 'success'
      ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-100'
      : feedback.type === 'error'
        ? 'border-red-400/30 bg-red-400/10 text-red-100'
        : 'border-white/10 bg-white/5 text-slate-200';
  return <div className={`rounded-lg border p-2 text-[11px] leading-relaxed ${tone}`}>{feedback.message}</div>;
}

function systemLabel(systemId: WorkshopSystemId): string {
  return SYSTEMS.find((system) => system.id === systemId)?.label ?? systemId;
}

function interpretMeter(meter: MeterReading, keyState: KeyState): string {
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
  if (meter.mode === 'resistance' && typeof meter.value === 'number') {
    return meter.value >= 999
      ? 'This pair is not modelled as a resistance path.'
      : 'Resistance measured with the circuit de-energised.';
  }
  if (meter.mode === 'continuity') {
    return meter.value === true
      ? 'Continuity: the circuit is closed.'
      : 'Open circuit: no continuity.';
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
  const [cameraView, setCameraView] = useState<CameraView>('engine');
  const [openHood, setOpenHood] = useState(true);
  const [openDoors, setOpenDoors] = useState(false);
  const [openTrunk, setOpenTrunk] = useState(false);
  const [xray, setXray] = useState(false);
  const [removedEngineParts, setRemovedEngineParts] = useState<Set<WorkshopPartId>>(
    () => new Set(),
  );

  const [scenarioKey, setScenarioKey] = useState<ScenarioKey>('healthy');
  const [keyState, setKeyState] = useState<KeyState>('off');
  const [scanResult, setScanResult] = useState<string[] | null>(null);
  const [clearMessage, setClearMessage] = useState<string | null>(null);

  const [meterMode, setMeterMode] = useState<MeterMode>('dc_voltage');
  const [activeProbe, setActiveProbe] = useState<'red' | 'black' | null>(null);
  const [redProbe, setRedProbe] = useState<WorkshopPartId | null>('batteryPositive');
  const [blackProbe, setBlackProbe] = useState<WorkshopPartId | null>('batteryNegative');
  const [probeMessage, setProbeMessage] = useState<string | null>(null);

  const [selectedTool, setSelectedTool] = useState<WorkshopToolId | null>(null);
  const [oilState, setOilState] = useState(() => createOilChangeState());
  const [inspectionState, setInspectionState] = useState(() => createInspectionState());
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const savedOilRef = useRef(false);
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
        : null;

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
      setCameraView('underbody');
      setXray(true);
      setOpenHood(false);
      setActiveSystem('underbody');
    } else if (next === 'inspect' || next === 'multimeter') {
      setCameraView('engine');
      setOpenHood(true);
      setXray(false);
      setActiveSystem('electrical');
    } else if (next === 'diagnostics') {
      setCameraView('interior');
      setXray(false);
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
            feedback: { type: 'info', message: 'Select a tool from the bottom tray first.' },
          }));
          return;
        }
        setOilState((prev) => attemptOilChangeAction(prev, selectedTool, partId));
        return;
      }

      if (mode === 'inspect') {
        setInspectionState((prev) => inspectPart(prev, partId));
      }
    },
    [mode, activeProbe, selectedTool],
  );

  const handleToolSelect = (toolId: WorkshopToolId): void => {
    if (toolId === 'multimeter') {
      changeMode('multimeter');
      return;
    }
    if (toolId === 'obdScanner') {
      changeMode('diagnostics');
      return;
    }

    const tool = getTool(toolId);
    setSelectedTool(toolId);
    if (mode !== 'oil') changeMode('oil');
    if (tool && !tool.usedInOilChange) {
      setOilState((prev) => ({
        ...prev,
        feedback: { type: 'info', message: `${tool.label} is not used in this oil change.` },
      }));
    }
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

  const useTestPoint = (partId: WorkshopPartId): void => {
    setSelectedPart(partId);
    changeMode('multimeter');
    setActiveProbe('red');
    setProbeMessage('Red probe armed. Click a second electrical test point to complete the circuit.');
  };

  const resetOil = (): void => {
    setOilState(createOilChangeState());
    setSelectedTool(null);
    setSaveMessage(null);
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
    setClearMessage(null);
  };

  const runScan = (): void => {
    setScanResult(scenario.dtcs);
    setClearMessage(null);
  };

  const clearDtcs = (): void => {
    const result = attemptClearDtcs(scenario);
    setClearMessage(result.message);
    if (result.cleared) setScanResult([]);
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

      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
        {systemParts.map((part) => (
          <button
            key={part.id}
            type="button"
            onClick={() => handleSelectPart(part.id, 'list')}
            className={`w-full rounded-lg border px-2 py-2 text-left transition-colors ${
              selectedPart === part.id
                ? 'border-cyan-400/50 bg-cyan-400/10'
                : 'border-white/5 bg-white/[0.02] hover:bg-white/5'
            }`}
          >
            <span className="flex items-start gap-1.5">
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
              </span>
            </span>
          </button>
        ))}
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
            onClick={() => setXray((value) => !value)}
            className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[10px] font-semibold ${
              xray
                ? 'border-cyan-400/40 bg-cyan-400/10 text-cyan-200'
                : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <Eye className="h-3 w-3" /> {xray ? 'Solid body' : 'X-ray body'}
          </button>
        </div>
      </div>
    </aside>
  );
  const renderCenterPanel = (): React.ReactNode => (
    <section className="relative order-1 h-[58vh] min-h-[420px] overflow-hidden rounded-2xl border border-white/10 bg-[#050a10] xl:order-2 xl:h-full">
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
            cameraView={cameraView}
            warningOn={warningOn}
            engineRunning={keyState === 'running'}
            removedParts={removedEngineParts}
            onSelectPart={(part) => handleSelectPart(part, 'scene')}
          />
        </Suspense>
      </SceneErrorBoundary>

      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
        <div className="pointer-events-auto rounded-xl border border-white/10 bg-black/60 p-3 backdrop-blur">
          <div className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-widest text-slate-400">
            <BatteryCharging className="h-3.5 w-3.5 text-cyan-400" /> Battery voltage
          </div>
          <div
            className={`mt-1 font-mono text-2xl font-bold ${
              warningOn ? 'text-amber-300' : 'text-cyan-300'
            }`}
          >
            {battery.toFixed(2)} <span className="text-sm">V</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[9px] text-slate-400">
            <span className="rounded bg-white/10 px-1.5 py-0.5 font-bold text-slate-200">
              {KEY_STATE_LABELS[keyState]}
            </span>
            <span>{SCENARIO_LABELS[scenarioKey]}</span>
          </div>
        </div>

        <div className="pointer-events-auto max-w-[48%] rounded-xl border border-white/10 bg-black/60 p-3 text-right backdrop-blur">
          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500">
            Selected component
          </div>
          <div className="mt-0.5 text-xs font-bold text-white">
            {selectedPartInfo?.label ?? 'None'}
          </div>
          {selectedPartInfo?.testPoint && (
            <div className="mt-1 text-[9px] font-bold text-cyan-300">
              Test point · {selectedPartInfo.electricalNode}
            </div>
          )}
          {taskTargetPart && (
            <div className="mt-1 inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[9px] font-bold uppercase text-amber-200">
              <CircleDot className="h-2.5 w-2.5" /> Task target
            </div>
          )}
        </div>
      </div>

      {warningOn && (
        <div className="pointer-events-none absolute left-3 top-[118px] inline-flex items-center gap-1 rounded-full border border-red-400/30 bg-red-500/15 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-red-200">
          <AlertTriangle className="h-3 w-3" /> Warning · check charging system
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2 bg-gradient-to-t from-black/75 to-transparent p-3 pt-10">
        <div className="pointer-events-auto flex flex-wrap gap-1">
          {(Object.keys(CAMERA_VIEW_LABELS) as CameraView[]).map((view) => (
            <button
              key={view}
              type="button"
              onClick={() => setCameraView(view)}
              className={`rounded-lg border px-2 py-1.5 text-[10px] font-semibold ${
                cameraView === view
                  ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                  : 'border-white/10 bg-black/40 text-slate-300 hover:bg-black/60'
              }`}
            >
              {CAMERA_VIEW_LABELS[view]}
            </button>
          ))}
        </div>
        <div className="pointer-events-none text-right text-[9px] text-slate-400">
          <div>Drag to orbit · scroll to zoom · click a part</div>
          <div>{xray ? 'X-ray body on' : 'Solid body'}</div>
        </div>
      </div>
    </section>
  );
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
          {selectedPartInfo.testPoint && (
            <button
              type="button"
              onClick={() => useTestPoint(selectedPartInfo.id)}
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
        <ProgressBar value={oilChangeProgress(oilState)} className="mt-3" />

        {oilState.completed ? (
          <div className="mt-3 space-y-2">
            <div className="flex items-center gap-2 rounded-lg border border-emerald-400/20 bg-emerald-400/10 p-2 text-[11px] font-semibold text-emerald-100">
              <CheckCircle2 className="h-4 w-4" /> Oil change complete.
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
                <div className="text-[9px] uppercase tracking-wide text-slate-500">Pass</div>
                <div className="text-base font-bold text-slate-200">{OIL_PASS_SCORE}%</div>
              </div>
            </div>
            <Pill tone={oilChangePassed(oilState) ? 'green' : 'amber'}>
              {oilChangePassed(oilState) ? 'Passed' : 'Keep practising'}
            </Pill>
            <p className="text-[10px] leading-relaxed text-slate-400">
              The engine is now running. In a real workshop, verify the oil-pressure light and check
              for leaks before returning the vehicle.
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
            <h3 className="text-sm font-bold leading-tight text-white">{currentOilStep.title}</h3>
            <p className="text-[11px] leading-relaxed text-slate-300">
              {currentOilStep.instruction}
            </p>
            <div className="rounded-lg border border-cyan-400/20 bg-cyan-400/5 p-2 text-[10px] leading-relaxed text-cyan-100">
              <Info className="mr-1 inline h-3 w-3" /> {currentOilStep.hint}
            </div>
            <div className="grid grid-cols-2 gap-2 text-[10px]">
              <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2 leading-relaxed">
                Required tool: <span className="font-bold text-white">{getTool(currentOilStep.tool)?.label}</span>
              </div>
              <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2 leading-relaxed">
                Selected: <span className="font-bold text-white">{selectedToolInfo?.label ?? 'None'}</span>
              </div>
            </div>
            <FeedbackBox feedback={oilState.feedback} />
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
                <div className="text-[9px] uppercase tracking-wide text-slate-500">Pass</div>
                <div className="text-base font-bold text-slate-200">{OIL_PASS_SCORE}%</div>
              </div>
            </div>
            <p className="text-[10px] leading-relaxed text-slate-500">
              Pick the required tool from the bottom tray, then click the amber-highlighted
              component in the 3D vehicle.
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
  const renderDiagnosticsPanel = (): React.ReactNode => (
    <div className="rounded-2xl border border-white/10 bg-[#0b1520] p-4">
      <h2 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
        Vehicle diagnostics
      </h2>
      <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
        The only measured gauge is battery voltage, produced by the verified circuit engine.
      </p>

      <label className="mt-3 block text-[10px] font-bold uppercase tracking-wide text-slate-500">
        Fault scenario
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

      <div className="mt-3 grid grid-cols-4 gap-1">
        {(['off', 'acc', 'cranking', 'running'] as KeyState[]).map((state) => (
          <button
            key={state}
            type="button"
            onClick={() => setKeyState(state)}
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

      <div className="mt-3 rounded-xl border border-white/10 bg-[#070d14] p-3">
        <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-widest text-slate-500">
          <span>Battery voltage</span>
          <BatteryCharging className={`h-4 w-4 ${warningOn ? 'text-amber-300' : 'text-cyan-400'}`} />
        </div>
        <div
          className={`mt-1 font-mono text-3xl font-bold ${
            warningOn ? 'text-amber-300' : 'text-cyan-300'
          }`}
        >
          {battery.toFixed(2)} <span className="text-sm">V</span>
        </div>
        <div className={`mt-1 text-[10px] ${warningOn ? 'text-amber-200' : 'text-emerald-300'}`}>
          {warningOn
            ? 'Warning: check the battery, cables and charging system.'
            : 'Within the expected range for the selected key state.'}
        </div>
      </div>

      <div className="mt-2 grid grid-cols-3 gap-1 text-center">
        <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2">
          <div className="text-[8px] uppercase tracking-wide text-slate-500">Engine speed</div>
          <div className="text-[10px] font-bold text-slate-200">{KEY_STATE_LABELS[keyState]}</div>
        </div>
        <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2">
          <div className="text-[8px] uppercase tracking-wide text-slate-500">Temperature</div>
          <div className="text-[10px] font-bold text-slate-500">Not modelled</div>
        </div>
        <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2">
          <div className="text-[8px] uppercase tracking-wide text-slate-500">Fuel</div>
          <div className="text-[10px] font-bold text-slate-500">Not modelled</div>
        </div>
      </div>
      <p className="mt-1 text-[9px] leading-relaxed text-slate-500">
        RPM, temperature and fuel level are not measured by the electrical model. They are shown as
        information-only states, never as invented numbers.
      </p>

      <button
        type="button"
        onClick={runScan}
        className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-[11px] font-bold text-cyan-200 hover:bg-cyan-400/15"
      >
        <ScanLine className="h-3.5 w-3.5" /> Scan OBD-II
      </button>

      {scanResult === null ? (
        <p className="mt-2 text-[10px] text-slate-500">
          Scan the selected scenario to read its stored trouble codes.
        </p>
      ) : scanResult.length === 0 ? (
        <p className="mt-2 rounded-lg border border-emerald-400/20 bg-emerald-400/10 p-2 text-[10px] text-emerald-200">
          No stored DTCs in this scenario.
        </p>
      ) : (
        <div className="mt-2 space-y-1">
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
                  {info?.title ?? 'Stored code'}
                </div>
                <div className="text-[9px] leading-relaxed text-slate-400">
                  {info?.description ?? 'Consult the workshop manual.'}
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
          className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[11px] font-bold text-amber-200 hover:bg-amber-400/15"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Clear DTCs
        </button>
      )}
      {clearMessage && (
        <p
          className={`mt-2 rounded-lg border p-2 text-[10px] leading-relaxed ${
            scanResult !== null && scanResult.length === 0
              ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-200'
              : 'border-red-400/20 bg-red-400/10 text-red-200'
          }`}
        >
          {clearMessage}
        </p>
      )}

      <div className="mt-3">
        <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500">
          Scenario symptoms
        </div>
        <ul className="mt-1 list-inside list-disc space-y-0.5 text-[10px] text-slate-400">
          {scenario.symptoms.map((symptom) => (
            <li key={symptom}>{symptom}</li>
          ))}
        </ul>
      </div>
    </div>
  );
  const renderMultimeterPanel = (): React.ReactNode => {
    const compactLabel = (partId: WorkshopPartId | null): string => {
      if (!partId) return 'Not placed';
      return (getWorkshopPart(partId)?.label ?? partId).replace(/\s*\(.*\)$/, '');
    };

    return (
      <div className="rounded-2xl border border-white/10 bg-[#0b1520] p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Multimeter
          </h2>
          <Pill tone={meter.error ? 'amber' : 'cyan'}>
            {meter.error ? 'Check setup' : 'Ready'}
          </Pill>
        </div>

        <div className="mt-3 grid grid-cols-4 gap-1">
          {(['dc_voltage', 'voltage_drop', 'resistance', 'continuity'] as MeterMode[]).map((nextMode) => (
            <button
              key={nextMode}
              type="button"
              onClick={() => setMeterMode(nextMode)}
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
                  : nextMode === 'resistance'
                    ? 'Resistance'
                    : 'Continuity'}
            </button>
          ))}
        </div>

        <div className="mt-3 rounded-xl border border-emerald-400/20 bg-black p-3 text-center">
          <div className="font-mono text-3xl font-bold text-emerald-300">{meter.display}</div>
          <div className="mt-0.5 text-[9px] uppercase tracking-widest text-slate-500">
            {meter.mode === 'dc_voltage'
              ? 'DC voltage'
              : meter.mode === 'voltage_drop'
                ? 'Voltage drop'
                : meter.mode === 'resistance'
                  ? 'Resistance'
                  : 'Continuity'}
          </div>
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
          {interpretMeter(meter, keyState)}
        </p>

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
          Readings come from the verified circuit engine. Resistance and continuity are only
          available with the ignition OFF.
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
                  tool.id === 'multimeter'
                    ? mode === 'multimeter'
                    : tool.id === 'obdScanner'
                      ? mode === 'diagnostics'
                      : selectedTool === tool.id;

                return (
                  <button
                    key={tool.id}
                    type="button"
                    title={tool.description}
                    onClick={() => handleToolSelect(tool.id)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1.5 text-[10px] font-semibold transition-colors ${
                      active
                        ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                        : tool.usedInOilChange ||
                            tool.id === 'multimeter' ||
                            tool.id === 'obdScanner'
                          ? 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                          : 'border-white/5 bg-white/[0.02] text-slate-500 hover:bg-white/5'
                    }`}
                  >
                    {TOOL_ICON[tool.id]}
                    {tool.short}
                  </button>
                );
              })}
            </div>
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
                <div className="mt-1 flex items-center justify-between text-[9px] text-slate-500">
                  <span>Score {oilChangeScore(oilState)}%</span>
                  <span>Mistakes {oilState.mistakes}</span>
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
      );
    }
    if (mode === 'oil') return renderOilPanel();
    if (mode === 'inspect') return renderInspectPanel();
    if (mode === 'diagnostics') return renderDiagnosticsPanel();
    if (mode === 'multimeter') return renderMultimeterPanel();
    if (mode === 'dzire') return <DzireSimulatorPanel />;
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

          <LabEngine />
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
          {renderDetailsPanel()}
          {renderTaskPanel()}
        </aside>
      </div>

      {renderFooter()}
    </div>
  );
}

export default WorkshopPage;
