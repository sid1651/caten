import * as THREE from 'three';
import { TOKEN_PIPS } from '@catan/shared';

const cache = new Map<number, THREE.CanvasTexture>();

/** Crisp canvas texture for a number token (red for 6/8, pip dots below) */
export function tokenTexture(n: number): THREE.CanvasTexture {
  const cached = cache.get(n);
  if (cached) return cached;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#efe6cd';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,45,20,0.35)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 8, 0, Math.PI * 2);
  ctx.stroke();

  const hot = n === 6 || n === 8;
  ctx.fillStyle = hot ? '#c0392b' : '#2b2620';
  ctx.font = `700 ${n >= 10 ? 108 : 120}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(n), size / 2, size / 2 - 14);

  const pips = TOKEN_PIPS[n] ?? 0;
  const gap = 22;
  const startX = size / 2 - ((pips - 1) * gap) / 2;
  for (let i = 0; i < pips; i++) {
    ctx.beginPath();
    ctx.arc(startX + i * gap, size / 2 + 74, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(n, tex);
  return tex;
}
