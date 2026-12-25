# Tool Intelligence notebook

## 2026-12-24 — capability inventory expansion

- The toolchain is broader than Actionlint and zizmor. The known CI stack also includes Playwright (Chromium, Firefox, WebKit), Android emulator API 34/35,
  Android SDK/build tooling, Java 17, Gradle 8.9, Node.js 20, Python 3, CodeQL (JavaScript/TypeScript and Java/Kotlin), Trivy, PostgreSQL 16 and Redis 7 service
  fixtures.
- Runner-image utilities such as Git, shell tools, Docker CLI, jq, GitHub CLI and database clients are image-dependent. Use each job's own runner image manifest
  as authority.
- Repository engineering capabilities include GitHub Agent, Terminal Agent candidate-workspace/admission, RepoScout, House/Council, task-envelope intake,
  generated-metadata and safe file-processing workflows. Source presence is not proof of a live persistent worker.
- Current ChatGPT session integrations must be discovered at runtime. A connector being available to ChatGPT does not mean it is installed inside the NINO
  Android app or GitHub Actions runner.
- Keep capability class, version, availability, permissions, execution location, evidence and limits together in reports.
- Follow-up: reconcile every catalog entry against the live workflow and source tree when a tool is added, removed, upgraded, or moved between jobs.