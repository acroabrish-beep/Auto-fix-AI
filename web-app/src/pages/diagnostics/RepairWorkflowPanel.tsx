import React, { useState } from 'react';
import type { DiagnosticScenario } from '../../diagnostics/types';
import {
  completeWorkflowStage,
  createWorkflowState,
  generateServiceReport,
  getNextWorkflowStage,
  isWorkflowComplete,
  loadWorkflowState,
  saveServiceReport,
  saveWorkflowState,
  setWorkflowNote,
  WORKFLOW_STAGES,
  type DiagnosticWorkflowState,
  type ServiceReportRecord,
  type WorkflowStageId,
} from '../../diagnostics/workflow';
import { getBrowserStorage } from '../../diagnostics/storage';

interface RepairWorkflowPanelProps {
  userId: string;
  vehicleId: string;
  scenario: DiagnosticScenario;
  onReportSaved?: () => void;
  onOpenReports?: () => void;
}

export const RepairWorkflowPanel: React.FC<RepairWorkflowPanelProps> = ({
  userId,
  vehicleId,
  scenario,
  onReportSaved,
  onOpenReports,
}) => {
  const storage = getBrowserStorage();
  const [workflow, setWorkflow] = useState<DiagnosticWorkflowState>(
    () =>
      loadWorkflowState(storage, userId, vehicleId, scenario.id) ??
      createWorkflowState({ userId, vehicleId, workflowId: scenario.id }),
  );
  const [message, setMessage] = useState<string | null>(null);
  const [generatedReport, setGeneratedReport] = useState<ServiceReportRecord | null>(null);

  const complete = isWorkflowComplete(workflow);
  const nextStage = getNextWorkflowStage(workflow);
  const currentStageId: WorkflowStageId | null = nextStage?.id ?? null;
  const progressPercent = Math.round((workflow.completedStages.length / WORKFLOW_STAGES.length) * 100);

  const handleNoteChange = (stageId: WorkflowStageId, note: string) => {
    const nextState = setWorkflowNote(workflow, stageId, note);
    setWorkflow(nextState);
    saveWorkflowState(storage, nextState);
  };

  const handleCompleteStage = () => {
    if (!nextStage) return;
    const result = completeWorkflowStage(workflow, nextStage.id);
    if (!result.completed) {
      setMessage(result.message);
      return;
    }
    setWorkflow(result.state);
    const saved = saveWorkflowState(storage, result.state);
    setMessage(
      saved
        ? `${result.message} Progress saved for this user, vehicle, and scenario.`
        : `${result.message} Browser storage was unavailable; progress is kept for this session only.`,
    );
  };

  const handleGenerateReport = () => {
    const report = generateServiceReport(workflow, scenario);
    if (!report) {
      setMessage('Complete all 12 workflow stages before generating the final service report.');
      return;
    }
    const saved = saveServiceReport(storage, report);
    setGeneratedReport(report);
    setMessage(
      saved
        ? 'Simulated training service report generated and saved. No real vehicle repair order was created.'
        : 'Simulated training service report generated, but browser storage was unavailable.',
    );
    if (saved) onReportSaved?.();
  };

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">Repair Workflow — {scenario.title}</h2>
            <p className="mt-1 text-slate-400">
              Guided training workflow from complaint to simulated service report. Stages must be
              completed in order; no real vehicle or ECU is modified.
            </p>
          </div>
          <span
            role="status"
            className="rounded-md border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 font-semibold text-cyan-100"
          >
            SIMULATION MODE · {workflow.completedStages.length}/{WORKFLOW_STAGES.length} complete
          </span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-cyan-400 transition-all"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        <p className="mt-2 text-[11px] text-slate-400">
          Workflow records are stored under a user-, vehicle-, and scenario-isolated key using
          deterministic simulation labels.
        </p>
      </section>

      <section className="grid gap-3 lg:grid-cols-[320px_1fr]">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
          <h3 className="font-semibold text-white">Workflow stages</h3>
          <ol className="mt-3 space-y-2">
            {WORKFLOW_STAGES.map((stage, index) => {
              const done = workflow.completedStages.includes(stage.id);
              const active = currentStageId === stage.id;
              return (
                <li
                  key={stage.id}
                  className={`rounded-lg border px-3 py-2 ${
                    done
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                      : active
                        ? 'border-cyan-400/60 bg-cyan-500/10 text-cyan-100'
                        : 'border-slate-800 bg-slate-950/60 text-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">
                      {index + 1}. {stage.label}
                    </span>
                    <span className="text-[10px] uppercase tracking-wide">
                      {done ? 'Complete' : active ? 'Current' : 'Pending'}
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="space-y-3">
          {!complete && nextStage && (
            <section className="rounded-xl border border-cyan-500/40 bg-slate-900/80 p-4 text-xs">
              <h3 className="text-sm font-semibold text-white">
                Current stage: {nextStage.label}
              </h3>
              <p className="mt-1 text-slate-300">{nextStage.description}</p>
              <label
                htmlFor={`workflow-note-${nextStage.id}`}
                className="mt-3 block font-semibold text-slate-200"
              >
                Training note / observation for {nextStage.label}
              </label>
              <textarea
                id={`workflow-note-${nextStage.id}`}
                value={workflow.notes[nextStage.id] ?? ''}
                onChange={(event) => handleNoteChange(nextStage.id, event.target.value)}
                rows={3}
                placeholder="Record simulated observations or checks performed (local training record only)."
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 p-2 text-slate-100"
              />
              <button
                type="button"
                onClick={handleCompleteStage}
                className="mt-3 rounded-md border border-cyan-500/60 bg-cyan-500/20 px-3 py-1.5 font-medium text-cyan-100 hover:bg-cyan-500/30"
              >
                Mark stage complete: {nextStage.label}
              </button>
            </section>
          )}

          {complete && (
            <section className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs">
              <h3 className="text-sm font-semibold text-white">All workflow stages complete</h3>
              <p className="mt-1 text-emerald-100">
                Generate the clearly labelled simulated training service report. This creates a local
                training record only — not a real scan, repair order, or service history.
              </p>
              <button
                type="button"
                onClick={handleGenerateReport}
                className="mt-3 rounded-md border border-emerald-400/60 bg-emerald-500/20 px-3 py-1.5 font-medium text-emerald-100 hover:bg-emerald-500/30"
              >
                Generate simulated training service report
              </button>
              {generatedReport && (
                <div className="mt-3 rounded-lg border border-slate-700 bg-slate-950/70 p-3 text-slate-200">
                  <div className="font-semibold text-white">{generatedReport.title}</div>
                  <div className="mt-1 text-emerald-200">TRAINING / SIMULATION RECORD</div>
                  <div className="mt-1 text-slate-400">{generatedReport.disclaimer}</div>
                  {onOpenReports && (
                    <button
                      type="button"
                      onClick={onOpenReports}
                      className="mt-2 rounded-md border border-cyan-500/50 bg-cyan-500/10 px-3 py-1 text-cyan-200 hover:bg-cyan-500/20"
                    >
                      Open Service Reports
                    </button>
                  )}
                </div>
              )}
            </section>
          )}

          {message && (
            <p role="status" className="rounded-md border border-slate-700 bg-slate-950 p-3 text-xs text-slate-200">
              {message}
            </p>
          )}

          <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
            <h3 className="font-semibold text-white">Recorded workflow notes</h3>
            {workflow.completedStages.length === 0 ? (
              <p className="mt-2 text-slate-400">No completed workflow stages yet.</p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {workflow.completedStages.map((stageId) => {
                  const stage = WORKFLOW_STAGES.find((item) => item.id === stageId);
                  const note = workflow.notes[stageId]?.trim();
                  return (
                    <li key={stageId} className="rounded border border-slate-800 bg-slate-950/70 p-2">
                      <span className="font-semibold text-emerald-200">{stage?.label}</span>
                      {note ? ` — ${note}` : ' — no additional note'}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </section>
    </div>
  );
};
