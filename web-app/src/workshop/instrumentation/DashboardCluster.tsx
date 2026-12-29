import React from 'react';
import type { DashboardState } from './dashboardModel';

/**
 * Stable instrument cluster UI. The panel itself never moves; only the SVG
 * needle groups, warning-lamp fills and numeric readings change with state.
 */

interface DashboardClusterProps {
  state: DashboardState;
  /** Test id prefix so an overlay strip and a full panel can coexist. */
  testIdPrefix?: string;
  variant?: 'full' | 'strip';
  /** Extra compact caption shown under the header when relevant. */
  notice?: string;
}

function polar(cx: number, cy: number, radius: number, angleDeg: number): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + radius * Math.sin(rad), y: cy - radius * Math.cos(rad) };
}

function arcPath(
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number,
): string {
  const start = polar(cx, cy, radius, startAngle);
  const end = polar(cx, cy, radius, endAngle);
  const largeArc = Math.abs(endAngle - startAngle) > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

const Tachometer: React.FC<{
  state: DashboardState;
  size?: number;
  testIdPrefix: string;
  compact?: boolean;
}> = ({ state, size = 204, testIdPrefix, compact = false }) => {
  const cx = 102;
  const cy = 102;
  const r = 82;
  const maxRpm = 8000;
  const majorStep = 1000;
  const ticks: Array<{ angle: number; major: boolean; red: boolean; label: string | null }> = [];
  for (let rpm = 0; rpm <= maxRpm; rpm += 500) {
    const ratio = rpm / maxRpm;
    const angle = -120 + ratio * 240;
    const major = rpm % majorStep === 0;
    ticks.push({
      angle,
      major,
      red: rpm >= 6000,
      label: major ? String(rpm / 1000) : null,
    });
  }
  return (
    <svg
      viewBox="0 0 204 204"
      width={size}
      height={size}
      role="img"
      aria-label={`Tachometer ${state.rpmText}`}
      className="shrink-0"
      data-testid={`${testIdPrefix}-tachometer`}
    >
      <defs>
        <radialGradient id={`${testIdPrefix}-tach-bg`} cx="50%" cy="42%" r="65%">
          <stop offset="0%" stopColor="#101b2b" />
          <stop offset="100%" stopColor="#04080f" />
        </radialGradient>
      </defs>
      <circle cx={cx} cy={cy} r={98} fill={`url(#${testIdPrefix}-tach-bg)`} stroke="#1e293b" strokeWidth="2" />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#1e293b" strokeWidth="1" />
      {/* Redline arc */}
      <path
        d={arcPath(cx, cy, r - 1, -120 + (6000 / maxRpm) * 240, 120)}
        fill="none"
        stroke="#f43f5e"
        strokeWidth="5"
        strokeLinecap="round"
        opacity="0.75"
      />
      {ticks.map((tick, index) => {
        const outer = polar(cx, cy, r - 4, tick.angle);
        const inner = polar(cx, cy, r - (tick.major ? 15 : 9), tick.angle);
        const labelPos = polar(cx, cy, r - (tick.major ? 27 : 22), tick.angle);
        return (
          <g key={index}>
            <line
              x1={outer.x}
              y1={outer.y}
              x2={inner.x}
              y2={inner.y}
              stroke={tick.red ? '#fb7185' : tick.major ? '#e2e8f0' : '#64748b'}
              strokeWidth={tick.major ? 2.2 : 1}
            />
            {tick.label && (
              <text
                x={labelPos.x}
                y={labelPos.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize="11"
                fontWeight="700"
                fill={tick.red ? '#fda4af' : '#cbd5e1'}
              >
                {tick.label}
              </text>
            )}
          </g>
        );
      })}
      <text x={cx} y={cy + 6} textAnchor="middle" fontSize="9" fontWeight="700" fill="#64748b">
        x1000 r/min
      </text>
      {/* Only this needle group animates. */}
      <g
        data-testid={`${testIdPrefix}-tach-needle`}
        transform={`rotate(${state.tachAngle.toFixed(1)} ${cx} ${cy})`}
        style={{ transition: 'transform 140ms linear' }}
      >
        <line x1={cx} y1={cy + 10} x2={cx} y2={cy - r + 12} stroke="#22d3ee" strokeWidth="3" strokeLinecap="round" />
        <line x1={cx} y1={cy} x2={cx} y2={cy + 14} stroke="#0e7490" strokeWidth="3" strokeLinecap="round" />
      </g>
      <circle cx={cx} cy={cy} r="9" fill="#0b1220" stroke="#22d3ee" strokeWidth="2" />
      {!compact && (
        <>
          <text
            x={cx}
            y={cy + 66}
            textAnchor="middle"
            fontSize="15"
            fontWeight="800"
            fill={state.rpm >= 6000 ? '#fb7185' : '#e2e8f0'}
            data-testid={`${testIdPrefix}-rpm`}
          >
            {state.rpmText}
          </text>
          <text x={cx} y={cy + 82} textAnchor="middle" fontSize="8" fontWeight="700" fill="#64748b">
            {state.engineStateLabel === 'STALLED' ? 'STALLED / NO START' : state.engineStateLabel}
          </text>
        </>
      )}
    </svg>
  );
};

const MiniGauge: React.FC<{
  label: string;
  valueText: string;
  angle: number;
  tone: string;
  testId: string;
  alert?: boolean;
}> = ({ label, valueText, angle, tone, testId, alert = false }) => {
  const cx = 48;
  const cy = 44;
  const r = 34;
  return (
    <div className="rounded-xl border border-white/10 bg-slate-950/70 px-2 pb-1.5 pt-1.5">
      <div className="text-[8px] font-bold uppercase tracking-widest text-slate-400">{label}</div>
      <svg viewBox="0 0 96 76" className="mx-auto h-[62px] w-full max-w-[104px]" role="img" aria-label={`${label} ${valueText}`}>
        <path d={arcPath(cx, cy, r, -120, 120)} fill="none" stroke="#1e293b" strokeWidth="6" strokeLinecap="round" />
        <path
          d={arcPath(cx, cy, r, -120, -120 + Math.max(0, Math.min(1, (angle + 120) / 240)) * 240)}
          fill="none"
          stroke={alert ? '#fb7185' : tone}
          strokeWidth="6"
          strokeLinecap="round"
        />
        <g transform={`rotate(${angle.toFixed(1)} ${cx} ${cy})`} style={{ transition: 'transform 140ms linear' }}>
          <line x1={cx} y1={cy + 5} x2={cx} y2={cy - r + 9} stroke={alert ? '#fda4af' : '#e2e8f0'} strokeWidth="2" strokeLinecap="round" />
        </g>
        <circle cx={cx} cy={cy} r="4.5" fill="#0b1220" stroke={tone} strokeWidth="1.5" />
      </svg>
      <div
        data-testid={testId}
        className={`-mt-1 text-center font-mono text-[11px] font-bold tabular-nums ${
          alert ? 'text-rose-300' : 'text-slate-100'
        }`}
      >
        {valueText}
      </div>
    </div>
  );
};

const WarningLamp: React.FC<{
  label: string;
  glyph: string;
  active: boolean;
  testId: string;
  tone: 'red' | 'amber';
}> = ({ label, glyph, active, testId, tone }) => {
  const lit = tone === 'red' ? 'border-rose-400/80 bg-rose-500/25 text-rose-100 shadow-[0_0_12px_rgba(244,63,94,0.35)]' : 'border-amber-400/80 bg-amber-400/25 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.35)]';
  return (
    <div
      data-testid={testId}
      data-active={active ? 'true' : 'false'}
      className={`flex min-w-[58px] flex-1 flex-col items-center gap-0.5 rounded-lg border px-1.5 py-1 text-center transition ${
        active ? lit : 'border-white/10 bg-slate-950/70 text-slate-500'
      }`}
      title={active ? `${label} warning lamp ON` : `${label} warning lamp off`}
    >
      <span className="text-[11px] font-black leading-none">{glyph}</span>
      <span className="text-[7px] font-bold uppercase tracking-wider">{label}</span>
    </div>
  );
};

export const DashboardCluster: React.FC<DashboardClusterProps> = ({
  state,
  testIdPrefix = 'dashboard',
  variant = 'full',
  notice,
}) => {
  const lamps = state.warningLights;
  const warningCount = Object.values(lamps).filter(Boolean).length;

  if (variant === 'strip') {
    return (
      <div
        data-testid={`${testIdPrefix}-strip`}
        data-vehicle={state.vehicleId}
        data-key-state={state.keyState}
        className="pointer-events-auto flex max-w-full flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-[#060d17]/90 px-2.5 py-2 text-slate-100 shadow-lg backdrop-blur"
      >
        <div className="flex items-center gap-2">
          <Tachometer state={state} size={78} testIdPrefix={testIdPrefix} compact />
          <div className="min-w-[104px]">
            <div
              className="text-[8px] font-bold uppercase tracking-widest text-cyan-300"
              data-testid={`${testIdPrefix}-state-label`}
            >
              {state.engineStateLabel}
            </div>
            <div
              className="font-mono text-sm font-bold tabular-nums text-cyan-100"
              data-testid={`${testIdPrefix}-rpm`}
            >
              {state.rpmText}
            </div>
            <div className="mt-0.5 text-[9px] font-semibold text-slate-200" data-testid={`${testIdPrefix}-state`}>
              {state.ignitionOn ? 'Ignition ON' : 'Ignition OFF'}
              {state.starterEngaged ? ' · Starter' : ''}
            </div>
            <div className="mt-0.5 text-[8px] text-slate-400">
              {state.vehicleId === 'vitz' ? 'Vitz XP130' : 'Corolla E120'} · SIMULATED
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[8px] font-mono text-slate-300">
              <span data-testid={`${testIdPrefix}-coolant`}>{state.coolantText}</span>
              <span>·</span>
              <span data-testid={`${testIdPrefix}-battery`}>{state.batteryText}</span>
              <span>·</span>
              <span data-testid={`${testIdPrefix}-oil`}>{state.oilPressureText}</span>
            </div>
          </div>
        </div>
        <div className="flex min-w-[190px] flex-1 flex-col gap-1">
          <div className="flex items-center gap-1">
            <WarningLamp label="Battery" glyph="BAT" active={lamps.battery} testId={`${testIdPrefix}-lamp-battery`} tone="red" />
            <WarningLamp label="Oil" glyph="OIL" active={lamps.oil} testId={`${testIdPrefix}-lamp-oil`} tone="red" />
            <WarningLamp label="Check" glyph="CHK" active={lamps.checkEngine} testId={`${testIdPrefix}-lamp-check`} tone="amber" />
            <WarningLamp label="Temp" glyph="TMP" active={lamps.coolantTemp} testId={`${testIdPrefix}-lamp-temp`} tone="red" />
          </div>
          <div className="flex items-center justify-between gap-2 text-[8px] text-slate-500">
            <span>Fuel {state.fuelText}</span>
            <span>{warningCount === 0 ? 'No warning lamps' : `${warningCount} lamp${warningCount > 1 ? 's' : ''} on`}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid={`${testIdPrefix}-cluster`}
      data-vehicle={state.vehicleId}
      data-key-state={state.keyState}
      data-tone={state.tone}
      className="rounded-2xl border border-white/10 bg-[#050b13] p-3 text-slate-100"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500">
            Instrument cluster · stable UI panel
          </div>
          <div className="text-xs font-bold text-white">
            {state.vehicleId === 'vitz' ? 'Toyota Vitz XP130' : 'Toyota Corolla E120'}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <span className="rounded border border-amber-400/40 bg-amber-400/10 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-widest text-amber-200">
            Simulated instruments
          </span>
          <span
            data-testid={`${testIdPrefix}-state-label`}
            className="rounded border border-cyan-400/40 bg-cyan-400/10 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-widest text-cyan-100"
          >
            {state.engineStateLabel}
          </span>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2">
        <Tachometer state={state} size={148} testIdPrefix={testIdPrefix} />
        <div className="grid grid-cols-2 gap-1.5">
          <MiniGauge
            label="Coolant"
            valueText={state.coolantText}
            angle={state.coolantAngle}
            tone="#38bdf8"
            testId={`${testIdPrefix}-coolant`}
            alert={lamps.coolantTemp}
          />
          <MiniGauge
            label="Battery"
            valueText={state.batteryText}
            angle={state.batteryAngle}
            tone="#a78bfa"
            testId={`${testIdPrefix}-battery`}
            alert={lamps.battery}
          />
          <MiniGauge
            label="Oil pressure"
            valueText={state.oilPressureText}
            angle={state.oilAngle}
            tone="#fbbf24"
            testId={`${testIdPrefix}-oil`}
            alert={lamps.oil}
          />
          <MiniGauge
            label="Fuel (sim)"
            valueText={state.fuelText}
            angle={state.fuelAngle}
            tone="#34d399"
            testId={`${testIdPrefix}-fuel`}
          />
        </div>
      </div>

      <div className="mt-2 flex items-center gap-1" aria-label="Warning lamps">
        <WarningLamp label="Battery" glyph="BAT" active={lamps.battery} testId={`${testIdPrefix}-lamp-battery`} tone="red" />
        <WarningLamp label="Oil" glyph="OIL" active={lamps.oil} testId={`${testIdPrefix}-lamp-oil`} tone="red" />
        <WarningLamp label="Check engine" glyph="CHK" active={lamps.checkEngine} testId={`${testIdPrefix}-lamp-check`} tone="amber" />
        <WarningLamp label="Coolant temp" glyph="TMP" active={lamps.coolantTemp} testId={`${testIdPrefix}-lamp-temp`} tone="red" />
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[9px]">
        <span
          data-testid={`${testIdPrefix}-ignition`}
          className={`rounded-md border px-1.5 py-0.5 font-semibold ${
            state.ignitionOn
              ? 'border-cyan-400/40 bg-cyan-400/10 text-cyan-100'
              : 'border-white/10 bg-slate-950/70 text-slate-500'
          }`}
        >
          Ignition {state.ignitionOn ? 'ON' : 'OFF'}
        </span>
        <span
          data-testid={`${testIdPrefix}-starter`}
          className={`rounded-md border px-1.5 py-0.5 font-semibold ${
            state.starterEngaged
              ? 'border-amber-400/50 bg-amber-400/15 text-amber-100'
              : 'border-white/10 bg-slate-950/70 text-slate-500'
          }`}
        >
          Starter {state.starterEngaged ? 'ENGAGED' : 'off'}
        </span>
        <span className="rounded-md border border-white/10 bg-slate-950/70 px-1.5 py-0.5 font-semibold text-slate-300">
          Throttle {state.throttlePct.toFixed(0)}%
        </span>
        <span className="rounded-md border border-white/10 bg-slate-950/70 px-1.5 py-0.5 font-semibold text-slate-300">
          {state.bulbCheckActive ? 'Lamp self-check active' : warningCount === 0 ? 'No warning lamps' : `${warningCount} warning lamp${warningCount > 1 ? 's' : ''}`}
        </span>
      </div>
      {state.faultLabel && (
        <div
          data-testid={`${testIdPrefix}-fault`}
          className="mt-2 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2 py-1 text-[9px] leading-relaxed text-amber-100"
        >
          Simulated condition: {state.faultLabel}
        </div>
      )}
      {notice && <p className="mt-2 text-[9px] leading-relaxed text-slate-500">{notice}</p>}
    </div>
  );
};
