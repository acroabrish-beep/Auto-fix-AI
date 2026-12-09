/**
 * AutoFix AI — Virtual OBD-II 16-Pin Breakout Box (DLC)
 * for the 2020–2023 Suzuki Dzire (1.2L K12M / K12N).
 *
 * Lets students inspect Pins 1–16 under the steering column and see
 * simulated voltage/resistance specs.
 */

import { useState } from 'react';
import { SUZUKI_DZIRE_SPECS } from '../data/suzukiDzire';

const theme = {
  bg: '#0b1015',
  panel: '#131c24',
  panelBorder: 'rgba(255,255,255,0.1)',
  text: '#f1f5f9',
  muted: '#94a3b8',
  accent: '#34d399',
} as const;

export interface BreakoutBoxProps {
  activeFaultId?: string | null;
}

export function BreakoutBox({ activeFaultId = null }: BreakoutBoxProps) {
  const [selectedPin, setSelectedPin] = useState<number>(6);
  const pinSpec = SUZUKI_DZIRE_SPECS.dlcPinout.find((p) => p.pin === selectedPin);

  const canFault = activeFaultId === 'can_lost_comm';
  const liveCanResistance = canFault ? '120 Ω (FAULT: open termination)' : '60 Ω (Normal: 2×120 Ω parallel)';

  return (
    <div style={{ background: theme.panel, border: `1px solid ${theme.panelBorder}`, borderRadius: 12, padding: 16, color: theme.text }}>
      <h3 style={{ margin: '0 0 4px', fontSize: 16 }}>OBD-II DLC Breakout Box (Pins 1–16)</h3>
      <p style={{ margin: '0 0 12px', fontSize: 12, color: theme.muted }}>
        2020–2023 Suzuki Dzire • Under-dash Data Link Connector (Simulated)
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, minmax(0, 1fr))', gap: 6, marginBottom: 12 }}>
        {Array.from({ length: 16 }, (_, i) => i + 1).map((pin) => {
          const isKeyPin = SUZUKI_DZIRE_SPECS.dlcPinout.some((p) => p.pin === pin);
          const isSelected = selectedPin === pin;
          return (
            <button
              key={pin}
              type="button"
              onClick={() => setSelectedPin(pin)}
              aria-pressed={isSelected}
              style={{
                padding: '8px 4px',
                borderRadius: 6,
                border: `1px solid ${isSelected ? theme.accent : isKeyPin ? '#38bdf8' : theme.panelBorder}`,
                background: isSelected ? '#0e2923' : theme.bg,
                color: isSelected ? theme.accent : isKeyPin ? '#e0f2fe' : theme.muted,
                fontFamily: 'monospace',
                fontSize: 12,
                fontWeight: isKeyPin ? 700 : 400,
                cursor: 'pointer',
              }}
            >
              {pin}
            </button>
          );
        })}
      </div>

      <div style={{ background: theme.bg, border: `1px solid ${theme.panelBorder}`, borderRadius: 8, padding: 12, fontSize: 13 }}>
        <div style={{ fontWeight: 700, color: theme.accent, marginBottom: 4 }}>
          Pin {selectedPin}: {pinSpec ? pinSpec.label : 'Manufacturer / Unused'}
        </div>
        <div style={{ color: theme.muted }}>
          Spec: {pinSpec ? pinSpec.spec : 'No standard signal assigned on K12M/K12N'}
        </div>
        {(selectedPin === 6 || selectedPin === 14) && (
          <div style={{ marginTop: 6, color: canFault ? '#f87171' : '#34d399', fontFamily: 'monospace', fontSize: 12 }}>
            Pin 6 ↔ Pin 14 (Battery Disconnected): {liveCanResistance}
          </div>
        )}
      </div>
    </div>
  );
}

export default BreakoutBox;
