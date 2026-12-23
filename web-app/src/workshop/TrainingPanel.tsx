import { useEffect, useState, type ReactElement } from 'react';
import { AlertTriangle, CheckCircle2, Circle, Crosshair, Lightbulb, RotateCcw, Wrench } from 'lucide-react';
import { scoreAttempt } from '../core/scoring';
import { WORKSHOP_TRAINING_TASKS, getTrainingTask } from './trainingTasks';
import { useTrainingStore } from './trainingStore';
import { getTool, type CameraView, type WorkshopPartId, type WorkshopToolId } from './workshopData';

interface TrainingPanelProps {
  language: 'en' | 'am';
  selectedTool: WorkshopToolId | null;
  onSelectTool: (tool: WorkshopToolId | null) => void;
  onSetCameraView: (view: CameraView) => void;
  onSelectPart: (partId: WorkshopPartId) => void;
}

function pick(language: 'en' | 'am', english: string, amharic: string): string {
  return language === 'am' ? amharic : english;
}

export function TrainingPanel({
  language,
  selectedTool,
  onSelectTool,
  onSetCameraView,
  onSelectPart,
}: TrainingPanelProps): ReactElement {
  const activeTaskId = useTrainingStore((state) => state.activeTaskId);
  const attempts = useTrainingStore((state) => state.attempts);
  const selectTask = useTrainingStore((state) => state.selectTask);
  const ensureAttempt = useTrainingStore((state) => state.ensureAttempt);
  const hint = useTrainingStore((state) => state.hint);
  const restart = useTrainingStore((state) => state.restart);
  const [hintVisible, setHintVisible] = useState(false);

  const task = getTrainingTask(activeTaskId) ?? WORKSHOP_TRAINING_TASKS[0];
  const attempt = attempts[task.id];

  useEffect(() => {
    ensureAttempt(task.id);
  }, [task.id, ensureAttempt]);

  useEffect(() => {
    setHintVisible(false);
  }, [task.id, attempt?.stepIndex]);

  const step = attempt && !attempt.completed ? task.steps[Math.min(attempt.stepIndex, task.steps.length - 1)] : null;
  const feedback = attempt?.log.at(-1) ?? null;
  const score = attempt ? scoreAttempt(attempt, task) : null;
  const progress = attempt ? Math.min(1, attempt.stepIndex / task.steps.length) : 0;
  const requiredTool = step ? getTool(step.requiredTool as WorkshopToolId) : null;
  const completedCount = WORKSHOP_TRAINING_TASKS.filter((item) => attempts[item.id]?.completed).length;

  return (
    <div className="rounded-2xl border border-white/10 bg-[#0b1520] p-3" data-testid="training-panel">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
          {pick(language, 'Training tasks', 'የልምምድ ተግባራት')}
        </h2>
        <span className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2 py-0.5 text-[9px] font-bold text-cyan-200">
          {completedCount}/{WORKSHOP_TRAINING_TASKS.length} {pick(language, 'done', 'ተጠናቅቋል')}
        </span>
      </div>

      <label className="mt-2 block text-[9px] font-bold uppercase tracking-wide text-slate-500">
        {pick(language, 'Activity', 'ተግባር')}
        <select
          value={task.id}
          onChange={(event) => {
            const next = event.target.value;
            selectTask(next);
            const definition = getTrainingTask(next);
            if (definition) onSetCameraView(definition.cameraView);
          }}
          className="mt-1 w-full rounded-lg border border-white/10 bg-[#070d14] px-2 py-1.5 text-[10px] font-semibold text-slate-100 outline-none focus:border-cyan-400/60"
        >
          {WORKSHOP_TRAINING_TASKS.map((item) => (
            <option key={item.id} value={item.id}>
              {attempts[item.id]?.completed ? '✓ ' : ''}
              {language === 'am' ? item.title.am : item.title.en}
            </option>
          ))}
        </select>
      </label>

      <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
        {language === 'am' ? task.summaryAm : task.summaryEn}
      </p>
      <p className="mt-1.5 rounded-lg border border-amber-400/25 bg-amber-400/10 p-2 text-[9px] leading-relaxed text-amber-100">
        <AlertTriangle className="mr-1 inline h-3 w-3" />
        {language === 'am' ? task.safety.am : task.safety.en}
      </p>

      <div className="mt-2 rounded-xl border border-white/10 bg-black/25 p-2">
        <div className="flex items-center justify-between gap-2 text-[9px] text-slate-400">
          <span>
            {attempt
              ? `${pick(language, 'Step', 'ደረጃ')} ${Math.min(attempt.stepIndex + 1, task.steps.length)}/${task.steps.length}`
              : pick(language, 'Preparing…', 'በዝግጅት ላይ…')}
          </span>
          <span className="flex items-center gap-2">
            {score ? <span>{score.percentage}% · {score.letter}</span> : null}
            {attempt ? <span>{attempt.mistakes} ✗</span> : null}
            {attempt ? <span className="text-rose-300">{attempt.safetyViolations} ⚠</span> : null}
          </span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-cyan-400 transition-all" style={{ width: `${progress * 100}%` }} />
        </div>

        {step ? (
          <>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="rounded bg-cyan-400/15 px-1.5 py-0.5 text-[9px] font-bold text-cyan-200">
                {pick(language, 'Step', 'ደረጃ')} {attempt.stepIndex + 1}
              </span>
              {step.isSafetyStep ? (
                <span className="rounded bg-rose-400/15 px-1.5 py-0.5 text-[9px] font-bold text-rose-200">
                  {pick(language, 'SAFETY', 'ደህንነት')}
                </span>
              ) : null}
              <span className="text-[9px] text-amber-300">
                +{step.points} / -{step.penalty}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] font-bold text-slate-100">
              {language === 'am' ? step.title.am : step.title.en}
            </p>
            <p className="mt-0.5 text-[10px] leading-relaxed text-slate-300">
              {language === 'am' ? step.instruction.am : step.instruction.en}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => onSelectTool(step.requiredTool as WorkshopToolId)}
                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[9px] font-bold ${
                  selectedTool === step.requiredTool
                    ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Wrench className="h-3 w-3" />
                {requiredTool?.label ?? step.requiredTool}
              </button>
              <button
                type="button"
                onClick={() => onSelectPart(step.targetPart as WorkshopPartId)}
                className="inline-flex items-center gap-1 rounded-md border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 text-[9px] font-bold text-cyan-200 hover:bg-cyan-400/20"
              >
                <Crosshair className="h-3 w-3" />
                {pick(language, 'Locate part', 'ክፍሉን አግኝ')}
              </button>
              <button
                type="button"
                onClick={() => {
                  hint(task.id);
                  setHintVisible(true);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-bold text-amber-200 hover:bg-amber-400/20"
              >
                <Lightbulb className="h-3 w-3" />
                {pick(language, 'Hint', 'ፍንጭ')}
              </button>
            </div>
            {hintVisible ? (
              <p className="mt-1 rounded border border-amber-400/20 bg-amber-400/5 p-1.5 text-[9px] text-amber-100">
                {language === 'am' ? step.hintAm : step.hintEn}
              </p>
            ) : null}
          </>
        ) : (
          <div className="mt-2 rounded-lg border border-emerald-400/30 bg-emerald-400/10 p-2 text-[10px] text-emerald-100">
            <p className="flex items-center gap-1 font-bold">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {pick(language, 'Activity complete', 'ተግባሩ ተጠናቅቋል')}
            </p>
            {score ? (
              <p className="mt-0.5">
                {score.earned}/{score.totalPoints} {pick(language, 'points', 'ነጥብ')} · {score.percentage}% · {score.letter}
              </p>
            ) : null}
          </div>
        )}

        {feedback ? (
          <p
            className={`mt-1.5 rounded-lg border p-1.5 text-[9px] leading-relaxed ${
              feedback.action === 'step' || feedback.action === 'complete'
                ? 'border-emerald-400/25 bg-emerald-400/5 text-emerald-100'
                : feedback.action === 'safety_blocked'
                  ? 'border-rose-400/30 bg-rose-400/10 text-rose-100'
                  : feedback.action === 'hint'
                    ? 'border-amber-400/25 bg-amber-400/5 text-amber-100'
                    : 'border-white/10 bg-white/5 text-slate-300'
            }`}
            role="status"
          >
            {language === 'am' ? feedback.messageAm : feedback.messageEn}
          </p>
        ) : null}
      </div>

      <div className="mt-2 max-h-44 space-y-1 overflow-y-auto pr-1">
        {task.steps.map((item, index) => {
          const done = Boolean(attempt && index < attempt.stepIndex);
          const current = Boolean(attempt && !attempt.completed && index === attempt.stepIndex);
          return (
            <div
              key={item.id}
              className={`flex items-start gap-1.5 rounded-md border px-1.5 py-1 text-[9px] ${
                done
                  ? 'border-emerald-400/20 bg-emerald-400/5 text-emerald-200'
                  : current
                    ? 'border-cyan-400/40 bg-cyan-400/10 text-cyan-100'
                    : 'border-white/5 bg-black/20 text-slate-500'
              }`}
            >
              {done ? <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" /> : <Circle className="mt-0.5 h-3 w-3 shrink-0" />}
              <span>{language === 'am' ? item.title.am : item.title.en}</span>
            </div>
          );
        })}
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => restart(task.id)}
          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[9px] font-bold text-slate-300 hover:bg-white/10"
        >
          <RotateCcw className="h-3 w-3" />
          {pick(language, 'Restart task', 'ተግባሩን እንደገና')}
        </button>
        <span className="text-right text-[8px] text-slate-500">
          {pick(language, 'Progress is saved in this browser.', 'ሂደቱ በዚህ አሳሽ ውስጥ ተቀምጧል።')}
        </span>
      </div>
    </div>
  );
}
