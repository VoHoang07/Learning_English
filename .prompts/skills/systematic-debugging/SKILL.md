---
name: systematic-debugging
description: >-
  Use before fixing any bug, failing test, unexpected behavior, or regression;
  reproduce, trace root cause, and verify a minimal repair.
license: MIT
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

# Systematic Debugging

Use this skill before proposing a fix for any bug, failing test, unexpected behavior, integration failure, or performance regression.

## Phase 1 — Establish evidence

1. Read the complete error, warning, stack trace, request failure, and line references.
2. Reproduce the user's exact symptom with the smallest safe command or UI flow.
3. Capture expected behavior, actual behavior, environment, recent changes, and scope.
4. Build a red-capable, deterministic, agent-runnable feedback loop before forming a theory whenever possible.

## Phase 2 — Find the cause

1. Locate a working example of the same pattern.
2. Compare working and broken paths and list meaningful differences.
3. Trace data and control flow backward to the first incorrect value or state.
4. Write one falsifiable hypothesis: "X is the cause because Y; changing Z should change the symptom."
5. Test one variable at a time with the smallest probe.

## Phase 3 — Fix and lock down

1. Create a regression test at the correct behavioral seam before the fix when feasible.
2. Apply one minimal root-cause fix; do not bundle opportunistic refactors.
3. Re-run the original reproduction, focused tests, and the full verified test command.
4. Remove temporary logs, probes, fixtures, and throwaway scripts.
5. If three fixes fail, stop guessing and reassess the architecture and coupling before another fix.

## Guardrails

- Do not call a mitigation a root-cause repair.
- Do not weaken assertions, skip tests, or change expected behavior only to get green.
- Redact secrets, tokens, personal data, and private paths from diagnostics.
- State unverified hypotheses as hypotheses and document external/environmental uncertainty.

## Source attribution

Adapted from `systematic-debugging` in `sickn33/agentic-awesome-skills`, originally adapted from obra/superpowers. Review upstream licenses before redistribution.
