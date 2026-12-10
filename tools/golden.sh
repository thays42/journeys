#!/bin/sh
# Regenerates the golden files for the product-model tests from the reference script.
# Run from the repo root after changing docs/superpowers/stress/derive7.py. Needs python3.
set -e
for d in test/fixtures/stress/*/; do
  n=$(basename "$d")
  python3 docs/superpowers/stress/derive7.py "$d.journeys" --raw --json "${d}golden-raw.json" > /dev/null
  python3 docs/superpowers/stress/derive7.py "$d.journeys" --json "${d}golden.json" > /dev/null
  echo "golden: $n"
done
