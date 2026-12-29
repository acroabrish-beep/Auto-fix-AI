// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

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
      sceneMode?: string;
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
        'data-scene-mode': props.sceneMode ?? '',
      }),
  };
});

import { WorkshopPage } from './WorkshopPage';

function renderPage(): void {
  render(
    <MemoryRouter>
      <WorkshopPage forceWebGL />
    </MemoryRouter>,
  );
}

function scene(): HTMLElement {
  return screen.getByTestId('mock-scene');
}

describe('Vitz realistic instrumentation integration', () => {
  it('fixes the dashboard/audio strip in the sidebar and drives full-cluster states with a visible cranking phase', async () => {
    renderPage();
    await screen.findByTestId('mock-scene');
    vi.useFakeTimers();
    try {

      const fixedBar = screen.getByTestId('vitz-fixed-instrument-bar');
      const strip = screen.getByTestId('vitz-overlay-strip');
      expect(fixedBar.contains(strip)).toBe(true);
      expect(strip.getAttribute('data-vehicle')).toBe('vitz');
      expect(strip.getAttribute('data-key-state')).toBe('off');
      expect(screen.getByTestId('vitz-overlay-rpm').textContent).toBe('0 rpm');
      expect(screen.getByTestId('vitz-audio-bar-controls').textContent).toContain('Simulated audio');
      expect(screen.getByTestId('vitz-audio-bar-controls').textContent).toContain(
        'Toyota Vitz XP130 · 1NR-FE',
      );

      fireEvent.click(screen.getByRole('button', { name: 'Dashboard' }));
      const cluster = screen.getByTestId('vitz-dashboard-cluster');
      expect(cluster.getAttribute('data-vehicle')).toBe('vitz');
      expect(cluster.getAttribute('data-key-state')).toBe('off');
      expect(cluster.className).not.toMatch(/\b(fixed|absolute)\b/);
      expect(screen.getByTestId('vitz-dashboard-rpm').textContent).toBe('0 rpm');
      expect(screen.getByTestId('vitz-dashboard-state-label').textContent).toBe('OFF');
      expect(screen.getByTestId('vitz-dashboard-lamp-battery').getAttribute('data-active')).toBe(
        'false',
      );
      expect(screen.getByTestId('vitz-audio-controls').textContent).toContain('Simulated audio');
      expect(screen.getByTestId('vitz-audio-controls').textContent).toContain(
        'Toyota Vitz XP130 · 1NR-FE',
      );

      // ACC maps to IGNITION ON and starts a brief warning-lamp self-check.
      fireEvent.click(screen.getByTestId('vitz-key-acc'));
      expect(cluster.getAttribute('data-key-state')).toBe('ignition_on');
      expect(screen.getByTestId('vitz-dashboard-state-label').textContent).toBe('IGNITION ON');
      expect(screen.getByTestId('vitz-dashboard-lamp-battery').getAttribute('data-active')).toBe(
        'true',
      );
      expect(screen.getByTestId('vitz-dashboard-lamp-oil').getAttribute('data-active')).toBe('true');
      expect(screen.getByTestId('vitz-dashboard-lamp-check').getAttribute('data-active')).toBe(
        'true',
      );
      expect(screen.getByTestId('vitz-dashboard-lamp-temp').getAttribute('data-active')).toBe('true');
      act(() => {
        vi.advanceTimersByTime(1600);
      });
      expect(screen.getByTestId('vitz-dashboard-lamp-battery').getAttribute('data-active')).toBe(
        'true',
      );
      expect(screen.getByTestId('vitz-dashboard-lamp-oil').getAttribute('data-active')).toBe('true');
      expect(screen.getByTestId('vitz-dashboard-lamp-check').getAttribute('data-active')).toBe(
        'true',
      );
      expect(screen.getByTestId('vitz-dashboard-lamp-temp').getAttribute('data-active')).toBe(
        'false',
      );

      // Cranking is held for ~0.85 s so the starter state/lamp/sound can be observed.
      fireEvent.click(screen.getByTestId('vitz-key-cranking'));
      expect(cluster.getAttribute('data-key-state')).toBe('cranking');
      expect(screen.getByTestId('vitz-dashboard-state-label').textContent).toBe('CRANKING');
      expect(screen.getByTestId('vitz-dashboard-starter').textContent).toContain('ENGAGED');
      expect(screen.getByTestId('vitz-dashboard-rpm').textContent).toBe('260 rpm');
      expect(scene().getAttribute('data-selected')).toBeTruthy();
      act(() => {
        vi.advanceTimersByTime(850);
      });
      expect(cluster.getAttribute('data-key-state')).toBe('running');
      expect(screen.getByTestId('vitz-dashboard-state-label').textContent).toBe('RUNNING');
      expect(screen.getByTestId('vitz-dashboard-rpm').textContent).toBe('750 rpm');
      expect(screen.getByTestId('vitz-dashboard-starter').textContent).toContain('off');
      expect(screen.getByTestId('vitz-dashboard-lamp-battery').getAttribute('data-active')).toBe(
        'false',
      );
      expect(screen.getByTestId('vitz-dashboard-lamp-oil').getAttribute('data-active')).toBe('false');
      expect(screen.getByTestId('vitz-audio-bar-sync').textContent).toContain('RUNNING · 750 rpm');

      // Throttle raises RPM in the full cluster and the fixed strip together.
      fireEvent.change(screen.getByTestId('vitz-throttle'), { target: { value: '50' } });
      expect(screen.getByTestId('vitz-dashboard-rpm').textContent).toBe('3125 rpm');
      expect(screen.getByTestId('vitz-overlay-rpm').textContent).toBe('3125 rpm');
      expect(screen.getByTestId('vitz-audio-bar-sync').textContent).toContain('3125 rpm');

      // Key OFF shows a brief SHUTDOWN state, then returns to OFF.
      fireEvent.click(screen.getByTestId('vitz-key-off'));
      expect(cluster.getAttribute('data-key-state')).toBe('shutdown');
      expect(screen.getByTestId('vitz-dashboard-state-label').textContent).toBe('SHUTDOWN');
      expect(screen.getByTestId('vitz-dashboard-lamp-battery').getAttribute('data-active')).toBe(
        'false',
      );
      expect(screen.getByTestId('vitz-audio-bar-sync').textContent).toContain('SHUTDOWN');
      act(() => {
        vi.advanceTimersByTime(1800);
      });
      expect(cluster.getAttribute('data-key-state')).toBe('off');
      expect(screen.getByTestId('vitz-dashboard-state-label').textContent).toBe('OFF');
    } finally {
      vi.useRealTimers();
    }
  });

  it('selects Vitz sensors in 3D, focuses the camera, opens harness wire view and syncs the oscilloscope', async () => {
    renderPage();
    await screen.findByTestId('mock-scene');

    fireEvent.click(screen.getByRole('button', { name: 'Sensors' }));
    expect(screen.getByTestId('vitz-sensor-list')).toBeTruthy();
    expect(
      screen.getByTestId('vitz-sensor-list').querySelectorAll('button[data-testid^="vitz-sensor-"]'),
    ).toHaveLength(8);

    fireEvent.click(screen.getByTestId('vitz-sensor-crankshaft'));
    expect(scene().getAttribute('data-selected')).toBe('crankshaft');
    const detail = screen.getByTestId('vitz-sensor-detail');
    expect(detail.textContent).toContain('CKP');
    expect(detail.textContent).toContain('Approximate educational placement');
    expect(detail.textContent).toContain('mainHarness');
    expect(detail.textContent).toMatch(/No OEM connector pinout/i);
    expect(detail.textContent).toMatch(/wire colour/i);
    expect(detail.textContent).toContain('vitz_ckp');

    const focusBefore = Number(scene().getAttribute('data-focus'));
    fireEvent.click(screen.getByRole('button', { name: 'Focus in 3D' }));
    expect(Number(scene().getAttribute('data-focus'))).toBe(focusBefore + 1);
    expect(scene().getAttribute('data-view')).toBe('engine');
    expect(scene().getAttribute('data-open-hood')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Show harness (wire view)' }));
    expect(scene().getAttribute('data-selected')).toBe('mainHarness');
    expect(scene().getAttribute('data-scene-mode')).toBe('wire');

    // Re-select the sensor and open it in the linked oscilloscope channel.
    fireEvent.click(screen.getByTestId('vitz-sensor-crankshaft'));
    expect(scene().getAttribute('data-selected')).toBe('crankshaft');
    fireEvent.click(screen.getByRole('button', { name: 'Open in oscilloscope' }));
    expect(screen.getByTestId('vitz-scope-panel').getAttribute('data-vehicle')).toBe('vitz');
    const waveform = screen.getByTestId('vitz-scope-waveform');
    expect(waveform.getAttribute('data-signal-id')).toBe('vitz_ckp');
    expect(screen.getByTestId('vitz-scope-sensor-sync').textContent).toContain('CKP');
    expect(screen.getByTestId('vitz-scope-sensor-sync').textContent).toContain(
      'Approximate educational placement',
    );
    expect(screen.getByTestId('vitz-scope-sensor-sync').textContent).toContain('vitz_ckp');

    // Scope key controls accelerate the simulated engine and update the waveform.
    fireEvent.click(screen.getByTestId('vitz-key-running'));
    expect(screen.getByTestId('vitz-scope-waveform').getAttribute('data-rpm')).toBe('750');
    const idleFrequency = screen.getByTestId('vitz-scope-frequency').textContent;
    fireEvent.change(screen.getByTestId('vitz-throttle'), { target: { value: '60' } });
    expect(screen.getByTestId('vitz-scope-waveform').getAttribute('data-rpm')).toBe('3600');
    expect(screen.getByTestId('vitz-scope-frequency').textContent).not.toBe(idleFrequency);
    expect(screen.getByTestId('vitz-scope-rpm').textContent).toContain('RUNNING');

    // Picking another scope channel selects its mapped 3D part in reverse.
    fireEvent.click(screen.getByTestId('vitz-scope-signal-vitz_maf'));
    expect(scene().getAttribute('data-selected')).toBe('airFilterBox');
    expect(screen.getByTestId('vitz-scope-waveform').getAttribute('data-signal-id')).toBe(
      'vitz_maf',
    );
    expect(screen.getByTestId('vitz-scope-sensor-sync').textContent).toContain('MAF');

    fireEvent.change(screen.getByTestId('vitz-scope-timebase'), { target: { value: '50' } });
    expect((screen.getByTestId('vitz-scope-timebase') as HTMLSelectElement).value).toBe('50');
  });

  it('shows simulated Vitz DTCs/freeze-frame data, maps blocked-running faults to STALLED and clears only in simulation', async () => {
    renderPage();
    await screen.findByTestId('mock-scene');
    vi.useFakeTimers();
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Diagnostics' }));

      expect(screen.getByTestId('vitz-diagnostic-system')).toBeTruthy();
      expect(screen.getByTestId('vitz-diag-panel')).toBeTruthy();
      expect(screen.getByTestId('vitz-diag-notice').textContent).toMatch(/no physical OBD-II/i);
      expect(screen.getByText('No physical OBD-II device connected')).toBeTruthy();
      expect(screen.getByTestId('vitz-diag-vehicle-id').textContent).toMatch(/vitz/i);
      expect(screen.getByTestId('vitz-diag-no-dtcs')).toBeTruthy();
      expect(screen.getByTestId('vitz-diag-no-freeze-frame')).toBeTruthy();

      fireEvent.change(screen.getByLabelText(/Vehicle fault scenario/), {
        target: { value: 'faulty_coil_2' },
      });
      expect(screen.getByTestId('vitz-diag-dtc-P0302')).toBeTruthy();
      expect(screen.getByTestId('vitz-diag-freeze-frame').textContent).toContain(
        'Faulty ignition coil #2',
      );

      // Running with the simulated fault active blocks clearing.
      fireEvent.click(screen.getByTestId('vitz-diag-key-running'));
      expect(screen.getByTestId('vitz-overlay-strip').getAttribute('data-key-state')).toBe(
        'running',
      );
      const clearButton = screen.getByTestId('vitz-diag-clear') as HTMLButtonElement;
      expect(clearButton.disabled).toBe(true);
      expect(screen.getByTestId('vitz-diag-clear-blocked')).toBeTruthy();

      // A run-blocking fault turns RUNNING with 0 RPM into a truthful STALLED cluster state.
      fireEvent.change(screen.getByLabelText(/Vehicle fault scenario/), {
        target: { value: 'open_ckp' },
      });
      expect(screen.getByTestId('vitz-diag-dtc-P0335')).toBeTruthy();
      expect(screen.getByTestId('vitz-overlay-strip').getAttribute('data-key-state')).toBe(
        'stalled',
      );
      expect(screen.getByTestId('vitz-overlay-state-label').textContent).toBe('STALLED');

      // Key OFF permits clearing; clearing resets only workshop simulation state.
      fireEvent.click(screen.getByTestId('vitz-diag-key-off'));
      const enabledClear = screen.getByTestId('vitz-diag-clear') as HTMLButtonElement;
      expect(enabledClear.disabled).toBe(false);
      fireEvent.click(enabledClear);
      expect(screen.getByTestId('vitz-diag-no-dtcs')).toBeTruthy();
      expect(screen.getByTestId('vitz-diag-no-freeze-frame')).toBeTruthy();
      expect(
        (screen.getByLabelText(/Vehicle fault scenario/) as HTMLSelectElement).value,
      ).toBe('healthy');
      expect(screen.getByText(/cleared in the workshop simulation only/i)).toBeTruthy();

      act(() => {
        vi.advanceTimersByTime(1800);
      });
      expect(screen.getByTestId('vitz-overlay-strip').getAttribute('data-key-state')).toBe('off');
    } finally {
      vi.useRealTimers();
    }
  });
});
