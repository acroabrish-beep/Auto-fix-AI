/**
 * AutoFix AI — Interactive Oscilloscope (SVG Time-vs-Voltage Plot)
 * for the 2020–2023 Suzuki Dzire (1.2L K12M / K12N) Digital Twin.
 *
 * Renders:
 *  - CKP + CMP Correlation (trigger wheel with missing tooth + cam pulse)
 *  - Fuel Injector Waveform (12V feed, 0V pull-down, 35V–60V inductive spike)
 *  - CAN-High & CAN-Low Differential Signals (2.5V–3.5V & 2.5V–1.5V)
 *
 * Supports ms/div and V/div controls and reacts to active fault presets.
 */

import { useState } from 'react';

const theme = {
  bg: '#0b1015',
  panel: '#131c24',
  panelBorder: 'rgba(255,255,255,0.1)',
  text: '#f1f5f9',
  muted: '#94a3b8',
  accent: '#34d399',
} as const;

export type OscilloscopeChannel = 'ckp_cmp' | 'injector' | 'can_bus';

export interface OscilloscopeProps {
  /** Active fault ID (e.g., 'ckp_open', 'can_lost_comm') */
  activeFaultId?: string | null;
  /** Whether the engine is cranking/running */
  engineActive?: boolean;
}

const CHANNELS: { id: OscilloscopeChannel; label: string; spec: string }[] = [
  { id: 'ckp_cmp', label: 'CKP + CMP Correlation', spec: '5V Square / Inductive (Missing Tooth)' },
  { id: 'injector', label: 'Fuel Injector (Cyl 1)', spec: '12V Feed → 0V Pulse (3ms) → 50V Spike' },
  { id: 'can_bus', label: 'CAN-H & CAN-L Differential', spec: 'CAN-H 2.5–3.5V / CAN-L 2.5–1.5V' },
];

function buildCkpCmpPath(engineActive: boolean, faultOpen: boolean): { ckp: string; cmp: string } {
  if (!engineActive || faultOpen) {
    return {
      ckp: 'M 0 110 L 400 110',
      cmp: 'M 0 155 L 400 155',
    };
  }
  // 12 teeth with a missing-tooth gap in the middle
  let ckp = 'M 0 110';
  for (let i = 0; i < 16; i++) {
    const x = i * 25;
    if (i === 7 || i === 8) {
      ckp += ` L ${x + 25} 110`; // missing tooth gap
    } else {
      ckp += ` L ${x + 4} 110 L ${x + 6} 65 L ${x + 16} 65 L ${x + 18} 110 L ${x + 25} 110`;
    }
  }
  // Camshaft pulse once per cycle
  const cmp = 'M 0 155 L 150 155 L 154 125 L 200 125 L 204 155 L 400 155';
  return { ckp, cmp };
}

function buildInjectorPath(engineActive: boolean): string {
  if (!engineActive) return 'M 0 95 L 400 95'; // 12V key-on steady
  // 12V -> pull down to 0V for ~3ms -> 50V inductive spike -> settle to 12V
  return 'M 0 95 L 110 95 L 114 150 L 180 150 L 184 22 L 196 95 L 400 95';
}

function buildCanPaths(faultOpen: boolean): { canH: string; canL: string } {
  // Mirror-image differential square waves around 2.5V (y=100)
  let canH = 'M 0 100';
  let canL = 'M 0 100';
  const amp = faultOpen ? 10 : 28; // degraded amplitude if termination is missing
  for (let i = 0; i < 10; i++) {
    const x = i * 40;
    const high = i % 2 === 0;
    const yH = high ? 100 - amp : 100;
    const yL = high ? 100 + amp : 100;
    canH += ` L ${x + 4} ${yH} L ${x + 36} ${yH} L ${x + 40} 100`;
    canL += ` L ${x + 4} ${yL} L ${x + 36} ${yL} L ${x + 40} 100`;
  }
  return { canH, canL };
}

export function Oscilloscope({ activeFaultId = null, engineActive = true }: OscilloscopeProps) {
  const [channel, setChannel] = useState<OscilloscopeChannel>('ckp_cmp');
  const [msPerDiv, setMsPerDiv] = useState<number>(5);
  const [vPerDiv, setVPerDiv] = useState<number>(5);

  const ckpFault = activeFaultId === 'ckp_open';
  const canFault = activeFaultId === 'can_lost_comm';

  const { ckp, cmp } = buildCkpCmpPath(engineActive, ckpFault);
  const injector = buildInjectorPath(engineActive);
  const { canH, canL } = buildCanPaths(canFault);

  const activeMeta = CHANNELS.find((c) => c.id === channel)!;

  return (
    <div style={{ background: theme.panel, border: `1px solid ${theme.panelBorder}`, borderRadius: 12, padding: 16, color: theme.text }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 16 }}>Digital Storage Oscilloscope (DSO)</h3>
          <p style={{ margin: '2px 0 0', fontSize: 12, color: theme.muted }}>{activeMeta.spec}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12 }}>
          <label>
            Time:{' '}
            <select
              aria-label="Timebase ms/div"
              value={msPerDiv}
              onChange={(e) => setMsPerDiv(Number(e.target.value))}
              style={{ background: theme.bg, color: theme.text, border: `1px solid ${theme.panelBorder}`, borderRadius: 6, padding: '4px 6px' }}
            >
              <option value={1}>1 ms/div</option>
              <option value={5}>5 ms/div</option>
              <option value={10}>10 ms/div</option>
              <option value={20}>20 ms/div</option>
            </select>
          </label>
          <label>
            Scale:{' '}
            <select
              aria-label="Voltage V/div"
              value={vPerDiv}
              onChange={(e) => setVPerDiv(Number(e.target.value))}
              style={{ background: theme.bg, color: theme.text, border: `1px solid ${theme.panelBorder}`, borderRadius: 6, padding: '4px 6px' }}
            >
              <option value={2}>2 V/div</option>
              <option value={5}>5 V/div</option>
              <option value={10}>10 V/div</option>
              <option value={20}>20 V/div</option>
            </select>
          </label>
        </div>
      </div>

      {/* Channel selector */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        {CHANNELS.map((ch) => (
          <button
            key={ch.id}
            type="button"
            onClick={() => setChannel(ch.id)}
            style={{
              padding: '6px 12px',
              borderRadius: 8,
              border: `1px solid ${channel === ch.id ? theme.accent : theme.panelBorder}`,
              background: channel === ch.id ? '#0e2923' : theme.bg,
              color: channel === ch.id ? theme.accent : theme.text,
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {ch.label}
          </button>
        ))}
      </div>

      {/* Graticule & Waveform SVG */}
      <svg viewBox="0 0 400 180" role="img" aria-label={`Oscilloscope ${activeMeta.label}`} style={{ width: '100%', height: 'auto', background: '#050b0e', borderRadius: 8, border: `1px solid ${theme.panelBorder}` }}>
        {/* Grid lines */}
        {[40, 80, 120, 160, 200, 240, 280, 320, 360].map((x) => (
          <line key={`vx-${x}`} x1={x} y1={0} x2={x} y2={180} stroke="#16262e" strokeWidth="1" />
        ))}
        {[30, 60, 90, 120, 150].map((y) => (
          <line key={`hy-${y}`} x1={0} y1={y} x2={400} y2={y} stroke="#16262e" strokeWidth="1" />
        ))}

        {channel === 'ckp_cmp' && (
          <>
            <path d={ckp} fill="none" stroke="#22d3ee" strokeWidth="2" />
            <path d={cmp} fill="none" stroke="#facc15" strokeWidth="2" />
            <text x="8" y="16" fill="#22d3ee" fontSize="10" fontFamily="monospace">CH1: CKP</text>
            <text x="80" y="16" fill="#facc15" fontSize="10" fontFamily="monospace">CH2: CMP</text>
          </>
        )}

        {channel === 'injector' && (
          <>
            <path d={injector} fill="none" stroke="#34d399" strokeWidth="2" />
            <text x="8" y="16" fill="#34d399" fontSize="10" fontFamily="monospace">CH1: INJ 1 (50V inductive spike)</text>
          </>
        )}

        {channel === 'can_bus' && (
          <>
            <path d={canH} fill="none" stroke="#f87171" strokeWidth="2" />
            <path d={canL} fill="none" stroke="#60a5fa" strokeWidth="2" />
            <text x="8" y="16" fill="#f87171" fontSize="10" fontFamily="monospace">CH1: CAN-H (2.5–3.5V)</text>
            <text x="160" y="16" fill="#60a5fa" fontSize="10" fontFamily="monospace">CH2: CAN-L (2.5–1.5V)</text>
          </>
        )}

        <text x="392" y="172" textAnchor="end" fill="#64748b" fontSize="10" fontFamily="monospace">
          {msPerDiv}ms/div • {vPerDiv}V/div
        </text>
      </svg>
    </div>
  );
}

export default Oscilloscope;
