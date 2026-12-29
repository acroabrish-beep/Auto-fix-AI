import { describe, expect, it, vi } from 'vitest';
import {
  COROLLA_AUDIO_PROFILE,
  EngineAudioSynth,
  VITZ_AUDIO_PROFILE,
  computeEngineFundamentalHz,
  computeTargetGains,
  getEngineProfile,
} from './useEngineAudio';

interface FakeParamCall {
  method: string;
  value: number;
  time?: number;
  tau?: number;
}

interface FakeParam {
  value: number;
  calls: FakeParamCall[];
  setValueAtTime: (value: number, time: number) => void;
  setTargetAtTime: (value: number, time: number, tau: number) => void;
  linearRampToValueAtTime: (value: number, time: number) => void;
  exponentialRampToValueAtTime: (value: number, time: number) => void;
}

function createFakeParam(initial: number): FakeParam {
  const param: FakeParam = {
    value: initial,
    calls: [],
    setValueAtTime(value, time) {
      this.calls.push({ method: 'setValueAtTime', value, time });
      this.value = value;
    },
    setTargetAtTime(value, time, tau) {
      this.calls.push({ method: 'setTargetAtTime', value, time, tau });
      this.value = value;
    },
    linearRampToValueAtTime(value, time) {
      this.calls.push({ method: 'linearRampToValueAtTime', value, time });
      this.value = value;
    },
    exponentialRampToValueAtTime(value, time) {
      this.calls.push({ method: 'exponentialRampToValueAtTime', value, time });
      this.value = value;
    },
  };
  return param;
}

interface FakeGain {
  gain: FakeParam;
  connects: number;
  disconnected: boolean;
}

interface FakeOscillator {
  type: string;
  frequency: FakeParam;
  starts: number;
  stops: number;
  connects: number;
}

interface FakeFilter {
  type: string;
  frequency: FakeParam;
  Q: FakeParam;
  connects: number;
}

interface FakeBufferSource {
  buffer: unknown;
  loop: boolean;
  starts: number;
  stops: number;
  connects: number;
}

interface FakeGainNode {
  gain: FakeParam;
  connect: () => void;
  disconnect: () => void;
}

interface FakeOscillatorNode {
  type: string;
  frequency: FakeParam;
  connect: () => void;
  start: () => void;
  stop: () => void;
}

interface FakeFilterNode {
  type: string;
  frequency: FakeParam;
  Q: FakeParam;
  connect: () => void;
  disconnect: () => void;
}

interface FakeBufferNode {
  buffer: unknown;
  loop: boolean;
  connect: () => void;
  start: () => void;
  stop: () => void;
}

interface FakeAudioContext {
  state: string;
  currentTime: number;
  sampleRate: number;
  destination: object;
  gains: FakeGain[];
  oscillators: FakeOscillator[];
  filters: FakeFilter[];
  bufferSources: FakeBufferSource[];
  resumeCalls: number;
  closeCalls: number;
  createGain: () => FakeGainNode;
  createOscillator: () => FakeOscillatorNode;
  createBiquadFilter: () => FakeFilterNode;
  createBuffer: (channels: number, length: number, sampleRate: number) => {
    getChannelData: () => Float32Array;
  };
  createBufferSource: () => FakeBufferNode;
  resume: () => Promise<void>;
  close: () => Promise<void>;
}

function createFakeContext(): FakeAudioContext {
  const ctx: FakeAudioContext = {
    state: 'suspended',
    currentTime: 0,
    sampleRate: 8000,
    destination: {},
    gains: [],
    oscillators: [],
    filters: [],
    bufferSources: [],
    resumeCalls: 0,
    closeCalls: 0,
    createGain() {
      const entry: FakeGain = { gain: createFakeParam(1), connects: 0, disconnected: false };
      ctx.gains.push(entry);
      return {
        gain: entry.gain,
        connect() {
          entry.connects += 1;
        },
        disconnect() {
          entry.disconnected = true;
        },
      };
    },
    createOscillator() {
      const entry: FakeOscillator = {
        type: 'sine',
        frequency: createFakeParam(440),
        starts: 0,
        stops: 0,
        connects: 0,
      };
      ctx.oscillators.push(entry);
      return {
        get type() {
          return entry.type;
        },
        set type(value: string) {
          entry.type = value;
        },
        frequency: entry.frequency,
        connect() {
          entry.connects += 1;
        },
        start() {
          entry.starts += 1;
        },
        stop() {
          entry.stops += 1;
        },
      };
    },
    createBiquadFilter() {
      const entry: FakeFilter = {
        type: 'lowpass',
        frequency: createFakeParam(350),
        Q: createFakeParam(1),
        connects: 0,
      };
      ctx.filters.push(entry);
      return {
        get type() {
          return entry.type;
        },
        set type(value: string) {
          entry.type = value;
        },
        frequency: entry.frequency,
        Q: entry.Q,
        connect() {
          entry.connects += 1;
        },
        disconnect() {},
      };
    },
    createBuffer(_channels, length) {
      const data = new Float32Array(Math.max(1, length));
      return { getChannelData: () => data };
    },
    createBufferSource() {
      const entry: FakeBufferSource = { buffer: null, loop: false, starts: 0, stops: 0, connects: 0 };
      ctx.bufferSources.push(entry);
      return {
        get buffer() {
          return entry.buffer;
        },
        set buffer(value: unknown) {
          entry.buffer = value;
        },
        get loop() {
          return entry.loop;
        },
        set loop(value: boolean) {
          entry.loop = value;
        },
        connect() {
          entry.connects += 1;
        },
        start() {
          entry.starts += 1;
        },
        stop() {
          entry.stops += 1;
        },
      };
    },
    resume() {
      ctx.resumeCalls += 1;
      ctx.state = 'running';
      return Promise.resolve();
    },
    close() {
      ctx.closeCalls += 1;
      ctx.state = 'closed';
      return Promise.resolve();
    },
  };
  return ctx;
}

function makeSynth(profile = VITZ_AUDIO_PROFILE) {
  const ctx = createFakeContext();
  const factory = vi.fn(() => ctx as unknown as AudioContext);
  const synth = new EngineAudioSynth(profile, { createContext: factory });
  return { ctx, factory, synth };
}

describe('engine audio profiles and pure models', () => {
  it('defines separate, vehicle-specific Vitz and Corolla profiles', () => {
    expect(VITZ_AUDIO_PROFILE.id).toBe('vitz');
    expect(COROLLA_AUDIO_PROFILE.id).toBe('corolla');
    expect(VITZ_AUDIO_PROFILE.name).toContain('Vitz');
    expect(COROLLA_AUDIO_PROFILE.name).toContain('Corolla');
    expect(VITZ_AUDIO_PROFILE.cylinders).toBe(3);
    expect(COROLLA_AUDIO_PROFILE.cylinders).toBe(4);
    expect(VITZ_AUDIO_PROFILE.firingMultiplier).not.toBe(COROLLA_AUDIO_PROFILE.firingMultiplier);
    expect(VITZ_AUDIO_PROFILE.starterHz).not.toBe(COROLLA_AUDIO_PROFILE.starterHz);
    expect(getEngineProfile('vitz')).toBe(VITZ_AUDIO_PROFILE);
    expect(getEngineProfile('corolla')).toBe(COROLLA_AUDIO_PROFILE);
  });

  it('ranks engine fundamental frequency with RPM and throttle, and differs per profile', () => {
    expect(computeEngineFundamentalHz(VITZ_AUDIO_PROFILE, 0, 50)).toBe(0);
    const vitzIdle = computeEngineFundamentalHz(VITZ_AUDIO_PROFILE, 750, 0);
    const vitzHigh = computeEngineFundamentalHz(VITZ_AUDIO_PROFILE, 5000, 0);
    const vitzHighThrottle = computeEngineFundamentalHz(VITZ_AUDIO_PROFILE, 5000, 100);
    expect(vitzIdle).toBeGreaterThan(20);
    expect(vitzHigh).toBeGreaterThan(vitzIdle);
    expect(vitzHighThrottle).toBeGreaterThan(vitzHigh);

    const corollaIdle = computeEngineFundamentalHz(COROLLA_AUDIO_PROFILE, 750, 0);
    const corollaHigh = computeEngineFundamentalHz(COROLLA_AUDIO_PROFILE, 5000, 0);
    expect(corollaIdle).not.toBe(vitzIdle);
    expect(corollaHigh).not.toBe(vitzHigh);

    // Above redline is clamped rather than producing unbounded frequency.
    expect(computeEngineFundamentalHz(VITZ_AUDIO_PROFILE, 12000, 100)).toBe(
      computeEngineFundamentalHz(VITZ_AUDIO_PROFILE, VITZ_AUDIO_PROFILE.redlineRpm, 100),
    );
  });

  it('computes layered target gains for running, cranking, mute and disable', () => {
    const running = computeTargetGains(
      VITZ_AUDIO_PROFILE,
      { keyState: 'running', rpm: 750, throttlePct: 0 },
      true,
      false,
      0.7,
    );
    expect(running.engine).toBeGreaterThan(0);
    expect(running.noise).toBeGreaterThan(0);
    expect(running.starter).toBe(0);
    expect(running.master).toBeCloseTo(0.525, 5);

    const revving = computeTargetGains(
      COROLLA_AUDIO_PROFILE,
      { keyState: 'running', rpm: 5000, throttlePct: 100 },
      true,
      false,
      1,
    );
    expect(revving.engine).toBeGreaterThan(running.engine);
    expect(revving.noise).toBeGreaterThan(running.noise);
    expect(revving.master).toBeCloseTo(0.75, 5);

    const cranking = computeTargetGains(
      COROLLA_AUDIO_PROFILE,
      { keyState: 'cranking', rpm: 0, throttlePct: 0 },
      true,
      false,
      0.7,
    );
    expect(cranking.engine).toBe(0);
    expect(cranking.starter).toBe(0.3);
    expect(cranking.noise).toBeGreaterThan(0);

    const off = computeTargetGains(
      VITZ_AUDIO_PROFILE,
      { keyState: 'off', rpm: 0, throttlePct: 0 },
      true,
      false,
      0.7,
    );
    expect(off.engine).toBe(0);
    expect(off.starter).toBe(0);
    expect(off.noise).toBe(0);

    expect(
      computeTargetGains(VITZ_AUDIO_PROFILE, { keyState: 'running', rpm: 750, throttlePct: 0 }, true, true, 0.7)
        .master,
    ).toBe(0);
    expect(
      computeTargetGains(VITZ_AUDIO_PROFILE, { keyState: 'running', rpm: 750, throttlePct: 0 }, false, false, 0.7)
        .master,
    ).toBe(0);
    // RPM alone with the key not in RUNNING does not produce engine gain.
    expect(
      computeTargetGains(VITZ_AUDIO_PROFILE, { keyState: 'stalled', rpm: 900, throttlePct: 50 }, true, false, 1)
        .engine,
    ).toBe(0);
  });
});

describe('EngineAudioSynth lifecycle', () => {
  it('does not create an AudioContext until unlock() is called from a gesture', () => {
    const { synth, factory, ctx } = makeSynth();
    expect(synth.isSupported()).toBe(true);
    expect(synth.hasContext()).toBe(false);
    expect(synth.isUnlocked()).toBe(false);

    synth.update({ keyState: 'running', rpm: 1500, throttlePct: 30 });
    expect(factory).not.toHaveBeenCalled();
    expect(ctx.gains.length).toBe(0);

    expect(synth.unlock()).toBe(true);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(synth.hasContext()).toBe(true);
    expect(synth.isUnlocked()).toBe(true);
    expect(ctx.resumeCalls).toBe(1);
    expect(synth.getSourceCount()).toBe(5);
    spyOnStopAndDispose(synth);
  });

  it('creates only one set of continuous source nodes across repeated unlocks and updates', () => {
    const { synth, factory, ctx } = makeSynth();
    synth.unlock();
    synth.unlock();
    synth.update({ keyState: 'running', rpm: 750, throttlePct: 0 });
    synth.update({ keyState: 'running', rpm: 3200, throttlePct: 60 });
    synth.update({ keyState: 'off', rpm: 0, throttlePct: 0 });

    expect(factory).toHaveBeenCalledTimes(1);
    expect(synth.getSourceCount()).toBe(5);
    // 5 continuous sources: engine osc, sub osc, noise buffer, starter osc, LFO.
    const continuousOscillators = ctx.oscillators.filter((osc) => osc.starts > 0).slice(0, 4);
    expect(continuousOscillators).toHaveLength(4);
    expect(continuousOscillators.every((osc) => osc.starts === 1)).toBe(true);
    expect(ctx.bufferSources).toHaveLength(1);
    expect(ctx.bufferSources[0].starts).toBe(1);
    spyOnStopAndDispose(synth);
  });

  it('synchronises engine frequency, gain, starter layer, mute and volume to simulation state', () => {
    const { synth, ctx } = makeSynth();
    synth.update({ keyState: 'running', rpm: 750, throttlePct: 0 });
    synth.unlock();

    // gains[0] = master, gains[1] = engineGain, gains[5] = starterGain.
    const engineGain = ctx.gains[1].gain;
    const masterGain = ctx.gains[0].gain;
    const starterGain = ctx.gains[5].gain;
    const engineOsc = ctx.oscillators[0].frequency;
    expect(engineGain.value).toBeGreaterThan(0);
    const idleHz = engineOsc.value;

    synth.update({ keyState: 'running', rpm: 5000, throttlePct: 85 });
    expect(engineOsc.value).toBeGreaterThan(idleHz);

    synth.update({ keyState: 'cranking', rpm: 0, throttlePct: 0 });
    // Re-evaluate targets into the fake params. applyAll targets starter layer.
    expect(starterGain.calls.some((call) => call.value > 0)).toBe(true);
    expect(engineGain.calls.some((call) => call.value === 0)).toBe(true);

    synth.setMuted(true);
    expect(masterGain.value).toBe(0);
    synth.setMuted(false);
    synth.setVolume(0.2);
    expect(masterGain.value).toBeCloseTo(0.15, 5);
    synth.setEnabled(false);
    expect(masterGain.value).toBe(0);

    spyOnStopAndDispose(synth);
  });

  it('adds one-shot ignition / relay / warning layers on key transitions and cleans up timers', () => {
    vi.useFakeTimers();
    try {
      const { synth, ctx } = makeSynth();
      synth.unlock();
      const baseOscillators = ctx.oscillators.length;

      synth.update({ keyState: 'ignition_on', rpm: 0, throttlePct: 0 });
      expect(ctx.oscillators.length).toBeGreaterThan(baseOscillators);
      const afterIgnition = ctx.oscillators.length;

      synth.update({ keyState: 'cranking', rpm: 0, throttlePct: 0 });
      expect(ctx.oscillators.length).toBeGreaterThan(afterIgnition);

      // A running fault enables the periodic warning feedback timer.
      synth.update({ keyState: 'running', rpm: 900, throttlePct: 0, faultActive: true });
      expect(vi.getTimerCount()).toBeGreaterThan(0);
      vi.advanceTimersByTime(1800);
      expect(ctx.oscillators.length).toBeGreaterThan(afterIgnition + 1);

      synth.dispose();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops all sources, closes the context and ignores later updates after dispose', () => {
    const { synth, ctx, factory } = makeSynth();
    synth.unlock();
    synth.update({ keyState: 'running', rpm: 2000, throttlePct: 50 });
    const oscStartsBefore = ctx.oscillators.map((osc) => osc.starts);
    const bufferStartsBefore = ctx.bufferSources[0].starts;

    synth.dispose();
    expect(synth.hasContext()).toBe(false);
    expect(synth.isUnlocked()).toBe(false);
    expect(synth.getSourceCount()).toBe(0);
    expect(ctx.closeCalls).toBe(1);
    expect(ctx.oscillators.slice(0, 4).every((osc) => osc.stops >= 1)).toBe(true);
    expect(ctx.bufferSources[0].stops).toBeGreaterThanOrEqual(1);
    expect(ctx.oscillators.every((osc, index) => index >= oscStartsBefore.length || osc.starts === oscStartsBefore[index])).toBe(true);
    expect(ctx.bufferSources[0].starts).toBe(bufferStartsBefore);

    synth.update({ keyState: 'running', rpm: 4000, throttlePct: 100 });
    synth.unlock();
    synth.dispose();
    expect(factory).toHaveBeenCalledTimes(1);
    expect(ctx.closeCalls).toBe(1);

    // A second synth using Corolla profile gets its own context and cleanup.
    const corolla = makeSynth(COROLLA_AUDIO_PROFILE);
    corolla.synth.unlock();
    expect(corolla.ctx.oscillators[2].frequency.value).toBe(COROLLA_AUDIO_PROFILE.starterHz);
    corolla.synth.dispose();
    expect(corolla.ctx.closeCalls).toBe(1);
  });
});

/** Keep the TS compiler honest about the manually verified cleanup assertions. */
function spyOnStopAndDispose(synth: EngineAudioSynth): void {
  synth.dispose();
}
