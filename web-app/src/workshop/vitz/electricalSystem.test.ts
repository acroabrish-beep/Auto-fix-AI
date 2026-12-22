import { describe, expect, it } from 'vitest';
import {
  alternatorOutput,
  computeElectricalSnapshot,
} from './electricalSystem';
import { computeVitzTelemetry } from './vitzData';

describe('simulated 12V electrical solver', () => {
  it('is quiet with the key OFF and keeps resting voltage', () => {
    const s = computeElectricalSnapshot({ keyState: 'off', fault: 'healthy' });
    expect(s.batteryV).toBe(12.6);
    expect(s.starterCurrentA).toBe(0);
    expect(s.alternatorA).toBe(0);
    expect(Object.values(s.segments).every((seg) => !seg.active)).toBe(true);
  });

  it('feeds ignition and sensors in ACC without cranking current', () => {
    const s = computeElectricalSnapshot({ keyState: 'acc', fault: 'healthy' });
    expect(s.segments.fuseToIgnition.active).toBe(true);
    expect(s.segments.ecmToSensors.active).toBe(true);
    expect(s.segments.fuelPumpFeed.active).toBe(true);
    expect(s.segments.starterRelayToStarter.active).toBe(false);
    expect(s.segments.batteryToStarter.active).toBe(false);
    expect(s.batteryV).toBeLessThan(12.6);
  });

  it('cranks with high starter current, ground return and battery sag', () => {
    const s = computeElectricalSnapshot({ keyState: 'cranking', fault: 'healthy' });
    expect(s.starterCurrentA).toBe(185);
    expect(s.segments.batteryToStarter.currentA).toBe(185);
    expect(s.segments.starterRelayToStarter.currentA).toBe(185);
    expect(s.segments.groundReturn.active).toBe(true);
    expect(s.segments.groundReturn.currentA).toBe(185);
    expect(s.segments.groundReturn.reverse).toBe(true);
    expect(s.batteryV).toBe(10.2);
    expect(s.headlightV).toBe(10.2);
    expect(s.canRun).toBe(true);
  });

  it('charges back through the fusible link when running', () => {
    const s = computeElectricalSnapshot({ keyState: 'running', fault: 'healthy', rpm: 1800, throttlePct: 30 });
    expect(s.alternatorV).toBe(14.1);
    expect(s.batteryV).toBeCloseTo(14.06, 2);
    expect(s.alternatorA).toBeGreaterThan(26);
    expect(s.rippleMvAc).toBeGreaterThanOrEqual(120);
    expect(s.segments.alternatorToBattery.active).toBe(true);
    expect(s.segments.ecmToCoils.active).toBe(true);
    expect(s.segments.batteryToStarter.active).toBe(false);
  });

  it('weak battery sags harder and charges lower', () => {
    const cranking = computeElectricalSnapshot({ keyState: 'cranking', fault: 'weak_battery' });
    expect(cranking.batteryV).toBe(9.4);
    expect(cranking.starterCurrentA).toBe(135);

    const running = computeElectricalSnapshot({ keyState: 'running', fault: 'weak_battery', rpm: 900 });
    expect(running.alternatorV).toBe(12.9);
    expect(running.rippleMvAc).toBe(420);
    expect(running.batteryV).toBeCloseTo(12.86, 2);
  });

  it('overcharging alternator raises voltage and ripple', () => {
    const s = computeElectricalSnapshot({ keyState: 'running', fault: 'alternator_overcharge', rpm: 2000 });
    expect(s.alternatorV).toBe(15.3);
    expect(s.batteryV).toBeCloseTo(15.26, 2);
    expect(s.rippleMvAc).toBe(520);
    expect(alternatorOutput('alternator_overcharge', 0)).toEqual({ volts: 15.3, rippleMvAc: 520 });
  });

  it('blown 40A main fuse stops flow at the fuse and prevents cranking', () => {
    const cranking = computeElectricalSnapshot({ keyState: 'cranking', fault: 'main_fuse_blown' });
    expect(cranking.mainFuseOk).toBe(false);
    expect(cranking.starterCurrentA).toBe(0);
    expect(cranking.segments.batteryToFuse.active).toBe(false);
    expect(cranking.segments.fuseToIgnition.active).toBe(false);
    expect(cranking.segments.starterRelayToStarter.active).toBe(false);
    expect(cranking.segments.ecmToSensors.active).toBe(false);
    expect(cranking.batteryV).toBeCloseTo(12.35, 2);

    const running = computeElectricalSnapshot({ keyState: 'running', fault: 'main_fuse_blown' });
    expect(running.alternatorA).toBe(0);
    expect(running.segments.alternatorToBattery.active).toBe(false);
    expect(running.canRun).toBe(false);
  });

  it('loose ground breaks the return path and records a voltage drop', () => {
    const s = computeElectricalSnapshot({ keyState: 'cranking', fault: 'loose_ground' });
    expect(s.groundOk).toBe(false);
    expect(s.segments.groundReturn.active).toBe(false);
    expect(s.starterCurrentA).toBe(0);
    expect(s.groundDropV).toBeGreaterThan(0);
    expect(s.canRun).toBe(false);
  });

  it('open CKP and faulty fuel pump stop injector/coil or pump flow', () => {
    const ckp = computeElectricalSnapshot({ keyState: 'running', fault: 'open_ckp', rpm: 750 });
    expect(ckp.ckpOk).toBe(false);
    expect(ckp.canRun).toBe(false);
    expect(ckp.segments.ecmToInjectors.active).toBe(false);
    expect(ckp.segments.ecmToCoils.active).toBe(false);

    const pump = computeElectricalSnapshot({ keyState: 'running', fault: 'faulty_fuel_pump', rpm: 750 });
    expect(pump.fuelPumpOk).toBe(false);
    expect(pump.segments.fuelPumpFeed.active).toBe(false);
    expect(pump.canRun).toBe(false);

    const crank = computeElectricalSnapshot({ keyState: 'cranking', fault: 'open_ckp' });
    expect(crank.starterCurrentA).toBe(185);
  });

  it('faulty coil #2 reduces coil current but still runs', () => {
    const healthy = computeElectricalSnapshot({ keyState: 'running', fault: 'healthy', rpm: 900 });
    const faulty = computeElectricalSnapshot({ keyState: 'running', fault: 'faulty_coil_2', rpm: 900 });
    expect(faulty.coil2Ok).toBe(false);
    expect(faulty.canRun).toBe(true);
    expect(faulty.segments.ecmToCoils.currentA).toBeLessThan(healthy.segments.ecmToCoils.currentA);
  });

  it('new fault scenarios stop the simulated engine from running', () => {
    for (const fault of ['main_fuse_blown', 'loose_ground', 'open_ckp', 'faulty_fuel_pump'] as const) {
      const t = computeVitzTelemetry({ engineOn: true, throttlePct: 40, fault, secondsSinceStart: 120 });
      expect(t.rpm, fault).toBe(0);
      expect(t.mafGps, fault).toBe(0);
      expect(t.dtcs.length, fault).toBeGreaterThan(0);
      expect(t.warningLights).toContain('check_engine');
    }
  });
});
