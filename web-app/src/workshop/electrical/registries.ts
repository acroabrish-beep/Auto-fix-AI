import type {
  CircuitNodeDefinition,
  ComponentDefinition,
  ConnectorDefinition,
  VehicleElectricalConfiguration,
  WireDefinition,
} from './types';

export class CircuitRegistry {
  private readonly entries = new Map<string, { id: string; name: string }>();

  constructor(circuitId: string, name: string) {
    this.entries.set(circuitId, { id: circuitId, name });
  }

  get(id: string): { id: string; name: string } | undefined {
    return this.entries.get(id);
  }

  all(): Array<{ id: string; name: string }> {
    return Array.from(this.entries.values());
  }
}

function assertUniqueIds<T extends { id: string }>(items: T[], label: string): void {
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) {
      throw new Error(`Duplicate ${label} id: ${item.id}`);
    }
    seen.add(item.id);
  }
}

export class CircuitNodeRegistry {
  private readonly entries = new Map<string, CircuitNodeDefinition>();

  constructor(nodes: CircuitNodeDefinition[]) {
    assertUniqueIds(nodes, 'node');
    for (const node of nodes) this.entries.set(node.id, node);
  }

  get(id: string): CircuitNodeDefinition | undefined {
    return this.entries.get(id);
  }

  require(id: string): CircuitNodeDefinition {
    const node = this.entries.get(id);
    if (!node) throw new Error(`Unknown circuit node: ${id}`);
    return node;
  }

  all(): CircuitNodeDefinition[] {
    return Array.from(this.entries.values());
  }
}

export class WireRegistry {
  private readonly entries = new Map<string, WireDefinition>();

  constructor(wires: WireDefinition[]) {
    assertUniqueIds(wires, 'wire');
    for (const wire of wires) this.entries.set(wire.id, wire);
  }

  get(id: string): WireDefinition | undefined {
    return this.entries.get(id);
  }

  require(id: string): WireDefinition {
    const wire = this.entries.get(id);
    if (!wire) throw new Error(`Unknown wire: ${id}`);
    return wire;
  }

  all(): WireDefinition[] {
    return Array.from(this.entries.values());
  }

  byRole(role: WireDefinition['role']): WireDefinition | undefined {
    return this.all().find((wire) => wire.role === role);
  }
}

export class ComponentRegistry {
  private readonly entries = new Map<string, ComponentDefinition>();

  constructor(components: ComponentDefinition[]) {
    assertUniqueIds(components, 'component');
    for (const component of components) {
      this.entries.set(component.id, component);
      for (const terminal of component.terminals) {
        if (terminal.componentId !== component.id) {
          throw new Error(
            `Terminal ${terminal.id} declares component ${terminal.componentId} but belongs to ${component.id}`,
          );
        }
      }
    }
  }

  get(id: string): ComponentDefinition | undefined {
    return this.entries.get(id);
  }

  require(id: string): ComponentDefinition {
    const component = this.entries.get(id);
    if (!component) throw new Error(`Unknown component: ${id}`);
    return component;
  }

  all(): ComponentDefinition[] {
    return Array.from(this.entries.values());
  }

  findTerminal(terminalId: string): { component: ComponentDefinition; terminal: ComponentDefinition['terminals'][number] } | undefined {
    for (const component of this.entries.values()) {
      const terminal = component.terminals.find((item) => item.id === terminalId);
      if (terminal) return { component, terminal };
    }
    return undefined;
  }

  forNode(nodeId: string): ComponentDefinition[] {
    return this.all().filter((component) => component.terminals.some((terminal) => terminal.nodeId === nodeId));
  }
}

export class ConnectorRegistry {
  private readonly entries = new Map<string, ConnectorDefinition>();

  constructor(connectors: ConnectorDefinition[]) {
    assertUniqueIds(connectors, 'connector');
    for (const connector of connectors) this.entries.set(connector.id, connector);
  }

  get(id: string): ConnectorDefinition | undefined {
    return this.entries.get(id);
  }

  require(id: string): ConnectorDefinition {
    const connector = this.entries.get(id);
    if (!connector) throw new Error(`Unknown connector: ${id}`);
    return connector;
  }

  all(): ConnectorDefinition[] {
    return Array.from(this.entries.values());
  }
}

/**
 * Validate that the shared registers are internally consistent before a
 * configuration is handed to the solver, measurement or training engines.
 */
export function validateConfiguration(config: VehicleElectricalConfiguration): string[] {
  const issues: string[] = [];
  const nodeIds = new Set(config.nodes.map((node) => node.id));
  const componentIds = new Set(config.components.map((component) => component.id));
  const connectorIds = new Set(config.connectors.map((connector) => connector.id));
  const terminalById = new Map<string, { componentId: string; nodeId: string }>();

  for (const node of config.nodes) {
    if (node.circuitId !== config.circuitId) issues.push(`Node ${node.id} belongs to another circuit`);
    if (!node.scenePartIds.length) issues.push(`Node ${node.id} has no 3D mapping`);
  }

  for (const component of config.components) {
    if (component.circuitId !== config.circuitId) issues.push(`Component ${component.id} belongs to another circuit`);
    if (!component.sceneObjectIds.length) issues.push(`Component ${component.id} has no 3D mapping`);
    for (const terminal of component.terminals) {
      if (terminalById.has(terminal.id)) issues.push(`Duplicate terminal id: ${terminal.id}`);
      terminalById.set(terminal.id, { componentId: component.id, nodeId: terminal.nodeId });
      if (!nodeIds.has(terminal.nodeId)) {
        issues.push(`Terminal ${terminal.id} references unknown node ${terminal.nodeId}`);
      }
    }
  }

  for (const connector of config.connectors) {
    if (!connector.sceneObjectIds.length) issues.push(`Connector ${connector.id} has no 3D mapping`);
    if (!componentIds.has(connector.componentId)) {
      issues.push(`Connector ${connector.id} references unknown component ${connector.componentId}`);
    }
    let ownsTerminal = false;
    for (const terminalId of connector.terminalIds) {
      const terminal = terminalById.get(terminalId);
      if (!terminal) {
        issues.push(`Connector ${connector.id} references unknown terminal ${terminalId}`);
      } else if (terminal.componentId === connector.componentId) {
        ownsTerminal = true;
      }
    }
    if (!ownsTerminal) {
      issues.push(`Connector ${connector.id} does not reference any terminal of ${connector.componentId}`);
    }
  }

  for (const wire of config.wires) {
    if (wire.circuitId !== config.circuitId) issues.push(`Wire ${wire.id} belongs to another circuit`);
    if (!nodeIds.has(wire.fromNodeId)) issues.push(`Wire ${wire.id} has unknown fromNode ${wire.fromNodeId}`);
    if (!nodeIds.has(wire.toNodeId)) issues.push(`Wire ${wire.id} has unknown toNode ${wire.toNodeId}`);
    if (!componentIds.has(wire.fromComponentId)) issues.push(`Wire ${wire.id} has unknown fromComponent ${wire.fromComponentId}`);
    if (!componentIds.has(wire.toComponentId)) issues.push(`Wire ${wire.id} has unknown toComponent ${wire.toComponentId}`);
    const fromTerminal = terminalById.get(wire.fromTerminalId);
    const toTerminal = terminalById.get(wire.toTerminalId);
    if (!fromTerminal) {
      issues.push(`Wire ${wire.id} has unknown fromTerminal ${wire.fromTerminalId}`);
    } else {
      if (fromTerminal.componentId !== wire.fromComponentId) {
        issues.push(
          `Wire ${wire.id} fromTerminal ${wire.fromTerminalId} belongs to ${fromTerminal.componentId}, not ${wire.fromComponentId}`,
        );
      }
      if (fromTerminal.nodeId !== wire.fromNodeId) {
        issues.push(
          `Wire ${wire.id} fromTerminal ${wire.fromTerminalId} is on ${fromTerminal.nodeId}, not ${wire.fromNodeId}`,
        );
      }
    }
    if (!toTerminal) {
      issues.push(`Wire ${wire.id} has unknown toTerminal ${wire.toTerminalId}`);
    } else {
      if (toTerminal.componentId !== wire.toComponentId) {
        issues.push(
          `Wire ${wire.id} toTerminal ${wire.toTerminalId} belongs to ${toTerminal.componentId}, not ${wire.toComponentId}`,
        );
      }
      if (toTerminal.nodeId !== wire.toNodeId) {
        issues.push(
          `Wire ${wire.id} toTerminal ${wire.toTerminalId} is on ${toTerminal.nodeId}, not ${wire.toNodeId}`,
        );
      }
    }
    if (!wire.sceneObjectIds.length) issues.push(`Wire ${wire.id} has no 3D scene mapping`);
    if (wire.nominalResistanceOhm <= 0) issues.push(`Wire ${wire.id} resistance must be positive`);
    if (!wire.harnessRouteIds.length) issues.push(`Wire ${wire.id} has no 3D harness mapping`);
    for (const connectorId of wire.connectorIds) {
      if (!connectorIds.has(connectorId)) issues.push(`Wire ${wire.id} references unknown connector ${connectorId}`);
    }
  }

  for (const fuse of config.fuses) {
    if (!componentIds.has(fuse.componentId)) issues.push(`Fuse ${fuse.id} references unknown component ${fuse.componentId}`);
    if (!nodeIds.has(fuse.fromNodeId) || !nodeIds.has(fuse.toNodeId)) {
      issues.push(`Fuse ${fuse.id} references an unknown node`);
    }
  }

  for (const relay of config.relays) {
    if (!componentIds.has(relay.componentId)) issues.push(`Relay ${relay.id} references unknown component ${relay.componentId}`);
    for (const nodeId of [relay.coilFromNodeId, relay.coilToNodeId, relay.contactFromNodeId, relay.contactToNodeId]) {
      if (!nodeIds.has(nodeId)) issues.push(`Relay ${relay.id} references unknown node ${nodeId}`);
    }
  }

  for (const load of config.loads) {
    if (!componentIds.has(load.componentId)) issues.push(`Load ${load.id} references unknown component ${load.componentId}`);
    if (!nodeIds.has(load.fromNodeId) || !nodeIds.has(load.toNodeId)) {
      issues.push(`Load ${load.id} references an unknown node`);
    }
  }

  for (const [label, componentId] of [
    ['battery', config.battery.componentId],
    ['starter', config.starter.componentId],
    ['alternator', config.alternator.componentId],
    ['regulator', config.alternator.regulatorComponentId],
    ['ignition switch', config.ignitionSwitch.componentId],
  ] as const) {
    if (!componentIds.has(componentId)) issues.push(`${label} references unknown component ${componentId}`);
  }

  return issues;
}
