// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { Corolla2004Diagnostics } from './Corolla2004Diagnostics';
import { scenarioProgressStorageKey } from '../../diagnostics/scenarioProgress';
import {
  serviceReportsStorageKey,
  WORKFLOW_STAGES,
  workflowStorageKey,
} from '../../diagnostics/workflow';

const authState = vi.hoisted(() => ({ userId: 'user-a' as string | null }));

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: authState.userId ? { $id: authState.userId } : null,
    profile: null,
    loading: false,
    isAuthenticated: Boolean(authState.userId),
    signOut: vi.fn(),
    refreshUser: vi.fn(),
  }),
}));

const VEHICLE_ID = 'corolla-2004-1zz-fe';

function renderPage(
  path = '/workshop/corolla-2004/diagnostics?scenario=misfire_cyl1',
) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Corolla2004Diagnostics />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  authState.userId = 'user-a';
});

afterEach(() => {
  cleanup();
});

describe('Corolla2004Diagnostics', () => {
  it('shows only the four Corolla scenarios and selects the query parameter scenario', () => {
    renderPage('/workshop/corolla-2004/diagnostics?scenario=lean_bank1');

    const scenarioRegion = screen.getByRole('region', {
      name: 'Corolla training scenario selection',
    });
    expect(within(scenarioRegion).getAllByRole('button')).toHaveLength(4);

    const selectedButton = within(scenarioRegion).getByRole('button', {
      name: /Bank 1 Lean Fuel Mixture Diagnosis/,
    });
    expect(selectedButton.getAttribute('aria-pressed')).toBe('true');

    expect(
      screen.getByRole('heading', {
        level: 2,
        name: /OBD-II Simulation Mode — Bank 1 Lean Fuel Mixture Diagnosis/,
      }),
    ).toBeTruthy();

    // ManualReferenceView renders the scenario's real bundled references, not invented specs.
    expect(
      screen.getAllByRole('link', { name: /RM1037U · 5-136 PO171, 72\.pdf/ }).length,
    ).toBeGreaterThan(0);
  });

  it('switches scenarios when a scenario button is selected', async () => {
    renderPage();

    const scenarioRegion = screen.getByRole('region', {
      name: 'Corolla training scenario selection',
    });
    fireEvent.click(
      within(scenarioRegion).getByRole('button', {
        name: /Engine Coolant Temperature Circuit Fault/,
      }),
    );

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: /OBD-II Simulation Mode — Engine Coolant Temperature Circuit Fault/,
      }),
    ).toBeTruthy();
    expect(
      within(scenarioRegion)
        .getByRole('button', { name: /Engine Coolant Temperature Circuit Fault/ })
        .getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('handles an invalid scenario query parameter gracefully with the default scenario', () => {
    expect(() =>
      renderPage('/workshop/corolla-2004/diagnostics?scenario=not_a_real_scenario'),
    ).not.toThrow();

    const invalidAlert = screen.getByText(/Unknown scenario parameter/);
    expect(invalidAlert.textContent).toContain('not_a_real_scenario');
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: /OBD-II Simulation Mode — Cylinder 1 Misfire Diagnosis/,
      }),
    ).toBeTruthy();
  });

  it('connects and disconnects the simulation while displaying clearly labelled training data', async () => {
    renderPage();

    expect(screen.getByTestId('simulation-badge').textContent).toMatch(/Simulation only/i);
    expect(screen.getByTestId('connection-state').textContent).toMatch(/Disconnected/);

    fireEvent.click(screen.getByRole('button', { name: 'Connect simulation' }));

    await waitFor(() =>
      expect(screen.getByTestId('connection-state').textContent).toMatch(
        /Connected — OBD-II simulation only/,
      ),
    );

    expect(await screen.findByTestId('dtc-P0301')).toBeTruthy();
    expect(screen.getByTestId('pid-rpm').textContent).toContain('720 rpm');
    expect(screen.getByTestId('pid-vehicleSpeed').textContent).toContain('0 km/h');
    expect(screen.getByTestId('readiness-misfire').textContent).toContain('Complete');
    expect(screen.getByTestId('readiness-fuelSystem').textContent).toContain('Complete');
    expect(screen.getByTestId('freeze-frame').textContent).toContain(
      'Simulated capture — warm idle',
    );
    expect(screen.getByTestId('freeze-frame').textContent).toContain('P0301');
    expect(screen.getByTestId('session-history').textContent).toContain(
      'Connected to deterministic OBD-II simulation',
    );
    expect(screen.getByRole('button', { name: 'Disconnect simulation' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Disconnect simulation' }));

    await waitFor(() =>
      expect(screen.getByTestId('connection-state').textContent).toMatch(/Disconnected/),
    );
    expect(screen.queryByTestId('dtc-P0301')).toBeNull();
    expect(screen.queryByTestId('freeze-frame')).toBeNull();
    expect(screen.queryByTestId('pid-rpm')).toBeNull();
    await waitFor(() =>
      expect(screen.getByTestId('session-history').textContent).toContain(
        'Simulation adapter disconnected',
      ),
    );
    expect(screen.getAllByText(/No vehicle hardware was involved/i).length).toBeGreaterThan(0);
  });

  it('re-reads simulated OBD-II data from the connected simulation', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Connect simulation' }));
    await screen.findByTestId('dtc-P0301');

    fireEvent.click(screen.getByRole('button', { name: 'Read simulated OBD-II data' }));

    expect(
      await screen.findByText(
        /Simulated scan complete\. All values are training data, not readings from a real vehicle\./,
      ),
    ).toBeTruthy();
    expect(screen.getByTestId('session-history').textContent).toContain(
      'Simulated scan returned 1 stored DTC(s): P0301',
    );
  });

  it('requires confirmation before clearing simulated DTCs and resets only simulated data', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Connect simulation' }));
    await screen.findByTestId('dtc-P0301');

    fireEvent.click(screen.getByRole('button', { name: 'Clear simulated DTCs…' }));
    const confirmDialog = screen.getByRole('alertdialog', {
      name: 'Confirm simulated DTC clear',
    });
    expect(confirmDialog.textContent).toContain('No real vehicle ECU is contacted or modified');
    expect(screen.getByTestId('dtc-P0301')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByTestId('dtc-P0301')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Clear simulated DTCs…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm simulated clear' }));

    await waitFor(() =>
      expect(screen.getByTestId('clear-result').textContent).toContain(
        'Simulated DTC memory cleared',
      ),
    );
    expect(screen.getByTestId('clear-result').textContent).toContain('No real vehicle ECU');
    expect(screen.queryByTestId('dtc-P0301')).toBeNull();
    expect(screen.getByText('No stored simulated DTCs.')).toBeTruthy();
    expect(screen.queryByTestId('freeze-frame')).toBeNull();
    await waitFor(() =>
      expect(screen.getByTestId('readiness-misfire').textContent).toContain('Incomplete'),
    );
    expect(screen.getByTestId('session-history').textContent).toContain('SIMULATED ACTION');
  });

  it('saves scenario progress under the authenticated user, Corolla vehicle, and scenario key', async () => {
    renderPage();

    fireEvent.click(
      screen.getByRole('button', {
        name: /Record related DTCs\/freeze frame and perform safe visual inspections first\./,
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Record decision & next step' }));

    expect(await screen.findByText('Step 2 of 4')).toBeTruthy();

    const raw = window.localStorage.getItem(
      scenarioProgressStorageKey('user-a', VEHICLE_ID, 'misfire_cyl1'),
    );
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw ?? '{}')).toMatchObject({
      version: 1,
      userId: 'user-a',
      vehicleId: VEHICLE_ID,
      scenarioId: 'misfire_cyl1',
      completedStepIds: ['misfire_step_1'],
      simulated: true,
    });
  });

  it('isolates scenario progress between users and scenarios', () => {
    const stored = {
      version: 1,
      userId: 'user-a',
      vehicleId: VEHICLE_ID,
      scenarioId: 'misfire_cyl1',
      currentStepIndex: 1,
      completedStepIds: ['misfire_step_1'],
      updatedAt: new Date().toISOString(),
      simulated: true,
    };
    window.localStorage.setItem(
      scenarioProgressStorageKey('user-a', VEHICLE_ID, 'misfire_cyl1'),
      JSON.stringify(stored),
    );

    authState.userId = 'user-b';
    const userBView = renderPage();
    expect(screen.getByText('Step 1 of 4')).toBeTruthy();
    expect(screen.queryByText('Step 2 of 4')).toBeNull();
    userBView.unmount();

    authState.userId = 'user-a';
    const userAView = renderPage();
    expect(screen.getByText('Step 2 of 4')).toBeTruthy();
    userAView.unmount();

    renderPage('/workshop/corolla-2004/diagnostics?scenario=lean_bank1');
    expect(screen.getByText('Step 1 of 4')).toBeTruthy();
    expect(screen.queryByText('Step 2 of 4')).toBeNull();
  });

  it('completes the repair workflow and generates a simulated training service report', async () => {
    renderPage();

    for (const stage of WORKFLOW_STAGES) {
      fireEvent.click(
        screen.getByRole('button', { name: `Mark stage complete: ${stage.label}` }),
      );
    }

    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Generate simulated training service report',
      }),
    );

    expect(await screen.findByText('TRAINING / SIMULATION RECORD')).toBeTruthy();
    expect(
      screen.getByText(/Simulated training service report generated and saved/),
    ).toBeTruthy();

    const workflowRaw = window.localStorage.getItem(
      workflowStorageKey('user-a', VEHICLE_ID, 'misfire_cyl1'),
    );
    expect(workflowRaw).toBeTruthy();
    expect(JSON.parse(workflowRaw ?? '{}')).toMatchObject({
      userId: 'user-a',
      vehicleId: VEHICLE_ID,
      workflowId: 'misfire_cyl1',
      simulated: true,
    });

    const reportRaw = window.localStorage.getItem(
      serviceReportsStorageKey('user-a', VEHICLE_ID),
    );
    expect(reportRaw).toBeTruthy();
    const report = JSON.parse(reportRaw ?? '{}');
    expect(report).toMatchObject({
      userId: 'user-a',
      vehicleId: VEHICLE_ID,
      workflowId: 'misfire_cyl1',
      simulated: true,
    });
    expect(report.disclaimer).toContain('No real vehicle repair order was created');
  });

  it('requires an authenticated user id before rendering training panels', () => {
    authState.userId = null;
    renderPage();

    expect(screen.getByRole('alert').textContent).toMatch(/Sign in/);
    expect(screen.queryByRole('heading', { name: /Corolla training scenarios/ })).toBeNull();
  });
});
