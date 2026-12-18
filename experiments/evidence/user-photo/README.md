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

## Correction (2026-12-18, after instrumented d9 analysis)

The earlier "white strip kept along the right silhouette" diagnosis was
WRONG — an artifact of a metric that summed opaque pixels over all heights
and of misread comparison panels. Instrumented facts:

- d9 classifies the pure-white right band correctly as background
  (P=0.047, L=0 at analysis resolution); the band y0-640, x820-958 has
  ZERO opaque pixels in the D22 output.
- The opaque region at x>820 comes mostly from y>640: that is the
  person's heather-gray shoulder/collar (verified on the original crop) —
  correctly kept subject, not a defect.
- The hair on this photo is dark brown; face spans roughly x480-800.

Real remaining quality issues on this photo are edge-quality issues
(jagged contour steps, light fringes at hair/shoulder boundaries), the
same class as the owner's original complaints. The D31 local-backdrop
flood experiment (local only, NOT committed) was found to eat light skin
on the right side of the face (12.7K px at x640-800) because the local
reference field is polluted by mixed wall+skin cells; it is abandoned
in its current form.

user-current-result.jpg: original / current default on white / on magenta,
full frame, for owner visual review.

## D32 candidate evidence (CF matting)

- user-d22-vs-d32.jpg — full frame: original / D22 / D32 (D22+CF) on magenta.
- zone-hair.jpg, zone-beard.jpg, zone-shoulders.jpg — 2x zooms:
  original / D22 / D22+CF / D22+CF+dehalo. CF is the cleanest in hair and
  beard; dehalo over-corrects (white temple patch, eroded beard) and is
  excluded from the candidate.
- pub-johnsnow_test1-cf.jpg, pub-alex_lacamoire1-cf.jpg — public fixtures,
  D22 vs D22+CF zooms: improved or neutral, no regressions found.

## D32 remaining-defect review zooms (owner feedback: "better, but not enough")

- d32-zone-hair.jpg, d32-zone-beard.jpg, d32-zone-shoulders.jpg —
  original / D32 on magenta / D32 on white, 2x zooms of the three
  owner-identified defect zones, for owner marking of remaining defects.
- D32 metrics on this fixture: hard alpha steps hair=1, beard=29,
  shoulders=13; interior holes=0 in all zones.

## D33 candidate evidence (geometry guards)

Owner feedback on D32: "face still cut, chunks of background on shoulders".
Numeric root cause: the D22 humanGeometry22 stage painted alpha blindly
inside its recovered head outline — 11219 pure-white wall px painted opaque
(white strips along the right face edge + shoulder chunk), while 2124
skin-tone px remained wrongly cleared in the face box.

D33 adds a data-driven local backdrop reference field (uniform-cell medians
+ outer-ring palette + nearest-cell BFS) and uses it as a soft color-distance
feather in the mirror/recovery loops and as a flat-px hard guard in the
shoulder/hole sites. Measured on this fixture (local Node harness):

| Metric | D32 | D33 |
|---|---|---|
| skin-tone px wrongly cleared in face box | 2124 | 217 |
| pure-white wall px painted opaque | 11219 | 330 |
| shoulder wall-chunk opaque px | 4836 | 944 |
| shirt/shoulder opaque px (bottom-right) | 10751 | 10751 |

- user-d32-vs-d33.jpg — full frame, D32 (left) vs D33 (right) on magenta.
- user-d32-vs-d33-right-zoom.jpg — right face edge zoom, D32 vs D33.
- user-d32-vs-d33-shoulder-zoom.jpg — shoulder zone zoom, D32 vs D33.

Public fixtures: byte-identical alpha to D32 (geometry stage does not fire
on them) — no regressions, but also no exercise of the new code paths.
