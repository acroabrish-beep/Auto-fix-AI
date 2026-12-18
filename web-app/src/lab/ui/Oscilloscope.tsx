/**
 * AutoFix AI — Interactive Oscilloscope (SVG Time-vs-Voltage Plot)
 * for the 2020–2023 Suzuki Dzire (1.2L K12M / K12N) Digital Twin.
 *
 * SIMULATED SIGNALS: All waveforms are generated from educational mathematical
 * models and do NOT represent real vehicle measurements.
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

export type OscilloscopeChannel =
  | 'ckp_cmp'
  | 'injector'
  | 'can_bus'
  | 'o2_sensor'
  | 'ignition_primary'
  | 'ignition_secondary'
  | 'alternator_ripple';

export interface OscilloscopeProps {
  /** Active fault ID (e.g., 'ckp_open', 'can_lost_comm') */
  activeFaultId?: string | null;
  /** Whether the engine is cranking/running */
  engineActive?: boolean;
}

export interface ChannelMeta {
  id: OscilloscopeChannel;
  label: string;
  spec: string;
  /** Normal reference explanation. */
  descEn: string;
  descAm: string;
  /** Faulty waveform explanation used by fault injection. */
  faultDescEn: string;
  faultDescAm: string;
  hintEn: string;
  hintAm: string;
}

export const OSCILLOSCOPE_CHANNELS: ChannelMeta[] = [
  {
    id: 'ckp_cmp',
    label: 'CKP + CMP Correlation',
    spec: '5V Square / Inductive (Missing Tooth)',
    descEn: 'Synchronized crankshaft trigger wheel pulses (with missing-tooth TDC gap) and camshaft phase pulse.',
    descAm: 'የክራንክሻፍት (CKP) እና የካምሻፍት (CMP) ሴንሰር ምልክቶችን ተመሳሳይነት (Synchronization) ያሳያል።',
    faultDescEn: 'Fault injection removes the CKP pulse train; CMP stays low so the ECM cannot establish TDC sync.',
    faultDescAm: 'የስህተት ማስገባት የCKP ምልክትን ያጠፋል፤ CMP ዝቅተኛ ሆኖ ስለሚቀር ECM የTDC ተመሳሳይነትን ማግኘት አይችልም።',
    hintEn: 'If CKP is flat at 0V while cranking, check sensor resistance (450–550 Ω) and air gap.',
    hintAm: 'በማስነሻ ጊዜ CKP በ0V ጠፍጣፋ ከሆነ የሴንሰሩን ተቃውሞ (450–550 Ω) እና የአየር ክፍተቱን ያረጋግጡ።',
  },
  {
    id: 'injector',
    label: 'Fuel Injector (Cyl 1)',
    spec: '12V Feed → 0V Pulse (3ms) → 50V Spike',
    descEn: 'ECM pulls the injector low to 0V for ~3 ms, producing a 35–60V inductive kick when the pintle closes.',
    descAm: 'ኢንጀክተሩ ሲከፈት ወደ 0V ይወርዳል፤ ሲዘጋ ደግሞ 35–60V ኢንዳክቲቭ ስፓይክ ይፈጥራል።',
    faultDescEn: 'Fault injection removes the inductive kick; the pintle closes without a voltage spike.',
    faultDescAm: 'የስህተት ማስገባት የኢንዳክቲቭ ስፓይኩን ያጠፋል፤ ኢንጀክተሩ ያለ ቮልቴጅ ጭማሪ ይዘጋል።',
    hintEn: 'Missing inductive spike indicates an open injector coil or shorted driver.',
    hintAm: 'የኢንዳክቲቭ ስፓይክ አለመኖር የኢንጀክተር ሽቦ መበጠስ ወይም ድራይቨሩ መቆራረጥን ያመለክታል።',
  },
  {
    id: 'can_bus',
    label: 'CAN-H & CAN-L Differential',
    spec: 'CAN-H 2.5–3.5V / CAN-L 2.5–1.5V',
    descEn: 'Mirror-image differential square waves centered at 2.5V across DLC Pin 6 (CAN-H) and Pin 14 (CAN-L).',
    descAm: 'CAN-H (2.5–3.5V) እና CAN-L (2.5–1.5V) ተቃራኒ የሆኑ የዲጂታል ምልክቶችን ያሳያሉ።',
    faultDescEn: 'Fault injection reduces differential amplitude and shows degraded ringing, as with a missing termination resistor.',
    faultDescAm: 'የስህተት ማስገባት የልዩነት ማዕበልን ይቀንሳል፤ እንደ የመጨረሻ ተቃውሞ መጥፋት ያለ መወዛወዝ ያሳያል።',
    hintAm: 'የማዕበል መቀነስ ወይም መወዛወዝ አብዛኛውን ጊዜ የ120 Ω መጨረሻ ተቃውሞ መጥፋትን ያመለክታል።',
    hintEn: 'Degraded amplitude or ringing often means a missing 120 Ω termination resistor.',
  },
  {
    id: 'o2_sensor',
    label: 'Oxygen Sensor (O2 B1S1)',
    spec: '0.1V (Lean) ↔ 0.9V (Rich) @ ~1 Hz',
    descEn: 'Upstream narrowband zirconia O2 sensor oscillates between 0.1V (lean) and 0.9V (rich) at operating temp.',
    descAm: 'የኦክስጅን ሴንሰር (O2) ከ0.1V (Lean) እስከ 0.9V (Rich) በመቀያየር የነዳጅ ድብልቅን ይቆጣጠራል።',
    faultDescEn: 'Fault injection shows a flat ~0.45V line: a cold/lazy sensor, open signal wire or biased reference.',
    faultDescAm: 'የስህተት ማስገባት በ~0.45V ጠፍጣፋ መስመር ያሳያል፤ ይህ የቀዘቀዘ/የዘገየ ሴንሰር፣ የተበጠሰ የምልክት ሽቦ ወይም የተዛባ ማጣቀሻ ሊሆን ይችላል።',
    hintEn: 'A flat line near 0.45V indicates a cold/lazy sensor or open signal wire.',
    hintAm: 'በ0.45V አጠገብ ያለ ጠፍጣፋ መስመር የቀዘቀዘ/የዘገየ ሴንሰር ወይም የተበጠሰ የምልክት ሽቦን ያመለክታል።',
  },
  {
    id: 'ignition_primary',
    label: 'Ignition Primary',
    spec: '12V Dwell → 300V Inductive Kick',
    descEn: 'Coil-on-plug primary current ramp (dwell) followed by a ~300V inductive spike at spark release.',
    descAm: 'የኢግኒሽን ኮይል ፕራይመሪ ክፍል ሲሞላ (Dwell) እና ብልጭታ ሲፈጠር ~300V ስፓይክ ያሳያል።',
    faultDescEn: 'Fault injection removes the dwell ramp and inductive kick, leaving a flat supply line with no coil switching.',
    faultDescAm: 'የስህተት ማስገባት የDwell መወጣጫውንና የኢንዳክቲቭ ስፓይኩን ያጠፋል፤ የኮይል መቀያየር የሌለበት ጠፍጣፋ የኃይል መስመር ይቀራል።',
    hintEn: 'No dwell ramp indicates a faulty ECM ignition driver or open primary winding.',
    hintAm: 'የDwell መወጣጫ አለመኖር የECM የኢግኒሽን ድራይቨር መበላሸት ወይም የፕራይመሪ ሽቦ መበጠስን ያመለክታል።',
  },
  {
    id: 'ignition_secondary',
    label: 'Ignition Secondary',
    spec: '10–15 kV Firing Line → 1.5 kV Burn',
    descEn: 'High-voltage firing spike (10–15 kV) followed by spark burn line (~1.5 kV) and coil oscillations.',
    descAm: 'ከፍተኛ የብልጭታ ቮልቴጅ (10–15 kV) እና የመቀጣጠል መስመር (Burn line) ያሳያል።',
    faultDescEn: 'Fault injection removes the firing line; a flat baseline indicates no secondary spark or an open coil secondary.',
    faultDescAm: 'የስህተት ማስገባት የብልጭታ መስመሩን ያጠፋል፤ ጠፍጣፋ መስመር ሁለተኛ ደረጃ ብልጭታ አለመኖሩን ወይም የኮይል ሁለተኛ ደረጃ መበጠሱን ያሳያል።',
    hintEn: 'Very high firing kV with short burn time indicates a worn spark plug gap or lean misfire.',
    hintAm: 'እጅግ ከፍተኛ የብልጭታ ቮልቴጅ ከአጭር የመቀጣጠል ጊዜ ጋር የስፓርክ ፕላግ ክፍተት መልበስ ወይም የLean ሚስፋየርን ያመለክታል።',
  },
  {
    id: 'alternator_ripple',
    label: 'Alternator Ripple',
    spec: '14.2V DC + <0.5V AC Ripple',
    descEn: 'Three-phase rectified alternator output; healthy diode bridge shows uniform, low-amplitude (<0.5V) ripple.',
    descAm: 'የአልተርኔተር ዳዮዶች ጤናማ ሲሆኑ አነስተኛ (<0.5V) እና ተመሳሳይ የAC ሪፕል ያሳያሉ።',
    faultDescEn: 'Fault injection introduces deep periodic dips (>1.0V), indicating an open or shorted rectifier diode.',
    faultDescAm: 'የስህተት ማስገባት ተደጋጋሚ ጥልቅ ውድቀቶችን (>1.0V) ያስገባል፤ ይህ የአልተርኔተር ዳዮድ መክፈት ወይም መቆራረጥን ያመለክታል።',
    hintEn: 'Large downward spikes (>1.0V) indicate an open or shorted rectifier diode.',
    hintAm: 'ትልቅ ወደታች የሚደረጉ ስፓይኮች (>1.0V) የማስተካከያ ዳዮድ መክፈት ወይም መቆራረጥን ያመለክታሉ።',
  },
];

function buildCkpCmpPath(engineActive: boolean, faultOpen: boolean): { ckp: string; cmp: string } {
  if (!engineActive || faultOpen) {
    return { ckp: 'M 0 110 L 400 110', cmp: 'M 0 155 L 400 155' };
  }
  let ckp = 'M 0 110';
  for (let i = 0; i < 16; i++) {
    const x = i * 25;
    if (i === 7 || i === 8) {
      ckp += ` L ${x + 25} 110`;
    } else {
      ckp += ` L ${x + 4} 110 L ${x + 6} 65 L ${x + 16} 65 L ${x + 18} 110 L ${x + 25} 110`;
    }
  }
  const cmp = 'M 0 155 L 150 155 L 154 125 L 200 125 L 204 155 L 400 155';
  return { ckp, cmp };
}

function buildInjectorPath(engineActive: boolean, faulty: boolean): string {
  if (!engineActive) return 'M 0 95 L 400 95';
  if (faulty) return 'M 0 95 L 110 95 L 114 150 L 180 150 L 184 95 L 400 95'; // missing inductive spike
  return 'M 0 95 L 110 95 L 114 150 L 180 150 L 184 22 L 196 95 L 400 95';
}

function buildCanPaths(faultOpen: boolean): { canH: string; canL: string } {
  let canH = 'M 0 100';
  let canL = 'M 0 100';
  const amp = faultOpen ? 10 : 28;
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

function buildO2Path(engineActive: boolean, faulty: boolean): string {
  if (!engineActive || faulty) return 'M 0 100 L 400 100'; // flat 0.45V bias
  let d = 'M 0 130';
  for (let x = 0; x <= 400; x += 20) {
    const y = 90 + Math.sin(x * 0.05) * 45;
    d += ` L ${x} ${y.toFixed(1)}`;
  }
  return d;
}

function buildIgnitionPrimaryPath(engineActive: boolean, faulty: boolean): string {
  if (!engineActive || faulty) return 'M 0 90 L 400 90';
  return 'M 0 90 L 90 90 L 120 145 L 145 145 L 148 20 L 160 85 L 175 90 L 400 90';
}

function buildIgnitionSecondaryPath(engineActive: boolean, faulty: boolean): string {
  if (!engineActive || faulty) return 'M 0 135 L 400 135';
  return 'M 0 135 L 110 135 L 115 25 L 122 105 L 190 108 L 200 135 L 210 125 L 220 135 L 400 135';
}

function buildAlternatorRipplePath(engineActive: boolean, faulty: boolean): string {
  if (!engineActive) return 'M 0 100 L 400 100';
  let d = 'M 0 95';
  for (let i = 0; i < 16; i++) {
    const x = i * 25;
    const drop = faulty && i % 3 === 0 ? 145 : 105;
    d += ` L ${x + 12} 85 L ${x + 25} ${drop}`;
  }
  return d;
}

export interface OscilloscopeWaveformPaths {
  ckpCmp: { ckp: string; cmp: string };
  injector: string;
  can: { canH: string; canL: string };
  o2: string;
  ignitionPrimary: string;
  ignitionSecondary: string;
  alternatorRipple: string;
}

/**
 * Build every simulated trace for normal or fault-injected operation.
 * All values are normalized SVG paths for the educational DSO graticule.
 */
export function buildOscilloscopeWaveformPaths(
  engineActive: boolean,
  faulty: boolean,
  activeFaultId: string | null = null,
): OscilloscopeWaveformPaths {
  return {
    ckpCmp: buildCkpCmpPath(engineActive, faulty || activeFaultId === 'ckp_open'),
    injector: buildInjectorPath(engineActive, faulty),
    can: buildCanPaths(faulty || activeFaultId === 'can_lost_comm'),
    o2: buildO2Path(engineActive, faulty),
    ignitionPrimary: buildIgnitionPrimaryPath(engineActive, faulty),
    ignitionSecondary: buildIgnitionSecondaryPath(engineActive, faulty),
    alternatorRipple: buildAlternatorRipplePath(engineActive, faulty),
  };
}

export function Oscilloscope({ activeFaultId = null, engineActive = true }: OscilloscopeProps) {
  const [channel, setChannel] = useState<OscilloscopeChannel>('ckp_cmp');
  const [msPerDiv, setMsPerDiv] = useState<number>(5);
  const [vPerDiv, setVPerDiv] = useState<number>(5);
  const [injectSignalFault, setInjectSignalFault] = useState<boolean>(false);

  const ckpFault = activeFaultId === 'ckp_open' || injectSignalFault;
  const canFault = activeFaultId === 'can_lost_comm' || injectSignalFault;

  const normalPaths = buildOscilloscopeWaveformPaths(engineActive, false);
  const faultyPaths = buildOscilloscopeWaveformPaths(engineActive, true, activeFaultId);

  const { ckp, cmp } = ckpFault ? faultyPaths.ckpCmp : normalPaths.ckpCmp;
  const injector = injectSignalFault ? faultyPaths.injector : normalPaths.injector;
  const { canH, canL } = canFault ? faultyPaths.can : normalPaths.can;
  const o2 = injectSignalFault ? faultyPaths.o2 : normalPaths.o2;
  const ignPrimary = injectSignalFault
    ? faultyPaths.ignitionPrimary
    : normalPaths.ignitionPrimary;
  const ignSecondary = injectSignalFault
    ? faultyPaths.ignitionSecondary
    : normalPaths.ignitionSecondary;
  const altRipple = injectSignalFault
    ? faultyPaths.alternatorRipple
    : normalPaths.alternatorRipple;

  const isFaultShown =
    channel === 'ckp_cmp' ? ckpFault : channel === 'can_bus' ? canFault : injectSignalFault;
  const activeMeta = OSCILLOSCOPE_CHANNELS.find((c) => c.id === channel)!;

  const referencePathSpecs: Array<{ d: string; stroke: string }> =
    channel === 'ckp_cmp'
      ? [
          { d: normalPaths.ckpCmp.ckp, stroke: '#22d3ee' },
          { d: normalPaths.ckpCmp.cmp, stroke: '#facc15' },
        ]
      : channel === 'injector'
        ? [{ d: normalPaths.injector, stroke: '#34d399' }]
        : channel === 'can_bus'
          ? [
              { d: normalPaths.can.canH, stroke: '#f87171' },
              { d: normalPaths.can.canL, stroke: '#60a5fa' },
            ]
          : channel === 'o2_sensor'
            ? [{ d: normalPaths.o2, stroke: '#a78bfa' }]
            : channel === 'ignition_primary'
              ? [{ d: normalPaths.ignitionPrimary, stroke: '#fb923c' }]
              : channel === 'ignition_secondary'
                ? [{ d: normalPaths.ignitionSecondary, stroke: '#f472b6' }]
                : [{ d: normalPaths.alternatorRipple, stroke: '#38bdf8' }];

  return (
    <div style={{ background: theme.panel, border: `1px solid ${theme.panelBorder}`, borderRadius: 12, padding: 16, color: theme.text }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 16 }}>Digital Storage Oscilloscope (DSO) — Simulated</h3>
          <p style={{ margin: '2px 0 0', fontSize: 12, color: theme.muted }}>{activeMeta.spec}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, flexWrap: 'wrap' }}>
          <button
            type="button"
            data-testid="oscilloscope-fault-toggle"
            aria-pressed={injectSignalFault}
            onClick={() => setInjectSignalFault((v) => !v)}
            style={{
              padding: '4px 10px',
              borderRadius: 6,
              border: `1px solid ${injectSignalFault ? '#ef4444' : theme.panelBorder}`,
              background: injectSignalFault ? '#450a0a' : theme.bg,
              color: injectSignalFault ? '#fca5a5' : theme.text,
              cursor: 'pointer',
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            {injectSignalFault ? 'Faulty Waveform' : 'Normal Waveform'}
          </button>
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
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
        {OSCILLOSCOPE_CHANNELS.map((ch) => (
          <button
            key={ch.id}
            type="button"
            onClick={() => setChannel(ch.id)}
            style={{
              padding: '6px 10px',
              borderRadius: 8,
              border: `1px solid ${channel === ch.id ? theme.accent : theme.panelBorder}`,
              background: channel === ch.id ? '#0e2923' : theme.bg,
              color: channel === ch.id ? theme.accent : theme.text,
              fontSize: 11,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {ch.label}
          </button>
        ))}
      </div>

      {/* Graticule & Waveform SVG */}
      <svg
        data-testid="oscilloscope-waveform"
        data-simulated="true"
        viewBox="0 0 400 180"
        role="img"
        aria-label={`Simulated oscilloscope ${activeMeta.label}`}
        style={{ width: '100%', height: 'auto', background: '#050b0e', borderRadius: 8, border: `1px solid ${theme.panelBorder}` }}
      >
        {[40, 80, 120, 160, 200, 240, 280, 320, 360].map((x) => (
          <line key={`vx-${x}`} x1={x} y1={0} x2={x} y2={180} stroke="#16262e" strokeWidth="1" />
        ))}
        {[30, 60, 90, 120, 150].map((y) => (
          <line key={`hy-${y}`} x1={0} y1={y} x2={400} y2={y} stroke="#16262e" strokeWidth="1" />
        ))}

        {isFaultShown &&
          referencePathSpecs.map((path, index) => (
            <path
              key={`normal-reference-${index}`}
              d={path.d}
              fill="none"
              stroke={path.stroke}
              strokeWidth="1.5"
              strokeDasharray="4 4"
              opacity={0.35}
            />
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
            <text x="8" y="16" fill="#34d399" fontSize="10" fontFamily="monospace">CH1: INJ 1 (50V spike)</text>
          </>
        )}

        {channel === 'can_bus' && (
          <>
            <path d={canH} fill="none" stroke="#f87171" strokeWidth="2" />
            <path d={canL} fill="none" stroke="#60a5fa" strokeWidth="2" />
            <text x="8" y="16" fill="#f87171" fontSize="10" fontFamily="monospace">CH1: CAN-H</text>
            <text x="95" y="16" fill="#60a5fa" fontSize="10" fontFamily="monospace">CH2: CAN-L</text>
          </>
        )}

        {channel === 'o2_sensor' && (
          <>
            <path d={o2} fill="none" stroke="#a78bfa" strokeWidth="2" />
            <text x="8" y="16" fill="#a78bfa" fontSize="10" fontFamily="monospace">CH1: O2 B1S1 (0.1–0.9V)</text>
          </>
        )}

        {channel === 'ignition_primary' && (
          <>
            <path d={ignPrimary} fill="none" stroke="#fb923c" strokeWidth="2" />
            <text x="8" y="16" fill="#fb923c" fontSize="10" fontFamily="monospace">CH1: IGN Primary (300V spike)</text>
          </>
        )}

        {channel === 'ignition_secondary' && (
          <>
            <path d={ignSecondary} fill="none" stroke="#f472b6" strokeWidth="2" />
            <text x="8" y="16" fill="#f472b6" fontSize="10" fontFamily="monospace">CH1: IGN Secondary (12kV)</text>
          </>
        )}

        {channel === 'alternator_ripple' && (
          <>
            <path d={altRipple} fill="none" stroke="#38bdf8" strokeWidth="2" />
            <text x="8" y="16" fill="#38bdf8" fontSize="10" fontFamily="monospace">CH1: Alt AC Ripple</text>
          </>
        )}

        <text x="392" y="16" textAnchor="end" fill="#64748b" fontSize="9" fontFamily="monospace">
          SIMULATED
        </text>
        <text x="392" y="172" textAnchor="end" fill="#64748b" fontSize="10" fontFamily="monospace">
          {msPerDiv}ms/div • {vPerDiv}V/div
        </text>
      </svg>

      {/* Bilingual Normal vs Faulty Comparison */}
      <div
        data-testid="waveform-comparison"
        style={{ marginTop: 10, padding: 10, borderRadius: 8, background: theme.bg, border: `1px solid ${theme.panelBorder}`, fontSize: 12 }}
      >
        <p style={{ margin: 0, color: theme.text }}>
          <strong>Normal reference:</strong> {activeMeta.descEn}
        </p>
        <p style={{ margin: '2px 0 0', color: '#67e8f9' }}>{activeMeta.descAm}</p>
        <p style={{ margin: '8px 0 0', color: '#fca5a5' }}>
          <strong>Faulty comparison:</strong> {activeMeta.faultDescEn}
        </p>
        <p style={{ margin: '2px 0 0', color: '#fca5a5' }}>{activeMeta.faultDescAm}</p>
        <p style={{ margin: '8px 0 0', color: isFaultShown ? '#fca5a5' : '#86efac', fontSize: 11 }}>
          Current trace: {isFaultShown ? 'faulty (solid); normal reference is dashed' : 'normal (solid)'}.
        </p>
        <p style={{ margin: '4px 0 0', color: '#fde68a', fontSize: 11 }}>
          Hint: {activeMeta.hintEn}
        </p>
        <p style={{ margin: '2px 0 0', color: '#fde68a', fontSize: 11 }}>
          ጠቃሚ ፍንጭ: {activeMeta.hintAm}
        </p>
      </div>
    </div>
  );
}

export default Oscilloscope;
