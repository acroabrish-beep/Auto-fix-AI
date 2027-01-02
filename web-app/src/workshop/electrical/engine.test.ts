import { describe, expect, it } from 'vitest';
import {
  COROLLA_ELECTRICAL_CONFIG,
  ELECTRICAL_VEHICLE_CONFIGS,
  FAULT_TYPES,
  INSTRUCTOR_SCENARIO_PRESETS,
  VITZ_ELECTRICAL_CONFIG,
  buildDiagnosticExplanation,
  createFaultInstance,
  createTrainingEngine,
  describeFault,
  listFaultTargets,
  measureElectricalCircuit,
  repairActionForFault,
  solveElectricalCircuit,
  type ElectricalFaultType,
  type ElectricalKeyState,
} from './index';

const REQUIRED_NODES = [
  'BAT_POS',
  'BAT_NEG',
  'FUSIBLE_LINK_OUT',
  'MAIN_FUSE_IN',
  'MAIN_FUSE_OUT',
  'IGN_START',
  'IGN_RUN',
  'IGN_ACC',
  'STARTER_RELAY_OUT',
  'STARTER_B',
  'ALT_B_PLUS',
  'CHASSIS_GND',
  'OBD_PIN16',
];

describe('shared electrical vehicle configurations', () => {
  it('validates both vehicles and exposes every required canonical node', () => {
    for (const config of Object.values(ELECTRICAL_VEHICLE_CONFIGS)) {
      const nodeIds = config.nodes.map((node) => node.id);
      for (const required of REQUIRED_NODES) expect(nodeIds).toContain(required);
      expect(config.registries.wires.all().length).toBeGreaterThanOrEqual(7);
      expect(config.registries.components.all().length).toBeGreaterThanOrEqual(12);
      expect(config.registries.connectors.all().length).toBeGreaterThanOrEqual(7);
      expect(config.isEducationalApproximation).toBe(true);
      expect(config.educationalNotice).toMatch(/simulated|educational/i);
      for (const component of config.components) {
        expect(component.sceneObjectIds.length).toBeGreaterThan(0);
        expect(component.terminals.length).toBeGreaterThan(0);
      }
      for (const wire of config.wires) {
        expect(wire.harnessRouteIds.length).toBeGreaterThan(0);
        expect(config.registries.nodes.get(wire.fromNodeId)).toBeDefined();
        expect(config.registries.nodes.get(wire.toNodeId)).toBeDefined();
      }
    }
  });

  it('keeps stable shared IDs and real vehicle-specific differences', () => {
    expect(VITZ_ELECTRICAL_CONFIG.circuitId).toBe('vitz-xp130.starting-charging.v1');
    expect(COROLLA_ELECTRICAL_CONFIG.circuitId).toBe('corolla-zze130.starting-charging.v1');
    expect(VITZ_ELECTRICAL_CONFIG.vehicleId).not.toBe(COROLLA_ELECTRICAL_CONFIG.vehicleId);
    expect(COROLLA_ELECTRICAL_CONFIG.fuses.length).toBe(VITZ_ELECTRICAL_CONFIG.fuses.length + 1);
    expect(COROLLA_ELECTRICAL_CONFIG.fuses.some((fuse) => fuse.componentId.includes('alt-fuse'))).toBe(true);
    expect(VITZ_ELECTRICAL_CONFIG.fuses.some((fuse) => fuse.componentId.includes('alt-fuse'))).toBe(false);
    expect(COROLLA_ELECTRICAL_CONFIG.fuses.find((f) => f.componentId.includes('main-fuse'))?.ratingA).toBe(30);
    expect(VITZ_ELECTRICAL_CONFIG.fuses.find((f) => f.componentId.includes('main-fuse'))?.ratingA).toBe(40);
    expect(COROLLA_ELECTRICAL_CONFIG.wires.find((w) => w.role === 'alternator_charge')?.toNodeId).toBe('ALT_FUSE_IN');
    expect(VITZ_ELECTRICAL_CONFIG.wires.find((w) => w.role === 'alternator_charge')?.toNodeId).toBe('FUSIBLE_LINK_OUT');
    expect(VITZ_ELECTRICAL_CONFIG.wires.every((wire) => wire.id.startsWith('vitz.'))).toBe(true);
    expect(COROLLA_ELECTRICAL_CONFIG.wires.every((wire) => wire.id.startsWith('corolla.'))).toBe(true);
    // Mapping uses existing 3D IDs without requiring one vehicle's scene IDs in the other.
    // Wires are mapped to their 3D harness/ground representation rather than endpoint components.
    expect(VITZ_ELECTRICAL_CONFIG.wires.map((w) => w.sceneObjectIds).flat()).toEqual(
      expect.arrayContaining(['mainHarness', 'engineGround']),
    );
    expect(COROLLA_ELECTRICAL_CONFIG.wires.map((w) => w.sceneObjectIds).flat()).toContain('cor_harness_power');
    expect(COROLLA_ELECTRICAL_CONFIG.components.find((c) => c.id.includes('starter-motor'))?.sceneObjectIds).toContain('cor_start_starter');
    expect(
      COROLLA_ELECTRICAL_CONFIG.connectors.find((connector) => connector.componentId.includes('starter-motor'))
        ?.sceneObjectIds,
    ).toContain('cor_conn_starter');
    expect(COROLLA_ELECTRICAL_CONFIG.components.find((c) => c.kind === 'ecu')?.sceneObjectIds).toContain(
      'cor_conn_ecm',
    );
  });

  it('has a catalog entry and target list for every one of the 15 fault types', () => {
    expect(FAULT_TYPES).toHaveLength(15);
    for (const type of FAULT_TYPES) {
      const targets = listFaultTargets(VITZ_ELECTRICAL_CONFIG, type);
      expect(targets.length).toBeGreaterThan(0);
      const fault = createFaultInstance(VITZ_ELECTRICAL_CONFIG, type);
      expect(fault.circuitId).toBe(VITZ_ELECTRICAL_CONFIG.circuitId);
      expect(describeFault(fault, VITZ_ELECTRICAL_CONFIG).length).toBeGreaterThan(0);
    }
  });

  it('builds valid instructor presets', () => {
    expect(INSTRUCTOR_SCENARIO_PRESETS.length).toBeGreaterThanOrEqual(10);
    for (const preset of INSTRUCTOR_SCENARIO_PRESETS) {
      const engine = createTrainingEngine(VITZ_ELECTRICAL_CONFIG);
      const { fault } = engine.startPreset(preset.id);
      expect(fault).not.toBeNull();
      const solution = engine.solve();
      expect(solution.converged).toBe(true);
      expect(Object.values(solution.nodeVoltages).every((value) => Number.isFinite(value))).toBe(true);
    }
  });
});

describe('shared deterministic electrical solver', () => {
  for (const config of [VITZ_ELECTRICAL_CONFIG, COROLLA_ELECTRICAL_CONFIG]) {
    describe(config.displayName, () => {
      it('is at rest with key OFF', () => {
        const s = solveElectricalCircuit(config, { keyState: 'off' });
        expect(s.converged).toBe(true);
        expect(s.battery.voltageV).toBeCloseTo(12.6, 1);
        expect(Math.abs(s.battery.dischargeCurrentA)).toBeLessThan(0.02);
        expect(s.battery.state).toBe('resting');
        expect(s.starter.currentA).toBe(0);
        expect(s.starter.outcome).toBeNull();
        expect(s.alternator.state).toBe('inactive');
        expect(s.nodeVoltages.IGN_ACC).toBeLessThan(0.1);
        expect(s.nodeVoltages.IGN_RUN).toBeLessThan(0.1);
        expect(s.nodeVoltages.OBD_PIN16).toBeLessThan(0.1);
        expect(s.nodeVoltages.STARTER_B).toBeLessThan(0.1);
        expect(s.ground.ok).toBe(true);
        expect(Object.values(s.fuseStates).every((fuse) => !fuse.blown)).toBe(true);
      });

      it('feeds ACC, RUN, OBD-II and cranking paths with plausible values', () => {
        const acc = solveElectricalCircuit(config, { keyState: 'acc' });
        expect(acc.nodeVoltages.IGN_ACC).toBeGreaterThan(12);
        expect(acc.nodeVoltages.IGN_RUN).toBeLessThan(0.1);
        expect(acc.nodeVoltages.OBD_PIN16).toBeLessThan(0.1);

        const run = solveElectricalCircuit(config, { keyState: 'run' });
        expect(run.nodeVoltages.IGN_RUN).toBeGreaterThan(12);
        expect(run.nodeVoltages.IGN_ACC).toBeGreaterThan(12);
        expect(run.nodeVoltages.OBD_PIN16).toBeGreaterThan(11.8);
        expect(run.starter.currentA).toBe(0);
        expect(run.alternator.state).toBe('inactive');

        const crank = solveElectricalCircuit(config, { keyState: 'crank' });
        expect(crank.starter.outcome?.outcome).toBe('started');
        expect(crank.starter.relayEnergized).toBe(true);
        expect(crank.starter.relayContactClosed).toBe(true);
        expect(crank.starter.currentA).toBeGreaterThan(120);
        expect(crank.starter.currentA).toBeLessThan(230);
        expect(crank.battery.voltageV).toBeGreaterThan(9.5);
        expect(crank.battery.voltageV).toBeLessThan(11.6);
        expect(crank.battery.state).toBe('discharging');
        expect(crank.nodeVoltages.STARTER_B).toBeGreaterThan(7);
        expect(crank.ground.dropV).toBeGreaterThan(0);
        expect(crank.ground.dropV).toBeLessThan(0.25);
        expect(crank.ground.ok).toBe(true);
        expect(crank.nodeVoltages.OBD_PIN16).toBeLessThan(0.5);
        expect(crank.nodeVoltages.IGN_RUN).toBeLessThan(0.5);
        expect(crank.wireStates[config.wires.find((w) => w.role === 'battery_positive')!.id].currentA).toBeGreaterThan(120);

        const running = solveElectricalCircuit(config, { keyState: 'running' });
        expect(running.alternator.state).toBe('charging');
        expect(running.alternator.outputVoltageV).toBeGreaterThan(13.5);
        expect(running.alternator.outputVoltageV).toBeLessThan(14.9);
        expect(running.battery.voltageV).toBeGreaterThan(13.3);
        expect(running.battery.voltageV).toBeLessThan(14.6);
        expect(running.battery.charging).toBe(true);
        expect(running.battery.dischargeCurrentA).toBeLessThan(-2);
        expect(running.starter.currentA).toBe(0);
        expect(running.nodeVoltages.IGN_RUN).toBeGreaterThan(13);
        expect(running.nodeVoltages.OBD_PIN16).toBeGreaterThan(13);
      });

      it('is deterministic across repeated solves', () => {
        const first = solveElectricalCircuit(config, { keyState: 'crank' });
        const second = solveElectricalCircuit(config, { keyState: 'crank' });
        expect(second.nodeVoltages).toEqual(first.nodeVoltages);
        expect(second.battery.voltageV).toBe(first.battery.voltageV);
        expect(second.starter.currentA).toBe(first.starter.currentA);
      });
    });
  }

  it('models weak battery cranking sag and recovery after removal', () => {
    const weak = createFaultInstance(VITZ_ELECTRICAL_CONFIG, 'weak_battery');
    const s = solveElectricalCircuit(VITZ_ELECTRICAL_CONFIG, { keyState: 'crank', faults: [weak] });
    expect(s.battery.state).toBe('weak');
    expect(s.starter.outcome?.outcome).toBe('slow_crank');
    expect(s.battery.voltageV).toBeLessThan(9.5);
    expect(s.battery.dischargeCurrentA).toBeGreaterThan(60);

    const healthy = solveElectricalCircuit(VITZ_ELECTRICAL_CONFIG, { keyState: 'crank', faults: [] });
    expect(healthy.starter.outcome?.outcome).toBe('started');
    expect(s.battery.voltageV).toBeLessThan(healthy.battery.voltageV - 0.8);
    expect(s.starter.currentA).toBeLessThan(healthy.starter.currentA);
  });

  it('opens the battery positive circuit and kills power downstream', () => {
    const fault = createFaultInstance(VITZ_ELECTRICAL_CONFIG, 'open_circuit', 'vitz.wire.battery-positive');
    const crank = solveElectricalCircuit(VITZ_ELECTRICAL_CONFIG, { keyState: 'crank', faults: [fault] });
    expect(crank.nodeVoltages.BAT_POS).toBeCloseTo(12.6, 1);
    expect(crank.nodeVoltages.MAIN_FUSE_OUT).toBeLessThan(0.1);
    expect(crank.nodeVoltages.STARTER_RELAY_OUT).toBeLessThan(0.1);
    expect(crank.starter.outcome?.outcome).toBe('no_power');
    expect(crank.starter.relayEnergized).toBe(false);
    expect(crank.starter.currentA).toBe(0);
    expect(crank.wireStates['vitz.wire.battery-positive'].open).toBe(true);
  });

  it('blows the main fuse on a downstream short to ground and blocks auto-reclose', () => {
    const fault = createFaultInstance(VITZ_ELECTRICAL_CONFIG, 'short_to_ground', 'MAIN_FUSE_OUT');
    const s = solveElectricalCircuit(VITZ_ELECTRICAL_CONFIG, { keyState: 'run', faults: [fault] });
    const mainFuse = VITZ_ELECTRICAL_CONFIG.fuses.find((fuse) => fuse.id === 'vitz.fuse.main')!;
    expect(s.fuseStates[mainFuse.id].blown).toBe(true);
    expect(s.fuseStates[mainFuse.id].autoBlown).toBe(true);
    expect(s.triggeredAutoBlownFuseIds).toContain(mainFuse.id);
    expect(s.nodeVoltages.IGN_RUN).toBeLessThan(0.1);
    expect(s.nodeVoltages.OBD_PIN16).toBeLessThan(0.1);
    expect(s.warnings.some((warning) => warning.includes('auto-opened'))).toBe(true);
    expect(s.warnings.some((warning) => warning.includes('short circuit'))).toBe(true);
  });

  it('models failed relay, starter motor fault and ignition switch fault', () => {
    const relay = createFaultInstance(VITZ_ELECTRICAL_CONFIG, 'failed_starter_relay');
    const relaySolution = solveElectricalCircuit(VITZ_ELECTRICAL_CONFIG, { keyState: 'crank', faults: [relay] });
    expect(relaySolution.relayStates['vitz.relay.starter'].energized).toBe(true);
    expect(relaySolution.relayStates['vitz.relay.starter'].contactClosed).toBe(false);
    expect(relaySolution.starter.outcome?.outcome).toBe('solenoid_chatter');
    expect(relaySolution.starter.currentA).toBe(0);

    const slowStarter = createFaultInstance(VITZ_ELECTRICAL_CONFIG, 'starter_motor_fault', undefined, { severity: 'medium' });
    const slow = solveElectricalCircuit(VITZ_ELECTRICAL_CONFIG, { keyState: 'crank', faults: [slowStarter] });
    expect(slow.starter.relayContactClosed).toBe(true);
    expect(slow.starter.currentA).toBeLessThan(120);
    expect(slow.starter.outcome?.outcome).toBe('slow_crank');

    const failedStarter = createFaultInstance(VITZ_ELECTRICAL_CONFIG, 'starter_motor_fault');
    const failed = solveElectricalCircuit(VITZ_ELECTRICAL_CONFIG, { keyState: 'crank', faults: [failedStarter] });
    expect(failed.starter.currentA).toBeLessThan(10);
    expect(failed.starter.outcome?.outcome).not.toBe('started');

    const ign = createFaultInstance(VITZ_ELECTRICAL_CONFIG, 'ignition_switch_fault');
    const ignRun = solveElectricalCircuit(VITZ_ELECTRICAL_CONFIG, { keyState: 'run', faults: [ign] });
    expect(ignRun.nodeVoltages.IGN_RUN).toBeLessThan(0.1);
    expect(ignRun.nodeVoltages.OBD_PIN16).toBeLessThan(0.1);
    const ignCrank = solveElectricalCircuit(VITZ_ELECTRICAL_CONFIG, { keyState: 'crank', faults: [ign] });
    expect(ignCrank.starter.outcome?.outcome).toBe('no_power');
  });

  it('models poor ground, on-board overcurrent and charging faults', () => {
    const poorGround = createFaultInstance(VITZ_ELECTRICAL_CONFIG, 'poor_ground', undefined, { severity: 'medium' });
    const ground = solveElectricalCircuit(VITZ_ELECTRICAL_CONFIG, { keyState: 'crank', faults: [poorGround] });
    expect(ground.ground.ok).toBe(false);
    expect(ground.ground.dropV).toBeGreaterThan(0.25);
    expect(ground.starter.outcome?.outcome).toBe('slow_crank');
    expect(ground.warnings.some((warning) => warning.includes('Ground-side'))).toBe(true);

    const under = createFaultInstance(VITZ_ELECTRICAL_CONFIG, 'alternator_undercharging');
    const underSolution = solveElectricalCircuit(VITZ_ELECTRICAL_CONFIG, { keyState: 'running', faults: [under] });
    expect(underSolution.alternator.state).toBe('undercharging');
    expect(underSolution.battery.voltageV).toBeLessThan(13.3);
    expect(underSolution.warnings.some((warning) => warning.includes('low'))).toBe(true);

    const over = createFaultInstance(VITZ_ELECTRICAL_CONFIG, 'alternator_overcharging');
    const overSolution = solveElectricalCircuit(VITZ_ELECTRICAL_CONFIG, { keyState: 'running', faults: [over] });
    expect(overSolution.alternator.state).toBe('overcharging');
    expect(overSolution.battery.voltageV).toBeGreaterThan(14.8);
    expect(overSolution.alternator.outputCurrentA).toBeGreaterThan(15);

    const drop = createFaultInstance(COROLLA_ELECTRICAL_CONFIG, 'charging_voltage_drop');
    const dropSolution = solveElectricalCircuit(COROLLA_ELECTRICAL_CONFIG, { keyState: 'running', faults: [drop] });
    expect(dropSolution.alternator.outputVoltageV - dropSolution.battery.voltageV).toBeGreaterThan(0.5);
    expect(dropSolution.battery.voltageV).toBeLessThan(13.5);
    expect(dropSolution.alternator.outputCurrentA).toBeLessThan(10);
  });

  it('supports every fault type across both vehicle configurations with finite readings', () => {
    for (const config of [VITZ_ELECTRICAL_CONFIG, COROLLA_ELECTRICAL_CONFIG]) {
      for (const type of FAULT_TYPES as ElectricalFaultType[]) {
        const fault = createFaultInstance(config, type);
        for (const keyState of ['off', 'run', 'crank', 'running'] as ElectricalKeyState[]) {
          const solution = solveElectricalCircuit(config, { keyState, faults: [fault] });
          expect(solution.converged).toBe(true);
          expect(Number.isFinite(solution.battery.voltageV)).toBe(true);
          expect(Object.values(solution.nodeVoltages).every((value) => Number.isFinite(value))).toBe(true);
        }
      }
    }
  });
});

describe('simulated multimeter and measurement engine', () => {
  const base = solveElectricalCircuit(VITZ_ELECTRICAL_CONFIG, { keyState: 'off' });

  it('measures DC voltage and rejects invalid probe placement', () => {
    const reading = measureElectricalCircuit(VITZ_ELECTRICAL_CONFIG, base, {
      mode: 'dc_voltage',
      redNodeId: 'BAT_POS',
      blackNodeId: 'BAT_NEG',
    });
    expect(reading.valid).toBe(true);
    expect(reading.numericValue).toBeCloseTo(12.6, 1);
    expect(reading.valueText).toMatch(/12\.6\d V/);
    expect(reading.simulated).toBe(true);
    expect(reading.source).toBe('EDUCATIONAL_SIMULATION');

    const reversed = measureElectricalCircuit(VITZ_ELECTRICAL_CONFIG, base, {
      mode: 'dc_voltage',
      redNodeId: 'BAT_NEG',
      blackNodeId: 'BAT_POS',
    });
    expect(reversed.numericValue).toBeLessThan(-12);
    expect(reversed.warning).toMatch(/reversed/i);

    const invalid = measureElectricalCircuit(VITZ_ELECTRICAL_CONFIG, base, {
      mode: 'dc_voltage',
      redNodeId: 'NO_SUCH_NODE',
      blackNodeId: 'BAT_NEG',
    });
    expect(invalid.valid).toBe(false);
    expect(invalid.status).toBe('invalid');
    expect(invalid.valueText).toBe('---');
  });

  it('only permits resistance and continuity tests when de-energized', () => {
    const runSolution = solveElectricalCircuit(VITZ_ELECTRICAL_CONFIG, { keyState: 'run' });
    const energized = measureElectricalCircuit(VITZ_ELECTRICAL_CONFIG, runSolution, {
      mode: 'resistance',
      redNodeId: 'MAIN_FUSE_IN',
      blackNodeId: 'MAIN_FUSE_OUT',
    });
    expect(energized.valid).toBe(false);
    expect(energized.status).toBe('invalid');
    expect(energized.warning).toMatch(/OFF/i);

    const continuity = measureElectricalCircuit(VITZ_ELECTRICAL_CONFIG, base, {
      mode: 'continuity',
      redNodeId: 'MAIN_FUSE_IN',
      blackNodeId: 'MAIN_FUSE_OUT',
    });
    expect(continuity.valid).toBe(true);
    expect(continuity.status).toBe('continuity');
    expect(continuity.valueText).toMatch(/beep/);

    const openFault = createFaultInstance(VITZ_ELECTRICAL_CONFIG, 'open_circuit', 'vitz.wire.battery-positive');
    const openSolution = solveElectricalCircuit(VITZ_ELECTRICAL_CONFIG, { keyState: 'off', faults: [openFault] });
    const openContinuity = measureElectricalCircuit(VITZ_ELECTRICAL_CONFIG, openSolution, {
      mode: 'continuity',
      redNodeId: 'BAT_POS',
      blackNodeId: 'FUSIBLE_LINK_IN',
    });
    expect(openContinuity.status).toBe('no_continuity');
    expect(openContinuity.valueText).toMatch(/OL/);

    const openResistance = measureElectricalCircuit(VITZ_ELECTRICAL_CONFIG, openSolution, {
      mode: 'resistance',
      redNodeId: 'BAT_POS',
      blackNodeId: 'FUSIBLE_LINK_IN',
    });
    expect(openResistance.status).toBe('open');
    expect(openResistance.valueText).toBe('OL');
    expect(openResistance.numericValue).toBeNull();
  });

  it('reads open blown fuse and elevated ground resistance', () => {
    const blownFault = createFaultInstance(VITZ_ELECTRICAL_CONFIG, 'blown_fuse');
    const blownSolution = solveElectricalCircuit(VITZ_ELECTRICAL_CONFIG, { keyState: 'off', faults: [blownFault] });
    const blownRead = measureElectricalCircuit(VITZ_ELECTRICAL_CONFIG, blownSolution, {
      mode: 'continuity',
      redNodeId: 'MAIN_FUSE_IN',
      blackNodeId: 'MAIN_FUSE_OUT',
    });
    expect(blownRead.status).toBe('no_continuity');

    const poorGround = createFaultInstance(VITZ_ELECTRICAL_CONFIG, 'poor_ground', undefined, { severity: 'medium' });
    const groundSolution = solveElectricalCircuit(VITZ_ELECTRICAL_CONFIG, { keyState: 'off', faults: [poorGround] });
    const groundRead = measureElectricalCircuit(VITZ_ELECTRICAL_CONFIG, groundSolution, {
      mode: 'resistance',
      redNodeId: 'ENGINE_GND',
      blackNodeId: 'BAT_NEG',
    });
    expect(groundRead.valid).toBe(true);
    expect(groundRead.numericValue).toBeGreaterThan(0.3);
    const healthyGroundRead = measureElectricalCircuit(VITZ_ELECTRICAL_CONFIG, base, {
      mode: 'resistance',
      redNodeId: 'ENGINE_GND',
      blackNodeId: 'BAT_NEG',
    });
    expect(healthyGroundRead.numericValue).toBeLessThan(0.01);
  });

  it('validates voltage-drop and ground tests under load', () => {
    const offDrop = measureElectricalCircuit(VITZ_ELECTRICAL_CONFIG, base, {
      mode: 'voltage_drop',
      redNodeId: 'FUSIBLE_LINK_IN',
      blackNodeId: 'FUSIBLE_LINK_OUT',
    });
    expect(offDrop.valid).toBe(false);

    const crank = solveElectricalCircuit(VITZ_ELECTRICAL_CONFIG, { keyState: 'crank' });
    const drop = measureElectricalCircuit(VITZ_ELECTRICAL_CONFIG, crank, {
      mode: 'voltage_drop',
      redNodeId: 'BAT_POS',
      blackNodeId: 'FUSIBLE_LINK_IN',
    });
    expect(drop.valid).toBe(true);
    expect(drop.numericValue).toBeGreaterThan(0);
    expect(drop.status).toBe('normal');

    const poorGround = createFaultInstance(VITZ_ELECTRICAL_CONFIG, 'poor_ground', undefined, { severity: 'medium' });
    const badCrank = solveElectricalCircuit(VITZ_ELECTRICAL_CONFIG, { keyState: 'crank', faults: [poorGround] });
    const groundTest = measureElectricalCircuit(VITZ_ELECTRICAL_CONFIG, badCrank, {
      mode: 'ground_test',
      redNodeId: 'ENGINE_GND',
      blackNodeId: 'BAT_NEG',
    });
    expect(groundTest.valid).toBe(true);
    expect(groundTest.numericValue).toBeGreaterThan(0.25);
    expect(groundTest.status).toBe('high');
    expect(groundTest.warning).toBeDefined();
  });
});

describe('diagnostic explanation and training engine', () => {
  it('generates a complete deterministic explanation from actual solver output', () => {
    const fault = createFaultInstance(VITZ_ELECTRICAL_CONFIG, 'weak_battery');
    const solution = solveElectricalCircuit(VITZ_ELECTRICAL_CONFIG, { keyState: 'crank', faults: [fault] });
    const explanation = buildDiagnosticExplanation(VITZ_ELECTRICAL_CONFIG, solution, [fault], 'en');
    expect(explanation.faultInstanceId).toBe(fault.instanceId);
    expect(Object.values(explanation.sections).every((section) => (Array.isArray(section) ? section.length > 0 : section.length > 0))).toBe(true);
    expect(explanation.sections.whatHappened).toContain(solution.battery.voltageV.toFixed(2));
    expect(explanation.sections.expectedMeasurement).toMatch(/Healthy reference/);
    expect(explanation.hints).toHaveLength(3);

    const healthy = solveElectricalCircuit(VITZ_ELECTRICAL_CONFIG, { keyState: 'off' });
    const healthyExplanation = buildDiagnosticExplanation(VITZ_ELECTRICAL_CONFIG, healthy, [], 'en');
    expect(healthyExplanation.faultInstanceId).toBeNull();
    expect(healthyExplanation.sections.whatHappened).toMatch(/No active fault/);

    const amharic = buildDiagnosticExplanation(VITZ_ELECTRICAL_CONFIG, solution, [fault], 'am');
    expect(amharic.lang).toBe('am');
    expect(amharic.sections.whatHappened).toMatch(/ደካማ ባትሪ/);
  });

  it('keeps training sessions isolated and records tests, hints and verified repair score', () => {
    let now = 1_000;
    const clock = () => now;
    const engineA = createTrainingEngine(VITZ_ELECTRICAL_CONFIG, { clock });
    const engineB = createTrainingEngine(VITZ_ELECTRICAL_CONFIG, { clock });
    engineA.startPreset('preset-failed-relay');
    expect(engineA.getKeyState()).toBe('crank');
    expect(engineB.getFaults()).toHaveLength(0);
    expect(engineB.getKeyState()).toBe('off');

    const reading = engineA.measure('dc_voltage', 'STARTER_B', 'ENGINE_GND');
    expect(reading.valid).toBe(true);
    const hint = engineA.requestHint('en');
    expect(hint.length).toBeGreaterThan(10);
    now += 500;

    const wrong = engineA.attemptRepair('replace_battery');
    expect(wrong.verified).toBe(false);
    expect(wrong.outcome).toBe('incorrect_repair');
    expect(engineA.getRecord().outcome).toBe('not_repaired');

    const correct = engineA.attemptRepair('replace_relay');
    expect(correct.verified).toBe(true);
    expect(correct.outcome).toBe('repaired');
    expect(engineA.getRecord().completed).toBe(true);
    expect(engineA.getRecord().score).toBe(75); // 100 - 15 (wrong attempt) - 10 (hint)
    expect(engineA.getRecord().elapsedMs).toBe(500);
    expect(engineA.getRecord().testsPerformed).toHaveLength(1);
    expect(engineA.getRecord().repairsAttempted).toHaveLength(2);
    expect(engineA.getRecord().faultInstanceIds).toHaveLength(0);
  });

  it('does not accept fuse replacement alone for a short-to-ground scenario', () => {
    const engine = createTrainingEngine(VITZ_ELECTRICAL_CONFIG);
    engine.startPreset('preset-short-to-ground');
    const before = engine.solve();
    expect(before.triggeredAutoBlownFuseIds.length).toBeGreaterThan(0);
    const fuseOnly = engine.attemptRepair('replace_fuse');
    expect(fuseOnly.verified).toBe(false);
    expect(fuseOnly.outcome).toBe('recurring_fault');
    expect(engine.getFaults()).toHaveLength(1);
    const fixed = engine.attemptRepair('repair_wiring');
    expect(fixed.verified).toBe(true);
    expect(fixed.outcome).toBe('repaired');
    expect(engine.getRecord().score).toBe(85);
  });

  it('requires all injected faults to be repaired before verification passes', () => {
    const engine = createTrainingEngine(VITZ_ELECTRICAL_CONFIG);
    engine.setKeyState('crank');
    const weak = engine.injectFault('weak_battery');
    const relay = engine.injectFault('failed_starter_relay');
    expect(engine.getFaults()).toHaveLength(2);
    const first = engine.attemptRepair('replace_relay', relay.instanceId);
    expect(first.verified).toBe(false);
    expect(first.outcome).toBe('incomplete_repair');
    expect(first.residualFaultInstanceIds).toEqual([weak.instanceId]);
    const second = engine.attemptRepair('replace_battery', weak.instanceId);
    expect(second.verified).toBe(true);
    expect(engine.getRecord().completed).toBe(true);
    expect(engine.getRecord().score).toBe(100);
  });

  it('records diagnosis feedback against all active faults', () => {
    const engine = createTrainingEngine(COROLLA_ELECTRICAL_CONFIG);
    engine.startPreset('preset-undercharging');
    const vague = engine.submitDiagnosis('The car has a problem');
    expect(vague.accepted).toBe(false);
    expect(vague.missingFaultIds.length).toBe(1);
    const precise = engine.submitDiagnosis('Alternator undercharging — charging voltage too low');
    expect(precise.accepted).toBe(true);
    expect(engine.getRecord().diagnosisSubmitted).toContain('Alternator');
  });

  it('allows starting and completing every instructor preset on both vehicles', () => {
    for (const config of [VITZ_ELECTRICAL_CONFIG, COROLLA_ELECTRICAL_CONFIG]) {
      for (const preset of INSTRUCTOR_SCENARIO_PRESETS) {
        const engine = createTrainingEngine(config);
        const { fault } = engine.startPreset(preset.id);
        expect(fault).not.toBeNull();
        const repair = engine.attemptRepair(preset.recommendedRepair);
        expect(repair.verified, `${config.displayName} / ${preset.id}: ${repair.message}`).toBe(true);
        expect(engine.getRecord().score).toBe(100);
      }
    }
  });

  it('keeps verified repair completion and score across ignition key-state changes', () => {
    const engine = createTrainingEngine(VITZ_ELECTRICAL_CONFIG);
    engine.startPreset('preset-failed-relay');
    const repair = engine.attemptRepair('replace_relay');
    expect(repair.verified).toBe(true);
    expect(engine.getRecord().completed).toBe(true);
    engine.setKeyState('off');
    engine.setKeyState('run');
    expect(engine.getRecord().completed).toBe(true);
    expect(engine.getRecord().outcome).toBe('repaired');
    expect(engine.getRecord().score).toBe(100);
  });
});

describe('Phase 14 electrical audit regressions', () => {
  it('converges for every fault type, target option and loaded key state on both vehicles', () => {
    for (const config of [VITZ_ELECTRICAL_CONFIG, COROLLA_ELECTRICAL_CONFIG]) {
      for (const type of FAULT_TYPES) {
        for (const target of listFaultTargets(config, type)) {
          const secondaryNodeId =
            type === 'short_between_nodes'
              ? config.nodes.find((node) => node.id !== target.id)?.id
              : undefined;
          const fault = createFaultInstance(config, type, target.id, { secondaryNodeId });
          for (const keyState of ['run', 'crank', 'running'] as const) {
            const solution = solveElectricalCircuit(config, { keyState, faults: [fault] });
            expect(
              solution.converged,
              `${config.displayName} / ${type} / ${target.id} / ${keyState}`,
            ).toBe(true);
            expect(Object.values(solution.nodeVoltages).every(Number.isFinite)).toBe(true);
          }
        }
      }
    }
  });

  it('verifies the mapped repair action for every fault type on both vehicles', () => {
    for (const config of [VITZ_ELECTRICAL_CONFIG, COROLLA_ELECTRICAL_CONFIG]) {
      for (const type of FAULT_TYPES) {
        const engine = createTrainingEngine(config);
        engine.startScenario({
          scenarioId: `audit-${type}`,
          faultType: type,
          keyState: 'crank',
        });
        const repair = engine.attemptRepair(repairActionForFault(type));
        expect(repair.verified, `${config.displayName} / ${type}: ${repair.message}`).toBe(true);
        expect(engine.getRecord().completed).toBe(true);
        expect(engine.getRecord().score).toBe(100);
      }
    }
  });

  it('reports ground-test status from the measured drop rather than unloaded resistance', () => {
    const poorGround = createFaultInstance(VITZ_ELECTRICAL_CONFIG, 'poor_ground', undefined, {
      severity: 'medium',
    });
    const acc = solveElectricalCircuit(VITZ_ELECTRICAL_CONFIG, {
      keyState: 'acc',
      faults: [poorGround],
    });
    expect(acc.ground.ok).toBe(false);
    const reading = measureElectricalCircuit(VITZ_ELECTRICAL_CONFIG, acc, {
      mode: 'ground_test',
      redNodeId: 'ENGINE_GND',
      blackNodeId: 'BAT_NEG',
    });
    expect(reading.valid).toBe(true);
    expect(Math.abs(reading.numericValue ?? 0)).toBeLessThan(0.01);
    expect(reading.status).toBe('normal');
    expect(reading.warning).toBeUndefined();
  });

  it('keeps early hints generic and only reveals the fault at the final hint', () => {
    const engine = createTrainingEngine(COROLLA_ELECTRICAL_CONFIG);
    engine.startPreset('preset-failed-relay');
    const explanation = engine.getExplanation('en');
    expect(explanation.hints).toHaveLength(3);
    expect(explanation.hints[0]).not.toMatch(/failed starter relay|starter relay/i);
    expect(explanation.hints[2]).toMatch(/failed starter relay/i);
  });
});
