// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { getScenario, readAcVoltage, readDiodeTest } from '../lab/engine/circuit';
import {
  Oscilloscope,
  OSCILLOSCOPE_CHANNELS,
  buildOscilloscopeWaveformPaths,
} from '../lab/ui/Oscilloscope';
import { COMPONENT_INSPECTION_DATA, getComponentInspection } from './componentInspectionData';
import { WORKSHOP_PARTS } from './workshopData';

describe('Multimeter AC Voltage & Diode Test modes', () => {
  it('calculates normal AC ripple when running with healthy alternator', () => {
    const res = readAcVoltage(getScenario('healthy'), 'running', 'ALT_BPLUS', 'BAT_NEG');
    expect(res.status).toBe('normal');
    expect(res.acRippleV).toBeLessThan(0.5);
    expect(res.explanationAm.length).toBeGreaterThan(0);
  });

  it('uses the explicit alternatorRippleV value rather than alternatorVoltage', () => {
    const res = readAcVoltage(
      { ...getScenario('alternatorOvercharging'), alternatorRippleV: 0.12 },
      'running',
      'ALT_BPLUS',
      'BAT_NEG',
    );
    expect(res.status).toBe('normal');
    expect(res.acRippleV).toBeCloseTo(0.12, 6);
  });

  it('keeps overcharging DC voltage and normal AC ripple separate', () => {
    const res = readAcVoltage(getScenario('alternatorOvercharging'), 'running', 'ALT_BPLUS', 'BAT_NEG');
    expect(res.status).toBe('normal');
    expect(res.acRippleV).toBeLessThan(0.5);
  });

  it('detects high AC ripple only on the explicit rectifier fault scenario', () => {
    const res = readAcVoltage(getScenario('alternatorRectifierFault'), 'running', 'ALT_BPLUS', 'BAT_NEG');
    expect(res.status).toBe('high_ripple');
    expect(res.acRippleV).toBeGreaterThan(0.5);
  });

  it('warns if diode test is attempted while key is not OFF', () => {
    const res = readDiodeTest(getScenario('healthy'), 'running', 'ALT_BPLUS', 'BAT_POS');
    expect(res.status).toBe('energized_warning');
    expect(res.forwardDropV).toBe('OL');
  });

  it('returns unsupported for external diode test points instead of a fabricated drop', () => {
    const res = readDiodeTest(getScenario('healthy'), 'off', 'ALT_BPLUS', 'BAT_POS');
    expect(res.status).toBe('unsupported');
    expect(res.forwardDropV).toBeNull();
    expect(res.explanationEn).toMatch(/Unsupported test/i);
    expect(res.explanationAm).toMatch(/የማይደገፍ/);
  });
});

describe('Expanded Oscilloscope', () => {
  it('includes all 7 required waveform channels', () => {
    const ids = OSCILLOSCOPE_CHANNELS.map((c) => c.id);
    expect(ids).toEqual([
      'ckp_cmp',
      'injector',
      'can_bus',
      'o2_sensor',
      'ignition_primary',
      'ignition_secondary',
      'alternator_ripple',
    ]);
  });

  it('switches to O2 sensor, Ignition Primary/Secondary, and Alternator Ripple with Amharic descriptions', () => {
    render(<Oscilloscope />);
    fireEvent.click(screen.getByText('Oxygen Sensor (O2 B1S1)'));
    expect(screen.getByText(/ኦክስጅን ሴንሰር/i)).toBeTruthy();

    fireEvent.click(screen.getByText('Ignition Primary'));
    expect(screen.getAllByText(/ፕራይመሪ/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByText('Ignition Secondary'));
    expect(screen.getAllByText(/10–15 kV/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByText('Alternator Ripple'));
    expect(screen.getByText(/ዳዮዶች/i)).toBeTruthy();
  });

  it('builds distinct normal and fault-injected traces for every new channel', () => {
    const normal = buildOscilloscopeWaveformPaths(true, false);
    const faulty = buildOscilloscopeWaveformPaths(true, true);
    expect(normal.o2).not.toBe(faulty.o2);
    expect(normal.ignitionPrimary).not.toBe(faulty.ignitionPrimary);
    expect(normal.ignitionSecondary).not.toBe(faulty.ignitionSecondary);
    expect(normal.alternatorRipple).not.toBe(faulty.alternatorRipple);
    expect(normal.ckpCmp.ckp).not.toBe(faulty.ckpCmp.ckp);
    expect(normal.injector).not.toBe(faulty.injector);
    expect(normal.can.canH).not.toBe(faulty.can.canH);

    const off = buildOscilloscopeWaveformPaths(false, false);
    expect(normal.o2).not.toBe(off.o2);
    expect(normal.ignitionPrimary).not.toBe(off.ignitionPrimary);
    expect(normal.ignitionSecondary).not.toBe(off.ignitionSecondary);
    expect(normal.alternatorRipple).not.toBe(off.alternatorRipple);
  });

  it('applies CKP/CAN preset faults and keeps bilingual hints and comparison copy', () => {
    const normal = buildOscilloscopeWaveformPaths(true, false);
    const ckpOpen = buildOscilloscopeWaveformPaths(true, false, 'ckp_open');
    expect(ckpOpen.ckpCmp.ckp).not.toBe(normal.ckpCmp.ckp);
    expect(ckpOpen.ckpCmp.cmp).not.toBe(normal.ckpCmp.cmp);

    const canLost = buildOscilloscopeWaveformPaths(true, false, 'can_lost_comm');
    expect(canLost.can.canH).not.toBe(normal.can.canH);

    for (const meta of OSCILLOSCOPE_CHANNELS) {
      expect(meta.descAm.length).toBeGreaterThan(0);
      expect(meta.faultDescEn.length).toBeGreaterThan(0);
      expect(meta.faultDescAm.length).toBeGreaterThan(0);
      expect(meta.hintAm.length).toBeGreaterThan(0);
    }

    render(<Oscilloscope />);
    fireEvent.click(screen.getByText('Alternator Ripple'));
    expect(screen.getByTestId('oscilloscope-fault-toggle').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByTestId('oscilloscope-fault-toggle'));
    expect(screen.getByTestId('oscilloscope-fault-toggle').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('waveform-comparison').textContent).toMatch(/Current trace: faulty/i);
    expect(screen.getByTestId('waveform-comparison').textContent).toMatch(/ጠቃሚ ፍንጭ/);

    fireEvent.change(screen.getByLabelText('Timebase ms/div'), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText('Voltage V/div'), { target: { value: '10' } });
    expect(screen.getByTestId('oscilloscope-waveform').textContent).toMatch(/10ms\/div/);
    expect(screen.getByTestId('oscilloscope-waveform').textContent).toMatch(/10V\/div/);
    expect(screen.getByTestId('oscilloscope-waveform').getAttribute('data-simulated')).toBe('true');
  });
});

describe('Bilingual Component Inspection Dataset', () => {
  it('provides English and Amharic fields and general reference disclaimers', () => {
    const ids = Object.keys(COMPONENT_INSPECTION_DATA);
    expect(ids.length).toBeGreaterThanOrEqual(4);
    for (const id of ids) {
      const item = getComponentInspection(id)!;
      expect(item.nameEn.length).toBeGreaterThan(0);
      expect(item.nameAm.length).toBeGreaterThan(0);
      expect(item.functionEn.length).toBeGreaterThan(0);
      expect(item.functionAm.length).toBeGreaterThan(0);
      expect(item.generalReferenceValues).toMatch(/General reference/i);
      expect(item.safetyPrecautions.length).toBeGreaterThan(0);
    }
  });

  it('covers every selectable 3D workshop part with complete bilingual inspection data', () => {
    for (const part of WORKSHOP_PARTS) {
      const item = getComponentInspection(part.id);
      expect(item, `missing inspection data for ${part.id}`).not.toBeNull();
      if (!item) continue;

      for (const field of [
        'nameEn',
        'nameAm',
        'locationEn',
        'locationAm',
        'functionEn',
        'functionAm',
        'operatingPrincipleEn',
        'operatingPrincipleAm',
        'generalReferenceValues',
        'generalReferenceValuesAm',
      ] as const) {
        expect(item[field].length, `${part.id}.${field}`).toBeGreaterThan(0);
      }

      expect(item.generalReferenceValues).toMatch(/General reference/i);
      expect(item.generalReferenceValues).toMatch(/OEM|vehicle-specific/i);
      expect(item.generalReferenceValuesAm).toMatch(/አጠቃላይ ማጣቀሻ/);

      for (const field of [
        'electricalConnections',
        'electricalConnectionsAm',
        'commonSymptoms',
        'commonSymptomsAm',
        'possibleCauses',
        'possibleCausesAm',
        'diagnosticProcedure',
        'diagnosticProcedureAm',
        'repairProcedure',
        'repairProcedureAm',
        'safetyPrecautions',
        'safetyPrecautionsAm',
      ] as const) {
        expect(item[field].length, `${part.id}.${field}`).toBeGreaterThan(0);
        expect(
          item[field].every((line) => line.trim().length > 0),
          `${part.id}.${field} has an empty line`,
        ).toBe(true);
      }
    }
    expect(getComponentInspection('ecm')?.nameEn).toMatch(/Engine Control Module/i);
    expect(getComponentInspection(null)).toBeNull();
  });
});
