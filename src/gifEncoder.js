// Pure client-side GIF89a encoder with Median-Cut 256-color quantization and LZW compression

/**
 * Encodes an array of RGBA ImageData frames into an animated GIF89a Uint8Array.
 */
export function encodeAnimatedGif(frames, width, height, delayCentisecs = 7) {
  if (!frames || frames.length === 0) {
    throw new Error('No frames provided for GIF encoding');
  }

  const palette = buildMedianCutPalette(frames);
  const colorLut = buildColorLookup(palette);
  const out = new ByteWriter();

  // GIF89a Header
  out.writeAscii('GIF89a');

  // Logical Screen Descriptor
  out.writeU16(width);
  out.writeU16(height);
  out.writeByte(0xf7); // GCT=1, 8-bit color res, unsorted, 256 colors (2^(7+1))
  out.writeByte(0);    // background color index
  out.writeByte(0);    // pixel aspect ratio

  // Global Color Table (256 * 3 bytes)
  for (let i = 0; i < 256; i++) {
    const c = palette[i] || [0, 0, 0];
    out.writeByte(c[0]);
    out.writeByte(c[1]);
    out.writeByte(c[2]);
  }

  // Netscape 2.0 Looping Extension (infinite loop)
  out.writeBytes([0x21, 0xff, 0x0b]);
  out.writeAscii('NETSCAPE2.0');
  out.writeBytes([0x03, 0x01, 0x00, 0x00, 0x00]);

  const indexedPixels = new Uint8Array(width * height);

  for (let f = 0; f < frames.length; f++) {
    const rgba = frames[f];
    mapFrameToPalette(rgba, width, height, colorLut, indexedPixels);

    // Graphic Control Extension
    out.writeBytes([0x21, 0xf9, 0x04, 0x00]);
    out.writeU16(delayCentisecs);
    out.writeByte(0x00); // transparent index (unused)
    out.writeByte(0x00); // block terminator

    // Image Descriptor
    out.writeByte(0x2c);
    out.writeU16(0);
    out.writeU16(0);
    out.writeU16(width);
    out.writeU16(height);
    out.writeByte(0x00); // no local color table

    // LZW Image Data (minimum code size = 8 for 256-color table)
    out.writeByte(8);
    const lzwBytes = lzwEncode(indexedPixels, 8);
    writeSubBlocks(out, lzwBytes);
    out.writeByte(0x00); // end of image data
  }

  // GIF Trailer
  out.writeByte(0x3b);
  return out.toUint8Array();
}

function buildMedianCutPalette(frames) {
  // Subsample pixels across all frames for fast, accurate global palette
  const samples = [];
  const frameStep = Math.max(1, Math.floor(frames.length / 10));

  for (let f = 0; f < frames.length; f += frameStep) {
    const data = frames[f];
    const totalPixels = data.length >> 2;
    const stride = Math.max(1, Math.floor(totalPixels / 2200));
    for (let p = 0; p < totalPixels; p += stride) {
      const idx = p << 2;
      samples.push([data[idx], data[idx + 1], data[idx + 2]]);
    }
  }

  // Quantize into 256 buckets via median-cut
  let buckets = [samples];
  while (buckets.length < 256) {
    let bestIdx = -1;
    let bestRange = -1;
    let bestChannel = 0;

    for (let i = 0; i < buckets.length; i++) {
      const b = buckets[i];
      if (b.length < 2) continue;
      let minR = 255, maxR = 0;
      let minG = 255, maxG = 0;
      let minB = 255, maxB = 0;
      for (let j = 0; j < b.length; j++) {
        const c = b[j];
        if (c[0] < minR) minR = c[0];
        if (c[0] > maxR) maxR = c[0];
        if (c[1] < minG) minG = c[1];
        if (c[1] > maxG) maxG = c[1];
        if (c[2] < minB) minB = c[2];
        if (c[2] > maxB) maxB = c[2];
      }
      const rR = maxR - minR;
      const rG = maxG - minG;
      const rB = maxB - minB;
      const maxSpan = Math.max(rR, rG, rB);
      if (maxSpan > bestRange) {
        bestRange = maxSpan;
        bestIdx = i;
        bestChannel = rR >= rG && rR >= rB ? 0 : rG >= rB ? 1 : 2;
      }
    }

    if (bestIdx === -1 || bestRange === 0) break;

    const target = buckets.splice(bestIdx, 1)[0];
    target.sort((a, b) => a[bestChannel] - b[bestChannel]);
    const mid = target.length >> 1;
    buckets.push(target.slice(0, mid), target.slice(mid));
  }

  const palette = buckets.map((b) => {
    let r = 0, g = 0, bl = 0;
    for (let i = 0; i < b.length; i++) {
      r += b[i][0];
      g += b[i][1];
      bl += b[i][2];
    }
    const n = b.length || 1;
    return [Math.round(r / n), Math.round(g / n), Math.round(bl / n)];
  });

  while (palette.length < 256) {
    palette.push([0, 0, 0]);
  }
  return palette;
}

/**
 * Builds a 32x32x32 quantized RGB -> nearest palette index table for O(1) pixel mapping.
 */
function buildColorLookup(palette) {
  const lut = new Uint8Array(32 * 32 * 32);
  for (let r5 = 0; r5 < 32; r5++) {
    const r = (r5 << 3) | 4;
    for (let g5 = 0; g5 < 32; g5++) {
      const g = (g5 << 3) | 4;
      for (let b5 = 0; b5 < 32; b5++) {
        const b = (b5 << 3) | 4;
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let i = 0; i < 256; i++) {
          const p = palette[i];
          const dr = r - p[0];
          const dg = g - p[1];
          const db = b - p[2];
          const dist = dr * dr + dg * dg + db * db;
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = i;
          }
        }
        lut[(r5 << 10) | (g5 << 5) | b5] = bestIdx;
      }
    }
  }
  return lut;
}

// 4x4 Bayer matrix scaled lightly (-6..+6) to smooth dark meadow gradients without noise
const BAYER4 = [
  -6, 2, -4, 4,
  6, -2, 8, 0,
  -3, 5, -5, 3,
  7, -1, 1, -7,
];

function mapFrameToPalette(rgba, width, height, lut, outIndexed) {
  let p = 0;
  for (let y = 0; y < height; y++) {
    const rowShift = (y & 3) << 2;
    for (let x = 0; x < width; x++) {
      const dither = BAYER4[rowShift | (x & 3)];
      const idx = p << 2;
      let r = rgba[idx] + dither;
      let g = rgba[idx + 1] + dither;
      let b = rgba[idx + 2] + dither;
      r = r < 0 ? 0 : r > 255 ? 255 : r;
      g = g < 0 ? 0 : g > 255 ? 255 : g;
      b = b < 0 ? 0 : b > 255 ? 255 : b;
      outIndexed[p++] = lut[((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)];
    }
  }
}

function lzwEncode(pixels, minCodeSize) {
  const clearCode = 1 << minCodeSize; // 256
  const eoiCode = clearCode + 1;      // 257
  let codeSize = minCodeSize + 1;     // 9
  let nextCode = eoiCode + 1;         // 258
  const maxTableSize = 4096;

  // Flat hash table for (prefix << 8 | k) -> code using open addressing
  const HASH_SIZE = 8192; // power of 2, > 4096 for low collisions
  const keys = new Int32Array(HASH_SIZE).fill(-1);
  const vals = new Int16Array(HASH_SIZE);

  const resetTable = () => {
    keys.fill(-1);
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  const bits = new BitWriter();
  bits.writeBits(clearCode, codeSize);

  let prefix = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const k = pixels[i];
    const combo = (prefix << 8) | k;

    // Hash probe
    let h = ((combo * 2654435761) >>> 19) & (HASH_SIZE - 1);
    let found = -1;
    while (keys[h] !== -1) {
      if (keys[h] === combo) {
        found = vals[h];
        break;
      }
      h = (h + 1) & (HASH_SIZE - 1);
    }

    if (found !== -1) {
      prefix = found;
    } else {
      bits.writeBits(prefix, codeSize);
      if (nextCode < maxTableSize) {
        keys[h] = combo;
        vals[h] = nextCode++;
        if (nextCode > (1 << codeSize) && codeSize < 12) {
          codeSize++;
        }
      } else {
        bits.writeBits(clearCode, codeSize);
        resetTable();
      }
      prefix = k;
    }
  }

  bits.writeBits(prefix, codeSize);
  bits.writeBits(eoiCode, codeSize);
  return bits.finish();
}

function writeSubBlocks(out, data) {
  let offset = 0;
  while (offset < data.length) {
    const len = Math.min(255, data.length - offset);
    out.writeByte(len);
    for (let i = 0; i < len; i++) {
      out.writeByte(data[offset + i]);
    }
    offset += len;
  }
}

class BitWriter {
  constructor() {
    this.bytes = [];
    this.acc = 0;
    this.bitCount = 0;
  }

  writeBits(code, length) {
    this.acc |= code << this.bitCount;
    this.bitCount += length;
    while (this.bitCount >= 8) {
      this.bytes.push(this.acc & 0xff);
      this.acc >>>= 8;
      this.bitCount -= 8;
    }
  }

  finish() {
    if (this.bitCount > 0) {
      this.bytes.push(this.acc & 0xff);
    }
    return this.bytes;
  }
}

class ByteWriter {
  constructor() {
    this.buf = [];
  }

  writeByte(b) {
    this.buf.push(b & 0xff);
  }

  writeBytes(arr) {
    for (let i = 0; i < arr.length; i++) {
      this.buf.push(arr[i] & 0xff);
    }
  }

  writeU16(v) {
    this.buf.push(v & 0xff, (v >> 8) & 0xff);
  }

  writeAscii(str) {
    for (let i = 0; i < str.length; i++) {
      this.buf.push(str.charCodeAt(i) & 0xff);
    }
  }

  toUint8Array() {
    return new Uint8Array(this.buf);
  }
}
