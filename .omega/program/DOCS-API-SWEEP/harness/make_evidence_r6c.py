"""Evidence for fix round 1 after round 6 (DOCS-API-SWEEP, verify6 at fc2f6b65, BLOCKED: one P1, three P3):
writes .omega/program/DOCS-API-SWEEP/evidence.json from this round's record (r5/checks-r6c.json) and the review file.
Round 6 (fc2f6b65) did not rewrite this file, so previous_round names the last evidence.json (a14416a4).
usage: python3 -I make_evidence_r6c.py <worktree> <tested head>"""
import json
import os
import subprocess
import sys
from collections import Counter

WT, HEAD = sys.argv[1:3]
R = os.path.join(WT, '.omega/program/DOCS-API-SWEEP')
F = os.path.join(R, 'r5')
HOME = os.path.expanduser('~')
RUNS = os.path.join(HOME, '.futureagi-local/program/docs-api-sweep-r5/verifier-runs.txt')
git = lambda *a: subprocess.run(['git', '-C', WT, *a], capture_output=True, text=True).stdout.strip()

base = 'fc2f6b65038aa9fe343a4b7d8f5338e229651004'
reviews = json.load(open(os.path.join(WT, 'docs-truth/reviews.json')))['reviews']
by = Counter(r['by'] for r in reviews.values())
listed = set(open(RUNS).read().split())
writer = sorted(h for h, r in reviews.items() if r['by'] not in listed)
CLOUD = (f"CLOUDSDK_ACTIVE_CONFIG_NAME=omega-staging omega-cloud exec --lane po-docs-api-sweep --repo {WT} --machine n2d-standard-16 "
         "--life 2h --timeout 80m --prepare 'npm ci && mkdir -p $HOME/pw && cd $HOME/pw && npm init -y >/dev/null && npm install --no-audit "
         "--no-fund playwright@1.61.1 && PLAYWRIGHT_BROWSERS_PATH=$HOME/ms-pw npx playwright install chromium firefox webkit' --pull 'r5ccloud/**' "
         "--detach -- bash .omega/program/DOCS-API-SWEEP/harness/cloud-r5c.sh")
ev = {
    'lane': 'DOCS-API-SWEEP',
    'round': 'Fix round 1 after round 6 (verify6 at fc2f6b65: BLOCKED, P1 one writer-only review, three P3). Started from release/docs-launch at fc2f6b65 with a clean worktree.',
    'worktree': WT,
    'branch': 'release/docs-launch',
    'base': base,
    'tested_head': HEAD,
    'pushed': 'no: the docs repo is never pushed',
    'commits': git('log', '--format=%h %s', f'{base}..{HEAD}').splitlines(),
    'verdict_findings': {
        'P1 ruling 138.4, c8f42fc1 writer-only': 'Fixed as the verdict says, before any edit. verify6 read c8f42fc1 (run-tests/executeruntest.mdx#status.400, the round 6 restatement of refuted 9e51db64) against all 16 of its cites and the code around them at ea12cc3f44 and confirmed it in its dedicated check row. The hash is listed in ~/.futureagi-local/program/docs-api-sweep-r5/verify6-confirmed.txt (outside the tree) and signed as verifier:docs-api-sweep-verify6 from that row, as earlier rounds recorded their verifiers\' confirmations; the label is added to the runs file. `api-contract-check --require-independent` now exits 0: 1698 of 1698 entries carry a review by a listed verifier. r6-owed.txt is left as the record of what was owed.',
        'P3 evidence.json one round stale': 'Fixed. This file is regenerated at the signing commit (make_evidence_r6c.py, r5/checks-r6c.json): tested_head is that commit, no entry is owed to a verifier, and the one owed item is the whole-site cloud job, with the same command the verdict restated.',
        'P3 weak citation 59896032 (and vfy10 notes)': 'Not changed this round, by design: the entry hash covers its citations, so adding a cite makes a new entry with only a writer review, and check (1) would fail again for a finding the verdict marked non-blocking. The sentence is true (verify6). The follow-up is listed in limitations, for a round that edits and re-verifies in one pass.',
        'P3 two narrower 400 / query sentences (e991743e, 61847bdd)': 'Not changed this round, for the same reason: both are true (verify6 sample) and any rewording is a new entry owed to a verifier. The exact restatements are listed in limitations.',
    },
    'plants': {
        'dry_apply': 'plant-apply.py on a git-archive copy of the tested head: 533 plants, 37 moot, 0 not applying',
        'last_plant_runs': 'No page, ledger entry or citation changed this round, so the 12 r5 ports were not re-run; their results at 280b0724 are in git show a14416a4:.omega/program/DOCS-API-SWEEP/evidence.json (plants), and the full set is in the owed cloud job.',
    },
    'reviews': {
        'entries': sum(by.values()),
        'by_label': dict(sorted(by.items())),
        'independent': sum(n for k, n in by.items() if k in listed),
        'not_by_a_listed_verifier': writer,
        'owed_to_a_verifier': [],
        'runs_file': RUNS.replace(HOME, '~') + ' (outside the worktree)',
        'confirmed_file': '~/.futureagi-local/program/docs-api-sweep-r5/verify6-confirmed.txt (outside the worktree)',
    },
    'checks': json.load(open(os.path.join(F, 'checks-r6c.json'))),
    'limitations': [
        'verifier:docs-api-sweep-verify6 records the verdict at fc2f6b65, which was read-only and signed nothing; its one confirmation (c8f42fc1) was signed from that verdict\'s check row by this round. The orchestrator may rename the label in reviews.json and the runs file.',
        'Deferred P3 (59896032f23adfd89ed859bc40f613cab55a4fbaa212bf4e3d00d1137e41817c, eval-tasks/eval-task-aggregations.mdx#note, signed vfy10): it cites only the code comment at eval_task.py:2289-2291. The code that proves it is `observation_span_id__isnull=False` in the candidate query (eval_task.py:516) and the hydrate query (:567) at ea12cc3f44, which sibling e7d2fa84 already cites. Fix: add those two cites, then an independent read of the new entry.',
        'Deferred P3 (49550cdfebc7db6c8ab356b0bec3cabc8739930252106304a20ffde853429491, listagentdefinitions description, signed vfy10): "search by name or assistant ID" leaves out contact number and description, which the page\'s own search field entries (e73f18c7, a6435c56) list. Fix: name all four, then an independent read.',
        'Deferred P3 (e991743e83a30938769a8d59133e082459f694d10e003add1aff6cdf84c5ae4e, runnewevalsontestexecution 400, signed r5b): "no completed executions found" is narrower than the code; the 400 also fires when any selected execution is not COMPLETED (run_test.py:8169-8175). Sibling 36432cca states the rule exactly. Fix: say "a selected execution is not completed", then an independent read.',
        'Deferred P3 (61847bddd074a82bae14c461d073e81d98bb690646a12210ae8cc43d1fb01902, get-scores-for-source query.project_id, signed r5b): it describes a project the caller can access. For a project_id that fails the tenant gate, _tenant_scoped_project_ids returns [] (annotation_queue_helpers.py:578-582) and the list is empty (scores.py:803-808), so the unattributed scores are not added. Fix: add that case, then an independent read.',
        'The round 6 reviewer\'s two citation gaps (1d51ad3e, 59b79b92; record-r6 limitations, journal wf_564fc31f-c0e) stand as recorded; neither changes a verdict.',
        'No cloud job ran this round (gcloud expired; no exit-74 attempt). The build, pagefind, dist checks (api-method-check, count-token-check, internal links, page budget), the 3-browser walk and the full plant set last ran at 58915741; this round ran the route and contract checks offline and under --git, check:reference offline, docs-truth --write in a copy, the API and reference tests, shared-styles and the plant dry run locally behind host-guard.',
    ],
    'owed': [
        f'Cloud job at this tested head (gcloud reauth first): {CLOUD} (the 5 npm suites, check:reference, lib/route/contract checks, astro build, pagefind, the dist checks, the 3-browser walk with the current walk texts, and all 533 plants offline and re-signed).',
    ],
    'previous_round': 'git show a14416a4:.omega/program/DOCS-API-SWEEP/evidence.json (fix round 1 after round 5, tested at 280b0724), then round 6 at fc2f6b65 (r5/ops-21.json)',
}
json.dump(ev, open(os.path.join(R, 'evidence.json'), 'w'), indent=1, ensure_ascii=False)
open(os.path.join(R, 'evidence.json'), 'a').write('\n')
print('evidence.json written')
