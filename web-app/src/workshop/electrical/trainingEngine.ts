import { buildDiagnosticExplanation } from './explanationEngine';
import { createFaultInstance, describeFault, type CreateFaultOptions } from './faults';
import { repairActionForFault } from './faultCatalog';
import { measureElectricalCircuit } from './measurementEngine';
import { solveElectricalCircuit } from './solver';
import type {
  CircuitSolution,
  DiagnosticExplanation,
  ElectricalFaultType,
  ElectricalKeyState,
  FaultInstance,
  InstructorScenarioPreset,
  MeasurementMode,
  MeasurementResult,
  RepairAction,
  RepairResult,
  TrainingRecord,
  VehicleElectricalConfiguration,
} from './types';

export interface TrainingEngineOptions {
  clock?: () => number;
}

export interface StartScenarioOptions {
  scenarioId?: string;
  keyState?: ElectricalKeyState;
  faultType?: ElectricalFaultType;
  targetId?: string;
  secondaryNodeId?: string;
  severity?: 'low' | 'medium' | 'high';
}

export interface DiagnosisFeedback {
  accepted: boolean;
  feedback: string;
  matchedFaultIds: string[];
  missingFaultIds: string[];
}

export const INSTRUCTOR_SCENARIO_PRESETS: readonly InstructorScenarioPreset[] = [
  {
    id: 'preset-weak-battery',
    title: 'Slow crank / weak battery',
    description: 'Customer reports slow cranking and dim lights. Battery is weak; verify with resting and cranking voltage tests.',
    faultType: 'weak_battery',
    defaultKeyState: 'crank',
    preferredTargetRole: 'battery',
    recommendedRepair: 'replace_battery',
  },
  {
    id: 'preset-failed-relay',
    title: 'Single click, no crank — relay',
    description: 'Starter relay clicks but starter does not run. Separate coil control from contact output.',
    faultType: 'failed_starter_relay',
    defaultKeyState: 'crank',
    preferredTargetRole: 'relay',
    recommendedRepair: 'replace_relay',
  },
  {
    id: 'preset-open-battery-cable',
    title: 'No power anywhere — open battery cable',
    description: 'No electrical loads work. Check battery positive cable continuity and voltage propagation.',
    faultType: 'open_circuit',
    defaultKeyState: 'run',
    preferredTargetRole: 'battery_positive',
    recommendedRepair: 'repair_wiring',
  },
  {
    id: 'preset-poor-ground',
    title: 'Slow crank — poor engine ground',
    description: 'Starter is slow and ground-side drop is excessive. Measure under load.',
    faultType: 'poor_ground',
    defaultKeyState: 'crank',
    preferredTargetRole: 'ground',
    recommendedRepair: 'repair_ground',
  },
  {
    id: 'preset-blown-main-fuse',
    title: 'No ignition power — blown main fuse',
    description: 'No ACC/RUN/START power. Check main fuse continuity and inspect for downstream shorts before replacing.',
    faultType: 'blown_fuse',
    defaultKeyState: 'run',
    preferredTargetRole: 'any_fuse',
    recommendedRepair: 'replace_fuse',
  },
  {
    id: 'preset-undercharging',
    title: 'Battery light / undercharging',
    description: 'Running voltage is too low. Measure battery and alternator B+ under running conditions.',
    faultType: 'alternator_undercharging',
    defaultKeyState: 'running',
    preferredTargetRole: 'alternator',
    recommendedRepair: 'replace_alternator',
  },
  {
    id: 'preset-overcharging',
    title: 'Overcharging warning',
    description: 'Running voltage is above the safe teaching range. Check regulator control.',
    faultType: 'alternator_overcharging',
    defaultKeyState: 'running',
    preferredTargetRole: 'alternator',
    recommendedRepair: 'replace_alternator',
  },
  {
    id: 'preset-charging-drop',
    title: 'Low charging current — voltage drop',
    description: 'Alternator output looks present but battery charging voltage/current is low. Perform a charging voltage-drop test.',
    faultType: 'charging_voltage_drop',
    defaultKeyState: 'running',
    preferredTargetRole: 'alternator_charge',
    recommendedRepair: 'repair_wiring',
  },
  {
    id: 'preset-ignition-switch',
    title: 'No ACC/RUN/START — ignition switch',
    description: 'Ignition positions do not power their circuits despite battery feed at the switch. Check switch outputs.',
    faultType: 'ignition_switch_fault',
    defaultKeyState: 'run',
    preferredTargetRole: 'ignition_switch',
    recommendedRepair: 'replace_ignition_switch',
  },
  {
    id: 'preset-starter-feed-high-resistance',
    title: 'Slow crank — high-resistance starter feed',
    description: 'Starter feed cable/connection has high resistance. Compare voltage drop and cranking current with healthy reference.',
    faultType: 'high_resistance',
    defaultKeyState: 'crank',
    preferredTargetRole: 'starter_feed',
    recommendedRepair: 'repair_wiring',
  },
  {
    id: 'preset-short-to-ground',
    title: 'Main fuse blows — short to ground',
    description: 'Main fuse opens when ignition loads are energized. Find the short before replacing the fuse.',
    faultType: 'short_to_ground',
    defaultKeyState: 'run',
    recommendedRepair: 'repair_wiring',
  },
  {
    id: 'preset-starter-motor-slow',
    title: 'Slow crank — starter motor',
    description: 'Relay output is present but cranking current is below normal and cranking is slow.',
    faultType: 'starter_motor_fault',
    defaultKeyState: 'crank',
    preferredTargetRole: 'starter',
    recommendedRepair: 'replace_starter',
  },
];

function resolvePresetTarget(
  config: VehicleElectricalConfiguration,
  preset: InstructorScenarioPreset,
): string | undefined {
  const role = preset.preferredTargetRole;
  if (!role) return undefined;
  switch (role) {
    case 'any_fuse': {
      const main = config.fuses.find((fuse) => fuse.componentId.includes('main-fuse')) ?? config.fuses[0];
      return main?.componentId;
    }
    case 'relay':
      return config.relays[0]?.componentId;
    case 'starter':
      return config.starter.componentId;
    case 'battery':
      return config.battery.componentId;
    case 'alternator':
      return config.alternator.componentId;
    case 'ignition_switch':
      return config.ignitionSwitch.componentId;
    case 'ground':
      return config.wires.find((wire) => wire.role === 'ground_strap')?.id;
    default: {
      const wire = config.wires.find((item) => item.role === role);
      return wire?.id;
    }
  }
}

export function createFaultFromPreset(
  config: VehicleElectricalConfiguration,
  preset: InstructorScenarioPreset,
): FaultInstance {
  return createFaultInstance(config, preset.faultType, resolvePresetTarget(config, preset));
}

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function evaluateDiagnosis(
  config: VehicleElectricalConfiguration,
  faults: FaultInstance[],
  text: string,
): DiagnosisFeedback {
  const submitted = normalizeText(text);
  if (faults.length === 0) {
    const accepted = submitted.length > 0;
    return {
      accepted,
      feedback: accepted
        ? 'No fault is active in this scenario; your note was recorded.'
        : 'Enter a short diagnosis note before submitting.',
      matchedFaultIds: [],
      missingFaultIds: [],
    };
  }
  if (submitted.length === 0) {
    return {
      accepted: false,
      feedback: 'Enter a diagnosis describing the fault and affected component/wire.',
      matchedFaultIds: [],
      missingFaultIds: faults.map((fault) => fault.instanceId),
    };
  }

  const matchedFaultIds: string[] = [];
  const missingFaultIds: string[] = [];
  for (const fault of faults) {
    const tokens = new Set<string>();
    const labelWords = normalizeText(
      describeFault(fault, config).replace(/^[^:]+:\s*/, ''),
    ).split(' ');
    for (const word of labelWords) {
      if (word.length >= 3) tokens.add(word);
    }
    const typeWords = normalizeText(fault.type.replace(/_/g, ' ')).split(' ');
    for (const word of typeWords) {
      if (word.length >= 4) tokens.add(word);
    }
    const matched = Array.from(tokens).some((token) => submitted.includes(token));
    if (matched) matchedFaultIds.push(fault.instanceId);
    else missingFaultIds.push(fault.instanceId);
  }
  const accepted = missingFaultIds.length === 0;
  return {
    accepted,
    feedback: accepted
      ? 'Diagnosis recorded: it identifies the simulated fault location/type. Proceed to repair and verify.'
      : 'Diagnosis recorded, but it does not yet identify every active fault or its affected component/wire.',
    matchedFaultIds,
    missingFaultIds,
  };
}

/**
 * Session-isolated training and assessment engine. Each instance owns its own
 * key state, faults, test log, hints, repair attempts and record; nothing is
 * persisted to a backend or shared across sessions.
 */
export class ElectricalTrainingEngine {
  readonly config: VehicleElectricalConfiguration;
  private readonly clock: () => number;
  private faults: FaultInstance[] = [];
  private keyState: ElectricalKeyState = 'off';
  private scenarioId = 'free-play';
  private startedAtMs: number;
  private tests: MeasurementResult[] = [];
  private diagnosisSubmitted: string | null = null;
  private diagnosisFeedback: DiagnosisFeedback | null = null;
  private repairsAttempted: TrainingRecord['repairsAttempted'] = [];
  private hintsUsed = 0;
  private outcome: TrainingRecord['outcome'] = 'in_progress';
  private lastRepairResult: RepairResult | null = null;

  constructor(config: VehicleElectricalConfiguration, options: TrainingEngineOptions = {}) {
    this.config = config;
    this.clock = options.clock ?? (() => Date.now());
    this.startedAtMs = this.clock();
  }

  getKeyState(): ElectricalKeyState {
    return this.keyState;
  }

  getFaults(): FaultInstance[] {
    return [...this.faults];
  }

  getScenarioId(): string {
    return this.scenarioId;
  }

  getRecordOutcome(): TrainingRecord['outcome'] {
    return this.outcome;
  }

  getLastRepairResult(): RepairResult | null {
    return this.lastRepairResult;
  }

  getDiagnosisFeedback(): DiagnosisFeedback | null {
    return this.diagnosisFeedback;
  }

  solve(): CircuitSolution {
    return solveElectricalCircuit(this.config, {
      keyState: this.keyState,
      faults: this.faults,
    });
  }

  resetScenario(options: { keepKeyState?: boolean } = {}): void {
    this.faults = [];
    this.scenarioId = 'free-play';
    this.tests = [];
    this.diagnosisSubmitted = null;
    this.diagnosisFeedback = null;
    this.repairsAttempted = [];
    this.hintsUsed = 0;
    this.outcome = 'in_progress';
    this.lastRepairResult = null;
    this.startedAtMs = this.clock();
    if (!options.keepKeyState) this.keyState = 'off';
  }

  startScenario(options: StartScenarioOptions = {}): FaultInstance | null {
    this.resetScenario();
    this.scenarioId = options.scenarioId ?? 'custom-scenario';
    this.keyState = options.keyState ?? 'off';
    let fault: FaultInstance | null = null;
    if (options.faultType) {
      fault = this.injectFault(options.faultType, options.targetId, {
        secondaryNodeId: options.secondaryNodeId,
        severity: options.severity,
      });
    }
    return fault;
  }

  startPreset(presetId: string): { preset: InstructorScenarioPreset; fault: FaultInstance | null } {
    const preset = INSTRUCTOR_SCENARIO_PRESETS.find((item) => item.id === presetId);
    if (!preset) throw new Error(`Unknown instructor preset: ${presetId}`);
    const fault = createFaultFromPreset(this.config, preset);
    this.resetScenario();
    this.scenarioId = preset.id;
    this.keyState = preset.defaultKeyState;
    this.faults = [fault];
    return { preset, fault };
  }

  setKeyState(state: ElectricalKeyState): CircuitSolution {
    this.keyState = state;
    return this.solve();
  }

  injectFault(
    type: ElectricalFaultType,
    targetId?: string,
    options: Omit<CreateFaultOptions, 'instanceId'> = {},
  ): FaultInstance {
    const fault = createFaultInstance(this.config, type, targetId, options);
    this.faults.push(fault);
    this.outcome = 'in_progress';
    this.lastRepairResult = null;
    return fault;
  }

  addFaultInstance(fault: FaultInstance): void {
    this.faults.push(fault);
    this.outcome = 'in_progress';
    this.lastRepairResult = null;
  }

  removeFault(instanceId?: string): void {
    this.faults = instanceId
      ? this.faults.filter((fault) => fault.instanceId !== instanceId)
      : [];
    if (this.outcome === 'repaired') this.outcome = 'in_progress';
    this.lastRepairResult = null;
  }

  measure(
    mode: MeasurementMode,
    redNodeId: string,
    blackNodeId: string,
  ): MeasurementResult {
    const solution = this.solve();
    const result = measureElectricalCircuit(this.config, solution, {
      mode,
      redNodeId,
      blackNodeId,
    });
    this.tests.push(result);
    return result;
  }

  getExplanation(lang: 'en' | 'am' = 'en'): DiagnosticExplanation {
    return buildDiagnosticExplanation(this.config, this.solve(), this.faults, lang);
  }

  requestHint(lang: 'en' | 'am' = 'en'): string {
    const explanation = this.getExplanation(lang);
    const hint = explanation.hints[Math.min(this.hintsUsed, explanation.hints.length - 1)];
    this.hintsUsed += 1;
    return hint;
  }

  submitDiagnosis(text: string): DiagnosisFeedback {
    this.diagnosisSubmitted = text.trim();
    this.diagnosisFeedback = evaluateDiagnosis(this.config, this.faults, this.diagnosisSubmitted);
    return this.diagnosisFeedback;
  }

  private compareToHealthy(solution: CircuitSolution): { healthy: boolean; issues: string[] } {
    const issues: string[] = [];
    const baseline = solveElectricalCircuit(this.config, {
      keyState: this.keyState,
      faults: [],
    });

    const openFuses = Object.values(solution.fuseStates).filter((fuse) => fuse.blown);
    if (openFuses.length > 0) {
      issues.push(`Open protection remains: ${openFuses.map((fuse) => fuse.label).join(', ')}.`);
    }
    if (Math.abs(solution.battery.voltageV - baseline.battery.voltageV) > 0.15) {
      issues.push(
        `Battery voltage ${solution.battery.voltageV.toFixed(2)} V differs from healthy reference ${baseline.battery.voltageV.toFixed(2)} V.`,
      );
    }
    if (this.keyState === 'crank') {
      if (!solution.starter.outcome || solution.starter.outcome.outcome !== baseline.starter.outcome?.outcome) {
        issues.push(
          `Crank outcome is "${solution.starter.outcome?.outcome ?? 'none'}" instead of "${baseline.starter.outcome?.outcome ?? 'none'}".`,
        );
      }
      if (Math.abs(solution.starter.currentA - baseline.starter.currentA) > 15) {
        issues.push(
          `Starter current ${solution.starter.currentA.toFixed(1)} A differs from healthy reference ${baseline.starter.currentA.toFixed(1)} A.`,
        );
      }
    }
    if (this.keyState === 'running') {
      if (Math.abs(solution.alternator.outputVoltageV - baseline.alternator.outputVoltageV) > 0.25) {
        issues.push(
          `Alternator output ${solution.alternator.outputVoltageV.toFixed(2)} V differs from healthy reference ${baseline.alternator.outputVoltageV.toFixed(2)} V.`,
        );
      }
    }
    if (Math.abs(solution.ground.dropV - baseline.ground.dropV) > 0.08) {
      issues.push(
        `Ground-side drop ${solution.ground.dropV.toFixed(3)} V differs from healthy reference ${baseline.ground.dropV.toFixed(3)} V.`,
      );
    }
    for (const node of this.config.nodes) {
      const value = solution.nodeVoltages[node.id] ?? 0;
      const reference = baseline.nodeVoltages[node.id] ?? 0;
      if (Math.abs(value - reference) > 0.3) {
        issues.push(`${node.id} is ${value.toFixed(2)} V vs healthy ${reference.toFixed(2)} V.`);
      }
    }
    return { healthy: issues.length === 0, issues };
  }

  /**
   * Attempt a repair action. A repair is never marked successful merely
   * because a button was clicked: the engine removes the matching fault (if
   * any), re-solves the circuit, and verifies it against the healthy baseline.
   */
  attemptRepair(action: RepairAction, targetFaultId?: string): RepairResult {
    const currentSolution = this.solve();
    const activeFaults = this.faults;
    let matching: FaultInstance[] = [];

    if (targetFaultId) {
      const target = activeFaults.find((fault) => fault.instanceId === targetFaultId);
      if (target && repairActionForFault(target.type) === action) {
        matching = [target];
      }
    } else {
      matching = activeFaults.filter((fault) => repairActionForFault(fault.type) === action);
    }

    if (matching.length === 0) {
      const autoBlown = currentSolution.triggeredAutoBlownFuseIds.length > 0;
      let outcome: RepairResult['outcome'] = 'incorrect_repair';
      let message = `Repair action "${action}" does not correct any active fault in this scenario. Inspect the circuit and choose the repair that matches the failed component or wiring.`;
      if (action === 'replace_fuse' && autoBlown) {
        outcome = 'recurring_fault';
        message =
          'Fuse replacement alone will not fix this scenario: the underlying overcurrent fault is still present, so the protection device auto-opens again. Find and repair the short first.';
      }
      const residualFaultInstanceIds = activeFaults.map((fault) => fault.instanceId);
      this.repairsAttempted.push({
        faultInstanceId: null,
        action,
        outcome,
        verified: false,
        message,
      });
      this.outcome = 'not_repaired';
      const result: RepairResult = {
        applied: false,
        verified: false,
        outcome,
        message,
        residualFaultInstanceIds,
        solution: currentSolution,
      };
      this.lastRepairResult = result;
      return result;
    }

    const repaired = matching[0];
    this.faults = this.faults.filter((fault) => fault.instanceId !== repaired.instanceId);
    const afterSolution = this.solve();
    const residualFaultInstanceIds = this.faults.map((fault) => fault.instanceId);
    let result: RepairResult;

    if (residualFaultInstanceIds.length > 0) {
      const message = `Applied "${action}" to ${describeFault(repaired, this.config)}, but ${residualFaultInstanceIds.length} fault(s) remain. Verification is not yet possible.`;
      result = {
        applied: true,
        verified: false,
        outcome: 'incomplete_repair',
        message,
        residualFaultInstanceIds,
        solution: afterSolution,
      };
    } else {
      const verification = this.compareToHealthy(afterSolution);
      if (verification.healthy) {
        const message = `Applied "${action}" for ${describeFault(repaired, this.config)}. Re-simulation matches the healthy baseline for key state "${this.keyState}". Repair verified.`;
        result = {
          applied: true,
          verified: true,
          outcome: 'repaired',
          message,
          residualFaultInstanceIds: [],
          solution: afterSolution,
        };
      } else {
        const autoBlown =
          afterSolution.triggeredAutoBlownFuseIds.length > 0 ||
          Object.values(afterSolution.fuseStates).some((fuse) => fuse.blown);
        const outcome: RepairResult['outcome'] = autoBlown ? 'recurring_fault' : 'incomplete_repair';
        const message = `Applied "${action}", but verification against the healthy baseline failed: ${verification.issues.join(' ')}`;
        result = {
          applied: true,
          verified: false,
          outcome,
          message,
          residualFaultInstanceIds: [],
          solution: afterSolution,
        };
      }
    }

    this.repairsAttempted.push({
      faultInstanceId: repaired.instanceId,
      action,
      outcome: result.outcome,
      verified: result.verified,
      message: result.message,
    });
    this.outcome = result.verified ? 'repaired' : 'not_repaired';
    this.lastRepairResult = result;
    return result;
  }

  getRecord(): TrainingRecord {
    // Multi-step repairs (incomplete_repair) are not penalized: they are a
    // legitimate stage when several faults are active. Wrong actions and
    // recurring faults (for example replacing a fuse without clearing a short)
    // are penalized.
    const penalizedRepairs = this.repairsAttempted.filter(
      (attempt) => attempt.outcome === 'incorrect_repair' || attempt.outcome === 'recurring_fault',
    ).length;
    const completed = this.outcome === 'repaired';
    const score = completed
      ? Math.max(0, 100 - this.hintsUsed * 10 - penalizedRepairs * 15)
      : 0;
    return {
      scenarioId: this.scenarioId,
      circuitId: this.config.circuitId,
      faultInstanceIds: this.faults.map((fault) => fault.instanceId),
      testsPerformed: [...this.tests],
      diagnosisSubmitted: this.diagnosisSubmitted,
      repairsAttempted: [...this.repairsAttempted],
      hintsUsed: this.hintsUsed,
      attempts: this.repairsAttempted.length,
      score,
      startedAtMs: this.startedAtMs,
      elapsedMs: Math.max(0, this.clock() - this.startedAtMs),
      completed,
      outcome: this.outcome,
    };
  }
}

export function createTrainingEngine(
  config: VehicleElectricalConfiguration,
  options?: TrainingEngineOptions,
): ElectricalTrainingEngine {
  return new ElectricalTrainingEngine(config, options);
}
