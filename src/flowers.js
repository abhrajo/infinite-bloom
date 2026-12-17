import { TAU, clamp, easeOutBack, easeOutCubic, lerp } from './math.js';
import { getGlowSprite } from './glowCache.js';

/**
 * Curated botanical & bioluminescent palettes.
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
  // Cobalt Forget-Me-Not
  { outer: '#2563eb', inner: '#93c5fd', glow: 'rgba(96, 165, 250, 0.52)', core: '#fde047', noteIndex: 0 },
  // Crimson Ruby
  { outer: '#be123c', inner: '#fda4af', glow: 'rgba(244, 63, 94, 0.50)', core: '#fef08a', noteIndex: 3 },
  // Peach Apricot
  { outer: '#fb7185', inner: '#ffedd5', glow: 'rgba(253, 186, 116, 0.50)', core: '#fffbeb', noteIndex: 5 },
];

export const SPECIES = [
  'starlightLily',
  'cosmosDaisy',
  'velvetPeony',
  'lanternLotus',
  'lavenderSpire',
  'bellflower',
  'celestialPrism',
  'sunflower',
  'tulip',
  'sakuraCluster',
  'glowingDandelion',
  'moonOrchid',
];

/**
 * Draw flower stems, leaves, and petals without per-frame gradient allocations or composite switches.
 * Caches computed tip coordinates on the flower for the batched additive glow pass.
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
  const swayAngle = wObj.nx * localStrength * (0.20 + flower.stemHeight * 0.0038) + flutter + (flower.bendAngle || 0);

  const stemH = flower.stemHeight * (0.72 + 0.28 * easeOutCubic(openT));
  const tipX = flower.x + Math.sin(swayAngle) * stemH;
  const tipY = flower.y - Math.cos(swayAngle) * stemH + wObj.ny * localStrength * stemH * 0.16;

  flower._tipX = tipX;
  flower._tipY = tipY;
  flower._openT = openT;

  // Visual hierarchy: resting flowers sit calmly at 0.76 alpha; awakened/energized flowers pop at 1.0
  const calmDim = flower.awakened || flower.energy > 0.05 ? 1.0 : 0.76;
  ctx.globalAlpha = calmDim;

  // Ground shadow
  ctx.fillStyle = 'rgba(2, 6, 14, 0.28)';
  ctx.beginPath();
  ctx.ellipse(flower.x, flower.y + 2, flower.size * 0.45, flower.size * 0.16, 0, 0, TAU);
  ctx.fill();

  // Stem
  ctx.strokeStyle = flower.species === 'celestialPrism' ? '#2dd4bf' : mood.grassLight;
  ctx.lineWidth = Math.max(1.3, flower.size * 0.082);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(flower.x, flower.y);
  const ctrlX = flower.x + Math.sin(swayAngle * 0.4) * (stemH * 0.45);
  const ctrlY = flower.y - stemH * 0.55;
  ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
  ctx.stroke();

  // Leaves along stem
  if (flower.hasLeaves) {
    drawLeaf(ctx, lerp(flower.x, tipX, 0.35), lerp(flower.y, tipY, 0.35), -0.7 + swayAngle * 0.5, flower.size * 0.48, mood.grassLight);
    if (flower.size > 15) {
      drawLeaf(ctx, lerp(flower.x, tipX, 0.55), lerp(flower.y, tipY, 0.55), 0.75 + swayAngle * 0.5, flower.size * 0.4, mood.grassTip);
    }
  }

  // Blossom head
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
    case 'sunflower':
      drawSunflower(ctx, scale, openT, flower);
      break;
    case 'tulip':
      drawTulip(ctx, scale, openT, palette);
      break;
    case 'sakuraCluster':
      drawSakuraCluster(ctx, scale, openT, palette, flower);
      break;
    case 'glowingDandelion':
      drawGlowingDandelion(ctx, scale, openT, palette, flower, time);
      break;
    case 'moonOrchid':
      drawMoonOrchid(ctx, scale, openT, palette, flower);
      break;
    default:
      drawCosmosDaisy(ctx, scale, openT, palette, flower);
  }

  ctx.restore();
  ctx.globalAlpha = 1;
}

/**
 * Batched additive halo draw (called once inside a single 'lighter' composite block).
 */
export function drawFlowerGlow(ctx, flower, mood) {
  if (!flower.awakened && flower.energy < 0.06 && flower.species !== 'celestialPrism') return;
  const openT = flower._openT || 0;
  const intensity = ((flower.awakened ? 0.34 : 0.14) * openT + flower.energy * 0.58) * mood.ambientGlowBoost;
  if (intensity < 0.08) return;

  const palette = FLOWER_PALETTES[flower.paletteIdx];
  const glowR = flower.size * (1.1 + openT * 0.75 + flower.energy * 0.65);
  const sprite = getGlowSprite(palette.glow, false);

  ctx.globalAlpha = clamp(intensity * 0.52, 0, 0.72);
  ctx.drawImage(sprite, flower._tipX - glowR, flower._tipY - glowR, glowR * 2, glowR * 2);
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
  const w = r * 0.34 * spread;
  const len = r * (0.72 + 0.44 * openT);

  for (let i = 0; i < petals; i++) {
    const angle = (i / petals) * TAU + flower.rotOffset;
    ctx.save();
    ctx.rotate(angle);

    ctx.fillStyle = palette.outer;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.35, -w, len * 0.75, -w * 0.55, len, 0);
    ctx.bezierCurveTo(len * 0.75, w * 0.55, len * 0.35, w, 0, 0);
    ctx.fill();

    // Inner luminous petal vein
    ctx.fillStyle = palette.inner;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.32, -w * 0.48, len * 0.68, -w * 0.25, len * 0.9, 0);
    ctx.bezierCurveTo(len * 0.68, w * 0.25, len * 0.32, w * 0.48, 0, 0);
    ctx.fill();

    ctx.restore();
  }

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
  const len = r * (0.55 + 0.52 * openT);
  const w = r * (0.14 + 0.14 * openT);

  for (let i = 0; i < petals; i++) {
    const angle = (i / petals) * TAU + flower.rotOffset;
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = i % 2 === 0 ? palette.inner : palette.outer;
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

  const prevAlpha = ctx.globalAlpha;
  layers.forEach((layer, li) => {
    const layerOpen = clamp((openT - li * 0.12) / 0.88, 0.15, 1);
    const pr = r * layer.scale * (0.42 + 0.58 * layerOpen);
    ctx.globalAlpha = prevAlpha * layer.alpha;
    ctx.fillStyle = layer.color;
    for (let i = 0; i < layer.count; i++) {
      const a = (i / layer.count) * TAU + li * 0.52 + flower.rotOffset;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * pr * 0.44, Math.sin(a) * pr * 0.44, pr * 0.42, 0, TAU);
      ctx.fill();
    }
  });
  ctx.globalAlpha = prevAlpha;
  drawCenterCore(ctx, r * 0.22, palette.core);
}

function drawLanternLotus(ctx, r, openT, palette, flower) {
  const outerCount = 6;
  const len = r * (0.58 + 0.45 * openT);
  const w = r * (0.28 + 0.18 * openT);

  for (let i = 0; i < outerCount; i++) {
    const a = (i / outerCount) * TAU + flower.rotOffset;
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = palette.outer;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.5, -w, len, 0);
    ctx.quadraticCurveTo(len * 0.5, w, 0, 0);
    ctx.fill();

    ctx.fillStyle = palette.inner;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.36, -w * 0.52, len * 0.72, 0);
    ctx.quadraticCurveTo(len * 0.36, w * 0.52, 0, 0);
    ctx.fill();
    ctx.restore();
  }
  drawCenterCore(ctx, r * 0.28, '#fffef0');
}

function drawLavenderSpire(ctx, r, openT, palette, flower) {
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

function drawBellflower(ctx, r, openT, palette) {
  const bells = [
    { x: -r * 0.26, y: r * 0.14, rot: 0.35, s: 0.85 },
    { x: r * 0.24, y: -r * 0.08, rot: -0.3, s: 1.0 },
  ];
  bells.forEach((b) => {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);
    const br = r * 0.55 * b.s * (0.5 + 0.5 * openT);
    ctx.fillStyle = palette.inner;
    ctx.beginPath();
    ctx.moveTo(0, -br * 0.5);
    ctx.quadraticCurveTo(-br * 0.65, br * 0.2, -br * (0.48 + openT * 0.28), br * 0.85);
    ctx.quadraticCurveTo(0, br * 0.55, br * (0.48 + openT * 0.28), br * 0.85);
    ctx.quadraticCurveTo(br * 0.65, br * 0.2, 0, -br * 0.5);
    ctx.fill();

    ctx.fillStyle = palette.outer;
    ctx.beginPath();
    ctx.arc(0, -br * 0.15, br * 0.28, 0, TAU);
    ctx.fill();

    ctx.fillStyle = palette.core;
    ctx.beginPath();
    ctx.arc(0, br * 0.52, br * 0.16, 0, TAU);
    ctx.fill();
    ctx.restore();
  });
}

function drawCelestialPrism(ctx, r, openT, palette, flower, time) {
  if (openT > 0.3) {
    ctx.strokeStyle = `rgba(165, 243, 252, ${0.35 * openT})`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, r * (0.85 + Math.sin(time * 2.5 + flower.phase) * 0.08), 0, TAU);
    ctx.stroke();
  }

  const petals = 5;
  const len = r * (0.65 + 0.52 * openT);
  const w = r * (0.24 + 0.15 * openT);
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * TAU + time * 0.18 + flower.rotOffset;
    ctx.save();
    ctx.rotate(a);

    ctx.fillStyle = palette.outer;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.4, -w * 1.1, len * 0.85, -w * 0.35, len, 0);
    ctx.bezierCurveTo(len * 0.85, w * 0.35, len * 0.4, w * 1.1, 0, 0);
    ctx.fill();

    ctx.fillStyle = palette.inner;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.35, -w * 0.55, len * 0.72, -w * 0.2, len * 0.86, 0);
    ctx.bezierCurveTo(len * 0.72, w * 0.2, len * 0.35, w * 0.55, 0, 0);
    ctx.fill();

    ctx.restore();
  }

  drawCenterCore(ctx, r * 0.24, '#ffffff');
}

function drawSunflower(ctx, r, openT, flower) {
  const petals = 14;
  const ringScale = 0.55 + 0.55 * openT;
  const len = r * (0.65 + 0.5 * ringScale);
  const w = r * 0.145;

  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * TAU + flower.rotOffset;
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(r * 0.22, 0);
    ctx.quadraticCurveTo(len * 0.55, -w, len, 0);
    ctx.quadraticCurveTo(len * 0.55, w, r * 0.22, 0);
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = '#451a03';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.36, 0, TAU);
  ctx.fill();

  ctx.fillStyle = 'rgba(253, 224, 71, 0.72)';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + flower.rotOffset;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2, Math.max(0.9, r * 0.05), 0, TAU);
    ctx.fill();
  }
}

function drawTulip(ctx, r, openT, palette) {
  const spread = 0.3 + openT * 0.7;
  ctx.fillStyle = palette.outer;
  [-1, 1].forEach((side) => {
    ctx.save();
    ctx.rotate(side * 0.22 * spread);
    ctx.beginPath();
    ctx.moveTo(0, r * 0.35);
    ctx.bezierCurveTo(side * r * 0.75 * spread, r * 0.1, side * r * 0.65 * spread, -r * 0.65, side * r * 0.15, -r * 0.85);
    ctx.quadraticCurveTo(0, -r * 0.45, 0, r * 0.35);
    ctx.fill();
    ctx.restore();
  });

  ctx.fillStyle = palette.inner;
  ctx.beginPath();
  ctx.moveTo(0, r * 0.38);
  ctx.bezierCurveTo(-r * 0.48 * spread, -r * 0.15, -r * 0.32 * spread, -r * 0.88, 0, -r * 0.96);
  ctx.bezierCurveTo(r * 0.32 * spread, -r * 0.88, r * 0.48 * spread, -r * 0.15, 0, r * 0.38);
  ctx.fill();
}

function drawSakuraCluster(ctx, r, openT, palette, flower) {
  const miniBlooms = [
    { x: -r * 0.34, y: r * 0.12, s: 0.68, rot: flower.rotOffset },
    { x: r * 0.32, y: -r * 0.14, s: 0.78, rot: flower.rotOffset + 0.9 },
    { x: -r * 0.04, y: -r * 0.36, s: 0.62, rot: flower.rotOffset + 2.1 },
  ];
  miniBlooms.forEach((b) => {
    ctx.save();
    ctx.translate(b.x, b.y);
    const br = r * b.s * (0.45 + 0.55 * openT);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + b.rot;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = i % 2 === 0 ? palette.inner : palette.outer;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(br * 0.55, -br * 0.36, br * 0.85, -br * 0.12);
      ctx.lineTo(br * 0.7, 0);
      ctx.lineTo(br * 0.85, br * 0.12);
      ctx.quadraticCurveTo(br * 0.55, br * 0.36, 0, 0);
      ctx.fill();
      ctx.restore();
    }
    drawCenterCore(ctx, br * 0.18, palette.core);
    ctx.restore();
  });
}

function drawGlowingDandelion(ctx, r, openT, palette, flower, time) {
  const rays = 14;
  const puffR = r * (0.45 + 0.65 * openT);
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.55)';
  ctx.lineWidth = Math.max(0.8, r * 0.045);

  ctx.beginPath();
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * TAU + flower.rotOffset + Math.sin(time * 0.9 + i) * 0.03;
    const len = puffR * (i % 2 === 0 ? 1.0 : 0.78);
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
  }
  ctx.stroke();

  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * TAU + flower.rotOffset + Math.sin(time * 0.9 + i) * 0.03;
    const len = puffR * (i % 2 === 0 ? 1.0 : 0.78);
    ctx.fillStyle = i % 3 === 0 ? palette.inner : '#ffffff';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * len, Math.sin(a) * len, Math.max(1.0, r * 0.08), 0, TAU);
    ctx.fill();
  }
  drawCenterCore(ctx, r * 0.18, palette.core);
}

function drawMoonOrchid(ctx, r, openT, palette, flower) {
  const spread = 0.4 + 0.6 * openT;
  const wings = [
    { angle: -0.95, len: 1.05, w: 0.38, col: palette.outer },
    { angle: 0.95, len: 1.05, w: 0.38, col: palette.outer },
    { angle: -Math.PI * 0.5, len: 0.92, w: 0.32, col: palette.inner },
  ];
  wings.forEach((p) => {
    ctx.save();
    ctx.rotate(p.angle + flower.headTilt * 0.4);
    ctx.fillStyle = p.col;
    const len = r * p.len * spread;
    const w = r * p.w * spread;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.35, -w, len * 0.85, -w * 0.6, len, 0);
    ctx.bezierCurveTo(len * 0.85, w * 0.6, len * 0.35, w, 0, 0);
    ctx.fill();
    ctx.restore();
  });

  ctx.fillStyle = palette.core;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.28 * spread, r * 0.28 * spread, r * 0.36 * spread, 0, 0, TAU);
  ctx.fill();
  drawCenterCore(ctx, r * 0.15, '#ffffff');
}

function drawCenterCore(ctx, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1.5, radius), 0, TAU);
  ctx.fill();
}
