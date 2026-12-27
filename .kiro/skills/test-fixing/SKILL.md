---
name: test-fixing
description: >-
  Use to diagnose and fix failing tests systematically, grouping failures and
  verifying focused then full test suites.
license: Apache-2.0
compatibility: HuyIDE software-engineering workflow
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

# Test Fixing

Use when tests fail, the suite is broken, CI reports test failures, or an implementation is complete and needs verification.

## Workflow

1. Read project instructions, package manifests, test configuration, and the project's declared test command.
2. Run the complete baseline test command and preserve pre-existing changes.
3. Group failures by error type, module, and likely root cause.
4. Fix groups in this order: infrastructure/import/configuration, API or contract drift, then logic and edge cases.
5. For each group, inspect the relevant code and recent diff, make the smallest focused fix, run the focused tests, and confirm the group is green before moving on.
6. Run the complete test suite, lint/typecheck/build checks, and relevant regression tests.

## Rules

- Never delete assertions, skip tests, lower thresholds, or alter expected behavior merely to obtain a passing suite.
- Do not hide flaky, unavailable, or environment-dependent checks; report them explicitly.
- Keep fixes minimal and avoid unrelated refactors.
- Test failures are evidence. Grouping them must not replace root-cause investigation.

## Source attribution

Adapted from `test-fixing` in `sickn33/agentic-awesome-skills`. Review the upstream Apache-2.0 license before redistributing upstream text.
