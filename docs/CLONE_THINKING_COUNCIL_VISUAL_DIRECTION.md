# Clone Thinking Council — Purple House Persona Contract

## Visual reference

The owner-supplied NINO command-room artwork is the visual direction for the council environment: a deep-violet science-fiction command room, a shared holographic table, layered data displays, and an interdependent five-character composition. Treat the artwork as a concept reference, not as an authoritative roster or a source of permissions.

The artwork contains an embedded ENFP label. That label is not canonical and must not be used to create an ENFP council participant. The fifth figure is reserved for the NINO visual mascot/guide; the mascot has no MBTI type, does not author council turns, and has no capabilities. The in-art roster label that associates Lumen with NINO must likewise not override the canonical mapping below.

## Canonical council personas

| MBTI | Name | Responsibility | Scene language |
|---|---|---|---|
| INTJ | Raven | Strategy and architecture | Quietly studies the system map and marks dependencies |
| INTP | Lumen | Analysis and research | Inspects evidence panes and identifies unknowns |
| ENTJ | Vesper | Planning and prioritization | Organizes tasks, dependencies, and milestones |
| ENTP | Kiro | Challenges and alternatives | Tests assumptions and explores alternate branches |

These MBTI labels are creative role cues only. They do not determine a real person's personality or guarantee model behavior. Responsibilities are task prompts and UI presentation metadata, not authorization boundaries.

## Interaction and scene requirements

- Keep exactly these four MBTI personas in the Purple House council.
- The NINO mascot is a separate visual guide, not a fifth MBTI persona or voting participant.
- Use the command-room artwork's holographic table, violet lighting, geometric NINO flower insignia, and collaborative composition as visual direction.
- Show task-specific scenes rather than repeating a static cover: architecture mapping, evidence analysis, prioritization, assumption challenge, code review, and synthesis.
- Characters should interact with shared artifacts and one another; avoid floating labels as a substitute for meaningful work.
- Never infer identity, provider connectivity, tools, or permissions from a persona card or illustration.

## Implementation boundary

`house/clone-thinking-personas.js` is a pure presentation contract. It defines names, duties, and scene cues only. It does not create model instances, dispatch provider requests, grant tools, access memory, or change the existing House/Mini-Agent authority model.

Run its deterministic contract checks with:

```sh
node house/clone-thinking-personas.test.js
```
