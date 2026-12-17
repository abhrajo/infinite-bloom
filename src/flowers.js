import { TAU, clamp, easeOutBack, easeOutCubic, lerp } from './math.js';

/**
 * Curated botanical & bioluminescent palettes.
 * Each palette has outer petal color, inner/tip highlight, core glow, and stem tint.
 */
export const FLOWER_PALETTES = [
  // Rose Velvet
  { outer: '#e11d74', inner: '#fda4af', glow: 'rgba(251, 113, 133, 0.48)', core: '#fef08a', noteIndex: 0 },
  // Lavender Dream
  { outer: '#8b5cf6', inner: '#e9d5ff', glow: 'rgba(167, 139, 250, 0.50)', core: '#fef9c3', noteIndex: 1 },
  // Moonbell Cyan
  { outer: '#0ea5e9', inner: '#bae6fd', glow: 'rgba(56, 189, 248, 0.52)', core: '#fef08a', noteIndex: 2 },
  // Sunset Coral
  { outer: '#f97316', inner: '#fed7aa', glow: 'rgba(251, 146, 60, 0.48)', core: '#fffbeb', noteIndex: 3 },
  // Blossom Sakura
  { outer: '#ec4899', inner: '#fce7f3', glow: 'rgba(244, 114, 182, 0.50)', core: '#fde047', noteIndex: 4 },
  // Sunburst Gold
  { outer: '#eab308', inner: '#fef08a', glow: 'rgba(250, 204, 21, 0.48)', core: '#ffffff', noteIndex: 5 },
  // Emerald Mint Orchid
  { outer: '#10b981', inner: '#a7f3d0', glow: 'rgba(52, 211, 153, 0.52)', core: '#fef9c3', noteIndex: 6 },
  // Ivory Pearl
  { outer: '#cbd5e1', inner: '#ffffff', glow: 'rgba(226, 232, 240, 0.50)', core: '#fde047', noteIndex: 7 },
  // Magenta Prism (rare)
  { outer: '#c026d3', inner: '#99f6e4', glow: 'rgba(217, 70, 239, 0.62)', core: '#ffffff', noteIndex: 8 },
];

export const SPECIES = [
  'starlightLily',
  'cosmosDaisy',
  'velvetPeony',
  'lanternLotus',
  'lavenderSpire',
  'bellflower',
  'celestialPrism',
];

/**
 * Draw a single flower on the 2D canvas.
 * Expects world-space position (fx, fy) already translated or passed in.
 */
export function drawFlower(ctx, flower, time, wind, mood) {
  const palette = FLOWER_PALETTES[flower.paletteIdx];
  const bloomRaw = clamp(flower.bloom, 0.05, 1.35);
  const bloom = bloomRaw <= 1 ? easeOutBack(bloomRaw) * 0.92 + 0.08 : 1 + (bloomRaw - 1) * 0.45;
  const openT = clamp(flower.bloom, 0, 1);

  const wObj = wind && typeof wind === 'object' ? wind : { nx: 1, ny: 0, strength: Math.abs(wind || 0), wavePhase: 0 };
  const gustWave = Math.sin((flower.x * wObj.nx + flower.y * wObj.ny) * 0.0052 - wObj.wavePhase);
  const localStrength = wObj.strength * (0.72 + 0.40 * gustWave);
  const flutter = Math.sin(time * (1.2 + wObj.strength * 1.4) + flower.phase) * (0.035 + wObj.strength * 0.065);
  const swayAngle = wObj.nx * localStrength * (0.20 + flower.stemHeight * 0.0038) + flutter;

  const stemH = flower.stemHeight * (0.72 + 0.28 * easeOutCubic(openT));
  const tipX = flower.x + Math.sin(swayAngle) * stemH;
  const tipY = flower.y - Math.cos(swayAngle) * stemH + wObj.ny * localStrength * stemH * 0.16;

  // Ground shadow
  ctx.fillStyle = 'rgba(2, 6, 14, 0.32)';
  ctx.beginPath();
  ctx.ellipse(flower.x, flower.y + 2, flower.size * 0.45, flower.size * 0.16, 0, 0, TAU);
  ctx.fill();

  // Stem (unless tiny ground blossom)
  ctx.strokeStyle = flower.species === 'celestialPrism' ? '#2dd4bf' : mood.grassLight;
  ctx.lineWidth = Math.max(1.4, flower.size * 0.085);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(flower.x, flower.y);
  const ctrlX = flower.x + Math.sin(swayAngle * 0.4) * (stemH * 0.45);
  const ctrlY = flower.y - stemH * 0.55;
  ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
  ctx.stroke();

  // Two small leaves along stem
  if (flower.hasLeaves) {
    const leafBaseX = lerp(flower.x, tipX, 0.35);
    const leafBaseY = lerp(flower.y, tipY, 0.35);
    drawLeaf(ctx, leafBaseX, leafBaseY, -0.7 + swayAngle * 0.5, flower.size * 0.48, mood.grassLight);
    if (flower.size > 14) {
      drawLeaf(ctx, lerp(flower.x, tipX, 0.55), lerp(flower.y, tipY, 0.55), 0.75 + swayAngle * 0.5, flower.size * 0.4, mood.grassTip);
    }
  }

  // Bioluminescent aura when blooming or touched by cursor
  const glowIntensity = (0.18 + openT * 0.55 + flower.energy * 0.65) * mood.ambientGlowBoost;
  if (glowIntensity > 0.12) {
    const glowR = flower.size * (1.25 + openT * 0.9 + flower.energy * 0.7);
    const grad = ctx.createRadialGradient(tipX, tipY, 1, tipX, tipY, glowR);
    grad.addColorStop(0, palette.glow);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(glowIntensity * 0.52, 0, 0.75);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(tipX, tipY, glowR, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // Draw the blossom head at (tipX, tipY)
  ctx.save();
  ctx.translate(tipX, tipY);
  ctx.rotate(swayAngle * 0.55 + flower.headTilt);

  const scale = flower.size * (0.28 + 0.72 * bloom);

  switch (flower.species) {
    case 'starlightLily':
      drawStarlightLily(ctx, scale, openT, palette, flower, time);
      break;
    case 'cosmosDaisy':
      drawCosmosDaisy(ctx, scale, openT, palette, flower);
      break;
    case 'velvetPeony':
      drawVelvetPeony(ctx, scale, openT, palette, flower);
      break;
    case 'lanternLotus':
      drawLanternLotus(ctx, scale, openT, palette, flower);
      break;
    case 'lavenderSpire':
      drawLavenderSpire(ctx, scale, openT, palette, flower);
      break;
    case 'bellflower':
      drawBellflower(ctx, scale, openT, palette, flower);
      break;
    case 'celestialPrism':
      drawCelestialPrism(ctx, scale, openT, palette, flower, time);
      break;
    default:
      drawCosmosDaisy(ctx, scale, openT, palette, flower);
  }

  ctx.restore();
}

function drawLeaf(ctx, x, y, angle, len, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.45, -len * 0.36, len, 0);
  ctx.quadraticCurveTo(len * 0.45, len * 0.28, 0, 0);
  ctx.fill();
  ctx.restore();
}

function drawStarlightLily(ctx, r, openT, palette, flower, time) {
  const petals = 6;
  const spread = 0.25 + openT * 0.75;
  for (let i = 0; i < petals; i++) {
    const angle = (i / petals) * TAU + flower.rotOffset;
    ctx.save();
    ctx.rotate(angle);
    const grad = ctx.createLinearGradient(0, 0, r * 1.15, 0);
    grad.addColorStop(0, palette.core);
    grad.addColorStop(0.28, palette.outer);
    grad.addColorStop(1, palette.inner);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    const w = r * 0.34 * spread;
    const len = r * (0.72 + 0.44 * openT);
    ctx.bezierCurveTo(len * 0.35, -w, len * 0.75, -w * 0.55, len, 0);
    ctx.bezierCurveTo(len * 0.75, w * 0.55, len * 0.35, w, 0, 0);
    ctx.fill();
    ctx.restore();
  }

  // Luminous stamen points
  if (openT > 0.35) {
    ctx.fillStyle = '#fffbeb';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + time * 0.2 + flower.rotOffset;
      const dist = r * 0.34 * openT;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist, Math.max(1.1, r * 0.08), 0, TAU);
      ctx.fill();
    }
  }

  drawCenterCore(ctx, r * 0.2, palette.core);
}

function drawCosmosDaisy(ctx, r, openT, palette, flower) {
  const petals = flower.petalCount || 10;
  for (let i = 0; i < petals; i++) {
    const angle = (i / petals) * TAU + flower.rotOffset;
    ctx.save();
    ctx.rotate(angle);
    const grad = ctx.createLinearGradient(0, 0, r, 0);
    grad.addColorStop(0, palette.outer);
    grad.addColorStop(0.85, palette.inner);
    grad.addColorStop(1, '#ffffff');
    ctx.fillStyle = grad;

    const len = r * (0.55 + 0.52 * openT);
    const w = r * (0.14 + 0.14 * openT);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.5, -w, len, -w * 0.25);
    ctx.lineTo(len * 0.92, 0);
    ctx.lineTo(len, w * 0.25);
    ctx.quadraticCurveTo(len * 0.5, w, 0, 0);
    ctx.fill();
    ctx.restore();
  }
  drawCenterCore(ctx, r * 0.26, palette.core);
}

function drawVelvetPeony(ctx, r, openT, palette, flower) {
  const layers = [
    { count: 7, scale: 1.0, alpha: 0.85, color: palette.outer },
    { count: 6, scale: 0.78, alpha: 0.92, color: palette.inner },
    { count: 5, scale: 0.54, alpha: 0.96, color: palette.inner },
  ];

  layers.forEach((layer, li) => {
    const layerOpen = clamp((openT - li * 0.12) / 0.88, 0.15, 1);
    for (let i = 0; i < layer.count; i++) {
      const a = (i / layer.count) * TAU + li * 0.52 + flower.rotOffset;
      ctx.save();
      ctx.rotate(a);
      ctx.globalAlpha = layer.alpha;
      ctx.fillStyle = layer.color;
      const pr = r * layer.scale * (0.42 + 0.58 * layerOpen);
      ctx.beginPath();
      ctx.arc(pr * 0.44, 0, pr * 0.42, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  });
  ctx.globalAlpha = 1;
  drawCenterCore(ctx, r * 0.22, palette.core);
}

function drawLanternLotus(ctx, r, openT, palette, flower) {
  const outerCount = 6;
  for (let i = 0; i < outerCount; i++) {
    const a = (i / outerCount) * TAU + flower.rotOffset;
    ctx.save();
    ctx.rotate(a);
    const grad = ctx.createRadialGradient(r * 0.2, 0, 1, r * 0.45, 0, r * 0.9);
    grad.addColorStop(0, palette.core);
    grad.addColorStop(0.45, palette.inner);
    grad.addColorStop(1, palette.outer);
    ctx.fillStyle = grad;
    const len = r * (0.58 + 0.45 * openT);
    const w = r * (0.28 + 0.18 * openT);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.5, -w, len, 0);
    ctx.quadraticCurveTo(len * 0.5, w, 0, 0);
    ctx.fill();
    ctx.restore();
  }
  drawCenterCore(ctx, r * 0.28, '#fffef0');
}

function drawLavenderSpire(ctx, r, openT, palette, flower) {
  // Stacked cluster of glowing florets up the spire
  const florets = 7;
  for (let i = 0; i < florets; i++) {
    const t = i / (florets - 1);
    const yOff = -t * r * 1.25;
    const xOff = Math.sin(i * 2.1 + flower.rotOffset) * r * 0.24 * (1 - t * 0.4);
    const size = r * (0.28 - t * 0.11) * (0.45 + 0.55 * openT);

    ctx.fillStyle = i % 2 === 0 ? palette.outer : palette.inner;
    ctx.beginPath();
    ctx.ellipse(xOff, yOff, size, size * 0.72, xOff * 0.08, 0, TAU);
    ctx.fill();

    if (openT > 0.55 && i % 2 === 1) {
      ctx.fillStyle = palette.core;
      ctx.beginPath();
      ctx.arc(xOff, yOff, size * 0.28, 0, TAU);
      ctx.fill();
    }
  }
}

function drawBellflower(ctx, r, openT, palette, flower) {
  // Two graceful drooping glowing bells
  const bells = [
    { x: -r * 0.26, y: r * 0.14, rot: 0.35, s: 0.85 },
    { x: r * 0.24, y: -r * 0.08, rot: -0.3, s: 1.0 },
  ];
  bells.forEach((b) => {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);
    const br = r * 0.55 * b.s * (0.5 + 0.5 * openT);
    const grad = ctx.createLinearGradient(0, -br * 0.5, 0, br);
    grad.addColorStop(0, palette.outer);
    grad.addColorStop(1, palette.inner);
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(0, -br * 0.5);
    ctx.quadraticCurveTo(-br * 0.65, br * 0.2, -br * (0.48 + openT * 0.28), br * 0.85);
    ctx.quadraticCurveTo(0, br * 0.55, br * (0.48 + openT * 0.28), br * 0.85);
    ctx.quadraticCurveTo(br * 0.65, br * 0.2, 0, -br * 0.5);
    ctx.fill();

    // Glowing clapper inside bell
    ctx.fillStyle = palette.core;
    ctx.beginPath();
    ctx.arc(0, br * 0.52, br * 0.16, 0, TAU);
    ctx.fill();
    ctx.restore();
  });
}

function drawCelestialPrism(ctx, r, openT, palette, flower, time) {
  // Iridescent halo ring
  if (openT > 0.3) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(165, 243, 252, ${0.35 * openT})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, r * (0.85 + Math.sin(time * 2.5 + flower.phase) * 0.08), 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  const petals = 5;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * TAU + time * 0.18 + flower.rotOffset;
    ctx.save();
    ctx.rotate(a);
    const grad = ctx.createLinearGradient(0, 0, r * 1.15, 0);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.35, palette.inner);
    grad.addColorStop(0.75, palette.outer);
    grad.addColorStop(1, '#38bdf8');
    ctx.fillStyle = grad;

    const len = r * (0.65 + 0.52 * openT);
    const w = r * (0.24 + 0.15 * openT);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.4, -w * 1.1, len * 0.85, -w * 0.35, len, 0);
    ctx.bezierCurveTo(len * 0.85, w * 0.35, len * 0.4, w * 1.1, 0, 0);
    ctx.fill();
    ctx.restore();
  }

  drawCenterCore(ctx, r * 0.24, '#ffffff');
}

function drawCenterCore(ctx, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1.5, radius), 0, TAU);
  ctx.fill();
}
