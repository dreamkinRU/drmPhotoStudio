# D23 Steerable Hair — Zero Neural experimental candidate
## Status: opt-in experiment (visual acceptance NOT passed)

The D23+ stages in this file are **disabled by default** (checkbox "экспериментальные стадии" / `opts.experimental`). With default settings the output is **byte-identical to the approved D22 baseline** on all public fixtures (verified pixel-exact on alex_lacamoire1, johnsnow_test1, kit_with_rose, obama1).

The experimental stages caused a white-halo regression on private photos (shoulders, curly hair) and were reverted to opt-in. They must not be enabled for real work until redesigned and visually approved by the owner.


Open index.html offline. D23 preserves D22 as the baseline and adds orientation-agnostic strand recovery via a steerable filter bank. No model or runtime dependency. RGB unchanged. Manual and group routes unchanged.

## What D23 adds over D22

D22's strand detector (inherited from D9.6) only recovered dark hair on smooth bright backgrounds. D23 replaces this with:

1. **Steerable filter bank** — 2nd derivative of Gaussian at 6 orientations × 3 scales (σ=1.2, 2.4, 4.8). Max-pooled across orientations so a strand only needs to align with one filter. Works for dark-on-light AND light-on-dark hair.
2. **Local background modeling** — median filter with local std estimation instead of requiring a smooth background. Works on textured/cluttered backgrounds.
3. **Directional coherence check** — verifies the filter response is consistent along the dominant orientation, rejecting isolated noise blobs.
4. **Multi-anchor support** — processes each detected head/portrait anchor independently, enabling group photo hair recovery.
5. **Confidence-weighted alpha projection** — soft blending based on filter response strength, local contrast, and directional coherence, instead of binary ridge detection. Protects existing strong foreground strands.
6. **Connectivity gating** — only keeps strands connected to existing foreground alpha, preventing isolated false positives.

## Algorithm details

- Filter: `G''(u; σ) = exp(-(u²+v²)/2σ²) / (2πσ²) · (u²/σ⁴ - 1/σ²)` rotated to θ = kπ/6
- Response: max over orientations per scale, then max across scales with weight (1 + 0.3·scale_idx)
- Background: median of 7×7 sampled neighborhood (step 2), std for noise floor
- Strand evidence: response > 2.5×(std·0.5+2) AND |lum - median| > std·1.5+8
- Coherence: sum of responses at ±1,±2 along dominant orientation > 1.5× center response
- Confidence: 0.4·(resp/4·noise) + 0.3·(contrast/3·std+16) + 0.3·(coherence/3·resp)
- Alpha: contrast / (|fgLum - bgLum| + contrast), capped at 0.85, weighted by confidence

## Limitations

- Very fine hair (sub-pixel width) may not trigger sufficient filter response
- Curly/coiled hair with rapidly changing orientation may fail coherence check
- Hair perfectly matching local background color won't be detected
- Extreme motion blur destroys directional coherence

## Testing

Browser CI checks real offline worker and PNG download. Controlled stress tests verify strand recovery on synthetic hair applied to textured backgrounds. Four public originals must remain RGBA-identical to D22.

Draft only; no release or merge.
