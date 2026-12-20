// Read a rectangular region in the current stage's own pixel grid, row-major.
// Formats are explicit: binary labels 0/1, alpha bytes, or RGBA bytes.
// No allocation proportional to the image and no writes to the input.
export function measureMask(data, width, height, format, roi = {x: 0, y: 0, w: width, h: height}) {
  if (!(data instanceof Uint8Array || data instanceof Uint8ClampedArray)) {
    throw new TypeError('Expected an unsigned byte array');
  }
  if (!['binary', 'alpha', 'rgba'].includes(format)) {
    throw new TypeError('Expected binary, alpha or rgba');
  }
  const stride = format === 'rgba' ? 4 : 1;
  if (![width, height].every(Number.isSafeInteger) || width < 1 || height < 1 ||
      data.length !== width * height * stride) {
    throw new RangeError('Dimensions do not match buffer');
  }
  const {x, y, w, h} = roi;
  if (![x, y, w, h].every(Number.isSafeInteger) || x < 0 || y < 0 || w < 1 || h < 1 ||
      x + w > width || y + h > height) {
    throw new RangeError('Invalid mask region');
  }
  const area = w * h;
  let transparent = 0, opaque = 0, foreground = 0, alphaSum = 0;
  for (let row = y; row < y + h; row++) {
    let i = (row * width + x) * stride + stride - 1;
    for (let col = 0; col < w; col++, i += stride) {
      let a = data[i];
      if (format === 'binary') {
        if (a > 1) throw new RangeError('Binary labels must be 0 or 1');
        a *= 255;
      }
      if (a === 0) transparent++;
      if (a === 255) opaque++;
      if (a >= 128) foreground++;
      alphaSum += a;
    }
  }
  return {area, foreground, opaque, transparent, soft: area - transparent - opaque,
    nonzero: area - transparent, meanAlpha: alphaSum / area};
}

// G4-B isolated A/B (issue #41). Node-only helpers use lazy imports so this
// module stays importable in a browser. Product sources on disk are never
// modified: the single experimental change is applied to an in-memory copy
// of the classic scripts, the same way the baseline was measured.
export const g4Zones = {
  shoulder: {x: 565, y: 320, w: 10, h: 16},
  sleeve: {x: 680, y: 535, w: 14, h: 30},
  crown: {x: 330, y: 70, w: 80, h: 30},
  face: {x: 330, y: 170, w: 120, h: 110},
};

// Exactly one experimental change: enable the local-texture term of the
// graph-cut data cost also for a single anchor (it is zero when anchors.length===1).
export const g4Patch = {
  find: 'c+=(anchors.length>1?.9:0)*(',
  replace: 'c+=0.9*(',
};

// G4-B follow-up (issue #44): the same single change, restricted to
// low-texture pixels (tex < 3) so textured hair regions keep the original cost.
export const g4RefinePatch = {
  find: g4Patch.find,
  replace: 'c+=((anchors.length>1||tex[i]<3)?.9:0)*(',
};

// Hair-edge control zones for ref2-sweater at its native 704 × 775 only.
export const g4HairZones = {
  'crown-edge': {x: 310, y: 42, w: 120, h: 28},
  'temple-left': {x: 276, y: 146, w: 20, h: 44},
  'temple-right': {x: 444, y: 135, w: 20, h: 35},
  'ear-left': {x: 271, y: 220, w: 12, h: 16},
  'ear-right': {x: 466, y: 198, w: 10, h: 20},
};

const g4FixtureSha256 = '62f5792a116760d6b692ce1c011712793783e849047a86cc8550b0709b472353';
const g4Sources = [
  'segmentation/classic.js',
  'segmentation/contours.js',
  'segmentation/manual.js',
  'background/cleanup.js',
  'segmentation/fusion.js',
  'anatomy/geometry.js',
  'pipeline/run.js',
];

function g4ApplyPatch(source, patch) {
  const first = source.indexOf(patch.find);
  if (first < 0 || first !== source.lastIndexOf(patch.find)) {
    throw new Error('G4 patch anchor must occur exactly once; the engine changed');
  }
  return source.slice(0, first) + patch.replace + source.slice(first + patch.find.length);
}

async function g4LoadEngine(patch) {
  const [{readFile}, vm] = await Promise.all([import('node:fs/promises'), import('node:vm')]);
  let js = '';
  for (const file of g4Sources) {
    js += await readFile(new URL('../src/' + file, import.meta.url), 'utf8') + '\n';
  }
  if (patch) js = g4ApplyPatch(js, patch);
  const context = vm.createContext({performance: {now: () => Date.now()}});
  new vm.Script(js, {filename: 'g4-inline.js'}).runInContext(context);
  return context;
}

// Minimal codec for the approved fixture (RGB8, non-interlaced) and RGBA output.
async function g4DecodePng(bytes) {
  const zlib = await import('node:zlib');
  let offset = 8, width, height;
  const idat = [];
  while (offset < bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.subarray(offset + 4, offset + 8).toString('ascii');
    if (type === 'IHDR') {
      width = bytes.readUInt32BE(offset + 8);
      height = bytes.readUInt32BE(offset + 12);
      if (bytes[offset + 16] !== 8 || bytes[offset + 17] !== 2 || bytes[offset + 20] !== 0) {
        throw new Error('Unsupported fixture PNG layout');
      }
    }
    if (type === 'IDAT') idat.push(bytes.subarray(offset + 8, offset + 8 + length));
    offset += 12 + length;
    if (type === 'IEND') break;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * 3;
  const rgb = Buffer.alloc(height * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  let position = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[position++];
    for (let x = 0; x < stride; x++) {
      const value = raw[position++];
      const a = x >= 3 ? rgb[y * stride + x - 3] : 0;
      const b = y > 0 ? rgb[(y - 1) * stride + x] : 0;
      const c = y > 0 && x >= 3 ? rgb[(y - 1) * stride + x - 3] : 0;
      let reconstructed;
      if (filter === 0) reconstructed = value;
      else if (filter === 1) reconstructed = value + a;
      else if (filter === 2) reconstructed = value + b;
      else if (filter === 3) reconstructed = value + ((a + b) >> 1);
      else if (filter === 4) reconstructed = value + paeth(a, b, c);
      else throw new Error('Unsupported PNG filter ' + filter);
      rgb[y * stride + x] = reconstructed & 255;
    }
  }
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    rgba[i * 4] = rgb[i * 3];
    rgba[i * 4 + 1] = rgb[i * 3 + 1];
    rgba[i * 4 + 2] = rgb[i * 3 + 2];
    rgba[i * 4 + 3] = 255;
  }
  return {width, height, rgba};
}

async function g4EncodePng(width, height, rgba) {
  const zlib = await import('node:zlib');
  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride)
      .copy(raw, y * (stride + 1) + 1);
  }
  const table = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    let crc = 0xffffffff;
    for (const byte of body) crc = table[(crc ^ byte) & 255] ^ (crc >>> 8);
    const crcBuffer = Buffer.alloc(4);
    crcBuffer.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
    return Buffer.concat([length, body, crcBuffer]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, {level: 9})),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function g4Composite(pixels, width, height, background) {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const alpha = pixels[i * 4 + 3] / 255;
    for (let c = 0; c < 3; c++) {
      out[i * 4 + c] = Math.round(pixels[i * 4 + c] * alpha + background * (1 - alpha));
    }
    out[i * 4 + 3] = 255;
  }
  return out;
}

// Runs the unchanged engine and one experimental patch on the approved
// fixture and measures the G4 control zones. Optionally writes composite PNGs
// on white, black and gray backgrounds into evidenceDir.
export async function runG4Ab({evidenceDir = null, patch = g4Patch, label = 'experiment'} = {}) {
  const [{readFile, mkdir, writeFile}, crypto] = await Promise.all([
    import('node:fs/promises'), import('node:crypto'),
  ]);
  const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
  const fixture = await readFile(new URL('../fixtures/ref2-sweater/original.png', import.meta.url));
  const fixtureSha256 = sha256(fixture);
  if (fixtureSha256 !== g4FixtureSha256) {
    throw new Error('Unexpected fixture SHA-256: ' + fixtureSha256);
  }
  const {width, height, rgba} = await g4DecodePng(fixture);
  // Keep the historical G4 A/B experiment isolated from newer automatic head stages.
  const options = {scheme: 'classic', hair: true, closedForm: true, rgbLock: true, d20: true};
  const runs = {};
  for (const [runLabel, activePatch] of [['baseline', null], [label, patch]]) {
    const context = await g4LoadEngine(activePatch);
    const result = context.runD13(rgba, width, height, options);
    const pixels = new Uint8ClampedArray(width * height * 4);
    pixels.set(result.pixels);
    const zones = {};
    for (const [name, roi] of Object.entries({...g4Zones, ...g4HairZones})) {
      zones[name] = measureMask(pixels, width, height, 'rgba', roi);
    }
    runs[runLabel] = {pixels, zones};
  }
  let diffPixels = 0, diffMax = 0, diffSum = 0;
  for (let i = 0; i < width * height; i++) {
    const a = runs.baseline.pixels[i * 4 + 3];
    const b = runs[label].pixels[i * 4 + 3];
    if (a !== b) {
      diffPixels++;
      const d = Math.abs(a - b);
      diffSum += d;
      if (d > diffMax) diffMax = d;
    }
  }
  const pngs = [];
  if (evidenceDir) {
    await mkdir(evidenceDir, {recursive: true});
    for (const runLabel of ['baseline', label]) {
      for (const [name, background] of [['white', 255], ['black', 0], ['gray', 128]]) {
        const file = `g4-${runLabel}-${name}.png`;
        const bytes = await g4EncodePng(width, height, g4Composite(runs[runLabel].pixels, width, height, background));
        await writeFile(`${evidenceDir}/${file}`, bytes);
        pngs.push({file, sha256: sha256(bytes)});
      }
    }
  }
  const publicRun = runLabel => ({
    zones: runs[runLabel].zones,
    opaque: measureMask(runs[runLabel].pixels, width, height, 'rgba').opaque,
    soft: measureMask(runs[runLabel].pixels, width, height, 'rgba').soft,
    transparent: measureMask(runs[runLabel].pixels, width, height, 'rgba').transparent,
  });
  return {
    width, height, fixtureSha256, options, patch: label,
    baseline: publicRun('baseline'),
    experiment: publicRun(label),
    diff: {pixels: diffPixels, maxAbs: diffMax, meanAbs: diffPixels ? diffSum / diffPixels : 0},
    pngs,
  };
}
