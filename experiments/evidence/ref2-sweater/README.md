# ref2-sweater fixture (owner-approved for public repo)

Owner-provided reference photo: man in a cream cable-knit sweater with a
lavalier mic, dark hair, indoor background (green wall, posters on the
right). 704x775 PNG. Published with explicit owner approval.

Baseline measured with the local Node harness (D34 = D32 base, no marks):

- route automatic-classic, D20 kept original mask (D18), humanGeometry22
  did not fire (no facial dropout detected)
- person = single connected component; 0 hard alpha steps (>200 jumps)
  on both axes; no holes in face/sweater
- defect 1: beige background fragment kept right of the head,
  2690 px at x560-640, y317-389 (posters on the wall), mean RGB
  (198,184,169) — the blob visible right of the shoulder
- defect 2: notch in the hair crown silhouette at x~482 (~100 px deep
  vertical drop of the top boundary) plus smaller notches on the left

d34-baseline-magenta.png: D34 baseline composited on magenta.
