# Release preparation · Algorithmic v2

## Candidate

- Integration branch for this draft: `vibe/release-integration-d84332`.
- Candidate source: `vibe/release-candidate-d84332` (`f76cbc2acd82867388181f3f7a01bfe622fc1798`).
- UI concepts source: `vibe/ui-layout-mockups-d84332` (`daecf98d8a0d4653a5745cf1ef857ca7af8f1659`); static mockups, not a working redesign.
- Base: `origin/main` (`356772fd6a6a6de756feb0218da3d260c0fd0fef`).
- Original candidate base: PR #38, `c96ed996e16de66fc470554823de2ecbaaaac1fb`.
- Target for the original candidate PR: `alg/review/first-wave`; final merge target remains PENDING.

## Included

- PR #47 lineage: `d21cf974…` and `031324bf…`; PR #43 is not applied separately.
- PR #48: G3 resolution planning, `88f01d9…`.
- PR #46: second series registry, `9e51ac8…`.
- PR #49: common worker pool and onboarding, commits `268b5b6`, `e71db14`, `6513779`.
- Issues #40 and #42: diagnostic helpers `ref2MaskStats` and `strandPixelErrors` with tests and documentation.
- UI concepts from PR #51: `docs/ui-concepts/`; static mockups only, with no product-code or visual-acceptance claim.

## Excluded

- PR #43: superseded by PR #47.
- PR #45: role-based queue protocol superseded by PR #49 common-pool model.

## Verification

- Local integrated dependency-free tests: 14/14 release tests, 21/21 algorithmic tests, and 16/16 full root tests PASS.
- `node algorithmic-v2/build/build.mjs --check`: PASS.
- Local offline Chromium: technical PASS; canvas and downloaded PNG SHA-256 values match.
- Quality gates: `crown-core` and `background-above-shoulder` remain `met:false`; technical CI is not visual acceptance.
- Device memory measurements: NOT RUN.

## Owner gates — PENDING

- Working redesign implementation and visual acceptance of the combined candidate.
- Merge target and merge approval.
- Release version, release type, tag and publication.
- Device memory acceptance.

No merge, tag, deployment or publication is performed by this preparation.
