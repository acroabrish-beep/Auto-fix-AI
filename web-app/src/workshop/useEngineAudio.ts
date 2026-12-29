import React from 'react';

/**
 * Simulated engine audio for the AutoFix AI workshops.
 *
 * No engine recordings are bundled or streamed. Every sound is synthesised in
 * the browser with the Web Audio API from oscillators, filtered noise and a
 * starter-motor layer. Nothing here is a recording of a real vehicle and no
 * OEM sound asset is used. The audio is driven exclusively by the vehicle
 * workshop's own authoritative simulation state (key state, RPM, throttle and
 * simulated fault), with a separate timbre profile per vehicle.
 */

export type EngineKeyState = 'off' | 'ignition_on' | 'cranking' | 'running' | 'stalled';
export type EngineVehicleId = 'vitz' | 'corolla';

export interface EngineAudioProfile {
  id: EngineVehicleId;
  name: string;
  cylinders: number;
  idleRpm: number;
  redlineRpm: number;
  /** Educational pitch scaling factor exposed for tests and UI copy. */
  baseRatio: number;
  /** Throttle-dependent brightness/volume shift. */
  accelShift: number;
  /** Fade-out time constant (seconds) when returning to idle/shutdown. */
  idleDecay: number;
  revLimitFrequency: number;
  fuelCutFrequency: number;
  /** Number of combustion events per crankshaft revolution (cylinders / 2). */
  firingMultiplier: number;
  /** Starting pitch of the starter motor layer in Hz. */
  starterHz: number;
  /** Chug rate of the starter solenoid LFO in Hz. */
  starterLfoHz: number;
  /** Overall engine layer gain at idle. */
  idleGain: number;
  /** Additional engine gain at full throttle. */
  loadGain: number;
  /** Low-pass filter cutoff at idle (Hz). */
  filterBaseHz: number;
  /** Filter opening per simulated RPM (Hz per rpm). */
  filterRpmFactor: number;
  /** Exhaust noise mix relative to the engine layer. */
  noiseMix: number;
  /** Sub-octave layer level relative to the engine layer. */
  subMix: number;
  /** Character label shown in the audio controls. */
  character: string;
}

export const VITZ_AUDIO_PROFILE: EngineAudioProfile = {
  id: 'vitz',
  name: 'Toyota Vitz XP130 · 1NR-FE',
  cylinders: 3,
  idleRpm: 750,
  redlineRpm: 6000,
  baseRatio: 0.02,
  accelShift: 0.015,
  idleDecay: 0.005,
  revLimitFrequency: 550,
  fuelCutFrequency: 300,
  // A three-cylinder four-stroke fires 1.5 times per crank revolution, giving
  // a lighter, slightly off-beat thrum than the Corolla's four-cylinder.
  firingMultiplier: 1.5,
  starterHz: 96,
  starterLfoHz: 11,
  idleGain: 0.2,
  loadGain: 0.24,
  filterBaseHz: 300,
  filterRpmFactor: 0.15,
  noiseMix: 0.1,
  subMix: 0.2,
  character: '3-cylinder · lighter, off-beat thrum',
};

export const COROLLA_AUDIO_PROFILE: EngineAudioProfile = {
  id: 'corolla',
  name: 'Toyota Corolla E120 · 1ZZ-FE',
  cylinders: 4,
  idleRpm: 750,
  redlineRpm: 6000,
  baseRatio: 0.022,
  accelShift: 0.018,
  idleDecay: 0.004,
  revLimitFrequency: 520,
  fuelCutFrequency: 280,
  // A four-cylinder four-stroke fires 2 times per crank revolution, giving a
  // deeper, smoother note than the three-cylinder Vitz.
  firingMultiplier: 2,
  starterHz: 84,
  starterLfoHz: 9,
  idleGain: 0.22,
  loadGain: 0.26,
  filterBaseHz: 260,
  filterRpmFactor: 0.14,
  noiseMix: 0.13,
  subMix: 0.26,
  character: '4-cylinder · deeper, smoother note',
};

/** Backwards-compatible profile aliases. */
export const VITZ_PROFILE = VITZ_AUDIO_PROFILE;
export const COROLLA_PROFILE = COROLLA_AUDIO_PROFILE;

export interface EngineAudioInput {
  keyState: EngineKeyState;
  rpm: number;
  throttlePct: number;
  /** Active simulated fault adds roughness / warning feedback. */
  faultActive?: boolean;
  /** Misfire (e.g. simulated coil fault) adds an uneven lope. */
  misfire?: boolean;
}

export interface EngineAudioSnapshot {
  keyState: EngineKeyState;
  rpm: number;
  throttlePct: number;
  faultActive: boolean;
  misfire: boolean;
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Pure frequency model used by both the synthesiser and the tests.
 * engineFundamentalHz rises smoothly with RPM and throttle.
 */
export function computeEngineFundamentalHz(
  profile: EngineAudioProfile,
  rpm: number,
  throttlePct: number,
): number {
  const safeRpm = clampNumber(rpm, 0, profile.redlineRpm);
  if (safeRpm <= 0) return 0;
  const firing = (safeRpm / 60) * profile.firingMultiplier;
  // Fold the firing frequency up one octave for an audible engine note and
  // add a small throttle-driven pitch rise so acceleration is audible.
  const throttleBoost = 1 + profile.accelShift * (clampNumber(throttlePct, 0, 100) / 100) * 10;
  return Math.max(20, Math.min(profile.revLimitFrequency * 4, firing * 2 * throttleBoost));
}

/** Pure gain model: starter is separate, engine gain scales with load. */
export function computeTargetGains(
  profile: EngineAudioProfile,
  input: EngineAudioInput,
  enabled: boolean,
  muted: boolean,
  volume: number,
): {
  engine: number;
  starter: number;
  noise: number;
  master: number;
} {
  const master = enabled && !muted ? clampNumber(volume, 0, 1) * 0.75 : 0;
  const running = input.keyState === 'running' && input.rpm > 0;
  const cranking = input.keyState === 'cranking';
  const throttle = clampNumber(input.throttlePct, 0, 100) / 100;
  const engine = running ? profile.idleGain + profile.loadGain * throttle : 0;
  return {
    engine,
    starter: cranking ? 0.3 : 0,
    noise: running ? profile.noiseMix * (0.6 + throttle * 1.4) : cranking ? 0.05 : 0,
    master,
  };
}

type AudioContextCtor = typeof AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const candidate =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
  return typeof candidate === 'function' ? candidate : null;
}

export interface EngineAudioSynthOptions {
  /** Injectable for tests; defaults to the browser AudioContext. */
  createContext?: () => AudioContext | null;
}

/**
 * Layered Web Audio synthesiser. One instance owns at most one AudioContext and
 * one fixed set of continuous source nodes, so updating state never creates
 * duplicate loops. Oscillators start once on unlock() and are stopped in
 * dispose().
 */
export class EngineAudioSynth {
  private readonly profile: EngineAudioProfile;
  private readonly createContext: () => AudioContext | null;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private subOsc: OscillatorNode | null = null;
  private noise: AudioBufferSourceNode | null = null;
  private noiseGain: GainNode | null = null;
  private noiseFilter: BiquadFilterNode | null = null;
  private starterGain: GainNode | null = null;
  private starterOsc: OscillatorNode | null = null;
  private starterLfo: OscillatorNode | null = null;
  private starterLfoGain: GainNode | null = null;
  private warningTimer: ReturnType<typeof setInterval> | null = null;
  private enabled = true;
  private muted = false;
  private volume = 0.7;
  private disposed = false;
  private nodesRunning = false;
  private unlocked = false;
  private last: EngineAudioInput = {
    keyState: 'off',
    rpm: 0,
    throttlePct: 0,
    faultActive: false,
    misfire: false,
  };
  private previousKeyState: EngineKeyState = 'off';

  private readonly hasInjectedContextFactory: boolean;

  constructor(profile: EngineAudioProfile, options: EngineAudioSynthOptions = {}) {
    this.profile = profile;
    this.hasInjectedContextFactory = typeof options.createContext === 'function';
    this.createContext =
      options.createContext ??
      (() => {
        const Ctor = getAudioContextCtor();
        if (!Ctor) return null;
        try {
          return new Ctor();
        } catch {
          return null;
        }
      });
  }

  isSupported(): boolean {
    return Boolean(this.ctx) || this.hasInjectedContextFactory || getAudioContextCtor() !== null;
  }

  isUnlocked(): boolean {
    return this.unlocked && Boolean(this.ctx);
  }

  hasContext(): boolean {
    return this.ctx !== null;
  }

  /** Number of continuous source nodes created (diagnostics/tests). */
  getSourceCount(): number {
    return this.nodesRunning ? 5 : 0;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.applyMaster();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMaster();
  }

  setVolume(volume: number): void {
    this.volume = clampNumber(volume, 0, 1);
    this.applyMaster();
  }

  private ensureGraph(): AudioContext | null {
    if (this.disposed) return null;
    if (this.ctx) return this.ctx;
    const ctx = this.createContext();
    if (!ctx) return null;
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.master = master;

    const engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = this.profile.filterBaseHz;
    engineFilter.Q.value = 1.1;
    engineGain.connect(engineFilter);
    engineFilter.connect(master);
    this.engineGain = engineGain;
    this.engineFilter = engineFilter;

    const engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 40;
    const engineOscGain = ctx.createGain();
    engineOscGain.gain.value = 0.55;
    engineOsc.connect(engineOscGain);
    engineOscGain.connect(engineGain);
    this.engineOsc = engineOsc;

    const subOsc = ctx.createOscillator();
    subOsc.type = 'square';
    subOsc.frequency.value = 20;
    const subOscGain = ctx.createGain();
    subOscGain.gain.value = 0.32 * this.profile.subMix * 4;
    subOsc.connect(subOscGain);
    subOscGain.connect(engineGain);
    this.subOsc = subOsc;

    // Filtered exhaust noise loop (deterministic, no external samples).
    const buffer = ctx.createBuffer(1, Math.max(1, ctx.sampleRate), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 0x2f6e2b1;
    for (let index = 0; index < data.length; index += 1) {
      seed = (seed * 1664525 + 1013904223) | 0;
      data[index] = ((seed >>> 16) / 32768 - 1) * 0.5;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 180;
    noiseFilter.Q.value = 0.7;
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0;
    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(master);
    this.noise = noise;
    this.noiseFilter = noiseFilter;
    this.noiseGain = noiseGain;

    // Starter motor whine with a chug LFO.
    const starterGain = ctx.createGain();
    starterGain.gain.value = 0;
    starterGain.connect(master);
    const starterOsc = ctx.createOscillator();
    starterOsc.type = 'sawtooth';
    starterOsc.frequency.value = this.profile.starterHz;
    const starterOscGain = ctx.createGain();
    starterOscGain.gain.value = 0.18;
    starterOsc.connect(starterOscGain);
    starterOscGain.connect(starterGain);
    const starterLfo = ctx.createOscillator();
    starterLfo.type = 'square';
    starterLfo.frequency.value = this.profile.starterLfoHz;
    const starterLfoGain = ctx.createGain();
    starterLfoGain.gain.value = 0;
    starterLfo.connect(starterLfoGain);
    starterLfoGain.connect(starterGain.gain);
    this.starterGain = starterGain;
    this.starterOsc = starterOsc;
    this.starterLfo = starterLfo;
    this.starterLfoGain = starterLfoGain;

    try {
      engineOsc.start();
      subOsc.start();
      noise.start();
      starterOsc.start();
      starterLfo.start();
      this.nodesRunning = true;
    } catch {
      // A failed start leaves the synth silent rather than throwing.
    }
    return ctx;
  }

  /**
   * Must be called from an explicit user gesture (click / key press / touch).
   * Creates the audio graph lazily and resumes a suspended context.
   */
  unlock(): boolean {
    if (this.disposed) return false;
    const ctx = this.ensureGraph();
    if (!ctx) return false;
    this.unlocked = true;
    try {
      if (ctx.state === 'suspended') {
        void ctx.resume?.().catch(() => undefined);
      }
    } catch {
      // Ignore resume rejections from strict autoplay policies.
    }
    this.applyAll(true);
    this.syncWarningLoop();
    return true;
  }

  /** Short relay click for ignition switching. */
  playRelayClick(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || this.disposed) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(170, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.03);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.07);
    } catch {
      // Audio is a progressive enhancement.
    }
  }

  /** Short fuel-pump prime hum when ignition is switched on. */
  playIgnitionActivation(): void {
    this.playRelayClick();
    const ctx = this.ctx;
    if (!ctx || !this.master || this.disposed) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.linearRampToValueAtTime(280, now + 0.28);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.42);
    } catch {
      // Audio is a progressive enhancement.
    }
  }

  /** Short warning chime for a simulated fault / stall. */
  playWarningChime(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || this.disposed) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(740, now);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.045, now + 0.01);
      gain.gain.setValueAtTime(0.045, now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.27);
    } catch {
      // Audio is a progressive enhancement.
    }
  }

  private applyMaster(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const target =
      this.enabled && !this.muted ? clampNumber(this.volume, 0, 1) * 0.75 : 0;
    try {
      this.master.gain.setTargetAtTime(target, ctx.currentTime, 0.04);
    } catch {
      this.master.gain.value = target;
    }
  }

  private applyAll(immediate = false): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const when = ctx.currentTime;
    const target = computeTargetGains(
      this.profile,
      this.last,
      this.enabled,
      this.muted,
      this.volume,
    );
    const smooth = (param: AudioParam, value: number, tau = 0.05): void => {
      try {
        if (immediate) param.setValueAtTime(value, when);
        else param.setTargetAtTime(value, when, tau);
      } catch {
        param.value = value;
      }
    };
    if (this.master) smooth(this.master.gain, target.master, 0.04);
    if (this.engineGain) smooth(this.engineGain.gain, target.engine, 0.06);
    if (this.noiseGain) smooth(this.noiseGain.gain, target.noise, 0.07);
    if (this.starterGain) smooth(this.starterGain.gain, target.starter, 0.04);
    if (this.starterLfoGain) {
      smooth(this.starterLfoGain.gain, target.starter > 0 ? 0.11 : 0, 0.04);
    }

    const running = this.last.keyState === 'running' && this.last.rpm > 0;
    const cranking = this.last.keyState === 'cranking';
    const fundamental = computeEngineFundamentalHz(
      this.profile,
      this.last.rpm,
      this.last.throttlePct,
    );
    // When not running, let the tone fall toward zero so shutdown fades down.
    const baseHz = running ? fundamental : cranking ? 56 : 24;

    if (this.engineOsc) {
      const wobble =
        running && (this.last.misfire || this.last.faultActive)
          ? Math.sin(when * 52) * (this.last.misfire ? 6.5 : 2.5)
          : 0;
      smooth(this.engineOsc.frequency, Math.max(0, baseHz + wobble), 0.05);
      if (!running && !cranking) {
        try {
          this.engineOsc.frequency.setTargetAtTime(
            12,
            when,
            Math.max(0.03, this.profile.idleDecay * 20),
          );
        } catch {
          // Ignore.
        }
      }
    }
    if (this.subOsc) {
      smooth(this.subOsc.frequency, Math.max(8, baseHz * 0.5), 0.06);
    }
    if (this.engineFilter) {
      const rpm = running ? this.last.rpm : 0;
      const cutoff = running
        ? this.profile.filterBaseHz +
          rpm * this.profile.filterRpmFactor +
          this.last.throttlePct * 9 +
          (this.last.faultActive ? -40 : 0)
        : this.profile.filterBaseHz;
      smooth(this.engineFilter.frequency, Math.max(120, Math.min(5200, cutoff)), 0.08);
    }
    if (this.noiseFilter) {
      smooth(
        this.noiseFilter.frequency,
        150 + (running ? this.last.rpm * 0.06 + this.last.throttlePct * 2.5 : 0),
        0.08,
      );
    }
    if (this.starterOsc) {
      smooth(
        this.starterOsc.frequency,
        cranking ? this.profile.starterHz + this.last.rpm * 0.06 : this.profile.starterHz,
        0.05,
      );
    }
    if (this.starterLfo) {
      smooth(this.starterLfo.frequency, this.profile.starterLfoHz, 0.05);
    }
  }

  private syncWarningLoop(): void {
    const shouldWarn =
      !this.disposed &&
      this.enabled &&
      !this.muted &&
      this.last.faultActive &&
      (this.last.keyState === 'stalled' || this.last.keyState === 'running');
    if (shouldWarn && !this.warningTimer) {
      this.warningTimer = setInterval(() => {
        if (this.last.keyState === 'stalled' || this.last.faultActive) {
          this.playWarningChime();
        }
      }, 1700);
    } else if (!shouldWarn && this.warningTimer) {
      clearInterval(this.warningTimer);
      this.warningTimer = null;
    }
  }

  /**
   * Feed the latest authoritative simulation state. All updates are smoothed
   * with setTargetAtTime so there are no clicks or duplicated nodes.
   */
  update(input: EngineAudioInput): void {
    if (this.disposed) return;
    const previous = this.previousKeyState;
    this.last = {
      keyState: input.keyState,
      rpm: Number.isFinite(input.rpm) ? Math.max(0, input.rpm) : 0,
      throttlePct: clampNumber(input.throttlePct, 0, 100),
      faultActive: Boolean(input.faultActive),
      misfire: Boolean(input.misfire),
    };
    this.previousKeyState = input.keyState;

    if (!this.ctx) {
      // Nothing to update until the user has unlocked audio. Keep the warning
      // loop idle because no context exists yet.
      return;
    }

    this.applyAll(false);

    if (input.keyState !== previous) {
      if (input.keyState === 'ignition_on') {
        this.playIgnitionActivation();
      } else if (input.keyState === 'cranking') {
        this.playRelayClick();
      } else if (input.keyState === 'stalled') {
        this.playWarningChime();
      }
    }
    this.syncWarningLoop();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unlocked = false;
    if (this.warningTimer) {
      clearInterval(this.warningTimer);
      this.warningTimer = null;
    }
    const sources: Array<{ stop?: (when?: number) => void }> = [
      this.engineOsc ?? {},
      this.subOsc ?? {},
      this.noise ?? {},
      this.starterOsc ?? {},
      this.starterLfo ?? {},
    ];
    for (const source of sources) {
      try {
        source.stop?.();
      } catch {
        // Already stopped.
      }
    }
    try {
      this.master?.disconnect();
      this.engineGain?.disconnect();
      this.engineFilter?.disconnect();
      this.noiseGain?.disconnect();
      this.starterGain?.disconnect();
    } catch {
      // Ignore disconnect errors.
    }
    try {
      void this.ctx?.close().catch(() => undefined);
    } catch {
      // Ignore close errors during unmount.
    }
    this.ctx = null;
    this.master = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.noise = null;
    this.noiseGain = null;
    this.noiseFilter = null;
    this.starterGain = null;
    this.starterOsc = null;
    this.starterLfo = null;
    this.starterLfoGain = null;
    this.nodesRunning = false;
  }
}

export type EngineAudioStatus =
  | 'unsupported'
  | 'locked'
  | 'armed'
  | 'audible'
  | 'muted'
  | 'disabled';

export interface UseEngineAudioResult {
  isMuted: boolean;
  setMuted: (muted: boolean) => void;
  toggleMuted: () => void;
  audioEnabled: boolean;
  setAudioEnabled: (enabled: boolean) => void;
  volume: number;
  setVolume: (volume: number) => void;
  unlock: () => void;
  isUnlocked: boolean;
  isSupported: boolean;
  status: EngineAudioStatus;
  profile: EngineAudioProfile;
  /** True when the synth should currently be producing engine/starter sound. */
  isPlaying: boolean;
}

export interface UseEngineAudioOptions {
  initialVolume?: number;
  initialEnabled?: boolean;
  initialMuted?: boolean;
  /** Attach first-gesture unlock listeners (defaults to true). */
  autoUnlock?: boolean;
  /** Injectable context factory for unit tests. */
  createContext?: () => AudioContext | null;
}

/**
 * Bind one engine audio synthesiser to a vehicle's authoritative simulation
 * state. The synth is created once per hook/vehicle and disposed on unmount, so
 * switching state or unmounting the workshop can never leave a loop running.
 */
export function useEngineAudio(
  profile: EngineAudioProfile,
  input: EngineAudioInput,
  options: UseEngineAudioOptions = {},
): UseEngineAudioResult {
  const {
    initialVolume = 0.7,
    initialEnabled = true,
    initialMuted = false,
    autoUnlock = true,
  } = options;
  const [audioEnabled, setAudioEnabledState] = React.useState(initialEnabled);
  const [isMuted, setMutedState] = React.useState(initialMuted);
  const [volume, setVolumeState] = React.useState(clampNumber(initialVolume, 0, 1));
  const [isUnlocked, setIsUnlocked] = React.useState(false);
  const synthRef = React.useRef<EngineAudioSynth | null>(null);
  const inputRef = React.useRef(input);
  inputRef.current = input;

  if (!synthRef.current) {
    synthRef.current = new EngineAudioSynth(profile, {
      createContext: options.createContext,
    });
  }

  const synth = synthRef.current;
  const isSupported = React.useMemo(() => {
    if (options.createContext) return true;
    return getAudioContextCtor() !== null;
  }, [options.createContext]);

  // Re-sync configuration when the profile or initial options change.
  React.useEffect(() => {
    synth.setMuted(initialMuted);
    setMutedState(initialMuted);
  }, [initialMuted, synth]);

  React.useEffect(() => {
    setAudioEnabledState(initialEnabled);
  }, [initialEnabled]);

  // Dispose exactly once on unmount or profile replacement.
  React.useEffect(() => {
    return () => {
      synth.dispose();
    };
  }, [synth]);

  const unlock = React.useCallback(() => {
    const ok = synth.unlock();
    setIsUnlocked(ok && synth.isUnlocked());
    return ok;
  }, [synth]);

  // Explicit first user gesture unlocks audio (autoplay policy compliance).
  React.useEffect(() => {
    if (!autoUnlock || typeof window === 'undefined') return;
    const onGesture = (): void => {
      if (!synth.hasContext() || !synth.isUnlocked()) {
        const ok = synth.unlock();
        if (ok && synth.isUnlocked()) setIsUnlocked(true);
      }
    };
    window.addEventListener('pointerdown', onGesture);
    window.addEventListener('keydown', onGesture);
    window.addEventListener('touchstart', onGesture);
    return () => {
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
      window.removeEventListener('touchstart', onGesture);
    };
  }, [autoUnlock, synth]);

  // Apply enable/mute/volume changes immediately.
  React.useEffect(() => {
    synth.setEnabled(audioEnabled);
    if (audioEnabled) {
      synth.update(inputRef.current);
    }
  }, [audioEnabled, synth]);

  React.useEffect(() => {
    synth.setMuted(isMuted);
  }, [isMuted, synth]);

  React.useEffect(() => {
    synth.setVolume(volume);
  }, [volume, synth]);

  // Drive the synth from the authoritative simulation state.
  React.useEffect(() => {
    synth.update({
      keyState: input.keyState,
      rpm: input.rpm,
      throttlePct: input.throttlePct,
      faultActive: input.faultActive,
      misfire: input.misfire,
    });
  }, [
    input.keyState,
    input.rpm,
    input.throttlePct,
    input.faultActive,
    input.misfire,
    synth,
  ]);

  const setAudioEnabled = React.useCallback(
    (enabled: boolean) => {
      setAudioEnabledState(enabled);
      if (enabled) {
        // Enabling from a button click is itself a user gesture.
        synth.setEnabled(true);
        const ok = synth.unlock();
        if (ok && synth.isUnlocked()) setIsUnlocked(true);
      } else {
        synth.setEnabled(false);
      }
    },
    [synth],
  );

  const setMuted = React.useCallback(
    (muted: boolean) => {
      setMutedState(muted);
      synth.setMuted(muted);
    },
    [synth],
  );

  const toggleMuted = React.useCallback(() => {
    setMutedState((previous) => {
      const next = !previous;
      synth.setMuted(next);
      return next;
    });
  }, [synth]);

  const setVolume = React.useCallback(
    (nextVolume: number) => {
      const clamped = clampNumber(nextVolume, 0, 1);
      setVolumeState(clamped);
      synth.setVolume(clamped);
    },
    [synth],
  );

  const playingState =
    input.keyState === 'running' || input.keyState === 'cranking' || input.keyState === 'stalled';
  const status: EngineAudioStatus = !isSupported
    ? 'unsupported'
    : !audioEnabled
      ? 'disabled'
      : isMuted
        ? 'muted'
        : !isUnlocked
          ? 'locked'
          : playingState
            ? 'audible'
            : 'armed';

  return {
    isMuted,
    setMuted,
    toggleMuted,
    audioEnabled,
    setAudioEnabled,
    volume,
    setVolume,
    unlock,
    isUnlocked,
    isSupported,
    status,
    profile,
    isPlaying: audioEnabled && !isMuted && isUnlocked,
  };
}

/** Pre-configured hooks for each vehicle. */
export function useVitzAudio(
  input: EngineAudioInput,
  options?: UseEngineAudioOptions,
): UseEngineAudioResult {
  return useEngineAudio(VITZ_AUDIO_PROFILE, input, options);
}

export function useCorollaAudio(
  input: EngineAudioInput,
  options?: UseEngineAudioOptions,
): UseEngineAudioResult {
  return useEngineAudio(COROLLA_AUDIO_PROFILE, input, options);
}

export function getEngineProfile(vehicle: EngineVehicleId): EngineAudioProfile {
  return vehicle === 'vitz' ? VITZ_AUDIO_PROFILE : COROLLA_AUDIO_PROFILE;
}

/** Kept for backwards compatibility with earlier workshop code/tests. */
export function useSimpleEngineSound(input: {
  keyState: string;
  rpm: number;
  throttlePct: number;
}): { isPlaying: boolean; rpm: number } {
  const mapped: EngineKeyState =
    input.keyState === 'ignition_on' || input.keyState === 'acc'
      ? 'ignition_on'
      : input.keyState === 'cranking' ||
          input.keyState === 'running' ||
          input.keyState === 'stalled' ||
          input.keyState === 'off'
        ? (input.keyState as EngineKeyState)
        : 'off';
  const isPlaying = mapped === 'running' && input.rpm > 0;
  return { isPlaying, rpm: mapped === 'running' ? input.rpm : 0 };
}

/** Initialize an AudioContext on explicit user interaction. */
export function initAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = getAudioContextCtor();
  if (!Ctor) return null;
  try {
    const existing = (window as unknown as { __autoFixAudioContext?: AudioContext })
      .__autoFixAudioContext;
    if (existing) {
      if (existing.state === 'suspended') void existing.resume().catch(() => undefined);
      return existing;
    }
    const audioContext = new Ctor();
    (window as unknown as { __autoFixAudioContext?: AudioContext }).__autoFixAudioContext =
      audioContext;
    return audioContext;
  } catch {
    return null;
  }
}

/** Engine sound state for UI display. */
export interface EngineSoundState {
  isPlaying: boolean;
  isMuted: boolean;
  rpm: number;
  throttlePct: number;
  vehicle: EngineVehicleId;
}

/** Engine sound control UI handlers. */
export interface EngineSoundUIHandlers {
  toggleMute: () => void;
  setVolume: (volume: number) => void;
  setVehicle: (vehicle: EngineVehicleId) => void;
}

/** Engine sound parameters for UI display. */
export interface EngineSoundParams {
  rpm: number;
  throttlePct: number;
  engineState: EngineKeyState;
  vehicle: EngineVehicleId;
}

/** Legacy parameter shape retained for callers of the earlier hook draft. */
export interface EngineAudioParams {
  engineOn: boolean;
  rpm: number;
  throttlePct: number;
  isCranking: boolean;
  isRunning: boolean;
  isStarting: boolean;
}
