Experimental offline D7.23 release, requested by the project owner.

- Real ViTMatte Alpha + spatial F/B reconstruction; standalone Python CLI; Object Freeze.
- Visual acceptance remains **FAIL** on the previous single-photo experiment. This is a pre-release and not the latest stable release.
- Stable v0.5.1, Preview and Draft PR #13 are unchanged. No browser engine integration in this release.
- Model weights obtained separately from the upstream source; no private photos, diagnostic ZIPs, masks or tensors are published.
- The release workflow requires a real ONNX synthetic-fixture smoke test before publishing. See README for local setup and limitations.
