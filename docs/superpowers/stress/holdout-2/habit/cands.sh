#!/bin/sh
# cands.sh <dir> [--raw]  : list every candidate per use case
for u in uc-habits-01 uc-habits-02 uc-habits-03 uc-habits-04 uc-remind-01 uc-sync-01; do python3 "$(dirname "$0")/../derive5.py" "$1/.journeys" $2 --uc $u --verbose | grep -E '^==|^  \[|^  unpredicted'; done
