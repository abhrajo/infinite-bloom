import { TAU, clamp, lerp } from './math.js';
import { MOODS } from './moods.js';
import { drawFlower, drawFlowerGlow } from './flowers.js?v=8';
import { MeadowWorld, drawBloomRipple, drawLandmark } from './world.js?v=8';
import { FireflySystem, PetalSystem, SparkSystem, SeedSystem, ButterflySystem } from './particles.js?v=8';
import { getGlowSprite } from './glowCache.js';
import { MeadowAudio } from './audio.js?v=8';
import { sampleWordTargets } from './wordMorph.js';
import { encodeAnimatedGif } from './gifEncoder.js';

const canvas = document.getElementById('meadow-canvas');
const ctx = canvas.getContext('2d', { alpha: false });

const shareBtn = document.getElementById('share-btn');
const toastPill = document.getElementById('toast-pill');
const coordsEl = document.getElementById('coords-readout');
const bloomCountEl = document.getElementById('bloom-count');
const plantedCountEl = document.getElementById('planted-count');
const audioToggleBtn = document.getElementById('audio-toggle');
const brushBtn = document.getElementById('brush-btn');
const brushLabel = document.getElementById('brush-label');
const homeBtn = document.getElementById('home-btn');
const uiToggleBtn = document.getElementById('ui-toggle');
const restoreHudBtn = document.getElementById('restore-hud-btn');
const hudTop = document.getElementById('hud');
const hudBottom = document.getElementById('hud-bottom');
const hudHint = document.getElementById('hud-hint');
const moodButtons = document.querySelectorAll('.mood-btn');
const wordForm = document.getElementById('word-form');
const wordInput = document.getElementById('word-input');
const wordFormBtn = document.getElementById('word-form-btn');
const wordClearBtn = document.getElementById('word-clear-btn');
const wordPngBtn = document.getElementById('word-png-btn');
const wordGifBtn = document.getElementById('word-gif-btn');
const wordGifLabel = document.getElementById('word-gif-label');

const isCompactInit = Math.min(window.innerWidth, window.innerHeight) <= 780;
const world = new MeadowWorld();
const fireflies = new FireflySystem(isCompactInit ? 68 : 92);
const petals = new PetalSystem(isCompactInit ? 72 : 98);
const sparks = new SparkSystem();
const seeds = new SeedSystem();
const butterflies = new ButterflySystem(isCompactInit ? 4 : 6);
const audio = new MeadowAudio();

let viewW = window.innerWidth;
let viewH = window.innerHeight;
let dpr = Math.min(window.devicePixelRatio || 1, 1.5);

// Camera in infinite world coordinates
const camera = {
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  returningHome: false,
};

// Pointer / Cursor state
const cursor = {
  screenX: viewW * 0.5,
  screenY: viewH * 0.5,
  worldX: 0,
  worldY: 0,
  vx: 0,
  vy: 0,
  speed: 0,
  active: false,
  trail: [],
  isDown: false,
  dragMoved: false,
  downX: 0,
  downY: 0,
  lastDragX: 0,
  lastDragY: 0,
};

// Keyboard movement state
const keys = new Set();

// Atmospheric & game stats
let currentMoodKey = 'twilight';
let bloomCount = 0;
let plantedCount = 0;
let hudHidden = false;
let activeWord = '';
let wordAura = null;
let wordMorphAge = 0;
let veilAlpha = 0;
const ripples = [];
const shootingStars = [];
let nextShootingStar = 3.5;

const BRUSH_OPTIONS = [
  { key: 'random', label: 'Wildflower' },
  { key: 'sunflower', label: 'Sunflower' },
  { key: 'tulip', label: 'Tulip' },
  { key: 'sakuraCluster', label: 'Sakura' },
  { key: 'celestialPrism', label: 'Prism' },
  { key: 'glowingDandelion', label: 'Dandelion' },
  { key: 'moonOrchid', label: 'Orchid' },
];
let brushIndex = 0;
let activePointerId = null;
let gardenDirty = false;
let lastGardenSave = 0;
let hintAutoFaded = false;
let hintTimerId = null;
let toastTimerId = null;

const GARDEN_STORAGE_KEY = 'infinite-bloom-v2-garden';

function showToast(message) {
  if (!toastPill) return;
  toastPill.textContent = message;
  toastPill.classList.add('visible');
  clearTimeout(toastTimerId);
  toastTimerId = setTimeout(() => {
    toastPill.classList.remove('visible');
  }, 2200);
}

function scheduleHintFade() {
  if (hintAutoFaded || hintTimerId !== null) return;
  hintTimerId = setTimeout(() => {
    hintAutoFaded = true;
    hudHint.classList.add('hint-auto-hidden');
  }, 7500);
}

function saveGarden() {
  try {
    const payload = {
      bloomCount,
      plantedCount,
      planted: world.plantedFlowers.slice(-500).map((f) => ({
        x: Math.round(f.x * 10) / 10,
        y: Math.round(f.y * 10) / 10,
        species: f.species,
        paletteIdx: f.paletteIdx,
        size: Math.round(f.size * 10) / 10,
        stemHeight: Math.round(f.stemHeight * 10) / 10,
        petalCount: f.petalCount,
        rotOffset: Math.round(f.rotOffset * 100) / 100,
        headTilt: Math.round(f.headTilt * 100) / 100,
      })),
    };
    localStorage.setItem(GARDEN_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

(function restoreGarden() {
  try {
    const raw = localStorage.getItem(GARDEN_STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (typeof saved.bloomCount === 'number') {
      bloomCount = saved.bloomCount;
      bloomCountEl.textContent = bloomCount.toLocaleString();
    }
    if (typeof saved.plantedCount === 'number') {
      plantedCount = saved.plantedCount;
      plantedCountEl.textContent = plantedCount.toLocaleString();
    }
    if (Array.isArray(saved.planted)) {
      for (const item of saved.planted) {
        if (!item || typeof item.x !== 'number' || typeof item.y !== 'number') continue;
        world.plantedFlowers.push({
          id: `saved:${item.x}:${item.y}:${Math.random()}`,
          x: item.x,
          y: item.y,
          species: item.species || 'cosmosDaisy',
          paletteIdx: item.paletteIdx || 0,
          size: item.size || 18,
          stemHeight: item.stemHeight || 22,
          hasLeaves: true,
          petalCount: item.petalCount || 10,
          rotOffset: item.rotOffset || 0,
          headTilt: item.headTilt || 0,
          phase: Math.random() * TAU,
          bloom: 0.92,
          baseBloom: 0.92,
          targetBloom: 0.95,
          energy: 0.1,
          awakened: true,
          autoCycleSpeed: 0.35,
          autoCycleOffset: Math.random() * TAU,
          isPlanted: true,
        });
      }
    }
  } catch {
    // Ignore malformed saved state
  }
})();

// Restore shareable meadow coordinates & mood from URL hash if present
(function loadUrlHash() {
  const hash = window.location.hash.slice(1);
  if (!hash) return;
  const params = new URLSearchParams(hash);
  const hx = Number(params.get('x'));
  const hy = Number(params.get('y'));
  const hm = params.get('mood');
  if (Number.isFinite(hx)) camera.x = hx * 24;
  if (Number.isFinite(hy)) camera.y = -hy * 24;
  if (hm && MOODS[hm]) {
    currentMoodKey = hm;
    audio.setMood(hm);
    moodButtons.forEach((b) => b.classList.toggle('active', b.dataset.mood === hm));
  }
})();

// GIF transformation recorder state
const gifRecorder = {
  active: false,
  word: '',
  frames: [],
  width: 0,
  height: 0,
  canvas: null,
  ctx: null,
  frameInterval: 0.07,
  accum: 0,
  totalFrames: 38,
  triggerMorphFrame: 5,
  morphed: false,
};

// Subtle distant starfield (screen-wrapped parallax)
const stars = Array.from({ length: 85 }, () => ({
  x: Math.random() * 2000,
  y: Math.random() * 1400,
  r: 0.6 + Math.random() * 1.4,
  phase: Math.random() * TAU,
  parallax: 0.04 + Math.random() * 0.08,
}));

function resize() {
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = Math.floor(viewW * dpr);
  canvas.height = Math.floor(viewH * dpr);
  canvas.style.width = `${viewW}px`;
  canvas.style.height = `${viewH}px`;
  if (activeWord) {
    formWord(activeWord, true);
  }
}

window.addEventListener('resize', resize);
resize();

// --- Input Handlers ---

window.addEventListener('keydown', (e) => {
  if (document.activeElement === wordInput) {
    if (e.key === 'Escape') {
      wordInput.blur();
    }
    return;
  }

  const k = e.key.toLowerCase();
  keys.add(k);
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
    scheduleHintFade();
  }
  if (k === 'h') {
    toggleHud();
  } else if (k === ' ') {
    e.preventDefault();
    triggerBloomWave(camera.x, camera.y, 260, false);
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.key.toLowerCase());
});

window.addEventListener('blur', () => {
  keys.clear();
  cursor.isDown = false;
});

canvas.addEventListener('pointerdown', (e) => {
  scheduleHintFade();
  if (activePointerId !== null && activePointerId !== e.pointerId) return;
  activePointerId = e.pointerId;
  cursor.isDown = true;
  cursor.dragMoved = false;
  cursor.downX = e.clientX;
  cursor.downY = e.clientY;
  cursor.lastDragX = e.clientX;
  cursor.lastDragY = e.clientY;
  cursor.screenX = e.clientX;
  cursor.screenY = e.clientY;
  cursor.active = true;
  camera.returningHome = false;
});

window.addEventListener('pointermove', (e) => {
  if (activePointerId !== null && e.pointerId !== activePointerId) return;
  const prevX = cursor.screenX;
  const prevY = cursor.screenY;
  cursor.screenX = e.clientX;
  cursor.screenY = e.clientY;
  cursor.active = true;

  if (cursor.isDown) {
    const dx = e.clientX - cursor.lastDragX;
    const dy = e.clientY - cursor.lastDragY;
    const totalDist = Math.hypot(e.clientX - cursor.downX, e.clientY - cursor.downY);
    if (totalDist > 6) {
      cursor.dragMoved = true;
      camera.x -= dx;
      camera.y -= dy;
      camera.vx = -dx * 16;
      camera.vy = -dy * 16;
      camera.returningHome = false;
    }
    cursor.lastDragX = e.clientX;
    cursor.lastDragY = e.clientY;
  }

  cursor.vx = (cursor.screenX - prevX) * 20;
  cursor.vy = (cursor.screenY - prevY) * 20;
});

window.addEventListener('pointerup', (e) => {
  if (activePointerId !== null && e.pointerId !== activePointerId) return;
  if (cursor.isDown && !cursor.dragMoved && e.target === canvas) {
    const wx = camera.x + (e.clientX - viewW * 0.5);
    const wy = camera.y + (e.clientY - viewH * 0.5);
    plantAndPulse(wx, wy);
  }
  cursor.isDown = false;
  activePointerId = null;
  if (e.pointerType === 'touch') {
    cursor.active = false;
  }
});

window.addEventListener('pointercancel', (e) => {
  if (activePointerId !== null && e.pointerId !== activePointerId) return;
  cursor.isDown = false;
  activePointerId = null;
  if (e.pointerType === 'touch') {
    cursor.active = false;
  }
});

canvas.addEventListener('pointerleave', () => {
  cursor.active = false;
});

// Trackpad / wheel smooth roaming across the meadow
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    camera.returningHome = false;
    camera.vx += e.deltaX * 2.2;
    camera.vy += e.deltaY * 2.2;
  },
  { passive: false }
);

// HUD Interactions
moodButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    moodButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    currentMoodKey = btn.dataset.mood;
    audio.setMood(currentMoodKey);
    syncUrlHash();
  });
});

brushBtn.addEventListener('click', () => {
  brushIndex = (brushIndex + 1) % BRUSH_OPTIONS.length;
  brushLabel.textContent = BRUSH_OPTIONS[brushIndex].label;
});

audioToggleBtn.addEventListener('click', () => {
  const on = audio.toggle();
  audioToggleBtn.setAttribute('aria-pressed', String(on));
});

homeBtn.addEventListener('click', () => {
  camera.returningHome = true;
});

function toggleHud() {
  hudHidden = !hudHidden;
  hudTop.classList.toggle('hud-hidden', hudHidden);
  hudBottom.classList.toggle('hud-hidden', hudHidden);
  restoreHudBtn.classList.toggle('hidden', !hudHidden);
  if (!hudHidden) {
    hudHint.classList.remove('hint-auto-hidden');
    hintAutoFaded = false;
    hintTimerId = null;
    scheduleHintFade();
  }
}

shareBtn.addEventListener('click', async () => {
  syncUrlHash();
  const shareUrl = window.location.href;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Meadow link copied');
      return;
    }
  } catch {}
  showToast(`Location: ${coordsEl.textContent}`);
});

uiToggleBtn.addEventListener('click', toggleHud);
restoreHudBtn.addEventListener('click', toggleHud);

// --- Word Formation & GIF Export ---

let wordFontReady = false;
async function ensureWordFont() {
  if (wordFontReady || !document.fonts) return;
  try {
    await Promise.race([
      document.fonts.load('600 64px "Merienda"'),
      new Promise((r) => setTimeout(r, 800)),
    ]);
  } catch {
    // Fallback gracefully if offline
  }
  wordFontReady = true;
}

async function formWord(word, silent = false) {
  const clean = (word || '').trim().replace(/\s+/g, ' ').slice(0, 34);
  if (!clean) return false;

  await ensureWordFont();
  const sampled = sampleWordTargets(clean, viewW, viewH, 440, 360);
  if (sampled.fireflyTargets.length === 0) return false;

  activeWord = clean;
  wordAura = sampled;
  if (!silent) {
    wordMorphAge = 0;
  }

  fireflies.setWordTargets(sampled.fireflyTargets, camera.x, camera.y, viewW, viewH, sampled.particleScale);
  petals.setWordTargets(sampled.petalTargets, camera.x, camera.y, viewW, viewH, sampled.particleScale);
  wordClearBtn.classList.remove('hidden');

  if (!silent) {
    audio.playRippleChord();
  }
  return true;
}

function releaseWord() {
  activeWord = '';
  wordMorphAge = 0;
  fireflies.clearWordTargets(wind);
  petals.clearWordTargets(wind);
  wordClearBtn.classList.add('hidden');
  audio.playWordReleaseChord();
}

function downloadSnapshotPng() {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const slug = activeWord
      ? activeWord.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
      : currentMoodKey;
    link.download = `infinite-bloom-${slug || 'meadow'}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast('Snapshot PNG saved');
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, 'image/png');
}

async function startGifRecording(word) {
  if (gifRecorder.active) return;

  const clean = (word || '').trim().replace(/\s+/g, ' ').slice(0, 34);
  if (!clean) {
    wordForm.classList.add('needs-word');
    wordInput.focus();
    setTimeout(() => wordForm.classList.remove('needs-word'), 900);
    return;
  }

  await ensureWordFont();

  // Size down proportionally for crisp, fast GIF encoding
  const maxW = 480;
  const scale = Math.min(1, maxW / viewW);
  const gw = Math.max(240, Math.round((viewW * scale) / 2) * 2);
  const gh = Math.max(160, Math.round((viewH * scale) / 2) * 2);

  if (!gifRecorder.canvas) {
    gifRecorder.canvas = document.createElement('canvas');
    gifRecorder.ctx = gifRecorder.canvas.getContext('2d', { willReadFrequently: true });
  }
  gifRecorder.canvas.width = gw;
  gifRecorder.canvas.height = gh;

  // Release first so the GIF captures the full transformation from meadow -> word!
  releaseWord();

  gifRecorder.active = true;
  gifRecorder.word = clean;
  gifRecorder.frames = [];
  gifRecorder.width = gw;
  gifRecorder.height = gh;
  gifRecorder.accum = gifRecorder.frameInterval; // capture frame 0 immediately
  gifRecorder.morphed = false;

  wordGifBtn.disabled = true;
  wordFormBtn.disabled = true;
  wordGifLabel.textContent = '0%';
}

function finishGifRecording() {
  gifRecorder.active = false;
  wordGifLabel.textContent = 'Encoding…';

  const frames = gifRecorder.frames;
  const gw = gifRecorder.width;
  const gh = gifRecorder.height;
  const slug = gifRecorder.word
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'meadow';

  // Yield one tick so "Encoding..." paints smoothly before synchronous LZW pass
  setTimeout(() => {
    try {
      const gifBytes = encodeAnimatedGif(frames, gw, gh, 7);
      const blob = new Blob([gifBytes], { type: 'image/gif' });
      const url = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = url;
      link.download = `infinite-bloom-${slug}.gif`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      showToast('Transformation GIF saved');

      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } finally {
      gifRecorder.frames = [];
      wordGifBtn.disabled = false;
      wordFormBtn.disabled = false;
      wordGifLabel.textContent = 'GIF';
    }
  }, 20);
}

wordForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = wordInput.value.trim();
  if (!text) {
    wordForm.classList.add('needs-word');
    wordInput.focus();
    setTimeout(() => wordForm.classList.remove('needs-word'), 900);
    return;
  }
  wordInput.blur();
  formWord(text);
});

wordClearBtn.addEventListener('click', () => {
  releaseWord();
});

wordPngBtn.addEventListener('click', () => {
  downloadSnapshotPng();
});

wordGifBtn.addEventListener('click', () => {
  const targetWord = wordInput.value.trim() || activeWord;
  wordInput.blur();
  startGifRecording(targetWord);
});

// --- Magical Actions ---

function plantAndPulse(wx, wy) {
  const chosenSpecies = BRUSH_OPTIONS[brushIndex].key;
  const mainFlower = world.plantFlower(wx, wy, chosenSpecies);
  plantedCount++;

  // Optional tiny companion buds
  for (let i = 0; i < 2; i++) {
    const a = Math.random() * TAU;
    const dist = 16 + Math.random() * 24;
    world.plantFlower(wx + Math.cos(a) * dist, wy + Math.sin(a) * dist, chosenSpecies);
    plantedCount++;
  }
  plantedCountEl.textContent = plantedCount.toLocaleString();
  gardenDirty = true;

  petals.spawnBurst(wx, wy - mainFlower.stemHeight, mainFlower.paletteIdx, 10);
  triggerBloomWave(wx, wy, 210, true);
  const pan = clamp(((wx - camera.x) / Math.max(viewW * 0.5, 1)), -0.85, 0.85);
  audio.playRippleChord(pan);

  // Clicking inside a Dew Pool spawns extra glassy water ripples
  const chunks = world.getVisibleChunks(camera.x, camera.y, viewW, viewH, 95);
  for (const ch of chunks) {
    const lm = ch.landmark;
    if (lm && lm.type === 'dewPool') {
      const dx = wx - lm.x;
      const dy = wy - lm.y;
      if ((dx * dx) / (lm.rx * lm.rx) + (dy * dy) / (lm.ry * lm.ry) <= 1.1) {
        lm.ripples.push({ ox: dx, oy: dy, age: 0, life: 1.5 });
        audio.playWaterDrop(pan);
      }
    }
  }
}

function triggerBloomWave(wx, wy, maxRadius = 220, scatterFlies = true) {
  ripples.push({
    x: wx,
    y: wy,
    age: 0,
    duration: 0.95,
    maxRadius,
  });

  if (scatterFlies) {
    fireflies.scatterFrom(wx, wy, maxRadius * 0.9);
    butterflies.scatterFrom(wx, wy, maxRadius * 0.85);
  }

  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU + Math.random() * 0.3;
    const sp = 45 + Math.random() * 90;
    sparks.spawn(wx, wy, Math.cos(a) * sp, Math.sin(a) * sp, '#fff4b8', 2.6, 1.0);
  }
}

// --- Simulation & Rendering Loop ---

let lastTime = performance.now();
let simTime = 0;
let lastSparkSpawn = 0;
let lastHudUpdate = 0;
let lastHashSync = 0;

function syncUrlHash() {
  const mx = Math.round(camera.x / 24);
  const my = Math.round(-camera.y / 24);
  const nextHash = `#x=${mx}&y=${my}&mood=${currentMoodKey}`;
  if (window.location.hash !== nextHash) {
    history.replaceState(null, '', nextHash);
  }
}

// Unified dynamic meadow breeze: shifts direction smoothly and speeds up / slows down in swells
const wind = {
  angle: 0.32,
  nx: Math.cos(0.32),
  ny: Math.sin(0.32),
  strength: 0.45,
  vx: Math.cos(0.32) * 0.45,
  vy: Math.sin(0.32) * 0.45,
  wavePhase: 0,
};

function update(dt) {
  simTime += dt;
  if (activeWord) {
    wordMorphAge += dt;
    veilAlpha = Math.min(1, veilAlpha + dt * 1.4);
  } else if (veilAlpha > 0) {
    veilAlpha = Math.max(0, veilAlpha - dt * 0.65);
    if (veilAlpha === 0) {
      wordAura = null;
    }
  }

  // Keyboard roaming velocity
  let moveX = 0;
  let moveY = 0;
  if (keys.has('w') || keys.has('arrowup')) moveY -= 1;
  if (keys.has('s') || keys.has('arrowdown')) moveY += 1;
  if (keys.has('a') || keys.has('arrowleft')) moveX -= 1;
  if (keys.has('d') || keys.has('arrowright')) moveX += 1;

  if (moveX !== 0 || moveY !== 0) {
    camera.returningHome = false;
    const len = Math.hypot(moveX, moveY);
    const speed = keys.has('shift') ? 680 : 390;
    camera.vx = lerp(camera.vx, (moveX / len) * speed, clamp(dt * 8, 0, 1));
    camera.vy = lerp(camera.vy, (moveY / len) * speed, clamp(dt * 8, 0, 1));
  } else if (camera.returningHome) {
    const dx = -camera.x;
    const dy = -camera.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 4) {
      camera.x = 0;
      camera.y = 0;
      camera.vx = 0;
      camera.vy = 0;
      camera.returningHome = false;
    } else {
      camera.vx = dx * 3.8;
      camera.vy = dy * 3.8;
    }
  } else {
    const damping = Math.pow(0.035, dt);
    camera.vx *= damping;
    camera.vy *= damping;
  }

  camera.x += camera.vx * dt;
  camera.y += camera.vy * dt;

  // Update cursor world coordinates
  cursor.worldX = camera.x + (cursor.screenX - viewW * 0.5);
  cursor.worldY = camera.y + (cursor.screenY - viewH * 0.5);
  cursor.speed = Math.hypot(cursor.vx, cursor.vy);
  cursor.vx *= Math.pow(0.01, dt);
  cursor.vy *= Math.pow(0.01, dt);

  // Cursor ribbon trail & stardust
  if (cursor.active) {
    cursor.trail.push({ x: cursor.worldX, y: cursor.worldY, age: 0 });
    if (cursor.trail.length > 18) cursor.trail.shift();

    if (cursor.speed > 18 && simTime - lastSparkSpawn > 0.025) {
      lastSparkSpawn = simTime;
      sparks.spawn(
        cursor.worldX + (Math.random() - 0.5) * 10,
        cursor.worldY + (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 28,
        (Math.random() - 0.5) * 28 - 10,
        Math.random() > 0.4 ? '#fff3b0' : '#a5f3fc',
        2.1,
        0.75
      );
    }
  }
  for (let i = cursor.trail.length - 1; i >= 0; i--) {
    cursor.trail[i].age += dt;
    if (cursor.trail[i].age > 0.35) {
      cursor.trail.splice(i, 1);
    }
  }

  // Dynamic directional meadow breeze that swells and lulls organically
  wind.angle = simTime * 0.11 + Math.sin(simTime * 0.047) * 1.9;
  const swell = 0.5 + 0.5 * Math.sin(simTime * 0.25 + Math.sin(simTime * 0.11) * 1.3);
  const subSwell = 0.5 + 0.5 * Math.sin(simTime * 0.52 + 1.2);
  wind.strength = 0.16 + swell * 0.62 + subSwell * 0.22;
  wind.nx = Math.cos(wind.angle);
  wind.ny = Math.sin(wind.angle);
  wind.vx = wind.nx * wind.strength;
  wind.vy = wind.ny * wind.strength;
  wind.wavePhase += dt * (1.1 + wind.strength * 2.4);

  // Update shooting stars
  nextShootingStar -= dt;
  if (nextShootingStar <= 0) {
    nextShootingStar = 4.5 + Math.random() * 6.0;
    shootingStars.push({
      x: Math.random() * viewW * 0.85 + viewW * 0.08,
      y: Math.random() * viewH * 0.35 + 20,
      vx: 320 + Math.random() * 240,
      vy: 110 + Math.random() * 90,
      age: 0,
      life: 0.55 + Math.random() * 0.3,
    });
  }
  for (let i = shootingStars.length - 1; i >= 0; i--) {
    const st = shootingStars[i];
    st.age += dt;
    if (st.age >= st.life) {
      shootingStars.splice(i, 1);
      continue;
    }
    st.x += st.vx * dt;
    st.y += st.vy * dt;
  }

  // Update ripples
  for (let i = ripples.length - 1; i >= 0; i--) {
    ripples[i].age += dt;
    if (ripples[i].age >= ripples[i].duration) {
      ripples.splice(i, 1);
    }
  }

  // Gather visible chunks + planted flowers (tighter culling margin)
  const visibleChunks = world.getVisibleChunks(camera.x, camera.y, viewW, viewH, 95);
  const interactionRadius = 96;
  const interactionR2 = interactionRadius * interactionRadius;

  const visibleFlowersForButterflies = [];
  const updateFlower = (f) => {
    // Organic breathing & natural infinite blooming cycle
    const naturalCycle = 0.5 + 0.5 * Math.sin(simTime * f.autoCycleSpeed + f.autoCycleOffset);
    let desired = clamp(f.baseBloom + naturalCycle * 0.35, 0.18, 1.0);

    // Cursor hover awakening, tactile bending, and dandelion seed release
    let touched = false;
    f.bendAngle = f.bendAngle || 0;
    f.bendVel = f.bendVel || 0;
    if (f.seedCooldown > 0) f.seedCooldown -= dt;

    if (cursor.active) {
      const dx = f.x - cursor.worldX;
      const dy = f.y - f.stemHeight * 0.5 - cursor.worldY;
      const d2 = dx * dx + dy * dy;
      if (d2 < interactionR2) {
        const d = Math.sqrt(d2) || 1;
        const proximity = 1 - d / interactionRadius;
        desired = Math.max(desired, 1.02 + proximity * 0.22);
        f.energy = Math.max(f.energy, proximity);
        touched = true;

        // Tactile stem push away from cursor sweep
        const pushForce = (dx / d) * proximity * (1.2 + Math.min(cursor.speed * 0.004, 2.2));
        f.bendVel += pushForce * dt * 16;

        if (f.species === 'glowingDandelion' && (!f.seedCooldown || f.seedCooldown <= 0)) {
          f.seedCooldown = 2.6;
          seeds.spawnFromDandelion(f.x, f.y - f.stemHeight, 5);
        }
      }
    }

    // Spring-damper stem recovery
    f.bendVel += (-f.bendAngle * 36 - f.bendVel * 7.2) * dt;
    f.bendAngle = clamp(f.bendAngle + f.bendVel * dt, -0.72, 0.72);

    // Ripple wave awakening
    for (const rip of ripples) {
      const progress = rip.age / rip.duration;
      const ringR = rip.maxRadius * (1 - Math.pow(1 - progress, 3));
      const d = Math.hypot(f.x - rip.x, f.y - rip.y);
      if (Math.abs(d - ringR) < 42) {
        desired = Math.max(desired, 1.24);
        f.energy = 1.0;
        touched = true;
        if (f.species === 'glowingDandelion' && (!f.seedCooldown || f.seedCooldown <= 0)) {
          f.seedCooldown = 2.6;
          seeds.spawnFromDandelion(f.x, f.y - f.stemHeight, 5);
        }
      }
    }

    if (touched && !f.awakened) {
      f.awakened = true;
      bloomCount++;
      gardenDirty = true;
      petals.spawnBurst(f.x, f.y - f.stemHeight, f.paletteIdx, 5);
      sparks.spawn(f.x, f.y - f.stemHeight, (Math.random() - 0.5) * 30, -28 - Math.random() * 25, '#fef08a', 2.4, 0.9);
      const pan = clamp((f.x - camera.x) / Math.max(viewW * 0.5, 1), -0.85, 0.85);
      audio.playBloomChime(f.paletteIdx, 0.65, pan);
    }

    f.targetBloom = desired;
    f.bloom = lerp(f.bloom, f.targetBloom, clamp(dt * (touched ? 7.5 : 1.8), 0, 1));
    f.energy = Math.max(0, f.energy - dt * 0.85);
  };

  for (const ch of visibleChunks) {
    for (const f of ch.flowers) {
      updateFlower(f);
      visibleFlowersForButterflies.push(f);
    }
  }
  for (const f of world.plantedFlowers) {
    updateFlower(f);
  }

  // Interactive Landmark Behaviors (Dew Pool ripples, Fairy Ring spores, Lantern Shrine wisp lean)
  for (const ch of visibleChunks) {
    const lm = ch.landmark;
    if (!lm) continue;
    if (lm.type === 'dewPool') {
      if (lm.cooldown > 0) lm.cooldown -= dt;
      for (let i = lm.ripples.length - 1; i >= 0; i--) {
        lm.ripples[i].age += dt;
        if (lm.ripples[i].age >= lm.ripples[i].life) {
          lm.ripples.splice(i, 1);
        }
      }
      if (cursor.active && lm.cooldown <= 0) {
        const dx = cursor.worldX - lm.x;
        const dy = cursor.worldY - lm.y;
        if ((dx * dx) / (lm.rx * lm.rx) + (dy * dy) / (lm.ry * lm.ry) <= 1.05) {
          lm.cooldown = 0.28;
          lm.ripples.push({ ox: dx, oy: dy, age: 0, life: 1.35 });
          if (lm.ripples.length > 8) lm.ripples.shift();
          sparks.spawn(cursor.worldX, cursor.worldY, (Math.random() - 0.5) * 20, -18, '#bae6fd', 1.9, 0.7);
          const pan = clamp((lm.x - camera.x) / Math.max(viewW * 0.5, 1), -0.85, 0.85);
          audio.playWaterDrop(pan);
        }
      }
    } else if (lm.type === 'fairyRing') {
      for (let mi = 0; mi < lm.shrooms.length; mi++) {
        const m = lm.shrooms[mi];
        if (m.cooldown > 0) m.cooldown -= dt;
        m.glowBoost = Math.max(0, (m.glowBoost || 0) - dt * 1.4);
        if (cursor.active) {
          const d2 = (m.x - cursor.worldX) ** 2 + (m.y - cursor.worldY) ** 2;
          if (d2 < 52 * 52 && m.cooldown <= 0) {
            m.cooldown = 0.9;
            m.glowBoost = 1.0;
            sparks.spawn(m.x, m.y - m.size, (Math.random() - 0.5) * 22, -26 - Math.random() * 14, m.hue, 2.1, 0.85);
            const pan = clamp((m.x - camera.x) / Math.max(viewW * 0.5, 1), -0.85, 0.85);
            audio.playBloomChime(mi, 0.45, pan);
          }
        }
      }
    } else if (lm.type === 'lanternShrine') {
      for (const l of lm.lanterns) {
        let targetLeanX = 0;
        let targetLeanY = 0;
        let targetBoost = 0;
        if (cursor.active) {
          const lx = lm.x + l.ox;
          const ly = lm.y + l.oy - 16;
          const dx = cursor.worldX - lx;
          const dy = cursor.worldY - ly;
          const dist = Math.hypot(dx, dy);
          if (dist < 170 && dist > 1) {
            const pull = 1 - dist / 170;
            targetLeanX = (dx / dist) * pull * 14;
            targetLeanY = (dy / dist) * pull * 10;
            targetBoost = pull;
          }
        }
        l.leanX = lerp(l.leanX || 0, targetLeanX, clamp(dt * 4.5, 0, 1));
        l.leanY = lerp(l.leanY || 0, targetLeanY, clamp(dt * 4.5, 0, 1));
        l.glowBoost = lerp(l.glowBoost || 0, targetBoost, clamp(dt * 5, 0, 1));
      }
    }
  }

  // Update particle systems
  fireflies.update(
    dt,
    simTime,
    camera.x,
    camera.y,
    viewW,
    viewH,
    cursor.worldX,
    cursor.worldY,
    cursor.speed,
    cursor.active,
    wind
  );
  petals.update(
    dt,
    simTime,
    camera.x,
    camera.y,
    viewW,
    viewH,
    wind,
    cursor.worldX,
    cursor.worldY,
    cursor.vx,
    cursor.vy,
    cursor.active
  );
  sparks.update(dt);
  seeds.update(dt, simTime, wind);
  butterflies.update(
    dt,
    simTime,
    camera.x,
    camera.y,
    viewW,
    viewH,
    visibleFlowersForButterflies,
    wind,
    cursor.worldX,
    cursor.worldY,
    cursor.active
  );

  const cursorNormX = (cursor.screenX / Math.max(viewW, 1)) * 2 - 1;
  const cameraSpeed = Math.hypot(camera.vx, camera.vy);
  audio.updateBreeze(simTime, wind, cursorNormX, cursor.speed, cursor.active, cameraSpeed);

  // Periodic HUD readout & Wayfinder landmark check
  if (simTime - lastHudUpdate > 0.14) {
    lastHudUpdate = simTime;
    const metersE = Math.round(camera.x / 24);
    const metersN = Math.round(-camera.y / 24);
    const ns = metersN >= 0 ? `${metersN}m N` : `${Math.abs(metersN)}m S`;
    const ew = metersE >= 0 ? `${metersE}m E` : `${Math.abs(metersE)}m W`;

    let nearestLm = null;
    let nearestD = 1450;
    for (const ch of visibleChunks) {
      if (!ch.landmark) continue;
      const d = Math.hypot(ch.landmark.x - camera.x, ch.landmark.y - camera.y);
      if (d < nearestD) {
        nearestD = d;
        nearestLm = ch.landmark;
      }
    }
    let lmHint = '';
    if (nearestLm && nearestD > 160) {
      const dx = nearestLm.x - camera.x;
      const dy = nearestLm.y - camera.y;
      const dirNS = Math.abs(dy) > Math.abs(dx) * 0.4 ? (dy < 0 ? 'N' : 'S') : '';
      const dirEW = Math.abs(dx) > Math.abs(dy) * 0.4 ? (dx > 0 ? 'E' : 'W') : '';
      const label = nearestLm.type === 'dewPool' ? 'Dew Pool' : nearestLm.type === 'fairyRing' ? 'Fairy Ring' : 'Lantern Shrine';
      lmHint = ` · ✦ ${label} ${dirNS}${dirEW}`;
    } else if (nearestLm) {
      const label = nearestLm.type === 'dewPool' ? 'Dew Pool' : nearestLm.type === 'fairyRing' ? 'Fairy Ring' : 'Lantern Shrine';
      lmHint = ` · ✦ At ${label}`;
    }

    coordsEl.textContent = `${ns} · ${ew}${lmHint}`;
    bloomCountEl.textContent = bloomCount.toLocaleString();
  }

  if (simTime - lastHashSync > 1.5 && Math.hypot(camera.vx, camera.vy) < 8) {
    lastHashSync = simTime;
    syncUrlHash();
  }

  if (gardenDirty && simTime - lastGardenSave > 1.5) {
    lastGardenSave = simTime;
    gardenDirty = false;
    saveGarden();
  }

  return visibleChunks;
}

function render(visibleChunks) {
  const mood = MOODS[currentMoodKey];

  ctx.save();
  ctx.scale(dpr, dpr);

  // 1. Deep atmospheric meadow gradient background
  const bgGrad = ctx.createLinearGradient(0, 0, 0, viewH);
  bgGrad.addColorStop(0, mood.bgTop);
  bgGrad.addColorStop(0.55, mood.bgMid);
  bgGrad.addColorStop(1, mood.bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, viewW, viewH);

  // 2. Subtle parallax starlight & optional Aurora ribbons
  for (const s of stars) {
    const sx = (((s.x - camera.x * s.parallax) % viewW) + viewW) % viewW;
    const sy = (((s.y - camera.y * s.parallax) % viewH) + viewH) % viewH;
    const twinkle = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(simTime * 1.4 + s.phase));
    ctx.fillStyle = `rgba(240, 248, 255, ${twinkle * 0.48})`;
    ctx.beginPath();
    ctx.arc(sx, sy, s.r, 0, TAU);
    ctx.fill();
  }

  if (mood.auroraRibbon) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    mood.auroraRibbon.forEach((col, idx) => {
      const yBase = viewH * (0.16 + idx * 0.14);
      const bandHeight = 160;
      const grad = ctx.createLinearGradient(0, yBase - bandHeight * 0.5, 0, yBase + bandHeight * 0.85);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.45, col);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, yBase - bandHeight * 0.5);
      for (let x = 0; x <= viewW; x += 60) {
        const wave = Math.sin(x * 0.004 + simTime * 0.35 + idx * 1.7) * 38;
        ctx.lineTo(x, yBase - bandHeight * 0.35 + wave);
      }
      for (let x = viewW; x >= 0; x -= 60) {
        const wave = Math.sin(x * 0.004 + simTime * 0.35 + idx * 1.7) * 38;
        ctx.lineTo(x, yBase + bandHeight * 0.75 + wave);
      }
      ctx.closePath();
      ctx.fill();
    });
    ctx.restore();
  }

  // Shooting stars
  if (shootingStars.length > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const st of shootingStars) {
      const t = st.age / st.life;
      const alpha = Math.sin(t * Math.PI) * 0.85;
      const tailX = st.x - st.vx * 0.11;
      const tailY = st.y - st.vy * 0.11;
      const grad = ctx.createLinearGradient(tailX, tailY, st.x, st.y);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      grad.addColorStop(1, `rgba(224, 242, 254, ${alpha})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(st.x, st.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Mood-specific sky lighting: warm sunbeams for Golden, drifting mist for Moonlit
  if (currentMoodKey === 'golden') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const bx = viewW * (0.18 + i * 0.3) + Math.sin(simTime * 0.14 + i) * 40;
      const beam = ctx.createLinearGradient(bx, 0, bx + 160, viewH * 0.85);
      beam.addColorStop(0, 'rgba(253, 224, 71, 0.08)');
      beam.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(bx - 55, 0);
      ctx.lineTo(bx + 75, 0);
      ctx.lineTo(bx + 260, viewH);
      ctx.lineTo(bx + 60, viewH);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else if (currentMoodKey === 'moonlit') {
    ctx.save();
    const mistY = viewH * 0.65 + Math.sin(simTime * 0.25) * 24;
    const moonMist = ctx.createLinearGradient(0, mistY - 120, 0, viewH);
    moonMist.addColorStop(0, 'rgba(186, 230, 253, 0)');
    moonMist.addColorStop(0.55, 'rgba(186, 230, 253, 0.07)');
    moonMist.addColorStop(1, 'rgba(165, 180, 252, 0.12)');
    ctx.fillStyle = moonMist;
    ctx.fillRect(0, mistY - 120, viewW, viewH - (mistY - 120));
    ctx.restore();
  }

  // Enter world-space camera transform
  ctx.save();
  ctx.translate(viewW * 0.5 - camera.x, viewH * 0.5 - camera.y);

  // 3. Soft ground biome washes via cached sprites & glowing dew motes
  for (const ch of visibleChunks) {
    for (const blob of ch.groundBlobs) {
      const sprite = getGlowSprite(blob.variant === 'A' ? mood.groundPatchA : mood.groundPatchB, false);
      ctx.drawImage(sprite, blob.x - blob.r, blob.y - blob.r, blob.r * 2, blob.r * 2);
    }

    for (const dew of ch.dewDrops) {
      const glow = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(simTime * 1.8 + dew.phase));
      ctx.fillStyle = dew.hue;
      ctx.globalAlpha = glow * 0.5;
      ctx.beginPath();
      ctx.arc(dew.x, dew.y, dew.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (ch.landmark) {
      drawLandmark(ctx, ch.landmark, simTime, mood);
    }
  }

  // 4. Grass layer
  for (const ch of visibleChunks) {
    for (const tuft of ch.grass) {
      world.drawGrassTuft(
        ctx,
        tuft,
        simTime,
        wind,
        cursor.worldX,
        cursor.worldY,
        cursor.active,
        mood
      );
    }
  }

  // 5. Depth-sorted visible flowers (chunk flowers + user-planted flowers)
  const visibleFlowers = [];
  const cullLeft = camera.x - viewW * 0.5 - 80;
  const cullRight = camera.x + viewW * 0.5 + 80;
  const cullTop = camera.y - viewH * 0.5 - 80;
  const cullBottom = camera.y + viewH * 0.5 + 110;

  for (const ch of visibleChunks) {
    for (const f of ch.flowers) {
      if (f.x >= cullLeft && f.x <= cullRight && f.y >= cullTop && f.y <= cullBottom) {
        visibleFlowers.push(f);
      }
    }
  }
  for (const f of world.plantedFlowers) {
    if (f.x >= cullLeft && f.x <= cullRight && f.y >= cullTop && f.y <= cullBottom) {
      visibleFlowers.push(f);
    }
  }

  visibleFlowers.sort((a, b) => a.y - b.y);

  for (const f of visibleFlowers) {
    drawFlower(ctx, f, simTime, wind, mood);
  }

  // Single batched additive glow pass for awakened/energized flowers
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const f of visibleFlowers) {
    drawFlowerGlow(ctx, f, mood);
  }
  ctx.restore();

  // 6. Bloom ripples
  for (const rip of ripples) {
    drawBloomRipple(ctx, rip);
  }

  // Soft twilight clearing behind the formed word — fades in & out smoothly with formation/disintegration
  if (veilAlpha > 0.01 && wordAura) {
    const easeSettle = veilAlpha * veilAlpha * (3 - 2 * veilAlpha);
    const centerY = camera.y + wordAura.offsetY;
    const veilRx = Math.max(wordAura.boundsW * 0.80, Math.min(viewW * 0.48, 520));
    const veilRy = Math.max(wordAura.boundsH * 1.25, Math.min(viewH * 0.30, 230));

    ctx.save();
    ctx.translate(camera.x, centerY);
    ctx.scale(1, veilRy / veilRx);
    const veilGrad = ctx.createRadialGradient(0, 0, veilRx * 0.28, 0, 0, veilRx);
    veilGrad.addColorStop(0, `rgba(4, 7, 18, ${0.90 * easeSettle})`);
    veilGrad.addColorStop(0.72, `rgba(4, 7, 18, ${0.62 * easeSettle})`);
    veilGrad.addColorStop(1, 'rgba(4, 7, 18, 0)');
    ctx.fillStyle = veilGrad;
    ctx.beginPath();
    ctx.arc(0, 0, veilRx, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // 7. Bioluminescent Fireflies, Stardust Sparks, Floating Petals, Dandelion Seeds & Butterflies
  fireflies.draw(ctx, simTime, mood);
  sparks.draw(ctx);
  petals.draw(ctx);
  seeds.draw(ctx);
  butterflies.draw(ctx);

  // 8. Cursor luminous aura & wand trail
  if (cursor.active) {
    drawCursorMagic(ctx, mood);
  }

  ctx.restore(); // exit world transform

  // 9. Gentle screen-space mist wisps
  const mistGrad = ctx.createRadialGradient(
    viewW * 0.3 + Math.sin(simTime * 0.15) * 90,
    viewH * 0.35 + Math.cos(simTime * 0.12) * 60,
    20,
    viewW * 0.5,
    viewH * 0.5,
    Math.max(viewW, viewH) * 0.75
  );
  mistGrad.addColorStop(0, mood.mistColor);
  mistGrad.addColorStop(0.5, mood.mistAccent);
  mistGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = mistGrad;
  ctx.fillRect(0, 0, viewW, viewH);

  ctx.restore(); // exit DPR scale
}

function drawCursorMagic(ctx, mood) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Soft ribbon trail
  if (cursor.trail.length > 1) {
    for (let i = 1; i < cursor.trail.length; i++) {
      const p0 = cursor.trail[i - 1];
      const p1 = cursor.trail[i];
      const alpha = (1 - p1.age / 0.35) * 0.38;
      if (alpha <= 0) continue;
      ctx.strokeStyle = mood.cursorCore;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = (i / cursor.trail.length) * 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
  }

  // Luminous aura around cursor via cached sprite
  ctx.globalAlpha = 0.92;
  const auraR = 64 + Math.sin(simTime * 3.2) * 6;
  const cursorSprite = getGlowSprite(mood.cursorGlow, false);
  ctx.drawImage(cursorSprite, cursor.worldX - auraR, cursor.worldY - auraR, auraR * 2, auraR * 2);

  // Crisp glowing cursor core
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cursor.worldX, cursor.worldY, 3.8, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = mood.cursorCore;
  ctx.lineWidth = 1.2;
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.arc(cursor.worldX, cursor.worldY, 10 + Math.sin(simTime * 4) * 1.5, 0, TAU);
  ctx.stroke();

  ctx.restore();
}

function frame(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  const visibleChunks = update(dt);
  render(visibleChunks);

  if (gifRecorder.active) {
    gifRecorder.accum += dt;
    if (gifRecorder.accum >= gifRecorder.frameInterval) {
      gifRecorder.accum -= gifRecorder.frameInterval;

      if (!gifRecorder.morphed && gifRecorder.frames.length >= gifRecorder.triggerMorphFrame) {
        gifRecorder.morphed = true;
        formWord(gifRecorder.word);
      }

      gifRecorder.ctx.drawImage(canvas, 0, 0, gifRecorder.width, gifRecorder.height);
      const imgData = gifRecorder.ctx.getImageData(0, 0, gifRecorder.width, gifRecorder.height).data;
      gifRecorder.frames.push(new Uint8ClampedArray(imgData));

      const pct = Math.min(99, Math.round((gifRecorder.frames.length / gifRecorder.totalFrames) * 100));
      wordGifLabel.textContent = `${pct}%`;

      if (gifRecorder.frames.length >= gifRecorder.totalFrames) {
        finishGifRecording();
      }
    }
  }

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
