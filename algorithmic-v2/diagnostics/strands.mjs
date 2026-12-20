// Fixed 8×8 sample grid. An opaque input prevents the existing-alpha shortcut.
const size = 96;
const grid = 8;
function covered(x, y) {
  const bundle = (x - 48) ** 2 + (y - 60) ** 2 <= 28 ** 2;
  const opening = ((x - 48) / 4) ** 2 + ((y - 60) / 12) ** 2 < 1;
  if (bundle) return !opening;
  if (y < 7 || y >= 40) return false;
  const dx = x - 48, offset = (y - 23) * 0.625;
  return Math.abs(dx - offset) <= 0.375 || Math.abs(dx + offset) <= 0.25;
}

function encodeSRGB(value) {
  const s = value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
  return Math.round(255 * s);
}

export function strandCase({light = false, gradient = false} = {}) {
  const alpha = new Uint8Array(size * size);
  const rgba = new Uint8ClampedArray(4 * alpha.length);
  const gap = new Uint8Array(alpha.length);
  for (let i = 0; i < alpha.length; i++) {
    const x = i % size, y = Math.floor(i / size);
    let count = 0;
    for (let sy = 0; sy < grid; sy++) {
      for (let sx = 0; sx < grid; sx++) {
        if (covered(x + (sx + 0.5) / grid, y + (sy + 0.5) / grid)) count++;
      }
    }
    const a = count / (grid * grid);
    alpha[i] = Math.round(a * 255);
    gap[i] = +(a === 0 && x >= 44 && x < 52 && y >= 48 && y < 72);
    const f = light ? 0.85 : 0.025;
    const b = (light ? 0.025 : 0.85) + (gradient ? (light ? 0.08 : -0.28) * x / (size - 1) : 0);
    const c = encodeSRGB(a * f + (1 - a) * b);
    rgba.set([c, c, c, 255], i * 4);
  }
  return {width: size, height: size, rgba, alpha, gap};
}

// SAD is the unscaled sum of absolute errors on [0,1]. MSE is per pixel.
export function strandErrors({alpha, gap}, pixels) {
  if (!(alpha instanceof Uint8Array) || !(gap instanceof Uint8Array) || !alpha.length ||
      gap.length !== alpha.length || pixels.length !== 4 * alpha.length ||
      !(pixels instanceof Uint8ClampedArray || pixels instanceof Uint8Array)) {
    throw new TypeError('Expected aligned reference alpha, gap and RGBA byte arrays');
  }
  let sad = 0, squared = 0, soft = 0, softError = 0, holes = 0, leakage = 0;
  for (let i = 0; i < alpha.length; i++) {
    const error = Math.abs(pixels[4 * i + 3] - alpha[i]) / 255;
    sad += error;
    squared += error * error;
    if (alpha[i] > 0 && alpha[i] < 255) {
      soft++;
      softError += error;
    }
    if (gap[i]) {
      holes++;
      leakage += pixels[4 * i + 3] / 255;
    }
  }
  return {
    sad, mse: squared / alpha.length,
    softMAE: soft ? softError / soft : null,
    gapMeanAlpha: holes ? leakage / holes : null,
  };
}

export function strandPixelErrors(referenceAlpha, outputAlpha) {
  if (referenceAlpha.length !== outputAlpha.length) throw new TypeError('Alpha length mismatch');
  let falsePixels = 0, lostPixels = 0;
  for (let i = 0; i < referenceAlpha.length; i++) {
    if (referenceAlpha[i] === 0 && outputAlpha[i] >= 128) falsePixels++;
    if (referenceAlpha[i] >= 128 && outputAlpha[i] < 128) lostPixels++;
  }
  return {falsePixels, lostPixels};
}
