# NINO Reusable SVG Visualization Engine

The visualization layer extends the existing evidence-first dashboard renderer. It is a pure, deterministic SVG component library; it does not fetch data, create a second status feed, or decide whether a claim is true.

## Supported primitives

- \`progress-ring\`: bounded 0–100 numeric indicator with a reduced-motion-aware halo.
- \`bar-chart\`: bounded non-negative categorical values.
- \`line-chart\`: 2–32 ordered numeric observations.
- \`pie-chart\`: bounded non-negative segments with a non-zero total.
- \`system-map\`: 2–8 named nodes and up to 16 validated directed links.
- \`pixel-grid\`: a rectangular grid of indices into a fixed 16-colour palette.

## Model contract

Pass a \`visualizations\` array to \`NINOStatusDashboard.renderDashboard\`. Each entry has a \`type\` and a non-empty \`title\`; the remaining fields are type-specific and covered by \`house/svg-visualization.test.js\`. The dashboard arranges panels in a deterministic two-column grid. Existing metrics/findings/evidence inputs remain supported.

## Safety and evidence boundary

- The renderer accepts data, not markup, CSS, URLs, SVG attributes, or event handlers.
- Text is sanitized and XML-escaped. Geometry, collection sizes, values, map references, and pixel indices are bounded.
- Colours come from an internal palette. No scripts, external resources, links, \`foreignObject\`, or user-provided styles are emitted.
- The progress-ring halo honours \`prefers-reduced-motion\`; the measured value itself is never animated.
- The visualization layer does not infer evidence or convert Unknown into success. Callers remain responsible for binding displayed facts to validated evidence.
- The browser viewer and self-contained Repository Intelligence bundle embed the same library source used by Node tests.

## Regression

Run \`node house/svg-visualization.test.js\`, \`node house/status-dashboard-svg.test.js\`, and \`node house/status-dashboard-viewer.test.js\`. The existing House test entrypoint loads the visualization regression suite.
