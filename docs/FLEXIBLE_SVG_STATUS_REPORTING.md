# Flexible SVG Status Reporting

The SVG generator is shared by Node and browser through house/status-dashboard-svg.js.

## Separate views (required)

- Preview view: an actual browser-rendered SVG image inside a div with id svg-preview using an img element.
- Source view: the complete SVG text inside pre/code, using textContent; it is never presented as the preview.
- File view: download the same generated source as nino-status-dashboard.svg.
- All three are derived from one validated model and one SVG string. No separately maintained visual/source copies.

Open house/status-dashboard-viewer.html with house/status-dashboard-svg.js beside it. Load a JSON model through the file picker. The preview tab must show the image; the source tab must show copyable XML. A blank model intentionally shows an empty dashboard, not invented live status.

## Evidence boundary

The generator formats supplied data; it does not query GitHub or verify claims. A caller must bind every status to the exact repository revision and evidence. Keep source generated, preview rendered, and file saved as separate states. The browser viewer confirms its preview by loading the generated SVG into an image element; the download button only requests a browser save and does not prove that the user retained the file.

## Regression

Run node house/status-dashboard-svg.test.js and node house/status-dashboard-viewer.test.js. CI also parses a generated SVG as XML.
