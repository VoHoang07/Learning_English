---
name: bug-hunt-swarm
description: >-
  Use for ambiguous bugs or regressions requiring parallel read-only root-cause
  investigation before implementation.
license: MIT
compatibility: HuyIDE read-only parallel investigation workflow
allowedTools:
  - getFileContent
  - findFilesByPattern
  - searchInWorkspace
  - queryWorkspaceGraph
  - delegateToAgent
  - shellExecute
disable-model-invocation: false
---

# Bug Hunt Swarm

Use for ambiguous regressions, crashes, flaky behavior, or unexplained failures when parallel read-only investigation will reduce uncertainty. This skill diagnoses; it does not edit files or implement fixes.

## Bug packet

Collect: symptom, expected behavior, actual behavior, reproduction steps, impact scope, relevant logs/stack traces/tests/screenshots, recent changes, and environment details. Mark unknowns explicitly.

## Investigation

Launch up to four read-only investigators only when the problem is large enough to benefit from parallel work. Give each the same packet and require: ranked hypothesis, supporting evidence, missing evidence, smallest proof step, and confidence.

Recommended roles:

1. Reproduction and scope: narrow the trigger and exact failure boundary.
2. Code path and failure seam: trace state, lifecycle, data flow, and ordering.
3. Regression/history: inspect nearby diffs, contracts, config, and dependency drift.
4. Test and observability: identify the best red-capable reproduction and missing evidence.

Synthesize findings, distinguish verified facts from inferences, rank causes, and recommend the cheapest proof step. Do not edit, instrument, stage, commit, or make external changes during this workflow. After diagnosis, switch to `systematic-debugging` for the repair.

## Source attribution

Adapted from `bug-hunt-swarm` in `sickn33/agentic-awesome-skills`, sourced from Dimillian/Skills. Review the upstream MIT license before redistribution.
