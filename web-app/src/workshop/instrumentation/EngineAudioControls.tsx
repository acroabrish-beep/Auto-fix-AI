import React from 'react';
import type { UseEngineAudioResult } from '../useEngineAudio';

interface EngineAudioControlsProps {
  audio: UseEngineAudioResult;
  /** Current simulated RPM shown next to the sound control. */
  rpm: number;
  keyStateLabel: string;
  testIdPrefix?: string;
  compact?: boolean;
}

const STATUS_LABELS: Record<UseEngineAudioResult['status'], string> = {
  unsupported: 'Web Audio unavailable in this browser',
  locked: 'Locked — click or press any key to arm audio',
  armed: 'Armed — waiting for engine start',
  audible: 'Simulated engine audio active',
  muted: 'Muted',
  disabled: 'Audio off',
};

/**
 * Shared sound-control panel for both vehicles. Clearly identifies the sound as
 * a layered Web Audio simulation, exposes volume and mute/unmute, and reminds
 * the learner that the browser only allows audio after a user gesture.
 */
export const EngineAudioControls: React.FC<EngineAudioControlsProps> = ({
  audio,
  rpm,
  keyStateLabel,
  testIdPrefix = 'engine-audio',
  compact = false,
}) => {
  const { audioEnabled, isMuted, volume, status, profile } = audio;
  const percent = Math.round(volume * 100);
  return (
    <div
      data-testid={`${testIdPrefix}-controls`}
      data-status={status}
      className={`rounded-xl border border-white/10 bg-slate-950/70 text-slate-100 ${
        compact ? 'p-2' : 'p-3'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
            Engine sound
          </span>
          <span className="rounded border border-amber-400/40 bg-amber-400/10 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-widest text-amber-200">
            Simulated audio · Web Audio
          </span>
        </div>
        <span
          data-testid={`${testIdPrefix}-status`}
          className="text-[9px] font-semibold text-slate-300"
        >
          {STATUS_LABELS[status]}
        </span>
      </div>

      {compact ? (
        <p className="mt-1 truncate text-[9px] leading-relaxed text-slate-500">
          {profile.name} · {profile.character}
        </p>
      ) : (
        <p className="mt-1 text-[9px] leading-relaxed text-slate-500">
          {profile.name} · {profile.character}. Layered oscillator / filtered-noise synthesis
          generated in the browser — no real engine recording is played.
        </p>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => audio.setAudioEnabled(!audioEnabled)}
          aria-pressed={audioEnabled}
          className={`rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
            audioEnabled
              ? 'border-emerald-400/50 bg-emerald-400/15 text-emerald-100 hover:bg-emerald-400/25'
              : 'border-white/10 bg-slate-950/70 text-slate-300 hover:bg-white/10'
          }`}
        >
          {audioEnabled ? 'Audio enabled' : 'Audio off — enable'}
        </button>
        <button
          type="button"
          onClick={() => audio.setMuted(!isMuted)}
          aria-pressed={isMuted}
          aria-label={isMuted ? 'Unmute engine audio' : 'Mute engine audio'}
          disabled={!audioEnabled}
          className={`rounded-md border px-2 py-1 text-[10px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
            isMuted
              ? 'border-rose-400/50 bg-rose-500/15 text-rose-100 hover:bg-rose-500/25'
              : 'border-white/10 bg-slate-950/70 text-slate-300 hover:bg-white/10'
          }`}
        >
          {isMuted ? 'Unmute' : 'Mute'}
        </button>
        {!audio.isUnlocked && audioEnabled && status !== 'unsupported' && (
          <button
            type="button"
            onClick={() => audio.unlock()}
            className="rounded-md border border-cyan-400/50 bg-cyan-400/15 px-2 py-1 text-[10px] font-semibold text-cyan-100 hover:bg-cyan-400/25"
          >
            Arm audio
          </button>
        )}
      </div>

      <label className="mt-2 block text-[9px] font-bold uppercase tracking-wider text-slate-400">
        Volume <span className="font-mono text-slate-200">{percent}%</span>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={percent}
          aria-label="Engine volume"
          data-testid={`${testIdPrefix}-volume`}
          onChange={(event) => audio.setVolume(Number(event.target.value) / 100)}
          className="mt-1 w-full accent-cyan-400"
        />
      </label>

      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[9px] text-slate-400">
        <span data-testid={`${testIdPrefix}-sync`}>
          {keyStateLabel} · {Math.round(rpm)} rpm
        </span>
        <span>{audioEnabled && !isMuted ? (audio.isUnlocked ? 'unlocked' : 'waiting for gesture') : 'silent'}</span>
      </div>
    </div>
  );
};
