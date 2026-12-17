import { TAU } from './math.js';

/**
 * Samples crisp contour (outline) + interior points of a word with organic
 * calligraphic flow and responsive mobile/desktop fitting.
 * Zero text overlay is drawn on the final canvas—only fireflies & petals build the word.
 */
export function sampleWordTargets(word, viewW, viewH, maxFireflies = 420, maxPetals = 340) {
  const clean = (word || '').trim().slice(0, 20);
  if (!clean) {
    return { fireflyTargets: [], petalTargets: [], boundsW: 0, boundsH: 0, offsetY: 0 };
  }

  const isCompact = viewW <= 780;
  const isPhone = viewW <= 540;
  const offCanvas = document.createElement('canvas');
  const w = Math.max(240, Math.min(viewW, 1120));
  const h = Math.max(180, Math.min(viewH * 0.56, 460));
  offCanvas.width = w;
  offCanvas.height = h;

  const octx = offCanvas.getContext('2d', { willReadFrequently: true });
  octx.clearRect(0, 0, w, h);

  // Whimsical, softly curved calligraphy font so strokes feel naturally formed and stay readable
  const fontFamily = '"Merienda", "Segoe Script", Georgia, cursive';
  const maxAllowedW = viewW * (isPhone ? 0.88 : isCompact ? 0.84 : 0.82);
  const maxAllowedH = h * (isCompact ? 0.62 : 0.68);
  let fontSize = Math.min(isPhone ? 96 : isCompact ? 116 : 156, Math.floor(maxAllowedH));
  let tracking = 0;
  let totalWidth = 0;

  const measureSpaced = (size) => {
    octx.font = `600 ${size}px ${fontFamily}`;
    const tr = size * (isPhone ? 0.08 : isCompact ? 0.12 : 0.16);
    let sum = 0;
    for (let i = 0; i < clean.length; i++) {
      sum += octx.measureText(clean[i]).width;
      if (i < clean.length - 1) sum += tr;
    }
    return { width: sum, tracking: tr };
  };

  while (fontSize > 18) {
    const m = measureSpaced(fontSize);
    if (m.width <= maxAllowedW) {
      totalWidth = m.width;
      tracking = m.tracking;
      break;
    }
    fontSize -= 3;
  }
  if (!totalWidth) {
    const m = measureSpaced(fontSize);
    totalWidth = m.width;
    tracking = m.tracking;
  }

  // Draw each character along a gentle arched meadow baseline with subtle natural tilt
  octx.font = `600 ${fontSize}px ${fontFamily}`;
  octx.textAlign = 'left';
  octx.textBaseline = 'middle';
  octx.fillStyle = '#ffffff';

  let cursorX = (w - totalWidth) * 0.5;
  const baseY = h * 0.5;
  const archAmp = Math.min(16, fontSize * 0.13);

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const chW = octx.measureText(ch).width;
    const charCenterX = cursorX + chW * 0.5;
    const normX = totalWidth > 1 ? (charCenterX - w * 0.5) / (totalWidth * 0.5) : 0;

    // Gentle arched curve + subtle organic per-letter vertical drift & tilt
    const archOffset = (normX * normX - 0.35) * archAmp;
    const organicBob = Math.sin(i * 1.7 + 0.4) * Math.min(5.5, fontSize * 0.05);
    const tilt = Math.sin(i * 2.1 - 0.5) * 0.055 + normX * 0.035;

    octx.save();
    octx.translate(charCenterX, baseY + archOffset + organicBob);
    octx.rotate(tilt);
    octx.fillText(ch, -chW * 0.5, 0);
    octx.restore();

    cursorX += chW + tracking;
  }

  const img = octx.getImageData(0, 0, w, h).data;
  const offsetY = isCompact ? -viewH * 0.09 : -viewH * 0.04;

  // Grid step scales smoothly with font size (and viewport on mobile)
  let step = Math.max(3, Math.min(7, Math.round(fontSize / 20)));
  let { edgePoints, innerPoints } = extractContourAndInner(img, w, h, step, offsetY, fontSize);

  while (edgePoints.length < (isCompact ? 150 : 200) && step > 2) {
    step--;
    ({ edgePoints, innerPoints } = extractContourAndInner(img, w, h, step, offsetY, fontSize));
  }

  if (edgePoints.length === 0 && innerPoints.length === 0) {
    return { fireflyTargets: [], petalTargets: [], boundsW: totalWidth, boundsH: fontSize, offsetY };
  }

  const allStrokePoints = edgePoints.length > 0 ? edgePoints : innerPoints;
  const fireflyBudget = isCompact ? Math.min(maxFireflies, 300) : maxFireflies;
  const petalBudget = isCompact ? Math.min(maxPetals, 240) : maxPetals;

  const fireflyTargets = selectUniform(allStrokePoints, fireflyBudget, isCompact ? 0.5 : 0.85);

  const combinedForPetals = [];
  for (const p of innerPoints) combinedForPetals.push(p);
  for (let i = 0; i < edgePoints.length; i += 2) {
    combinedForPetals.push(edgePoints[i]);
  }
  const petalPool = combinedForPetals.length > 0 ? combinedForPetals : allStrokePoints;
  const petalTargets = selectUniform(petalPool, petalBudget, isCompact ? 0.7 : 1.15);

  return {
    fireflyTargets,
    petalTargets,
    boundsW: Math.min(totalWidth * 1.12, viewW * 0.92),
    boundsH: fontSize * 1.45,
    offsetY,
    particleScale: Math.min(1.0, Math.max(0.52, fontSize / 115)),
  };
}

function extractContourAndInner(img, w, h, step, offsetY, fontSize) {
  const edgePoints = [];
  const innerPoints = [];
  const threshold = 130;
  const checkDist = Math.max(2, Math.round(step * 0.65));
  const waveAmpY = Math.min(4.5, fontSize * 0.035);
  const waveAmpX = Math.min(2.5, fontSize * 0.02);

  const alphaAt = (x, y) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return 0;
    return img[(y * w + x) * 4 + 3];
  };

  for (let y = 1; y < h - 1; y += step) {
    for (let x = 1; x < w - 1; x += step) {
      if (alphaAt(x, y) <= threshold) continue;

      const isEdge =
        alphaAt(x - checkDist, y) <= threshold ||
        alphaAt(x + checkDist, y) <= threshold ||
        alphaAt(x, y - checkDist) <= threshold ||
        alphaAt(x, y + checkDist) <= threshold;

      // Subtle low-frequency organic flow warp so straight lines curve gently like wind
      const rx = x - w * 0.5;
      const ry = y - h * 0.5;
      const flowX = Math.sin(ry * 0.045 + rx * 0.012) * waveAmpX;
      const flowY = Math.sin(rx * 0.022) * waveAmpY;

      const pt = {
        ox: rx + flowX,
        oy: ry + offsetY + flowY,
        phase: Math.random() * TAU,
      };

      if (isEdge) {
        edgePoints.push(pt);
      } else {
        innerPoints.push(pt);
      }
    }
  }

  return { edgePoints, innerPoints };
}

function selectUniform(points, maxCount, jitter) {
  if (points.length === 0) return [];
  if (points.length <= maxCount) {
    return points.map((p) => ({
      ox: p.ox + (Math.random() - 0.5) * jitter,
      oy: p.oy + (Math.random() - 0.5) * jitter,
      phase: p.phase,
    }));
  }

  const out = [];
  const ratio = points.length / maxCount;
  for (let i = 0; i < maxCount; i++) {
    const p = points[Math.floor(i * ratio)];
    out.push({
      ox: p.ox + (Math.random() - 0.5) * jitter,
      oy: p.oy + (Math.random() - 0.5) * jitter,
      phase: p.phase,
    });
  }
  return out;
}
