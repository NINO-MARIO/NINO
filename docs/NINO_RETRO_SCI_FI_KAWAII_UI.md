# NINO Retro-Sci-Fi Kawaii UI

**Status:** UI foundation and typography styling primitives; not a claim that every feature already displays a lifecycle state.

## Visual direction
NINO's visual language combines a tiny retro terminal, a pocket CRT display, and kawaii accents:
- Deep midnight surfaces with cyan, pink, and violet phosphor accents.
- Fine scanlines and restrained grid texture, never enough to obscure text.
- Compact pixel/technical typography for metadata, counters, tags, and status chips.
- Existing Thai-capable fonts remain available through the existing font picker. Pixel-only Latin fonts keep the Thai fallback stack.
- The CRT treatment is decorative; normal content keeps the app's readable body font and existing sizing.

## Existing font system
Reuse `js/fonts.js`; do not create a parallel font loader or duplicate font preference storage. Existing families include cute Thai options (Itim, Mali, Kodchasan, Mitr, and others), pixel/retro options (Pixelify Sans, Silkscreen, Press Start 2P, DotGothic16, VT323, Tiny5, Jersey 10), and plain readable options. Pixel families fall back to Chakra Petch for Thai glyph coverage.

## Shared status-chip styling
`style.css` provides `.nino-status-chip` with semantic values: `in-progress`, `planned`, `under-review`, `experimental`, `not-ready`, and `complete`.

| State | Meaning | Display rule |
|---|---|---|
| `planned` | Accepted or intentionally scheduled, but implementation has not started | Do not imply that work is underway |
| `in-progress` | Implementation work has started and is not yet accepted | Use the short label **กำลังพัฒนา** or **In Progress** |
| `under-review` | A candidate implementation exists and is awaiting review or required verification | Do not describe it as complete or released |
| `experimental` | Available only as an explicitly limited or opt-in experiment | State the limitation and avoid implying production stability |
| `not-ready` | Not currently usable, blocked, or unavailable | Give the reason in the detail view; do not use it as a synonym for planned |
| `complete` | The stated scope met its acceptance criteria and has supporting evidence | Name the verified scope; do not generalize to untested platforms or paths |

A feature status record should be owned by the feature, not inferred from CSS or a PR label. At minimum, the owning feature should supply the state and visible text; for operational status, also keep an update time, scope, and evidence or blocker reference. Avoid stale status labels.

The CSS only styles a state explicitly supplied by a feature. It does not decide whether a feature is complete, hide functionality, or imply that a feature is live. Feature owners must provide truthful status data and accessible text. The full Thai phrase **อยู่ในระหว่างการอัปเดต** belongs in a detail view or accessible label; compact UI may show **กำลังพัฒนา** or **In Progress**.

## Accessibility and performance
- Microtype is for secondary labels only; body text and interactive controls retain readable sizes and touch targets.
- Glitch/tune effects are short and optional; `prefers-reduced-motion: reduce` disables them.
- Color is not the only state cue: chips include a marker and must include visible text.
- No new external font dependency is introduced; existing optional Google Fonts loading and fallback behavior remain unchanged.
- This PR does not alter app permissions, network policy, workflow scheduling, or feature availability.

## Verification
The existing Android PR static-check job and the ZIP-unpack pre-commit gate run inline Node contract assertions against the shared font families, all six documented status variants, reduced-motion fallback, readable status typography, and CSS-only scope. The browser integration workflow also runs the existing OTA reboot/LEVEL UP regression test. No new script runner or trusted-script admission path is introduced.


## NINO Command Atelier v3 — product-wide experience contract

The v3 layer unifies the chat surface, command header, model/mode status, memory and character drawers, settings, LOGS, Console, home drawer, and skill-library surfaces. It is a presentation and accessibility layer over the existing product—not a replacement shell or a new feature router.

### Visual identity

- **Purple House as the home identity:** deep midnight navy, layered violet atmosphere, a shared holographic-table feeling, and restrained cyan/pink signal colors.
- **NINO-specific, not a clone:** use the reference game's broad cyberpunk atmosphere, compact information hierarchy, pixel-art sensibility, and mobile readability as inspiration only. Do not copy its screens, art, text, characters, assets, or game mechanics.
- **Readable first:** Thai body text remains a normal readable font. Pixel/technical type is limited to metadata, labels, and status details.
- **One visual grammar:** consistent radii, borders, elevation, status semantics, focus treatment, spacing, and touch targets across every panel.

### Reusable design prompt for NINO UI/UX work

> Act as NINO's senior mobile product designer and front-end accessibility engineer. Evolve the existing NINO interface into a coherent Purple House command atelier: a calm, immersive science-fiction command room with a shared holographic-table atmosphere, layered midnight surfaces, violet identity light, cyan information signals, and small rose accents. Make the product feel like one connected environment rather than a pile of unrelated panels.
>
> First inspect the current DOM, CSS, scripts, feature entry points, event bindings, state owners, and mobile/WebView constraints. Reuse existing components and behavior. Keep every existing feature, control ID, route, event handler, storage key, API/provider path, security boundary, and user data contract working. Do not invent a feature or a runtime state to make a screen look complete. Do not replace working interactions with decorative mock controls.
>
> Design for a narrow Android phone first, then tablet and desktop. Respect safe areas, the on-screen keyboard, scroll containment, landscape orientation, 44px touch targets, visible focus, screen-reader labels, Thai text wrapping, and reduced-motion preferences. Keep the main task obvious, place secondary actions in discoverable but non-obstructive surfaces, and make status information truthful and easy to scan.
>
> Keep the Council's five canonical roles and owner-defined visual direction intact: Raven (architecture), Lumen (evidence), Vesper (planning), Kiro (adversarial challenge), and NINO (synthesis/continuity chair). Never infer a character portrait from an unverified composite image.
>
> Avoid new dependencies, remote assets, font downloads, or extra runtime services unless a measured requirement proves they are necessary. Prefer additive CSS and small changes at existing entry points. Preserve the existing NINO retro-sci-fi kawaii foundation, readable Thai typography, and all prior useful capabilities.
>
> Before accepting a design, verify the complete interaction path for every touched control, all important feature entry points, empty/loading/error/ready states, mobile viewport behavior, keyboard overlap, reduced motion, and contrast. Run the existing static, browser, offline, and Android/WebView checks available for the exact candidate SHA. Report what was actually verified and what still needs a device check; never claim visual QA from CSS inspection alone.

### External visual-reference discipline

The user-named Arclight City reference is treated only as a high-level visual moodboard. NINO's own Purple House identity, canonical Council roles, owner-supplied art references, and existing interaction contracts remain authoritative. Do not reproduce external screens, artwork, characters, copy, mechanics, or branding; translate only broad design ideas into original NINO components.

### v3 acceptance checklist

- Existing feature IDs and controls remain present; visual changes do not silently remove access.
- Header, chat, input, drawers, settings, LOGS, Console, library, and sheets share the same visual language.
- No horizontal overflow at narrow phone widths; the chat input and primary actions remain reachable above the keyboard and safe area.
- Interactive targets are at least 44px where practical; focus is visible and color is not the only state cue.
- Reduced-motion and high-contrast preferences are respected.
- No new dependency, network permission, provider call, storage schema, or feature lifecycle is introduced by the visual layer.
- Browser/device visual verification is reported separately from static code and CI checks.


## Cross-surface Android UI coverage

The launch lobby, Android home room, settings page, and app store are standalone surfaces rather than children of the chat stylesheet. They therefore load the same local, offline-first `android/app/src/main/assets/ui/command-atelier.css` token layer. The layer maps the established page variables to Purple House colors and adds consistent focus, contrast, touch-target, card, and motion treatments without changing page markup, IDs, JavaScript, storage, or navigation. The home room keeps its original 3D four-wall navigation and game controls; the shared layer changes its visual palette and interaction affordances only.

### Cross-surface preservation check

- Chat, home room, settings, and app store retain their existing DOM IDs and JavaScript entry points; the shared stylesheet is additive.
- The shared stylesheet is a bundled local asset. It introduces no network request, font download, package, or runtime dependency.
- Settings and store retain their existing theme-picker and app-launch behaviors; the shared token layer only restyles their presentation.
- The home room keeps its existing room rotation, door navigation, drawers, chat bubble, terminal, and touch controls.
- Visual QA must still be performed on an actual Android viewport with the keyboard open; CI/static checks alone do not establish device-level polish.

The launch lobby uses a separate local `lobby.css` layer because its intro controller injects its own runtime presentation rules. The lobby theme override is intentionally scoped to the lobby classes, uses no external resources, and leaves the intro timing, video fallback, skip action, and handoff navigation untouched.

Embedded standalone games keep their own art direction and interaction model; the Purple House system styles NINO's product shell and shared navigation, not unrelated game content.

The launch lobby stylesheet is explicitly included in the service worker's base offline asset set. This is required because the worker discovers local JavaScript entry points automatically but does not enumerate stylesheet links; adding the file to the base set keeps the lobby's new visual layer available on first offline launch.

The MiM popup already consumes the shared `--n-*` tokens, so it inherits the Purple House palette without a second theme. The Local AI settings panel injects its own stylesheet at runtime; scoped overrides in the main stylesheet keep that panel visually consistent while preserving its existing settings, provider controls, and local-only storage behavior.
