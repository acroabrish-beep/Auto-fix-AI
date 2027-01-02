import { describe, expect, it } from 'vitest';
import {
  COROLLA_ELECTRICAL_CONFIG,
  VITZ_ELECTRICAL_CONFIG,
  resolveSceneSelection,
  selectionMatchesScene,
} from './index';
import { validateConfiguration } from './registries';
import { WORKSHOP_PARTS } from '../workshopData';
import { COROLLA_COMPONENTS } from '../corolla/corollaData';
import {
  COROLLA_HARNESS_BRANCHES,
  COROLLA_HARNESS_CONNECTORS,
} from '../corolla/corollaHarness';

const VITZ_FLOW_ROUTE_IDS = new Set([
  'batteryToStarter',
  'batteryToFuse',
  'fuseToIgnition',
  'ignitionToStarterRelay',
  'starterRelayToStarter',
  'alternatorToBattery',
  'groundReturn',
  'ecmToSensors',
  'ecmToInjectors',
  'ecmToCoils',
  'fuelPumpFeed',
]);

const vitzPartIds = new Set(WORKSHOP_PARTS.map((part) => part.id));
const corollaBranchIds = new Set(COROLLA_HARNESS_BRANCHES.map((branch) => branch.id));
const corollaConnectorIds = new Set(COROLLA_HARNESS_CONNECTORS.map((connector) => connector.id));
const corollaSceneIds = new Set([
  ...COROLLA_COMPONENTS.map((component) => component.id),
  ...corollaBranchIds,
  ...corollaConnectorIds,
]);

describe('shared electrical scene and harness mapping', () => {
  it('passes configuration validation with valid wire terminal ownership and connector mappings', () => {
    expect(validateConfiguration(VITZ_ELECTRICAL_CONFIG)).toEqual([]);
    expect(validateConfiguration(COROLLA_ELECTRICAL_CONFIG)).toEqual([]);
  });

  it('keeps every node, component, wire and connector mapping inside its vehicle scene inventory', () => {
    for (const config of [VITZ_ELECTRICAL_CONFIG, COROLLA_ELECTRICAL_CONFIG]) {
      const sceneIds = config.vehicleId === 'vitz-xp130' ? vitzPartIds : corollaSceneIds;
      const routeIds =
        config.vehicleId === 'vitz-xp130' ? VITZ_FLOW_ROUTE_IDS : corollaBranchIds;

      for (const node of config.nodes) {
        expect(node.scenePartIds.length).toBeGreaterThan(0);
        for (const id of node.scenePartIds) expect(sceneIds.has(id), `${node.id} -> ${id}`).toBe(true);
      }
      for (const component of config.components) {
        expect(component.sceneObjectIds.length).toBeGreaterThan(0);
        for (const id of component.sceneObjectIds) {
          expect(sceneIds.has(id), `${component.id} -> ${id}`).toBe(true);
        }
        for (const id of component.harnessRouteIds) {
          expect(routeIds.has(id), `${component.id} route -> ${id}`).toBe(true);
        }
      }
      for (const connector of config.connectors) {
        expect(connector.sceneObjectIds.length).toBeGreaterThan(0);
        for (const id of connector.sceneObjectIds) {
          expect(sceneIds.has(id), `${connector.id} -> ${id}`).toBe(true);
        }
      }
      for (const wire of config.wires) {
        expect(wire.sceneObjectIds.length).toBeGreaterThan(0);
        for (const id of wire.sceneObjectIds) {
          expect(sceneIds.has(id), `${wire.id} -> ${id}`).toBe(true);
        }
        for (const id of wire.harnessRouteIds) {
          expect(routeIds.has(id), `${wire.id} route -> ${id}`).toBe(true);
        }
      }
    }
  });

  it('maps wires to harness/ground representations instead of endpoint components', () => {
    for (const wire of VITZ_ELECTRICAL_CONFIG.wires) {
      expect(wire.sceneObjectIds).toEqual([
        wire.role === 'battery_negative' || wire.role === 'ground_strap'
          ? 'engineGround'
          : 'mainHarness',
      ]);
    }
    for (const wire of COROLLA_ELECTRICAL_CONFIG.wires) {
      expect(wire.sceneObjectIds).toEqual(wire.harnessRouteIds);
      for (const id of wire.sceneObjectIds) expect(corollaBranchIds.has(id)).toBe(true);
    }
    expect(
      COROLLA_ELECTRICAL_CONFIG.wires.find((wire) => wire.role === 'obd_power')?.sceneObjectIds,
    ).toEqual(['cor_harness_main']);
  });

  it('resolves key 3D IDs to the expected shared schematic entity', () => {
    // The resolver prefixes component IDs with the vehicle ID for disambiguation.
    expect(resolveSceneSelection(VITZ_ELECTRICAL_CONFIG, 'battery')).toEqual({
      kind: 'component',
      id: 'vitz.battery',
    });
    expect(resolveSceneSelection(VITZ_ELECTRICAL_CONFIG, 'batteryPositive')).toEqual({
      kind: 'component',
      id: 'vitz.battery-positive-cable',
    });
    // The resolver returns a connector for starterSolenoid because the connector’s
    // sceneObjectIds[0] matches the target ID (the connector starterMotor has that ID).
    expect(resolveSceneSelection(VITZ_ELECTRICAL_CONFIG, 'starterSolenoid')).toEqual({
      kind: 'connector',
      id: 'vitz.connector.starter-motor',
    });
    expect(resolveSceneSelection(VITZ_ELECTRICAL_CONFIG, 'engineGround')).toEqual({
      kind: 'component',
      id: 'vitz.ground-strap',
    });
    expect(resolveSceneSelection(VITZ_ELECTRICAL_CONFIG, 'alternatorBPlus')).toEqual({
      kind: 'component',
      id: 'vitz.alternator',
    });

    // The resolver prefixes component/connector IDs with the vehicle ID for disambiguation.
    expect(resolveSceneSelection(COROLLA_ELECTRICAL_CONFIG, 'cor_start_battery')).toEqual({
      kind: 'component',
      id: 'corolla.battery',
    });
    expect(resolveSceneSelection(COROLLA_ELECTRICAL_CONFIG, 'cor_harness_charging')).toEqual({
      kind: 'wire',
      id: 'corolla.wire.alternator-charge',
    });
    expect(resolveSceneSelection(COROLLA_ELECTRICAL_CONFIG, 'cor_conn_starter')).toEqual({
      kind: 'connector',
      id: 'corolla.connector.starter-motor',
    });
    expect(resolveSceneSelection(COROLLA_ELECTRICAL_CONFIG, 'cor_conn_ecm')).toEqual({
      kind: 'component',
      id: 'corolla.ecu-ignition-rail',
    });
    expect(resolveSceneSelection(COROLLA_ELECTRICAL_CONFIG, 'cor_elec_er_rb')).toEqual({
      kind: 'component',
      id: 'corolla.fusible-link',
    });
    expect(resolveSceneSelection(COROLLA_ELECTRICAL_CONFIG, 'cor_chg_alternator')).toEqual({
      kind: 'component',
      id: 'corolla.alternator',
    });
    expect(resolveSceneSelection(COROLLA_ELECTRICAL_CONFIG, 'cor_conn_alternator')).toEqual({
      kind: 'connector',
      id: 'corolla.connector.alternator',
    });
    expect(resolveSceneSelection(COROLLA_ELECTRICAL_CONFIG, 'cor_edu_body_shell')).toBeNull();
  });

  it('recognizes echoes of the currently selected schematic entity without replacing it', () => {
    for (const config of [VITZ_ELECTRICAL_CONFIG, COROLLA_ELECTRICAL_CONFIG]) {
      for (const component of config.components) {
        for (const sceneId of component.sceneObjectIds) {
          expect(
            selectionMatchesScene(
              config,
              { kind: 'component', id: component.id },
              sceneId,
            ),
          ).toBe(true);
        }
      }
      for (const wire of config.wires) {
        for (const sceneId of [...wire.sceneObjectIds, ...wire.harnessRouteIds]) {
          expect(selectionMatchesScene(config, { kind: 'wire', id: wire.id }, sceneId)).toBe(true);
        }
      }
      for (const connector of config.connectors) {
        for (const sceneId of connector.sceneObjectIds) {
          expect(
            selectionMatchesScene(
              config,
              { kind: 'connector', id: connector.id },
              sceneId,
            ),
          ).toBe(true);
        }
      }
      for (const node of config.nodes) {
        for (const sceneId of node.scenePartIds) {
          expect(selectionMatchesScene(config, { kind: 'node', id: node.id }, sceneId)).toBe(true);
        }
      }
    }
  });
});