# Flexible SVG Status Reporting

The SVG generator is shared by Node and browser through house/status-dashboard-svg.js.

## Separate views (required)

- Preview view: an actual browser-rendered SVG image inside a div with id svg-preview using an img element.
- Source view: the complete SVG text inside pre/code, using textContent; it is never presented as the preview.
- File view: download the same generated source as nino-status-dashboard.svg.
- All three are derived from one validated model and one SVG string. No separately maintained visual/source copies.

Open house/status-dashboard-viewer.html with house/status-dashboard-svg.js beside it. The file picker accepts either a status model or the canonical house/bugs-worms.json ledger directly; bug and worm records are mapped into separate, labeled dashboard rows, including struck-through resolved history in the source/report views. The preview tab must show the image; the source tab must show copyable XML. A blank model intentionally shows an empty dashboard, not invented live status.

## Evidence boundary

The generator formats supplied data; it does not query GitHub or verify claims. A caller must bind every status to the exact repository revision and evidence. Keep source generated, preview rendered, and file saved as separate states. The browser viewer confirms its preview by loading the generated SVG into an image element; the download button only requests a browser save and does not prove that the user retained the file.

## Regression

Run node house/status-dashboard-svg.test.js and node house/status-dashboard-viewer.test.js. The trusted Playwright browser regression additionally loads bugs-worms.json and proves that BUG/WORM records appear in the actual rendered SVG image, while source and download remain separate. CI also parses a generated SVG as XML.

## Repository Intelligence handoff

The GitHub Actions collector emits `repo-intelligence.json` and `repo-intelligence.md`. The same immutable artifact includes `repo-intelligence-dashboard.html` and `repo-intelligence-dashboard.svg`. The HTML is self-contained: it embeds the exact JSON snapshot and the trusted SVG generator, opens directly on the browser-rendered preview, and keeps source in a separate tab. It also accepts a saved Repository Intelligence JSON through the file picker. Chat consumers should link the HTML dashboard or artifact download instead of pasting raw SVG into a code block. The Markdown report remains readable without a browser.

The dashboard maps `Partial`, `Stale`, and `Unknown` to non-success states. It never turns inaccessible checks, missing runtime inventory, or absent data into a green/zero result. SVG/HTML are presentation formats, not evidence sources; every displayed value remains bound to the exact report snapshot and its evidence URLs.
