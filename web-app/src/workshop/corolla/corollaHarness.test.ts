import { describe, expect, it } from 'vitest';
import {
  COROLLA_COMPONENTS,
  COROLLA_DEFAULT_CONFIG,
  filterCorollaComponents,
} from './corollaData';
import {
  COROLLA_HARNESS_BRANCHES,
  COROLLA_HARNESS_CONNECTORS,
  COROLLA_HARNESS_DISCLAIMER,
  COROLLA_HARNESS_LEGEND,
  getCorollaHarnessBranch,
  getCorollaHarnessConnector,
  getCircuitNodeComponentId,
  getHarnessBranchesForCircuit,
  getHarnessBranchIdsForComponent,
  getHarnessCircuitIdsForComponent,
  isCorollaHarnessSelection,
} from './corollaHarness';
import { COROLLA_SENSOR_DETAILS, getCorollaSensorDetails } from './corollaSensors';
import {
  COROLLA_PRACTICAL_WORKFLOWS,
  getCorollaPracticalWorkflow,
  getDefaultWorkflowSteps,
} from './corollaPracticalWorkflows';
import { COROLLA_VERIFIED_CIRCUITS, filterCorollaCircuits } from './corollaElectrical';

describe('corolla sensor metadata', () => {
  it('includes complete educational metadata for every selectable engine sensor', () => {
    expect(COROLLA_SENSOR_DETAILS.map((sensor) => sensor.code)).toEqual([
      'CKP',
      'CMP',
      'ECT',
      'MAF',
      'TPS',
      'KNK',
      'O2 B1S1',
      'O2 B1S2',
    ]);

    for (const sensor of COROLLA_SENSOR_DETAILS) {
      expect(sensor.locationAccuracy).toBe('Approximate educational placement');
      expect(sensor.functionEn.length).toBeGreaterThan(20);
      expect(sensor.locationEn).toMatch(/Approximate educational placement/);
      expect(sensor.signal.length).toBeGreaterThan(10);
      expect(sensor.ecuPurpose.length).toBeGreaterThan(15);
      expect(sensor.failureSymptoms.length).toBeGreaterThanOrEqual(2);
      expect(sensor.testingMethod.length).toBeGreaterThan(20);
      expect(sensor.sourceRefs.length).toBeGreaterThan(0);
      expect(sensor.sourceRefs[0].manualId).toBe('EWD533U');
      expect(sensor.sourceRefs[0].pdfFilename).toBe('58 engine control.pdf');
      expect(getCorollaHarnessBranch(sensor.harnessBranchId)).toBeTruthy();
      expect(sensor.circuits.every((circuit) => circuit === 'circuit_58' || circuit === 'circuit_142')).toBe(true);
    }

    // ECT/TPS carry the verified E2/T1 relationship references; no pinout values are invented.
    expect(getCorollaSensorDetails('cor_sensor_ect')?.ecuPurpose).toMatch(/E2.*E3–E6/);
    expect(getCorollaSensorDetails('cor_sensor_tps')?.locationEn).toMatch(/T1/);
    expect(getCorollaSensorDetails('cor_sensor_ckp')).toBeTruthy();
    expect(getCorollaSensorDetails('missing')).toBeUndefined();
  });
});

describe('corolla educational harness metadata', () => {
  it('defines complete routed branches, legend colors, connectors and disclaimers', () => {
    expect(COROLLA_HARNESS_BRANCHES.length).toBe(9);
    expect(COROLLA_HARNESS_LEGEND.length).toBe(9);
    expect(COROLLA_HARNESS_CONNECTORS.length).toBe(8);
    expect(COROLLA_HARNESS_DISCLAIMER).toMatch(/not OEM harness geometry/i);
    expect(COROLLA_HARNESS_DISCLAIMER).toMatch(/not.*OEM wire colors/i);

    const legendIds = new Set(COROLLA_HARNESS_LEGEND.map((item) => item.id));
    for (const branch of COROLLA_HARNESS_BRANCHES) {
      expect(legendIds.has(branch.legendId)).toBe(true);
      expect(branch.paths.length).toBeGreaterThan(0);
      expect(branch.paths.every((path) => path.length >= 2)).toBe(true);
      expect(branch.connectedComponentIds.length).toBeGreaterThan(0);
      expect(branch.circuits.length).toBeGreaterThan(0);
      expect(branch.routingNote.length).toBeGreaterThan(20);
      expect(branch.sourceReference.length).toBeGreaterThan(10);
      expect(branch.wireHex).toBeGreaterThanOrEqual(0);
      // No branch path point should be non-finite.
      expect(
        branch.paths.every((path) => path.every((point) => point.every((value) => Number.isFinite(value)))),
      ).toBe(true);
    }

    for (const connector of COROLLA_HARNESS_CONNECTORS) {
      expect(getCorollaHarnessBranch(connector.branchId)).toBeTruthy();
      expect(legendIds.has(connector.legendId)).toBe(true);
      expect(connector.position.every((value) => Number.isFinite(value))).toBe(true);
      expect(connector.locationNote).toMatch(/Approximate|Not an OEM/);
      expect(connector.sourceReference.length).toBeGreaterThan(10);
      expect(getCorollaHarnessConnector(connector.id)).toEqual(connector);
    }
  });

  it('maps sensors, connectors and branches to connected harness paths and verified circuits', () => {
    expect(isCorollaHarnessSelection('cor_harness_main')).toBe(true);
    expect(isCorollaHarnessSelection('cor_conn_sensors')).toBe(true);
    expect(isCorollaHarnessSelection('cor_sensor_ckp')).toBe(false);

    expect(getHarnessCircuitIdsForComponent('cor_sensor_ckp')).toEqual(
      expect.arrayContaining(['circuit_58']),
    );
    expect(getHarnessBranchIdsForComponent('cor_sensor_ckp')).toContain('cor_harness_sensor');
    expect(getHarnessBranchIdsForComponent('cor_conn_sensors')).toContain('cor_harness_sensor');
    expect(getHarnessCircuitIdsForComponent('cor_conn_battery')).toEqual(
      expect.arrayContaining(['circuit_52', 'circuit_56']),
    );

    const circuit58Branches = getHarnessBranchesForCircuit('circuit_58').map((branch) => branch.id);
    expect(circuit58Branches).toEqual(
      expect.arrayContaining([
        'cor_harness_main',
        'cor_harness_ignition',
        'cor_harness_injector',
        'cor_harness_sensor',
        'cor_harness_o2',
      ]),
    );

    expect(getCircuitNodeComponentId('circuit_58', 'CKP')).toBe('cor_sensor_ckp');
    expect(getCircuitNodeComponentId('circuit_58', 'ECM')).toBe('cor_elec_ecm');
    expect(getCircuitNodeComponentId('circuit_142', 'E1')).toBe('cor_at_ect_solenoid');
    expect(getCircuitNodeComponentId('circuit_154', 'S1')).toBe('cor_abs_ecu');
    expect(getCircuitNodeComponentId('circuit_58', 'MISSING')).toBeUndefined();

    // Every connector/branch/sensor extra component exists and stays selectable for C59/A245E configs.
    const allIds = new Set(COROLLA_COMPONENTS.map((component) => component.id));
    for (const record of [
      ...COROLLA_HARNESS_BRANCHES,
      ...COROLLA_HARNESS_CONNECTORS,
      ...COROLLA_SENSOR_DETAILS,
    ]) {
      expect(allIds.has(record.id), `missing component record ${record.id}`).toBe(true);
    }
    expect(filterCorollaComponents(COROLLA_DEFAULT_CONFIG, false).some((c) => c.id === 'cor_sensor_ckp')).toBe(true);
  });

  it('provides synchronized verified circuit 58 with no fabricated pinout details', () => {
    const circuit58 = COROLLA_VERIFIED_CIRCUITS.find((circuit) => circuit.id === 'circuit_58');
    expect(circuit58).toBeTruthy();
    expect(circuit58?.assetPath).toContain('58 engine control.pdf');
    expect(circuit58?.connectorIds).toEqual(['E3–E6', 'E2', 'T1']);
    expect(circuit58?.coverageNoteEn).toMatch(/educational functional labels only/);
    expect(circuit58?.coverageNoteEn).toMatch(/pinouts.*not expanded/i);
    expect(circuit58?.nodes.length).toBeGreaterThanOrEqual(8);
    expect(circuit58?.edges.length).toBeGreaterThanOrEqual(8);

    const c59Circuits = filterCorollaCircuits(COROLLA_DEFAULT_CONFIG).filter(
      (circuit) => circuit.number === '58',
    );
    expect(c59Circuits).toHaveLength(1);
    expect(c59Circuits[0].transmissionGate).toBe('Both');
  });
});

describe('corolla practical workflows', () => {
  it('defines five complete workflows A–E with unique step IDs and valid focus components', () => {
    expect(COROLLA_PRACTICAL_WORKFLOWS.map((workflow) => workflow.code)).toEqual(['A', 'B', 'C', 'D', 'E']);
    const allIds = new Set(COROLLA_COMPONENTS.map((component) => component.id));

    for (const workflow of COROLLA_PRACTICAL_WORKFLOWS) {
      expect(workflow.steps.length).toBeGreaterThanOrEqual(5);
      const stepIds = workflow.steps.map((step) => step.id);
      expect(new Set(stepIds).size).toBe(stepIds.length);
      expect(workflow.objectiveEn.length).toBeGreaterThan(20);
      expect(workflow.titleAm.length).toBeGreaterThan(2);
      if (workflow.focusComponentId) expect(allIds.has(workflow.focusComponentId)).toBe(true);
      for (const step of workflow.steps) {
        expect(step.titleEn.length).toBeGreaterThan(3);
        expect(step.instructionEn.length).toBeGreaterThan(15);
        expect(step.titleAm.length).toBeGreaterThan(1);
        expect(step.instructionAm.length).toBeGreaterThan(2);
      }
    }

    expect(getCorollaPracticalWorkflow('wf_start_engine')?.steps.map((step) => step.id)).toEqual([
      'open_engine_service',
      'key_on',
      'prepare_interlock',
      'starter_engaged',
      'engine_running',
    ]);
    expect(getCorollaPracticalWorkflow('wf_identify_sensors')?.steps).toHaveLength(6);
    expect(getCorollaPracticalWorkflow('wf_inspect_harness')?.steps).toHaveLength(5);
    expect(getCorollaPracticalWorkflow('wf_diagnose_start')?.steps).toHaveLength(5);
    expect(getCorollaPracticalWorkflow('wf_inspect_internal')?.steps).toHaveLength(5);
    expect(getCorollaPracticalWorkflow(null)).toBeUndefined();

    const defaults = getDefaultWorkflowSteps();
    expect(Object.keys(defaults)).toEqual(COROLLA_PRACTICAL_WORKFLOWS.map((workflow) => workflow.id));
    expect(Object.values(defaults).every((steps) => steps.length === 0)).toBe(true);
  });
});
