import React from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  ListChecks,
  RotateCcw,
} from 'lucide-react';
import {
  COROLLA_GUIDED_TOUR,
} from './corollaWorkshopData';
import { COROLLA_PRACTICAL_WORKFLOWS } from './corollaPracticalWorkflows';
import type { CorollaCameraPreset } from './CorollaWorkshopScene';
import {
  Card,
  CorollaLessonOverview,
  MetricCard,
  PanelHeading,
  RevealButton,
  SimulationBanner,
  type CorollaModePanelProps,
} from './corollaPageShared';

export const CorollaExplorePanel: React.FC<CorollaModePanelProps> = ({
  lang,
  t,
  config,
  components,
  onRevealComponent,
  onRequestPreset,
}) => (
  <div className="space-y-3">
    <PanelHeading
      title={lang === 'am' ? 'ኮሮላ የስልጠና አውደ ጥናት' : 'Corolla E120 training workshop'}
      description={
        lang === 'am'
          ? 'በ3D መኪናውን ያስሱ፣ ክፍሎችን ይምረጡ እና የተረጋገጡ ምንጮችን ያጥኑ።'
          : 'Orbit the sedan, select systems and review verified workshop scope alongside simulated status data.'
      }
    />
    <SimulationBanner lang={lang} />

    <div className="grid grid-cols-3 gap-2">
      <MetricCard label="Active components" value={`${components.length}`} tone="cyan" />
      <MetricCard label="Transaxle" value={config.transmission} tone="violet" />
      <MetricCard
        label="ABS"
        value={config.abs === 'equipped' ? 'Equipped' : config.abs === 'not_equipped' ? 'Not eq.' : 'Unknown'}
        tone={config.abs === 'unknown' ? 'amber' : 'emerald'}
      />
    </div>

    <Card>
      <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Quick views</div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <RevealButton onClick={() => onRevealComponent('cor_eng_1zzfe', 'engineBay')}>
          Reveal 1ZZ-FE engine bay
        </RevealButton>
        <RevealButton onClick={() => onRevealComponent('cor_int_dashboard', 'interior')}>
          Reveal cabin interior
        </RevealButton>
        <RevealButton onClick={() => onRevealComponent('cor_susp_front_strut', 'undercarriage')}>
          Reveal undercarriage
        </RevealButton>
        <RevealButton onClick={() => onRequestPreset('exterior')}>Return to exterior view</RevealButton>
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
        Use the viewport camera, view-mode and body-panel controls to inspect normal, X-ray, cutaway and
        exploded representations. Geometry is educational only.
      </p>
    </Card>

    <Card>
      <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-200">
        <ListChecks className="h-3.5 w-3.5 text-cyan-300" />
        Workshop sequence
      </div>
      <ol className="space-y-1.5 text-[11px] leading-relaxed text-slate-400">
        <li>1. Select a component in 3D, a label or the left systems list.</li>
        <li>2. Review its verified name, function and source citation on this panel.</li>
        <li>3. Focus or isolate it, then follow Guided Training or a service mode.</li>
        <li>4. Compare simulated instrument readings and save local training progress.</li>
      </ol>
    </Card>

    <CorollaLessonOverview lang={lang} t={t} />
  </div>
);

function guidedCameraPreset(componentId: string): CorollaCameraPreset | undefined {
  if (componentId.startsWith('cor_int_')) return 'interior';
  if (componentId === 'cor_sensor_o2_down') return 'undercarriage';
  if (
    componentId.startsWith('cor_eng_') ||
    componentId.startsWith('cor_cool_') ||
    componentId.startsWith('cor_lube_') ||
    componentId.startsWith('cor_air_') ||
    componentId.startsWith('cor_start_') ||
    componentId.startsWith('cor_chg_') ||
    componentId.startsWith('cor_elec_') ||
    componentId.startsWith('cor_sensor_') ||
    componentId.startsWith('cor_harness_') ||
    componentId.startsWith('cor_conn_') ||
    componentId === 'cor_ign_coils' ||
    componentId === 'cor_fuel_injectors'
  ) {
    return 'engineBay';
  }
  if (componentId.startsWith('cor_susp_') || componentId.startsWith('cor_steer_')) {
    return 'undercarriage';
  }
  return undefined;
}

export const CorollaGuidedPanel: React.FC<CorollaModePanelProps> = ({
  lang,
  tasks,
  guidedStep,
  workflowSteps,
  activeWorkflowId,
  workflowFeedback,
  onSetGuidedStep,
  onSelectWorkflow,
  onResetWorkflow,
  onRevealComponent,
  onSetMode,
  onOpenWiringHarness,
  onRequestViewMode,
}) => {
  const step = COROLLA_GUIDED_TOUR[guidedStep] ?? COROLLA_GUIDED_TOUR[0];
  const total = COROLLA_GUIDED_TOUR.length;
  const progressPct = Math.round(((guidedStep + 1) / total) * 100);
  const activeWorkflow =
    COROLLA_PRACTICAL_WORKFLOWS.find((workflow) => workflow.id === activeWorkflowId) ?? null;
  const activeCompletedSteps = activeWorkflow ? workflowSteps[activeWorkflow.id] ?? [] : [];
  const nextWorkflowStep = activeWorkflow?.steps.find(
    (workflowStep) => !activeCompletedSteps.includes(workflowStep.id),
  );

  return (
    <div className="space-y-3">
      <PanelHeading
        title="Guided Training"
        description="Follow the Corolla-specific walkthrough step by step. Showing a step selects the component and moves the camera."
      />

      <Card className="border-violet-400/25 bg-violet-400/[0.05]">
        <div className="text-[10px] font-bold uppercase tracking-widest text-violet-300">
          Practical guided workflows A–E
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {COROLLA_PRACTICAL_WORKFLOWS.map((workflow) => {
            const doneCount = (workflowSteps[workflow.id] ?? []).length;
            const active = workflow.id === activeWorkflowId;
            return (
              <button
                key={workflow.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectWorkflow(workflow.id)}
                className={`rounded-md border px-2 py-1.5 text-left text-[10px] font-semibold ${
                  active
                    ? 'border-violet-300/70 bg-violet-400/20 text-white'
                    : 'border-white/10 bg-slate-950/60 text-slate-300 hover:border-violet-300/40'
                }`}
              >
                <span className="block">
                  {workflow.code}. {lang === 'am' ? workflow.titleAm : workflow.titleEn}
                </span>
                <span className="block text-[9px] opacity-70">
                  {doneCount}/{workflow.steps.length} done
                </span>
              </button>
            );
          })}
        </div>
        {activeWorkflow ? (
          <div className="mt-2.5 rounded-lg border border-white/10 bg-slate-950/60 p-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-white">
                  {activeWorkflow.code}. {lang === 'am' ? activeWorkflow.titleAm : activeWorkflow.titleEn}
                </h4>
                <p className="mt-1 text-[10px] leading-relaxed text-slate-300">
                  {lang === 'am' ? activeWorkflow.objectiveAm : activeWorkflow.objectiveEn}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onResetWorkflow(activeWorkflow.id)}
                className="shrink-0 rounded border border-white/10 px-1.5 py-0.5 text-[9px] font-semibold text-slate-300 hover:bg-white/10"
              >
                Reset
              </button>
            </div>
            <ol className="mt-2 space-y-1">
              {activeWorkflow.steps.map((workflowStep) => {
                const done = activeCompletedSteps.includes(workflowStep.id);
                return (
                  <li
                    key={workflowStep.id}
                    className={`flex items-start gap-1.5 rounded-md border px-2 py-1 text-[10px] leading-snug ${
                      done
                        ? 'border-emerald-400/25 bg-emerald-400/[0.07] text-emerald-100'
                        : 'border-white/5 bg-slate-950/45 text-slate-300'
                    }`}
                  >
                    <span className="mt-0.5 shrink-0">{done ? '✓' : '○'}</span>
                    <span>
                      <span className="font-semibold">
                        {lang === 'am' ? workflowStep.titleAm : workflowStep.titleEn}
                      </span>
                      <span className="block opacity-80">
                        {lang === 'am' ? workflowStep.instructionAm : workflowStep.instructionEn}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
            {nextWorkflowStep && !activeCompletedSteps.includes(nextWorkflowStep.id) && (
              <p className="mt-2 text-[10px] leading-relaxed text-violet-200">
                Current step: {lang === 'am' ? nextWorkflowStep.titleAm : nextWorkflowStep.titleEn}
              </p>
            )}
            {activeCompletedSteps.length === activeWorkflow.steps.length && (
              <p className="mt-2 rounded-md border border-emerald-400/30 bg-emerald-400/10 px-2 py-1.5 text-[10px] font-semibold text-emerald-100">
                Workflow complete — all practical steps observed.
              </p>
            )}
            {workflowFeedback && (
              <p role="status" className="mt-2 text-[10px] leading-relaxed text-slate-300">
                Feedback: {workflowFeedback}
              </p>
            )}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {activeWorkflow.id === 'wf_start_engine' && (
                <button
                  type="button"
                  onClick={() => onSetMode('engine')}
                  className="rounded-md border border-cyan-400/40 bg-cyan-400/10 px-2 py-1 text-[10px] font-semibold text-cyan-100"
                >
                  Open Engine Service
                </button>
              )}
              {activeWorkflow.id === 'wf_inspect_harness' && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenWiringHarness();
                    onSetMode('wiring');
                  }}
                  className="rounded-md border border-amber-400/40 bg-amber-400/10 px-2 py-1 text-[10px] font-semibold text-amber-100"
                >
                  Wiring Harness View + Diagram
                </button>
              )}
              {activeWorkflow.id === 'wf_inspect_internal' && (
                <>
                  <button
                    type="button"
                    onClick={() => onRequestViewMode('cutaway')}
                    className="rounded-md border border-cyan-400/40 bg-cyan-400/10 px-2 py-1 text-[10px] font-semibold text-cyan-100"
                  >
                    Cutaway
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestViewMode('engineInternal')}
                    className="rounded-md border border-cyan-400/40 bg-cyan-400/10 px-2 py-1 text-[10px] font-semibold text-cyan-100"
                  >
                    Internal mechanism
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestViewMode('xray')}
                    className="rounded-md border border-cyan-400/40 bg-cyan-400/10 px-2 py-1 text-[10px] font-semibold text-cyan-100"
                  >
                    X-ray
                  </button>
                </>
              )}
              {activeWorkflow.focusComponentId && (
                <button
                  type="button"
                  onClick={() =>
                    onRevealComponent(activeWorkflow.focusComponentId ?? '', guidedCameraPreset(activeWorkflow.focusComponentId ?? ''))
                  }
                  className="rounded-md border border-emerald-400/40 bg-emerald-400/10 px-2 py-1 text-[10px] font-semibold text-emerald-100"
                >
                  Show component on vehicle
                </button>
              )}
            </div>
          </div>
        ) : (
          <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
            Select workflow A–E to begin a practical interaction sequence. Steps complete automatically as you use the 3D workshop controls.
          </p>
        )}
      </Card>
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
        <div className="h-full rounded-full bg-cyan-400 transition-all" style={{ width: `${progressPct}%` }} />
      </div>
      <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        <span>
          Step {guidedStep + 1} of {total}
        </span>
        <span>{progressPct}%</span>
      </div>

      <Card className="border-cyan-400/25 bg-cyan-400/[0.05]">
        <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">Walkthrough</div>
        <h3 className="mt-1 text-base font-bold text-white">{step.title}</h3>
        <p className="mt-2 text-xs leading-relaxed text-slate-200">
          <span className="font-semibold text-slate-400">Objective: </span>
          {step.objective}
        </p>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
          <span className="font-semibold text-slate-400">Do this: </span>
          {step.prompt}
        </p>
        <div className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-emerald-400/25 bg-emerald-400/10 p-2 text-[11px] leading-relaxed text-emerald-100">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            <span className="font-semibold">Checkpoint: </span>
            {step.checkpoint}
          </span>
        </div>
      </Card>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          disabled={guidedStep === 0}
          onClick={() => onSetGuidedStep(Math.max(0, guidedStep - 1))}
          className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-slate-950/70 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Previous step
        </button>
        <button
          type="button"
          disabled={guidedStep >= total - 1}
          onClick={() => onSetGuidedStep(Math.min(total - 1, guidedStep + 1))}
          className="inline-flex items-center gap-1 rounded-md border border-cyan-400/40 bg-cyan-400/15 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Next step <ChevronRight className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onRevealComponent(step.componentId, guidedCameraPreset(step.componentId))}
          className="inline-flex items-center gap-1 rounded-md border border-emerald-400/40 bg-emerald-400/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-100"
        >
          <CircleDot className="h-3.5 w-3.5" /> Show step on vehicle
        </button>
        <button
          type="button"
          onClick={() => onSetGuidedStep(0)}
          className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-slate-950/70 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Restart
        </button>
      </div>

      <div className="space-y-1">
        {COROLLA_GUIDED_TOUR.map((tourStep, index) => (
          <button
            key={tourStep.id}
            type="button"
            onClick={() => onSetGuidedStep(index)}
            aria-current={index === guidedStep ? 'step' : undefined}
            className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition ${
              index === guidedStep
                ? 'border-cyan-400/50 bg-cyan-400/10 text-cyan-50'
                : 'border-white/5 bg-slate-950/45 text-slate-400 hover:border-white/15 hover:text-slate-200'
            }`}
          >
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[10px] font-bold text-slate-300">
              {index + 1}
            </span>
            <span className="truncate">{tourStep.title}</span>
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={() => onSetMode('tasks')}
        className="w-full rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2 text-[11px] font-semibold text-slate-200 hover:bg-white/[0.06]"
      >
        Open saved Training Tasks
      </button>
      {tasks.length > 0 && (
        <Card>
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
            Training task library
          </div>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[10px] leading-relaxed text-slate-400">
            {tasks.map((task) => (
              <li key={task.id}>{lang === 'am' ? task.titleAm : task.titleEn}</li>
            ))}
          </ul>
        </Card>
      )}
      <p className="text-[10px] leading-relaxed text-slate-500">
        Guided steps use verified component records and the separate educational geometry. No OEM
        dimensions or procedures are asserted.
      </p>
    </div>
  );
};

export const CorollaTasksPanel: React.FC<CorollaModePanelProps> = ({
  lang,
  t,
  tasks,
  completedTasks,
  onToggleTask,
  onSetMode,
}) => {
  const completedCount = tasks.filter((task) => completedTasks.includes(task.id)).length;
  return (
    <div className="space-y-3">
      <PanelHeading
        title="Training Tasks"
        description="Tasks are filtered by the current Corolla configuration and saved locally in this browser."
      />
      <div className="flex items-center justify-between rounded-lg border border-white/10 bg-slate-950/55 px-2.5 py-2 text-[11px] text-slate-300">
        <span>
          Completed <span className="font-bold text-cyan-200">{completedCount}</span> of {tasks.length}
        </span>
        <button
          type="button"
          onClick={() => onSetMode('guided')}
          className="rounded border border-white/10 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-white/10"
        >
          Guided Tour
        </button>
      </div>
      {tasks.length === 0 && (
        <p className="rounded-lg border border-white/10 bg-slate-950/50 p-3 text-xs text-slate-400">
          No training tasks match the current transaxle/equipment configuration.
        </p>
      )}
      {tasks.map((task) => {
        const done = completedTasks.includes(task.id);
        return (
          <Card key={task.id} className={done ? 'border-emerald-400/25 bg-emerald-400/[0.04]' : ''}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-xs font-bold text-white">
                  {lang === 'am' ? task.titleAm : task.titleEn}
                </h3>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                  {lang === 'am' ? task.objectiveAm : task.objectiveEn}
                </p>
              </div>
              <button
                type="button"
                aria-pressed={done}
                onClick={() => onToggleTask(task.id)}
                className={`shrink-0 rounded-md border px-2.5 py-1 text-[10px] font-semibold ${
                  done
                    ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-100'
                    : 'border-white/10 bg-slate-900 text-slate-200 hover:bg-white/10'
                }`}
              >
                {done ? t.completedBadge : t.markComplete}
              </button>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
              {lang === 'am' ? task.instructionsAm : task.instructionsEn}
            </p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
              <span className="font-semibold text-slate-400">Expected outcome: </span>
              {lang === 'am' ? task.expectedOutcomeAm : task.expectedOutcomeEn}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
              <span className="rounded bg-slate-800/80 px-1.5 py-0.5 text-slate-300">
                {task.transmissionGate === 'Both' ? 'C59 + A245E' : task.transmissionGate}
              </span>
              {task.absGate && <span className="rounded bg-amber-400/10 px-1.5 py-0.5 text-amber-200">ABS equipped</span>}
              <span className="break-words text-blue-300">
                {t.sourceRefLabel}: {task.sourceRef}
              </span>
            </div>
          </Card>
        );
      })}
    </div>
  );
};

export const CorollaInspectPanel: React.FC<CorollaModePanelProps> = ({
  lang,
  t,
  components,
  selectedComponent,
  inspectedComponents,
  onToggleInspected,
}) => {
  const inspected = selectedComponent ? inspectedComponents.includes(selectedComponent.id) : false;
  const inspectedNames = components.filter((component) => inspectedComponents.includes(component.id));
  return (
    <div className="space-y-3">
      <PanelHeading
        title="Component Inspection"
        description="Inspection records are educational checklists saved only in local browser storage."
      />
      {selectedComponent ? (
        <Card className="border-cyan-400/25 bg-cyan-400/[0.04]">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                Selected component
              </div>
              <h3 className="mt-0.5 text-sm font-bold text-white">
                {lang === 'am' ? selectedComponent.nameAm : selectedComponent.name}
              </h3>
              <div className="mt-1 flex flex-wrap gap-1.5 text-[9px] font-semibold uppercase tracking-wider">
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                  {selectedComponent.classification}
                </span>
                <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-blue-200">
                  {selectedComponent.status}
                </span>
              </div>
            </div>
            {inspected && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300" />}
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-300">
            {lang === 'am' ? selectedComponent.descriptionAm : selectedComponent.descriptionEn}
          </p>
          <p className="mt-2 break-words text-[10px] text-slate-400">
            {t.sourceRefLabel}:{' '}
            {selectedComponent.sources
              .map((source) => `${source.manualId} (${source.pdfFilename}, ${source.printedPage})`)
              .join(' · ')}
          </p>
          <button
            type="button"
            aria-pressed={inspected}
            onClick={() => onToggleInspected(selectedComponent.id)}
            className={`mt-3 w-full rounded-lg border px-3 py-2 text-xs font-semibold transition ${
              inspected
                ? 'border-emerald-400/50 bg-emerald-400/15 text-emerald-100'
                : 'border-cyan-400/40 bg-cyan-400/10 text-cyan-100 hover:bg-cyan-400/20'
            }`}
          >
            {inspected ? 'Inspected — click to undo' : 'Mark Inspected'}
          </button>
        </Card>
      ) : (
        <p className="rounded-lg border border-white/10 bg-slate-950/50 p-3 text-xs text-slate-400">
          {t.selectComponentPrompt}
        </p>
      )}

      <Card>
        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
          Educational inspection checklist
        </div>
        <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-slate-300">
          <li>• Confirm the component identity against the cited workshop source.</li>
          <li>• Inspect location, mounting and surrounding systems in 3D.</li>
          <li>• Note visible leaks, damage or loose hardware during a real inspection.</li>
          <li>• Use verified procedures for any removal, torque or measurement — none are invented here.</li>
        </ul>
      </Card>

      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        Saved inspections: {inspectedNames.length} of {components.length}
      </div>
      {inspectedNames.length > 0 && (
        <ul className="space-y-1">
          {inspectedNames.map((component) => (
            <li
              key={component.id}
              className="flex items-center gap-1.5 rounded-md border border-emerald-400/15 bg-emerald-400/[0.05] px-2 py-1 text-[10px] text-emerald-100"
            >
              <CheckCircle2 className="h-3 w-3 shrink-0" />
              {lang === 'am' ? component.nameAm : component.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
