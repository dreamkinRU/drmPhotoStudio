# User fixture: close-up portrait, two-tone wall (owner-provided, approved for public repo)

Owner-provided photo (2026-12-13), approved explicitly for publication in
this public repository for use as a regression fixture.

## Reproduced defect on the approved D22 baseline (default pipeline)

- A bright white wall strip stays attached along the entire right
  silhouette (hair top -> cheek -> jaw -> neck/shoulder curve -> bottom
  of frame). In the right strip (x>820) 77,247 of 176,640 pixels remain
  opaque (44%) — background wrongly kept as foreground.
- Shoulder/collar edges are rough: the light-gray shirt is only 27.5 RGB
  distance from the cream wall tone.
- Crown hair strands are preserved well (no defect there).

## Root cause (measured on the original)

| Region | Mean RGB | Distance to white strip |
|---|---|---|
| Wall left (cream) | (190, 177, 118) | 97.0 |
| Wall right (pure white band) | (253, 254, 254) | — |
| Shirt | (189, 173, 166) | 78.3 |
| Wall left vs shirt | — | 27.5 |

d9 builds a GLOBAL background color model dominated by the cream tone.
The pure-white right band (distance 97 from the cream prototype) is not
recognized as background and is even selected as foreground seed
(high distance from bg prototypes -> ranked as confident foreground).

## Planned fix (D31)

Spatially-adaptive (local) background color field: estimate the background
reference color per coarse grid cell from already-removed (confident-bg)
pixels, interpolate, and flood-remove frame-connected pixels that match
their LOCAL background reference. Protects the subject because the flood
stops at color discontinuities (shirt is 78 from white, 27.5 from cream —
above the removal threshold).

Files: original.jpg, user-photo-d22-review.jpg (original / D22 on white /
D22 on magenta / alpha), user-right-zoom.jpg (the white strip defect),
user-crown-zoom.jpg (crown, healthy).
