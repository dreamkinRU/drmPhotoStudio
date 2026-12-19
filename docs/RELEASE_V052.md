# drmPhotoStudio v0.5.2 — Mobile result first

## Links

- Stable app: https://dreamkinru.github.io/drmPhotoStudio/
- Algorithmic Hair v3.0.0: https://dreamkinru.github.io/drmPhotoStudio/v3/
- Legacy v2 preview: https://dreamkinru.github.io/drmPhotoStudio/v2/
- Source commit: https://github.com/dreamkinRU/drmPhotoStudio/commit/COMMIT_SHA

## Changes

- Mobile result is full-width and appears before background options and the secondary original view; desktop layout is unchanged.
- Root navigation links to `/v2/` and `/v3/`; versioned pages link back to stable and each other.
- Pages restores the immutable v3.0.0 and v0.6.1-rc.1 browser packages with SHA-256 and build-SHA verification.
- Published model checksum manifests are normalized to package-relative paths and verified from each package root.
- Post-deployment smoke tests require HTTP 200 for `/`, `/v2/`, and `/v3/` and verify both packaged build SHA values.
- The living release checklist is enforced by dependency-free tests in Static CI and Pages.

## Verification

Publication requires successful exact-source-SHA runs of Static CI and Pages, real browser inference, matte-v3, and mobile-model-benchmark. Mobile layout is measured at 390×844 in Chromium; this is not a claim of physical-device acceptance.

## Scope

D35 remains in `experiment/d9-zero-neural`. Its rejected crown-recovery rule is not included in this stable release. No private photographs are included.
