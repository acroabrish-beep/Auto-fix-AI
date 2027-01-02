import { getFaultCatalogEntry } from './faultCatalog';
import type {
  ElectricalFaultType,
  FaultInstance,
  FaultParameters,
  FaultSeverity,
  FaultTargetKind,
  FaultTargetOption,
  VehicleElectricalConfiguration,
} from './types';

let faultSequence = 0;

export interface CreateFaultOptions {
  instanceId?: string;
  secondaryNodeId?: string;
  severity?: FaultSeverity;
  parameters?: FaultParameters;
}

function defaultWireRole(type: ElectricalFaultType) {
  switch (type) {
    case 'open_circuit':
      return 'battery_positive' as const;
    case 'high_resistance':
    case 'loose_connection':
      return 'starter_feed' as const;
    case 'corroded_terminal':
      return 'battery_positive' as const;
    case 'charging_voltage_drop':
      return 'alternator_charge' as const;
    case 'poor_ground':
      return 'ground_strap' as const;
    default:
      return undefined;
  }
}

function componentKindsForFault(type: ElectricalFaultType): string[] {
  switch (type) {
    case 'blown_fuse':
      return ['fuse'];
    case 'failed_starter_relay':
      return ['relay'];
    case 'starter_motor_fault':
      return ['starter'];
    case 'weak_battery':
      return ['battery'];
    case 'alternator_undercharging':
    case 'alternator_overcharging':
      return ['alternator', 'regulator'];
    case 'ignition_switch_fault':
      return ['switch'];
    default:
      return [];
  }
}

/**
 * List meaningful target options for a fault type. This drives the instructor
 * and student fault-injection controls without exposing internal solver IDs.
 */
export function listFaultTargets(
  config: VehicleElectricalConfiguration,
  type: ElectricalFaultType,
): FaultTargetOption[] {
  const entry = getFaultCatalogEntry(type);
  const kind = entry.targetKind;

  if (kind === 'wire' || kind === 'connector') {
    const wires: FaultTargetOption[] = config.wires.map((wire) => ({
      id: wire.id,
      label: `${wire.label} [${wire.fromNodeId} → ${wire.toNodeId}]`,
      kind: 'wire',
    }));
    if (type === 'loose_connection' || type === 'corroded_terminal' || kind === 'connector') {
      const connectors: FaultTargetOption[] = config.connectors.map((connector) => ({
        id: connector.id,
        label: `Connector: ${connector.label}`,
        kind: 'connector',
      }));
      return [...wires, ...connectors];
    }
    return wires;
  }

  if (kind === 'node') {
    return config.nodes.map((node) => ({
      id: node.id,
      label: `${node.label} (${node.id})`,
      kind: 'node',
    }));
  }

  if (kind === 'node_pair') {
    return config.nodes.map((node) => ({
      id: node.id,
      label: `${node.label} (${node.id})`,
      kind: 'node_pair',
    }));
  }

  const kinds = componentKindsForFault(type);
  return config.components
    .filter((component) => kinds.includes(component.kind))
    .map((component) => ({
      id: component.id,
      label: `${component.label} (${component.kind})`,
      kind: 'component',
    }));
}

export function defaultFaultTargetId(
  config: VehicleElectricalConfiguration,
  type: ElectricalFaultType,
): string | undefined {
  const entry = getFaultCatalogEntry(type);
  switch (entry.targetKind) {
    case 'wire': {
      const role = defaultWireRole(type);
      return (
        (role ? config.wires.find((wire) => wire.role === role)?.id : undefined) ??
        config.wires[0]?.id
      );
    }
    case 'connector':
      return config.connectors[0]?.id;
    case 'node':
      return config.nodes.find((node) => node.id === 'MAIN_FUSE_OUT')?.id ?? config.nodes[0]?.id;
    case 'node_pair':
      return config.nodes.find((node) => node.id === 'MAIN_FUSE_OUT')?.id ?? config.nodes[0]?.id;
    case 'component': {
      if (type === 'blown_fuse') {
        return (
          config.fuses.find((fuse) => fuse.componentId.includes('main-fuse'))?.componentId ??
          config.fuses[0]?.componentId
        );
      }
      const kinds = componentKindsForFault(type);
      return config.components.find((component) => kinds.includes(component.kind))?.id;
    }
    default:
      return undefined;
  }
}

export function createFaultInstance(
  config: VehicleElectricalConfiguration,
  type: ElectricalFaultType,
  targetId?: string,
  options: CreateFaultOptions = {},
): FaultInstance {
  const entry = getFaultCatalogEntry(type);
  const severity = options.severity ?? entry.defaultSeverity;
  const parameters: FaultParameters = { ...options.parameters };
  const base: FaultInstance = {
    instanceId: options.instanceId ?? `fault-${type}-${++faultSequence}`,
    type,
    circuitId: config.circuitId,
    severity,
    parameters,
  };

  const resolvedTarget = targetId ?? defaultFaultTargetId(config, type);

  switch (entry.targetKind) {
    case 'wire': {
      const wire = config.wires.find((item) => item.id === resolvedTarget);
      const connector = config.connectors.find((item) => item.id === resolvedTarget);
      if (connector) {
        base.targetConnectorId = connector.id;
        break;
      }
      if (!wire) {
        throw new Error(`No wire/connector target found for ${type}: ${String(resolvedTarget)}`);
      }
      base.targetWireId = wire.id;
      break;
    }
    case 'connector': {
      const connector = config.connectors.find((item) => item.id === resolvedTarget);
      if (!connector) {
        throw new Error(`No connector target found for ${type}: ${String(resolvedTarget)}`);
      }
      base.targetConnectorId = connector.id;
      break;
    }
    case 'node': {
      const node = config.nodes.find((item) => item.id === resolvedTarget);
      if (!node) throw new Error(`No node target found for ${type}: ${String(resolvedTarget)}`);
      base.targetNodeId = node.id;
      if (type === 'short_to_ground' && parameters.shortResistanceOhm === undefined) {
        parameters.shortResistanceOhm = 0.02;
      }
      break;
    }
    case 'node_pair': {
      const first = config.nodes.find((item) => item.id === resolvedTarget);
      if (!first) throw new Error(`No first node target found for ${type}: ${String(resolvedTarget)}`);
      let secondId = options.secondaryNodeId;
      if (!secondId || secondId === first.id) {
        const preferred = ['CHASSIS_GND', 'FUSIBLE_LINK_OUT', 'MAIN_FUSE_OUT', 'BAT_POS'];
        secondId = config.nodes.find((item) => item.id !== first.id && preferred.includes(item.id))?.id;
        if (secondId === first.id) {
          secondId = config.nodes.find((item) => item.id !== first.id)?.id;
        }
      }
      const second = config.nodes.find((item) => item.id === secondId);
      if (!second) throw new Error(`No second node target found for ${type}: ${String(secondId)}`);
      base.targetNodeId = first.id;
      base.targetNodeBId = second.id;
      if (parameters.shortResistanceOhm === undefined) parameters.shortResistanceOhm = 0.02;
      break;
    }
    case 'component': {
      const component = config.components.find((item) => item.id === resolvedTarget);
      if (!component) {
        throw new Error(`No component target found for ${type}: ${String(resolvedTarget)}`);
      }
      const allowedKinds = componentKindsForFault(type);
      if (!allowedKinds.includes(component.kind)) {
        throw new Error(
          `Component ${component.id} (${component.kind}) is not a valid target for ${type}`,
        );
      }
      base.targetComponentId = component.id;
      break;
    }
    default:
      break;
  }

  return base;
}

/** Update a single fault's target while preserving its instance ID and type. */
export function retargetFaultInstance(
  config: VehicleElectricalConfiguration,
  fault: FaultInstance,
  targetId: string,
  secondaryNodeId?: string,
): FaultInstance {
  const replacement = createFaultInstance(config, fault.type, targetId, {
    instanceId: fault.instanceId,
    secondaryNodeId,
    severity: fault.severity,
    parameters: fault.parameters,
  });
  return replacement;
}

/** Human-readable summary used by the UI and training record. */
export function describeFault(fault: FaultInstance, config: VehicleElectricalConfiguration): string {
  const entry = getFaultCatalogEntry(fault.type);
  if (fault.targetWireId) {
    const wire = config.wires.find((item) => item.id === fault.targetWireId);
    return `${entry.label}: ${wire?.label ?? fault.targetWireId}`;
  }
  if (fault.targetConnectorId) {
    const connector = config.connectors.find((item) => item.id === fault.targetConnectorId);
    return `${entry.label}: ${connector?.label ?? fault.targetConnectorId}`;
  }
  if (fault.targetNodeId && fault.targetNodeBId) {
    return `${entry.label}: ${fault.targetNodeId} ↔ ${fault.targetNodeBId}`;
  }
  if (fault.targetNodeId) {
    return `${entry.label}: ${fault.targetNodeId}`;
  }
  if (fault.targetComponentId) {
    const component = config.components.find((item) => item.id === fault.targetComponentId);
    return `${entry.label}: ${component?.label ?? fault.targetComponentId}`;
  }
  return entry.label;
}

export function faultTargetKind(type: ElectricalFaultType): FaultTargetKind {
  return getFaultCatalogEntry(type).targetKind;
}
