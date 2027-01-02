import React from 'react';
import {
  COROLLA_VEHICLE_IDENTITY,
  type CorollaComponentRecord,
  type CorollaVehicleConfig,
} from './corollaData';
import type { CorollaCircuitDefinition, CorollaCircuitId } from './corollaElectrical';
import type { CorollaTrainingTask } from './corollaTrainingTasks';
import { COROLLA_ENGINE_FUNDAMENTALS } from './corollaEngineFundamentals';
import { COROLLA_COOLING_SYSTEM, COROLLA_LUBRICATION_SYSTEM } from './corollaCoolingLubrication';
import { COROLLA_FUEL_IGNITION } from './corollaFuelIgnition';
import type { CorollaLang } from './corollaTranslations';
import type { CorollaCameraPreset } from './CorollaWorkshopScene';
import type { CorollaWorkshopMode } from './corollaWorkshopData';
import type {
  CorollaGear,
  CorollaKeyState,
  CorollaMeterReading,
  CorollaSimulationFault,
  CorollaSimulationSnapshot,
  CorollaStartCondition,
  CorollaTestPointId,
} from './corollaSimulation';
import type { CorollaSceneViewMode } from './scene/corollaSceneBuilder';
import type { DashboardState } from '../instrumentation/dashboardModel';
import type { UseEngineAudioResult } from '../useEngineAudio';
import type { DiagnosticFreezeFrame } from '../instrumentation/diagnosticSystem';

export interface CorollaProgress {
  completedTasks: string[];
  inspectedComponents: string[];
  workflowSteps: Record<string, string[]>;
}

export function normalizeCorollaProgress(
  parsed: Partial<CorollaProgress> | null | undefined,
): CorollaProgress {
  const workflowSteps: Record<string, string[]> = {};
  if (parsed?.workflowSteps && typeof parsed.workflowSteps === 'object') {
    for (const [key, value] of Object.entries(parsed.workflowSteps)) {
      if (Array.isArray(value)) {
        workflowSteps[key] = value.filter((item): item is string => typeof item === 'string');
      }
    }
  }
  return {
    completedTasks: Array.isArray(parsed?.completedTasks) ? parsed.completedTasks : [],
    inspectedComponents: Array.isArray(parsed?.inspectedComponents) ? parsed.inspectedComponents : [],
    workflowSteps,
  };
}

export type CorollaMeterMode = 'dcv' | 'resistance' | 'continuity';

export interface CorollaModePanelProps {
  lang: CorollaLang;
  t: Record<string, string>;
  config: CorollaVehicleConfig;
  components: CorollaComponentRecord[];
  tasks: CorollaTrainingTask[];
  circuits: CorollaCircuitDefinition[];
  mode: CorollaWorkshopMode;
  selectedId: string | null;
  selectedComponent: CorollaComponentRecord | null;
  selectedCircuitId: CorollaCircuitId;
  activeCircuit: CorollaCircuitDefinition | null;
  simulation: CorollaSimulationSnapshot;
  keyState: CorollaKeyState;
  fault: CorollaSimulationFault;
  gear: CorollaGear;
  clutchPressed: boolean;
  drivingEnabled: boolean;
  startConditions: CorollaStartCondition[];
  startFeedback: string;
  shiftFeedback: string;
  throttlePct: number;
  brakePct: number;
  bouncePct: number;
  runSeconds: number;
  redProbe: CorollaTestPointId;
  blackProbe: CorollaTestPointId;
  meterMode: CorollaMeterMode;
  meterReading: CorollaMeterReading;
  completedTasks: string[];
  inspectedComponents: string[];
  guidedStep: number;
  workflowSteps: Record<string, string[]>;
  activeWorkflowId: string | null;
  workflowFeedback: string;
  onSetMode: (mode: CorollaWorkshopMode) => void;
  onKeyOff: () => void;
  onKeyOn: () => void;
  onKeyStart: () => void;
  onEngineStop: () => void;
  onResetSimulation: () => void;
  onSetFault: (fault: CorollaSimulationFault) => void;
  onSetGear: (gear: CorollaGear) => void;
  onSetClutchPressed: (pressed: boolean) => void;
  onSetDrivingEnabled: (enabled: boolean) => void;
  onSetThrottlePct: (value: number) => void;
  onSetBrakePct: (value: number) => void;
  onSetBouncePct: (value: number) => void;
  onSetRedProbe: (id: CorollaTestPointId) => void;
  onSetBlackProbe: (id: CorollaTestPointId) => void;
  onSetMeterMode: (mode: CorollaMeterMode) => void;
  onSetCircuitId: (id: CorollaCircuitId) => void;
  onToggleTask: (id: string) => void;
  onToggleInspected: (id: string) => void;
  onSetGuidedStep: (step: number) => void;
  onRevealComponent: (id: string, cameraPreset?: CorollaCameraPreset) => void;
  onRequestPreset: (preset: CorollaCameraPreset) => void;
  onSelectComponent: (id: string) => void;
  onRequestViewMode: (mode: CorollaSceneViewMode, opts?: { wiringView?: boolean }) => void;
  onOpenWiringHarness: () => void;
  onSelectWorkflow: (id: string) => void;
  onResetWorkflow: (id: string) => void;
  onFocusSelected: () => void;
  onSelectCircuitForComponent: (circuitId: CorollaCircuitId) => void;
  onOpenDiagramForComponent: (circuitId: CorollaCircuitId) => void;
  /** Shared instrument-cluster state derived from the authoritative simulation. */
  dashboardState?: DashboardState;
  /** Shared engine audio hook result (simulated Web Audio). */
  audio?: UseEngineAudioResult;
  /** Select and focus a component in 3D (used by the oscilloscope channel sync). */
  onFocusComponent?: (componentId: string) => void;
  /** Select a component, harness branch or connector mapped from the shared electrical twin schematic. */
  onSelectSceneEntity?: (sceneEntityId: string) => void;
  /** Freeze-frame-style snapshot captured when a simulated fault is selected. */
  diagnosticFreezeFrame?: DiagnosticFreezeFrame | null;
}

export const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <div className={`rounded-xl border border-white/10 bg-white/[0.035] p-3 ${className}`}>{children}</div>
);

export const PanelHeading: React.FC<{ title: string; description?: string }> = ({
  title,
  description,
}) => (
  <div className="mb-2.5">
    <h3 className="text-sm font-bold text-white">{title}</h3>
    {description && <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">{description}</p>}
  </div>
);

export const SimulationBanner: React.FC<{ lang: CorollaLang }> = ({ lang }) => (
  <div className="mb-2.5 rounded-lg border border-amber-400/35 bg-amber-400/10 px-2.5 py-2 text-[10px] leading-relaxed text-amber-200">
    {lang === 'am'
      ? 'ትምህርታዊ ማስመሰያ ብቻ — ከእውነተኛ መኪና ECU ወይም መለኪያ አይደለም።'
      : 'Educational simulation only — not live ECU telemetry or a real vehicle measurement.'}
  </div>
);

const METRIC_TONES: Record<string, string> = {
  slate: 'border-white/10 bg-slate-950/60 text-slate-100',
  cyan: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-100',
  amber: 'border-amber-400/30 bg-amber-400/10 text-amber-100',
  emerald: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-100',
  rose: 'border-rose-400/30 bg-rose-400/10 text-rose-100',
  violet: 'border-violet-400/30 bg-violet-400/10 text-violet-100',
};

export const MetricCard: React.FC<{
  label: string;
  value: string;
  detail?: string;
  tone?: keyof typeof METRIC_TONES;
}> = ({ label, value, detail, tone = 'slate' }) => (
  <div className={`rounded-lg border px-2.5 py-2 ${METRIC_TONES[tone] ?? METRIC_TONES.slate}`}>
    <div className="text-[9px] font-bold uppercase tracking-widest opacity-60">{label}</div>
    <div className="mt-0.5 text-sm font-bold tabular-nums">{value}</div>
    {detail && <div className="mt-0.5 text-[9px] leading-snug opacity-70">{detail}</div>}
  </div>
);

export const KeyStateControls: React.FC<{
  keyState: CorollaKeyState;
  onKeyOff: () => void;
  onKeyOn: () => void;
  onKeyStart: () => void;
  onEngineStop: () => void;
  onResetSimulation: () => void;
}> = ({ keyState, onKeyOff, onKeyOn, onKeyStart, onEngineStop, onResetSimulation }) => {
  const baseButton =
    'rounded-md border px-2.5 py-1.5 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-40';
  const activeButton = 'border-cyan-400/60 bg-cyan-400/20 text-cyan-50';
  const idleButton = 'border-white/10 bg-slate-950/70 text-slate-300 hover:bg-white/[0.06]';
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        aria-pressed={keyState === 'off'}
        onClick={onKeyOff}
        className={`${baseButton} ${keyState === 'off' ? activeButton : idleButton}`}
      >
        Key OFF
      </button>
      <button
        type="button"
        aria-pressed={keyState === 'ignition_on'}
        onClick={onKeyOn}
        className={`${baseButton} ${
          keyState === 'ignition_on' ? activeButton : idleButton
        }`}
      >
        Key ON
      </button>
      <button
        type="button"
        aria-pressed={keyState === 'cranking'}
        onClick={onKeyStart}
        className={`${baseButton} ${
          keyState === 'cranking' || keyState === 'running'
            ? activeButton
            : 'border-emerald-400/45 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25'
        }`}
      >
        Key START
      </button>
      <button
        type="button"
        aria-pressed={keyState === 'stalled'}
        onClick={onEngineStop}
        className={`${baseButton} ${
          keyState === 'stalled'
            ? 'border-rose-400/60 bg-rose-500/20 text-rose-50'
            : idleButton
        }`}
      >
        Engine STOP
      </button>
      <button
        type="button"
        onClick={onResetSimulation}
        className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/20"
      >
        Reset
      </button>
    </div>
  );
};

export const RevealButton: React.FC<{ children: React.ReactNode; onClick: () => void }> = ({
  children,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="rounded-md border border-cyan-400/35 bg-cyan-400/10 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-100 transition hover:bg-cyan-400/20"
  >
    {children}
  </button>
);

interface LessonTopicLike {
  id: string;
  titleEn: string;
  titleAm: string;
  summaryEn: string;
  summaryAm: string;
  keyFactsEn: string[];
  keyFactsAm: string[];
  sourceRef: string;
}

export const LessonTopicCard: React.FC<{
  topic: LessonTopicLike;
  lang: CorollaLang;
  sourceLabel: string;
  accentClass?: string;
}> = ({ topic, lang, sourceLabel, accentClass = 'text-blue-300' }) => (
  <div className="rounded-lg border border-white/10 bg-slate-950/55 p-2.5 text-[11px]">
    <div className="font-semibold text-white">{lang === 'am' ? topic.titleAm : topic.titleEn}</div>
    <p className="mt-1 leading-relaxed text-slate-300">
      {lang === 'am' ? topic.summaryAm : topic.summaryEn}
    </p>
    <ul className="mt-1.5 list-disc space-y-0.5 pl-4 leading-relaxed text-slate-300">
      {(lang === 'am' ? topic.keyFactsAm : topic.keyFactsEn).map((fact, index) => (
        <li key={index}>{fact}</li>
      ))}
    </ul>
    <div className={`mt-1.5 break-words text-[10px] ${accentClass}`}>
      {sourceLabel}: {topic.sourceRef}
    </div>
  </div>
);

export const LessonFact: React.FC<{ topic: LessonTopicLike; lang: CorollaLang; sourceLabel: string }> = ({
  topic,
  lang,
  sourceLabel,
}) => (
  <Card>
    <div className="text-xs font-semibold text-white">{lang === 'am' ? topic.titleAm : topic.titleEn}</div>
    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-slate-300">
      {(lang === 'am' ? topic.keyFactsAm : topic.keyFactsEn).map((fact, index) => (
        <li key={index}>{fact}</li>
      ))}
    </ul>
    <div className="mt-2 break-words text-[10px] text-cyan-300">
      {sourceLabel}: {topic.sourceRef}
    </div>
  </Card>
);

export const CorollaLessonOverview: React.FC<{ lang: CorollaLang; t: Record<string, string> }> = ({
  lang,
  t,
}) => (
  <div className="space-y-2.5">
    <Card className="border-cyan-400/20 bg-cyan-400/[0.05]">
      <h3 className="text-sm font-bold text-white">
        {COROLLA_VEHICLE_IDENTITY.year} {COROLLA_VEHICLE_IDENTITY.make}{' '}
        {COROLLA_VEHICLE_IDENTITY.model} ({COROLLA_VEHICLE_IDENTITY.modelFamily})
      </h3>
      <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
        {COROLLA_VEHICLE_IDENTITY.engine} · {COROLLA_VEHICLE_IDENTITY.displacementCc} cc ·{' '}
        {COROLLA_VEHICLE_IDENTITY.valvetrain} · {COROLLA_VEHICLE_IDENTITY.bodyType} ·{' '}
        {COROLLA_VEHICLE_IDENTITY.steering}
      </p>
      <p className="mt-2 text-[10px] leading-relaxed text-slate-400">{t.educationalNotice}</p>
    </Card>

    <div className="rounded-lg border border-amber-400/30 bg-amber-400/10 p-2.5 text-[11px] leading-relaxed text-amber-200">
      {t.diagnosticsExcluded}
    </div>

    <h3 className="pt-1 text-[11px] font-bold uppercase tracking-wider text-blue-300">
      Phase 2.1 — {lang === 'am' ? 'የ 1ZZ-FE ሞተር መሠረታዊ እውቀት' : '1ZZ-FE Engine Fundamentals'}
    </h3>
    {COROLLA_ENGINE_FUNDAMENTALS.map((topic) => (
      <LessonTopicCard key={topic.id} topic={topic} lang={lang} sourceLabel={t.sourceRefLabel} />
    ))}

    <h3 className="pt-1 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
      Phase 2.2 — {lang === 'am' ? 'ማቀዝቀዣ ሲስተም' : 'Cooling System'}
    </h3>
    {COROLLA_COOLING_SYSTEM.map((topic) => (
      <LessonTopicCard
        key={topic.id}
        topic={topic}
        lang={lang}
        sourceLabel={t.sourceRefLabel}
        accentClass="text-cyan-300"
      />
    ))}

    <h3 className="pt-1 text-[11px] font-bold uppercase tracking-wider text-amber-300">
      Phase 2.3 — {lang === 'am' ? 'የዘይት ማዘዋወሪያ ሲስተም' : 'Lubrication System'}
    </h3>
    {COROLLA_LUBRICATION_SYSTEM.map((topic) => (
      <LessonTopicCard
        key={topic.id}
        topic={topic}
        lang={lang}
        sourceLabel={t.sourceRefLabel}
        accentClass="text-amber-300"
      />
    ))}

    <h3 className="pt-1 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
      {lang === 'am'
        ? 'ተጨማሪ የተረጋገጠ ይዘት — ነዳጅ እና ኢግኒሽን'
        : 'Additional Verified Content — Fuel & Ignition'}
    </h3>
    {COROLLA_FUEL_IGNITION.map((topic) => (
      <LessonTopicCard
        key={topic.id}
        topic={topic}
        lang={lang}
        sourceLabel={t.sourceRefLabel}
        accentClass="text-emerald-300"
      />
    ))}
  </div>
);

export function getCorollaPanelTopics() {
  return {
    engine: COROLLA_ENGINE_FUNDAMENTALS[0],
    cooling: COROLLA_COOLING_SYSTEM[0],
    lubrication: COROLLA_LUBRICATION_SYSTEM[0],
    air: COROLLA_FUEL_IGNITION[0],
    ignition: COROLLA_FUEL_IGNITION[1],
  };
}
