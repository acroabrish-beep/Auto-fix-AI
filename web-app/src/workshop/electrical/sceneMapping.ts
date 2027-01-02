import type { VehicleElectricalConfiguration } from './types';

export type ElectricalSceneSelectionKind = 'node' | 'wire' | 'component' | 'connector';

/** A selection emitted by the workbench toward a 3D scene. */
export interface ElectricalSceneSelection {
  kind: ElectricalSceneSelectionKind;
  id: string;
  label: string;
  sceneObjectIds: string[];
  harnessRouteIds: string[];
}

/** Lightweight schematic selection retained by the workbench. */
export interface ElectricalSchematicSelection {
  kind: ElectricalSceneSelectionKind;
  id: string;
}

function sceneIdsForSelection(
  config: VehicleElectricalConfiguration,
  selection: ElectricalSchematicSelection,
): string[] {
  switch (selection.kind) {
    case 'node': {
      const node = config.nodes.find((item) => item.id === selection.id);
      return node ? [...node.scenePartIds] : [];
    }
    case 'wire': {
      const wire = config.wires.find((item) => item.id === selection.id);
      return wire ? [...wire.sceneObjectIds, ...wire.harnessRouteIds] : [];
    }
    case 'component': {
      const component = config.components.find((item) => item.id === selection.id);
      return component ? [...component.sceneObjectIds, ...component.harnessRouteIds] : [];
    }
    case 'connector': {
      const connector = config.connectors.find((item) => item.id === selection.id);
      return connector ? [...connector.sceneObjectIds] : [];
    }
    default:
      return [];
  }
}

/**
 * True when the currently highlighted schematic entity already corresponds to
 * a scene ID. Used to avoid overwriting a user's schematic click when the
 * parent page echoes the mapped 3D ID back through the selectedSceneId prop.
 */
export function selectionMatchesScene(
  config: VehicleElectricalConfiguration,
  selection: ElectricalSchematicSelection | null,
  sceneId: string | null | undefined,
): boolean {
  if (!selection || !sceneId) return false;
  return sceneIdsForSelection(config, selection).includes(sceneId);
}

/**
 * Resolve a 3D component/harness/connector ID back to the shared schematic.
 *
 * Priority:
 * 1. Explicit harness route IDs select the corresponding wire.
 * 2. Primary 3D mappings of components, connectors, wires, then nodes.
 * 3. Secondary mappings (for example a part shared by several components).
 *
 * This keeps shared logic vehicle-agnostic; all vehicle-specific IDs remain
 * in the vehicle configurations.
 */
export function resolveSceneSelection(
  config: VehicleElectricalConfiguration,
  sceneId: string | null | undefined,
): ElectricalSchematicSelection | null {
  if (!sceneId) return null;

  const routeWire = config.wires.find((wire) => wire.harnessRouteIds.includes(sceneId));
  if (routeWire) return { kind: 'wire', id: routeWire.id };

  const primaryComponent = config.components.find(
    (component) => component.sceneObjectIds[0] === sceneId,
  );
  if (primaryComponent) return { kind: 'component', id: primaryComponent.id };

  const primaryConnector = config.connectors.find(
    (connector) => connector.sceneObjectIds[0] === sceneId,
  );
  if (primaryConnector) return { kind: 'connector', id: primaryConnector.id };

  const secondaryComponent = config.components.find((component) =>
    component.sceneObjectIds.includes(sceneId),
  );
  if (secondaryComponent) return { kind: 'component', id: secondaryComponent.id };

  const sceneWire = config.wires.find((wire) => wire.sceneObjectIds.includes(sceneId));
  if (sceneWire) return { kind: 'wire', id: sceneWire.id };

  const secondaryConnector = config.connectors.find((connector) =>
    connector.sceneObjectIds.includes(sceneId),
  );
  if (secondaryConnector) return { kind: 'connector', id: secondaryConnector.id };

  const primaryNode = config.nodes.find((node) => node.scenePartIds[0] === sceneId);
  if (primaryNode) return { kind: 'node', id: primaryNode.id };

  const secondaryNode = config.nodes.find((node) => node.scenePartIds.includes(sceneId));
  if (secondaryNode) return { kind: 'node', id: secondaryNode.id };

  return null;
}
