# Security Policy

## Reporting a vulnerability

Please do not publish credentials, exploit details, or private user data in a public issue or pull request.

Use GitHub's private vulnerability reporting for this repository if it is enabled. If private reporting is unavailable, contact the repository owner through an existing private channel and include only the minimum information needed to reproduce and assess the issue.

## Scope

Security reports may include:
- authentication, authorization, and permission-boundary failures;
- unsafe Terminal Agent or workflow execution;
- prompt injection that causes an agent to violate its tool or data boundaries;
- secret exposure, unsafe artifact handling, or supply-chain compromise;
- integrity, provenance, or release verification failures.

## Safe handling

Do not attach live credentials, private MiM data, private conversations, or personal information. Preserve relevant repository paths, commit SHAs, workflow run IDs, timestamps, and sanitized evidence. Do not test against systems or accounts you do not own or have permission to assess.

## Response

Reports are triaged by severity, reproducibility, affected versions/revisions, and the minimum safe remediation. Public disclosure should wait until affected users have a reasonable opportunity to update.
