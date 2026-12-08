import { describe, expect, it } from 'vitest';
import { getScenario } from '../lab/engine/circuit';
import { MAX_COURSE_MATERIAL_CHARS, buildWorkshopTutorPrompt } from './tutorContext';
import { getWorkshopPart } from './workshopData';
import { SYSTEMS } from './workshopData';
import type { MeterReading } from './workshopEngine';

const meter: MeterReading = {
  mode: 'voltage_drop',
  value: 0.61,
  display: '610 mV',
  unit: 'mV',
  error: null,
  redNode: 'BAT_POS',
  blackNode: 'STARTER_POS',
  voltageDrop: { limitMv: 500, isGroundPath: false, inSpec: false },
};

describe('buildWorkshopTutorPrompt', () => {
  it('always states that readings are simulated and grounds the answer', () => {
    const prompt = buildWorkshopTutorPrompt({ language: 'en' });
    expect(prompt).toContain('simulated educational values');
    expect(prompt).toContain('Respond in English');
    expect(prompt).toContain('Use ONLY the workshop context');
  });

  it('requests Amharic while keeping technical terms clear', () => {
    const prompt = buildWorkshopTutorPrompt({ language: 'am' });
    expect(prompt).toContain('አማርኛ');
    expect(prompt).toContain('English in parentheses');
  });

  it('includes the selected system, part and circuit node', () => {
    const prompt = buildWorkshopTutorPrompt({
      language: 'en',
      system: SYSTEMS.find((s) => s.id === 'electrical'),
      part: getWorkshopPart('batteryPositive'),
    });
    expect(prompt).toContain('Electrical');
    expect(prompt).toContain('Battery positive terminal');
    expect(prompt).toContain('BAT_POS');
  });

  it('includes the scenario, DTCs, key state and live battery voltage', () => {
    const scenario = getScenario('weakBattery');
    const prompt = buildWorkshopTutorPrompt({
      language: 'en',
      scenario,
      keyState: 'cranking',
      batteryVoltage: 8.9,
    });
    expect(prompt).toContain('weakBattery');
    expect(prompt).toContain('P0562');
    expect(prompt).toContain('cranking');
    expect(prompt).toContain('8.90 V');
  });

  it('includes the actual meter reading and voltage-drop limit', () => {
    const prompt = buildWorkshopTutorPrompt({ language: 'en', meter });
    expect(prompt).toContain('610 mV');
    expect(prompt).toContain('RED=BAT_POS');
    expect(prompt).toContain('BLACK=STARTER_POS');
    expect(prompt).toContain('500 mV');
  });

  it('includes authorized course material but caps its length', () => {
    const material = 'A'.repeat(MAX_COURSE_MATERIAL_CHARS + 500);
    const prompt = buildWorkshopTutorPrompt({ language: 'en', courseMaterial: material });
    expect(prompt).toContain('Instructor course material');
    expect(prompt).not.toContain('A'.repeat(MAX_COURSE_MATERIAL_CHARS + 1));

    const without = buildWorkshopTutorPrompt({ language: 'en', courseMaterial: '   ' });
    expect(without).not.toContain('Instructor course material');
  });
});
