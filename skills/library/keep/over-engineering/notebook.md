# over-engineering — notebook

## 2026-12-30 — Initial synthesis
- Created as a cross-discipline reference for preventing unnecessary complexity across product, software, architecture, Android, AI/ML, data, security, SRE, performance, testing, and delivery.
- Primary lesson: minimize accidental complexity, not essential complexity. The correct target is the smallest complete and safe solution.
- Reuse-first must be paired with ownership/lifecycle inspection; duplicating an existing responsibility is a warning, but forcing reuse across an unsafe boundary is also wrong.
- Community agent skills were reviewed as reference patterns only. No third-party skill, script, prompt, or dependency was installed or copied.
- Validation still required after library integration: run library-audit, pointer-audit, and the repository's exact-head verification workflow.
