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


## GitHub-hosted runner environment inventory

Keep three different resource classes separate. A GitHub-hosted job receives a fresh VM; the image is maintained by GitHub and its included software changes over time. The exact runner's `Set up job → Runner Image → Included Software` log is the authoritative inventory for that job. The inventory step in the existing static-detective job is a useful baseline snapshot, not a guarantee that every parallel job received an identical image revision.

### 1. Preinstalled on the hosted runner image

- OS utilities and common build tools supplied by the selected Ubuntu image.
- Common language/toolchain runtimes such as Git, Node.js, Python, Java, and Docker where listed by that image.
- Verify exact versions and availability from the run's image manifest and the lightweight inventory step; do not add another installer merely because a tool appears in a setup guide.

### 2. Installed or selected by the workflow

- Node.js 20 is selected explicitly with `actions/setup-node`; the action can use the runner's tool cache or install the requested version when needed.
- Playwright 1.47.0 and the selected Playwright browser revision are installed for the browser job. The browser package/revision is not the same thing as a system browser already present on the image; Playwright's `install --with-deps` handles the browser-specific OS dependencies.
- CodeQL's CLI/bundles are provisioned by the pinned CodeQL action.
- Trivy is provisioned by the pinned Trivy action.
- PostgreSQL and Redis command-line clients are checked first and installed only if missing.

### 3. Separate ephemeral service containers

- PostgreSQL 16 and Redis 7 are Docker service containers declared under the service-lab job. GitHub creates their job network and removes the containers at job completion.
- These are isolated test fixtures, not persistent databases, production dependencies, or shared services between jobs.
- Keep service health checks, test-only credentials, and explicit port/network boundaries. Never put production secrets into these fixtures.

### Dependency and performance policy

- Do not install Docker, Node, Python, Java, Git, or other runner-image tools again without evidence that the selected image lacks the required version.
- Install language packages and browser binaries only in jobs that consume them; do not move them into every job or a global setup step.
- Use dependency caches only when measured download/build time justifies them. Cache package-manager data, not secrets or generated evidence; ensure jobs can rebuild when a cache misses.
- Keep independent test/security jobs parallel where useful, but avoid adding another workflow that duplicates the same suite. Feature-branch pull requests use the `pull_request` trigger; the `push` trigger is reserved for `main` so a single PR commit does not launch a second identical workflow run. A matrix is intentional fan-out and its runner-minute cost must be recorded.
- The inventory is a step inside an existing job, not a separate runner job, so it adds no additional VM allocation. Other jobs run on their own fresh VMs and should be inspected through their own runner-image logs when exact package availability matters.
- Review the runner image manifest periodically because GitHub updates hosted images. Re-check the exact run's image metadata rather than assuming `ubuntu-latest` is immutable.

## GitHub workflow quality gate

A dedicated, path-filtered workflow at `.github/workflows/workflow-quality.yml` runs when workflow definitions (or the zizmor policy file) change. It is intentionally separate from the NDS browser/security matrix: workflow-only edits receive focused validation without starting Chromium/Firefox/WebKit, Android, CodeQL, Trivy, or service-container jobs.

- **Actionlint 1.7.12** checks workflow syntax, expressions, action inputs, and supported shell snippets. The Linux archive is checked against the publisher's release checksum file before execution.
- **zizmor 1.33.1** audits GitHub Actions security practices. It runs in an isolated Python virtual environment and emits GitHub workflow annotations for medium-and-higher severity findings.
- The initial zizmor rollout uses `--no-exit-codes`: findings remain visible as annotations and logs while the repository establishes and reviews its baseline. Tool/runtime failures still fail the job. After findings are triaged and remediated, the policy can be tightened in a separate evidence-backed change.
- The job has only `contents: read`, does not persist checkout credentials, does not request secrets or write permissions, and does not upload SARIF or require GitHub Advanced Security.
- Both tool versions are pinned. Updating either version is an explicit reviewed maintenance change.
- This is a focused workflow-governance check, not a replacement for existing NDS, Android, House, Terminal Agent, CodeQL, or Trivy pipelines.

### First-run baseline note

The first exact-head Actionlint run verified the release checksum and executed Actionlint successfully, then exited non-zero only because the hosted runner's preinstalled ShellCheck integration surfaced pre-existing informational/style/warning findings in four unrelated workflows (`android.yml`, `terminal-agent-candidate-admission.yml`, `terminal-agent-generated-metadata.yml`, and `unpack-zip.yml`). No Actionlint workflow syntax/expression errors were reported in that run. To keep this focused addition from silently expanding into unrelated script rewrites, Actionlint is explicitly run with `-shellcheck=` for the initial workflow-correctness gate. ShellCheck findings remain a separately identified follow-up for deliberate review; they are not treated as fixed or suppressed.

## Operating instructions and skill routing

The reusable operator procedure is [GitHub Workflow Quality skill](../skills/system/repo-self/workflow-quality/Skill.md), indexed in `SKILLS.md` and routed by `skills/_gates.md`. The concise [GitHub Workflow Quality Playbook](GITHUB_WORKFLOW_QUALITY_PLAYBOOK.md) documents commands, result interpretation, triage and exact-head evidence. Use it whenever a change touches `.github/workflows/**`; compose with github-ops, github-commander for multi-PR coordination, and verify-loop before declaring completion.

The skill is a repository knowledge artifact. It does not modify ChatGPT model weights or guarantee that a shell/tool is available in every session; operators must discover current tools and use the actual CI runner when local execution is unavailable.


## Full capability catalog

The broader inventory—including all existing workflow lanes, repository-resident agents, ChatGPT-side integrations, skill routing, execution classes and evidence rules—is maintained in [NINO Tool Capability Catalog](NINO_TOOL_CAPABILITY_CATALOG.md). Use [tool-intelligence](../skills/system/repo-self/tool-intelligence/Skill.md) at session start and whenever a task may benefit from a capability beyond the obvious tool. The catalog deliberately separates session-connected integrations from tools installed in CI or embedded in the Android app.
