"""Dry run of the plants: apply each plant's edits to a scratch copy of the files it touches and report the
plants whose edits no longer apply (an old string or pattern not found exactly once, a ledger text that is no
entry, an evidence path that is gone). No check runs, so it takes seconds; plants.py then runs the checks.
Fix round 3 after ruling 138: a page change retires the old string a plant edits, so run this after every
page change and port or moot the plants it lists.

usage: python3 -I plant-apply.py <worktree> <scratch dir>   (exit 1 when a plant that is not moot fails to apply)"""
import json
import os
import shutil
import sys

WT, SCRATCH = sys.argv[1:3]
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, 'plants.py')).read()
cut = src.index('# PLANT_IDS=a,b runs only those plants')
ns = {'__file__': os.path.join(HERE, 'plants.py'), '__name__': 'plant_apply'}
argv = sys.argv
sys.argv = ['plants.py', WT, SCRATCH, '/usr/bin', os.path.join(SCRATCH, 'unused.json')]
exec(compile(src[:cut], 'plants.py', 'exec'), ns)
sys.argv = argv
copy = os.path.join(SCRATCH, 'apply-tree')
shutil.rmtree(copy, ignore_errors=True)
for rel in ['src/data', 'src/pages/docs/api', 'docs-truth']:
    shutil.copytree(os.path.join(WT, rel), os.path.join(copy, rel))
bad = []
for pid, rel, old, new, expect in ns['PLANTS']:
    if pid in ns['MOOT']:
        continue
    edits = rel if isinstance(rel, list) else [(rel, old, new)]
    originals, err = {}, None
    for e in edits:
        target = os.path.join(copy, ns['edit_target'](e))
        if not os.path.exists(target):
            err = f'no file {ns["edit_target"](e)}'
            break
        originals.setdefault(target, open(target).read())
        _, err = ns['apply_edit'](copy, e)
        if err:
            break
    for f, text in originals.items():
        open(f, 'w').write(text)
    if err:
        bad.append((pid, err))
shutil.rmtree(copy, ignore_errors=True)
print(json.dumps({'plants': len(ns['PLANTS']), 'moot': len(ns['MOOT']), 'not_applying': len(bad)}))
for pid, err in bad:
    print(f'NOT APPLYING {pid}: {err}')
sys.exit(1 if bad else 0)
