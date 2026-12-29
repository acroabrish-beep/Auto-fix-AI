// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { COROLLA_DEFAULT_CONFIG, filterCorollaComponents } from './corollaData';
import { COROLLA_VERIFIED_CIRCUITS } from './corollaElectrical';
import { WiringDiagramViewer } from './WiringDiagramViewer';

const circuit58 = COROLLA_VERIFIED_CIRCUITS.find((circuit) => circuit.id === 'circuit_58')!;
const circuit52 = COROLLA_VERIFIED_CIRCUITS.find((circuit) => circuit.id === 'circuit_52')!;
const components = filterCorollaComponents(COROLLA_DEFAULT_CONFIG, false);

describe('WiringDiagramViewer', () => {
  it('shows the verified EWD533U source PDF for circuit 58 and educational summary', () => {
    render(
      <WiringDiagramViewer
        activeCircuit={circuit58}
        config={COROLLA_DEFAULT_CONFIG}
        components={components}
        selectedComponentId="cor_sensor_ckp"
        onSelectComponent={vi.fn()}
      />,
    );

    expect(screen.getByText(/EWD533U · 58 engine control\.pdf \(pp\. 58–60\)/)).toBeTruthy();
    expect(screen.getByTitle('Original EWD533U source PDF: 58 engine control.pdf')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open original EWD533U PDF' }).getAttribute('href')).toContain(
      '58%20engine%20control.pdf',
    );
    expect(screen.getByText(/Educational topology summary from verified metadata/)).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe(
      'Synchronized selection: Crankshaft Position Sensor → EWD533U Circuit #58',
    );
    expect(screen.getByText('E3–E6 · E2 · T1')).toBeTruthy();
    expect(
      screen.getByText(/educational functional labels only; their terminal numbers, pinouts/),
    ).toBeTruthy();
  });

  it('maps clickable circuit nodes and harness branch chips to 3D component selection', () => {
    const onSelectComponent = vi.fn();
    render(
      <WiringDiagramViewer
        activeCircuit={circuit58}
        config={COROLLA_DEFAULT_CONFIG}
        components={components}
        selectedComponentId="cor_sensor_ckp"
        onSelectComponent={onSelectComponent}
      />,
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'CMP · Camshaft Position Sensor (educational label)' }),
    );
    expect(onSelectComponent).toHaveBeenLastCalledWith('cor_sensor_cmp');

    fireEvent.click(screen.getByRole('button', { name: 'ECM · ECM (E3–E6)' }));
    expect(onSelectComponent).toHaveBeenLastCalledWith('cor_elec_ecm');

    fireEvent.click(
      screen.getByRole('button', { name: 'T1 · Throttle Position Sensor (T1)' }),
    );
    expect(onSelectComponent).toHaveBeenLastCalledWith('cor_sensor_tps');

    fireEvent.click(screen.getByRole('button', { name: 'Engine sensors' }));
    expect(onSelectComponent).toHaveBeenLastCalledWith('cor_harness_sensor');
    fireEvent.click(screen.getByRole('button', { name: 'Ignition coils' }));
    expect(onSelectComponent).toHaveBeenLastCalledWith('cor_harness_ignition');
    fireEvent.click(screen.getByRole('button', { name: 'Injectors' }));
    expect(onSelectComponent).toHaveBeenLastCalledWith('cor_harness_injector');
    fireEvent.click(screen.getByRole('button', { name: 'Main trunk' }));
    expect(onSelectComponent).toHaveBeenLastCalledWith('cor_harness_main');
    fireEvent.click(screen.getByRole('button', { name: 'O2 sensors' }));
    expect(onSelectComponent).toHaveBeenLastCalledWith('cor_harness_o2');
  });

  it('renders circuit nodes without a mapped 3D component as plain text, not fake buttons', () => {
    const circuit142 = COROLLA_VERIFIED_CIRCUITS.find((circuit) => circuit.id === 'circuit_142')!;
    render(
      <WiringDiagramViewer
        activeCircuit={circuit142}
        config={{ ...COROLLA_DEFAULT_CONFIG, transmission: 'A245E' }}
        components={filterCorollaComponents(
          { ...COROLLA_DEFAULT_CONFIG, transmission: 'A245E' },
          false,
        )}
        onSelectComponent={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: /^A10 ·/ })).toBeNull();
    expect(screen.getByText('A10')).toBeTruthy();
  });

  it('only shows the synchronized selection notice when the selected component belongs to the active circuit', () => {
    const { rerender } = render(
      <WiringDiagramViewer
        activeCircuit={circuit52}
        config={COROLLA_DEFAULT_CONFIG}
        components={components}
        selectedComponentId="cor_sensor_ckp"
        onSelectComponent={vi.fn()}
      />,
    );
    expect(screen.queryByText(/Synchronized selection:/)).toBeNull();

    rerender(
      <WiringDiagramViewer
        activeCircuit={circuit52}
        config={COROLLA_DEFAULT_CONFIG}
        components={components}
        selectedComponentId="cor_harness_starter"
        onSelectComponent={vi.fn()}
      />,
    );
    expect(screen.getByRole('status').textContent).toBe(
      'Synchronized selection: Starter Control and Feed Branch → EWD533U Circuit #52',
    );
  });

  it('handles no circuit available', () => {
    const { unmount } = render(
      <WiringDiagramViewer
        activeCircuit={null}
        config={COROLLA_DEFAULT_CONFIG}
        components={components}
        onSelectComponent={vi.fn()}
      />,
    );
    expect(screen.getByText(/No verified wiring circuit is available/)).toBeTruthy();
    unmount();
  });

  it('lists related verified components and renders the educational routing disclaimer', () => {
    const onSelectComponent = vi.fn();
    render(
      <WiringDiagramViewer
        activeCircuit={circuit58}
        config={COROLLA_DEFAULT_CONFIG}
        components={components}
        onSelectComponent={onSelectComponent}
      />,
    );
    expect(screen.getAllByText(/not OEM harness geometry/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Plausible educational harness routing/).length).toBeGreaterThan(0);

    const sensorButton = screen
      .getAllByRole('button', { name: 'Crankshaft Position Sensor' })
      .find((button) => !button.getAttribute('title'));
    expect(sensorButton).toBeTruthy();
    fireEvent.click(sensorButton!);
    expect(onSelectComponent).toHaveBeenCalledWith('cor_sensor_ckp');
  });
});
