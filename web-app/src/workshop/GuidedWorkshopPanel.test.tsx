// @vitest-environment jsdom
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/dom';
import { getScenario } from '../lab/engine/circuit';
import { GuidedWorkshopPanel } from './GuidedWorkshopPanel';

vi.mock('react-speech-recognition', () => ({
  default: { startListening: vi.fn(), stopListening: vi.fn() },
  useSpeechRecognition: () => ({
    transcript: '',
    listening: false,
    resetTranscript: vi.fn(),
    browserSupportsSpeechRecognition: false,
    browserSupportsContinuousListening: false,
    isMicrophoneAvailable: false,
  }),
}));

const baseProps = {
  scenario: getScenario('healthy'),
  keyState: 'off' as const,
  redProbe: 'batteryPositive' as const,
  blackProbe: 'batteryNegative' as const,
  battery: 12.6,
  selectedPart: 'batteryPositive' as const,
  meter: {
    mode: 'dc_voltage' as const,
    value: 12.6,
    display: '12.60 V',
    unit: 'V',
    error: null,
    redNode: 'BAT_POS' as const,
    blackNode: 'BAT_NEG' as const,
  },
  language: 'en',
  onSelectPart: vi.fn(),
  onSetCameraView: vi.fn(),
  onSetupCheckpoint: vi.fn(),
};

describe('GuidedWorkshopPanel', () => {
  beforeEach(() => vi.clearAllMocks());

  it('starts on the electrical anatomy tour and reports missing 3D models honestly', () => {
    render(<GuidedWorkshopPanel {...baseProps} />);
    expect(screen.getByTestId('guided-workshop-panel')).toBeTruthy();
    expect(screen.getByText('12 V battery')).toBeTruthy();
    expect(screen.getByText('Alternator / generator')).toBeTruthy();
    expect(screen.getAllByText('3D model not yet available').length).toBeGreaterThan(0);
  });

  it('focuses a modelled 3D part when Inspect is clicked', () => {
    render(<GuidedWorkshopPanel {...baseProps} />);
    const inspectButtons = screen.getAllByText('Inspect');
    fireEvent.click(inspectButtons[0]);
    expect(baseProps.onSelectPart).toHaveBeenCalled();
    expect(baseProps.onSetCameraView).toHaveBeenCalled();
  });

  it('evaluates the battery/starting/charging checkpoints from the current state', () => {
    render(<GuidedWorkshopPanel {...baseProps} />);
    fireEvent.click(screen.getByText('Checks'));
    expect(screen.getByText('Battery resting voltage')).toBeTruthy();
    expect(screen.getByText('Cranking voltage')).toBeTruthy();
    expect(screen.getAllByText('PASS').length).toBeGreaterThan(0);
    expect(screen.getAllByText('SET UP').length).toBeGreaterThan(0);
  });

  it('sets up a checkpoint through the callback', () => {
    render(<GuidedWorkshopPanel {...baseProps} />);
    fireEvent.click(screen.getByText('Checks'));
    const setupButtons = screen.getAllByText('Set up probes & key');
    fireEvent.click(setupButtons[0]);
    expect(baseProps.onSetupCheckpoint).toHaveBeenCalled();
  });

  it('opens the headlamp circuit bench', () => {
    render(<GuidedWorkshopPanel {...baseProps} />);
    fireEvent.click(screen.getByText('Lighting'));
    expect(screen.getByTestId('lighting-bench')).toBeTruthy();
    expect(screen.getByText('Headlamp circuit bench')).toBeTruthy();
    expect(screen.getByText('Your diagnosis')).toBeTruthy();
  });

  it('shows the grounded tutor context', () => {
    render(<GuidedWorkshopPanel {...baseProps} />);
    fireEvent.click(screen.getByText('AI tutor'));
    expect(screen.getByText('Grounded in:')).toBeTruthy();
    expect(screen.getAllByText(/Battery positive terminal/).length).toBeGreaterThan(0);
    expect(screen.getByText('Ask the AI tutor')).toBeTruthy();
  });
});
