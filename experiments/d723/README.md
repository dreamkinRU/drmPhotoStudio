# drmPhotoStudio v0.6.0-d723.1 — experimental offline Hair Lab

This is an experimental **pre-release**, not a new stable website build. Stable v0.5.1 and the deployed D7.13 Preview are unchanged. The owner requested publication despite the preceding visual FAIL. This release must not be interpreted as visual acceptance.

D7.23 runs the fixed rembg ViTMatte Small Distinctions-646 ONNX export on a complete D7.13 Diagnostic ZIP, then solves a coupled foreground/background color system with fixed neural Alpha. Object Freeze restricts writes to the original semantic hair region. This is not neural FBA Matting.

## Run locally (Python 3.13 or compatible)

1. Download the release ZIP and extract it.
2. Run `python -m pip install -r requirements.txt`.
3. Obtain the upstream model from https://github.com/danielgatis/rembg/releases/download/v0.0.0/vitmatte-small-distinctions-646.onnx
4. Export a complete Diagnostic ZIP from https://dreamkinru.github.io/drmPhotoStudio/v2/ (D7.9 with D7.4 reference or D7.4; original RGB must match processing dimensions).
5. Run `python d723.py drmPhotoStudio-diagnostic.zip vitmatte-small-distinctions-646.onnx result`.

Outputs: d723-candidate.png, d723-rembg-alpha.png, rembg-trimap.png and metrics.json. All inference and output generation are local. The model SHA-256 is checked before inference. Dependencies and weights are obtained separately; the release does not redistribute model weights. Review upstream model and dataset license terms before commercial distribution.

## Known limitations

Prior private single-photo experiment: upper halo remains/widens, left-edge dark/yellow patches, right bright edge persists. No ground-truth alpha; D7.4 Balanced rather than Auto was the comparison. The portable CLI is adapted from that experiment (same trimap and F/B equations; no private-photo crop coordinates or prior candidate requirement). CI tests a generated synthetic fixture with real ONNX, not portrait quality or browser integration. No private diagnostic data, photos, masks, outputs or tensors are bundled. Do not replace the stable engine with this experiment.
