// @vitest-environment jsdom
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SharedElectricalWorkbench } from './SharedElectricalWorkbench';

describe('SharedElectricalWorkbench', () => {
  it('renders the Vitz XP130 configuration and allows schematic probe placement with 3D mapping', () => {
    const onSelectSceneObject = vi.fn();
    const { container } = render(
      <SharedElectricalWorkbench
        vehicleId="vitz-xp130"
        onSelectSceneObject={onSelectSceneObject}
      />,
    );

    expect(screen.getByTestId('shared-electrical-workbench').getAttribute('data-vehicle-id')).toBe(
      'vitz-xp130',
    );
    expect(screen.getByText(/EDUCATIONAL SIMULATION ONLY/i)).toBeTruthy();
    expect(screen.getByTestId('electrical-schematic')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Pick red probe on schematic/i }));
    const starterNode = container.querySelector('[data-node-id="STARTER_B"]');
    expect(starterNode).toBeTruthy();
    fireEvent.click(starterNode as Element);

    expect((screen.getByLabelText('Red probe node') as HTMLSelectElement).value).toBe('STARTER_B');
    expect(screen.getByTestId('electrical-selected-details').textContent).toContain('STARTER_B');
    expect(onSelectSceneObject).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'node',
        id: 'STARTER_B',
        sceneObjectIds: expect.arrayContaining(['starterSolenoid']),
      }),
    );
  });

  it('runs simulated measurements and verifies a repair against the healthy baseline', () => {
    render(<SharedElectricalWorkbench vehicleId="vitz-xp130" />);

    // Inject the default highlighted fault type / target selection.
    fireEvent.change(screen.getByLabelText('Fault type'), { target: { value: 'weak_battery' } });
    fireEvent.click(screen.getByRole('button', { name: /Inject simulated fault/i }));
    expect(screen.getByTestId('electrical-active-fault-count').textContent).toContain('1 active fault');

    fireEvent.click(screen.getByRole('button', { name: 'START/CRANK' }));
    fireEvent.click(screen.getByRole('button', { name: 'Battery voltage' }));

    const reading = screen.getByTestId('electrical-measurement-result');
    expect(reading.textContent).toMatch(/simulated reading/i);
    expect(reading.textContent).toContain('V');
    expect(reading.textContent).toContain('EDUCATIONAL_SIMULATION');

    fireEvent.click(screen.getByRole('button', { name: /Charge \/ replace battery/i }));

    expect(screen.getByTestId('electrical-repair-result').textContent).toMatch(/verified/i);
    expect(screen.getByTestId('electrical-repaired-banner').textContent).toContain(
      'Repair verified — no active faults remain.',
    );
    expect(screen.getByTestId('electrical-training-record').textContent).toContain('repaired');
  });

  it('provides progressive hints, diagnosis feedback and a session training record', () => {
    render(<SharedElectricalWorkbench vehicleId="vitz-xp130" />);

    fireEvent.click(screen.getByRole('button', { name: /Request hint/i }));
    expect(screen.getByTestId('electrical-hint').textContent).toContain('No fault is active');

    fireEvent.change(screen.getByLabelText('Diagnosis'), {
      target: { value: 'Battery positive cable is open and no power reaches the fuse box.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit diagnosis' }));
    expect(screen.getByTestId('electrical-diagnosis-feedback').textContent).toMatch(
      /No fault is active/i,
    );

    const record = screen.getByTestId('electrical-training-record');
    expect(within(record).getByText('free-play')).toBeTruthy();
    expect(record.textContent).toContain('Tests:');
    expect(record.textContent).toContain('Hints:');
  });

  it('loads instructor presets with hidden student assessment fault identity', () => {
    render(<SharedElectricalWorkbench vehicleId="corolla-zze130" />);

    fireEvent.click(screen.getByRole('button', { name: /Instructor/i }));
    const presetSelect = screen.getByLabelText('Instructor preset');
    fireEvent.change(presetSelect, { target: { value: 'preset-failed-relay' } });
    fireEvent.click(screen.getByRole('button', { name: 'Load preset' }));

    expect(screen.getByTestId('electrical-active-fault-count').textContent).toContain('1 active fault');
    expect(screen.getByLabelText('Active faults').textContent).toContain('Failed starter relay');

    fireEvent.click(screen.getByRole('button', { name: 'Student' }));
    const activeFaults = screen.getByLabelText('Active faults');
    expect(activeFaults.textContent).toContain('Hidden assessment fault');
    expect(activeFaults.textContent).not.toContain('Failed starter relay');
  });
});
