import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * Procedural PBR textures, canvas decals and studio environment helpers.
 * Everything is generated at runtime so the build has no external image,
 * font or environment-map dependencies.
 */

function makeCanvas(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

/** Detects software WebGL (SwiftShader/llvmpipe) so we can lower render cost. */
export function isSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (!debugInfo) return false;
    const rendererName = String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? '');
    return /swiftshader|llvmpipe|software|basic render driver|microsoft basic/i.test(rendererName);
  } catch {
    return false;
  }
}

export interface EnvironmentBundle {
  envMap: THREE.Texture | null;
  dispose: () => void;
}

/** Studio PMREM environment with procedural room reflections. */
export function createStudioEnvironment(renderer: THREE.WebGLRenderer): EnvironmentBundle {
  let envMap: THREE.Texture | null = null;
  let pmrem: THREE.PMREMGenerator | null = null;
  let room: RoomEnvironment | null = null;
  try {
    pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    room = new RoomEnvironment();
    envMap = pmrem.fromScene(room, 0.04).texture;
  } catch {
    envMap = null;
  }
  return {
    envMap,
    dispose: () => {
      envMap?.dispose();
      room?.dispose();
      pmrem?.dispose();
    },
  };
}

/** Epoxy workshop floor with subtle speckle, expansion joints and bay marking. */
export function createFloorTexture(): THREE.CanvasTexture | null {
  const canvas = makeCanvas(1024, 1024);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const rnd = seededRandom(1337);

  const gradient = ctx.createLinearGradient(0, 0, 1024, 1024);
  gradient.addColorStop(0, '#16202b');
  gradient.addColorStop(0.5, '#0d151e');
  gradient.addColorStop(1, '#111b26');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1024, 1024);

  for (let i = 0; i < 5400; i += 1) {
    const x = rnd() * 1024;
    const y = rnd() * 1024;
    const size = rnd() * 2.2 + 0.4;
    const tone = 26 + Math.floor(rnd() * 42);
    ctx.fillStyle = `rgba(${tone},${tone + 8},${tone + 16},${0.18 + rnd() * 0.22})`;
    ctx.fillRect(x, y, size, size);
  }

  // Expansion joints
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 1020, 1020);
  ctx.beginPath();
  ctx.moveTo(512, 0);
  ctx.lineTo(512, 1024);
  ctx.moveTo(0, 512);
  ctx.lineTo(1024, 512);
  ctx.stroke();

  // Painted service bay outline and hazard corners
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.5)';
  ctx.lineWidth = 7;
  ctx.setLineDash([28, 18]);
  ctx.strokeRect(150, 250, 724, 524);
  ctx.setLineDash([]);

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 5;
  ctx.strokeRect(190, 290, 644, 444);

  ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillText('BAY 01 · SIMULATION', 372, 985);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2.5, 2.5);
  texture.anisotropy = 8;
  return texture;
}

/** Metallic flake micro-bump for clearcoat paint. */
export function createFlakeBumpTexture(): THREE.CanvasTexture | null {
  const canvas = makeCanvas(256, 256);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const rnd = seededRandom(4242);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 16000; i += 1) {
    const v = Math.floor(60 + rnd() * 195);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rnd() * 256, rnd() * 256, 1, 1);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(18, 18);
  return texture;
}

/** Battery top/side label decal. */
export function createBatteryLabelTexture(): THREE.CanvasTexture | null {
  const canvas = makeCanvas(512, 256);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const gradient = ctx.createLinearGradient(0, 0, 512, 256);
  gradient.addColorStop(0, '#0b1220');
  gradient.addColorStop(0.55, '#111827');
  gradient.addColorStop(1, '#1e293b');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = '#ef4444';
  ctx.fillRect(0, 0, 512, 44);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 28px Arial, sans-serif';
  ctx.fillText('12V · 340+ CCA  ·  MAINTENANCE FREE', 18, 31);

  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 46px Arial, sans-serif';
  ctx.fillText('AUTOFIX 12V', 22, 108);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText('LEAD-ACID STARTER BATTERY', 22, 142);
  ctx.font = '18px Arial, sans-serif';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('SIMULATED LABEL · NOT A REAL PART NUMBER', 22, 176);
  ctx.fillText('CAUTION: SULFURIC ACID · WEAR EYE PROTECTION', 22, 206);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(22, 222, 468, 10);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Valve cover machined decal. */
export function createValveCoverTexture(): THREE.CanvasTexture | null {
  const canvas = makeCanvas(512, 256);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#8b96a3';
  ctx.fillRect(0, 0, 512, 256);
  const rnd = seededRandom(77);
  for (let i = 0; i < 900; i += 1) {
    ctx.strokeStyle = `rgba(255,255,255,${0.03 + rnd() * 0.05})`;
    ctx.beginPath();
    const y = rnd() * 256;
    ctx.moveTo(0, y);
    ctx.lineTo(512, y + (rnd() - 0.5) * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = '#5b6672';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 240);
  ctx.fillStyle = '#1f2937';
  ctx.font = 'bold 58px Arial, sans-serif';
  ctx.fillText('TOYOTA', 130, 110);
  ctx.fillStyle = '#b91c1c';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillText('1NR-FE  DUAL VVT-i', 86, 160);
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText('SIMULATED ENGINE COVER', 148, 208);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Tire sidewall / tread stripe texture. */
export function createTireTexture(): THREE.CanvasTexture | null {
  const canvas = makeCanvas(256, 256);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#0c0e12';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#1b2028';
  ctx.lineWidth = 6;
  for (let i = 0; i < 16; i += 1) {
    ctx.beginPath();
    ctx.moveTo(0, i * 16);
    ctx.lineTo(256, i * 16 + 26);
    ctx.stroke();
  }
  ctx.strokeStyle = '#262c36';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 92, 0, Math.PI * 2);
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 1);
  return texture;
}

export interface GaugeReadout {
  rpm: number;
  coolantC: number;
  batteryV: number;
  speedKph: number;
  fuelBar: number;
  checkEngine: boolean;
  batteryLamp: boolean;
  tempLamp: boolean;
}

/**
 * Live instrument cluster canvas. Updated at a reduced rate from the scene
 * loop and sampled through a CanvasTexture (not a DOM element).
 */
export class GaugeClusterTexture {
  readonly texture: THREE.CanvasTexture | null = null;
  private readonly canvas: HTMLCanvasElement | null = null;
  private readonly ctx: CanvasRenderingContext2D | null = null;
  private lastKey = '';

  constructor() {
    this.canvas = makeCanvas(512, 192);
    if (this.canvas) {
      this.ctx = this.canvas.getContext('2d');
      const texture = new THREE.CanvasTexture(this.canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      this.texture = texture;
    }
    this.update({
      rpm: 0,
      coolantC: 28,
      batteryV: 12.6,
      speedKph: 0,
      fuelBar: 3.8,
      checkEngine: false,
      batteryLamp: false,
      tempLamp: false,
    });
  }

  private dial(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    value: number,
    max: number,
    label: string,
    unit: string,
    redFrom: number,
  ): void {
    const start = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    const clamped = Math.max(0, Math.min(max, value));
    const angle = start + sweep * (clamped / max);

    ctx.fillStyle = '#05070b';
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Red zone
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 10, start + sweep * (redFrom / max), start + sweep);
    ctx.stroke();

    // Ticks
    for (let i = 0; i <= 10; i += 1) {
      const a = start + sweep * (i / 10);
      const inner = i % 5 === 0 ? radius - 22 : radius - 15;
      ctx.strokeStyle = i % 5 === 0 ? '#e2e8f0' : '#64748b';
      ctx.lineWidth = i % 5 === 0 ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * (radius - 8), cy + Math.sin(a) * (radius - 8));
      ctx.stroke();
    }

    // Needle
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(angle) * 12, cy - Math.sin(angle) * 12);
    ctx.lineTo(cx + Math.cos(angle) * (radius - 24), cy + Math.sin(angle) * (radius - 24));
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(cx, cy, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#cbd5e1';
    ctx.textAlign = 'center';
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.fillText(label, cx, cy + radius * 0.58);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.fillText(`${Math.round(clamped)} ${unit}`, cx, cy + radius * 0.82);
  }

  update(readout: GaugeReadout): void {
    const key = `${Math.round(readout.rpm)}|${Math.round(readout.coolantC)}|${readout.batteryV.toFixed(1)}|${Math.round(readout.speedKph)}|${Math.round(readout.fuelBar * 10)}|${Number(readout.checkEngine)}${Number(readout.batteryLamp)}${Number(readout.tempLamp)}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    const ctx = this.ctx;
    const canvas = this.canvas;
    if (!ctx || !canvas) return;

    ctx.fillStyle = '#03060a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    this.dial(ctx, 120, 98, 76, readout.rpm, 7000, 'RPM x1000', 'rpm', 5500);
    this.dial(ctx, 392, 98, 76, readout.speedKph, 180, 'km/h', 'km/h', 150);

    // Center info display
    ctx.fillStyle = '#0b1220';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(236, 46, 44, 104, 6);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillText(`${readout.batteryV.toFixed(1)}V`, 258, 72);
    ctx.fillStyle = readout.coolantC >= 100 ? '#f87171' : '#38bdf8';
    ctx.font = 'bold 12px Arial, sans-serif';
    ctx.fillText(`${Math.round(readout.coolantC)}°C`, 258, 94);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px Arial, sans-serif';
    ctx.fillText('OIL', 258, 116);
    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 12px Arial, sans-serif';
    ctx.fillText(`${readout.fuelBar.toFixed(1)}bar`, 258, 132);

    // Warning telltales
    const lamps: Array<[boolean, string, string, number]> = [
      [readout.checkEngine, '#f59e0b', 'ENG', 158],
      [readout.batteryLamp, '#ef4444', 'BAT', 182],
      [readout.tempLamp, '#ef4444', 'TMP', 206],
    ];
    for (const [on, color, text, x] of lamps) {
      ctx.globalAlpha = on ? 1 : 0.18;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, 164, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#020617';
      ctx.font = 'bold 8px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(text, x, 167);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#475569';
    ctx.font = '9px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('SIMULATED CLUSTER', 504, 184);

    this.texture!.needsUpdate = true;
  }

  dispose(): void {
    this.texture?.dispose();
  }
}
