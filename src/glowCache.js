import { TAU } from './math.js';

const glowSprites = new Map();

/**
 * Pre-renders a 128x128 soft radial glow sprite for a given CSS color once
 * and reuses it via drawImage(), eliminating hundreds of per-frame createRadialGradient calls.
 */
export function getGlowSprite(color, innerWhite = false) {
  const key = innerWhite ? `w:${color}` : color;
  let sprite = glowSprites.get(key);
  if (sprite) return sprite;

  const size = 128;
  const half = size * 0.5;
  sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;

  const sctx = sprite.getContext('2d');
  const grad = sctx.createRadialGradient(half, half, 1, half, half, half);
  if (innerWhite) {
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.22, color);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  } else {
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  }

  sctx.fillStyle = grad;
  sctx.beginPath();
  sctx.arc(half, half, half, 0, TAU);
  sctx.fill();

  glowSprites.set(key, sprite);
  return sprite;
}
