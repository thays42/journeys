# Stress-test material

The product model was revised seven times against agent-written models of real and invented products
(three in-sample rounds and three holdouts). That material is not on this branch any more: about 1,100
files of models, reference scripts (`derive2.py` to `derive6.py`), outputs and findings.

- It is in git history. The last commit that holds it is `bd09394`, under `docs/superpowers/stress/`:
  `git show bd09394:docs/superpowers/stress/README.md`, or `git checkout bd09394 -- docs/superpowers/stress`.
- What the tests need stayed: eight models in `test/fixtures/stress/` and the reference script
  `tools/derive7.py`, which `tools/golden.sh` runs to write their golden files.
- What each round found and changed is in the spec, in "Stress tests folded in".
