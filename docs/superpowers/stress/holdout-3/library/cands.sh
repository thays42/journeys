#!/bin/sh
# cands.sh <dir> [flags]: all candidates of all use cases
d=$1; shift
for f in $d/.journeys/use-cases/*.json; do u=$(basename $f .json); python3 ../derive6.py $d/.journeys --uc $u "$@" | sed -n '/^== /,/unpredicted:/p' | grep -v unpredicted; done
