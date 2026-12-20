# Release lessons and omission checklist

Living engineering checklist for experiment and release pull requests. Read it
before planning, before committing, before marking a PR ready, and before any
merge, tag, publication, or deployment. When an omission is found, add a lesson
with its evidence and preventive check, and link the implementing PR.

This document records process knowledge. It is not visual acceptance or release
approval.

## Lessons

| ID | Omission | Possible failure | Required prevention |
|---|---|---|---|
| L-01 | Green CI is treated as visual acceptance. | Unreviewed output is described or shipped as approved. | Keep technical and visual gates separate; record the approver, evidence URL, and explicit decision. |
| L-02 | Only in-memory pixels or a test report are checked. | An export or download regression escapes. | Compare the full canvas PNG and actual downloaded PNG bytes/SHA-256; independently download and check CI artifacts. |
| L-03 | A rejected rule remains enabled by default. | Known-bad behavior ships. | Fail closed to the last known-good baseline and retain rejected behavior only behind an explicit diagnostic opt-in. |
| L-04 | Diagnostic activation is treated as algorithm validation. | A working switch hides a bad algorithm. | Record fixture and protected-zone metrics plus a visual decision; label rejected diagnostic evidence. |
| L-05 | The tested artifact and released source differ. | CI proves a different head or file. | Record the run head SHA and byte-compare the publishable artifact with its source at that SHA. |
| L-06 | Titles, labels, metrics, or filenames are stale. | Users and evidence identify the wrong route or version. | Assert route title, engine, and export labels in the harness and inspect UI evidence. |
| L-07 | Workflow path filters are not reviewed. | Relevant head changes run no CI. | Audit `paths` for new inputs, documentation, and workflow changes; confirm the PR run and its `headSha`. |
| L-08 | Local and CI evidence are conflated. | Unreproducible claims appear to be CI-verified. | Label local commands and CI runs separately and link the exact run and artifacts. |
| L-09 | Aggregate metrics hide local regressions. | Face, crown, or background damage is missed. | Add protected-zone metrics and inspect zone crops. |
| L-10 | Base and head branch state is not checked. | The wrong branch is modified or unexpected commits are included. | Fetch and record base/head SHAs before commit and push; update only the targeted PR branch. |
| L-11 | The next version is inferred. | Release ordering or type is wrong. | Inspect latest releases and tags; require an explicit version and release type. |
| L-12 | Merge, tag, and publish steps are implicit. | An accidental production release occurs. | Record the target and approved release process; stop before protected or public actions without approval. |
| L-13 | Monitoring automation is not validated. | A shell or query error can hide completed CI or create an endless wait. | Use strict shell error handling, validate queries on sample data, and assert the exact head SHA plus final conclusion before reporting success. |
| L-14 | Documentation guidance is verified only locally. | Future edits can break links, numbering, or CI coverage while CI stays green. | Run a dependency-free checklist test in CI and ensure workflow triggers cover the document, test, and linking READMEs. |
| L-15 | Release links are not checked after deployment. | Release notes can point to 404 after a later Pages deployment removes versioned paths. | Include every versioned path in each Pages artifact and smoke-test all release links after deployment. |
| L-16 | Checksum manifests retain build-time directories. | Published checksum verification fails or references files that do not exist. | Normalize manifests to published-relative paths and run `sha256sum --check` from each package root in CI. |
| L-17 | A manual release edit is assumed to be correct. | A typo, wrong tag, or wrong target can publish under a misleading identity. | Read back the release name, tag, target commit, draft/prerelease state, and URL after every manual edit. |
| L-18 | A clean-room branch imports old experiment wholesale. | Rejected diagnostics, archived tracks, and model files can be resurrected accidentally. | Allowlist the baseline and new package files; statically reject excluded experiments and model artifacts. |
| L-19 | Offline behavior is claimed from code inspection alone. | Hidden CDN, model download, or network API usage escapes review. | Enforce restrictive CSP, run in an offline browser context, abort and record HTTP requests, and scan the publishable HTML. |
| L-20 | The active fixture set drifts during cleanup or catch-up. | Archived or private photos reappear and tests silently measure the wrong input. | Allowlist fixture paths and pin the active fixture SHA-256 in dependency-free CI. |
| L-21 | Experiment identity and layout are copied without review. | Stale titles/export names identify the wrong engine and mobile users scroll past controls before seeing the result. | Assert title, engine, export filename, desktop grid, and 390×844 result-first ordering in the browser harness. |
| L-22 | A frozen stable product has no executable freeze check. | A later experiment can alter stable files while claiming they are untouched. | Pin stable file SHA-256 values in clean-room CI and include those files in workflow path filters. |
| L-23 | A new version name collides with an existing public route. | Publishing `v2` can overwrite the immutable legacy `/v2/` package. | Keep package, public path, and release version explicit; forbid route reuse and require owner approval before deployment. |
| L-24 | `GITHUB_SHA` is treated as the tested PR head. | On `pull_request` it identifies the merge commit, so evidence can claim the wrong source identity. | Read `pull_request.head.sha` from the event payload, unit-test the fallback, and independently match artifact head SHA to the run/PR head. |
| L-25 | A named crop misses the intended landmark. | The ref2 crown can disappear outside the old x=470 strip. | Verify central and edge coordinates against the source, retain the legacy crop, and report actual alpha counts for each zone. |
| L-26 | Only PRs to main trigger offline CI. | An integration PR could lack independent browser evidence. | Test the integration target and path filters, then verify actual PR runs. |
| L-27 | A reordered list or parameter slider is mistaken for execution evidence. | The worker can still use the old sequence, stale parameters, or no-op stages. | Compare the active UI order to every Worker journal entry, drive real mouse drag/drop, test numerical bounds and stage reset, and require the actual downloaded PNG and zoomed evidence in Windows desktop CI ([PR #52](https://github.com/dreamkinRU/drmPhotoStudio/pull/52)). |

## Before opening or updating a PR

- [ ] Read this checklist and add any newly discovered omission with evidence.
- [ ] Record exact base/head SHAs and confirm the intended branch and PR.
- [ ] Keep the default fail-closed to the last known-good behavior.
- [ ] Label local and CI evidence separately with commands and run links.
- [ ] Verify actual downloaded artifacts, not only in-memory results or reports.
- [ ] Verify that every publishable artifact matches the exact source head.
- [ ] Check titles, labels, metrics, filenames, protected zones, and workflow paths.
- [ ] Record visual acceptance separately from technical checks.
- [ ] Record the merge target, version, and release type, or mark them `PENDING`.
- [ ] Validate monitoring scripts and require the exact head SHA and final conclusion.
- [ ] Keep the checklist test and its CI trigger coverage green.
- [ ] Smoke-test every release-notes link after Pages deployment.
- [ ] Verify checksum manifests from each published package root.
- [ ] Read back every manual release edit: name, tag, target, state, and URL.
- [ ] Keep clean-room imports and fixtures allowlisted; exclude rejected diagnostics and model artifacts.
- [ ] Prove offline behavior in a real offline browser and scan the publishable HTML.
- [ ] Assert current title, engine, export name, desktop layout, and mobile result-first ordering.
- [ ] Verify frozen stable file SHA-256 values and include them in CI path filters.
- [ ] Keep package names, public routes, and release versions distinct; never reuse an immutable route.
- [ ] Record the exact PR head SHA, not the merge commit, and independently match artifacts to the run head.

## PR gate record

Copy this section into an experiment or release PR and keep it current:

```markdown
## Omission checklist
- Checklist: `docs/release-lessons.md`.
- New lessons and preventive changes: PENDING.

## Visual acceptance
- Status: PENDING
- Approver: PENDING
- Evidence: PENDING

## Release identity
- Merge target: PENDING
- Version: PENDING
- Release type: PENDING
- Tag/publication approval: PENDING
```

## Worked examples

The checklist was introduced during the [D35 review](https://github.com/dreamkinRU/drmPhotoStudio/pull/15),
which remained an experiment. Stable releases also preserve immutable evidence,
as in [HAIR_FREEZE_V050.md](HAIR_FREEZE_V050.md). The v0.5.2 release adds mobile
layout evidence and post-deployment link smoke tests. Current approval state
belongs in the relevant PR and release, not in this reusable document.

Algorithmic v2 applies L-17 through L-24 with [its working agreement](../AGENTS.md),
[package guide](../algorithmic-v2/README.md), pinned stable/fixture hashes, and a
dedicated offline browser workflow. Its visual and release gates remain PENDING.
