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
