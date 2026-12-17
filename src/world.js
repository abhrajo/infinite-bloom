import { TAU, clamp, createRng, fbm2D, hash2D } from './math.js';
import { FLOWER_PALETTES, SPECIES } from './flowers.js?v=7';
import { getGlowSprite } from './glowCache.js';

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

    // Grass tufts across short mossy turf, medium grass, and tall swaying reeds
    const grass = [];
    const grassCount = Math.floor(46 + biomeDensity * 42);
    for (let i = 0; i < grassCount; i++) {
      const gx = originX + rng() * CHUNK_SIZE;
      const gy = originY + rng() * CHUNK_SIZE;
      const tierPick = rng();
      let height;
      let blades;
      let width;
      let hasPlume = false;

      if (tierPick < 0.34) {
        // Short mossy grass & clover sprouts
        height = 6 + rng() * 8;
        blades = 3 + Math.floor(rng() * 3);
        width = 1.15;
      } else if (tierPick < 0.80) {
        // Mid-height meadow grass
        height = 16 + rng() * 16;
        blades = 2 + Math.floor(rng() * 3);
        width = 1.5;
      } else {
        // Tall wild reeds & meadow plumes
        height = 34 + rng() * 26;
        blades = 2 + Math.floor(rng() * 2);
        width = 1.9;
        hasPlume = rng() < 0.45;
      }

      grass.push({
        x: gx,
        y: gy,
        height,
        blades,
        width,
        hasPlume,
        phase: rng() * TAU,
        lean: (rng() - 0.5) * 0.38,
        tone: rng(),
      });
    }

    // Flowers across all 12 species and 3 distinct natural size tiers (with calmer spacing)
    const flowers = [];
    const flowerCount = Math.floor(21 + biomeDensity * 28);
    const primaryPalette = Math.floor(biomeHueShift * (FLOWER_PALETTES.length - 1));

    for (let i = 0; i < flowerCount; i++) {
      const fx = originX + rng() * CHUNK_SIZE;
      const fy = originY + rng() * CHUNK_SIZE;

      // Local clustering via noise
      const localFertility = fbm2D(fx * 0.005, fy * 0.005, 2, 777);
      if (localFertility < 0.24 && rng() > 0.35) continue;

      // Choose species across all 12 botanical varieties
      let speciesIdx;
      if (isCelestialGlade && rng() < 0.22) {
        speciesIdx = 6; // celestialPrism
      } else {
        const pick = rng();
        if (pick < 0.11) speciesIdx = 0;       // starlightLily
        else if (pick < 0.22) speciesIdx = 1;  // cosmosDaisy
        else if (pick < 0.32) speciesIdx = 2;  // velvetPeony
        else if (pick < 0.41) speciesIdx = 3;  // lanternLotus
        else if (pick < 0.50) speciesIdx = 4;  // lavenderSpire
        else if (pick < 0.58) speciesIdx = 5;  // bellflower
        else if (pick < 0.62) speciesIdx = 6;  // celestialPrism
        else if (pick < 0.71) speciesIdx = 7;  // sunflower
        else if (pick < 0.80) speciesIdx = 8;  // tulip
        else if (pick < 0.88) speciesIdx = 9;  // sakuraCluster
        else if (pick < 0.94) speciesIdx = 10; // glowingDandelion
        else speciesIdx = 11;                  // moonOrchid
      }

      // Choose palette: biased toward regional biome palette with vibrant wildflower variety
      let paletteIdx;
      if (speciesIdx === 6 && rng() < 0.6) {
        paletteIdx = 8; // Magenta Prism / iridescent
      } else if (speciesIdx === 7 && rng() < 0.75) {
        paletteIdx = 5; // Sunburst Gold for most sunflowers
      } else if (rng() < 0.48) {
        paletteIdx = primaryPalette;
      } else if (rng() < 0.78) {
        paletteIdx = (primaryPalette + 1 + Math.floor(rng() * 2)) % (FLOWER_PALETTES.length - 1);
      } else {
        paletteIdx = Math.floor(rng() * FLOWER_PALETTES.length);
      }

      const initialBloom = 0.22 + rng() * 0.62;

      // Natural botanical size tiers: tiny ground blossoms, medium wildflowers, and tall grand blooms
      const sizeTier = rng();
      let size;
      let stemHeight;
      if (sizeTier < 0.28) {
        size = 7 + rng() * 4.8;
        stemHeight = 6 + rng() * 9;
      } else if (sizeTier < 0.78) {
        size = 13.5 + rng() * 10;
        stemHeight = 16 + rng() * 18;
      } else {
        size = 25 + rng() * 13;
        stemHeight = 34 + rng() * 24;
      }

      // Tall species like sunflowers, prisms & spires look extra majestic when large
      if (speciesIdx === 7 || speciesIdx === 6) {
        size *= 1.12;
        stemHeight *= 1.15;
      }

      flowers.push({
        id: `${cx}:${cy}:${i}`,
        x: fx,
        y: fy,
        species: SPECIES[speciesIdx],
        paletteIdx,
        size,
        stemHeight,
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

    // Rare deterministic landmarks (~9% of chunks so discoveries feel special)
    let landmark = null;
    const landmarkRoll = hash2D(cx, cy, 9001);
    if (landmarkRoll > 0.91) {
      const lx = originX + 110 + rng() * (CHUNK_SIZE - 220);
      const ly = originY + 110 + rng() * (CHUNK_SIZE - 220);
      if (landmarkRoll > 0.97) {
        // Moonlit Dew Pool
        landmark = {
          type: 'dewPool',
          x: lx,
          y: ly,
          rx: 54 + rng() * 34,
          ry: 34 + rng() * 20,
          phase: rng() * TAU,
          ripples: [],
          cooldown: 0,
        };
      } else if (landmarkRoll > 0.94) {
        // Spirit Lantern Shrine
        const lanterns = [];
        const lCount = 2 + Math.floor(rng() * 2);
        for (let k = 0; k < lCount; k++) {
          const a = (k / lCount) * TAU + rng() * 0.6;
          lanterns.push({
            ox: Math.cos(a) * (24 + rng() * 18),
            oy: Math.sin(a) * (16 + rng() * 12),
            leanX: 0,
            leanY: 0,
            glowBoost: 0,
            phase: rng() * TAU,
          });
        }
        landmark = {
          type: 'lanternShrine',
          x: lx,
          y: ly,
          r: 42 + rng() * 14,
          lanterns,
        };
      } else {
        // Glowing Mushroom Fairy Ring
        const shrooms = [];
        const count = 8 + Math.floor(rng() * 5);
        const ringR = 36 + rng() * 22;
        for (let k = 0; k < count; k++) {
          const a = (k / count) * TAU + (rng() - 0.5) * 0.25;
          shrooms.push({
            x: lx + Math.cos(a) * ringR,
            y: ly + Math.sin(a) * ringR * 0.72,
            size: 3.2 + rng() * 3.4,
            hue: rng() > 0.5 ? '#67e8f9' : '#c084fc',
            glowBoost: 0,
            cooldown: 0,
            phase: rng() * TAU,
          });
        }
        landmark = {
          type: 'fairyRing',
          x: lx,
          y: ly,
          r: ringR,
          shrooms,
        };
      }
    }

    return {
      cx,
      cy,
      lastUsed: performance.now(),
      groundBlobs,
      grass,
      flowers,
      dewDrops,
      landmark,
    };
  }

  /**
   * Plant a custom user-created flower anywhere in the infinite meadow.
   */
  plantFlower(x, y, preferredSpecies = 'random') {
    let speciesIdx;
    if (preferredSpecies && preferredSpecies !== 'random') {
      const found = SPECIES.indexOf(preferredSpecies);
      speciesIdx = found >= 0 ? found : Math.floor(Math.random() * SPECIES.length);
    } else {
      speciesIdx = Math.floor(Math.random() * SPECIES.length);
    }
    const paletteIdx =
      speciesIdx === 6
        ? 8
        : speciesIdx === 7 && Math.random() < 0.75
          ? 5
          : Math.floor(Math.random() * FLOWER_PALETTES.length);

    const flower = {
      id: `planted:${performance.now()}:${Math.random()}`,
      x,
      y,
      species: SPECIES[speciesIdx],
      paletteIdx,
      size: 13 + Math.random() * 22,
      stemHeight: 15 + Math.random() * 32,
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
    ctx.lineWidth = tuft.width || 1.6;
    ctx.lineCap = 'round';

    const spreadScale = tuft.height < 14 ? 3.2 : tuft.height > 34 ? 5.6 : 4.5;
    for (let b = 0; b < tuft.blades; b++) {
      const spread = (b - (tuft.blades - 1) * 0.5) * spreadScale;
      const h = tuft.height * (0.76 + (b % 2) * 0.26);
      const bx = tuft.x + spread;
      const by = tuft.y;
      const tipX = bx + (tuft.lean + swayX + spread * 0.025) * h;
      const tipY = by - h + swayY * h * 0.55;

      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + swayX * h * 0.3, by - h * 0.55 + swayY * h * 0.2, tipX, tipY);
      ctx.stroke();

      // Delicate feathery reed tip on tall meadow grasses
      if (tuft.hasPlume && b === 0) {
        ctx.fillStyle = mood.grassTip;
        ctx.beginPath();
        ctx.ellipse(tipX, tipY, 1.8, 3.6, swayX * 0.6, 0, TAU);
        ctx.fill();
      }
    }
  }
}

export function drawLandmark(ctx, lm, time, mood) {
  if (!lm) return;

  if (lm.type === 'dewPool') {
    ctx.save();
    ctx.translate(lm.x, lm.y);

    // Outer mossy bank glow
    const bankGrad = ctx.createRadialGradient(0, 0, lm.rx * 0.4, 0, 0, lm.rx * 1.35);
    bankGrad.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
    bankGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = bankGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, lm.rx * 1.35, lm.ry * 1.35, 0, 0, TAU);
    ctx.fill();

    // Moonlit reflective water surface
    const waterGrad = ctx.createRadialGradient(-lm.rx * 0.2, -lm.ry * 0.2, 4, 0, 0, lm.rx);
    waterGrad.addColorStop(0, 'rgba(186, 230, 253, 0.34)');
    waterGrad.addColorStop(0.55, 'rgba(14, 116, 144, 0.48)');
    waterGrad.addColorStop(1, 'rgba(15, 23, 42, 0.72)');
    ctx.fillStyle = waterGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, lm.rx, lm.ry, 0, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.28)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Gentle ambient expanding ripple + interactive cursor ripples
    const rT = ((time * 0.35 + lm.phase) % 1);
    ctx.strokeStyle = `rgba(224, 242, 254, ${(1 - rT) * 0.32})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, lm.rx * (0.2 + rT * 0.65), lm.ry * (0.2 + rT * 0.65), 0, 0, TAU);
    ctx.stroke();

    if (lm.ripples) {
      for (const r of lm.ripples) {
        const p = r.age / r.life;
        const radiusScale = 0.12 + p * 0.62;
        ctx.strokeStyle = `rgba(186, 230, 253, ${(1 - p) * 0.65})`;
        ctx.lineWidth = 1.4 * (1 - p) + 0.5;
        ctx.beginPath();
        ctx.ellipse(r.ox, r.oy, lm.rx * radiusScale, lm.ry * radiusScale, 0, 0, TAU);
        ctx.stroke();
      }
    }

    ctx.restore();
    return;
  }

  if (lm.type === 'fairyRing') {
    ctx.save();
    // Soft luminescent moss circle
    const ringGrad = ctx.createRadialGradient(lm.x, lm.y, lm.r * 0.3, lm.x, lm.y, lm.r * 1.45);
    ringGrad.addColorStop(0, 'rgba(167, 139, 250, 0.14)');
    ringGrad.addColorStop(0.7, 'rgba(56, 189, 248, 0.10)');
    ringGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = ringGrad;
    ctx.beginPath();
    ctx.ellipse(lm.x, lm.y, lm.r * 1.45, lm.r * 1.1, 0, 0, TAU);
    ctx.fill();

    for (const m of lm.shrooms) {
      const pulse = 0.6 + 0.4 * Math.sin(time * 2.1 + m.phase) + (m.glowBoost || 0) * 0.85;
      // Stem
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(m.x, m.y - m.size * 1.15);
      ctx.stroke();

      // Glowing cap halo via cached sprite
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp(0.35 * pulse, 0, 0.88);
      const haloR = m.size * (2.2 + (m.glowBoost || 0) * 1.3);
      ctx.drawImage(getGlowSprite(m.hue, false), m.x - haloR, m.y - m.size * 1.2 - haloR, haloR * 2, haloR * 2);
      ctx.restore();

      // Cap
      ctx.fillStyle = m.hue;
      ctx.beginPath();
      ctx.arc(m.x, m.y - m.size * 1.15, m.size * (1 + (m.glowBoost || 0) * 0.18), Math.PI, TAU);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (lm.type === 'lanternShrine') {
    ctx.save();
    // Mossy stone circle base
    const baseGrad = ctx.createRadialGradient(lm.x, lm.y, 4, lm.x, lm.y, lm.r * 1.4);
    baseGrad.addColorStop(0, 'rgba(253, 224, 71, 0.16)');
    baseGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    ctx.arc(lm.x, lm.y, lm.r * 1.4, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = 'rgba(253, 230, 138, 0.25)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(lm.x, lm.y, lm.r, lm.r * 0.65, 0, 0, TAU);
    ctx.stroke();

    // Floating warm spirit lanterns (lean curiously toward cursor when approached)
    for (const l of lm.lanterns) {
      const bobY = Math.sin(time * 1.5 + l.phase) * 5;
      const lx = lm.x + l.ox + (l.leanX || 0) + Math.cos(time * 0.8 + l.phase) * 3;
      const ly = lm.y + l.oy + (l.leanY || 0) - 16 + bobY;
      const boost = l.glowBoost || 0;
      const haloR = 22 + boost * 10;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp(0.72 + boost * 0.25, 0, 0.96);
      ctx.drawImage(getGlowSprite('rgba(251, 191, 36, 0.55)', true), lx - haloR, ly - haloR, haloR * 2, haloR * 2);
      ctx.restore();

      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.roundRect(lx - 3.5, ly - 5, 7, 10, 3);
      ctx.fill();
    }
    ctx.restore();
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
