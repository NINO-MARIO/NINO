# Purple House Council — Canonical Visual Identity Registry

## Purpose

This registry is the source of truth for the five Council character visuals. The canonical roles are Raven, Lumen, Vesper, Kiro, and NINO. The role contract remains in `house/clone-thinking-personas.js`; this registry maps those roles to owner-supplied visual assets without changing their duties or permissions.

## Fail-closed rule

A character may be rendered from a portrait only when its registry entry has:

1. `portrait.status: "verified"`;
2. a repository-relative `asset_path`;
3. the exact Git blob SHA for that file;
4. a successful local integrity check.

Until then, `resolveCharacterAsset()` returns `null`. Callers must show a neutral placeholder or omit the portrait. They must not search the web, use generic art, generate a replacement, infer appearance from MBTI/name/labels, or silently reuse another character's image.

## Scene art versus character identity

A room illustration can define the Purple House environment and composition. It does not, by itself, prove which individual figure is Raven, Lumen, Vesper, Kiro, or NINO. Scene references and individual portrait references must be recorded separately. Do not crop a composite scene into individual portraits until the exact figure-to-role mapping is visually confirmed.

## Current mapping status

The registry deliberately records all five portraits as `unmapped` and all five identity cards as `not_verified`. The three large images under `assets/repo-cafe/` are inventoried as owner-supplied candidates with Git blob SHA and byte size, but remain unreviewed; this PR does not claim that any candidate is a specific character or even the canonical Council scene.

After the exact original art is visually inspected, update each role with its confirmed asset path and Git blob SHA. Record identity-card traits only from that verified reference. Preserve the original image bytes; do not redraw or reinterpret the character.

## Integrity model

The validator recomputes Git's blob object SHA-1 (`blob <size>\0<bytes>`) and checks the recorded byte size. This verifies that a checked-out file matches the recorded Git object. It does not prove authorship, ownership, semantic identity, or visual correctness. Semantic mapping still requires direct review against the owner's reference.

## Tests

Run:

```sh
node house/test.js
```

The tests cover canonical roster order, fail-closed resolution, rejection of guessed external URLs, missing files, invented traits, and byte-integrity drift for the candidate assets.
