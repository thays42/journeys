#!/bin/bash
# show.sh <dir> [flags]: all candidates of all use cases
d=$1; shift
for f in $d/use-cases/*.json; do u=$(basename $f .json); python3 ../derive6.py $d "$@" --uc $u | sed -n '/^==/,/unpredicted:/p' | grep -v '^  scenario'; done
