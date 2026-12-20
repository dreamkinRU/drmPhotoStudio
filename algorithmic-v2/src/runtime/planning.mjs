// G3 planning API shared by the deterministic build and the browser planner.
export const resolutionMP = Object.freeze([0.5, 1, 2, 4, 8]);
export const budgetBytes = 500_000_000;

export function workingSize(width, height, mp = 4) {
  if (![width, height].every(v => Number.isSafeInteger(v) && v >= 2)
      || !Number.isSafeInteger(width * height)) {
    throw new RangeError('Expected integer dimensions of at least two pixels');
  }
  if (!resolutionMP.includes(mp)) throw new RangeError('Unsupported resolution');
  const limit = mp * 1_000_000;
  if (width * height <= limit) return {width, height};
  const scale = Math.sqrt(limit / (width * height));
  const w = Math.floor(width * scale);
  const h = Math.floor(height * scale);
  if (Math.min(w, h) < 2) throw new RangeError('Too narrow at this resolution');
  return {width: w, height: h};
}

// Resource estimates for the planned bounded pipeline, not live browser measurements.
// Assume the full decoded input is disposed before processing begins.
export function preflight(width, height, mp = 4) {
  const size = workingSize(width, height, mp);
  const pixels = size.width * size.height;
  const source = width * height;
  const reserve = 96_000_000;
  if (source > Math.floor((Number.MAX_SAFE_INTEGER - reserve - 8 * pixels) / 4)) {
    throw new RangeError('Decode size exceeds integer precision');
  }
  const decodeBytes = 4 * source + 8 * pixels + reserve;
  // Input, output, six byte maps, two full canvases, capped preview overlay.
  const surfaces = (8 + 6 + 8) * pixels + 4 * Math.min(pixels, 4_000_000);
  const pyramid = 32_000_000;
  const scratch = 70_000_000;
  const localMatting = 110_000_000;
  const processBytes = surfaces + pyramid + scratch + localMatting + reserve;
  const peakBytes = Math.max(decodeBytes, processBytes);
  return {size, decodeBytes, processBytes, peakBytes, fits: peakBytes <= budgetBytes};
}
