> **REJECTED by owner (visual acceptance).** D33's color-distance feather
> ate the blown-out right rim of the face/hair/beard: 30 939 px cleared
> inside the perceived head contour vs 18 540 in D32. The color-based
> metrics in this file measured "wall-colored px", not the perceived
> contour, and were misleading for this fixture. Superseded by D34
> (owner-marked contour applied last). Kept for history; do not promote.

# D33 Geometry Guards — backdrop-aware geometry recovery (owner review pending)

Open `index.html` offline. D33 is D32 (CF matting on) with one change: the
D22 `humanGeometry22` stage no longer paints alpha blindly inside its
recovered head outline. It now builds a **local backdrop reference field**
and uses it two ways:

1. **Soft feather (mirror/recovery loops).** Cleared px inside the head
   outline get alpha proportional to their color distance from the local
   backdrop reference: wall px stay cleared, skin/hair/cloth return opaque,
   blown-out transition px get a ramp instead of a hard cut. Skin-tone px
   (warm model, `g>b+2`) always return opaque. The outline is extended by
   `radius*0.15` on the missing side with a linear ramp, so the transition
   zone is recovered softly instead of being cut at the ellipse bound.
2. **Hard guard (shoulder DP / hole filler).** Flat px (5x5 luminance
   stddev < 1.5) matching the local backdrop reference are never painted.
   Textured px (fabric, skin, hair) are never blocked.

Backdrop reference construction (all data-driven, no models):

- Grid cells over the analysis image; per-cell **median** color of currently
  transparent px plus per-cell color **uniformity** (stddev < 8). Uniformity
  keeps fabric/skin/mixed cells out — clothing touching the frame border
  cannot enter the backdrop palette.
- **Palette** = medians of uniform outer-ring cells (the backdrop touches
  the frame border; dropped face skin does not form the outer ring).
- A cell is a backdrop reference only if uniform AND its median matches the
  palette; other cells borrow the nearest qualifying cell (multi-source BFS),
  so face-interior references come from real backdrop, not from dropped skin.

## Measured on the owner fixture (local Node harness, native resolution)

Defect metrics on `experiments/evidence/user-photo/original.jpg`
(close-up portrait, blown-out right edge, flat white wall):

| Metric | D32 | D33 |
|---|---|---|
| skin-tone px wrongly cleared in face box | 2124 | 217 |
| pure-white wall px painted opaque by geometry | 11219 | 330 |
| shoulder wall-chunk opaque px (x654-706, y750-843) | 4836 | 944 |
| shirt/shoulder opaque px restored (bottom-right zone) | 10751 | 10751 |

Public fixtures (alex_lacamoire1, johnsnow_test1, kit_with_rose, obama1):
byte-identical alpha to D32 (the geometry stage does not fire on them), so
no regressions; note this also means the new code paths are only exercised
by close-up portraits with facial dropout.

## Status

Draft candidate. Default files (D22…D32) are untouched. Promotion requires
owner visual approval. CI: `.github/workflows/d33-offline.yml` compares
D32 vs D33 on the four public fixtures plus the owner fixture and uploads
evidence (`d33-browser-evidence`).
