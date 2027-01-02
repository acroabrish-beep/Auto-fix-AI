// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string }) => options?.defaultValue ?? key,
    i18n: { language: 'en' },
  }),
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    profile: null,
    loading: false,
    isAuthenticated: false,
    signOut: vi.fn(),
    refreshUser: vi.fn(),
  }),
}));

vi.mock('../pages/LabEngine', () => ({
  LabEngine: () => <div data-testid="fallback-lab" />,
}));

vi.mock('./WorkshopScene', async () => {
  const React = await import('react');
  return {
    default: (props: {
      exploded?: boolean;
      hiddenParts?: Set<string>;
      resetCameraTrigger?: number;
      focusCameraTrigger?: number;
      selectedPart?: string | null;
      cameraView?: string;
      labelMode?: string;
      labelSystem?: string;
      openHood?: boolean;
    }) =>
      React.createElement('div', {
        'data-testid': 'mock-scene',
        'data-exploded': String(Boolean(props.exploded)),
        'data-hidden': Array.from(props.hiddenParts ?? []).join(','),
        'data-reset': String(props.resetCameraTrigger ?? 0),
        'data-focus': String(props.focusCameraTrigger ?? 0),
        'data-selected': props.selectedPart ?? '',
        'data-view': props.cameraView ?? '',
        'data-label-mode': props.labelMode ?? '',
        'data-label-system': props.labelSystem ?? '',
        'data-open-hood': String(props.openHood ?? true),
      }),
  };
});

import { WorkshopPage } from './WorkshopPage';
import { useTrainingStore } from './trainingStore';

function renderPage(): void {
  render(
    <MemoryRouter>
      <WorkshopPage forceWebGL />
    </MemoryRouter>,
  );
}

describe('3D scene controls UI', () => {
  it('toggles exploded view, resets the camera and exposes active-mode indicators', async () => {
    renderPage();
    await screen.findByTestId('mock-scene');

    expect(screen.getByTestId('mock-scene').getAttribute('data-exploded')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Explode' }));
    expect(screen.getByTestId('mock-scene').getAttribute('data-exploded')).toBe('true');
    expect(screen.getByText('Exploded ON')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Exploded: ON' }));
    expect(screen.getByTestId('mock-scene').getAttribute('data-exploded')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: /Reset camera/i }));
    expect(screen.getByTestId('mock-scene').getAttribute('data-reset')).toBe('1');
  });

  it('opens the shared circuit twin and maps a schematic node to the Vitz 3D scene', async () => {
    renderPage();
    await screen.findByTestId('mock-scene');

    fireEvent.click(screen.getByRole('button', { name: 'Circuit twin' }));
    const workbench = await screen.findByTestId('shared-electrical-workbench', {}, { timeout: 5000 });
    expect(workbench.getAttribute('data-vehicle-id')).toBe('vitz-xp130');

    const batteryPositiveNode = workbench.querySelector('[data-node-id="BAT_POS"]');
    expect(batteryPositiveNode).toBeTruthy();
    fireEvent.click(batteryPositiveNode as Element);

    await waitFor(() => {
      expect(screen.getByTestId('mock-scene').getAttribute('data-selected')).toBe(
        'batteryPositive',
      );
    });
  });

  it('toggles component visibility without mutating other controls and shows all again', async () => {
    renderPage();
    await screen.findByTestId('mock-scene');

    fireEvent.click(screen.getByRole('button', { name: 'Hide 12 V battery' }));
    expect(screen.getByTestId('mock-scene').getAttribute('data-hidden')).toBe('battery');
    expect(screen.getByText('1 hidden')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Explode' }));
    expect(screen.getByTestId('mock-scene').getAttribute('data-exploded')).toBe('true');
    expect(screen.getByTestId('mock-scene').getAttribute('data-hidden')).toBe('battery');

    fireEvent.click(screen.getByRole('button', { name: /Show all \(1\)/i }));
    expect(screen.getByTestId('mock-scene').getAttribute('data-hidden')).toBe('');
  });

  it('selects AC and diode modes and shows unsupported diode test copy instead of a fabricated reading', async () => {
    renderPage();
    await screen.findByTestId('mock-scene');

    fireEvent.click(screen.getAllByRole('button', { name: 'Multimeter' })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'AC V' }));
    expect(screen.getAllByText('0.00 V AC').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Diagnostics' }));
    fireEvent.click(screen.getByRole('button', { name: 'Running' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Multimeter' })[0]);
    expect(screen.getAllByText('0.12 V AC').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Diode' }));
    expect(screen.getByText(/Turn the ignition key OFF/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Diagnostics' }));
    fireEvent.click(screen.getByRole('button', { name: 'Off' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Multimeter' })[0]);
    expect(screen.getAllByText(/Unsupported test/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/internal alternator rectifier diode junctions are not modelled/i).length).toBeGreaterThan(0);
    expect(screen.queryByText('0.54 V')).toBeNull();
    expect(screen.queryByText('N/A')).toBeNull();
  });

  it('uses the CSS fullscreen fallback when native fullscreen is unavailable', async () => {
    renderPage();
    await screen.findByTestId('mock-scene');

    const panel = screen.getByTestId('workshop-center-panel');
    expect(panel.getAttribute('data-fullscreen')).toBe('false');
    fireEvent.click(screen.getByTestId('fullscreen-toggle'));

    await waitFor(() => {
      expect(panel.getAttribute('data-fullscreen')).toBe('true');
    });
    expect(screen.getByTestId('fullscreen-toggle').textContent).toMatch(/Exit full/i);
    expect(screen.getByText('Full screen ON')).toBeTruthy();

    fireEvent.click(screen.getByTestId('fullscreen-toggle'));
    await waitFor(() => {
      expect(panel.getAttribute('data-fullscreen')).toBe('false');
    });
  });

  it('renders centralized component inspection data with an English/Amharic toggle', async () => {
    renderPage();
    await screen.findByTestId('mock-scene');

    const inspection = screen.getByTestId('component-inspection');
    expect(inspection.getAttribute('data-language')).toBe('en');
    expect(screen.getByTestId('inspection-name').textContent).toMatch(/12V Lead-Acid Battery/i);
    expect(screen.getByTestId('inspection-reference').textContent).toMatch(/General reference/i);
    expect(screen.getByTestId('inspection-safety').textContent).toMatch(/Battery acid/i);

    fireEvent.click(screen.getByRole('button', { name: 'አማርኛ' }));
    expect(screen.getByTestId('component-inspection').getAttribute('data-language')).toBe('am');
    expect(screen.getByTestId('inspection-reference').textContent).toMatch(/አጠቃላይ ማጣቀሻ/);
    expect(screen.getByTestId('inspection-name').textContent).toMatch(/ባትሪ/);

    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(screen.getByTestId('inspection-reference').textContent).toMatch(/General reference/i);
  });

  it('switches through every camera preset including front, rear, side and top', async () => {
    renderPage();
    await screen.findByTestId('mock-scene');
    const views: Array<[string, string]> = [
      ['Exterior', 'exterior'],
      ['Front', 'front'],
      ['Rear', 'rear'],
      ['Side', 'side'],
      ['Top', 'top'],
      ['Engine bay', 'engine'],
      ['Interior', 'interior'],
      ['Underbody', 'underbody'],
      ['Brakes', 'brakes'],
    ];
    for (const [label, id] of views) {
      const matches = screen.getAllByRole('button', { name: label });
      const cameraButton = matches.find((button) => button.getAttribute('aria-pressed') !== null) ?? matches[matches.length - 1];
      fireEvent.click(cameraButton);
      expect(screen.getByTestId('mock-scene').getAttribute('data-view'), label).toBe(id);
    }
  });

  it('focuses the camera, isolates the selected part and restores visibility', async () => {
    renderPage();
    await screen.findByTestId('mock-scene');
    expect(screen.getByTestId('mock-scene').getAttribute('data-focus')).toBe('0');
    fireEvent.click(screen.getByRole('button', { name: /Focus camera/i }));
    expect(screen.getByTestId('mock-scene').getAttribute('data-focus')).toBe('1');

    fireEvent.click(screen.getByRole('button', { name: /^Isolate$/i }));
    const hidden = (screen.getByTestId('mock-scene').getAttribute('data-hidden') ?? '').split(',').filter(Boolean);
    expect(hidden).toContain('alternator');
    expect(hidden).not.toContain('battery');
    fireEvent.click(screen.getByRole('button', { name: /Reset visibility/i }));
    expect(screen.getByTestId('mock-scene').getAttribute('data-hidden')).toBe('');
  });

  it('moves keyboard focus through the component list with arrow, Home and End keys', async () => {
    renderPage();
    await screen.findByTestId('mock-scene');
    const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-part-nav]'));
    expect(buttons.length).toBeGreaterThan(2);
    buttons[0].focus();
    fireEvent.keyDown(buttons[0], { key: 'ArrowDown' });
    expect(document.activeElement).toBe(buttons[1]);
    fireEvent.keyDown(buttons[1], { key: 'End' });
    expect(document.activeElement).toBe(buttons[buttons.length - 1]);
    fireEvent.keyDown(buttons[buttons.length - 1], { key: 'Home' });
    expect(document.activeElement).toBe(buttons[0]);
  });

  it('filters floating component labels by mode and system', async () => {
    renderPage();
    await screen.findByTestId('mock-scene');
    expect(screen.getByTestId('mock-scene').getAttribute('data-label-mode')).toBe('all');
    expect(screen.getByTestId('mock-scene').getAttribute('data-label-system')).toBe('all');
    fireEvent.click(screen.getByRole('button', { name: 'Labels: Selected' }));
    expect(screen.getByTestId('mock-scene').getAttribute('data-label-mode')).toBe('selected');
    fireEvent.change(screen.getByLabelText('Label system filter'), { target: { value: 'cooling' } });
    expect(screen.getByTestId('mock-scene').getAttribute('data-label-system')).toBe('cooling');
    fireEvent.click(screen.getByRole('button', { name: 'Labels: Off' }));
    expect(screen.getByTestId('mock-scene').getAttribute('data-label-mode')).toBe('hidden');
  });

  it('wires hood open/close state so engine labels stay hood-gated', async () => {
    renderPage();
    await screen.findByTestId('mock-scene');
    const scene = screen.getByTestId('mock-scene');
    expect(scene.getAttribute('data-open-hood')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Close hood' }));
    expect(scene.getAttribute('data-open-hood')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Open hood' }));
    expect(scene.getAttribute('data-open-hood')).toBe('true');
  });

  it('shows the simulated charging gauge and an explicit training-data notice', async () => {
    renderPage();
    await screen.findByTestId('mock-scene');
    fireEvent.click(screen.getByRole('button', { name: 'Diagnostics' }));
    expect(screen.getByTestId('vitz-charging').textContent).toMatch(/V/);
    expect(screen.getByTestId('simulated-notice').textContent).toContain('SIMULATED TRAINING DATA');
  });

  it('shows an honest 2D fallback when WebGL is unavailable', async () => {
    render(
      <MemoryRouter>
        <WorkshopPage forceWebGL={false} />
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('workshop-fallback')).toBeTruthy();
    expect(await screen.findByTestId('fallback-lab')).toBeTruthy();
    expect(screen.getByTestId('simulated-notice').textContent).toMatch(/SIMULATED/);
  });

  it('runs a compatible tool on a training task and persists the advanced step', async () => {
    localStorage.removeItem('autofix.workshop-training.v1');
    useTrainingStore.setState({ activeTaskId: 'training_oil_service', attempts: {} });
    renderPage();
    await screen.findByTestId('mock-scene');

    fireEvent.click(screen.getByRole('button', { name: 'Training tasks' }));
    await screen.findByTestId('training-panel');
    fireEvent.click(screen.getByRole('button', { name: /Hand \/ new part/i }));
    const hood = await screen.findByRole('button', { name: /^Bonnet \/ hood/i });
    fireEvent.click(hood);

    await waitFor(() => {
      expect(screen.getByTestId('training-panel').textContent).toContain('Step 2/8');
    });
    expect(localStorage.getItem('autofix.workshop-training.v1')).toContain('"stepIndex":1');
  });
});
