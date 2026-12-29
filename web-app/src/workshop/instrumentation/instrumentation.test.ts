import { describe, expect, it } from 'vitest';
import {
  COROLLA_SCOPE_SIGNALS,
  SCOPE_DISCLAIMER,
  VITZ_SCOPE_SIGNALS,
  computeScopeTrace,
  getScopeSignal,
  getScopeSignalForComponent,
  getScopeSignals,
} from './oscilloscopeModel';
import {
  DIAGNOSTIC_DISCLAIMER,
  VITZ_DIAGNOSTIC_VEHICLE,
  VITZ_FAULT_LABELS,
  buildDiagnosticReport,
  canClearSimulatedFault,
  clearBlockedReason,
  clearSimulatedFaultId,
  createFreezeFrame,
  getCorollaDiagnosticVehicle,
  getSimulatedDtcCodes,
} from './diagnosticSystem';
import { getWorkshopPart } from '../workshopData';
import {
  VITZ_SENSOR_DETAILS,
  getVitzFaultBehaviorForSensor,
  getVitzSensorDetails,
} from '../vitz/vitzSensors';
import type { VitzFaultId } from '../vitz/vitzData';

describe('vehicle-specific oscilloscope signal registries', () => {
  it('keeps separate Vitz and Corolla channel sets and looks up by vehicle', () => {
    expect(VITZ_SCOPE_SIGNALS.length).toBeGreaterThanOrEqual(8);
    expect(COROLLA_SCOPE_SIGNALS.length).toBeGreaterThanOrEqual(10);
    expect(getScopeSignals('vitz')).toBe(VITZ_SCOPE_SIGNALS);
    expect(getScopeSignals('corolla')).toBe(COROLLA_SCOPE_SIGNALS);

    const vitzIds = new Set(VITZ_SCOPE_SIGNALS.map((signal) => signal.id));
    const corollaIds = new Set(COROLLA_SCOPE_SIGNALS.map((signal) => signal.id));
    expect(vitzIds.size).toBe(VITZ_SCOPE_SIGNALS.length);
    expect(corollaIds.size).toBe(COROLLA_SCOPE_SIGNALS.length);
    for (const id of vitzIds) expect(corollaIds.has(id)).toBe(false);
    for (const id of corollaIds) expect(vitzIds.has(id)).toBe(false);
    for (const signal of [...VITZ_SCOPE_SIGNALS, ...COROLLA_SCOPE_SIGNALS]) {
      expect(signal.label.length).toBeGreaterThan(0);
      expect(signal.circuitLabel.length).toBeGreaterThan(0);
      expect(signal.description.length).toBeGreaterThan(0);
    }
    expect(SCOPE_DISCLAIMER).toMatch(/not OEM/i);
  });

  it('maps 3D sensor/component selections to channels per vehicle', () => {
    expect(getScopeSignalForComponent('vitz', 'crankshaft')?.id).toBe('vitz_ckp');
    expect(getScopeSignalForComponent('vitz', 'thermostatHousing')?.id).toBe('vitz_ect');
    expect(getScopeSignalForComponent('vitz', 'sparkPlug')?.id).toBe('vitz_ignition');
    expect(getScopeSignalForComponent('corolla', 'cor_sensor_ckp')?.id).toBe('cor_sensor_ckp');
    expect(getScopeSignalForComponent('corolla', 'cor_chg_alternator')?.id).toBe('cor_alternator_ripple');
    // Vitz-only components do not resolve to Corolla channels and vice versa.
    expect(getScopeSignalForComponent('corolla', 'crankshaft')).toBeUndefined();
    expect(getScopeSignalForComponent('vitz', 'cor_sensor_ckp')).toBeUndefined();
    expect(getScopeSignalForComponent('vitz', null)).toBeUndefined();
    expect(getScopeSignal('vitz', 'cor_sensor_ckp')).toBeUndefined();
    expect(getScopeSignal('corolla', 'vitz_ckp')).toBeUndefined();
  });
});

describe('computeScopeTrace waveform model', () => {
  const ckp = VITZ_SCOPE_SIGNALS.find((signal) => signal.id === 'vitz_ckp')!;
  const maf = VITZ_SCOPE_SIGNALS.find((signal) => signal.id === 'vitz_maf')!;
  const ect = VITZ_SCOPE_SIGNALS.find((signal) => signal.id === 'vitz_ect')!;
  const ignition = VITZ_SCOPE_SIGNALS.find((signal) => signal.id === 'vitz_ignition')!;
  const injector = VITZ_SCOPE_SIGNALS.find((signal) => signal.id === 'vitz_injector')!;
  const ripple = VITZ_SCOPE_SIGNALS.find((signal) => signal.id === 'vitz_ripple')!;
  const corollaCkp = COROLLA_SCOPE_SIGNALS.find((signal) => signal.id === 'cor_sensor_ckp')!;
  const corollaInjector = COROLLA_SCOPE_SIGNALS.find((signal) => signal.id === 'cor_injector_pulse')!;

  function trace(
    signal = ckp,
    vehicle: 'vitz' | 'corolla' = 'vitz',
    overrides: Partial<Parameters<typeof computeScopeTrace>[0]> = {},
  ) {
    return computeScopeTrace({
      signal,
      vehicle,
      keyState: 'running',
      rpm: 2400,
      throttlePct: 30,
      coolantC: 88,
      fault: vehicle === 'vitz' ? 'healthy' : 'none',
      timebaseMsPerDiv: 10,
      voltsPerDiv: 5,
      phase: 0.1,
      ...overrides,
    });
  }

  it('scales the capture window with the selected timebase and stays deterministic', () => {
    const fast = trace(ckp, 'vitz', { timebaseMsPerDiv: 2 });
    const slow = trace(ckp, 'vitz', { timebaseMsPerDiv: 50 });
    expect(fast.totalWindowMs).toBe(20);
    expect(slow.totalWindowMs).toBe(500);
    const again = trace(ckp, 'vitz', { timebaseMsPerDiv: 2 });
    expect(again.path).toBe(fast.path);
    expect(again.frequencyHz).toBe(fast.frequencyHz);
    expect(again.path.startsWith('M ')).toBe(true);
    expect(fast.minVolts).toBeLessThanOrEqual(fast.maxVolts);
  });

  it('shows no moving signal when OFF and increases pulse frequency with RPM', () => {
    const off = trace(ckp, 'vitz', { keyState: 'off', rpm: 0 });
    expect(off.active).toBe(false);
    expect(off.frequencyHz).toBe(0);
    expect(off.effectiveRpm).toBe(0);

    const cranking = trace(ckp, 'vitz', { keyState: 'cranking', rpm: 0 });
    expect(cranking.effectiveRpm).toBe(260);
    expect(cranking.frequencyHz).toBeGreaterThan(0);

    const idle = trace(ckp, 'vitz', { keyState: 'running', rpm: 750 });
    const high = trace(ckp, 'vitz', { keyState: 'running', rpm: 5000 });
    expect(idle.effectiveRpm).toBe(750);
    expect(high.frequencyHz).toBeGreaterThan(idle.frequencyHz);
    expect(high.frequencyHz).toBeCloseTo(5000 / 60, 1);
    expect(high.path).not.toBe(idle.path);
  });

  it('applies Vitz-specific faults to the relevant channels only', () => {
    const healthyCkp = trace(ckp);
    const openCkp = trace(ckp, 'vitz', { fault: 'open_ckp' });
    expect(openCkp.faultApplied).toBe(true);
    expect(openCkp.note).toMatch(/CKP/i);
    expect(openCkp.maxVolts).toBeLessThan(healthyCkp.maxVolts);

    const healthyMaf = trace(maf);
    const cloggedMaf = trace(maf, 'vitz', { fault: 'clogged_air_filter' });
    expect(cloggedMaf.faultApplied).toBe(true);
    expect(cloggedMaf.maxVolts).toBeLessThan(healthyMaf.maxVolts);

    const healthyEct = trace(ect);
    const hotEct = trace(ect, 'vitz', { coolantC: 109.5, fault: 'stuck_thermostat' });
    expect(hotEct.faultApplied).toBe(true);
    expect(hotEct.minVolts).toBeLessThan(healthyEct.minVolts);

    const healthyIgn = trace(ignition);
    const faultyCoil = trace(ignition, 'vitz', { fault: 'faulty_coil_2' });
    expect(faultyCoil.faultApplied).toBe(true);
    expect(faultyCoil.note).toMatch(/coil|misfire/i);
    expect(faultyCoil.path).not.toBe(healthyIgn.path);

    const healthyInj = trace(injector);
    const fuelPumpFault = trace(injector, 'vitz', { fault: 'faulty_fuel_pump' });
    expect(fuelPumpFault.faultApplied).toBe(true);
    expect(fuelPumpFault.maxVolts).toBeLessThan(healthyInj.maxVolts);

    const healthyRipple = trace(ripple);
    const weakRipple = trace(ripple, 'vitz', { fault: 'weak_battery' });
    const overchargeRipple = trace(ripple, 'vitz', { fault: 'alternator_overcharge' });
    expect(weakRipple.faultApplied).toBe(true);
    expect(overchargeRipple.faultApplied).toBe(true);
    expect(weakRipple.maxVolts - weakRipple.minVolts).toBeLessThan(
      healthyRipple.maxVolts - healthyRipple.minVolts,
    );
    expect(overchargeRipple.maxVolts - overchargeRipple.minVolts).toBeGreaterThan(
      healthyRipple.maxVolts - healthyRipple.minVolts,
    );
  });

  it('applies Corolla sensor-signal and fuel-ignition faults to Corolla channels', () => {
    const healthy = trace(corollaCkp, 'corolla');
    const lost = trace(corollaCkp, 'corolla', { fault: 'sensor_signal' });
    expect(healthy.faultApplied).toBe(false);
    expect(lost.faultApplied).toBe(true);
    expect(lost.maxVolts).toBeLessThan(2);

    const healthyInjector = trace(corollaInjector, 'corolla');
    const noPulse = trace(corollaInjector, 'corolla', { fault: 'fuel_ignition' });
    expect(noPulse.faultApplied).toBe(true);
    expect(noPulse.maxVolts).toBeLessThan(healthyInjector.maxVolts);

    // A Vitz fault id does not accidentally trigger Corolla fault flags.
    const unaffected = trace(corollaCkp, 'corolla', { fault: 'open_ckp' });
    expect(unaffected.faultApplied).toBe(false);
  });
});

describe('simulated diagnostic system model', () => {
  it('describes each vehicle honestly without claiming a physical device', () => {
    expect(VITZ_DIAGNOSTIC_VEHICLE.vehicleId).toContain('vitz');
    expect(VITZ_DIAGNOSTIC_VEHICLE.engine).toContain('1NR-FE');
    expect(VITZ_DIAGNOSTIC_VEHICLE.vin).toMatch(/simulation/i);
    const c59 = getCorollaDiagnosticVehicle('C59');
    const a245e = getCorollaDiagnosticVehicle('A245E');
    expect(c59.vehicleId).toBe('corolla-2004-zze130');
    expect(a245e.vehicleId).toBe(c59.vehicleId);
    expect(c59.transmission).toContain('C59');
    expect(a245e.transmission).toContain('A245E');
    expect(DIAGNOSTIC_DISCLAIMER).toMatch(/no physical OBD-II/i);
    expect(DIAGNOSTIC_DISCLAIMER).toMatch(/not read from a real vehicle/i);
    expect(VITZ_DIAGNOSTIC_VEHICLE.sourceNotice).toMatch(/not live ECU/i);
  });

  it('maps every simulated Vitz fault to at least one educational DTC', () => {
    const faults = Object.keys(VITZ_FAULT_LABELS) as VitzFaultId[];
    expect(faults).toContain('healthy');
    expect(getSimulatedDtcCodes('vitz', 'healthy')).toEqual([]);
    for (const fault of faults) {
      if (fault === 'healthy') continue;
      const codes = getSimulatedDtcCodes('vitz', fault);
      expect(codes.length).toBeGreaterThan(0);
      for (const code of codes) expect(code).toMatch(/^P\d{4}$/);
    }
    expect(getSimulatedDtcCodes('vitz', 'faulty_coil_2')).toContain('P0302');
    expect(getSimulatedDtcCodes('vitz', 'open_ckp')).toContain('P0335');
    expect(getSimulatedDtcCodes('vitz', 'clogged_air_filter')).toContain('P0101');
  });

  it('maps Corolla faults to DTCs and none to an empty list', () => {
    expect(getSimulatedDtcCodes('corolla', 'none')).toEqual([]);
    expect(getSimulatedDtcCodes('corolla', 'weak_battery')).toEqual(['P0562']);
    expect(getSimulatedDtcCodes('corolla', 'starter_circuit')).toEqual(['P0615']);
    expect(getSimulatedDtcCodes('corolla', 'fuel_ignition')).toEqual(['P0300']);
    expect(getSimulatedDtcCodes('corolla', 'sensor_signal')).toEqual(['P0335', 'P0340']);
  });

  it('builds a simulated report with freeze-frame data and honest status', () => {
    const freezeFrame = createFreezeFrame({
      keyStateLabel: 'RUNNING',
      rpm: 1432.6,
      coolantC: 88.24,
      batteryV: 14.06,
      throttlePct: 33.4,
      faultLabel: 'Faulty ignition coil #2',
    });
    expect(freezeFrame).toMatchObject({
      engineState: 'RUNNING',
      rpm: 1433,
      coolantC: 88.2,
      batteryV: 14.1,
      throttlePct: 33,
      faultLabel: 'Faulty ignition coil #2',
    });
    expect(freezeFrame.note).toMatch(/not an ECU recording/i);

    const report = buildDiagnosticReport({
      vehicle: 'vitz',
      vehicleInfo: VITZ_DIAGNOSTIC_VEHICLE,
      fault: 'faulty_coil_2',
      faultLabel: VITZ_FAULT_LABELS.faulty_coil_2,
      keyState: 'running',
      freezeFrame,
    });
    expect(report.connected).toBe(false);
    expect(report.isFaultActive).toBe(true);
    expect(report.dtcs).toHaveLength(1);
    expect(report.dtcs[0]).toMatchObject({
      code: 'P0302',
      status: 'active (simulated)',
      educationalOnly: true,
    });
    expect(report.dtcs[0].title).toMatch(/Cylinder 2 Misfire/i);
    expect(report.dtcs[0].system).toMatch(/simulated/i);
    expect(report.freezeFrame).toEqual(freezeFrame);
    expect(report.physicalDeviceNotice).toBe(DIAGNOSTIC_DISCLAIMER);
    expect(report.canClear).toBe(false);
    expect(report.clearBlockedReason).toMatch(/Turn the engine OFF/i);
    expect(report.clearNotice).toMatch(/no real vehicle ECU/i);

    const healthy = buildDiagnosticReport({
      vehicle: 'vitz',
      vehicleInfo: VITZ_DIAGNOSTIC_VEHICLE,
      fault: 'healthy',
      faultLabel: VITZ_FAULT_LABELS.healthy,
      keyState: 'off',
      freezeFrame: null,
    });
    expect(healthy.isFaultActive).toBe(false);
    expect(healthy.dtcs).toEqual([]);
    expect(healthy.canClear).toBe(true);
    expect(healthy.clearBlockedReason).toBeNull();
  });

  it('only allows clearing simulated codes when the engine is not running or cranking', () => {
    expect(canClearSimulatedFault('off')).toBe(true);
    expect(canClearSimulatedFault('ignition_on')).toBe(true);
    expect(canClearSimulatedFault('acc')).toBe(true);
    expect(canClearSimulatedFault('stalled')).toBe(true);
    expect(canClearSimulatedFault('running')).toBe(false);
    expect(canClearSimulatedFault('cranking')).toBe(false);

    expect(clearBlockedReason('running')).toMatch(/OFF/i);
    expect(clearBlockedReason('cranking')).toMatch(/cranking/i);
    expect(clearBlockedReason('off')).toBeNull();
    expect(clearBlockedReason('ignition_on')).toBeNull();
    expect(clearBlockedReason('stalled')).toBeNull();

    expect(clearSimulatedFaultId('vitz')).toBe('healthy');
    expect(clearSimulatedFaultId('corolla')).toBe('none');
  });
});

describe('Vitz educational sensor metadata', () => {
  it('maps each simulated Vitz sensor to an existing 3D part, scope channel and harness branch', () => {
    expect(VITZ_SENSOR_DETAILS.length).toBe(VITZ_SCOPE_SIGNALS.length);
    const scopeIds = new Set<string>(VITZ_SCOPE_SIGNALS.map((signal) => signal.id));
    const ids = new Set<string>(VITZ_SENSOR_DETAILS.map((sensor) => sensor.id));
    expect(ids.size).toBe(VITZ_SENSOR_DETAILS.length);
    for (const sensor of VITZ_SENSOR_DETAILS) {
      expect(getWorkshopPart(sensor.id)).toBeTruthy();
      expect(scopeIds.has(sensor.signalId)).toBe(true);
      expect(getScopeSignalForComponent('vitz', sensor.id)?.id).toBe(sensor.signalId);
      expect(sensor.harnessPart).toBe('mainHarness');
      expect(getWorkshopPart(sensor.harnessPart)).toBeTruthy();
      expect(sensor.locationAccuracy).toBe('Approximate educational placement');
      expect(sensor.harnessNote).toMatch(/no OEM connector pinout/i);
      expect(sensor.harnessNote).toMatch(/wire colour/i);
      expect(sensor.circuitLabel).toMatch(/educational/i);
      expect(sensor.functionEn.length).toBeGreaterThan(20);
      expect(sensor.locationEn.length).toBeGreaterThan(20);
      expect(sensor.signalModel.length).toBeGreaterThan(20);
      expect(sensor.faultBehavior.length).toBeGreaterThan(20);
      expect(getVitzSensorDetails(sensor.id)).toBe(sensor);
    }
    // Every Vitz scope channel has a matching sensor metadata entry.
    for (const signal of VITZ_SCOPE_SIGNALS) {
      expect(ids.has(signal.componentId ?? '')).toBe(true);
    }
    expect(getVitzSensorDetails('battery')).toBeUndefined();
    expect(getVitzSensorDetails(null)).toBeUndefined();
  });

  it('reports fault behaviour for the related fault, unrelated faults and healthy baseline', () => {
    const ckp = getVitzSensorDetails('crankshaft')!;
    expect(getVitzFaultBehaviorForSensor(ckp, 'open_ckp')).toBe(ckp.faultBehavior);
    expect(getVitzFaultBehaviorForSensor(ckp, 'healthy')).toMatch(/Healthy baseline/);
    expect(getVitzFaultBehaviorForSensor(ckp, 'clogged_air_filter')).toMatch(
      /does not directly target this sensor/,
    );
    expect(getVitzFaultBehaviorForSensor(undefined, 'open_ckp')).toMatch(/Select a sensor/);

    const coil = getVitzSensorDetails('sparkPlug')!;
    expect(coil.relatedFaults).toContain('faulty_coil_2');
    const alternator = getVitzSensorDetails('alternatorBPlus')!;
    expect(alternator.relatedFaults).toEqual(
      expect.arrayContaining(['weak_battery', 'main_fuse_blown', 'loose_ground', 'alternator_overcharge']),
    );
  });
});
