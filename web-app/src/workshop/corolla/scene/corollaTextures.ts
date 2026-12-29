import * as THREE from 'three';

function makeCanvas(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function finishTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Educational 1ZZ-FE valve cover decal. Not an OEM label reproduction. */
export interface CorollaGearDisplayTexture {
  texture: THREE.CanvasTexture;
  update: (gear: string, stateLabel: string, clutch: boolean) => void;
}

/** Dynamic educational cluster display for gear, clutch and engine state. */
export function createCorollaGearDisplayTexture(): CorollaGearDisplayTexture | null {
  const canvas = makeCanvas(256, 64);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const texture = finishTexture(canvas);
  const update = (gear: string, stateLabel: string, clutch: boolean): void => {
    ctx.fillStyle = '#07131f';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = 'rgba(56,189,248,0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, 252, 60);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 38px monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText(gear.slice(0, 2), 18, 34);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(stateLabel.slice(0, 18), 96, 22);
    ctx.fillStyle = clutch ? '#f97316' : '#94a3b8';
    ctx.font = '12px monospace';
    ctx.fillText(clutch ? 'CLUTCH PRESSED' : 'CLUTCH RELEASED', 96, 44);
    texture.needsUpdate = true;
  };
  update('N', 'OFF', false);
  return { texture, update };
}

export function createCorollaValveCoverTexture(): THREE.CanvasTexture | null {
  const canvas = makeCanvas(512, 256);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = 'rgba(148,163,184,0.22)';
  ctx.lineWidth = 5;
  for (let y = 20; y < 256; y += 30) {
    ctx.beginPath();
    ctx.moveTo(14, y);
    ctx.lineTo(498, y);
    ctx.stroke();
  }

  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 236);

  ctx.fillStyle = '#e2e8f0';
  ctx.textAlign = 'center';
  ctx.font = 'bold 54px Arial, sans-serif';
  ctx.fillText('TOYOTA', 256, 108);
  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 40px Arial, sans-serif';
  ctx.fillText('1ZZ-FE', 256, 160);
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 18px Arial, sans-serif';
  ctx.fillText('EDUCATIONAL 3D MODEL — NOT OEM', 256, 212);

  return finishTexture(canvas);
}

/** Verified 12V 48Ah (5HR) battery label used on the educational battery. */
export function createCorollaBatteryTexture(): THREE.CanvasTexture | null {
  const canvas = makeCanvas(512, 256);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(0, 0, 512, 16);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 32px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TOYOTA 12V', 256, 74);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 42px Arial, sans-serif';
  ctx.fillText('48Ah (5HR)', 256, 132);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 19px Arial, sans-serif';
  ctx.fillText('EDUCATIONAL MODEL LABEL', 256, 184);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '16px Arial, sans-serif';
  ctx.fillText('NOT A REAL PART NUMBER OR WARNING LABEL', 256, 218);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(0, 240, 512, 16);

  return finishTexture(canvas);
}

/** Static simulated instrument cluster face for the interior preset. */
export function createCorollaClusterTexture(): THREE.CanvasTexture | null {
  const canvas = makeCanvas(512, 192);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#030712';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 506, 186);

  const drawDial = (cx: number, cy: number, r: number, value: number, max: number, label: string) => {
    const start = Math.PI * 0.8;
    const sweep = Math.PI * 1.4;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, r, start, start + sweep);
    ctx.stroke();
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, r, start, start + sweep * (value / max));
    ctx.stroke();
    const angle = start + sweep * (value / max);
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(angle) * 8, cy - Math.sin(angle) * 8);
    ctx.lineTo(cx + Math.cos(angle) * (r - 16), cy + Math.sin(angle) * (r - 16));
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillText(label, cx, cy + r + 20);
  };

  drawDial(112, 88, 58, 18, 70, 'RPM x100');
  drawDial(400, 88, 58, 0, 18, 'km/h x10');
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'center';
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillText('1ZZ-FE', 256, 70);
  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.fillText('SIMULATED', 256, 96);
  ctx.fillStyle = '#64748b';
  ctx.font = '10px Arial, sans-serif';
  ctx.fillText('EDUCATIONAL CLUSTER', 256, 166);

  return finishTexture(canvas);
}

/** Neutral educational plate mark, avoiding any real registration number. */
export function createCorollaPlateTexture(): THREE.CanvasTexture | null {
  const canvas = makeCanvas(256, 128);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 120);
  ctx.fillStyle = '#1e293b';
  ctx.textAlign = 'center';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillText('COROLLA', 128, 62);
  ctx.fillStyle = '#b91c1c';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText('EDU 2004', 128, 99);

  return finishTexture(canvas);
}
