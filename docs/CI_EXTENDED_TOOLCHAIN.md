# NINO Extended CI Toolchain

The expanded jobs are integrated into the existing `.github/workflows/nds-room-tests.yml` so they run on pull requests without introducing a duplicate workflow. This expands the existing CI toolchain without replacing the established Chromium, Android, House, or Terminal Agent pipelines.

## Browser coverage

- Chromium, Firefox, and WebKit run the same eight NDS room regression scripts.
- The tests select the Playwright engine through `NINO_BROWSER`; Chromium remains the default for local runs and the existing NDS workflow.
- Playwright is pinned to 1.47.0 in this workflow to match the existing NDS test harness. Browser binaries are installed for the selected engine only.
- WebKit on Linux is an engine compatibility signal, not a claim that it is identical to Safari on Apple operating systems.

## Android compatibility

The existing emulator simulation now runs against Android API 34 and API 35. Each matrix leg uploads separately named test-only APK and emulator evidence artifacts. These are CI artifacts, not production releases or signed distribution builds.

## Security analysis

- CodeQL analyzes JavaScript/TypeScript and Java/Kotlin.
- Trivy scans repository filesystem dependencies, configuration, and secret patterns and publishes SARIF findings to GitHub code scanning.
- Trivy findings are reported without making every pre-existing finding a hard failure in this initial rollout. The results should be triaged before introducing severity-based blocking gates.
- Actions are pinned to full commit SHAs.

## Docker service-container lab

A dedicated job starts ephemeral PostgreSQL 16 and Redis 7 service containers and checks connectivity. This proves the CI service-container capability and provides a reusable integration-test foundation. These services are CI-only fixtures; they do not add PostgreSQL or Redis as NINO production dependencies.

## Cost and safety boundaries

- Browser matrix, Android emulator matrix, CodeQL, Trivy, and service-container jobs run in parallel where GitHub-hosted runner capacity permits.
- Matrix expansion increases runner minutes. Keep the existing focused workflows intact; this workflow supplements them.
- No secrets, signing keys, release credentials, deployment permissions, or repository write permissions are granted to these jobs.
- The workflow does not create a persistent server or background agent. GitHub-hosted runners are ephemeral.
