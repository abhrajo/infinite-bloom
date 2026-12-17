import { TAU, clamp, createRng, fbm2D, hash2D } from './math.js';
import { FLOWER_PALETTES, SPECIES } from './flowers.js?v=2';

export const CHUNK_SIZE = 440;

/**
 * Manages infinite deterministic procedural chunks of flowers, grass tufts,
 * ground biome washes, and user-planted persistent flowers.
 */
export class MeadowWorld {
  constructor() {
    this.chunks = new Map();
    this.plantedFlowers = [];
    this.maxCachedChunks = 80;
  }

  chunkKey(cx, cy) {
    return `${cx},${cy}`;
  }

  /**
   * Retrieve or deterministically generate a chunk at integer chunk coordinates (cx, cy).
   */
  getChunk(cx, cy) {
    const key = this.chunkKey(cx, cy);
    let chunk = this.chunks.get(key);
    if (chunk) {
      chunk.lastUsed = performance.now();
      return chunk;
    }

    chunk = this.generateChunk(cx, cy);
    this.chunks.set(key, chunk);

    // Prune distant/old chunks if cache grows large (only keep chunks with bloomed memory or recent visits)
    if (this.chunks.size > this.maxCachedChunks) {
      this.pruneChunks();
    }

    return chunk;
  }

  pruneChunks() {
    let oldestKey = null;
    let oldestTime = Infinity;
    for (const [key, ch] of this.chunks.entries()) {
      if (ch.lastUsed < oldestTime) {
        oldestTime = ch.lastUsed;
        oldestKey = key;
      }
    }
    if (oldestKey) {
      this.chunks.delete(oldestKey);
    }
  }

  generateChunk(cx, cy) {
    const seed = ((cx * 73856093) ^ (cy * 19349663) ^ 0x9e3779b9) | 0;
    const rng = createRng(seed);
    const originX = cx * CHUNK_SIZE;
    const originY = cy * CHUNK_SIZE;

    // Sample macro biome fields so regions of the infinite meadow feel distinct
    const midX = (originX + CHUNK_SIZE * 0.5) * 0.0014;
    const midY = (originY + CHUNK_SIZE * 0.5) * 0.0014;
    const biomeDensity = fbm2D(midX, midY, 2, 101);
    const biomeHueShift = fbm2D(midX + 12.4, midY - 7.1, 2, 307);
    const isCelestialGlade = fbm2D(midX - 5.2, midY + 9.3, 2, 509) > 0.66;

    // Ground soft luminous moss/clearing blobs
    const groundBlobs = [];
    const blobCount = 2 + Math.floor(rng() * 3);
    for (let i = 0; i < blobCount; i++) {
      groundBlobs.push({
        x: originX + rng() * CHUNK_SIZE,
        y: originY + rng() * CHUNK_SIZE,
        r: 95 + rng() * 140,
        variant: rng() > 0.5 ? 'A' : 'B',
      });
    }

    // Grass tufts
    const grass = [];
    const grassCount = Math.floor(38 + biomeDensity * 36);
    for (let i = 0; i < grassCount; i++) {
      const gx = originX + rng() * CHUNK_SIZE;
      const gy = originY + rng() * CHUNK_SIZE;
      const blades = 2 + Math.floor(rng() * 3);
      grass.push({
        x: gx,
        y: gy,
        height: 16 + rng() * 24,
        blades,
        phase: rng() * TAU,
        lean: (rng() - 0.5) * 0.35,
        tone: rng(),
      });
    }

    // Flowers
    const flowers = [];
    const flowerCount = Math.floor(24 + biomeDensity * 34);
    const primaryPalette = Math.floor(biomeHueShift * (FLOWER_PALETTES.length - 1));

    for (let i = 0; i < flowerCount; i++) {
      const fx = originX + rng() * CHUNK_SIZE;
      const fy = originY + rng() * CHUNK_SIZE;

      // Local clustering via noise
      const localFertility = fbm2D(fx * 0.005, fy * 0.005, 2, 777);
      if (localFertility < 0.24 && rng() > 0.35) continue;

      // Choose species
      let speciesIdx;
      if (isCelestialGlade && rng() < 0.24) {
        speciesIdx = 6; // celestialPrism
      } else {
        const pick = rng();
        if (pick < 0.2) speciesIdx = 0;
        else if (pick < 0.4) speciesIdx = 1;
        else if (pick < 0.57) speciesIdx = 2;
        else if (pick < 0.72) speciesIdx = 3;
        else if (pick < 0.86) speciesIdx = 4;
        else if (pick < 0.97) speciesIdx = 5;
        else speciesIdx = 6;
      }

      // Choose palette: biased toward regional biome palette with vibrant wildflower variety
      let paletteIdx;
      if (speciesIdx === 6 && rng() < 0.65) {
        paletteIdx = 8; // Magenta Prism / iridescent
      } else if (rng() < 0.52) {
        paletteIdx = primaryPalette;
      } else if (rng() < 0.78) {
        paletteIdx = (primaryPalette + 1 + Math.floor(rng() * 2)) % (FLOWER_PALETTES.length - 1);
      } else {
        paletteIdx = Math.floor(rng() * FLOWER_PALETTES.length);
      }

      const initialBloom = 0.22 + rng() * 0.62;
      const size = (speciesIdx === 6 ? 19 : 13) + rng() * 14;

      flowers.push({
        id: `${cx}:${cy}:${i}`,
        x: fx,
        y: fy,
        species: SPECIES[speciesIdx],
        paletteIdx,
        size,
        stemHeight: 14 + rng() * 24,
        hasLeaves: rng() > 0.28,
        petalCount: 8 + Math.floor(rng() * 6),
        rotOffset: rng() * TAU,
        headTilt: (rng() - 0.5) * 0.24,
        phase: rng() * TAU,
        bloom: initialBloom,
        baseBloom: initialBloom,
        targetBloom: initialBloom,
        energy: 0,
        awakened: false,
        autoCycleSpeed: 0.25 + rng() * 0.45,
        autoCycleOffset: rng() * TAU,
      });
    }

    // Tiny glowing dew motes / mushrooms on the ground
    const dewDrops = [];
    const dewCount = 4 + Math.floor(rng() * 6);
    for (let i = 0; i < dewCount; i++) {
      dewDrops.push({
        x: originX + rng() * CHUNK_SIZE,
        y: originY + rng() * CHUNK_SIZE,
        r: 1.5 + rng() * 2.4,
        phase: rng() * TAU,
        hue: hash2D(cx + i, cy - i, 99) > 0.5 ? '#a5f3fc' : '#fde68a',
      });
    }

    return {
      cx,
      cy,
      lastUsed: performance.now(),
      groundBlobs,
      grass,
      flowers,
      dewDrops,
    };
  }

  /**
   * Plant a custom user-created flower anywhere in the infinite meadow.
   */
  plantFlower(x, y, forceCelestial = false) {
    const speciesIdx = forceCelestial
      ? 6
      : Math.floor(Math.random() * SPECIES.length);
    const paletteIdx =
      speciesIdx === 6
        ? 8
        : Math.floor(Math.random() * FLOWER_PALETTES.length);

    const flower = {
      id: `planted:${performance.now()}:${Math.random()}`,
      x,
      y,
      species: SPECIES[speciesIdx],
      paletteIdx,
      size: 18 + Math.random() * 14,
      stemHeight: 18 + Math.random() * 22,
      hasLeaves: true,
      petalCount: 9 + Math.floor(Math.random() * 5),
      rotOffset: Math.random() * TAU,
      headTilt: (Math.random() - 0.5) * 0.2,
      phase: Math.random() * TAU,
      bloom: 0.06,
      baseBloom: 0.92,
      targetBloom: 1.24,
      energy: 1.0,
      awakened: true,
      autoCycleSpeed: 0.35,
      autoCycleOffset: Math.random() * TAU,
      isPlanted: true,
    };

    this.plantedFlowers.push(flower);
    // Keep memory bounded while allowing thousands of planted blooms
    if (this.plantedFlowers.length > 1800) {
      this.plantedFlowers.shift();
    }
    return flower;
  }

  /**
   * Returns all active chunks intersecting the viewport + margin.
   */
  getVisibleChunks(camX, camY, viewW, viewH, margin = 160) {
    const left = camX - viewW * 0.5 - margin;
    const right = camX + viewW * 0.5 + margin;
    const top = camY - viewH * 0.5 - margin;
    const bottom = camY + viewH * 0.5 + margin;

    const minCX = Math.floor(left / CHUNK_SIZE);
    const maxCX = Math.floor(right / CHUNK_SIZE);
    const minCY = Math.floor(top / CHUNK_SIZE);
    const maxCY = Math.floor(bottom / CHUNK_SIZE);

    const list = [];
    for (let cy = minCY; cy <= maxCY; cy++) {
      for (let cx = minCX; cx <= maxCX; cx++) {
        list.push(this.getChunk(cx, cy));
      }
    }
    return list;
  }

  /**
   * Draw grass tuft with dynamic directional wind + rolling gust waves + cursor push.
   */
  drawGrassTuft(ctx, tuft, time, wind, cursorWorldX, cursorWorldY, cursorActive, mood) {
    let localPushX = 0;
    let localPushY = 0;
    if (cursorActive) {
      const dx = tuft.x - cursorWorldX;
      const dy = tuft.y - cursorWorldY;
      const d2 = dx * dx + dy * dy;
      if (d2 < 14000) {
        const d = Math.sqrt(d2) || 1;
        const falloff = 1 - d / 118;
        localPushX = (dx / d) * falloff * 0.85;
        localPushY = (dy / d) * falloff * 0.25;
      }
    }

    const gustWave = Math.sin((tuft.x * wind.nx + tuft.y * wind.ny) * 0.0055 - wind.wavePhase);
    const localStrength = wind.strength * (0.7 + 0.42 * gustWave);
    const flutter = Math.sin(time * (1.7 + wind.strength * 1.6) + tuft.phase) * (0.08 + wind.strength * 0.13);

    const swayX = wind.nx * localStrength * 0.62 + flutter + localPushX;
    const swayY = wind.ny * localStrength * 0.24 + localPushY;

    ctx.strokeStyle = tuft.tone > 0.65 ? mood.grassTip : tuft.tone > 0.25 ? mood.grassLight : mood.grassDark;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';

    for (let b = 0; b < tuft.blades; b++) {
      const spread = (b - (tuft.blades - 1) * 0.5) * 4.5;
      const h = tuft.height * (0.78 + (b % 2) * 0.24);
      const bx = tuft.x + spread;
      const by = tuft.y;
      const tipX = bx + (tuft.lean + swayX + spread * 0.03) * h;
      const tipY = by - h + swayY * h * 0.55;

      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + swayX * h * 0.3, by - h * 0.55 + swayY * h * 0.2, tipX, tipY);
      ctx.stroke();
    }
  }
}

export function drawBloomRipple(ctx, ripple) {
  const t = clamp(ripple.age / ripple.duration, 0, 1);
  const r = ripple.maxRadius * (1 - Math.pow(1 - t, 3));
  const alpha = (1 - t) * 0.55;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = `rgba(255, 240, 178, ${alpha})`;
  ctx.lineWidth = 2.4 * (1 - t) + 0.6;
  ctx.beginPath();
  ctx.arc(ripple.x, ripple.y, r, 0, TAU);
  ctx.stroke();

  if (t < 0.7) {
    ctx.strokeStyle = `rgba(165, 243, 252, ${alpha * 0.65})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(ripple.x, ripple.y, r * 0.68, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}
