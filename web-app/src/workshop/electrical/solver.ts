import type {
  AlternatorSolution,
  BatterySolution,
  CircuitSolution,
  ComponentState,
  CrankOutcome,
  ElectricalFaultType,
  ElectricalKeyState,
  ElementSolution,
  FaultInstance,
  FuseState,
  GroundSolution,
  RelayState,
  StarterSolution,
  VehicleElectricalConfiguration,
  WireState,
} from './types';

export interface SolveElectricalInput {
  keyState: ElectricalKeyState;
  faults?: FaultInstance[];
}

interface WireMod {
  open: boolean;
  extraResistanceOhm: number;
  faultTypes: Set<ElectricalFaultType>;
}

interface ExtraShort {
  faultInstanceId: string;
  type: ElectricalFaultType;
  fromNodeId: string;
  toNodeId: string;
  resistanceOhm: number;
}

interface Runtime {
  config: VehicleElectricalConfiguration;
  keyState: ElectricalKeyState;
  faults: FaultInstance[];
  wireMods: Map<string, WireMod>;
  extraShorts: ExtraShort[];
  forcedBlownManual: Set<string>;
  weakBattery: boolean;
  starterResistanceOhm: number;
  starterFaulted: boolean;
  alternatorMode: 'normal' | 'undercharging' | 'overcharging';
  alternatorFaulted: boolean;
  relayFailed: boolean;
  relayFaulted: boolean;
  ignitionSwitchFault: ElectricalFaultType | null;
  ignitionSwitchSeverity: 'low' | 'medium' | 'high';
  batteryEmf: number;
  batteryRDischarge: number;
  batteryRCharge: number;
  componentFaults: Map<string, Set<ElectricalFaultType>>;
  nodeFaults: Map<string, Set<ElectricalFaultType>>;
  activeFaultInstanceIds: string[];
  setupIssues: string[];
}

interface ResistorEdge {
  key: string;
  kind:
    | 'wire'
    | 'fuse'
    | 'switch'
    | 'relay_coil'
    | 'relay_contact'
    | 'starter'
    | 'load'
    | 'alternator_inactive'
    | 'extra_short';
  label: string;
  fromNodeId: string;
  toNodeId: string;
  resistanceOhm: number;
  open: boolean;
  faultTypes: ElectricalFaultType[];
  wireId?: string;
  fuseId?: string;
  relayId?: string;
  componentId?: string;
  loadId?: string;
  faultInstanceId?: string;
}

interface VoltageSource {
  key: string;
  kind: 'battery' | 'alternator';
  label: string;
  posNodeId: string;
  negNodeId: string;
  emfV: number;
  internalResistanceOhm: number;
  componentId: string;
}

interface FuseData {
  currentA: number;
  voltageDropV: number;
  faultTypes: ElectricalFaultType[];
}

interface RawPass {
  converged: boolean;
  nodeVoltages: Record<string, number>;
  edges: ResistorEdge[];
  edgeCurrents: Map<string, number>;
  sourceCurrents: Map<string, number>;
  elementSolutions: ElementSolution[];
  wireStates: Record<string, WireState>;
  fuseData: Record<string, FuseData>;
  relayCurrents: Record<string, { coilCurrentA: number; contactCurrentA: number }>;
  relayContactUsed: Record<string, boolean>;
}

function addFaultType(
  map: Map<string, Set<ElectricalFaultType>>,
  key: string,
  type: ElectricalFaultType,
): void {
  const existing = map.get(key);
  if (existing) existing.add(type);
  else map.set(key, new Set([type]));
}

function getWireMod(runtime: Runtime, wireId: string): WireMod {
  let mod = runtime.wireMods.get(wireId);
  if (!mod) {
    mod = { open: false, extraResistanceOhm: 0, faultTypes: new Set() };
    runtime.wireMods.set(wireId, mod);
  }
  return mod;
}

function defaultExtraResistance(
  type: ElectricalFaultType,
  severity: 'low' | 'medium' | 'high',
): number {
  switch (type) {
    case 'high_resistance':
      return severity === 'low' ? 0.25 : severity === 'medium' ? 0.8 : 2.5;
    case 'loose_connection':
      return severity === 'low' ? 0.3 : severity === 'medium' ? 1.0 : 3.0;
    case 'corroded_terminal':
      return severity === 'low' ? 0.15 : severity === 'medium' ? 0.5 : 1.2;
    case 'charging_voltage_drop':
      return severity === 'low' ? 0.05 : severity === 'medium' ? 0.15 : 0.45;
    case 'poor_ground':
      return severity === 'low' ? 0.08 : severity === 'medium' ? 0.35 : 1.2;
    default:
      return 0.5;
  }
}

function targetWireIds(runtime: Runtime, fault: FaultInstance): string[] {
  const { config } = runtime;
  const ids = new Set<string>();
  if (fault.targetWireId) ids.add(fault.targetWireId);
  if (fault.targetConnectorId) {
    for (const wire of config.wires) {
      if (wire.connectorIds.includes(fault.targetConnectorId)) ids.add(wire.id);
    }
  }
  if (ids.size === 0) {
    if (fault.type === 'poor_ground') {
      const ground = config.wires.find((wire) => wire.role === 'ground_strap');
      if (ground) ids.add(ground.id);
    } else if (fault.type === 'charging_voltage_drop') {
      const charge = config.wires.find((wire) => wire.role === 'alternator_charge');
      if (charge) ids.add(charge.id);
    } else if (
      fault.type === 'open_circuit' ||
      fault.type === 'high_resistance' ||
      fault.type === 'loose_connection' ||
      fault.type === 'corroded_terminal'
    ) {
      const positive = config.wires.find((wire) => wire.role === 'battery_positive');
      if (positive) ids.add(positive.id);
    }
  }
  return Array.from(ids);
}

function prepareRuntime(
  config: VehicleElectricalConfiguration,
  keyState: ElectricalKeyState,
  faults: FaultInstance[],
): Runtime {
  const runtime: Runtime = {
    config,
    keyState,
    faults,
    wireMods: new Map(),
    extraShorts: [],
    forcedBlownManual: new Set(),
    weakBattery: false,
    starterResistanceOhm: config.starter.normalResistanceOhm,
    starterFaulted: false,
    alternatorMode: 'normal',
    alternatorFaulted: false,
    relayFailed: false,
    relayFaulted: false,
    ignitionSwitchFault: null,
    ignitionSwitchSeverity: 'high',
    batteryEmf: config.battery.nominalVoltageV,
    batteryRDischarge: config.battery.nominalInternalResistanceOhm,
    batteryRCharge: config.battery.chargeAcceptanceResistanceOhm,
    componentFaults: new Map(),
    nodeFaults: new Map(),
    activeFaultInstanceIds: faults.map((fault) => fault.instanceId),
    setupIssues: [],
  };

  for (const fault of faults) {
    if (fault.circuitId !== config.circuitId) {
      runtime.setupIssues.push(`Fault ${fault.instanceId} belongs to a different circuit`);
      continue;
    }
    if (fault.targetComponentId) {
      addFaultType(runtime.componentFaults, fault.targetComponentId, fault.type);
    }
    if (fault.targetNodeId) addFaultType(runtime.nodeFaults, fault.targetNodeId, fault.type);
    if (fault.targetNodeBId) addFaultType(runtime.nodeFaults, fault.targetNodeBId, fault.type);

    switch (fault.type) {
      case 'open_circuit':
      case 'high_resistance':
      case 'loose_connection':
      case 'corroded_terminal':
      case 'charging_voltage_drop':
      case 'poor_ground': {
        const wireIds = targetWireIds(runtime, fault);
        if (wireIds.length === 0) {
          runtime.setupIssues.push(`Fault ${fault.instanceId} has no wire target`);
        }
        for (const wireId of wireIds) {
          if (!config.wires.some((wire) => wire.id === wireId)) {
            runtime.setupIssues.push(`Fault ${fault.instanceId} references unknown wire ${wireId}`);
            continue;
          }
          const mod = getWireMod(runtime, wireId);
          mod.faultTypes.add(fault.type);
          if (fault.type === 'open_circuit') {
            mod.open = true;
          } else {
            mod.extraResistanceOhm +=
              fault.parameters.resistanceOhm ?? defaultExtraResistance(fault.type, fault.severity);
          }
        }
        break;
      }
      case 'short_to_ground': {
        const nodeId =
          fault.targetNodeId ??
          (fault.targetComponentId
            ? config.components.find((item) => item.id === fault.targetComponentId)?.terminals[0]?.nodeId
            : undefined);
        if (!nodeId || !config.nodes.some((node) => node.id === nodeId)) {
          runtime.setupIssues.push(`Fault ${fault.instanceId} has no node target for short to ground`);
          break;
        }
        const toNode = config.nodes.some((node) => node.id === 'CHASSIS_GND') ? 'CHASSIS_GND' : 'BAT_NEG';
        runtime.extraShorts.push({
          faultInstanceId: fault.instanceId,
          type: fault.type,
          fromNodeId: nodeId,
          toNodeId: toNode,
          resistanceOhm: Math.max(fault.parameters.shortResistanceOhm ?? 0.02, 1e-4),
        });
        break;
      }
      case 'short_between_nodes': {
        if (
          !fault.targetNodeId ||
          !fault.targetNodeBId ||
          !config.nodes.some((node) => node.id === fault.targetNodeId) ||
          !config.nodes.some((node) => node.id === fault.targetNodeBId)
        ) {
          runtime.setupIssues.push(`Fault ${fault.instanceId} has invalid nodes for short between nodes`);
          break;
        }
        runtime.extraShorts.push({
          faultInstanceId: fault.instanceId,
          type: fault.type,
          fromNodeId: fault.targetNodeId,
          toNodeId: fault.targetNodeBId,
          resistanceOhm: Math.max(fault.parameters.shortResistanceOhm ?? 0.02, 1e-4),
        });
        break;
      }
      case 'blown_fuse': {
        const fuse = config.fuses.find(
          (item) => item.componentId === fault.targetComponentId || item.id === fault.targetComponentId,
        );
        if (!fuse) {
          runtime.setupIssues.push(`Fault ${fault.instanceId} references no known fuse component`);
          break;
        }
        runtime.forcedBlownManual.add(fuse.id);
        addFaultType(runtime.componentFaults, fuse.componentId, fault.type);
        break;
      }
      case 'failed_starter_relay':
        runtime.relayFailed = true;
        runtime.relayFaulted = true;
        break;
      case 'starter_motor_fault': {
        runtime.starterFaulted = true;
        const override = fault.parameters.starterResistanceOhm;
        runtime.starterResistanceOhm =
          override ??
          (fault.severity === 'high'
            ? config.starter.failedResistanceOhm
            : fault.severity === 'medium'
              ? config.starter.slowCrankResistanceOhm
              : config.starter.slowCrankResistanceOhm * 0.75);
        break;
      }
      case 'weak_battery': {
        runtime.weakBattery = true;
        runtime.batteryEmf = config.battery.weakVoltageV;
        runtime.batteryRDischarge =
          fault.parameters.resistanceOhm ?? config.battery.weakInternalResistanceOhm;
        runtime.batteryRCharge = config.battery.weakChargeAcceptanceResistanceOhm;
        break;
      }
      case 'alternator_undercharging':
        runtime.alternatorMode = 'undercharging';
        runtime.alternatorFaulted = true;
        addFaultType(runtime.componentFaults, config.alternator.regulatorComponentId, fault.type);
        break;
      case 'alternator_overcharging':
        runtime.alternatorMode = 'overcharging';
        runtime.alternatorFaulted = true;
        addFaultType(runtime.componentFaults, config.alternator.regulatorComponentId, fault.type);
        break;
      case 'ignition_switch_fault':
        runtime.ignitionSwitchFault = fault.type;
        runtime.ignitionSwitchSeverity = fault.severity;
        break;
      default:
        break;
    }
  }

  return runtime;
}

function buildNetwork(
  runtime: Runtime,
  contactClosedMap: Record<string, boolean>,
  forcedBlown: Set<string>,
): { edges: ResistorEdge[]; sources: VoltageSource[] } {
  const { config } = runtime;
  const edges: ResistorEdge[] = [];
  const sources: VoltageSource[] = [];

  for (const wire of config.wires) {
    const mod = runtime.wireMods.get(wire.id);
    const open = mod?.open ?? false;
    edges.push({
      key: `wire:${wire.id}`,
      kind: 'wire',
      label: wire.label,
      fromNodeId: wire.fromNodeId,
      toNodeId: wire.toNodeId,
      resistanceOhm: Math.max(wire.nominalResistanceOhm + (mod?.extraResistanceOhm ?? 0), 1e-6),
      open,
      faultTypes: mod ? Array.from(mod.faultTypes) : [],
      wireId: wire.id,
    });
  }

  for (const fuse of config.fuses) {
    edges.push({
      key: `fuse:${fuse.id}`,
      kind: 'fuse',
      label: fuse.label,
      fromNodeId: fuse.fromNodeId,
      toNodeId: fuse.toNodeId,
      resistanceOhm: fuse.nominalResistanceOhm,
      open: forcedBlown.has(fuse.id),
      faultTypes: Array.from(runtime.componentFaults.get(fuse.componentId) ?? []),
      fuseId: fuse.id,
      componentId: fuse.componentId,
    });
  }

  const switchFaulted = runtime.ignitionSwitchFault !== null;
  const switchOpenFault = switchFaulted && runtime.ignitionSwitchSeverity === 'high';
  const switchResistance = switchFaulted
    ? runtime.ignitionSwitchSeverity === 'low'
      ? 8
      : 25
    : config.ignitionSwitch.closedResistanceOhm;
  const switchFaultTypes = switchFaulted
    ? Array.from(runtime.componentFaults.get(config.ignitionSwitch.componentId) ?? [])
    : [];
  const switchFeed = config.ignitionSwitch.feedNodeId;
  const switchStates: Array<{
    key: string;
    label: string;
    to: string;
    closed: boolean;
  }> = [
    {
      key: 'switch:acc',
      label: 'Ignition switch ACC contact',
      to: config.ignitionSwitch.accNodeId,
      closed: runtime.keyState === 'acc' || runtime.keyState === 'run' || runtime.keyState === 'running',
    },
    {
      key: 'switch:run',
      label: 'Ignition switch RUN contact',
      to: config.ignitionSwitch.runNodeId,
      closed: runtime.keyState === 'run' || runtime.keyState === 'running',
    },
    {
      key: 'switch:start',
      label: 'Ignition switch START contact',
      to: config.ignitionSwitch.startNodeId,
      closed: runtime.keyState === 'crank',
    },
  ];
  for (const sw of switchStates) {
    edges.push({
      key: sw.key,
      kind: 'switch',
      label: sw.label,
      fromNodeId: switchFeed,
      toNodeId: sw.to,
      resistanceOhm: switchResistance,
      open: !sw.closed || switchOpenFault,
      faultTypes: switchFaultTypes,
      componentId: config.ignitionSwitch.componentId,
    });
  }

  for (const relay of config.relays) {
    edges.push({
      key: `relay:${relay.id}:coil`,
      kind: 'relay_coil',
      label: `${relay.label} coil`,
      fromNodeId: relay.coilFromNodeId,
      toNodeId: relay.coilToNodeId,
      resistanceOhm: relay.coilResistanceOhm,
      open: false,
      faultTypes: [],
      relayId: relay.id,
      componentId: relay.componentId,
    });
    const requested = contactClosedMap[relay.id] ?? false;
    edges.push({
      key: `relay:${relay.id}:contact`,
      kind: 'relay_contact',
      label: `${relay.label} contact`,
      fromNodeId: relay.contactFromNodeId,
      toNodeId: relay.contactToNodeId,
      resistanceOhm: relay.contactResistanceOhm,
      open: !requested || runtime.relayFailed,
      faultTypes: runtime.relayFailed
        ? Array.from(runtime.componentFaults.get(relay.componentId) ?? [])
        : [],
      relayId: relay.id,
      componentId: relay.componentId,
    });
  }

  edges.push({
    key: `starter:${config.starter.componentId}`,
    kind: 'starter',
    label: `${config.components.find((item) => item.id === config.starter.componentId)?.label ?? 'Starter motor'}`,
    fromNodeId: config.starter.supplyNodeId,
    toNodeId: config.starter.groundNodeId,
    resistanceOhm: Math.max(runtime.starterResistanceOhm, 1e-4),
    open: false,
    faultTypes: Array.from(runtime.componentFaults.get(config.starter.componentId) ?? []),
    componentId: config.starter.componentId,
  });

  for (const load of config.loads) {
    edges.push({
      key: `load:${load.id}`,
      kind: 'load',
      label: load.label,
      fromNodeId: load.fromNodeId,
      toNodeId: load.toNodeId,
      resistanceOhm: load.resistanceOhm,
      open: false,
      faultTypes: Array.from(runtime.componentFaults.get(load.componentId) ?? []),
      loadId: load.id,
      componentId: load.componentId,
    });
  }

  for (const short of runtime.extraShorts) {
    edges.push({
      key: `short:${short.faultInstanceId}`,
      kind: 'extra_short',
      label:
        short.type === 'short_to_ground'
          ? 'Fault: short to ground'
          : 'Fault: short between nodes',
      fromNodeId: short.fromNodeId,
      toNodeId: short.toNodeId,
      resistanceOhm: short.resistanceOhm,
      open: false,
      faultTypes: [short.type],
      faultInstanceId: short.faultInstanceId,
    });
  }

  const alternator = config.alternator;
  const batteryChargingMode = runtime.keyState === 'running';
  sources.push({
    key: 'source:battery',
    kind: 'battery',
    label: config.components.find((item) => item.id === config.battery.componentId)?.label ?? 'Battery',
    posNodeId: config.battery.positiveNodeId,
    negNodeId: config.battery.negativeNodeId,
    emfV: runtime.batteryEmf,
    internalResistanceOhm: batteryChargingMode
      ? runtime.batteryRCharge
      : runtime.batteryRDischarge,
    componentId: config.battery.componentId,
  });

  if (runtime.keyState === 'running') {
    const emf =
      runtime.alternatorMode === 'overcharging'
        ? alternator.overchargeVoltageV
        : runtime.alternatorMode === 'undercharging'
          ? alternator.underchargeVoltageV
          : alternator.nominalVoltageV;
    sources.push({
      key: `source:alternator:${alternator.componentId}`,
      kind: 'alternator',
      label: 'Alternator',
      posNodeId: alternator.outputNodeId,
      negNodeId: alternator.groundNodeId,
      emfV: emf,
      internalResistanceOhm: alternator.internalResistanceOhm,
      componentId: alternator.componentId,
    });
  } else {
    edges.push({
      key: `altinactive:${alternator.componentId}`,
      kind: 'alternator_inactive',
      label: 'Alternator inactive winding path',
      fromNodeId: alternator.outputNodeId,
      toNodeId: alternator.groundNodeId,
      resistanceOhm: alternator.inactiveResistanceOhm,
      open: false,
      faultTypes: [],
      componentId: alternator.componentId,
    });
  }

  return { edges, sources };
}

function solveLinearSystem(matrix: number[][], rhs: number[]): { x: number[]; converged: boolean } {
  const n = rhs.length;
  const a = matrix.map((row) => [...row]);
  const b = [...rhs];

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let pivotAbs = Math.abs(a[col][col]);
    for (let row = col + 1; row < n; row++) {
      const value = Math.abs(a[row][col]);
      if (value > pivotAbs) {
        pivotAbs = value;
        pivotRow = row;
      }
    }
    if (pivotAbs < 1e-18) {
      return { x: new Array(n).fill(0), converged: false };
    }
    if (pivotRow !== col) {
      const tmpRow = a[col];
      a[col] = a[pivotRow];
      a[pivotRow] = tmpRow;
      const tmpB = b[col];
      b[col] = b[pivotRow];
      b[pivotRow] = tmpB;
    }
    const pivot = a[col][col];
    for (let row = col + 1; row < n; row++) {
      const factor = a[row][col] / pivot;
      if (factor === 0) continue;
      for (let j = col; j < n; j++) {
        a[row][j] -= factor * a[col][j];
      }
      b[row] -= factor * b[col];
    }
  }

  const x = new Array(n).fill(0);
  for (let row = n - 1; row >= 0; row--) {
    let sum = b[row];
    for (let col = row + 1; col < n; col++) {
      sum -= a[row][col] * x[col];
    }
    const diag = a[row][row];
    if (Math.abs(diag) < 1e-18) return { x, converged: false };
    x[row] = sum / diag;
  }
  const converged = x.every((value) => Number.isFinite(value));
  return { x: converged ? x : new Array(n).fill(0), converged };
}

function solvePass(
  runtime: Runtime,
  contactClosedMap: Record<string, boolean>,
  forcedBlown: Set<string>,
): RawPass {
  const { config } = runtime;
  const { edges, sources } = buildNetwork(runtime, contactClosedMap, forcedBlown);
  const referenceNodeId = config.battery.negativeNodeId;
  const unknownNodes = config.nodes.filter((node) => node.id !== referenceNodeId);
  const indexByNode = new Map<string, number>();
  unknownNodes.forEach((node, index) => indexByNode.set(node.id, index));
  const size = unknownNodes.length;
  const matrix: number[][] = Array.from({ length: size }, () => new Array(size).fill(0));
  const rhs: number[] = new Array(size).fill(0);

  const nodeIndex = (nodeId: string): number => {
    if (nodeId === referenceNodeId) return -1;
    const index = indexByNode.get(nodeId);
    if (index === undefined) return -1;
    return index;
  };

  const stampResistor = (fromNodeId: string, toNodeId: string, resistanceOhm: number): void => {
    if (resistanceOhm <= 0 || !Number.isFinite(resistanceOhm)) return;
    const conductance = 1 / resistanceOhm;
    const i = nodeIndex(fromNodeId);
    const j = nodeIndex(toNodeId);
    if (i >= 0) matrix[i][i] += conductance;
    if (j >= 0) matrix[j][j] += conductance;
    if (i >= 0 && j >= 0) {
      matrix[i][j] -= conductance;
      matrix[j][i] -= conductance;
    }
  };

  // Tiny leak to keep isolated nodes numerically well-conditioned. This is
  // much smaller than any physical resistance modelled here.
  for (let i = 0; i < size; i++) matrix[i][i] += 1e-12;

  for (const edge of edges) {
    if (edge.open) continue;
    stampResistor(edge.fromNodeId, edge.toNodeId, edge.resistanceOhm);
  }

  for (const source of sources) {
    stampResistor(source.posNodeId, source.negNodeId, source.internalResistanceOhm);
    const injection = source.emfV / source.internalResistanceOhm;
    const posIndex = nodeIndex(source.posNodeId);
    const negIndex = nodeIndex(source.negNodeId);
    if (posIndex >= 0) rhs[posIndex] += injection;
    if (negIndex >= 0) rhs[negIndex] -= injection;
  }

  const solved = solveLinearSystem(matrix, rhs);
  const clampZero = (value: number): number => (Math.abs(value) < 1e-9 ? 0 : value);
  const nodeVoltages: Record<string, number> = {};
  for (const node of config.nodes) {
    const index = nodeIndex(node.id);
    nodeVoltages[node.id] = index >= 0 ? clampZero(solved.x[index]) : 0;
  }

  const edgeCurrents = new Map<string, number>();
  const elementSolutions: ElementSolution[] = [];
  for (const edge of edges) {
    const va = nodeVoltages[edge.fromNodeId] ?? 0;
    const vb = nodeVoltages[edge.toNodeId] ?? 0;
    const drop = clampZero(va - vb);
    const current = edge.open ? 0 : clampZero(drop / edge.resistanceOhm);
    edgeCurrents.set(edge.key, current);
    elementSolutions.push({
      id: edge.key,
      kind: edge.kind,
      label: edge.label,
      fromNodeId: edge.fromNodeId,
      toNodeId: edge.toNodeId,
      resistanceOhm: edge.open ? null : edge.resistanceOhm,
      currentA: current,
      voltageDropV: drop,
      open: edge.open,
      wireId: edge.wireId,
      fuseId: edge.fuseId,
      relayId: edge.relayId,
      faultTypes: [...edge.faultTypes],
    });
  }

  const sourceCurrents = new Map<string, number>();
  for (const source of sources) {
    const vp = nodeVoltages[source.posNodeId] ?? 0;
    const vn = nodeVoltages[source.negNodeId] ?? 0;
    const currentPosToNeg = clampZero((vp - vn - source.emfV) / source.internalResistanceOhm);
    sourceCurrents.set(source.key, currentPosToNeg);
    elementSolutions.push({
      id: source.key,
      kind: source.kind,
      label: source.label,
      fromNodeId: source.posNodeId,
      toNodeId: source.negNodeId,
      resistanceOhm: source.internalResistanceOhm,
      currentA: currentPosToNeg,
      voltageDropV: vp - vn,
      open: false,
      faultTypes: [],
    });
  }

  const wireStates: Record<string, WireState> = {};
  for (const wire of config.wires) {
    const edge = edges.find((item) => item.wireId === wire.id);
    if (!edge) continue;
    const current = edgeCurrents.get(edge.key) ?? 0;
    const va = nodeVoltages[wire.fromNodeId] ?? 0;
    const vb = nodeVoltages[wire.toNodeId] ?? 0;
    wireStates[wire.id] = {
      wireId: wire.id,
      label: wire.label,
      role: wire.role,
      fromNodeId: wire.fromNodeId,
      toNodeId: wire.toNodeId,
      voltageFromV: va,
      voltageToV: vb,
      voltageDropV: va - vb,
      currentA: current,
      currentDirection: current > 1e-6 ? 'forward' : current < -1e-6 ? 'reverse' : 'none',
      resistanceOhm: edge.open ? Number.POSITIVE_INFINITY : edge.resistanceOhm,
      open: edge.open,
      faulted: edge.open || edge.faultTypes.length > 0,
      faultTypes: [...edge.faultTypes],
    };
  }

  const fuseData: Record<string, FuseData> = {};
  for (const fuse of config.fuses) {
    const edge = edges.find((item) => item.fuseId === fuse.id);
    if (!edge) continue;
    fuseData[fuse.id] = {
      currentA: edgeCurrents.get(edge.key) ?? 0,
      voltageDropV: (nodeVoltages[fuse.fromNodeId] ?? 0) - (nodeVoltages[fuse.toNodeId] ?? 0),
      faultTypes: [...edge.faultTypes],
    };
  }

  const relayCurrents: Record<string, { coilCurrentA: number; contactCurrentA: number }> = {};
  const relayContactUsed: Record<string, boolean> = {};
  for (const relay of config.relays) {
    relayCurrents[relay.id] = {
      coilCurrentA: edgeCurrents.get(`relay:${relay.id}:coil`) ?? 0,
      contactCurrentA: edgeCurrents.get(`relay:${relay.id}:contact`) ?? 0,
    };
    relayContactUsed[relay.id] = (contactClosedMap[relay.id] ?? false) && !runtime.relayFailed;
  }

  return {
    converged: solved.converged,
    nodeVoltages,
    edges,
    edgeCurrents,
    sourceCurrents,
    elementSolutions,
    wireStates,
    fuseData,
    relayCurrents,
    relayContactUsed,
  };
}

function crankOutcomeFor(
  runtime: Runtime,
  battery: BatterySolution,
  starterBase: {
    relayEnergized: boolean;
    relayContactClosed: boolean;
    currentA: number;
  },
  fuseStates: Record<string, FuseState>,
): CrankOutcome | null {
  if (runtime.keyState !== 'crank') return null;
  const { config } = runtime;
  const blownFuses = Object.values(fuseStates)
    .filter((fuse) => fuse.blown)
    .map((fuse) => fuse.label);

  if (!starterBase.relayEnergized) {
    const mainFuse =
      config.fuses.find((fuse) => fuse.componentId.includes('main-fuse')) ??
      config.fuses.find((fuse) => fuse.label.toLowerCase().includes('main'));
    const mainFuseState = mainFuse ? fuseStates[mainFuse.id] : undefined;
    let reason = 'No START voltage reaches the relay coil; check the ignition switch feed, main fuse and relay coil ground.';
    if (mainFuseState?.blown) {
      reason = `The main fuse (${mainFuseState.label}) is open, so the ignition START signal never reaches the relay.`;
    } else if (runtime.ignitionSwitchFault) {
      reason = 'The ignition switch is not passing battery voltage to the START terminal.';
    }
    if (blownFuses.length > 0 && !mainFuseState?.blown) {
      reason += ` Blown protection: ${blownFuses.join(', ')}.`;
    }
    return { outcome: 'no_power', explanation: reason };
  }

  if (!starterBase.relayContactClosed) {
    return {
      outcome: 'solenoid_chatter',
      explanation:
        'The relay coil energizes, but the relay contact does not close. In this simulation the relay is failed (single click/chatter, no starter supply).',
    };
  }

  if (starterBase.currentA < 5) {
    return {
      outcome: 'no_power',
      explanation:
        'The relay contact closes, but the starter motor draws almost no current. Check for an open starter/ground path or a starter motor with abnormal resistance.',
    };
  }

  if (battery.voltageV < 9.5 || starterBase.currentA < 110) {
    return {
      outcome: 'slow_crank',
      explanation: `The starter relay closes and the motor draws ${starterBase.currentA.toFixed(1)} A, but battery voltage is ${battery.voltageV.toFixed(2)} V. Cranking is too slow for a normal start.`,
    };
  }

  return {
    outcome: 'started',
    explanation: `The relay closes, the starter draws ${starterBase.currentA.toFixed(1)} A and battery voltage holds ${battery.voltageV.toFixed(2)} V. In this educational model the engine would start.`,
  };
}

/**
 * Deterministic lumped-resistance solver for the shared starting/charging
 * circuit. It is an educational approximation, not an OEM simulation.
 */
export function solveElectricalCircuit(
  config: VehicleElectricalConfiguration,
  input: SolveElectricalInput,
): CircuitSolution {
  const runtime = prepareRuntime(config, input.keyState, input.faults ?? []);
  const forcedBlown = new Set<string>(runtime.forcedBlownManual);
  const autoBlownOrder: string[] = [];
  let contactClosedMap: Record<string, boolean> = {};
  let raw: RawPass | null = null;
  const warnings: string[] = [...runtime.setupIssues];

  for (let iteration = 0; iteration < 20; iteration++) {
    const pass = solvePass(runtime, contactClosedMap, forcedBlown);
    raw = pass;

    let relayChanged = false;
    const nextContactMap: Record<string, boolean> = { ...contactClosedMap };
    for (const relay of config.relays) {
      const coilCurrent = pass.relayCurrents[relay.id]?.coilCurrentA ?? 0;
      const desired =
        runtime.keyState === 'crank' &&
        coilCurrent >= relay.pullInCurrentA &&
        !runtime.relayFailed;
      if ((nextContactMap[relay.id] ?? false) !== desired) {
        nextContactMap[relay.id] = desired;
        relayChanged = true;
      }
    }
    if (relayChanged) {
      contactClosedMap = nextContactMap;
      continue;
    }

    let bestFuse: { fuseId: string; ratio: number } | null = null;
    for (const fuse of config.fuses) {
      if (forcedBlown.has(fuse.id)) continue;
      const data = pass.fuseData[fuse.id];
      if (!data) continue;
      const threshold = fuse.ratingA * fuse.autoBlowMultiplier;
      if (threshold <= 0) continue;
      const ratio = Math.abs(data.currentA) / threshold;
      if (ratio > 1 && (!bestFuse || ratio > bestFuse.ratio)) {
        bestFuse = { fuseId: fuse.id, ratio };
      }
    }
    if (bestFuse) {
      forcedBlown.add(bestFuse.fuseId);
      autoBlownOrder.push(bestFuse.fuseId);
      contactClosedMap = {};
      continue;
    }
    break;
  }

  if (!raw) {
    // This should be unreachable because the loop always runs at least once.
    raw = solvePass(runtime, {}, forcedBlown);
  }

  const autoBlown = new Set(autoBlownOrder);
  const nodeVoltages = raw.nodeVoltages;
  const batteryPosV = nodeVoltages[config.battery.positiveNodeId] ?? 0;
  const batteryNegV = nodeVoltages[config.battery.negativeNodeId] ?? 0;
  const batteryVoltageV = batteryPosV - batteryNegV;
  const batterySourceCurrent = raw.sourceCurrents.get('source:battery') ?? 0;
  const batteryDischargeCurrentA = -batterySourceCurrent;

  const battery: BatterySolution = {
    voltageV: batteryVoltageV,
    currentA: batteryDischargeCurrentA,
    dischargeCurrentA: batteryDischargeCurrentA,
    state: runtime.weakBattery
      ? 'weak'
      : batteryDischargeCurrentA > 0.05
        ? 'discharging'
        : batteryDischargeCurrentA < -0.05
          ? 'charging'
          : 'resting',
    openCircuitVoltageV: runtime.batteryEmf,
    internalResistanceOhm: runtime.batteryRDischarge,
    chargeAcceptanceResistanceOhm: runtime.batteryRCharge,
    charging: batteryDischargeCurrentA < -0.05,
  };

  const alternatorCfg = config.alternator;
  const alternatorActive = runtime.keyState === 'running';
  const altSourceKey = `source:alternator:${alternatorCfg.componentId}`;
  const altSourceCurrent = raw.sourceCurrents.get(altSourceKey) ?? 0;
  const altOutputCurrentA = alternatorActive ? -altSourceCurrent : 0;
  const altOutputVoltageV =
    (nodeVoltages[alternatorCfg.outputNodeId] ?? 0) -
    (nodeVoltages[alternatorCfg.groundNodeId] ?? 0);
  const alternator: AlternatorSolution = {
    active: alternatorActive,
    outputVoltageV: altOutputVoltageV,
    outputCurrentA: altOutputCurrentA,
    state: !alternatorActive
      ? 'inactive'
      : runtime.alternatorMode === 'overcharging'
        ? 'overcharging'
        : runtime.alternatorMode === 'undercharging'
          ? 'undercharging'
          : 'charging',
  };

  const relayStates: Record<string, RelayState> = {};
  for (const relay of config.relays) {
    const currents = raw.relayCurrents[relay.id] ?? { coilCurrentA: 0, contactCurrentA: 0 };
    const energized =
      runtime.keyState === 'crank' &&
      currents.coilCurrentA >= relay.pullInCurrentA;
    const contactClosed = raw.relayContactUsed[relay.id] ?? false;
    relayStates[relay.id] = {
      relayId: relay.id,
      componentId: relay.componentId,
      label: relay.label,
      coilCurrentA: currents.coilCurrentA,
      energized,
      contactClosed,
      failed: runtime.relayFailed,
      contactCurrentA: currents.contactCurrentA,
    };
  }

  const fuseStates: Record<string, FuseState> = {};
  for (const fuse of config.fuses) {
    const data = raw.fuseData[fuse.id] ?? { currentA: 0, voltageDropV: 0, faultTypes: [] };
    fuseStates[fuse.id] = {
      fuseId: fuse.id,
      componentId: fuse.componentId,
      label: fuse.label,
      ratingA: fuse.ratingA,
      currentA: data.currentA,
      blown: forcedBlown.has(fuse.id),
      autoBlown: autoBlown.has(fuse.id),
      faulted: data.faultTypes.length > 0,
      voltageDropV: data.voltageDropV,
    };
  }

  const starterRelay = config.relays.find(
    (relay) => relay.contactToNodeId === config.starter.supplyNodeId,
  ) ?? config.relays[0];
  const starterRelayState = starterRelay ? relayStates[starterRelay.id] : undefined;
  const starterEdgeKey = `starter:${config.starter.componentId}`;
  const starterCurrentA = Math.abs(raw.edgeCurrents.get(starterEdgeKey) ?? 0);
  const starterSupplyV = nodeVoltages[config.starter.supplyNodeId] ?? 0;
  const starterGroundV = nodeVoltages[config.starter.groundNodeId] ?? 0;
  const starterVoltageV = starterSupplyV - starterGroundV;
  const relayEnergized = starterRelayState?.energized ?? false;
  const relayContactClosed = starterRelayState?.contactClosed ?? false;

  const starterBase = {
    engaged: runtime.keyState === 'crank' && relayContactClosed,
    relayEnergized,
    relayContactClosed,
    currentA: starterCurrentA,
    motorVoltageV: starterVoltageV,
  };
  const outcome = crankOutcomeFor(runtime, battery, starterBase, fuseStates);
  const starter: StarterSolution = {
    ...starterBase,
    outcome,
  };

  const groundWireStates = Object.values(raw.wireStates).filter(
    (wire) => wire.role === 'ground_strap' || wire.role === 'battery_negative',
  );
  const groundStrapState =
    groundWireStates.find((wire) => wire.role === 'ground_strap') ?? groundWireStates[0];
  const groundCurrentA = groundStrapState?.currentA ?? 0;
  const engineGroundNode = nodeVoltages.ENGINE_GND;
  const chassisGroundNode = nodeVoltages.CHASSIS_GND ?? 0;
  const groundDropV =
    (engineGroundNode !== undefined ? engineGroundNode : chassisGroundNode) - batteryNegV;
  const groundOpen = groundWireStates.some((wire) => wire.open);
  const groundResistance = groundWireStates.reduce(
    (sum, wire) => sum + wire.resistanceOhm,
    0,
  );
  const ground: GroundSolution = {
    dropV: groundDropV,
    currentA: groundCurrentA,
    ok:
      groundWireStates.length > 0 &&
      !groundOpen &&
      groundResistance <= 0.02 &&
      (Math.abs(groundCurrentA) < 0.5 || Math.abs(groundDropV) <= 0.25),
  };

  const componentStates: Record<string, ComponentState> = {};
  for (const component of config.components) {
    const faultSet = new Set<ElectricalFaultType>(
      runtime.componentFaults.get(component.id) ?? [],
    );
    let currentA = 0;
    let voltageDropV = 0;
    let vTop: number | undefined;
    let vBottom: number | undefined;
    let state: ComponentState['state'] = 'inactive';

    switch (component.kind) {
      case 'battery': {
        currentA = battery.dischargeCurrentA;
        voltageDropV = battery.voltageV;
        vTop = batteryPosV;
        vBottom = batteryNegV;
        state = runtime.weakBattery ? 'weak' : battery.charging ? 'charging' : 'ok';
        break;
      }
      case 'fuse': {
        const fuse = config.fuses.find((item) => item.componentId === component.id);
        if (fuse) {
          const fs = fuseStates[fuse.id];
          currentA = fs.currentA;
          voltageDropV = fs.voltageDropV;
          vTop = nodeVoltages[fuse.fromNodeId] ?? 0;
          vBottom = nodeVoltages[fuse.toNodeId] ?? 0;
          state = fs.blown ? 'blown' : faultSet.size > 0 ? 'faulted' : 'ok';
        }
        break;
      }
      case 'relay': {
        const relay = config.relays.find((item) => item.componentId === component.id);
        if (relay) {
          const rs = relayStates[relay.id];
          currentA = rs.coilCurrentA;
          vTop = nodeVoltages[relay.coilFromNodeId] ?? 0;
          vBottom = nodeVoltages[relay.coilToNodeId] ?? 0;
          voltageDropV = vTop - vBottom;
          state = rs.failed ? 'failed' : rs.energized ? 'energized' : 'inactive';
        }
        break;
      }
      case 'starter': {
        const edge = raw.edges.find((item) => item.key === `starter:${component.id}`);
        currentA = Math.abs(raw.edgeCurrents.get(`starter:${component.id}`) ?? 0);
        vTop = nodeVoltages[config.starter.supplyNodeId] ?? 0;
        vBottom = nodeVoltages[config.starter.groundNodeId] ?? 0;
        voltageDropV = edge ? (vTop ?? 0) - (vBottom ?? 0) : 0;
        state =
          faultSet.size > 0
            ? 'faulted'
            : starter.engaged && currentA > 1
              ? 'energized'
              : 'inactive';
        break;
      }
      case 'alternator':
      case 'regulator': {
        currentA = component.kind === 'alternator' ? alternator.outputCurrentA : alternator.outputCurrentA;
        vTop = nodeVoltages[alternatorCfg.outputNodeId] ?? 0;
        vBottom = nodeVoltages[alternatorCfg.groundNodeId] ?? 0;
        voltageDropV = (vTop ?? 0) - (vBottom ?? 0);
        state =
          alternator.state === 'overcharging'
            ? 'overcharging'
            : alternator.state === 'undercharging'
              ? 'undercharging'
              : alternator.state === 'charging'
                ? 'charging'
                : 'inactive';
        break;
      }
      case 'switch': {
        for (const key of ['switch:acc', 'switch:run', 'switch:start']) {
          currentA += raw.edgeCurrents.get(key) ?? 0;
        }
        vTop = nodeVoltages[config.ignitionSwitch.feedNodeId] ?? 0;
        vBottom = nodeVoltages[config.ignitionSwitch.runNodeId] ?? 0;
        voltageDropV = (vTop ?? 0) - (vBottom ?? 0);
        state = faultSet.size > 0 ? 'faulted' : Math.abs(currentA) > 0.001 ? 'energized' : 'inactive';
        break;
      }
      case 'cable': {
        const wireState = Object.values(raw.wireStates).find((wire) => wire.role === 'battery_positive');
        if (wireState) {
          for (const type of wireState.faultTypes) faultSet.add(type);
          currentA = wireState.currentA;
          voltageDropV = wireState.voltageDropV;
          vTop = wireState.voltageFromV;
          vBottom = wireState.voltageToV;
          state = wireState.faulted || faultSet.size > 0 ? 'faulted' : 'ok';
        }
        break;
      }
      case 'ground': {
        const groundRole = component.id.includes('ground-strap')
          ? 'ground_strap'
          : 'battery_negative';
        const wireState = Object.values(raw.wireStates).find((wire) => wire.role === groundRole);
        if (wireState) {
          for (const type of wireState.faultTypes) faultSet.add(type);
          currentA = wireState.currentA;
          voltageDropV = wireState.voltageDropV;
          vTop = wireState.voltageFromV;
          vBottom = wireState.voltageToV;
          state = wireState.faulted || faultSet.size > 0 ? 'faulted' : 'ok';
        }
        break;
      }
      case 'load':
      case 'ecu':
      case 'obd':
      case 'connector': {
        const componentLoads = config.loads.filter((load) => load.componentId === component.id);
        for (const load of componentLoads) {
          const edgeKey = `load:${load.id}`;
          currentA += raw.edgeCurrents.get(edgeKey) ?? 0;
        }
        const firstLoad = componentLoads[0];
        if (firstLoad) {
          vTop = nodeVoltages[firstLoad.fromNodeId] ?? 0;
          vBottom = nodeVoltages[firstLoad.toNodeId] ?? 0;
          voltageDropV = (vTop ?? 0) - (vBottom ?? 0);
        }
        state =
          faultSet.size > 0
            ? 'faulted'
            : Math.abs(currentA) > 0.01
              ? 'energized'
              : 'inactive';
        break;
      }
      default:
        state = faultSet.size > 0 ? 'faulted' : 'inactive';
        break;
    }

    componentStates[component.id] = {
      componentId: component.id,
      label: component.label,
      kind: component.kind,
      vTop,
      vBottom,
      currentA,
      voltageDropV,
      state,
      faultTypes: Array.from(faultSet),
    };
  }

  for (const short of runtime.extraShorts) {
    warnings.push(
      `Simulated short circuit: ${short.fromNodeId} → ${short.toNodeId} (${short.resistanceOhm} Ω).`,
    );
  }
  for (const fuseId of autoBlownOrder) {
    const fuse = config.fuses.find((item) => item.id === fuseId);
    const data = raw.fuseData[fuseId];
    if (fuse) {
      warnings.push(
        `Protection device ${fuse.label} auto-opened after simulated overcurrent (${Math.abs(data?.currentA ?? 0).toFixed(1)} A vs ${fuse.ratingA} A rating).`,
      );
    }
  }
  if (!ground.ok && groundStrapState && Math.abs(groundCurrentA) >= 0.5) {
    warnings.push(
      `Ground-side voltage drop is high: ${Math.abs(groundDropV).toFixed(2)} V at ${Math.abs(groundCurrentA).toFixed(1)} A. Check the ground strap and chassis/engine ground connections.`,
    );
  }
  if (alternator.state === 'overcharging') {
    warnings.push(`Simulated charging voltage is high (${batteryVoltageV.toFixed(2)} V at the battery).`);
  }
  if (alternator.state === 'undercharging') {
    warnings.push(`Simulated charging voltage is low (${batteryVoltageV.toFixed(2)} V at the battery while running).`);
  }
  if (!raw.converged) {
    warnings.push('The educational solver did not fully converge; treat these readings as approximate.');
  }

  return {
    source: 'EDUCATIONAL_SIMULATION',
    circuitId: config.circuitId,
    vehicleId: config.vehicleId,
    keyState: runtime.keyState,
    converged: raw.converged,
    nodeVoltages,
    elements: raw.elementSolutions,
    wireStates: raw.wireStates,
    fuseStates,
    relayStates,
    componentStates,
    battery,
    alternator,
    starter,
    ground,
    activeFaultInstanceIds: [...runtime.activeFaultInstanceIds],
    triggeredAutoBlownFuseIds: [...autoBlownOrder],
    warnings,
  };
}

export function describeCrankOutcome(solution: CircuitSolution): string {
  if (!solution.starter.outcome) return 'Not cranking.';
  return `${solution.starter.outcome.outcome}: ${solution.starter.outcome.explanation}`;
}
