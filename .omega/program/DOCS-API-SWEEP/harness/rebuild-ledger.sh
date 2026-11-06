#!/bin/zsh
# Ruling 77 migration: rebuild docs-truth/sentences.json from the pages, the auto-citer's candidates
# and the review record (migration/review.txt). Moves the ledger aside so every page sentence is a
# candidate; restores it when the build reports problems.
#   rebuild-ledger.sh <worktree> <future-agi checkout> <scratch dir> [--apply]
set -u
WT=$1; BE=$2; OUT=$3; shift 3
H=$WT/.omega/program/DOCS-API-SWEEP/harness
L=$WT/docs-truth/sentences.json
mkdir -p $OUT
cp $L $OUT/sentences.prev.json
echo '{"commit":null,"sentences":{}}' > $L
node $H/autocite.mjs $WT $BE $OUT/cands.json > $OUT/autocite.out || { cp $OUT/sentences.prev.json $L; exit 1; }
node $H/build-ledger.mjs $WT $BE $OUT/cands.json $WT/.omega/program/DOCS-API-SWEEP/migration/review.txt "$@" > $OUT/build.out
grep -q '^wrote ' $OUT/build.out || cp $OUT/sentences.prev.json $L
head -1 $OUT/build.out; grep -v '^{' $OUT/build.out | grep -v '^unresolved' | head -40
echo "unresolved: $(grep -c '^unresolved' $OUT/build.out)"
