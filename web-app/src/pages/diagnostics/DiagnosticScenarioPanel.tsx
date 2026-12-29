import React, { useState } from 'react';
import type { DiagnosticScenario } from '../../diagnostics/types';
import {
  buildPidReadings,
  SIMULATION_SOURCE_NOTE,
} from '../../diagnostics/simulationData';
import {
  advanceScenarioProgress,
  createScenarioProgressState,
  isScenarioProgressComplete,
  loadScenarioProgress,
  saveScenarioProgress,
  type ScenarioProgressState,
} from '../../diagnostics/scenarioProgress';
import { getBrowserStorage } from '../../diagnostics/storage';
import { ManualReferenceView } from './ManualReferenceView';

interface DiagnosticScenarioPanelProps {
  userId: string;
  vehicleId: string;
  scenario: DiagnosticScenario;
}

export const DiagnosticScenarioPanel: React.FC<DiagnosticScenarioPanelProps> = ({
  userId,
  vehicleId,
  scenario,
}) => {
  const storage = getBrowserStorage();
  const [progress, setProgress] = useState<ScenarioProgressState>(
    () =>
      loadScenarioProgress(storage, userId, vehicleId, scenario.id) ??
      createScenarioProgressState({ userId, vehicleId, scenarioId: scenario.id }),
  );
  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const complete = isScenarioProgressComplete(progress, scenario);
  const stepIndex = Math.min(
    progress.currentStepIndex,
    Math.max(scenario.decisionTree.length - 1, 0),
  );
  const currentStep = scenario.decisionTree[stepIndex];
  const selectedChoice = currentStep?.choices.find((choice) => choice.id === selectedChoiceId);
  const selectedPids = buildPidReadings(scenario.snapshot, scenario.id).filter((pid) =>
    scenario.relevantPidIds.includes(pid.id),
  );

  const handleChoice = (choiceId: string) => {
    const choice = currentStep?.choices.find((item) => item.id === choiceId);
    if (!choice) return;
    setSelectedChoiceId(choiceId);
    setMessage(
      choice.isCorrect
        ? 'Correct decision. Record it to advance to the next training step.'
        : 'Review the feedback and try another decision.',
    );
  };

  const handleAdvance = () => {
    if (!currentStep || !selectedChoice?.isCorrect) return;
    const result = advanceScenarioProgress(progress, scenario, currentStep.id);
    if (!result.advanced) {
      setMessage(result.message);
      return;
    }
    saveScenarioProgress(storage, result.progress);
    setProgress(result.progress);
    setSelectedChoiceId(null);
    setShowHint(false);
    setMessage('Decision recorded and scenario progress saved for this user, vehicle, and scenario.');
  };

  const handleRestart = () => {
    const fresh = createScenarioProgressState({ userId, vehicleId, scenarioId: scenario.id });
    saveScenarioProgress(storage, fresh);
    setProgress(fresh);
    setSelectedChoiceId(null);
    setShowHint(false);
    setMessage('Scenario training progress restarted.');
  };

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">{scenario.title}</h2>
            <p className="mt-1 text-slate-300">
              Simulated DTC: <span className="font-mono text-amber-300">{scenario.dtcCode}</span>
            </p>
          </div>
          <div className="rounded-md border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-cyan-100">
            {complete
              ? 'Scenario complete'
              : `Step ${Math.min(progress.completedStepIds.length + 1, scenario.decisionTree.length)} of ${scenario.decisionTree.length}`}
          </div>
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
            <h3 className="font-semibold text-slate-100">1. Customer complaint</h3>
            <p className="mt-1 text-slate-300">{scenario.complaint}</p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
            <h3 className="font-semibold text-slate-100">2. Initial inspection</h3>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-300">
              {scenario.initialInspection.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
            <h3 className="font-semibold text-slate-100">3. Simulated DTCs & interpretation</h3>
            <p className="mt-1 font-mono text-amber-200">
              {scenario.simulatedDtcCodes.join(', ')} (OBD-II Simulation Mode)
            </p>
            <p className="mt-1 text-slate-300">{scenario.dtcInterpretation}</p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
            <h3 className="font-semibold text-slate-100">4. Relevant simulated live data</h3>
            <div className="mt-1 grid grid-cols-2 gap-1.5">
              {selectedPids.map((pid) => (
                <div key={pid.id} className="rounded border border-slate-800 bg-slate-900 px-2 py-1">
                  <span className="text-slate-400">{pid.name}:</span>{' '}
                  <span className="font-mono text-cyan-200">
                    {pid.value} {pid.unit}
                  </span>
                </div>
              ))}
            </div>
            <p className="mt-1 text-[10px] text-slate-500">{SIMULATION_SOURCE_NOTE}</p>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-white">
            5–6. Decision tree — make the diagnostic choice
          </h3>
          {complete && (
            <button
              type="button"
              onClick={handleRestart}
              className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-slate-200 hover:bg-slate-800"
            >
              Restart scenario training
            </button>
          )}
        </div>

        {complete ? (
          <div className="mt-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-emerald-200">
            All scenario decisions are complete and saved. Review the required checks, root-cause
            confirmation, repair procedure references, and post-repair verification below.
          </div>
        ) : (
          currentStep && (
            <div className="mt-3 space-y-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-cyan-300">
                  {currentStep.title}
                </div>
                <p className="mt-1 text-sm text-slate-200">{currentStep.prompt}</p>
              </div>

              <div className="space-y-2">
                {currentStep.choices.map((choice) => {
                  const isSelected = selectedChoiceId === choice.id;
                  const locked = Boolean(selectedChoice?.isCorrect);
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      onClick={() => handleChoice(choice.id)}
                      disabled={locked && !isSelected}
                      aria-pressed={isSelected}
                      className={`block w-full rounded-lg border px-3 py-2 text-left transition ${
                        isSelected
                          ? choice.isCorrect
                            ? 'border-emerald-400 bg-emerald-500/15 text-emerald-100'
                            : 'border-rose-400 bg-rose-500/15 text-rose-100'
                          : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
                      } disabled:cursor-not-allowed disabled:opacity-50`}
                    >
                      {choice.label}
                    </button>
                  );
                })}
              </div>

              {selectedChoice && (
                <div
                  role="status"
                  className={`rounded-lg border p-3 ${
                    selectedChoice.isCorrect
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                  }`}
                >
                  {selectedChoice.feedback}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowHint((value) => !value)}
                  className="rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-200 hover:bg-slate-800"
                >
                  {showHint ? 'Hide hint' : 'Show hint'}
                </button>
                {selectedChoice?.isCorrect && (
                  <button
                    type="button"
                    onClick={handleAdvance}
                    className="rounded-md border border-cyan-500/60 bg-cyan-500/20 px-3 py-1.5 font-medium text-cyan-100 hover:bg-cyan-500/30"
                  >
                    {progress.completedStepIds.length + 1 >= scenario.decisionTree.length
                      ? 'Finish scenario step'
                      : 'Record decision & next step'}
                  </button>
                )}
              </div>
              {showHint && (
                <p className="rounded-md border border-slate-800 bg-slate-950 p-2.5 text-slate-300">
                  Hint: {currentStep.hint}
                </p>
              )}
            </div>
          )
        )}
        {message && (
          <p role="status" className="mt-3 text-[11px] text-slate-300">
            {message}
          </p>
        )}
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
          <h3 className="text-sm font-semibold text-white">7. Required diagnostic checks</h3>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-300">
            {scenario.requiredChecks.map((check) => (
              <li key={check}>{check}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
          <h3 className="text-sm font-semibold text-white">8. Root-cause confirmation</h3>
          <p className="mt-2 text-slate-300">{scenario.rootCauseConfirmation}</p>
          <h3 className="mt-4 text-sm font-semibold text-white">9. Repair procedure</h3>
          {scenario.repairProcedure.status === 'source_unavailable' && (
            <p
              role="alert"
              className="mt-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 font-semibold text-amber-200"
            >
              SOURCE NOT AVAILABLE — specific verified repair procedure page is not bundled.
            </p>
          )}
          <p className="mt-2 text-slate-300">{scenario.repairProcedure.summary}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {scenario.repairProcedure.references.map((reference) => (
              <ManualReferenceView key={`${reference.manualId}-${reference.pdfFilename}`} reference={reference} />
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
          <h3 className="text-sm font-semibold text-white">10. Post-repair verification</h3>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-300">
            {scenario.postRepairVerification.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
          <h3 className="text-sm font-semibold text-white">Sensor / circuit reference & sources</h3>
          <p className="mt-2 text-slate-300">{scenario.sensorReference}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {scenario.references.map((reference) => (
              <ManualReferenceView key={`${reference.manualId}-${reference.pdfFilename}`} reference={reference} />
            ))}
          </div>
          <p className="mt-2 text-[10px] text-slate-500">{SIMULATION_SOURCE_NOTE}</p>
        </div>
      </section>
    </div>
  );
};
