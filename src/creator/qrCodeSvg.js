/**
 * Pure-JS Offline ISO/IEC 18004 QR Code SVG Generator (Versions 1-7, ECC Level L, Byte Mode)
 * + Safe Custom QR Image Data URL Sanitizer & Browser Canvas Compressor.
 * Zero external APIs or dependencies.
 */

const QR_DATA_URL_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]{32,130000}$/;

// ISO/IEC 18004 Version 1..7 ECC Level L specifications
// [version, size, totalDataCodewords, numBlocks, dataPerBlock, ecPerBlock, alignCoords]
const QR_VERSIONS_L = [
  [1, 21, 19, 1, 19, 7, []],
  [2, 25, 34, 1, 34, 10, [6, 18]],
  [3, 29, 55, 1, 55, 15, [6, 22]],
  [4, 33, 80, 1, 80, 20, [6, 26]],
  [5, 37, 108, 1, 108, 26, [6, 30]],
  [6, 41, 136, 2, 68, 18, [6, 34]],
  [7, 45, 156, 2, 78, 20, [6, 22, 38]],
];

// Version 7 18-bit Golay version information bitstring (000111 110010010100)
const VERSION_7_BITS = 0x07c94;

// Precompute GF(256) exp/log tables with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(ecLen) {
  let poly = [1];
  for (let i = 0; i < ecLen; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsEncodeBlock(dataBytes, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const rem = new Uint8Array(ecLen);
  for (let i = 0; i < dataBytes.length; i += 1) {
    const factor = dataBytes[i] ^ rem[0];
    for (let j = 0; j < ecLen - 1; j += 1) {
      rem[j] = rem[j + 1] ^ gfMul(gen[j + 1], factor);
    }
    rem[ecLen - 1] = gfMul(gen[ecLen], factor);
  }
  return rem;
}

function encodeUtf8Bytes(str) {
  if (typeof TextEncoder !== 'undefined') {
    return Array.from(new TextEncoder().encode(str));
  }
  const utf8 = unescape(encodeURIComponent(str));
  const out = [];
  for (let i = 0; i < utf8.length; i += 1) out.push(utf8.charCodeAt(i) & 0xff);
  return out;
}

function computeFormatBitsL(mask) {
  // ECC Level L indicator is 01 (binary) -> 1
  const data = (0b01 << 3) | (mask & 7);
  let rem = data << 10;
  const gen = 0x537;
  for (let i = 14; i >= 10; i -= 1) {
    if ((rem >> i) & 1) rem ^= gen << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function maskBit(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function computePenalty(mat) {
  const n = mat.length;
  let score = 0;

  // N1: 5+ consecutive same-colored modules in rows & columns
  for (let r = 0; r < n; r += 1) {
    let run = 1;
    for (let c = 1; c < n; c += 1) {
      if (mat[r][c] === mat[r][c - 1]) {
        run += 1;
      } else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  for (let c = 0; c < n; c += 1) {
    let run = 1;
    for (let r = 1; r < n; r += 1) {
      if (mat[r][c] === mat[r - 1][c]) {
        run += 1;
      } else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
  }

  // N2: 2x2 same-colored blocks
  for (let r = 0; r < n - 1; r += 1) {
    for (let c = 0; c < n - 1; c += 1) {
      const v = mat[r][c];
      if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) {
        score += 3;
      }
    }
  }

  // N3: finder-like 1:1:3:1:1 patterns (with 4 light modules before or after)
  const patA = [true, false, true, true, true, false, true, false, false, false, false];
  const patB = [false, false, false, false, true, false, true, true, true, false, true];
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c <= n - 11; c += 1) {
      let mA = true;
      let mB = true;
      for (let k = 0; k < 11; k += 1) {
        if (mat[r][c + k] !== patA[k]) mA = false;
        if (mat[r][c + k] !== patB[k]) mB = false;
      }
      if (mA || mB) score += 40;
    }
  }
  for (let c = 0; c < n; c += 1) {
    for (let r = 0; r <= n - 11; r += 1) {
      let mA = true;
      let mB = true;
      for (let k = 0; k < 11; k += 1) {
        if (mat[r + k][c] !== patA[k]) mA = false;
        if (mat[r + k][c] !== patB[k]) mB = false;
      }
      if (mA || mB) score += 40;
    }
  }

  // N4: dark/light module balance
  let dark = 0;
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (mat[r][c]) dark += 1;
    }
  }
  const pct = (dark * 100) / (n * n);
  const dev = Math.floor(Math.abs(pct - 50) / 5);
  score += dev * 10;

  return score;
}

function writeFormatInfo(mat, size, formatBits) {
  // Bit 14 is MSB, Bit 0 is LSB
  const bit = (idx) => Boolean((formatBits >> idx) & 1);
  // Top-left horizontal & vertical strips
  for (let i = 0; i <= 5; i += 1) mat[8][i] = bit(14 - i);
  mat[8][7] = bit(8);
  mat[8][8] = bit(7);
  mat[7][8] = bit(6);
  for (let i = 0; i <= 5; i += 1) mat[5 - i][8] = bit(5 - i);

  // Bottom-left vertical & top-right horizontal strips
  for (let i = 0; i <= 6; i += 1) mat[size - 1 - i][8] = bit(14 - i);
  for (let i = 0; i <= 7; i += 1) mat[8][size - 8 + i] = bit(7 - i);
}

/**
 * Encode UTF-8 text into a scannable ISO/IEC 18004 QR Code matrix (Versions 1..7, ECC L).
 * Returns `{ version, size, modules }` where `modules` is `boolean[][]` (true = dark).
 */
export function encodeQrMatrix(text) {
  const str = String(text || '');
  if (!str) return null;
  const payloadBytes = encodeUtf8Bytes(str);
  // Byte-mode overhead: 4 bits mode + 8 bits length = 12 bits -> needs ceil((12 + 8*N)/8) = N + 2 data codewords
  const spec = QR_VERSIONS_L.find((v) => payloadBytes.length <= v[2] - 2);
  if (!spec) return null;

  const [version, size, totalDataCw, numBlocks, dataPerBlock, ecPerBlock, alignCoords] = spec;

  // Build bitstream
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4); // Byte mode
  pushBits(payloadBytes.length, 8);
  for (const b of payloadBytes) pushBits(b, 8);

  const totalDataBits = totalDataCw * 8;
  const termLen = Math.min(4, totalDataBits - bits.length);
  for (let i = 0; i < termLen; i += 1) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCw = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j += 1) byte = (byte << 1) | bits[i + j];
    dataCw.push(byte);
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (dataCw.length < totalDataCw) {
    dataCw.push(padBytes[padIdx % 2]);
    padIdx += 1;
  }

  // Split into RS blocks & interleave
  const dataBlocks = [];
  const ecBlocks = [];
  for (let b = 0; b < numBlocks; b += 1) {
    const slice = dataCw.slice(b * dataPerBlock, (b + 1) * dataPerBlock);
    dataBlocks.push(slice);
    ecBlocks.push(rsEncodeBlock(slice, ecPerBlock));
  }

  const finalCodewords = [];
  for (let i = 0; i < dataPerBlock; i += 1) {
    for (let b = 0; b < numBlocks; b += 1) finalCodewords.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < ecPerBlock; i += 1) {
    for (let b = 0; b < numBlocks; b += 1) finalCodewords.push(ecBlocks[b][i]);
  }

  const finalBits = [];
  for (const cw of finalCodewords) {
    for (let i = 7; i >= 0; i -= 1) finalBits.push((cw >> i) & 1);
  }
  // Remainder bits (V2-V6 need 7 zero bits)
  if (version >= 2 && version <= 6) {
    for (let i = 0; i < 7; i += 1) finalBits.push(0);
  }

  // Initialize matrix & reserved function-pattern map
  const base = Array.from({ length: size }, () => new Array(size).fill(false));
  const reserved = Array.from({ length: size }, () => new Array(size).fill(false));

  const placeFinder = (topR, topC) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = topR + dr;
        const c = topC + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        reserved[r][c] = true;
        if (dr === -1 || dr === 7 || dc === -1 || dc === 7) {
          base[r][c] = false; // separator
        } else {
          const onOuter = dr === 0 || dr === 6 || dc === 0 || dc === 6;
          const onCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
          base[r][c] = onOuter || onCore;
        }
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Alignment patterns (V2+)
  for (const ar of alignCoords) {
    for (const ac of alignCoords) {
      if (reserved[ar][ac]) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const r = ar + dr;
          const c = ac + dc;
          reserved[r][c] = true;
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          base[r][c] = dist === 0 || dist === 2;
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    if (!reserved[6][i]) {
      reserved[6][i] = true;
      base[6][i] = i % 2 === 0;
    }
    if (!reserved[i][6]) {
      reserved[i][6] = true;
      base[i][6] = i % 2 === 0;
    }
  }

  // Dark module
  reserved[4 * version + 9][8] = true;
  base[4 * version + 9][8] = true;

  // Reserve format info strips
  for (let i = 0; i <= 8; i += 1) {
    reserved[8][i] = true;
    reserved[i][8] = true;
  }
  for (let i = 0; i <= 7; i += 1) {
    reserved[8][size - 1 - i] = true;
    if (i < 7) reserved[size - 1 - i][8] = true;
  }

  // Version 7 18-bit version info blocks
  if (version === 7) {
    for (let i = 0; i < 18; i += 1) {
      const bitVal = Boolean((VERSION_7_BITS >> i) & 1);
      const r = Math.floor(i / 3);
      const c = size - 11 + (i % 3);
      reserved[r][c] = true;
      base[r][c] = bitVal;
      reserved[c][r] = true;
      base[c][r] = bitVal;
    }
  }

  // Place data bits in zig-zag columns
  let bitIdx = 0;
  let goingUp = true;
  for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) rightCol -= 1; // skip timing column
    for (let step = 0; step < size; step += 1) {
      const r = goingUp ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc += 1) {
        const c = rightCol - dc;
        if (reserved[r][c]) continue;
        base[r][c] = bitIdx < finalBits.length ? Boolean(finalBits[bitIdx]) : false;
        bitIdx += 1;
      }
    }
    goingUp = !goingUp;
  }

  // Evaluate all 8 masks and choose lowest ISO penalty
  let bestMat = null;
  let bestScore = Infinity;
  for (let m = 0; m < 8; m += 1) {
    const cand = base.map((row) => row.slice());
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (!reserved[r][c] && maskBit(m, r, c)) {
          cand[r][c] = !cand[r][c];
        }
      }
    }
    writeFormatInfo(cand, size, computeFormatBitsL(m));
    const pen = computePenalty(cand);
    if (pen < bestScore) {
      bestScore = pen;
      bestMat = cand;
    }
  }

  return { version, size, modules: bestMat };
}

function escapeXmlAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Render crisp scannable inline SVG QR Code with 4-module quiet zone.
 * Returns empty string if text is empty or exceeds Version 7 capacity (>154 UTF-8 bytes).
 */
export function renderQrCodeSvg(
  text,
  { sizePx = 196, fg = '#0b1324', bg = '#fffdf7', label = 'Creator Payment QR Code' } = {},
) {
  const encoded = encodeQrMatrix(text);
  if (!encoded) return '';
  const { size, modules } = encoded;
  const quiet = 4;
  const vb = size + quiet * 2;
  const cmds = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (modules[r][c]) {
        cmds.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
      }
    }
  }
  const px = Math.max(64, Math.round(Number(sizePx) || 196));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vb} ${vb}" width="${px}" height="${px}" role="img" aria-label="${escapeXmlAttr(label)}" shape-rendering="crispEdges"><rect width="${vb}" height="${vb}" fill="${escapeXmlAttr(bg)}"/><path d="${cmds.join('')}" fill="${escapeXmlAttr(fg)}"/></svg>`;
}

/**
 * Strictly validate uploaded custom QR image data URL (PNG / JPEG / WebP only — rejects SVG/HTML/JS!).
 */
export function sanitizeCustomQrDataUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { ok: true, dataUrl: '', error: '' };
  if (!QR_DATA_URL_RE.test(trimmed)) {
    return { ok: false, dataUrl: '', error: 'invalid_qr_image' };
  }
  return { ok: true, dataUrl: trimmed, error: '' };
}

/**
 * Compress an uploaded image File/Blob in the browser into a compact WebP/JPEG QR data URL (<= maxBytes).
 */
export async function compressQrImageFile(file, { maxSide = 360, maxBytes = 65000 } = {}) {
  if (!file || typeof document === 'undefined') {
    throw new Error('qr_image_file_required');
  }
  const objUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('invalid_qr_image'));
      el.src = objUrl;
    });
    const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
    const w = Math.max(32, Math.round((img.width || maxSide) * scale));
    const h = Math.max(32, Math.round((img.height || maxSide) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const qualities = [0.85, 0.72, 0.58, 0.44];
    for (const mime of ['image/webp', 'image/jpeg']) {
      for (const q of qualities) {
        const dataUrl = canvas.toDataURL(mime, q);
        if (dataUrl.startsWith(`data:${mime};base64,`) && dataUrl.length <= maxBytes * 1.4) {
          const check = sanitizeCustomQrDataUrl(dataUrl);
          if (check.ok) return check.dataUrl;
        }
      }
    }
    const pngFallback = canvas.toDataURL('image/png');
    const check = sanitizeCustomQrDataUrl(pngFallback);
    if (!check.ok) throw new Error('qr_image_too_large');
    return check.dataUrl;
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}
