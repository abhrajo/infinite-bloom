import { TAU, clamp, lerp } from './math.js';
import { FLOWER_PALETTES } from './flowers.js?v=7';
import { getGlowSprite } from './glowCache.js';

/**
 * Manages bioluminescent fireflies that drift across the infinite meadow,
 * wrap seamlessly around the camera, and swirl playfully around the cursor.
 */
export class FireflySystem {
  constructor(count = 115) {
    this.count = count;
    this.flies = [];
    this.initialized = false;
    this.wordScale = 1;
  }

  init(camX, camY, viewW, viewH) {
    this.flies = [];
    const spanW = viewW + 320;
    const spanH = viewH + 320;
    for (let i = 0; i < this.count; i++) {
      this.flies.push(this.createFly(
        camX + (Math.random() - 0.5) * spanW,
        camY + (Math.random() - 0.5) * spanH,
        false
      ));
    }
    this.initialized = true;
  }

  createFly(x, y, isExtra = false) {
    return {
      x,
      y,
      vx: (Math.random() - 0.5) * 24,
      vy: (Math.random() - 0.5) * 24,
      wanderAngle: Math.random() * TAU,
      size: 1.8 + Math.random() * 2.4,
      pulsePhase: Math.random() * TAU,
      pulseSpeed: 1.1 + Math.random() * 1.8,
      colorIdx: Math.floor(Math.random() * 3),
      depth: 0.75 + Math.random() * 0.55,
      excitement: 0,
      trail: [],
      targetOffset: null,
      isExtra,
      releasing: false,
      releaseDelay: 0,
      fadeAge: 0,
      fadeLife: 0,
    };
  }

  setWordTargets(targets, camX, camY, viewW, viewH, particleScale = 1) {
    this.wordScale = particleScale;
    if (!this.initialized) {
      this.init(camX, camY, viewW, viewH);
    }
    // Keep a healthy flock wandering freely around the meadow while the word is formed
    const freeAmbient = Math.min(85, Math.floor(this.count * 0.65));
    const totalNeeded = freeAmbient + targets.length;

    while (this.flies.length < totalNeeded) {
      this.flies.push(
        this.createFly(
          camX + (Math.random() - 0.5) * (viewW + 120),
          camY + (Math.random() - 0.5) * (viewH + 120),
          true
        )
      );
    }
    for (let i = 0; i < this.flies.length; i++) {
      const f = this.flies[i];
      f.releasing = false;
      f.releaseDelay = 0;
      f.fadeAge = 0;
      f.fadeLife = 0;
      if (i >= freeAmbient && i < totalNeeded) {
        f.targetOffset = targets[i - freeAmbient];
        f.excitement = 0.9;
      } else {
        f.targetOffset = null;
      }
    }
  }

  clearWordTargets(wind = { nx: 1, ny: 0 }) {
    // Stagger disintegration smoothly across the word along the wind direction
    let minProj = Infinity;
    let maxProj = -Infinity;
    for (const f of this.flies) {
      if (!f.targetOffset) continue;
      const proj = f.targetOffset.ox * wind.nx + f.targetOffset.oy * wind.ny;
      if (proj < minProj) minProj = proj;
      if (proj > maxProj) maxProj = proj;
    }
    const span = Math.max(1, maxProj - minProj);

    for (const f of this.flies) {
      if (f.targetOffset) {
        const proj = f.targetOffset.ox * wind.nx + f.targetOffset.oy * wind.ny;
        const norm = (proj - minProj) / span;
        f.releasing = true;
        f.releaseDelay = norm * 0.55 + Math.random() * 0.25;
      }
    }
  }

  scatterFrom(wx, wy, radius = 190) {
    const r2 = radius * radius;
    for (const f of this.flies) {
      const dx = f.x - wx;
      const dy = f.y - wy;
      const d2 = dx * dx + dy * dy;
      if (d2 < r2 && d2 > 1) {
        const d = Math.sqrt(d2);
        const strength = (1 - d / radius) * 240;
        f.vx += (dx / d) * strength;
        f.vy += (dy / d) * strength;
        f.excitement = 1.0;
      }
    }
  }

  update(dt, time, camX, camY, viewW, viewH, cursorWorldX, cursorWorldY, cursorSpeed, cursorActive, wind = { nx: 1, ny: 0 }) {
    if (!this.initialized) {
      this.init(camX, camY, viewW, viewH);
    }

    const halfW = (viewW + 340) * 0.5;
    const halfH = (viewH + 340) * 0.5;

    for (let i = this.flies.length - 1; i >= 0; i--) {
      const f = this.flies[i];

      if (f.fadeLife > 0) {
        f.fadeAge += dt;
        if (f.fadeAge >= f.fadeLife) {
          this.flies.splice(i, 1);
          continue;
        }
      }

      if (f.targetOffset && f.releasing) {
        f.releaseDelay -= dt;
        if (f.releaseDelay <= 0) {
          f.targetOffset = null;
          f.releasing = false;
          const gust = 36 + Math.random() * 54;
          f.vx += wind.nx * gust + (Math.random() - 0.5) * 48;
          f.vy += wind.ny * gust + (Math.random() - 0.5) * 48;
          if (f.isExtra) {
            f.fadeLife = 1.6 + Math.random() * 1.4;
            f.fadeAge = 0;
          }
        }
      }

      if (f.targetOffset) {
        // Coherent meadow breeze wave + subtle per-firefly hover so strokes breathe organically
        const breezeX = Math.cos(time * 1.2 + f.targetOffset.oy * 0.028) * 1.4;
        const breezeY = Math.sin(time * 1.5 + f.targetOffset.ox * 0.022) * 2.2;
        const tx = camX + f.targetOffset.ox + breezeX + Math.cos(time * 2.2 + f.targetOffset.phase) * 0.65;
        const ty = camY + f.targetOffset.oy + breezeY + Math.sin(time * 2.5 + f.targetOffset.phase) * 0.65;
        const dx = tx - f.x;
        const dy = ty - f.y;
        const dist = Math.hypot(dx, dy);

        // Spring pull with slight tangential swirl while traveling
        const spring = dist > 36 ? 11.5 : 18.0;
        f.vx += dx * spring * dt;
        f.vy += dy * spring * dt;
        if (dist > 32) {
          f.vx += (-dy / dist) * 70 * dt;
          f.vy += (dx / dist) * 70 * dt;
        }

        // Interactive cursor ripple even while formed into a word
        if (cursorActive) {
          const cdx = f.x - cursorWorldX;
          const cdy = f.y - cursorWorldY;
          const cd2 = cdx * cdx + cdy * cdy;
          if (cd2 < 85 * 85 && cd2 > 1) {
            const cd = Math.sqrt(cd2);
            const push = (1 - cd / 85) * 320;
            f.vx += (cdx / cd) * push * dt;
            f.vy += (cdy / cd) * push * dt;
          }
        }

        const drag = Math.pow(0.018, dt);
        f.vx *= drag;
        f.vy *= drag;
        f.excitement = lerp(f.excitement, dist < 18 ? 0.95 : 0.72, clamp(dt * 4, 0, 1));
        f.x += f.vx * dt;
        f.y += f.vy * dt;

        if (dist > 10) {
          f.trail.push({ x: f.x, y: f.y });
          if (f.trail.length > 5) f.trail.shift();
        } else if (f.trail.length > 0) {
          f.trail.length = 0;
        }
        continue;
      }

      // Smooth wandering steering
      f.wanderAngle += (Math.random() - 0.5) * 3.2 * dt;
      const baseSpeed = 16 + f.depth * 14;
      f.vx += Math.cos(f.wanderAngle) * baseSpeed * dt * 1.6;
      f.vy += Math.sin(f.wanderAngle) * baseSpeed * dt * 1.6;

      // Gentle upward/wind drift
      f.vx += Math.sin(time * 0.4 + f.pulsePhase) * 6 * dt;
      f.vy += Math.cos(time * 0.35 + f.pulsePhase) * 5 * dt;

      // Playful cursor attraction & orbital swirl
      if (cursorActive) {
        const dx = cursorWorldX - f.x;
        const dy = cursorWorldY - f.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 320 * 320 && d2 > 16) {
          const d = Math.sqrt(d2);
          const influence = 1 - d / 320;
          // Tangential swirl + gentle pull toward an orbit ring (~58px)
          const radialPull = d > 58 ? 1 : -0.7;
          const nx = dx / d;
          const ny = dy / d;
          const tx = -ny;
          const ty = nx;

          const attractForce = (75 + Math.min(cursorSpeed * 0.25, 110)) * influence;
          f.vx += (nx * radialPull * 0.72 + tx * 0.85) * attractForce * dt;
          f.vy += (ny * radialPull * 0.72 + ty * 0.85) * attractForce * dt;
          f.excitement = Math.max(f.excitement, influence * 0.85);
        }
      }

      // Damping
      const drag = Math.pow(0.28, dt);
      f.vx *= drag;
      f.vy *= drag;
      f.excitement = Math.max(0, f.excitement - dt * 0.75);

      f.x += f.vx * dt;
      f.y += f.vy * dt;

      // Wrap around camera seamlessly so fireflies exist everywhere infinitely
      let wrapped = false;
      if (f.x < camX - halfW) { f.x += halfW * 2; wrapped = true; }
      else if (f.x > camX + halfW) { f.x -= halfW * 2; wrapped = true; }
      if (f.y < camY - halfH) { f.y += halfH * 2; wrapped = true; }
      else if (f.y > camY + halfH) { f.y -= halfH * 2; wrapped = true; }

      if (wrapped) {
        f.trail.length = 0;
      } else {
        f.trail.push({ x: f.x, y: f.y });
        if (f.trail.length > 6) f.trail.shift();
      }
    }
  }

  draw(ctx, time, mood) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const f of this.flies) {
      const palette = mood.fireflyColors[f.colorIdx % mood.fireflyColors.length];
      const pulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(time * f.pulseSpeed + f.pulsePhase));
      const brightness = clamp(pulse + f.excitement * 0.45, 0.15, 1.25);

      const fadeMul = f.fadeLife > 0 ? Math.max(0, 1 - Math.pow(f.fadeAge / f.fadeLife, 1.8)) : 1;

      // Soft ribbon trail
      if (f.trail.length > 1) {
        ctx.strokeStyle = palette.glow;
        ctx.lineWidth = f.size * 0.55;
        ctx.globalAlpha = 0.22 * brightness * fadeMul;
        ctx.beginPath();
        ctx.moveTo(f.trail[0].x, f.trail[0].y);
        for (let i = 1; i < f.trail.length; i++) {
          ctx.lineTo(f.trail[i].x, f.trail[i].y);
        }
        ctx.stroke();
      }

      // Outer bioluminescent halo via pre-baked sprite (zero gradient allocations per frame)
      const inWord = Boolean(f.targetOffset);
      const ws = inWord ? this.wordScale : 1;
      const haloR = inWord
        ? f.size * ws * (2.0 + brightness * 0.85)
        : f.size * (5.2 + brightness * 4.5);
      const sprite = getGlowSprite(palette.glow, true);

      ctx.globalAlpha = clamp((inWord ? 0.30 : 0.72) * brightness * fadeMul, 0, 0.94);
      ctx.drawImage(sprite, f.x - haloR, f.y - haloR, haloR * 2, haloR * 2);

      // Bright core
      ctx.globalAlpha = clamp((inWord ? 0.92 : 0.95) * brightness * fadeMul, 0, 1);
      ctx.fillStyle = inWord ? '#fffef2' : '#ffffff';
      ctx.beginPath();
      ctx.arc(f.x, f.y, Math.max(1.0, f.size * ws * (inWord ? 0.5 : 0.65)), 0, TAU);
      ctx.fill();
    }

    ctx.restore();
  }
}

/**
 * Manages windborne drifting flower petals across the air + burst petals from bloomed flowers.
 */
export class PetalSystem {
  constructor(ambientCount = 95) {
    this.ambientCount = ambientCount;
    this.ambientPetals = [];
    this.burstPetals = [];
    this.initialized = false;
    this.wordScale = 1;
  }

  init(camX, camY, viewW, viewH) {
    this.ambientPetals = [];
    const spanW = viewW + 280;
    const spanH = viewH + 280;
    for (let i = 0; i < this.ambientCount; i++) {
      this.ambientPetals.push(
        this.createPetal(
          camX + (Math.random() - 0.5) * spanW,
          camY + (Math.random() - 0.5) * spanH,
          false
        )
      );
    }
    this.initialized = true;
  }

  createPetal(x, y, isExtra = false) {
    const pal = FLOWER_PALETTES[Math.floor(Math.random() * FLOWER_PALETTES.length)];
    return {
      x,
      y,
      vx: 14 + Math.random() * 24,
      vy: 8 + Math.random() * 18,
      size: 4.0 + Math.random() * 5.2,
      rot: Math.random() * TAU,
      rotSpeed: (Math.random() - 0.5) * 2.6,
      flipPhase: Math.random() * TAU,
      flipSpeed: 1.8 + Math.random() * 2.8,
      colorA: pal.inner,
      colorB: pal.outer,
      alpha: 0.52 + Math.random() * 0.42,
      targetOffset: null,
      isExtra,
      releasing: false,
      releaseDelay: 0,
      fadeAge: 0,
      fadeLife: 0,
    };
  }

  setWordTargets(targets, camX, camY, viewW, viewH, particleScale = 1) {
    this.wordScale = particleScale;
    if (!this.initialized) {
      this.init(camX, camY, viewW, viewH);
    }
    // Keep windborne petals drifting across the whole meadow alongside the formed word
    const freeAmbient = Math.min(95, Math.floor(this.ambientCount * 0.65));
    const totalNeeded = freeAmbient + targets.length;

    while (this.ambientPetals.length < totalNeeded) {
      this.ambientPetals.push(
        this.createPetal(
          camX + (Math.random() - 0.5) * (viewW + 120),
          camY + (Math.random() - 0.5) * (viewH + 120),
          true
        )
      );
    }
    for (let i = 0; i < this.ambientPetals.length; i++) {
      const p = this.ambientPetals[i];
      p.releasing = false;
      p.releaseDelay = 0;
      p.fadeAge = 0;
      p.fadeLife = 0;
      p.targetOffset = i >= freeAmbient && i < totalNeeded ? targets[i - freeAmbient] : null;
    }
  }

  clearWordTargets(wind = { nx: 1, ny: 0 }) {
    let minProj = Infinity;
    let maxProj = -Infinity;
    for (const p of this.ambientPetals) {
      if (!p.targetOffset) continue;
      const proj = p.targetOffset.ox * wind.nx + p.targetOffset.oy * wind.ny;
      if (proj < minProj) minProj = proj;
      if (proj > maxProj) maxProj = proj;
    }
    const span = Math.max(1, maxProj - minProj);

    for (const p of this.ambientPetals) {
      if (p.targetOffset) {
        const proj = p.targetOffset.ox * wind.nx + p.targetOffset.oy * wind.ny;
        const norm = (proj - minProj) / span;
        p.releasing = true;
        p.releaseDelay = norm * 0.6 + Math.random() * 0.25;
      }
    }
  }

  spawnBurst(x, y, paletteIdx, count = 7) {
    const pal = FLOWER_PALETTES[paletteIdx % FLOWER_PALETTES.length];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * TAU;
      const speed = 28 + Math.random() * 68;
      this.burstPetals.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 20,
        size: 3.2 + Math.random() * 4.2,
        rot: Math.random() * TAU,
        rotSpeed: (Math.random() - 0.5) * 5.0,
        flipPhase: Math.random() * TAU,
        flipSpeed: 2.5 + Math.random() * 3.5,
        colorA: pal.inner,
        colorB: pal.outer,
        age: 0,
        life: 1.8 + Math.random() * 1.6,
      });
    }
    if (this.burstPetals.length > 350) {
      this.burstPetals.splice(0, this.burstPetals.length - 350);
    }
  }

  update(dt, time, camX, camY, viewW, viewH, wind, cursorWorldX, cursorWorldY, cursorVX, cursorVY, cursorActive) {
    if (!this.initialized) {
      this.init(camX, camY, viewW, viewH);
    }

    const halfW = (viewW + 300) * 0.5;
    const halfH = (viewH + 300) * 0.5;
    const targetSpeed = 14 + wind.strength * 82;
    const perpX = -wind.ny;
    const perpY = wind.nx;
    const spinScale = 0.6 + wind.strength * 0.95;

    for (let i = this.ambientPetals.length - 1; i >= 0; i--) {
      const p = this.ambientPetals[i];

      if (p.fadeLife > 0) {
        p.fadeAge += dt;
        if (p.fadeAge >= p.fadeLife) {
          this.ambientPetals.splice(i, 1);
          continue;
        }
      }

      if (p.targetOffset && p.releasing) {
        p.releaseDelay -= dt;
        if (p.releaseDelay <= 0) {
          p.targetOffset = null;
          p.releasing = false;
          const gust = 26 + Math.random() * 44;
          p.vx += wind.nx * gust + (Math.random() - 0.5) * 38;
          p.vy += wind.ny * gust + (Math.random() - 0.5) * 38;
          if (p.isExtra) {
            p.fadeLife = 1.6 + Math.random() * 1.4;
            p.fadeAge = 0;
          }
        }
      }

      if (p.targetOffset) {
        const breezeX = Math.cos(time * 1.2 + p.targetOffset.oy * 0.028) * 1.5;
        const breezeY = Math.sin(time * 1.5 + p.targetOffset.ox * 0.022) * 2.3;
        const tx = camX + p.targetOffset.ox + breezeX + Math.sin(time * 1.8 + p.targetOffset.phase) * 0.8;
        const ty = camY + p.targetOffset.oy + breezeY + Math.cos(time * 2.0 + p.targetOffset.phase) * 0.8;
        const dx = tx - p.x;
        const dy = ty - p.y;
        const dist = Math.hypot(dx, dy);

        p.vx += dx * 11.2 * dt;
        p.vy += dy * 11.2 * dt;
        if (dist > 30) {
          p.vx += (dy / dist) * 58 * dt;
          p.vy += (-dx / dist) * 58 * dt;
        }

        if (cursorActive) {
          const cdx = p.x - cursorWorldX;
          const cdy = p.y - cursorWorldY;
          const cd2 = cdx * cdx + cdy * cdy;
          if (cd2 < 85 * 85 && cd2 > 1) {
            const cd = Math.sqrt(cd2);
            const push = (1 - cd / 85) * 260;
            p.vx += (cdx / cd) * push * dt;
            p.vy += (cdy / cd) * push * dt;
          }
        }

        const drag = Math.pow(0.025, dt);
        p.vx *= drag;
        p.vy *= drag;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.rotSpeed * 0.35 * dt;
        p.flipPhase += p.flipSpeed * 0.45 * dt;
        continue;
      }

      const localWave = 0.78 + 0.36 * Math.sin((p.x * wind.nx + p.y * wind.ny) * 0.0042 - wind.wavePhase);
      const flutterCross = Math.sin(time * (1.3 + wind.strength * 0.9) + p.flipPhase) * (12 + wind.strength * 14);
      const flutterAlong = Math.cos(time * 1.1 + p.rot) * 8;

      // Cursor breeze swirl
      if (cursorActive) {
        const dx = p.x - cursorWorldX;
        const dy = p.y - cursorWorldY;
        const d2 = dx * dx + dy * dy;
        if (d2 < 140 * 140 && d2 > 4) {
          const d = Math.sqrt(d2);
          const falloff = 1 - d / 140;
          p.vx += (cursorVX * 0.12 + (dx / d) * 65) * falloff * dt;
          p.vy += (cursorVY * 0.12 + (dy / d) * 65) * falloff * dt;
        }
      }

      const goalVX = wind.nx * (targetSpeed * localWave + flutterAlong) + perpX * flutterCross;
      const goalVY = wind.ny * (targetSpeed * localWave + flutterAlong) + perpY * flutterCross + 4;

      p.vx = lerp(p.vx, goalVX, clamp(dt * (1.4 + wind.strength * 1.2), 0, 1));
      p.vy = lerp(p.vy, goalVY, clamp(dt * (1.4 + wind.strength * 1.2), 0, 1));

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.rotSpeed * spinScale * dt;
      p.flipPhase += p.flipSpeed * spinScale * dt;

      if (p.x < camX - halfW) p.x += halfW * 2;
      else if (p.x > camX + halfW) p.x -= halfW * 2;
      if (p.y < camY - halfH) p.y += halfH * 2;
      else if (p.y > camY + halfH) p.y -= halfH * 2;
    }

    for (let i = this.burstPetals.length - 1; i >= 0; i--) {
      const p = this.burstPetals[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.burstPetals.splice(i, 1);
        continue;
      }
      const burstGoalVX = wind.nx * targetSpeed * 0.85;
      const burstGoalVY = wind.ny * targetSpeed * 0.85 + 8;
      p.vx = lerp(p.vx, burstGoalVX, clamp(dt * 1.5, 0, 1));
      p.vy = lerp(p.vy, burstGoalVY, clamp(dt * 1.3, 0, 1));
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.rotSpeed * spinScale * dt;
      p.flipPhase += p.flipSpeed * spinScale * dt;
    }
  }

  draw(ctx) {
    for (const p of this.ambientPetals) {
      const fadeMul = p.fadeLife > 0 ? Math.max(0, 1 - Math.pow(p.fadeAge / p.fadeLife, 1.8)) : 1;
      const sz = p.targetOffset ? Math.min(p.size, 3.8) * this.wordScale : p.size;
      const alpha = (p.targetOffset ? 0.90 : p.alpha) * fadeMul;
      drawSinglePetal(ctx, p.x, p.y, sz, p.rot, p.flipPhase, p.colorA, p.colorB, alpha);
    }
    for (const p of this.burstPetals) {
      const fade = 1 - Math.pow(p.age / p.life, 2);
      drawSinglePetal(ctx, p.x, p.y, p.size, p.rot, p.flipPhase, p.colorA, p.colorB, fade * 0.9);
    }
  }
}

function drawSinglePetal(ctx, x, y, size, rot, flipPhase, colorA, colorB, alpha) {
  const flipScale = 0.28 + 0.72 * Math.abs(Math.cos(flipPhase));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(1, flipScale);
  ctx.globalAlpha = alpha;

  const grad = ctx.createLinearGradient(-size, 0, size, 0);
  grad.addColorStop(0, colorB);
  grad.addColorStop(1, colorA);
  ctx.fillStyle = grad;

  ctx.beginPath();
  ctx.moveTo(-size, 0);
  ctx.quadraticCurveTo(0, -size * 0.72, size, 0);
  ctx.quadraticCurveTo(0, size * 0.72, -size, 0);
  ctx.fill();
  ctx.restore();
}

/**
 * Lightweight luminous stardust / pollen sparkles for cursor ribbons & bloom bursts.
 */
export class SparkSystem {
  constructor() {
    this.sparks = [];
  }

  spawn(x, y, vx, vy, color = '#fff5c0', size = 2.2, life = 0.9) {
    this.sparks.push({
      x,
      y,
      vx,
      vy,
      color,
      size,
      age: 0,
      life,
    });
    if (this.sparks.length > 420) {
      this.sparks.splice(0, this.sparks.length - 420);
    }
  }

  update(dt) {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.age += dt;
      if (s.age >= s.life) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.vx *= Math.pow(0.2, dt);
      s.vy *= Math.pow(0.2, dt);
      s.vy -= 12 * dt; // gentle float upward
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of this.sparks) {
      const t = 1 - s.age / s.life;
      ctx.globalAlpha = t * 0.85;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * (0.4 + 0.6 * t), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
}

/**
 * Silky dandelion seed puffs released when brushing past glowingDandelion flowers.
 */
export class SeedSystem {
  constructor() {
    this.seeds = [];
  }

  spawnFromDandelion(x, y, count = 6) {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.9;
      const speed = 18 + Math.random() * 34;
      this.seeds.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 8,
        size: 3.8 + Math.random() * 2.5,
        rot: (Math.random() - 0.5) * 0.6,
        phase: Math.random() * TAU,
        age: 0,
        life: 4.5 + Math.random() * 3.0,
      });
    }
    if (this.seeds.length > 160) {
      this.seeds.splice(0, this.seeds.length - 160);
    }
  }

  update(dt, time, wind) {
    const targetSpeed = 16 + wind.strength * 72;
    for (let i = this.seeds.length - 1; i >= 0; i--) {
      const s = this.seeds[i];
      s.age += dt;
      if (s.age >= s.life) {
        this.seeds.splice(i, 1);
        continue;
      }
      const bob = Math.sin(time * 2.2 + s.phase) * 14;
      const goalVX = wind.nx * targetSpeed + Math.cos(time * 1.4 + s.phase) * 10;
      const goalVY = wind.ny * targetSpeed - 12 + bob;
      s.vx = lerp(s.vx, goalVX, clamp(dt * 1.6, 0, 1));
      s.vy = lerp(s.vy, goalVY, clamp(dt * 1.6, 0, 1));
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot = lerp(s.rot, s.vx * 0.008, clamp(dt * 3, 0, 1));
    }
  }

  draw(ctx) {
    ctx.save();
    for (const s of this.seeds) {
      const fadeIn = clamp(s.age / 0.25, 0, 1);
      const fadeOut = 1 - Math.pow(s.age / s.life, 2.2);
      ctx.globalAlpha = fadeIn * fadeOut * 0.85;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);

      // Silky parachute rays + glowing seed tip
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.78)';
      ctx.lineWidth = 0.85;
      for (let r = -2; r <= 2; r++) {
        const a = -Math.PI * 0.5 + r * 0.34;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * s.size, Math.sin(a) * s.size);
        ctx.stroke();
      }
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.arc(0, s.size * 0.38, 1.1, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
}

const BUTTERFLY_COLORS = [
  { wingA: '#67e8f9', wingB: '#e0f2fe', glow: 'rgba(103, 232, 249, 0.45)' },
  { wingA: '#f472b6', wingB: '#fce7f3', glow: 'rgba(244, 114, 182, 0.45)' },
  { wingA: '#fbbf24', wingB: '#fef3c7', glow: 'rgba(251, 191, 36, 0.45)' },
  { wingA: '#c084fc', wingB: '#f3e8ff', glow: 'rgba(192, 132, 252, 0.45)' },
];

/**
 * Luminous meadow butterflies that flutter between open blooms, perch gently,
 * and take flight when approached by the cursor.
 */
export class ButterflySystem {
  constructor(count = 16) {
    this.count = count;
    this.butterflies = [];
    this.initialized = false;
  }

  init(camX, camY, viewW, viewH) {
    this.butterflies = [];
    const spanW = viewW + 240;
    const spanH = viewH + 240;
    for (let i = 0; i < this.count; i++) {
      this.butterflies.push({
        x: camX + (Math.random() - 0.5) * spanW,
        y: camY + (Math.random() - 0.5) * spanH,
        vx: (Math.random() - 0.5) * 36,
        vy: (Math.random() - 0.5) * 36,
        heading: Math.random() * TAU,
        wingPhase: Math.random() * TAU,
        size: 5.5 + Math.random() * 3.2,
        palette: BUTTERFLY_COLORS[i % BUTTERFLY_COLORS.length],
        restTimer: 0,
        targetFlower: null,
        searchTimer: Math.random() * 2,
      });
    }
    this.initialized = true;
  }

  scatterFrom(wx, wy, radius = 160) {
    const r2 = radius * radius;
    for (const b of this.butterflies) {
      const dx = b.x - wx;
      const dy = b.y - wy;
      const d2 = dx * dx + dy * dy;
      if (d2 < r2 && d2 > 1) {
        const d = Math.sqrt(d2);
        b.restTimer = 0;
        b.targetFlower = null;
        b.vx += (dx / d) * 140;
        b.vy += (dy / d) * 140 - 30;
      }
    }
  }

  update(dt, time, camX, camY, viewW, viewH, visibleFlowers, wind, cursorWorldX, cursorWorldY, cursorActive) {
    if (!this.initialized) {
      this.init(camX, camY, viewW, viewH);
    }

    const halfW = (viewW + 280) * 0.5;
    const halfH = (viewH + 280) * 0.5;

    for (const b of this.butterflies) {
      // Cursor startle check
      if (cursorActive) {
        const cdx = b.x - cursorWorldX;
        const cdy = b.y - cursorWorldY;
        const cd2 = cdx * cdx + cdy * cdy;
        if (cd2 < 105 * 105 && cd2 > 1) {
          const cd = Math.sqrt(cd2);
          b.restTimer = 0;
          b.targetFlower = null;
          const push = (1 - cd / 105) * 260;
          b.vx += (cdx / cd) * push * dt;
          b.vy += (cdy / cd) * push * dt;
        }
      }

      if (b.restTimer > 0 && b.targetFlower) {
        b.restTimer -= dt;
        b.x = lerp(b.x, b.targetFlower.x, clamp(dt * 6, 0, 1));
        b.y = lerp(b.y, b.targetFlower.y - b.targetFlower.stemHeight, clamp(dt * 6, 0, 1));
        b.wingPhase += dt * 3.2; // slow gentle wing breathing while perched
        continue;
      }

      b.searchTimer -= dt;
      if (b.searchTimer <= 0 && visibleFlowers.length > 0 && !b.targetFlower) {
        b.searchTimer = 2.5 + Math.random() * 3.5;
        const candidate = visibleFlowers[Math.floor(Math.random() * visibleFlowers.length)];
        if (candidate && candidate.bloom > 0.45) {
          b.targetFlower = candidate;
        }
      }

      if (b.targetFlower) {
        const tx = b.targetFlower.x;
        const ty = b.targetFlower.y - b.targetFlower.stemHeight;
        const dx = tx - b.x;
        const dy = ty - b.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 10) {
          b.restTimer = 1.6 + Math.random() * 2.2;
          b.vx = 0;
          b.vy = 0;
          continue;
        } else if (dist > 340) {
          b.targetFlower = null;
        } else {
          b.vx += (dx / dist) * 95 * dt;
          b.vy += (dy / dist) * 95 * dt;
        }
      } else {
        b.heading += (Math.random() - 0.5) * 4.2 * dt;
        b.vx += (Math.cos(b.heading) * 48 + wind.nx * 18 * wind.strength) * dt;
        b.vy += (Math.sin(b.heading) * 42 + wind.ny * 14 * wind.strength) * dt;
      }

      const drag = Math.pow(0.24, dt);
      b.vx *= drag;
      b.vy *= drag;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.wingPhase += dt * (14 + Math.hypot(b.vx, b.vy) * 0.14);

      if (b.x < camX - halfW) { b.x += halfW * 2; b.targetFlower = null; }
      else if (b.x > camX + halfW) { b.x -= halfW * 2; b.targetFlower = null; }
      if (b.y < camY - halfH) { b.y += halfH * 2; b.targetFlower = null; }
      else if (b.y > camY + halfH) { b.y -= halfH * 2; b.targetFlower = null; }
    }
  }

  draw(ctx) {
    for (const b of this.butterflies) {
      const flap = 0.25 + 0.75 * Math.abs(Math.sin(b.wingPhase));
      const angle = Math.hypot(b.vx, b.vy) > 6 ? Math.atan2(b.vy, b.vx) + Math.PI * 0.5 : Math.sin(b.wingPhase * 0.2) * 0.25;

      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(angle);

      // Soft bioluminescent aura via cached sprite
      const auraR = b.size * 2.2;
      const sprite = getGlowSprite(b.palette.glow, false);
      ctx.drawImage(sprite, -auraR, -auraR, auraR * 2, auraR * 2);

      // Left & Right upper + lower wings
      [-1, 1].forEach((side) => {
        ctx.save();
        ctx.scale(side * flap, 1);
        ctx.fillStyle = b.palette.wingA;
        ctx.globalAlpha = 0.88;
        ctx.beginPath();
        ctx.moveTo(0, -1);
        ctx.bezierCurveTo(b.size * 1.15, -b.size * 1.1, b.size * 1.35, 0, 0, b.size * 0.15);
        ctx.fill();

        ctx.fillStyle = b.palette.wingB;
        ctx.globalAlpha = 0.78;
        ctx.beginPath();
        ctx.moveTo(0, b.size * 0.1);
        ctx.bezierCurveTo(b.size * 0.9, b.size * 0.2, b.size * 0.75, b.size * 0.95, 0, b.size * 0.55);
        ctx.fill();
        ctx.restore();
      });

      // Tiny body
      ctx.fillStyle = '#fffef2';
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.ellipse(0, 0, 0.9, b.size * 0.42, 0, 0, TAU);
      ctx.fill();

      ctx.restore();
    }
  }
}
