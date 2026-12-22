/**
 * Procedural Web Audio synthesis for the 3D workshop.
 *
 * No audio files are loaded. The engine note is built from oscillators and a
 * filtered noise loop whose pitch and brightness follow the simulated RPM.
 * Browsers only allow audio after a user gesture, so the context is created
 * lazily by `unlock()` (called from a click) and every method is a safe no-op
 * when Web Audio is unavailable.
 */

export interface EngineSoundInput {
  keyState: 'off' | 'acc' | 'cranking' | 'running';
  rpm: number;
  misfire: boolean;
  enabled: boolean;
}

export class WorkshopAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private subOsc: OscillatorNode | null = null;
  private noiseGain: GainNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private starterGain: GainNode | null = null;
  private starterOsc: OscillatorNode | null = null;
  private starterLfo: OscillatorNode | null = null;
  private enabled = true;
  private disposed = false;

  private ensureContext(): AudioContext | null {
    if (this.disposed) return null;
    if (this.ctx) return this.ctx;
    const Ctor =
      typeof window !== 'undefined'
        ? window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;
    if (!Ctor) return null;
    try {
      const ctx = new Ctor();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = 0.0001;
      master.connect(ctx.destination);
      this.master = master;

      // Engine core: saw + square through a low-pass, like a small 4-cylinder.
      const engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      filter.Q.value = 1.4;
      engineGain.connect(filter);
      filter.connect(master);
      this.engineGain = engineGain;
      this.filter = filter;

      const engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 42;
      const engineOscGain = ctx.createGain();
      engineOscGain.gain.value = 0.42;
      engineOsc.connect(engineOscGain);
      engineOscGain.connect(engineGain);
      engineOsc.start();
      this.engineOsc = engineOsc;

      const subOsc = ctx.createOscillator();
      subOsc.type = 'square';
      subOsc.frequency.value = 21;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.18;
      subOsc.connect(subGain);
      subGain.connect(engineGain);
      subOsc.start();
      this.subOsc = subOsc;

      // Exhaust noise loop (two seconds of white noise).
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let seed = 12345;
      for (let i = 0; i < data.length; i += 1) {
        seed = (seed * 1664525 + 1013904223) | 0;
        data[i] = ((seed >>> 16) / 32768 - 1) * 0.5;
      }
      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = buffer;
      noiseSource.loop = true;
      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 180;
      noiseFilter.Q.value = 0.8;
      noiseSource.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(master);
      noiseSource.start();
      this.noiseSource = noiseSource;
      this.noiseGain = noiseGain;

      // Starter motor whine with a chug LFO.
      const starterGain = ctx.createGain();
      starterGain.gain.value = 0;
      starterGain.connect(master);
      const starterOsc = ctx.createOscillator();
      starterOsc.type = 'sawtooth';
      starterOsc.frequency.value = 86;
      const starterOscGain = ctx.createGain();
      starterOscGain.gain.value = 0.16;
      starterOsc.connect(starterOscGain);
      starterOscGain.connect(starterGain);
      starterOsc.start();
      const starterLfo = ctx.createOscillator();
      starterLfo.type = 'square';
      starterLfo.frequency.value = 9;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.09;
      starterLfo.connect(lfoGain);
      lfoGain.connect(starterGain.gain);
      starterLfo.start();
      this.starterGain = starterGain;
      this.starterOsc = starterOsc;
      this.starterLfo = starterLfo;

      return ctx;
    } catch {
      this.ctx = null;
      return null;
    }
  }

  /** Call from a click/keydown handler to satisfy autoplay policies. */
  unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) this.unlock();
  }

  update(input: EngineSoundInput): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.master || !this.engineGain || !this.filter) return;
    const now = ctx.currentTime;
    const audible = input.enabled && this.enabled;
    this.master.gain.setTargetAtTime(audible ? 0.6 : 0.0001, now, 0.08);

    const running = input.keyState === 'running';
    const cranking = input.keyState === 'cranking';
    const rpm = running ? Math.max(600, input.rpm) : 0;

    if (this.engineOsc && this.subOsc) {
      const fir = rpm / 60 / 2; // firing frequency of a 4-cylinder 4-stroke
      const base = Math.max(0, fir * 2);
      const wobble = input.misfire ? Math.sin(now * 58) * 5.5 : 0;
      this.engineOsc.frequency.setTargetAtTime(base + wobble, now, 0.05);
      this.subOsc.frequency.setTargetAtTime(base / 2, now, 0.05);
    }
    if (this.filter) {
      this.filter.frequency.setTargetAtTime(360 + rpm * 0.14, now, 0.08);
    }
    if (this.engineGain) {
      const target = running ? (input.misfire ? 0.2 + 0.06 * Math.abs(Math.sin(now * 31)) : 0.28) : 0;
      this.engineGain.gain.setTargetAtTime(target, now, 0.07);
    }
    if (this.noiseGain) {
      this.noiseGain.gain.setTargetAtTime(running ? 0.12 : 0, now, 0.1);
    }
    if (this.starterGain) {
      this.starterGain.gain.setTargetAtTime(cranking ? 0.22 : 0, now, 0.04);
    }
    if (this.starterOsc) {
      this.starterOsc.frequency.setTargetAtTime(cranking ? 90 : 0, now, 0.05);
    }
    if (this.starterLfo) {
      this.starterLfo.frequency.setTargetAtTime(cranking ? 10 : 0, now, 0.05);
    }
  }

  /** Short relay/switch click. */
  relayClick(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.master || !this.enabled) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.03);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.06);
    } catch {
      // Audio is a progressive enhancement.
    }
  }

  /** Multimeter continuity beep. */
  continuityBeep(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.master || !this.enabled) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 2400;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.01);
      gain.gain.setValueAtTime(0.09, now + 0.11);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.18);
    } catch {
      // Audio is a progressive enhancement.
    }
  }

  /** Ignition spark snap. */
  sparkSnap(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.master || !this.enabled) return;
    try {
      const now = ctx.currentTime;
      const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.05), ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = 0.08;
      source.connect(gain);
      gain.connect(this.master);
      source.start(now);
    } catch {
      // Audio is a progressive enhancement.
    }
  }

  dispose(): void {
    this.disposed = true;
    try {
      this.noiseSource?.stop();
      this.engineOsc?.stop();
      this.subOsc?.stop();
      this.starterOsc?.stop();
      this.starterLfo?.stop();
    } catch {
      // Already stopped.
    }
    try {
      void this.ctx?.close();
    } catch {
      // Ignore close errors during unmount.
    }
    this.ctx = null;
    this.master = null;
  }
}
