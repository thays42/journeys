# Stress-test models

Product models written by agents to test the product model spec
(`docs/superpowers/specs/2026-12-09-product-model-design.md`).

- Round 1 (spec rev 1): `slack/`, `claude-desktop/`, `gap/`, `wanderlist/`, `rstudio/`; findings in `*-findings.md`.
- Round 2 (spec rev 2): `*-v2/`, `journeys-self/`, `small-*/`, `clinic-A/`, `clinic-B/`; findings in `*-v2-findings.md`, `journeys-self-findings.md`, `small-findings.md`, `clinic-*-notes.md`.
- Round 3 (spec rev 3): `*-v3/`, `clinic-C/`, `clinic-D/` (with `-before` copies written before seeing candidates); findings in `*-v3-findings.md`, `clinic-*-notes.md`, `clinic-CD-compare.md`.
- `derive4.py` is the rev 4 rule; `--raw` ignores decisions and rules. `cmp_raw.py <models>` compares rev 3 and rev 4.

`derive2.py` and `derive3.py` are reference scripts for the rev 2 and rev 3 candidate rules:
`python3 derive3.py <model folder> [--uc ID] [--verbose] [--json]`.
Test material, not product code.
- Holdout 1 (spec rev 4): `holdout-1/` (calculator, strava, delivery; `before/` written blind), judged in `holdout-1/judge.md`.
- Holdout 2 (spec rev 5, layered): `holdout-2/` (habit, budget, learning; `L0`–`L4` are frozen after each layer), judged in `holdout-2/judge.md`. `spec-rev5.md` is the spec the modellers saw.
- Revision 6 rule: `derive6.py`; `cmp56.py <model dirs>` compares revisions 5 and 6.
- Holdout 3 (spec rev 6, layered): `holdout-3/` (parking, library, bank), judged in `holdout-3/judge.md`.
- Revision 7 rule: `derive7.py`; `cmp67.py <model dirs>` compares revisions 6 and 7.
- `derive5.py` is the rev 5 rule (screen questions once per screen, layers, reference checks). `cmp45.py <models>` compares rev 4 and rev 5.
