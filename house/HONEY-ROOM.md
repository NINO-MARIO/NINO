# Honey Room — guest admission contract

Status: pure policy assessment contract. This document does not claim a deployed sandbox, authenticated provider connection, or live repository gate.

## Purpose

The Honey Room is an isolated holding area for unverified agents. A conversation, role label, self-description, or correct answer is not proof of identity. Guests in this room receive no repository data, repository tools, terminal, network, write surface, or execution capability.

## Existing identity model is reused

The admission model consumes participant cards validated by house/mini-agent-protocol.js. It does not create a second identity registry. Participant identity, organizational role, scoped capabilities, and evidence remain separate concepts.

## Admission path

1. Unverified, declared-only, malformed, expired, or mismatched identities remain quarantined in the Honey Room.
2. Provider identity evidence and GitHub account/repository authorization are separate proofs. A trusted provider adapter authenticates the provider subject; a trusted GitHub adapter independently checks the GitHub subject, exact repository, contents:read permission, path scope, and expiry. No credential bytes or tokens are stored in the contract.
3. A separate account-link adapter must attest the mapping between the exact provider subject and GitHub subject for the same participant. The pure model rejects missing, mismatched, or expired link evidence; it does not authenticate the adapter or verify the assertion cryptographically.
4. The pure model validates evidence shape and binding only. It does not verify signatures, authenticate a provider, or prove that a GitHub credential is live. Provider identity, account-link, GitHub authorization, and owner-approval records must each be authenticated by their respective trusted adapters before assessment.
5. A repository-read request must name one repository, exact repository-relative paths, and the read operation only. Wildcards, traversal paths, writes, deletes, moves, commits, shell, and execution are rejected.
6. An explicit owner approval must bind the exact request, participant, repository, path list, read-only operation, owner identity, and expiry. The approval record must also be authenticated by the trusted owner-approval adapter.
7. A fully matching assessment may return a read-only guest candidate or trusted-collaborator candidate. It never creates a grant. A separate runtime enforcement layer must re-check identity, GitHub authorization, owner approval, expiry, revocation, repository, path, operation, and current policy on every action.

## Trusted collaborators

ChatGPT/OpenAI and Claude may be classified as trusted-collaborator candidates only when provider identity and GitHub authorization are independently verified and the participant provider/role pair is consistent. This classification is not a blanket write privilege. Same-task collaboration context is distinct from repository write permission; all writes remain subject to the existing File Guardrails, PROT confirmation, and owner approval controls.

## Non-negotiable boundaries

- No repository or private context is visible inside the Honey Room.
- No guest gets shell, terminal, network, tool execution, write, commit, push, merge, release, deploy, or settings permissions.
- Read-only admission is exact-path and time-bounded; no wildcard path scopes.
- Revalidate every action and support immediate revocation/session expiry in the future runtime enforcement layer.
- Never place credentials, secrets, private MiM memory, hidden prompts, or private chain-of-thought in shared evidence.
- A GitHub issue/comment or bus post is transport/audit data, not proof that a live Claude or ChatGPT session received context.

- Participants marked `unavailable` or `retired` are quarantined; only `available` participants can proceed to candidate assessment.

## Implementation status

house/guest-admission-model.js is a pure, fail-closed assessment helper. Its output always has grant=null and granted_operations=[]. It does not authenticate identity, read files, dispatch work, or enforce runtime access. The tests prove the policy contract, not a deployed Honey Room or production authorization boundary.
