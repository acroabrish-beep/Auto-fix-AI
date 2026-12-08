import type { KeyState, Scenario } from '../lab/engine/circuit';
import type { MeterReading } from './workshopEngine';
import type { WorkshopPart, WorkshopSystem } from './workshopData';

/**
 * Builds the system prompt for the workshop AI tutor. The prompt contains the
 * actual selected part, system, scenario, live meter reading and authorized
 * course material - never a fabricated measurement.
 */
export interface WorkshopTutorContext {
  language: 'en' | 'am';
  system?: WorkshopSystem | null;
  part?: WorkshopPart | null;
  scenario?: Scenario | null;
  keyState?: KeyState;
  batteryVoltage?: number;
  meter?: MeterReading | null;
  courseMaterial?: string;
}

export const MAX_COURSE_MATERIAL_CHARS = 6000;

export function buildWorkshopTutorPrompt(context: WorkshopTutorContext): string {
  const lines: string[] = [
    'You are AutoFix AI, a master automotive TVET instructor inside a simulated 3D car workshop.',
    context.language === 'am'
      ? 'Respond in Amharic (አማርኛ). Keep standard automotive technical terms clear, in English in parentheses where helpful.'
      : 'Respond in English.',
    'Teach step by step: what the part does, how to inspect it, what the measurement means, and one safe next action.',
    'Use ONLY the workshop context below. If a value is not provided, say it is not modelled in this prototype instead of inventing one.',
    'Never present a canned or demo answer as if it came from the AI. If the context is insufficient, say what is missing.',
    'All readings are simulated educational values, not real vehicle measurements.',
  ];

  if (context.system) {
    lines.push(`Active vehicle system: ${context.system.label} - ${context.system.summary}`);
  }
  if (context.part) {
    lines.push(
      `Selected 3D part: ${context.part.label}. Function: ${context.part.function} Explanation: ${context.part.explanation}` +
        (context.part.electricalNode ? ` Circuit node: ${context.part.electricalNode}.` : '') +
        (context.part.informationOnly ? ' Marked information-only (not electrically modelled).' : ''),
    );
  }
  if (context.scenario) {
    lines.push(
      `Fault scenario: ${context.scenario.key} (${context.scenario.description}). ` +
        `Symptoms: ${context.scenario.symptoms.join('; ') || 'none'}. ` +
        `Stored DTCs: ${context.scenario.dtcs.join(', ') || 'none'}.`,
    );
  }
  if (context.keyState) lines.push(`Ignition key state: ${context.keyState}.`);
  if (context.batteryVoltage !== undefined && Number.isFinite(context.batteryVoltage)) {
    lines.push(`Battery voltage (from circuit engine): ${context.batteryVoltage.toFixed(2)} V.`);
  }
  if (context.meter) {
    lines.push(
      `Multimeter: mode ${context.meter.mode}; reading ${context.meter.display} ${context.meter.unit}; ` +
        `probes RED=${context.meter.redNode ?? 'not placed'} BLACK=${context.meter.blackNode ?? 'not placed'}` +
        (context.meter.error ? `; error: ${context.meter.error}` : '') +
        (context.meter.voltageDrop
          ? `; voltage-drop limit ${context.meter.voltageDrop.limitMv} mV (${context.meter.voltageDrop.isGroundPath ? 'ground path' : 'positive path'})`
          : '') +
        '.',
    );
  }
  if (context.courseMaterial?.trim()) {
    const material = context.courseMaterial.trim().slice(0, MAX_COURSE_MATERIAL_CHARS);
    lines.push(`Instructor course material (authorized excerpt):\n"""\n${material}\n"""`);
  }

  return lines.join('\n');
}
