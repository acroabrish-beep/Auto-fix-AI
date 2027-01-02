import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CircleDot,
  GraduationCap,
  Info,
  Lightbulb,
  RotateCcw,
  ShieldCheck,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  EXPLANATION_SECTION_LABELS,
  FAULT_TYPES,
  INSTRUCTOR_SCENARIO_PRESETS,
  createTrainingEngine,
  defaultFaultTargetId,
  describeFault,
  faultTargetKind,
  getFaultCatalogEntry,
  getVehicleElectricalConfig,
  listFaultTargets,
  measurementModeLabel,
  repairActionForFault,
  type CircuitNodeDefinition,
  type ComponentDefinition,
  type ConnectorDefinition,
  type ElectricalFaultType,
  type ElectricalKeyState,
  type MeasurementMode,
  type MeasurementResult,
  type RepairAction,
  type SchematicPoint,
  type VehicleElectricalConfiguration,
  type VehicleId,
  type WireDefinition,
  type WireRole,
} from './index';
import { ELECTRICAL_KEY_STATES } from './topology';
import {
  resolveSceneSelection,
  selectionMatchesScene,
  type ElectricalSceneSelection,
} from './sceneMapping';

export type { ElectricalSceneSelection } from './sceneMapping';

export interface SharedElectricalWorkbenchProps {
  vehicleId: VehicleId;
  language?: 'en' | 'am';
  onSelectSceneObject?: (selection: ElectricalSceneSelection) => void;
  /**
   * 3D component/harness/connector ID currently selected by the host page.
   * The workbench maps it back to the shared schematic without overwriting
   * selections that originated from a schematic click.
   */
  selectedSceneId?: string | null;
  className?: string;
}

type Selection = {
  kind: ElectricalSceneSelection['kind'];
  id: string;
};

const KEY_STATE_LABELS: Record<ElectricalKeyState, string> = {
  off: 'OFF',
  acc: 'ACC',
  run: 'RUN',
  crank: 'START/CRANK',
  running: 'RUNNING',
};

const MEASUREMENT_MODES: MeasurementMode[] = [
  'dc_voltage',
  'resistance',
  'continuity',
  'voltage_drop',
  'ground_test',
];

const REPAIR_ACTIONS: Array<{ id: RepairAction; label: string }> = [
  { id: 'repair_wiring', label: 'Repair wiring / terminal' },
  { id: 'repair_ground', label: 'Repair ground strap / ground' },
  { id: 'replace_fuse', label: 'Replace fuse / fusible link' },
  { id: 'replace_relay', label: 'Replace relay' },
  { id: 'replace_starter', label: 'Replace starter motor' },
  { id: 'replace_battery', label: 'Charge / replace battery' },
  { id: 'replace_alternator', label: 'Replace alternator / regulator' },
  { id: 'replace_ignition_switch', label: 'Replace ignition switch' },
];

const WIRE_ROLE_COLORS: Record<WireRole, string> = {
  battery_positive: '#ef4444',
  battery_negative: '#94a3b8',
  fusible_to_main: '#fb7185',
  alternator_charge: '#38bdf8',
  starter_feed: '#f59e0b',
  ground_strap: '#64748b',
  obd_power: '#a78bfa',
};

const NODE_KIND_COLORS: Record<CircuitNodeDefinition['kind'], string> = {
  power: '#f97316',
  ground: '#94a3b8',
  switched: '#22d3ee',
  signal: '#a78bfa',
  load: '#34d399',
};

const COMPONENT_SYMBOLS: Record<ComponentDefinition['kind'], string> = {
  battery: 'BAT',
  cable: 'CABLE',
  ground: 'GND',
  fuse: 'FUSE',
  relay: 'RELAY',
  switch: 'KEY SW',
  starter: 'START',
  alternator: 'ALT',
  regulator: 'REG',
  load: 'LOAD',
  ecu: 'ECU',
  obd: 'OBD',
  connector: 'CONN',
};

const MEASUREMENT_TONES: Record<MeasurementResult['status'], string> = {
  normal: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-100',
  low: 'border-amber-400/30 bg-amber-400/10 text-amber-100',
  high: 'border-red-400/30 bg-red-400/10 text-red-100',
  open: 'border-amber-400/30 bg-amber-400/10 text-amber-100',
  continuity: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-100',
  no_continuity: 'border-amber-400/30 bg-amber-400/10 text-amber-100',
  invalid: 'border-slate-500/40 bg-slate-500/10 text-slate-300',
  fault: 'border-red-400/30 bg-red-400/10 text-red-100',
};

function shortLabel(label: string, maxLength = 18): string {
  return label.length > maxLength ? `${label.slice(0, maxLength - 1)}...` : label;
}

function wirePath(
  wire: WireDefinition,
  nodeById: Map<string, CircuitNodeDefinition>,
): string {
  const from = nodeById.get(wire.fromNodeId)?.schematicPosition;
  const to = nodeById.get(wire.toNodeId)?.schematicPosition;
  const points: SchematicPoint[] = [];
  if (from) points.push(from);
  for (const waypoint of wire.schematicWaypoints ?? []) points.push(waypoint);
  if (to) points.push(to);
  if (points.length < 2) return '';
  return points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
    .join(' ');
}

function nodeLabelAnchor(node: CircuitNodeDefinition): {
  anchor: 'start' | 'middle' | 'end';
  dx: number;
} {
  if (node.schematicPosition.x <= 120) return { anchor: 'start', dx: 10 };
  if (node.schematicPosition.x >= 950) return { anchor: 'end', dx: -10 };
  return { anchor: 'middle', dx: 0 };
}

function formatElapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

function outcomeTone(outcome: string): string {
  switch (outcome) {
    case 'repaired':
      return 'border-emerald-400/35 bg-emerald-400/10 text-emerald-100';
    case 'incorrect_repair':
      return 'border-red-400/35 bg-red-400/10 text-red-100';
    case 'recurring_fault':
      return 'border-amber-400/35 bg-amber-400/10 text-amber-100';
    case 'incomplete_repair':
      return 'border-cyan-400/30 bg-cyan-400/10 text-cyan-100';
    default:
      return 'border-white/10 bg-white/5 text-slate-300';
  }
}

function metricToneForComponent(state: string | undefined): string {
  switch (state) {
    case 'ok':
    case 'charging':
    case 'energized':
      return 'border-emerald-400/25 bg-emerald-400/[0.06]';
    case 'weak':
    case 'undercharging':
    case 'inactive':
      return 'border-amber-400/25 bg-amber-400/[0.06]';
    case 'failed':
    case 'faulted':
    case 'blown':
    case 'open':
    case 'overcharging':
      return 'border-red-400/25 bg-red-400/[0.06]';
    default:
      return 'border-white/10 bg-white/[0.03]';
  }
}

function faultTargetHint(type: ElectricalFaultType): string {
  return getFaultCatalogEntry(type).defaultTargetHint;
}

/**
 * Shared interactive electrical workbench for the Vitz XP130, Corolla 2004 and
 * standalone Circuit Twin route. Every reading and state change comes from the
 * shared deterministic training/solver engines; nothing here talks to a real
 * vehicle, scan tool, OEM database or backend persistence layer.
 */
export const SharedElectricalWorkbench: React.FC<SharedElectricalWorkbenchProps> = ({
  vehicleId,
  language: initialLanguage = 'en',
  onSelectSceneObject,
  selectedSceneId = null,
  className = '',
}) => {
  const config = getVehicleElectricalConfig(vehicleId);
  const engine = useMemo(() => createTrainingEngine(config), [config]);

  const [language, setLanguage] = useState<'en' | 'am'>(initialLanguage);
  const [role, setRole] = useState<'student' | 'instructor'>('student');
  const [revision, setRevision] = useState(0);
  const bump = (): void => setRevision((value) => value + 1);

  const [selected, setSelected] = useState<Selection | null>(null);
  const selectedRef = useRef<Selection | null>(selected);
  selectedRef.current = selected;
  const [activeProbe, setActiveProbe] = useState<'red' | 'black' | null>(null);
  const [redNodeId, setRedNodeId] = useState('BAT_POS');
  const [blackNodeId, setBlackNodeId] = useState('BAT_NEG');
  const [measurementMode, setMeasurementMode] = useState<MeasurementMode>('dc_voltage');
  const [lastMeasurement, setLastMeasurement] = useState<MeasurementResult | null>(null);

  const [faultType, setFaultType] = useState<ElectricalFaultType>(FAULT_TYPES[0]);
  const [targetId, setTargetId] = useState(() => defaultFaultTargetId(config, FAULT_TYPES[0]) ?? '');
  const [secondaryNodeId, setSecondaryNodeId] = useState('');
  const [faultError, setFaultError] = useState<string | null>(null);
  const [presetId, setPresetId] = useState(INSTRUCTOR_SCENARIO_PRESETS[0]?.id ?? '');

  const [diagnosisText, setDiagnosisText] = useState('');
  const [explanationOpen, setExplanationOpen] = useState(false);

  useEffect(() => {
    setLanguage(initialLanguage);
  }, [initialLanguage]);

  useEffect(() => {
    const firstType = FAULT_TYPES[0];
    setSelected(null);
    setActiveProbe(null);
    setRedNodeId('BAT_POS');
    setBlackNodeId('BAT_NEG');
    setMeasurementMode('dc_voltage');
    setLastMeasurement(null);
    setFaultType(firstType);
    setTargetId(defaultFaultTargetId(config, firstType) ?? '');
    setSecondaryNodeId('');
    setFaultError(null);
    setDiagnosisText('');
    setExplanationOpen(false);
    bump();
  }, [config]);

  useEffect(() => {
    if (!selectedSceneId) return;
    if (selectionMatchesScene(config, selectedRef.current, selectedSceneId)) return;
    const resolved = resolveSceneSelection(config, selectedSceneId);
    setSelected((previous) => {
      if (previous?.kind === resolved?.kind && previous?.id === resolved?.id) return previous;
      return resolved;
    });
  }, [config, selectedSceneId]);

  const solution = useMemo(() => engine.solve(), [engine, revision]);
  const faults = useMemo(() => engine.getFaults(), [engine, revision]);
  const record = useMemo(() => engine.getRecord(), [engine, revision]);
  const explanation = useMemo(() => engine.getExplanation(language), [engine, revision, language]);
  const diagnosisFeedback = engine.getDiagnosisFeedback();
  const lastRepair = engine.getLastRepairResult();

  const nodeById = useMemo(
    () => new Map(config.nodes.map((node) => [node.id, node])),
    [config],
  );
  const targetOptions = useMemo(() => listFaultTargets(config, faultType), [config, faultType]);
  const targetKind = faultTargetKind(faultType);
  const hideAssessmentFaults = role === 'student' && record.scenarioId.startsWith('preset-');
  const instructorModeLocked = hideAssessmentFaults && !record.completed;
  const assessmentDebriefLocked = instructorModeLocked;
  const showExplanation = role === 'instructor' || (explanationOpen && !assessmentDebriefLocked);

  const notifyScene = (
    kind: ElectricalSceneSelection['kind'],
    id: string,
    label: string,
    sceneObjectIds: string[],
    harnessRouteIds: string[],
  ): void => {
    onSelectSceneObject?.({
      kind,
      id,
      label,
      sceneObjectIds: Array.from(new Set(sceneObjectIds.filter(Boolean))),
      harnessRouteIds: Array.from(new Set(harnessRouteIds.filter(Boolean))),
    });
  };

  const selectNode = (node: CircuitNodeDefinition): void => {
    setSelected({ kind: 'node', id: node.id });
    if (activeProbe) {
      if (activeProbe === 'red') setRedNodeId(node.id);
      else setBlackNodeId(node.id);
      setActiveProbe(null);
    }
    notifyScene('node', node.id, node.label, node.scenePartIds, []);
  };

  const selectWire = (wire: WireDefinition): void => {
    setSelected({ kind: 'wire', id: wire.id });
    notifyScene('wire', wire.id, wire.label, wire.sceneObjectIds, wire.harnessRouteIds);
  };

  const selectComponent = (component: ComponentDefinition): void => {
    setSelected({ kind: 'component', id: component.id });
    notifyScene(
      'component',
      component.id,
      component.label,
      component.sceneObjectIds,
      component.harnessRouteIds,
    );
  };

  const selectConnector = (connector: ConnectorDefinition): void => {
    setSelected({ kind: 'connector', id: connector.id });
    notifyScene('connector', connector.id, connector.label, connector.sceneObjectIds, []);
  };

  const handleKeyState = (nextState: ElectricalKeyState): void => {
    engine.setKeyState(nextState);
    setLastMeasurement(null);
    bump();
  };

  const runMeasurement = (mode: MeasurementMode, red: string, black: string): void => {
    setMeasurementMode(mode);
    setRedNodeId(red);
    setBlackNodeId(black);
    const result = engine.measure(mode, red, black);
    setLastMeasurement(result);
    bump();
  };

  const handleRunSelectedMeasurement = (): void => {
    runMeasurement(measurementMode, redNodeId, blackNodeId);
  };

  const handleFaultTypeChange = (nextType: ElectricalFaultType): void => {
    setFaultType(nextType);
    setTargetId(defaultFaultTargetId(config, nextType) ?? listFaultTargets(config, nextType)[0]?.id ?? '');
    setSecondaryNodeId('');
    setFaultError(null);
  };

  const handleInjectFault = (): void => {
    if (hideAssessmentFaults) return;
    try {
      engine.injectFault(faultType, targetId || undefined, {
        secondaryNodeId:
          targetKind === 'node_pair' && secondaryNodeId ? secondaryNodeId : undefined,
      });
      setFaultError(null);
      setLastMeasurement(null);
      bump();
    } catch (error) {
      setFaultError(error instanceof Error ? error.message : String(error));
    }
  };

  const handleRemoveFault = (instanceId: string): void => {
    if (hideAssessmentFaults) return;
    engine.removeFault(instanceId);
    setLastMeasurement(null);
    bump();
  };

  const handleClearFaults = (): void => {
    if (hideAssessmentFaults) return;
    engine.removeFault();
    setLastMeasurement(null);
    bump();
  };

  const handleLoadPreset = (): void => {
    if (!presetId) return;
    try {
      const { preset } = engine.startPreset(presetId);
      setFaultType(preset.faultType);
      setTargetId(defaultFaultTargetId(config, preset.faultType) ?? '');
      setSecondaryNodeId('');
      setFaultError(null);
      setLastMeasurement(null);
      setDiagnosisText('');
      bump();
    } catch (error) {
      setFaultError(error instanceof Error ? error.message : String(error));
    }
  };

  const handleRepair = (action: RepairAction, targetFaultId?: string): void => {
    engine.attemptRepair(action, targetFaultId);
    setLastMeasurement(null);
    bump();
  };

  const handleRequestHint = (): void => {
    engine.requestHint(language);
    bump();
  };

  const handleSubmitDiagnosis = (): void => {
    engine.submitDiagnosis(diagnosisText);
    bump();
  };

  const handleResetSession = (): void => {
    engine.resetScenario();
    const firstType = FAULT_TYPES[0];
    setSelected(null);
    setActiveProbe(null);
    setRedNodeId('BAT_POS');
    setBlackNodeId('BAT_NEG');
    setMeasurementMode('dc_voltage');
    setLastMeasurement(null);
    setFaultType(firstType);
    setTargetId(defaultFaultTargetId(config, firstType) ?? '');
    setPresetId(INSTRUCTOR_SCENARIO_PRESETS[0]?.id ?? '');
    setSecondaryNodeId('');
    setFaultError(null);
    setDiagnosisText('');
    setExplanationOpen(false);
    bump();
  };

  const selectedNode = selected?.kind === 'node' ? nodeById.get(selected.id) : undefined;
  const selectedWire =
    selected?.kind === 'wire' ? config.wires.find((wire) => wire.id === selected.id) : undefined;
  const selectedComponent =
    selected?.kind === 'component'
      ? config.components.find((component) => component.id === selected.id)
      : undefined;
  const selectedConnector =
    selected?.kind === 'connector'
      ? config.connectors.find((connector) => connector.id === selected.id)
      : undefined;
  const selectedComponentConnectors = selectedComponent
    ? config.connectors.filter((connector) => connector.componentId === selectedComponent.id)
    : [];

  const metricCards = [
    {
      label: 'Battery',
      value: `${solution.battery.voltageV.toFixed(2)} V`,
      detail: `${solution.battery.state} · ${Math.abs(solution.battery.dischargeCurrentA).toFixed(1)} A ${
        solution.battery.dischargeCurrentA >= 0 ? 'supply' : 'charge'
      }`,
      tone: metricToneForComponent(solution.battery.state),
    },
    {
      label: 'Starter',
      value: `${solution.starter.currentA.toFixed(1)} A`,
      detail: `motor ${solution.starter.motorVoltageV.toFixed(2)} V${
        solution.starter.outcome ? ` · ${solution.starter.outcome.outcome}` : ''
      }`,
      tone: metricToneForComponent(
        solution.starter.outcome
          ? solution.starter.outcome.outcome === 'started'
            ? 'ok'
            : 'failed'
          : 'inactive',
      ),
    },
    {
      label: 'Alternator',
      value: `${solution.alternator.outputVoltageV.toFixed(2)} V`,
      detail: `${solution.alternator.outputCurrentA.toFixed(1)} A · ${solution.alternator.state}`,
      tone: metricToneForComponent(solution.alternator.state),
    },
    {
      label: 'Ground drop',
      value: `${solution.ground.dropV.toFixed(3)} V`,
      detail: solution.ground.ok ? 'within educational limit' : 'excessive — inspect ground path',
      tone: solution.ground.ok
        ? 'border-emerald-400/25 bg-emerald-400/[0.06]'
        : 'border-red-400/25 bg-red-400/[0.06]',
    },
  ];

  const currentHint =
    record.hintsUsed > 0
      ? explanation.hints[Math.min(record.hintsUsed - 1, explanation.hints.length - 1)]
      : null;

  const renderSelectedDetails = (): React.ReactNode => {
    if (!selected) {
      return (
        <p className="text-[10px] leading-relaxed text-slate-500">
          Click a node, wire or component in the schematic to inspect its simulated state and
          mapped 3D scene IDs. Connectors can be opened from their parent component.
        </p>
      );
    }
    if (selectedNode) {
      return (
        <div className="space-y-1 text-[10px] text-slate-300">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-white">{selectedNode.label}</span>
            <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9px] text-cyan-200">
              {selectedNode.id}
            </span>
          </div>
          <p>
            Simulated voltage: <span className="font-mono text-cyan-200">{(solution.nodeVoltages[selectedNode.id] ?? 0).toFixed(2)} V</span> · kind: {selectedNode.kind} · test point:{' '}
            {selectedNode.testPoint ? 'yes' : 'no'}
          </p>
          {selectedNode.notes && <p className="text-slate-400">{selectedNode.notes}</p>}
          <p className="text-slate-500">
            3D scene mapping: {selectedNode.scenePartIds.length > 0 ? selectedNode.scenePartIds.join(', ') : 'none'}
          </p>
        </div>
      );
    }
    if (selectedWire) {
      const wireState = solution.wireStates[selectedWire.id];
      return (
        <div className="space-y-1 text-[10px] text-slate-300">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-white">{selectedWire.label}</span>
            <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9px] text-cyan-200">
              {selectedWire.role}
            </span>
          </div>
          <p>
            {selectedWire.fromNodeId} → {selectedWire.toNodeId} · R nominal{' '}
            <span className="font-mono">{selectedWire.nominalResistanceOhm.toFixed(4)} Ω</span>
          </p>
          {wireState && (
            <p>
              Simulated drop <span className="font-mono">{wireState.voltageDropV.toFixed(3)} V</span> · current{' '}
              <span className="font-mono">{wireState.currentA.toFixed(2)} A</span> ·{' '}
              {wireState.open
                ? 'OPEN'
                : hideAssessmentFaults
                  ? 'fault metadata hidden'
                  : wireState.faulted
                    ? 'FAULTED'
                    : 'normal'}
            </p>
          )}
          <p className="text-slate-500">
            Scene objects: {selectedWire.sceneObjectIds.length > 0 ? selectedWire.sceneObjectIds.join(', ') : 'none'} · harness routes:{' '}
            {selectedWire.harnessRouteIds.length > 0 ? selectedWire.harnessRouteIds.join(', ') : 'none'}
          </p>
          {selectedWire.notes && <p className="text-slate-400">{selectedWire.notes}</p>}
        </div>
      );
    }
    if (selectedComponent) {
      const componentState = solution.componentStates[selectedComponent.id];
      return (
        <div className="space-y-1 text-[10px] text-slate-300">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-white">{selectedComponent.label}</span>
            <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9px] text-cyan-200">
              {selectedComponent.kind}
            </span>
          </div>
          <p>{selectedComponent.description}</p>
          {componentState && (
            <p>
              Simulated state: <span className="font-semibold text-cyan-200">{componentState.state}</span> · current{' '}
              <span className="font-mono">{componentState.currentA.toFixed(2)} A</span> · drop{' '}
              <span className="font-mono">{componentState.voltageDropV.toFixed(3)} V</span>
              {!hideAssessmentFaults && componentState.faultTypes.length > 0
                ? ` · faults: ${componentState.faultTypes.join(', ')}`
                : ''}
            </p>
          )}
          <p className="text-slate-500">
            Scene objects: {selectedComponent.sceneObjectIds.length > 0 ? selectedComponent.sceneObjectIds.join(', ') : 'none'}
            {selectedComponent.harnessRouteIds.length > 0
              ? ` · harness routes: ${selectedComponent.harnessRouteIds.join(', ')}`
              : ''}
          </p>
          {selectedComponentConnectors.length > 0 && (
            <p className="text-slate-400">
              Connectors:{' '}
              {selectedComponentConnectors.map((connector, index) => (
                <React.Fragment key={connector.id}>
                  {index > 0 ? '; ' : ''}
                  <button
                    type="button"
                    onClick={() => selectConnector(connector)}
                    className="underline decoration-slate-600 underline-offset-2 hover:text-cyan-200"
                  >
                    {connector.label}
                  </button>
                </React.Fragment>
              ))}
            </p>
          )}
          {selectedComponent.approximationNote && (
            <p className="text-amber-200/80">Approximation: {selectedComponent.approximationNote}</p>
          )}
        </div>
      );
    }
    if (selectedConnector) {
      const connectorTerminals = selectedConnector.terminalIds.map((terminalId) => {
        for (const component of config.components) {
          const match = component.terminals.find((terminal) => terminal.id === terminalId);
          if (match) return `${match.label} (${match.nodeId})`;
        }
        return terminalId;
      });
      return (
        <div className="space-y-1 text-[10px] text-slate-300">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-white">{selectedConnector.label}</span>
            <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9px] text-cyan-200">
              {selectedConnector.id}
            </span>
          </div>
          <p>
            Component:{' '}
            <span className="font-mono">{selectedConnector.componentId}</span> · terminals:{' '}
            {connectorTerminals.join('; ')}
          </p>
          {selectedConnector.locationNote && (
            <p className="text-slate-400">{selectedConnector.locationNote}</p>
          )}
          <p className="text-slate-500">
            3D scene mapping:{' '}
            {selectedConnector.sceneObjectIds.length > 0
              ? selectedConnector.sceneObjectIds.join(', ')
              : 'none'}
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <section
      data-testid="shared-electrical-workbench"
      data-vehicle-id={config.vehicleId}
      className={`space-y-3 text-slate-200 ${className}`}
    >
      <header className="rounded-xl border border-cyan-400/25 bg-[#07111c] p-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[9px] font-bold uppercase tracking-[0.22em] text-cyan-400">
              Shared vehicle electrical twin
            </p>
            <h2 className="mt-0.5 text-sm font-bold text-white">{config.displayName}</h2>
            <p className="text-[10px] text-slate-400">
              {config.modelYears} · {config.engine}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <div className="flex rounded-lg border border-white/10 bg-white/5 p-0.5" role="group" aria-label="Workbench mode">
              <button
                type="button"
                aria-pressed={role === 'student'}
                onClick={() => {
                  setRole('student');
                  setExplanationOpen(false);
                }}
                className={`rounded-md px-2 py-1 text-[10px] font-semibold ${
                  role === 'student' ? 'bg-cyan-400 text-slate-950' : 'text-slate-300'
                }`}
              >
                Student
              </button>
              <button
                type="button"
                aria-pressed={role === 'instructor'}
                disabled={instructorModeLocked}
                title={
                  instructorModeLocked
                    ? 'Instructor view is locked while a student assessment is in progress.'
                    : undefined
                }
                onClick={() => {
                  if (instructorModeLocked) return;
                  setRole('instructor');
                  setExplanationOpen(true);
                }}
                className={`rounded-md px-2 py-1 text-[10px] font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
                  role === 'instructor' ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
                }`}
              >
                <GraduationCap className="mr-1 inline h-3 w-3" /> Instructor
              </button>
            </div>
            <button
              type="button"
              onClick={() => setLanguage((value) => (value === 'en' ? 'am' : 'en'))}
              className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-white/10"
            >
              {language === 'en' ? 'አማርኛ' : 'English'}
            </button>
            <button
              type="button"
              onClick={handleResetSession}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-white/10"
            >
              <RotateCcw className="h-3 w-3" /> Reset
            </button>
          </div>
        </div>
        <p className="mt-2 rounded-lg border border-amber-400/25 bg-amber-400/10 px-2 py-1.5 text-[10px] leading-relaxed text-amber-100">
          <ShieldCheck className="mr-1 inline h-3 w-3" />
          {config.educationalNotice} EDUCATIONAL SIMULATION ONLY — values are generated by a lumped
          model, not real vehicle measurements or OEM specifications.
        </p>
        <p className="mt-1 text-[10px] leading-relaxed text-slate-400">{config.vehicleNote}</p>
      </header>

      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Ignition key state
          </h3>
          <span className="rounded-full border border-cyan-400/25 bg-cyan-400/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-cyan-200">
            {KEY_STATE_LABELS[solution.keyState]} · {config.circuitName}
          </span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Ignition key state">
          {ELECTRICAL_KEY_STATES.map((state) => (
            <button
              key={state}
              type="button"
              aria-pressed={solution.keyState === state}
              onClick={() => handleKeyState(state)}
              className={`rounded-md border px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wide transition ${
                solution.keyState === state
                  ? 'border-cyan-400/60 bg-cyan-400/20 text-cyan-50'
                  : 'border-white/10 bg-slate-950/70 text-slate-300 hover:bg-white/[0.07]'
              }`}
            >
              {KEY_STATE_LABELS[state]}
            </button>
          ))}
        </div>
        {solution.warnings.length > 0 && !hideAssessmentFaults && (
          <ul className="mt-2 space-y-1" aria-label="Simulation warnings">
            {solution.warnings.map((warning) => (
              <li
                key={warning}
                className="flex items-start gap-1.5 rounded-md border border-amber-400/25 bg-amber-400/10 px-2 py-1 text-[10px] leading-snug text-amber-100"
              >
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> {warning}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        {metricCards.map((metric) => (
          <div key={metric.label} className={`rounded-lg border px-2.5 py-2 ${metric.tone}`}>
            <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
              {metric.label}
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-white">
              {metric.value}
            </div>
            <div className="mt-0.5 text-[9px] leading-snug text-slate-400">{metric.detail}</div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-white/10 bg-[#050b12] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Interactive starting &amp; charging schematic
          </h3>
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-amber-200">
            <ShieldCheck className="h-3 w-3" /> Educational approximation
          </span>
        </div>
        <div className="mt-2 overflow-x-auto rounded-lg border border-white/10 bg-[#040910]">
          <svg
            viewBox="0 0 1080 620"
            role="img"
            aria-label={`${config.displayName} interactive starting and charging schematic`}
            className="h-auto min-w-[700px] w-full"
            data-testid="electrical-schematic"
          >
            <rect x="0" y="0" width="1080" height="620" fill="#040910" />
            {config.wires.map((wire) => {
              const path = wirePath(wire, nodeById);
              if (!path) return null;
              const wireState = solution.wireStates[wire.id];
              const isSelected = selected?.kind === 'wire' && selected.id === wire.id;
              const showFaultMetadata = !hideAssessmentFaults;
              const color =
                showFaultMetadata && wireState?.faulted
                  ? '#ef4444'
                  : wireState?.open
                    ? '#6b7280'
                    : WIRE_ROLE_COLORS[wire.role] ?? '#94a3b8';
              const flowing = wireState ? Math.abs(wireState.currentA) > 0.05 : false;
              const reverse = (wireState?.currentA ?? 0) < 0;
              return (
                <g key={wire.id}>
                  <path
                    d={path}
                    fill="none"
                    stroke={isSelected ? '#f8fafc' : color}
                    strokeWidth={isSelected ? 4.2 : 2.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={wireState?.open ? 0.55 : 0.95}
                    strokeDasharray={
                      (showFaultMetadata && wireState?.faulted) || wireState?.open ? '6 5' : undefined
                    }
                  />
                  {flowing && (
                    <path
                      d={path}
                      fill="none"
                      stroke="#e0f2fe"
                      strokeWidth="1.2"
                      strokeLinecap="round"
                      strokeDasharray="4 10"
                      opacity="0.85"
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        from={reverse ? '16' : '0'}
                        to={reverse ? '0' : '-16'}
                        dur="0.9s"
                        repeatCount="indefinite"
                      />
                    </path>
                  )}
                  <path
                    d={path}
                    fill="none"
                    stroke="transparent"
                    strokeWidth="12"
                    pointerEvents="stroke"
                    className="cursor-pointer"
                    data-wire-id={wire.id}
                    onClick={() => selectWire(wire)}
                  >
                    <title>{`${wire.label} (${wire.fromNodeId} → ${wire.toNodeId})`}</title>
                  </path>
                </g>
              );
            })}

            {config.components.map((component) => {
              const position = component.schematicPosition;
              const componentState = solution.componentStates[component.id];
              const isSelected = selected?.kind === 'component' && selected.id === component.id;
              const faulted =
                !hideAssessmentFaults && (componentState?.faultTypes.length ?? 0) > 0;
              const stroke = isSelected
                ? '#f8fafc'
                : faulted
                  ? '#ef4444'
                  : componentState?.state === 'ok' ||
                      componentState?.state === 'charging' ||
                      componentState?.state === 'energized'
                    ? '#34d399'
                    : '#64748b';
              const fill = isSelected
                ? '#164e63'
                : faulted
                  ? '#3f1218'
                  : '#0b1725';
              return (
                <g
                  key={component.id}
                  data-component-id={component.id}
                  className="cursor-pointer"
                  onClick={() => selectComponent(component)}
                >
                  <title>{`${component.label}${componentState ? ` — ${componentState.state}` : ''}`}</title>
                  <rect
                    x={position.x - 29}
                    y={position.y - 12}
                    width="58"
                    height="24"
                    rx="6"
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isSelected ? 2.4 : 1.4}
                  />
                  <text
                    x={position.x}
                    y={position.y + 3.2}
                    textAnchor="middle"
                    fontSize="7.5"
                    fontWeight="700"
                    fill={faulted ? '#fecaca' : '#e2e8f0'}
                    pointerEvents="none"
                  >
                    {COMPONENT_SYMBOLS[component.kind]}
                  </text>
                </g>
              );
            })}

            {config.nodes.map((node) => {
              const position = node.schematicPosition;
              const isSelected = selected?.kind === 'node' && selected.id === node.id;
              const anchor = nodeLabelAnchor(node);
              return (
                <g
                  key={node.id}
                  data-node-id={node.id}
                  className="cursor-pointer"
                  onClick={() => selectNode(node)}
                >
                  <title>{`${node.label} — ${(solution.nodeVoltages[node.id] ?? 0).toFixed(2)} V`}</title>
                  {isSelected && (
                    <circle
                      cx={position.x}
                      cy={position.y}
                      r="11"
                      fill="none"
                      stroke="#f8fafc"
                      strokeWidth="1.5"
                    />
                  )}
                  <circle
                    cx={position.x}
                    cy={position.y}
                    r="5.5"
                    fill={NODE_KIND_COLORS[node.kind]}
                    stroke="#020617"
                    strokeWidth="1.5"
                  />
                  <text
                    x={position.x + anchor.dx}
                    y={position.y - 9}
                    textAnchor={anchor.anchor}
                    fontSize="8"
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    fill={isSelected ? '#f8fafc' : '#94a3b8'}
                    pointerEvents="none"
                  >
                    {node.id}
                  </text>
                </g>
              );
            })}

            {nodeById.get(redNodeId) && (
              <g pointerEvents="none">
                <circle
                  cx={nodeById.get(redNodeId)!.schematicPosition.x - 8}
                  cy={nodeById.get(redNodeId)!.schematicPosition.y - 8}
                  r="4.5"
                  fill="#ef4444"
                  stroke="#fff"
                  strokeWidth="1"
                />
                <text
                  x={nodeById.get(redNodeId)!.schematicPosition.x - 8}
                  y={nodeById.get(redNodeId)!.schematicPosition.y - 5.5}
                  textAnchor="middle"
                  fontSize="6"
                  fontWeight="700"
                  fill="#fff"
                >
                  R
                </text>
              </g>
            )}
            {nodeById.get(blackNodeId) && (
              <g pointerEvents="none">
                <circle
                  cx={nodeById.get(blackNodeId)!.schematicPosition.x + 8}
                  cy={nodeById.get(blackNodeId)!.schematicPosition.y - 8}
                  r="4.5"
                  fill="#0f172a"
                  stroke="#fff"
                  strokeWidth="1"
                />
                <text
                  x={nodeById.get(blackNodeId)!.schematicPosition.x + 8}
                  y={nodeById.get(blackNodeId)!.schematicPosition.y - 5.5}
                  textAnchor="middle"
                  fontSize="6"
                  fontWeight="700"
                  fill="#fff"
                >
                  B
                </text>
              </g>
            )}
          </svg>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[9px] text-slate-500">
          <span><span className="text-red-400">━</span> battery +</span>
          <span><span className="text-sky-400">━</span> alternator charge</span>
          <span><span className="text-amber-400">━</span> starter feed</span>
          <span><span className="text-slate-400">━</span> ground</span>
          <span><span className="text-violet-400">━</span> OBD power</span>
          <span>R/B markers = red/black probe · flowing paths animate</span>
        </div>
        <div
          className="mt-2 rounded-lg border border-white/10 bg-white/[0.03] p-2"
          data-testid="electrical-selected-details"
        >
          {renderSelectedDetails()}
        </div>
      </div>

      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Simulated multimeter test
          </h3>
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-amber-200">
            Simulated multimeter
          </span>
        </div>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <label className="text-[10px] font-semibold text-slate-300">
            Test mode
            <select
              aria-label="Measurement mode"
              value={measurementMode}
              onChange={(event) => setMeasurementMode(event.target.value as MeasurementMode)}
              className="mt-1 w-full rounded-md border border-white/10 bg-[#070d14] px-2 py-1.5 text-[10px] text-slate-100 outline-none focus:border-cyan-400/60"
            >
              {MEASUREMENT_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {measurementModeLabel(mode)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[10px] font-semibold text-slate-300">
            Red probe node
            <select
              aria-label="Red probe node"
              value={redNodeId}
              onChange={(event) => setRedNodeId(event.target.value)}
              className="mt-1 w-full rounded-md border border-white/10 bg-[#070d14] px-2 py-1.5 text-[10px] text-slate-100 outline-none focus:border-cyan-400/60"
            >
              {config.nodes.map((node) => (
                <option key={node.id} value={node.id}>
                  {node.id} — {node.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[10px] font-semibold text-slate-300">
            Black probe node
            <select
              aria-label="Black probe node"
              value={blackNodeId}
              onChange={(event) => setBlackNodeId(event.target.value)}
              className="mt-1 w-full rounded-md border border-white/10 bg-[#070d14] px-2 py-1.5 text-[10px] text-slate-100 outline-none focus:border-cyan-400/60"
            >
              {config.nodes.map((node) => (
                <option key={node.id} value={node.id}>
                  {node.id} — {node.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <button
            type="button"
            aria-pressed={activeProbe === 'red'}
            onClick={() => setActiveProbe((probe) => (probe === 'red' ? null : 'red'))}
            className={`rounded-md border px-2 py-1.5 text-[10px] font-semibold ${
              activeProbe === 'red'
                ? 'border-red-400/60 bg-red-500/20 text-red-100'
                : 'border-white/10 bg-slate-950/70 text-slate-200 hover:bg-white/[0.07]'
            }`}
          >
            Pick red probe on schematic
          </button>
          <button
            type="button"
            aria-pressed={activeProbe === 'black'}
            onClick={() => setActiveProbe((probe) => (probe === 'black' ? null : 'black'))}
            className={`rounded-md border px-2 py-1.5 text-[10px] font-semibold ${
              activeProbe === 'black'
                ? 'border-slate-300/60 bg-slate-300/20 text-slate-50'
                : 'border-white/10 bg-slate-950/70 text-slate-200 hover:bg-white/[0.07]'
            }`}
          >
            Pick black probe on schematic
          </button>
          <button
            type="button"
            onClick={handleRunSelectedMeasurement}
            className="inline-flex items-center gap-1 rounded-md border border-cyan-400/40 bg-cyan-400/15 px-2.5 py-1.5 text-[10px] font-bold text-cyan-100 hover:bg-cyan-400/25"
          >
            <Zap className="h-3 w-3" /> Run simulated test
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <span className="self-center text-[9px] font-bold uppercase tracking-wide text-slate-500">
            Quick checks:
          </span>
          <button
            type="button"
            onClick={() => runMeasurement('dc_voltage', 'BAT_POS', 'BAT_NEG')}
            className="rounded border border-white/10 bg-white/5 px-2 py-1 text-[9px] text-slate-300 hover:bg-white/10"
          >
            Battery voltage
          </button>
          <button
            type="button"
            onClick={() => runMeasurement('dc_voltage', 'STARTER_B', 'ENGINE_GND')}
            className="rounded border border-white/10 bg-white/5 px-2 py-1 text-[9px] text-slate-300 hover:bg-white/10"
          >
            Starter B+ voltage
          </button>
          <button
            type="button"
            onClick={() => runMeasurement('ground_test', 'ENGINE_GND', 'BAT_NEG')}
            className="rounded border border-white/10 bg-white/5 px-2 py-1 text-[9px] text-slate-300 hover:bg-white/10"
          >
            Ground-side drop
          </button>
          <button
            type="button"
            onClick={() => runMeasurement('continuity', 'BAT_POS', 'FUSIBLE_LINK_IN')}
            className="rounded border border-white/10 bg-white/5 px-2 py-1 text-[9px] text-slate-300 hover:bg-white/10"
          >
            Battery + continuity
          </button>
        </div>
        {activeProbe && (
          <p className="mt-1.5 rounded-md border border-cyan-400/20 bg-cyan-400/[0.07] px-2 py-1 text-[10px] text-cyan-100">
            Click a schematic node to place the {activeProbe} probe.
          </p>
        )}
        {lastMeasurement ? (
          <div
            data-testid="electrical-measurement-result"
            className={`mt-2 rounded-lg border p-2.5 ${MEASUREMENT_TONES[lastMeasurement.status]}`}
            role="status"
            aria-live="polite"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[9px] font-bold uppercase tracking-widest opacity-80">
                {measurementModeLabel(lastMeasurement.mode)} · simulated reading
              </span>
              <span className="rounded border border-current/30 px-1.5 py-0.5 text-[9px] font-bold uppercase">
                {lastMeasurement.status.replace(/_/g, ' ')}
              </span>
            </div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums">
              {lastMeasurement.valueText}
            </div>
            <p className="mt-1 text-[10px] leading-relaxed">{lastMeasurement.explanation}</p>
            {lastMeasurement.warning && (
              <p className="mt-1 flex items-start gap-1 text-[10px] leading-relaxed text-amber-100">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> {lastMeasurement.warning}
              </p>
            )}
            <p className="mt-1 text-[9px] opacity-70">
              Red: {lastMeasurement.redNodeId} · Black: {lastMeasurement.blackNodeId} · source: EDUCATIONAL_SIMULATION
            </p>
          </div>
        ) : (
          <p className="mt-2 text-[10px] text-slate-500">
            Choose probe nodes and run a test. Resistance and continuity are only valid with the key OFF;
            voltage-drop and ground tests need a loaded circuit.
          </p>
        )}
        {record.testsPerformed.length > 0 && (
          <div className="mt-2">
            <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500">
              Test log ({record.testsPerformed.length})
            </div>
            <ul className="mt-1 max-h-32 space-y-1 overflow-y-auto text-[9px] text-slate-400">
              {[...record.testsPerformed].reverse().slice(0, 8).map((test, index) => (
                <li key={`${test.mode}-${index}`} className="rounded border border-white/5 bg-black/20 px-2 py-1">
                  <span className="font-semibold text-slate-300">{measurementModeLabel(test.mode)}</span>{' '}
                  {test.redNodeId} / {test.blackNodeId} →{' '}
                  <span className="font-mono text-cyan-200">{test.valueText}</span> ({test.status.replace(/_/g, ' ')})
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Fault injection
          </h3>
          <span
            data-testid="electrical-active-fault-count"
            className={`rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
              faults.length > 0
                ? 'border-red-400/35 bg-red-400/10 text-red-200'
                : 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
            }`}
          >
            {faults.length} active fault{faults.length === 1 ? '' : 's'}
          </span>
        </div>
        {hideAssessmentFaults ? (
          <p className="mt-2 rounded-lg border border-cyan-400/25 bg-cyan-400/[0.06] px-2 py-2 text-[10px] leading-relaxed text-cyan-100">
            Student assessment view: fault type, target, injection and clear controls are hidden so
            the scenario cannot be inspected or altered. Diagnose the circuit with measurements and
            schematic probing; the debrief unlocks after a verified repair.
          </p>
        ) : (
          <>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="text-[10px] font-semibold text-slate-300">
                Fault type
                <select
                  aria-label="Fault type"
                  value={faultType}
                  onChange={(event) =>
                    handleFaultTypeChange(event.target.value as ElectricalFaultType)
                  }
                  className="mt-1 w-full rounded-md border border-white/10 bg-[#070d14] px-2 py-1.5 text-[10px] text-slate-100 outline-none focus:border-cyan-400/60"
                >
                  {FAULT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {getFaultCatalogEntry(type).label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-[10px] font-semibold text-slate-300">
                Target {targetKind === 'node_pair' ? '(first node)' : ''}
                <select
                  aria-label="Fault target"
                  value={targetId}
                  onChange={(event) => {
                    setTargetId(event.target.value);
                    setFaultError(null);
                  }}
                  className="mt-1 w-full rounded-md border border-white/10 bg-[#070d14] px-2 py-1.5 text-[10px] text-slate-100 outline-none focus:border-cyan-400/60"
                >
                  {targetOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {targetKind === 'node_pair' && (
              <label className="mt-2 block text-[10px] font-semibold text-slate-300">
                Second node
                <select
                  aria-label="Second fault node"
                  value={secondaryNodeId}
                  onChange={(event) => setSecondaryNodeId(event.target.value)}
                  className="mt-1 w-full rounded-md border border-white/10 bg-[#070d14] px-2 py-1.5 text-[10px] text-slate-100 outline-none focus:border-cyan-400/60"
                >
                  <option value="">Auto — preferred counterpart</option>
                  {config.nodes
                    .filter((node) => node.id !== targetId)
                    .map((node) => (
                      <option key={node.id} value={node.id}>
                        {node.id} — {node.label}
                      </option>
                    ))}
                </select>
              </label>
            )}
            <p className="mt-1.5 text-[9px] leading-relaxed text-slate-500">
              {faultTargetHint(faultType)} Deterministic fault injection into the shared circuit
              model only.
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={handleInjectFault}
                className="inline-flex items-center gap-1 rounded-md border border-red-400/40 bg-red-500/15 px-2.5 py-1.5 text-[10px] font-bold text-red-100 hover:bg-red-500/25"
              >
                <AlertTriangle className="h-3 w-3" /> Inject simulated fault
              </button>
              <button
                type="button"
                onClick={handleClearFaults}
                disabled={faults.length === 0}
                className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-[10px] font-semibold text-slate-300 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Clear all faults
              </button>
            </div>
          </>
        )}
        {faultError && !hideAssessmentFaults && (
          <p role="alert" className="mt-2 rounded-md border border-red-400/30 bg-red-400/10 px-2 py-1 text-[10px] text-red-100">
            {faultError}
          </p>
        )}
        {faults.length > 0 && (
          <ul className="mt-2 space-y-1" aria-label="Active faults">
            {faults.map((fault) => (
              <li
                key={fault.instanceId}
                className="flex flex-wrap items-center justify-between gap-1.5 rounded-md border border-red-400/20 bg-red-400/[0.06] px-2 py-1.5 text-[10px]"
              >
                <span className="min-w-0 flex-1 text-slate-200">
                  {hideAssessmentFaults ? 'Hidden assessment fault' : describeFault(fault, config)}
                  <span className="ml-1 text-[9px] text-slate-500">
                    ({hideAssessmentFaults ? 'identity hidden' : fault.severity})
                  </span>
                </span>
                {!hideAssessmentFaults && role === 'instructor' && (
                  <button
                    type="button"
                    onClick={() => handleRepair(repairActionForFault(fault.type), fault.instanceId)}
                    className="rounded border border-emerald-400/35 bg-emerald-400/10 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-100 hover:bg-emerald-400/20"
                  >
                    Suggested repair
                  </button>
                )}
                {!hideAssessmentFaults && (
                  <button
                    type="button"
                    onClick={() => handleRemoveFault(fault.instanceId)}
                    className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-[9px] font-semibold text-slate-300 hover:bg-white/10"
                  >
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {role === 'instructor' && (
          <div className="mt-3 rounded-lg border border-amber-400/25 bg-amber-400/[0.06] p-2">
            <div className="text-[9px] font-bold uppercase tracking-widest text-amber-200">
              Instructor scenario presets
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <select
                aria-label="Instructor preset"
                value={presetId}
                onChange={(event) => setPresetId(event.target.value)}
                className="min-w-0 flex-1 rounded-md border border-white/10 bg-[#070d14] px-2 py-1.5 text-[10px] text-slate-100 outline-none focus:border-amber-400/60"
              >
                {INSTRUCTOR_SCENARIO_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleLoadPreset}
                className="rounded-md border border-amber-400/40 bg-amber-400/15 px-2.5 py-1.5 text-[10px] font-bold text-amber-100 hover:bg-amber-400/25"
              >
                Load preset
              </button>
            </div>
            <p className="mt-1.5 text-[10px] leading-relaxed text-amber-100/80">
              {INSTRUCTOR_SCENARIO_PRESETS.find((preset) => preset.id === presetId)?.description}
            </p>
            <p className="mt-1 text-[9px] leading-relaxed text-amber-100/60">
              Loading a preset resets the in-memory session, applies the preset fault and sets its
              recommended key state. Student assessment mode hides the active fault identity.
            </p>
            {hideAssessmentFaults && (
              <p className="mt-1 text-[9px] text-amber-200/80">
                Student assessment view active: switch to Instructor to review fault details.
              </p>
            )}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Repair &amp; verification
          </h3>
          <span className="text-[9px] text-slate-500">
            Verified only when re-simulation matches the healthy baseline
          </span>
        </div>
        <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {REPAIR_ACTIONS.map((action) => (
            <button
              key={action.id}
              type="button"
              onClick={() => handleRepair(action.id)}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-slate-950/70 px-2 py-1.5 text-left text-[10px] font-semibold text-slate-200 hover:border-cyan-400/40 hover:bg-cyan-400/10"
            >
              <Wrench className="h-3 w-3 shrink-0 text-slate-400" /> {action.label}
            </button>
          ))}
        </div>
        {lastRepair && (
          <div
            data-testid="electrical-repair-result"
            role={lastRepair.verified ? 'status' : 'alert'}
            className={`mt-2 rounded-lg border p-2.5 text-[10px] leading-relaxed ${outcomeTone(lastRepair.outcome)}`}
          >
            <div className="flex flex-wrap items-center gap-1.5 font-bold">
              {lastRepair.verified ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5" />
              )}
              <span className="uppercase tracking-wide">
                {lastRepair.outcome.replace(/_/g, ' ')}
              </span>
              {lastRepair.verified && <span>· verified against healthy baseline</span>}
            </div>
            <p className="mt-1">{lastRepair.message}</p>
          </div>
        )}
        {record.completed && (
          <div
            data-testid="electrical-repaired-banner"
            className="mt-2 flex items-start gap-2 rounded-lg border border-emerald-400/35 bg-emerald-400/10 p-2.5 text-[10px] text-emerald-100"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <div className="font-bold">Repair verified — no active faults remain.</div>
              <div className="mt-0.5">
                Re-simulation matched the healthy baseline when this repair was verified. Current
                simulation key state: {solution.keyState}. Session score: {record.score}.
              </div>
            </div>
          </div>
        )}
        {record.outcome === 'not_repaired' && faults.length > 0 && (
          <div className="mt-2 rounded-lg border border-amber-400/25 bg-amber-400/10 p-2 text-[10px] text-amber-100">
            Repair not yet verified. Re-check measurements, identify the active fault(s), then attempt
            the appropriate repair or undo the injected fault.
          </div>
        )}
        {faults.length === 0 && !record.completed && (
          <p className="mt-2 text-[10px] text-slate-500">
            No fault is active. Inject a fault or load an instructor preset to practice diagnosis and
            verified repair; use Clear all faults or Reset to return to the healthy baseline.
          </p>
        )}
      </div>

      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Deterministic diagnostic explanation
          </h3>
          <button
            type="button"
            aria-expanded={showExplanation}
            disabled={assessmentDebriefLocked}
            title={
              assessmentDebriefLocked
                ? 'Verify the repair to unlock the assessment debrief.'
                : undefined
            }
            onClick={() => setExplanationOpen((open) => !open)}
            className="rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 text-[9px] font-semibold text-cyan-100 hover:bg-cyan-400/20 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {showExplanation
              ? 'Hide debrief'
              : assessmentDebriefLocked
                ? 'Debrief locked'
                : 'Show debrief'}
          </button>
        </div>
        <p className="mt-1 text-[9px] leading-relaxed text-slate-500">
          Generated locally from solver output and the active fault model. No external AI service is
          called. Student assessment keeps the debrief locked until a repair is verified; free-play
          keeps it collapsed until you reveal it.
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleRequestHint}
            className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-400/10 px-2.5 py-1.5 text-[10px] font-bold text-amber-100 hover:bg-amber-400/20"
          >
            <Lightbulb className="h-3 w-3" /> Request hint
          </button>
          <span className="text-[9px] text-slate-500">
            Hints used: {record.hintsUsed} · each hint costs 10 assessment points
          </span>
        </div>
        {currentHint && (
          <p
            data-testid="electrical-hint"
            className="mt-2 rounded-lg border border-amber-400/25 bg-amber-400/10 px-2.5 py-2 text-[10px] leading-relaxed text-amber-100"
          >
            <span className="font-bold">Hint {record.hintsUsed}:</span> {currentHint}
          </p>
        )}
        {showExplanation && (
          <div
            data-testid="electrical-explanation"
            className="mt-2 space-y-2"
            lang={language === 'am' ? 'am' : 'en'}
          >
            {EXPLANATION_SECTION_LABELS.map(([key, label]) => {
              const value = explanation.sections[key];
              return (
                <div key={key} className="rounded-lg border border-white/5 bg-black/20 px-2.5 py-2">
                  <div className="text-[9px] font-bold uppercase tracking-widest text-cyan-300">
                    {label}
                  </div>
                  {Array.isArray(value) ? (
                    <ul className="mt-1 list-inside list-disc space-y-0.5 text-[10px] leading-relaxed text-slate-300">
                      {value.map((entry) => (
                        <li key={entry}>{entry}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-[10px] leading-relaxed text-slate-300">{value}</p>
                  )}
                </div>
              );
            })}
            {language === 'am' && (
              <p className="text-[9px] text-slate-500">
                Amharic summary mode: structural labels remain English while the deterministic summary
                and symptoms are localized where available.
              </p>
            )}
          </div>
        )}
      </div>

      <div
        className="rounded-xl border border-white/10 bg-white/[0.03] p-3"
        data-testid="electrical-training-record"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Diagnosis &amp; training record
          </h3>
          <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] text-slate-400">
            <Info className="h-3 w-3" /> Session-only, not persisted
          </span>
        </div>
        <label className="mt-2 block text-[10px] font-semibold text-slate-300">
          Your diagnosis
          <textarea
            aria-label="Diagnosis"
            value={diagnosisText}
            onChange={(event) => setDiagnosisText(event.target.value)}
            rows={2}
            placeholder="Describe the fault, affected component/wire and supporting measurements..."
            className="mt-1 w-full resize-y rounded-md border border-white/10 bg-[#070d14] px-2 py-1.5 text-[10px] text-slate-100 outline-none focus:border-cyan-400/60"
          />
        </label>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleSubmitDiagnosis}
            className="rounded-md border border-cyan-400/40 bg-cyan-400/15 px-2.5 py-1.5 text-[10px] font-bold text-cyan-100 hover:bg-cyan-400/25"
          >
            Submit diagnosis
          </button>
          {record.diagnosisSubmitted && (
            <span className="text-[9px] text-slate-500">
              Submitted: “{record.diagnosisSubmitted}”
            </span>
          )}
        </div>
        {diagnosisFeedback && (
          <p
            data-testid="electrical-diagnosis-feedback"
            role="status"
            className={`mt-2 rounded-lg border px-2.5 py-2 text-[10px] leading-relaxed ${
              diagnosisFeedback.accepted
                ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-100'
                : 'border-amber-400/30 bg-amber-400/10 text-amber-100'
            }`}
          >
            {diagnosisFeedback.feedback}
            {diagnosisFeedback.missingFaultIds.length > 0 && (
              <span className="block text-[9px] opacity-80">
                {diagnosisFeedback.missingFaultIds.length} active fault(s) not yet identified by your
                note.
              </span>
            )}
          </p>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2 text-[10px] sm:grid-cols-4">
          <div className="rounded-lg border border-white/10 bg-black/20 px-2 py-1.5">
            <div className="text-[9px] uppercase tracking-wide text-slate-500">Scenario</div>
            <div className="truncate font-mono text-[10px] font-semibold text-slate-200">
              {hideAssessmentFaults ? 'student assessment (hidden)' : record.scenarioId}
            </div>
          </div>
          <div className="rounded-lg border border-white/10 bg-black/20 px-2 py-1.5">
            <div className="text-[9px] uppercase tracking-wide text-slate-500">Outcome</div>
            <div className="font-semibold text-slate-200">{record.outcome.replace(/_/g, ' ')}</div>
          </div>
          <div className="rounded-lg border border-white/10 bg-black/20 px-2 py-1.5">
            <div className="text-[9px] uppercase tracking-wide text-slate-500">Score</div>
            <div className="font-mono text-sm font-bold text-cyan-200">{record.score}</div>
          </div>
          <div className="rounded-lg border border-white/10 bg-black/20 px-2 py-1.5">
            <div className="text-[9px] uppercase tracking-wide text-slate-500">Elapsed</div>
            <div className="font-mono font-semibold text-slate-200">{formatElapsed(record.elapsedMs)}</div>
          </div>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 text-[10px] sm:grid-cols-4">
          <div className="rounded-lg border border-white/5 bg-black/20 px-2 py-1.5">
            Tests: <span className="font-semibold text-slate-200">{record.testsPerformed.length}</span>
          </div>
          <div className="rounded-lg border border-white/5 bg-black/20 px-2 py-1.5">
            Repair attempts: <span className="font-semibold text-slate-200">{record.attempts}</span>
          </div>
          <div className="rounded-lg border border-white/5 bg-black/20 px-2 py-1.5">
            Hints: <span className="font-semibold text-slate-200">{record.hintsUsed}</span>
          </div>
          <div className="rounded-lg border border-white/5 bg-black/20 px-2 py-1.5">
            Completed:{' '}
            <span className={record.completed ? 'font-semibold text-emerald-300' : 'font-semibold text-slate-200'}>
              {record.completed ? 'yes' : 'no'}
            </span>
          </div>
        </div>
        {record.repairsAttempted.length > 0 && (
          <div className="mt-2">
            <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500">
              Repair attempts
            </div>
            <ul className="mt-1 space-y-1">
              {record.repairsAttempted.map((attempt, index) => (
                <li
                  key={`${attempt.action}-${index}`}
                  className={`rounded-md border px-2 py-1.5 text-[9px] leading-relaxed ${outcomeTone(attempt.outcome)}`}
                >
                  <span className="font-bold uppercase">{attempt.action.replace(/_/g, ' ')}</span> ·{' '}
                  {attempt.outcome.replace(/_/g, ' ')} · {attempt.verified ? 'verified' : 'not verified'}
                  <div className="mt-0.5 opacity-80">{attempt.message}</div>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="mt-2 text-[9px] leading-relaxed text-slate-500">
          <CircleDot className="mr-1 inline h-3 w-3" />
          Training records are isolated to this component instance and are not sent to Appwrite or any
          backend. Reloading the page starts a fresh session.
        </p>
      </div>
    </section>
  );
};

export default SharedElectricalWorkbench;
