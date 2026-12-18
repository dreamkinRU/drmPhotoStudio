# D11 independent saliency comparison — rejected for product

Baseline: D10.1 commit c3cde2bf80dcfa0043917bb6a1fbc59dbc7757a0, user visual FAIL. Public originals extracted from existing D9.3 artifact 17124938367. D10.1 PNGs used only as visual reference, never as input masks. No neural inference, model weights, or network in the local computations.

Sources examined:
- Yang et al., CVPR 2013, Manifold Ranking: https://github.com/yangchuancv/ranking_saliency/tree/3e322661282b500bd781829f3e50c6771073f6ca . No explicit license found in tree/README.
- Cheng et al., TPAMI 2015, Region Contrast: https://mmcheng.net/SalObj/ . Author license at https://mmcheng.net/code-data/ CC BY-NC-SA 4.0; formal permission required for commercial use. Source mirror examined, not copied into product.
- Wei et al., ECCV 2012, Geodesic Saliency and Perazzi et al., CVPR 2012, Saliency Filter: https://github.com/garyzhao/SaliencyBaseline/tree/2fba5d98f7fcdaaf565f254e99923e7d19b4267c . README explicitly restricts use to noncommercial purposes.

Local evaluation used independent Python numerical reproductions of the mathematical principles, not original unmodified MATLAB/C++ binaries. Region Contrast is simplified (8-level RGB quantization, Felzenszwalb regions, no author-specific histogram smoothing/border suppression), geodesic clipping uses median adjacent nearest distance, SF no original pixel upsampling. No upstream numerical parity established. Used SLIC and OpenCV 4.13.0 GrabCut, common thresholds for each independent saliency map, 420px analysis, full-dimension PNG exports with bilinear mask upscale. No new hair matting. No ground-truth masks for these photos.

## Foreground coverage (percent of image at Alpha >= 128; NOT accuracy)

| Public fixture | MR | RC | Geo | SF | Median | RC/Geo max | Saliency rectangle | Saliency seeds | Rectangle only |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Alex | 12.3 | 34.1 | 14.5 | 10.2 | 21.9 | 34.1 | 33.8 | 34.0 | 33.1 |
| John Snow | 7.4 | 44.5 | 10.8 | 5.1 | 6.5 | 45.7 | 56.6 | 77.6 | 55.2 |
| Group | 7.6 | 16.1 | 16.3 | 7.9 | 10.4 | 16.7 | 45.9 | 47.9 | 45.9 |
| Obama | 18.9 | 22.1 | 19.2 | 16.3 | 19.1 | 19.6 | 22.4 | 31.3 | 52.9 |

36 full-resolution result PNGs plus 20 analysis-size maps generated locally. Visual review: MR/Geo/SF retain faces but remove clothing; RC performs well on Alex, fails group and retains snow. Median and RC/Geo max fail group. Rectangle and seed variants recover more clothing, but leave snow, crop lower garments, or retain building background. No tested combination consistently improves D10.1. Visual FAIL; no autonomous D11 HTML, no release, no CI. No image bytes or restricted source committed. Existing D10.1 and D9.6 retained. For strict Zero Neural, investigate user-assisted foreground/background marks as a distinct optional workflow (not an automatic replacement); any relaxation of the user's zero-model or fully automatic constraints requires explicit approval.
