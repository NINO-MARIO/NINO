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

The CSS only styles a state explicitly supplied by a feature. It does not decide whether a feature is complete, hide functionality, or imply that a feature is live. Feature owners must provide truthful status data and accessible text. The full Thai phrase **อยู่ในระหว่างการอัปเดต** belongs in a detail view or accessible label; compact UI may show **กำลังพัฒนา** or **In Progress**.

## Accessibility and performance
- Microtype is for secondary labels only; body text and interactive controls retain readable sizes and touch targets.
- Glitch/tune effects are short and optional; `prefers-reduced-motion: reduce` disables them.
- Color is not the only state cue: chips include a marker and must include visible text.
- No new external font dependency is introduced; existing optional Google Fonts loading and fallback behavior remain unchanged.
- This PR does not alter app permissions, network policy, workflow scheduling, or feature availability.

## Verification
`node tools/test/retro-ui.test.js` checks the shared font families, status variants, reduced-motion fallback, and CSS-only scope.
