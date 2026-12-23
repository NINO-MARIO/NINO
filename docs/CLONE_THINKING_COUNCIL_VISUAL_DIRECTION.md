# Clone Thinking Council — Purple House Persona Contract

## Visual reference

The owner-supplied NINO command-room artwork is the visual direction for the council environment: a deep-violet science-fiction command room, a shared holographic table, layered data displays, and an interdependent five-character composition. Treat the artwork as a concept reference, not as an authoritative roster or a source of permissions.

The artwork contains an embedded ENFP label. That label is not canonical and must not be used to create an ENFP council participant. The fifth figure is NINO: the synthesis and continuity chair. NINO has no MBTI type and no tools or execution capabilities, but may author the final Council synthesis turn. The in-art roster label that associates Lumen with NINO must likewise not override the canonical mapping below.

## Canonical council personas

| MBTI | Name | Responsibility | Scene language |
|---|---|---|---|
| INTJ | Raven | Strategy and architecture | Quietly studies the system map and marks dependencies |
| INTP | Lumen | Analysis and research | Inspects evidence panes and identifies unknowns |
| ENTJ | Vesper | Planning and prioritization | Organizes tasks, dependencies, and milestones |
| ENTP | Kiro | Challenges and alternatives | Tests assumptions and explores alternate branches |
| — | NINO | Synthesis and continuity | Reconciles the four prior perspectives and identifies the next safe repository action |

These MBTI labels are creative role cues only. They do not determine a real person's personality or guarantee model behavior. Responsibilities are task prompts and UI presentation metadata, not authorization boundaries.

## Interaction and scene requirements

- Keep exactly four MBTI personas plus NINO as the fifth synthesis/continuity participant.
- NINO may author the final synthesis turn but has no tools, provider identity, or execution authority.
- Use the command-room artwork's holographic table, violet lighting, geometric NINO flower insignia, and collaborative composition as visual direction.
- Show task-specific scenes rather than repeating a static cover: architecture mapping, evidence analysis, prioritization, assumption challenge, code review, and synthesis.
- Characters should interact with shared artifacts and one another; avoid floating labels as a substitute for meaningful work.
- Never infer identity, provider connectivity, tools, or permissions from a persona card or illustration.

## Implementation boundary

`house/clone-thinking-personas.js` defines names, duties, and scene cues only. `house/repo-work-council.js` validates the five-perspective checkpoint record; neither module creates model instances, dispatches provider requests, grants tools, accesses memory, or changes the existing House/Mini-Agent authority model.

Run its deterministic contract checks with:

```sh
node house/clone-thinking-personas.test.js
```


## Additional owner references supplied on 2026-12-23

Two additional Purple House reference images were inspected in the conversation upload. Their exact SHA-256 digests, byte sizes, dimensions, and embedded-label conflicts are now recorded in `house/council-visual-registry.json`. The images show five distinct figures: dark-purple hair with a gold star, pink side ponytail with a dark bow, central pink bob with round glasses and green bow, long silver-lavender hair, and lavender hair with a white flower. The labels conflict with each other and with the existing canonical role roster; therefore no figure-to-persona mapping is marked verified. The original binary uploads are not yet committed to this repository, so their hashes are provenance records, not repository asset paths. The temporary role glyphs are not final face icons.
