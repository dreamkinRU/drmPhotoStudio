# Algorithmic v2 working agreement

Read [docs/release-lessons.md](docs/release-lessons.md) before planning, editing, committing, reviewing, merging, tagging, deploying, or publishing.

## Frozen LightLM product

- Stable LightLM is commit `356772fd6a6a6de756feb0218da3d260c0fd0fef`, release `v0.5.2`, and annotated tag `LightLM`.
- Do not edit the stable root app, immutable `/v2/` or `/v3/` packages, model files, Pages workflow, inference workflow, or release workflow while developing Algorithmic v2.
- `tests/algorithmic-v2.test.mjs` pins the stable file SHA-256 values. A change to any pinned file is a stop signal, not a routine test update.

## Clean-room scope

- Active product code belongs in `algorithmic-v2/`; its dedicated checks are `tests/algorithmic-v2.test.mjs`, `algorithmic-v2/browser.test.mjs`, and `.github/workflows/offline-v2.yml`.
- The product must remain fully algorithmic and offline: no neural networks, model weights, model downloads, CDN dependencies, external runtime dependencies, or network APIs.
- The only active photo is `algorithmic-v2/fixtures/ref2-sweater/original.png`, SHA-256 `62f5792a116760d6b692ce1c011712793783e849047a86cc8550b0709b472353`. Do not add, restore, delete, or substitute other fixtures.
- Do not import rejected D33/crown behavior, the D35 diagnostic opt-in, D23–D30 experiments, or archived model-based tracks.
- The name `algorithmic-v2` is not the legacy public `/v2/` route. Never overwrite or redirect `/v2/`; any future public path and release version require explicit owner approval.

## Verification and acceptance

- Run the dependency-free tests, syntax checks, and real offline Chromium harness before committing. Keep HTTP blocked and require deterministic canvas and downloaded PNG bytes.
- Record new omissions and preventive checks in `docs/release-lessons.md`; do not rely on memory or chat context.
- Evidence must use `pull_request.head.sha` for PR runs, never the merge commit from `GITHUB_SHA`; independently match artifact head SHA to the run/PR head.
- Green technical CI is not visual acceptance. Visual acceptance, merge target, public path, version, release type, tag, Pages deployment, and publication are PENDING until the owner explicitly approves each applicable gate.

## Algorithmic v2 coordination

Read [the handoff](docs/algorithmic/HANDOFF.md) and [ownership rules](docs/algorithmic/ARCHITECTURE.md) for work on `alg/integration` and its task branches. Keep baseline PR #17 separate. Technical checks cannot approve visual quality.
