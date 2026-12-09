// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DzireSimulatorPanel } from './DzireSimulatorPanel';

describe('DzireSimulatorPanel', () => {
  it('renders Suzuki Dzire digital twin, oscilloscope, breakout box, and ECM pinouts', () => {
    render(<DzireSimulatorPanel />);
    expect(screen.getAllByText(/2020–2023 Suzuki Dzire/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Digital Storage Oscilloscope/i)).toBeTruthy();
    expect(screen.getByText(/OBD-II DLC Breakout Box/i)).toBeTruthy();
    expect(screen.getByText(/K12M \/ K12N ECM Pinout Reference Table/i)).toBeTruthy();
  });

  it('injects a fault preset and displays the Socratic coaching hint', () => {
    render(<DzireSimulatorPanel />);
    fireEvent.click(screen.getByText(/P0118/i));
    expect(screen.getByText(/Injected Fault:/i)).toBeTruthy();
    expect(screen.getByText(/Socratic Coach:/i)).toBeTruthy();
  });
});
