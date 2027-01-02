// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CorollaWorkshopPage } from './CorollaWorkshopPage';
import { COROLLA_STORAGE_KEY } from './corollaData';
import { COROLLA_CRANK_DURATION_MS } from './corollaSimulation';

const { scenePropsMock } = vi.hoisted(() => ({ scenePropsMock: vi.fn() }));

vi.mock('./CorollaWorkshopScene', () => ({
  CorollaWorkshopScene: (props: Record<string, unknown>) => {
    scenePropsMock(props);
    return <div>Mocked Corolla 3D scene</div>;
  },
}));

interface CapturedSceneProps {
  selectedId: string | null;
  hiddenComponentIds: Set<string>;
  focusTrigger?: number;
  focusComponentId?: string | null;
  viewModeRequest?: { mode: string; nonce: number } | null;
  harnessViewTrigger?: number;
  keyState?: string;
  simulation: {
    keyState: string;
    engineStateLabel?: string;
    rpm: number;
    speedKph?: number;
    gear?: string;
    driving?: boolean;
    coolantC: number;
    batteryV: number;
    starterCurrentA: number;
    starterEngaged?: boolean;
  };
}

function storedProgress(): {
  completedTasks: string[];
  inspectedComponents: string[];
  workflowSteps: Record<string, string[]>;
} {
  return JSON.parse(window.localStorage.getItem(COROLLA_STORAGE_KEY) || '{}');
}

function lastSceneProps(): CapturedSceneProps {
  const calls = scenePropsMock.mock.calls;
  return calls[calls.length - 1][0] as CapturedSceneProps;
}

describe('CorollaWorkshopPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    scenePropsMock.mockClear();
  });

  it('separates Phase 2.1, 2.2, and 2.3 lessons and labels Fuel & Ignition as additional content', () => {
    render(<CorollaWorkshopPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Explore' }));

    expect(screen.getByRole('heading', { name: /Phase 2\.1 — 1ZZ-FE Engine Fundamentals/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Phase 2\.2 — Cooling System/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Phase 2\.3 — Lubrication System/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Additional Verified Content — Fuel & Ignition/ })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /Phase 2\.3 — Fuel & Ignition/ })).toBeNull();
  });

  it('keeps bilingual lesson headings and verified source references visible', () => {
    render(<CorollaWorkshopPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Explore' }));
    expect(screen.getByText(/16-10 water pump1\.pdf/)).toBeTruthy();
    expect(screen.getAllByText(/14-128 timing chain oil seal\.pdf/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'አማርኛ (AM)' }));
    expect(screen.getByRole('heading', { name: /Phase 2\.2 — ማቀዝቀዣ ሲስተም/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Phase 2\.3 — የዘይት ማዘዋወሪያ ሲስተም/ })).toBeTruthy();
  });

  it('navigates between workshop modes without changing the config defaults', () => {
    render(<CorollaWorkshopPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Explore' }));
    expect(screen.getByRole('button', { name: 'Explore' }).getAttribute('aria-current')).toBe('page');

    fireEvent.click(screen.getByRole('button', { name: 'Wiring Mode' }));
    expect(screen.getByText(/EWD533U · 52 starting and ignition\.pdf/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Guided Training' }));
    expect(screen.getByText('Identify 1ZZ-FE Engine & Cooling Core')).toBeTruthy();

    expect((screen.getByLabelText('Grade') as HTMLSelectElement).value).toBe('Select Grade');
    expect((screen.getByLabelText('ABS Equipment') as HTMLSelectElement).value).toBe('unknown');
    expect((screen.getByLabelText('Moon Roof') as HTMLSelectElement).value).toBe('unknown');
  });

  it('exposes all fifteen service modes and renders their contextual panels', () => {
    render(<CorollaWorkshopPage />);

    const modeLabels = [
      'Explore',
      'Guided Training',
      'Training Tasks',
      'Component Inspection',
      'Engine Service',
      'Cooling System',
      'Lubrication System',
      'Air Intake',
      'Electrical System',
      'Brakes',
      'Suspension',
      'Undercarriage',
      'Diagnostics',
      'Multimeter',
      'Wiring Mode',
    ];
    for (const label of modeLabels) {
      expect(screen.getByRole('button', { name: label })).toBeTruthy();
    }

    fireEvent.click(screen.getByRole('button', { name: 'Engine Service' }));
    expect(screen.getByRole('heading', { name: /Engine Service — 1ZZ-FE/ })).toBeTruthy();
    expect(screen.getByText(/Educational simulation only/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Electrical System' }));
    expect(screen.getByRole('heading', { name: /Electrical System — Starting & Charging/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open Circuit 52 diagram' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Brakes' }));
    expect(screen.getByRole('heading', { name: 'Brakes' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Diagnostics' }));
    expect(screen.getByRole('link', { name: 'Open diagnostics workbench' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open diagnostics workbench' }).getAttribute('href')).toBe(
      '/workshop/corolla-2004/diagnostics',
    );
  });

  it('opens the shared electrical twin and maps a schematic selection to the Corolla 3D scene', () => {
    render(<CorollaWorkshopPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Electrical Twin' }));
    const workbench = screen.getByTestId('shared-electrical-workbench');
    expect(workbench.getAttribute('data-vehicle-id')).toBe('corolla-zze130');

    const batteryNode = workbench.querySelector('[data-node-id="BAT_POS"]');
    expect(batteryNode).toBeTruthy();
    fireEvent.click(batteryNode as Element);

    expect(lastSceneProps().selectedId).toBe('cor_start_battery');
    expect(lastSceneProps().focusComponentId).toBe('cor_start_battery');
    expect(lastSceneProps().focusTrigger).toBeGreaterThan(0);
  });

  it('runs the five-state engine workflow with cranking timer, interlock and throttle', () => {
    vi.useFakeTimers();
    try {
      render(<CorollaWorkshopPage />);

      fireEvent.click(screen.getByRole('button', { name: 'Engine Service' }));
      expect(lastSceneProps().simulation).toMatchObject({
        keyState: 'off',
        engineStateLabel: 'OFF',
        rpm: 0,
        batteryV: 12.6,
      });

      // START is rejected unless ignition is ON first.
      fireEvent.click(screen.getByRole('button', { name: 'Key START' }));
      expect(lastSceneProps().simulation.keyState).toBe('off');

      fireEvent.click(screen.getByRole('button', { name: 'Key ON' }));
      expect(lastSceneProps().simulation).toMatchObject({
        keyState: 'ignition_on',
        engineStateLabel: 'IGNITION ON',
        rpm: 0,
      });

      // C59 requires the clutch held for cranking; a rejected attempt without it
      // ends in STALLED / FAILED TO START without engaging the starter.
      fireEvent.click(screen.getByRole('button', { name: 'Key START' }));
      expect(lastSceneProps().simulation).toMatchObject({
        keyState: 'stalled',
        starterEngaged: false,
      });

      fireEvent.click(screen.getByRole('button', { name: 'Key ON' }));
      expect(lastSceneProps().simulation.keyState).toBe('ignition_on');
      fireEvent.click(
        screen.getByRole('button', { name: 'Clutch pedal released — press to hold' }),
      );
      fireEvent.click(screen.getByRole('button', { name: 'Key START' }));
      expect(lastSceneProps().simulation).toMatchObject({
        keyState: 'cranking',
        engineStateLabel: 'CRANKING',
        rpm: 260,
        batteryV: 10.2,
        starterCurrentA: 185,
        starterEngaged: true,
      });

      act(() => {
        vi.advanceTimersByTime(COROLLA_CRANK_DURATION_MS);
      });
      expect(lastSceneProps().simulation).toMatchObject({
        keyState: 'running',
        engineStateLabel: 'RUNNING',
        rpm: 750,
        batteryV: 14.1,
        starterCurrentA: 0,
        starterEngaged: false,
      });

      fireEvent.change(screen.getByLabelText(/Simulated throttle/), { target: { value: '50' } });
      expect(lastSceneProps().simulation).toMatchObject({ keyState: 'running', rpm: 3375 });

      fireEvent.click(screen.getByRole('button', { name: 'Key OFF' }));
      expect(lastSceneProps().simulation).toMatchObject({ keyState: 'off', rpm: 0 });
    } finally {
      vi.useRealTimers();
    }
  });

  it('explains failed starts and stalls cranking on fuel/ignition faults', () => {
    vi.useFakeTimers();
    try {
      render(<CorollaWorkshopPage />);
      fireEvent.click(screen.getByRole('button', { name: 'Engine Service' }));
      fireEvent.change(screen.getByLabelText('Simulated fault injection'), {
        target: { value: 'fuel_ignition' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Key ON' }));
      fireEvent.click(
        screen.getByRole('button', { name: 'Clutch pedal released — press to hold' }),
      );
      fireEvent.click(screen.getByRole('button', { name: 'Key START' }));
      expect(lastSceneProps().simulation.keyState).toBe('cranking');
      expect(
        screen
          .getAllByRole('status')
          .some((node) => /will stall|cannot sustain|fuel\/ignition/i.test(node.textContent ?? '')),
      ).toBe(true);

      act(() => {
        vi.advanceTimersByTime(COROLLA_CRANK_DURATION_MS);
      });
      expect(lastSceneProps().simulation).toMatchObject({
        keyState: 'stalled',
        engineStateLabel: 'STALLED / FAILED TO START',
        rpm: 0,
        starterEngaged: false,
      });
      expect(
        screen
          .getAllByRole('alert')
          .some((node) => /Failed to start/i.test(node.textContent ?? '')),
      ).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('stalls immediately without starter engagement on weak battery', () => {
    vi.useFakeTimers();
    try {
      render(<CorollaWorkshopPage />);
      fireEvent.click(screen.getByRole('button', { name: 'Engine Service' }));
      fireEvent.change(screen.getByLabelText('Simulated fault injection'), {
        target: { value: 'weak_battery' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Key ON' }));
      fireEvent.click(
        screen.getByRole('button', { name: 'Clutch pedal released — press to hold' }),
      );
      fireEvent.click(screen.getByRole('button', { name: 'Key START' }));
      expect(lastSceneProps().simulation).toMatchObject({
        keyState: 'stalled',
        starterEngaged: false,
        starterCurrentA: 0,
      });
      expect(lastSceneProps().simulation.engineStateLabel).toBe('STALLED / FAILED TO START');
    } finally {
      vi.useRealTimers();
    }
  });

  it('requires the C59 clutch for shifts and keeps speed at zero unless explicitly driving', () => {
    vi.useFakeTimers();
    try {
      render(<CorollaWorkshopPage />);
      fireEvent.click(screen.getByRole('button', { name: 'Engine Service' }));
      fireEvent.click(screen.getByRole('button', { name: '1' }));
      expect(lastSceneProps().simulation.gear).toBe('N');

      fireEvent.click(
        screen.getByRole('button', { name: 'Clutch pedal released — press to hold' }),
      );
      fireEvent.click(screen.getByRole('button', { name: '1' }));
      expect(lastSceneProps().simulation.gear).toBe('1');

      fireEvent.click(screen.getByRole('button', { name: 'Key ON' }));
      fireEvent.click(screen.getByRole('button', { name: 'Key START' }));
      act(() => {
        vi.advanceTimersByTime(COROLLA_CRANK_DURATION_MS);
      });
      fireEvent.click(
        screen.getByRole('button', { name: 'Clutch pedal PRESSED (held)' }),
      );
      fireEvent.change(screen.getByLabelText(/Simulated throttle/), { target: { value: '50' } });
      expect(lastSceneProps().simulation).toMatchObject({
        keyState: 'running',
        gear: '1',
        speedKph: 0,
        driving: false,
      });

      fireEvent.click(screen.getByLabelText(/Enable driving simulation/));
      expect(lastSceneProps().simulation.speedKph).toBeGreaterThan(0);
      expect(lastSceneProps().simulation.driving).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('computes simulated multimeter DC voltage and educational resistance/continuity with warnings', () => {
    vi.useFakeTimers();
    try {
      render(<CorollaWorkshopPage />);

      fireEvent.click(screen.getByRole('button', { name: 'Multimeter' }));
      fireEvent.change(screen.getByLabelText('Transaxle'), { target: { value: 'A245E' } });
      expect(screen.getByRole('status').textContent).toBe('12.60 V');

      fireEvent.click(screen.getByRole('button', { name: 'Key ON' }));
      fireEvent.click(screen.getByRole('button', { name: 'Key START' }));
      expect(screen.getByRole('status').textContent).toBe('10.20 V');

      act(() => {
        vi.advanceTimersByTime(COROLLA_CRANK_DURATION_MS);
      });
      expect(screen.getByRole('status').textContent).toBe('14.10 V');

      // Resistance or continuity on an energized circuit must be refused.
      fireEvent.change(screen.getByLabelText('Meter mode'), { target: { value: 'resistance' } });
      expect(screen.getByRole('status').textContent).toBe('Invalid — circuit energized');
      expect(screen.getByRole('alert').textContent).toMatch(/circuit is energized/i);

      // With the key OFF, open circuit and educational connectivity values are shown.
      fireEvent.click(screen.getByRole('button', { name: 'Key OFF' }));
      expect(screen.getByRole('status').textContent).toBe('O.L. (open circuit)');

      fireEvent.change(screen.getByLabelText('Black probe'), {
        target: { value: 'generator_bplus' },
      });
      expect(screen.getByRole('status').textContent).toBe('0.10 Ω (educational model)');
      expect(screen.getByText(/educational connectivity model only/)).toBeTruthy();

      fireEvent.change(screen.getByLabelText('Meter mode'), { target: { value: 'continuity' } });
      expect(screen.getByRole('status').textContent).toBe('Continuity — beep (sim)');

      // Same test point on both probes is flagged as a probe misconnection.
      fireEvent.change(screen.getByLabelText('Meter mode'), { target: { value: 'resistance' } });
      fireEvent.change(screen.getByLabelText('Black probe'), {
        target: { value: 'battery_pos' },
      });
      expect(screen.getByRole('status').textContent).toBe('0.00 Ω (same point)');
      expect(screen.getByRole('alert').textContent).toMatch(/Probe misconnection/i);
    } finally {
      vi.useRealTimers();
    }
  });

  it('auto-completes workflow A and persists every observed start step', () => {
    vi.useFakeTimers();
    try {
      render(<CorollaWorkshopPage />);
      fireEvent.click(screen.getByRole('button', { name: 'Guided Training' }));
      fireEvent.click(screen.getByRole('button', { name: /A\. Start Engine/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Open Engine Service' }));
      fireEvent.click(screen.getByRole('button', { name: 'Key ON' }));
      fireEvent.click(screen.getByRole('button', { name: 'Clutch pedal released — press to hold' }));
      fireEvent.click(screen.getByRole('button', { name: 'Key START' }));
      act(() => {
        vi.advanceTimersByTime(COROLLA_CRANK_DURATION_MS);
      });

      expect(storedProgress().workflowSteps.wf_start_engine).toEqual([
        'open_engine_service',
        'key_on',
        'prepare_interlock',
        'starter_engaged',
        'engine_running',
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('identifies all engine sensors with details, focus interaction and workflow B completion', () => {
    render(<CorollaWorkshopPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Guided Training' }));
    fireEvent.click(screen.getByRole('button', { name: /B\. Identify Engine Sensors/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Crankshaft Position Sensor' }));
    expect(lastSceneProps().selectedId).toBe('cor_sensor_ckp');
    expect(screen.getByText('Sensor details · Engine')).toBeTruthy();
    expect(screen.getAllByText(/Approximate educational placement/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Reports crankshaft rotational speed and position/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Pulse signal related to crankshaft rotation/).length).toBeGreaterThan(0);
    expect(screen.getByText(/No connector pin numbers, terminal voltages or resistance values are invented/)).toBeTruthy();

    const focusBefore = lastSceneProps().focusTrigger ?? 0;
    fireEvent.click(screen.getByRole('button', { name: 'Focus Camera' }));
    expect(lastSceneProps().focusTrigger).toBe(focusBefore + 1);
    expect(lastSceneProps().focusComponentId).toBe('cor_sensor_ckp');

    fireEvent.click(screen.getByRole('button', { name: 'Camshaft Position Sensor' }));
    fireEvent.click(screen.getByRole('button', { name: 'Engine Coolant Temperature Sensor' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mass Air Flow Sensor' }));
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Heated Oxygen Sensor (Bank 1 Sensor 1, Upstream)',
      }),
    );

    const sensorSteps = storedProgress().workflowSteps.wf_identify_sensors;
    expect(sensorSteps).toHaveLength(6);
    expect(sensorSteps).toEqual(
      expect.arrayContaining([
        'select_ckp_3d',
        'select_cmp_3d',
        'select_ect_3d',
        'select_air_3d',
        'select_o2_3d',
        'focus_sensor',
      ]),
    );
  });

  it('synchronizes harness branches, sensors and the EWD533U circuit viewer in workflow C', () => {
    render(<CorollaWorkshopPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Guided Training' }));
    fireEvent.click(screen.getByRole('button', { name: /C\. Inspect Wiring Harness/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Wiring Harness View + Diagram' }));

    expect(lastSceneProps().selectedId).toBe('cor_harness_main');
    expect(lastSceneProps().viewModeRequest?.mode).toBe('engineInternal');
    expect(lastSceneProps().harnessViewTrigger).toBeGreaterThan(0);
    expect(screen.getByText(/Harness branches synchronized to Circuit #58/)).toBeTruthy();
    expect(screen.getAllByText(/58 engine control\.pdf/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getAllByRole('button', { name: 'Battery power' })[0]);
    expect(lastSceneProps().selectedId).toBe('cor_harness_power');
    expect(screen.getAllByText(/Battery positive feed to engine-room relay block/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Plausible educational harness routing/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getAllByRole('button', { name: 'ECM connector' })[0]);
    expect(lastSceneProps().selectedId).toBe('cor_conn_ecm');
    expect(screen.getAllByText(/Connector shape, terminal count, pin numbering and OEM connector ID are not claimed/).length).toBeGreaterThan(0);

    // Clicking a synchronized diagram node selects its mapped 3D sensor component,
    // which in turn highlights the connected harness branch and marks select_sensor_3d.
    fireEvent.click(
      screen.getByRole('button', { name: 'CKP · Crankshaft Position Sensor (educational label)' }),
    );
    expect(lastSceneProps().selectedId).toBe('cor_sensor_ckp');
    expect(screen.getByText(/Synchronized selection: Crankshaft Position Sensor → EWD533U Circuit #58/)).toBeTruthy();

    expect(storedProgress().workflowSteps.wf_inspect_harness).toEqual(
      expect.arrayContaining([
        'open_harness_view',
        'select_wire_3d',
        'select_connector_3d',
        'select_sensor_3d',
        'sync_diagram',
      ]),
    );
  });

  it('auto-completes the starting-problem diagnosis workflow with a simulated fault', () => {
    vi.useFakeTimers();
    try {
      render(<CorollaWorkshopPage />);
      fireEvent.click(screen.getByRole('button', { name: 'Engine Service' }));
      fireEvent.change(screen.getByLabelText('Simulated fault injection'), {
        target: { value: 'weak_battery' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Key ON' }));
      fireEvent.click(screen.getByRole('button', { name: 'Clutch pedal released — press to hold' }));
      fireEvent.click(screen.getByRole('button', { name: 'Key START' }));
      expect(lastSceneProps().simulation.keyState).toBe('stalled');

      fireEvent.click(screen.getByRole('button', { name: 'Wiring Mode' }));
      fireEvent.click(screen.getAllByRole('button', { name: 'Battery power' })[0]);
      expect(lastSceneProps().selectedId).toBe('cor_harness_power');

      fireEvent.click(screen.getByRole('button', { name: 'Engine Service' }));
      fireEvent.change(screen.getByLabelText('Simulated fault injection'), {
        target: { value: 'none' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Key ON' }));
      fireEvent.click(screen.getByRole('button', { name: 'Key START' }));
      act(() => {
        vi.advanceTimersByTime(COROLLA_CRANK_DURATION_MS);
      });
      expect(lastSceneProps().simulation.keyState).toBe('running');

      expect(storedProgress().workflowSteps.wf_diagnose_start).toEqual([
        'inject_fault',
        'attempt_start',
        'observe_stalled',
        'inspect_related_3d',
        'recover_running',
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('auto-completes the internal-movement workflow through running, throttle and view modes', () => {
    vi.useFakeTimers();
    try {
      render(<CorollaWorkshopPage />);
      fireEvent.click(screen.getByRole('button', { name: 'Engine Service' }));
      fireEvent.click(screen.getByRole('button', { name: 'Key ON' }));
      fireEvent.click(screen.getByRole('button', { name: 'Clutch pedal released — press to hold' }));
      fireEvent.click(screen.getByRole('button', { name: 'Key START' }));
      act(() => {
        vi.advanceTimersByTime(COROLLA_CRANK_DURATION_MS);
      });
      expect(lastSceneProps().simulation.keyState).toBe('running');

      fireEvent.change(screen.getByLabelText(/Simulated throttle/), { target: { value: '35' } });
      fireEvent.click(screen.getByRole('button', { name: 'Cutaway' }));
      expect(lastSceneProps().viewModeRequest?.mode).toBe('cutaway');
      fireEvent.click(screen.getByRole('button', { name: 'Internal mechanism' }));
      expect(lastSceneProps().viewModeRequest?.mode).toBe('engineInternal');
      fireEvent.click(screen.getByRole('button', { name: 'X-ray' }));
      expect(lastSceneProps().viewModeRequest?.mode).toBe('xray');

      expect(storedProgress().workflowSteps.wf_inspect_internal).toEqual(
        expect.arrayContaining([
          'engine_running',
          'open_cutaway',
          'open_internal',
          'adjust_throttle',
          'open_xray_or_exploded',
        ]),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('migrates older saved progress without workflowSteps and persists new workflow data', () => {
    window.localStorage.setItem(
      COROLLA_STORAGE_KEY,
      JSON.stringify({ completedTasks: ['legacy-task'], inspectedComponents: ['cor_eng_1zzfe'] }),
    );
    render(<CorollaWorkshopPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Component Inspection' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mark Inspected' }));

    const migrated = storedProgress();
    expect(migrated.inspectedComponents).toEqual(
      expect.arrayContaining(['cor_eng_1zzfe', 'cor_edu_body_shell']),
    );
    expect(migrated.workflowSteps).toEqual({});
  });

  it('supports hiding, isolating and restoring 3D component visibility targets', () => {
    render(<CorollaWorkshopPage />);

    expect(lastSceneProps().selectedId).toBe('cor_edu_body_shell');
    expect(lastSceneProps().hiddenComponentIds.size).toBe(0);

    fireEvent.click(
      screen.getByRole('button', { name: 'Hide Educational 4-Door Sedan Body Approximation' }),
    );
    expect(lastSceneProps().hiddenComponentIds.has('cor_edu_body_shell')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Show Educational 4-Door Sedan Body Approximation' }));
    expect(lastSceneProps().hiddenComponentIds.has('cor_edu_body_shell')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Isolate' }));
    expect(lastSceneProps().hiddenComponentIds.has('cor_edu_body_shell')).toBe(false);
    expect(lastSceneProps().hiddenComponentIds.has('cor_eng_1zzfe')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Reset Visibility' }));
    expect(lastSceneProps().hiddenComponentIds.size).toBe(0);
  });

  it('persists training tasks and inspection progress in local storage', () => {
    render(<CorollaWorkshopPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Training Tasks' }));
    const completeButtons = screen.getAllByRole('button', { name: 'Mark Task Complete' });
    fireEvent.click(completeButtons[0]);
    expect(JSON.parse(window.localStorage.getItem(COROLLA_STORAGE_KEY) || '{}')).toMatchObject({
      completedTasks: [expect.any(String)],
    });

    fireEvent.click(screen.getByRole('button', { name: 'Component Inspection' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mark Inspected' }));
    expect(JSON.parse(window.localStorage.getItem(COROLLA_STORAGE_KEY) || '{}')).toMatchObject({
      inspectedComponents: ['cor_edu_body_shell'],
    });
  });

  it('gates transmission-specific and optional equipment components by configuration', () => {
    render(<CorollaWorkshopPage />);

    expect(screen.getByRole('button', { name: 'C59 5-Speed Manual Transaxle' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'A245E 4-Speed Automatic Transaxle' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Skid Control ECU with Actuator (S1)' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Moon Roof Assembly (Control Relay & Motor)' })).toBeNull();

    fireEvent.change(screen.getByLabelText('Transaxle'), { target: { value: 'A245E' } });
    expect(screen.queryByRole('button', { name: 'C59 5-Speed Manual Transaxle' })).toBeNull();
    expect(screen.getByRole('button', { name: 'A245E 4-Speed Automatic Transaxle' })).toBeTruthy();

    fireEvent.change(screen.getByLabelText('ABS Equipment'), { target: { value: 'equipped' } });
    expect(screen.getByRole('button', { name: 'Skid Control ECU with Actuator (S1)' })).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Moon Roof'), { target: { value: 'equipped' } });
    expect(
      screen.getByRole('button', { name: 'Moon Roof Assembly (Control Relay & Motor)' }),
    ).toBeTruthy();
  });

  it('links to the vehicle selector, preserved Vitz workshop and diagnostics workbench', () => {
    render(<CorollaWorkshopPage />);

    expect(screen.getByRole('link', { name: 'All workshops' }).getAttribute('href')).toBe('/workshops');
    expect(screen.getByRole('link', { name: 'Vitz XP130 workshop' }).getAttribute('href')).toBe('/workshop');
    expect(
      screen.getByRole('link', { name: 'OBD-II Diagnostic Workbench (Simulation)' }).getAttribute('href'),
    ).toBe('/workshop/corolla-2004/diagnostics');
  });

  it('keeps the dashboard strip fixed in the sidebar and drives the full cluster through all engine states', () => {
    vi.useFakeTimers();
    try {
      render(<CorollaWorkshopPage />);

      const fixedBar = screen.getByTestId('corolla-fixed-instrument-bar');
      const strip = screen.getByTestId('corolla-overlay-strip');
      expect(fixedBar.contains(strip)).toBe(true);
      expect(strip.getAttribute('data-vehicle')).toBe('corolla');
      expect(strip.getAttribute('data-key-state')).toBe('off');
      expect(screen.getByTestId('corolla-overlay-rpm').textContent).toBe('0 rpm');
      expect(screen.getByTestId('corolla-audio-bar-controls').textContent).toContain('Simulated audio');
      expect(screen.getByTestId('corolla-audio-bar-controls').textContent).toContain('Toyota Corolla E120');

      fireEvent.click(screen.getByRole('button', { name: 'Dashboard' }));
      const cluster = screen.getByTestId('corolla-dashboard-cluster');
      expect(cluster.getAttribute('data-vehicle')).toBe('corolla');
      expect(cluster.getAttribute('data-key-state')).toBe('off');
      expect(cluster.className).not.toMatch(/\b(fixed|absolute)\b/);
      expect(screen.getByTestId('corolla-dashboard-rpm').textContent).toBe('0 rpm');
      expect(screen.getByTestId('corolla-dashboard-state-label').textContent).toBe('OFF');
      expect(screen.getByTestId('corolla-dashboard-lamp-battery').getAttribute('data-active')).toBe('false');
      expect(screen.getByTestId('corolla-audio-controls').textContent).toContain('Simulated audio');
      expect(screen.getByTestId('corolla-dashboard-fuel').textContent).toContain('%');

      // Key ON: bulb self-check lights every lamp, then only the usual ignition-on lamps stay lit.
      fireEvent.click(screen.getByRole('button', { name: 'Key ON' }));
      expect(cluster.getAttribute('data-key-state')).toBe('ignition_on');
      expect(screen.getByTestId('corolla-dashboard-state-label').textContent).toBe('IGNITION ON');
      expect(screen.getByTestId('corolla-dashboard-lamp-battery').getAttribute('data-active')).toBe('true');
      expect(screen.getByTestId('corolla-dashboard-lamp-oil').getAttribute('data-active')).toBe('true');
      expect(screen.getByTestId('corolla-dashboard-lamp-check').getAttribute('data-active')).toBe('true');
      expect(screen.getByTestId('corolla-dashboard-lamp-temp').getAttribute('data-active')).toBe('true');
      act(() => {
        vi.advanceTimersByTime(1600);
      });
      expect(screen.getByTestId('corolla-dashboard-lamp-battery').getAttribute('data-active')).toBe('true');
      expect(screen.getByTestId('corolla-dashboard-lamp-oil').getAttribute('data-active')).toBe('true');
      expect(screen.getByTestId('corolla-dashboard-lamp-check').getAttribute('data-active')).toBe('true');
      expect(screen.getByTestId('corolla-dashboard-lamp-temp').getAttribute('data-active')).toBe('false');

      // Cranking holds the starter for the simulated crank window.
      fireEvent.click(screen.getByRole('button', { name: 'Clutch pedal released — press to hold' }));
      fireEvent.click(screen.getByRole('button', { name: 'Key START' }));
      expect(cluster.getAttribute('data-key-state')).toBe('cranking');
      expect(screen.getByTestId('corolla-dashboard-state-label').textContent).toBe('CRANKING');
      expect(screen.getByTestId('corolla-dashboard-starter').textContent).toContain('ENGAGED');
      expect(screen.getByTestId('corolla-dashboard-rpm').textContent).toBe('260 rpm');
      expect(screen.getByTestId('corolla-overlay-state').textContent).toContain('Starter');

      act(() => {
        vi.advanceTimersByTime(COROLLA_CRANK_DURATION_MS);
      });
      expect(cluster.getAttribute('data-key-state')).toBe('running');
      expect(screen.getByTestId('corolla-dashboard-state-label').textContent).toBe('RUNNING');
      expect(screen.getByTestId('corolla-dashboard-rpm').textContent).toBe('750 rpm');
      expect(screen.getByTestId('corolla-dashboard-lamp-battery').getAttribute('data-active')).toBe('false');
      expect(screen.getByTestId('corolla-dashboard-lamp-oil').getAttribute('data-active')).toBe('false');
      expect(screen.getByTestId('corolla-dashboard-lamp-check').getAttribute('data-active')).toBe('false');
      expect(screen.getByTestId('corolla-audio-bar-sync').textContent).toContain('RUNNING · 750 rpm');

      // Throttle raises RPM on both the full cluster and the fixed sidebar strip.
      fireEvent.change(screen.getByLabelText(/Simulated throttle/), { target: { value: '50' } });
      const revRpm = screen.getByTestId('corolla-dashboard-rpm').textContent ?? '';
      expect(revRpm).not.toBe('750 rpm');
      expect(screen.getByTestId('corolla-overlay-rpm').textContent).toBe(revRpm);
      expect(screen.getByTestId('corolla-audio-bar-sync').textContent).toContain(revRpm);

      // Turning the key OFF shows a brief SHUTDOWN state, then returns to OFF.
      fireEvent.click(screen.getByRole('button', { name: 'Key OFF' }));
      expect(cluster.getAttribute('data-key-state')).toBe('shutdown');
      expect(screen.getByTestId('corolla-dashboard-state-label').textContent).toBe('SHUTDOWN');
      expect(screen.getByTestId('corolla-dashboard-lamp-battery').getAttribute('data-active')).toBe('false');
      expect(screen.getByTestId('corolla-audio-bar-sync').textContent).toContain('SHUTDOWN');
      act(() => {
        vi.advanceTimersByTime(1800);
      });
      expect(cluster.getAttribute('data-key-state')).toBe('off');
      expect(screen.getByTestId('corolla-dashboard-state-label').textContent).toBe('OFF');
    } finally {
      vi.useRealTimers();
    }
  });

  it('synchronises Corolla oscilloscope channels with 3D sensor selection and simulated fault state', () => {
    vi.useFakeTimers();
    try {
      render(<CorollaWorkshopPage />);
      fireEvent.click(screen.getByRole('button', { name: 'Engine Service' }));
      fireEvent.click(screen.getByRole('button', { name: 'Key ON' }));
      fireEvent.click(screen.getByRole('button', { name: 'Clutch pedal released — press to hold' }));
      fireEvent.click(screen.getByRole('button', { name: 'Key START' }));
      act(() => {
        vi.advanceTimersByTime(COROLLA_CRANK_DURATION_MS);
      });

      fireEvent.click(screen.getByRole('button', { name: 'Oscilloscope' }));
      const waveform = screen.getByTestId('corolla-scope-waveform');
      expect(waveform.getAttribute('data-simulated')).toBe('true');
      expect(screen.getByTestId('corolla-scope-panel').getAttribute('data-vehicle')).toBe('corolla');
      expect(screen.getByTestId('corolla-scope-timebase')).toBeTruthy();
      expect(screen.getByTestId('corolla-scope-volts')).toBeTruthy();
      expect(screen.getByTestId('corolla-scope-frequency').textContent).toMatch(/Hz/);
      expect(screen.getByTestId('corolla-scope-rpm').textContent).toContain('RUNNING');

      // Selecting a 3D sensor in the component list switches the linked scope channel.
      fireEvent.click(screen.getByRole('button', { name: 'Crankshaft Position Sensor' }));
      expect(lastSceneProps().selectedId).toBe('cor_sensor_ckp');
      expect(screen.getByTestId('corolla-scope-waveform').getAttribute('data-signal-id')).toBe(
        'cor_sensor_ckp',
      );
      expect(screen.getByText(/synchronised with the selected 3D sensor/)).toBeTruthy();
      expect(screen.getByText(/Signal model:/)).toBeTruthy();

      // Choosing another scope channel selects its mapped 3D component in return.
      fireEvent.click(screen.getByTestId('corolla-scope-signal-cor_sensor_maf'));
      expect(lastSceneProps().selectedId).toBe('cor_sensor_maf');
      expect(screen.getByTestId('corolla-scope-waveform').getAttribute('data-signal-id')).toBe(
        'cor_sensor_maf',
      );

      // Changing the throttle and scale updates the simulated capture.
      const beforePath = screen.getByTestId('corolla-scope-trace').getAttribute('d');
      fireEvent.change(screen.getByLabelText(/Simulated throttle/), { target: { value: '80' } });
      fireEvent.change(screen.getByTestId('corolla-scope-timebase'), { target: { value: '2' } });
      expect(screen.getByTestId('corolla-scope-trace').getAttribute('d')).not.toBe(beforePath);

      // Injecting a sensor fault flags the affected channel clearly.
      fireEvent.click(screen.getByRole('button', { name: 'Engine Service' }));
      fireEvent.change(screen.getByLabelText('Simulated fault injection'), {
        target: { value: 'sensor_signal' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Oscilloscope' }));
      expect(screen.getByTestId('corolla-scope-waveform').getAttribute('data-fault-applied')).toBe(
        'true',
      );
      expect(screen.getByTestId('corolla-scope-note').textContent).toMatch(/Simulated fault affects/);
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows simulated Corolla DTCs, freeze-frame data and enforces clear rules', () => {
    vi.useFakeTimers();
    try {
      render(<CorollaWorkshopPage />);
      fireEvent.click(screen.getByRole('button', { name: 'Diagnostics' }));
      expect(screen.getByTestId('corolla-diag-panel')).toBeTruthy();
      expect(screen.getByTestId('corolla-diag-notice').textContent).toMatch(/no physical OBD-II/i);
      expect(screen.getByText('No physical OBD-II device connected')).toBeTruthy();
      expect(screen.getByTestId('corolla-diag-vehicle-id').textContent).toBe('corolla-2004-zze130');
      expect(screen.getByTestId('corolla-diag-no-dtcs')).toBeTruthy();
      expect(screen.getByTestId('corolla-diag-no-freeze-frame')).toBeTruthy();

      // Injecting a fault records a freeze frame and raises the matching simulated DTC.
      fireEvent.click(screen.getByRole('button', { name: 'Engine Service' }));
      fireEvent.change(screen.getByLabelText('Simulated fault injection'), {
        target: { value: 'sensor_signal' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Diagnostics' }));
      expect(screen.getByTestId('corolla-diag-dtc-P0335')).toBeTruthy();
      expect(screen.getByTestId('corolla-diag-dtc-P0340')).toBeTruthy();
      expect(screen.getByTestId('corolla-diag-freeze-frame').textContent).toContain(
        'Required sensor signal missing',
      );

      // Clearing is blocked while the simulated starter is cranking.
      fireEvent.click(screen.getByRole('button', { name: 'Engine Service' }));
      fireEvent.click(screen.getByRole('button', { name: 'Key ON' }));
      fireEvent.click(screen.getByRole('button', { name: 'Clutch pedal released — press to hold' }));
      fireEvent.click(screen.getByRole('button', { name: 'Key START' }));
      fireEvent.click(screen.getByRole('button', { name: 'Diagnostics' }));
      const clearButton = screen.getByTestId('corolla-diag-clear') as HTMLButtonElement;
      expect(clearButton.disabled).toBe(true);
      expect(screen.getByTestId('corolla-diag-clear-blocked').textContent).toMatch(/cranking/i);

      // Key OFF releases the rule; clearing only affects the workshop simulation.
      fireEvent.click(screen.getByRole('button', { name: 'Engine Service' }));
      fireEvent.click(screen.getByRole('button', { name: 'Key OFF' }));
      fireEvent.click(screen.getByRole('button', { name: 'Diagnostics' }));
      const enabledClear = screen.getByTestId('corolla-diag-clear') as HTMLButtonElement;
      expect(enabledClear.disabled).toBe(false);
      expect(screen.getByText(/Clearing only resets the workshop simulation fault/)).toBeTruthy();
      fireEvent.click(enabledClear);
      expect(screen.getByTestId('corolla-diag-no-dtcs')).toBeTruthy();
      expect(screen.getByTestId('corolla-diag-no-freeze-frame')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Engine Service' }));
      expect((screen.getByLabelText('Simulated fault injection') as HTMLSelectElement).value).toBe(
        'none',
      );
    } finally {
      vi.useRealTimers();
    }
  });
});
