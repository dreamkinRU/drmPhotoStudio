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
