import { TAU } from './math.js';

/**
 * Splits a multi-word phrase cleanly into 1 or 2 balanced lines for readability.
 */
function splitIntoLines(text) {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= 1 || text.length <= 9) {
    return [text];
  }
  const mid = Math.floor(text.length / 2);
  let bestIdx = 1;
  let bestDiff = Infinity;
  let running = 0;
  for (let i = 0; i < words.length - 1; i++) {
    running += words[i].length + (i > 0 ? 1 : 0);
    const diff = Math.abs(running - mid);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i + 1;
    }
  }
  return [words.slice(0, bestIdx).join(' '), words.slice(bestIdx).join(' ')];
}

/**
 * Samples crisp contour (outline) + interior points of 1 or 2 lines of text
 * with organic calligraphic flow and responsive mobile/desktop fitting.
 */
export function sampleWordTargets(word, viewW, viewH, maxFireflies = 440, maxPetals = 360) {
  const clean = (word || '').trim().replace(/\s+/g, ' ').slice(0, 34);
  if (!clean) {
    return { fireflyTargets: [], petalTargets: [], boundsW: 0, boundsH: 0, offsetY: 0, particleScale: 1 };
  }

  const lines = splitIntoLines(clean);
  const isCompact = viewW <= 780;
  const isPhone = viewW <= 540;
  const offCanvas = document.createElement('canvas');
  const w = Math.max(240, Math.min(viewW, 1120));
  const h = Math.max(200, Math.min(viewH * 0.60, 500));
  offCanvas.width = w;
  offCanvas.height = h;

  const octx = offCanvas.getContext('2d', { willReadFrequently: true });
  octx.clearRect(0, 0, w, h);

  const fontFamily = '"Merienda", "Segoe Script", Georgia, cursive';
  const maxAllowedW = viewW * (isPhone ? 0.88 : isCompact ? 0.84 : 0.82);
  const maxLineH = (h * (isCompact ? 0.62 : 0.68)) / (lines.length === 2 ? 1.85 : 1);
  let fontSize = Math.min(isPhone ? 94 : isCompact ? 114 : 152, Math.floor(maxLineH));
  let tracking = 0;

  const measureLine = (line, size) => {
    octx.font = `600 ${size}px ${fontFamily}`;
    const tr = size * (isPhone ? 0.08 : isCompact ? 0.12 : 0.16);
    let sum = 0;
    for (let i = 0; i < line.length; i++) {
      sum += octx.measureText(line[i]).width;
      if (i < line.length - 1) sum += tr;
    }
    return { width: sum, tracking: tr };
  };

  let maxLineWidth = 0;
  while (fontSize > 18) {
    let widest = 0;
    let tr = 0;
    for (const line of lines) {
      const m = measureLine(line, fontSize);
      if (m.width > widest) widest = m.width;
      tr = m.tracking;
    }
    if (widest <= maxAllowedW) {
      maxLineWidth = widest;
      tracking = tr;
      break;
    }
    fontSize -= 3;
  }
  if (!maxLineWidth) {
    for (const line of lines) {
      const m = measureLine(line, fontSize);
      if (m.width > maxLineWidth) maxLineWidth = m.width;
      tracking = m.tracking;
    }
  }

  octx.font = `600 ${fontSize}px ${fontFamily}`;
  octx.textAlign = 'left';
  octx.textBaseline = 'middle';
  octx.fillStyle = '#ffffff';

  const lineGap = fontSize * 1.24;
  const startY = h * 0.5 - ((lines.length - 1) * lineGap) * 0.5;
  const archAmp = Math.min(14, fontSize * 0.12);

  lines.forEach((line, lineIdx) => {
    const lineMeta = measureLine(line, fontSize);
    let cursorX = (w - lineMeta.width) * 0.5;
    const baseY = startY + lineIdx * lineGap;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      const chW = octx.measureText(ch).width;
      const charCenterX = cursorX + chW * 0.5;
      const normX = lineMeta.width > 1 ? (charCenterX - w * 0.5) / (lineMeta.width * 0.5) : 0;

      const archOffset = (normX * normX - 0.35) * archAmp;
      const organicBob = Math.sin((i + lineIdx * 5) * 1.7 + 0.4) * Math.min(5.0, fontSize * 0.045);
      const tilt = Math.sin((i + lineIdx * 3) * 2.1 - 0.5) * 0.055 + normX * 0.035;

      octx.save();
      octx.translate(charCenterX, baseY + archOffset + organicBob);
      octx.rotate(tilt);
      octx.fillText(ch, -chW * 0.5, 0);
      octx.restore();

      cursorX += chW + tracking;
    }
  });

  const img = octx.getImageData(0, 0, w, h).data;
  const offsetY = isCompact ? -viewH * 0.09 : -viewH * 0.04;

  let step = Math.max(3, Math.min(7, Math.round(fontSize / 20)));
  let { edgePoints, innerPoints } = extractContourAndInner(img, w, h, step, offsetY, fontSize);

  while (edgePoints.length < (isCompact ? 160 : 210) && step > 2) {
    step--;
    ({ edgePoints, innerPoints } = extractContourAndInner(img, w, h, step, offsetY, fontSize));
  }

  if (edgePoints.length === 0 && innerPoints.length === 0) {
    return { fireflyTargets: [], petalTargets: [], boundsW: maxLineWidth, boundsH: fontSize * lines.length, offsetY, particleScale: 1 };
  }

  const allStrokePoints = edgePoints.length > 0 ? edgePoints : innerPoints;
  const fireflyBudget = isCompact ? Math.min(maxFireflies, 320) : maxFireflies;
  const petalBudget = isCompact ? Math.min(maxPetals, 260) : maxPetals;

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
    boundsW: Math.min(maxLineWidth * 1.12, viewW * 0.92),
    boundsH: fontSize * (lines.length === 2 ? 2.45 : 1.45),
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
