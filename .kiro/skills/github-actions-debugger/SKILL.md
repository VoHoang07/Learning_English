---
name: github-actions-debugger
description: >-
  Use to diagnose and fix failing GitHub Actions workflows while preserving
  secrets, validation, permissions, and CI invariants.
license: CC-BY-4.0
compatibility: HuyIDE GitHub Actions and CI workflow debugging
allowedTools:
  - getFileContent
  - findFilesByPattern
  - searchInWorkspace
  - shellExecute
  - writeFileReplacements
  - getFileDiagnostics
  - listTasks
  - runTask
disable-model-invocation: false
---

# GitHub Actions Debugger

Use when the En-Interview Hub GitHub Actions workflow fails, especially JSON validation, dependency setup, permissions, cache, runner, or environment failures.

## Workflow

1. Bind the investigation to repository, workflow path, run ID/attempt, event, head SHA, runner, and failing step.
2. Read the workflow and referenced scripts from the same commit as the failed run.
3. Redact secrets, tokens, private URLs, and sensitive paths before analyzing logs.
4. Separate source errors, workflow syntax, permissions, missing tools, dependency drift, network/transient failures, and observation timeouts.
5. Reproduce the smallest relevant validation locally when possible.
6. Propose the smallest change and verify it with the project's local command before claiming success.

## En-Interview Hub invariants

- GitHub Actions validates `data/lessons.json`; it does not scrape YouTube.
- Never solve a failure by hardcoding secrets or weakening JSON validation.
- Preserve required permissions and use GitHub Secrets for credentials.
- Pin reviewed action versions according to current project policy; do not blindly copy historical examples.
- A passing rerun does not erase a reproducible deterministic defect.

## Source attribution

Adapted from `github-actions-debugger` in `sickn33/agentic-awesome-skills`. Review the upstream CC-BY-4.0 license and attribution requirements before redistributing upstream text.
