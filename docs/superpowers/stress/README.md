# Stress-test models

Product models written by agents to test the product model spec
(`docs/superpowers/specs/2026-12-09-product-model-design.md`).

- Round 1 (spec rev 1): `slack/`, `claude-desktop/`, `gap/`, `wanderlist/`, `rstudio/`; findings in `*-findings.md`.
- Round 2 (spec rev 2): `*-v2/`, `journeys-self/`, `small-*/`, `clinic-A/`, `clinic-B/`; findings in `*-v2-findings.md`, `journeys-self-findings.md`, `small-findings.md`, `clinic-*-notes.md`.
- Round 3 (spec rev 3): `*-v3/`, added when the round finishes.

`derive2.py` and `derive3.py` are reference scripts for the rev 2 and rev 3 candidate rules:
`python3 derive3.py <model folder> [--uc ID] [--verbose] [--json]`.
Test material, not product code.
