# D34 Contour Marks — owner-marked contour, applied last (owner review pending)

Open `index.html` offline. D34 is the approved D32 base (CF matting on,
D22 geometry) with one workflow change: **brush marks are applied LAST**,
after every automatic stage, on every route.

Why: on the owner fixture the right side of the face/hair is blown out to
near-white and is indistinguishable from the wall by color. Fully automatic
color-based decisions either leave white chunks (D32) or eat the perceived
contour (D33, rejected by owner). D34 therefore keeps the automatic pipeline
running everywhere (D20 fusion and humanGeometry22 are no longer skipped
when strokes exist) and then applies the owner's brush marks as the final
word:

- `+ Объект` (keep, kind=1): sets native alpha 255 and restores original RGB.
- `− Фон` (remove, kind=-1): clears alpha to 0.

Marks also seed the graph cut inside d9 (pre-existing behavior), so they
guide the matting, not only paint over it.

## Verified (local Node harness, native resolution, owner fixture)

- No strokes: output byte-identical to D32 (regression check).
- Simulated marks (2 keep strokes over the blown right rim, 1 remove stroke
  over the white shoulder gap): every marked px honored exactly
  (36 102 keep px all alpha=255, 5 429 remove px all alpha=0, 0 violations);
  automatic stages still ran (humanGeometry22 changed 145 985 px);
  skin-tone px wrongly cleared in the face box: 679 (D32: 2124) — the keep
  marks seed the graph cut and improve recovery beyond the marked area.

## How to use

1. Open `index.html`, load the photo, wait for the automatic result.
2. Open «Дополнительные инструменты», pick `+ Объект` (green) and paint over
   everything that must stay (blown rim, hair wisps, beard edge).
3. Pick `− Фон` (red) and paint over background chunks that must go.
4. The result re-runs automatically after each stroke («Автообработка после
   мазка» is on); or press «Удалить фон повторно». Undo/Clear available.

## Status

Draft candidate. Default files (D22…D33) are untouched. CI:
`.github/workflows/d34-offline.yml` compares D32 vs D34 on the four public
fixtures plus the owner fixture (must be identical without strokes) and
uploads evidence (`d34-browser-evidence`).
