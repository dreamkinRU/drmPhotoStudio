# Release preparation · Algorithmic v2

## Candidate

- Branch: `vibe/release-candidate-d84332`.
- Base: PR #38, `c96ed996e16de66fc470554823de2ecbaaaac1fb`.
- Target for the candidate PR: `alg/review/first-wave`; final merge target remains PENDING.

## Included

- PR #47 lineage: `d21cf974…` and `031324bf…`; PR #43 is not applied separately.
- PR #48: G3 resolution planning, `88f01d9…`.
- PR #46: second series registry, `9e51ac8…`.
- PR #49: common worker pool and onboarding, commits `268b5b6`, `e71db14`, `6513779`.
- Issues #40 and #42: diagnostic helpers `ref2MaskStats` and `strandPixelErrors` with tests and documentation.

## Excluded

- PR #43: superseded by PR #47.
- PR #45: role-based queue protocol superseded by PR #49 common-pool model.

## Verification

- Root tests: 14/14 PASS.
- Algorithmic package tests: 21/21 PASS.
- `node algorithmic-v2/build/build.mjs --check`: PASS.
- Offline Chromium and full CI: to be verified on the candidate PR.
- Device memory measurements: NOT RUN.

## Owner gates — PENDING

- Visual acceptance of PR #47, PR #48 and the combined candidate.
- Merge target and merge approval.
- Release version, release type, tag and publication.
- Device memory acceptance.

No merge, tag, deployment or publication is performed by this preparation.
