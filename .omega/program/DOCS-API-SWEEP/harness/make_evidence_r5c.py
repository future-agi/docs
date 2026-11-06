"""Evidence for fix round 1 after round 5 (DOCS-API-SWEEP, verify at 4da53159, BLOCKED: one P1, one P2, five P3):
writes .omega/program/DOCS-API-SWEEP/evidence.json from this round's records (r5/checks-r5c.json, r5/plants-r5c-*.json)
and the review file. Round 5 (e65b6442, df776189, 4da53159) kept its records in r5/checks.json and did not rewrite this
file, so previous_round names the last evidence.json (2e4fc361) and r5/checks.json.
usage: python3 -I make_evidence_r5c.py <worktree> <tested head>"""
import json
import os
import subprocess
import sys
from collections import Counter

WT, HEAD = sys.argv[1:3]
R = os.path.join(WT, '.omega/program/DOCS-API-SWEEP')
F = os.path.join(R, 'r5')
OWED = os.path.expanduser('~/.futureagi-local/program/docs-api-sweep-r5/r5c-owed.txt')
git = lambda *a: subprocess.run(['git', '-C', WT, *a], capture_output=True, text=True).stdout.strip()


def summary(path):
    d = json.load(open(path))
    keep = ('resign', 'args', 'baseline', 'baseline_after', 'plants', 'applicable', 'caught', 'errors', 'moot', 'resign_must_catch', 'resign_must_catch_caught')
    out = {k: d.get(k) for k in keep}
    out['missed'] = [r['id'] for r in d['results'] if not r.get('moot') and not r.get('error') and not r.get('not_applicable') and r.get('expect') != 'pass' and not r.get('caught')]
    out['not_applicable'] = [r['id'] for r in d['results'] if r.get('not_applicable')]
    return out


base = '4da53159708d3e1c34f752481abedfa5d8f831f1'
reviews = json.load(open(os.path.join(WT, 'docs-truth/reviews.json')))['reviews']
by = Counter(r['by'] for r in reviews.values())
owed = open(OWED).read().split()
CLOUD = ("CLOUDSDK_ACTIVE_CONFIG_NAME=omega-staging omega-cloud exec --lane po-docs-api-sweep --repo <worktree> --machine n2d-standard-16 "
         "--life 2h --timeout 80m --prepare 'npm ci && mkdir -p $HOME/pw && cd $HOME/pw && npm init -y >/dev/null && npm install --no-audit "
         "--no-fund playwright@1.61.1 && PLAYWRIGHT_BROWSERS_PATH=$HOME/ms-pw npx playwright install chromium firefox webkit' --pull 'r5ccloud/**' "
         "--detach -- bash .omega/program/DOCS-API-SWEEP/harness/cloud-r5c.sh")
ev = {
    'lane': 'DOCS-API-SWEEP',
    'round': 'Fix round 1 after round 5 (verify at 4da53159: BLOCKED, P1 writer-only reviews, P2 check:reference, five P3). Started from release/docs-launch at 4da53159 with a clean worktree.',
    'worktree': WT,
    'branch': 'release/docs-launch',
    'base': base,
    'tested_head': HEAD,
    'pushed': 'no: the docs repo is never pushed',
    'commits': git('log', '--format=%h %s', f'{base}..{HEAD}').splitlines(),
    'verdict_findings': {
        'P1 writer-only reviews (89)': 'Fixed as the verdict says. (a) The 69 vfy9/vfy10 hashes are signed from the two verifiers\' own records, before any edit: 16 as verifier:docs-api-sweep-vfy9 and 53 as verifier:docs-api-sweep-vfy10 (the one hash both list keeps its vfy9 review). (b) The 18 r5b trims this verdict confirmed are signed as verifier:docs-api-sweep-r5c from its list (r5c-confirmed.txt, outside the tree), as round 5 recorded its reviewers\' confirmations. The three labels are added to the runs file. The two it did not confirm (3356cae0, 9b386a82) were rewritten (P2, P3 below), so they are new entries owed to a verifier.',
        'P2 check:reference': 'Fixed. eval_aggregation now reads \'Keys are eval config names ("Evaluation" for an unnamed config)\': the code span is gone, so the usage extractor no longer links the API page to the ALK Evaluation dataclass. `node scripts/reference/sync.mjs --check --quick --offline` exits 0; sync:reference --usages was not run. No other `Evaluation` span is on an API page.',
        'P3 UUID type on CharFields': 'Fixed. add-items items.source_id and bulk-annotate-spans records.observation_span_id are typed string. The type gate still accepts "UUID" for a string field (TYPE_WORDS.string); not changed this round (limitation).',
        'P3 executeruntest 400': 'Fixed. The row now lists every 400 the handler sends: the body fails ExecuteRunTestSerializer (reject_unknown_fields=True, run_test.py:971, 978), no scenarios, scenarios not completed, a repository-backed partial rerun, and the executor not starting the run, whose error message the handler returns (run_test.py:1115; the errors at 1186, 1287 and test_executor.py:549). New entry, owed to a verifier.',
        'P3 two weak citations': 'Fixed by citing the code that does it. cced1db08305 (exactly one value field) adds annotation.py:1136 and 1141. d424ad8bc2a5 (stored as null, provider default) adds run_prompt.py view 1769-1773 and the nullable RunPrompter field (models/run_prompt.py:73-74); payload_builder.py:121 was tried and refused by cite-scope (AddRunPromptColumnView.post does not reach it), so the provider default stays cited to the help text. Both entries lose their r5 signature (the hash covers the citations) and are owed to a verifier.',
        'P3 owed cloud job and 12 stale plants': 'Re-pointed and ported. The owed job is cloud-r5c.sh (the r138fr3 steps, result folder r5ccloud/) at this tested head. The 12 plants are ported as <id>-r5 (plants-r5.json, make_plants_r5.py; originals moot): plant-apply reports 533 plants, 37 moot, 0 not applying, and the 12 ports are caught offline, re-signed, and the two @git ones under --git re-signed. The vfy10 lease release is dropped: that VM deleted itself at 2026-10-24T14:40Z.',
        'P3 add-items 413': 'Fixed. The row says "The request lists more items than one add may take; split them into smaller batches.", cited to ADD_ITEMS_SYNC_MAX (annotation_queues.py:267), the check at 5033, the 413 at 5035 and the message at 5039. New entry, owed to a verifier.',
    },
    'plants': {
        'r5_ports_offline': summary(os.path.join(F, 'plants-r5c-offline.json')),
        'r5_ports_offline_resign': summary(os.path.join(F, 'plants-r5c-offline-resign.json')),
        'r5_ports_git_resign': summary(os.path.join(F, 'plants-r5c-git-resign.json')),
        'dry_apply': 'plant-apply.py: 533 plants, 37 moot, 0 not applying at the tested head (521, 25 and 12 before the port)',
    },
    'reviews': {
        'entries': sum(by.values()),
        'by_label': dict(sorted(by.items())),
        'independent': sum(n for k, n in by.items() if k.startswith('verifier:')),
        'owed_to_a_verifier': owed,
        'owed_file': '~/.futureagi-local/program/docs-api-sweep-r5/r5c-owed.txt (outside the worktree)',
        'runs_file': '~/.futureagi-local/program/docs-api-sweep-r5/verifier-runs.txt (outside the worktree)',
    },
    'checks': json.load(open(os.path.join(F, 'checks-r5c.json'))),
    'limitations': [
        'verifier:docs-api-sweep-r5c is the label this round gave the verdict at 4da53159, which named no run label; its 18 confirmations were recorded from the verdict text, as round 5 recorded its reviewers\'. The orchestrator may rename the label in reviews.json and the runs file.',
        'The runs file still lists verifier:docs-api-sweep-v9, which no review carries; it is the orchestrator\'s file, so the line was left in place.',
        'The type gate accepts "UUID" as a word for any string field (TYPE_WORDS.string in contract-compare.mjs), so a CharField typed UUID is held by the review; the verdict\'s scan of all 71 pages with a body found only the two fixed here.',
        'No cloud job ran this round (gcloud expired). The build, pagefind, dist checks, browser walk and the full plant set last ran at 58915741; this round ran the route and contract checks offline and under --git, check:reference offline, docs-truth --write, the API and reference tests, shared-styles, the plant dry run and the 12 ported plants locally behind host-guard.',
    ],
    'owed': [
        f'Independent ledger review (ruling 138 item 4): the {len(owed)} entries this round wrote carry writer:docs-api-sweep-r5c reviews ({OWED.replace(os.path.expanduser("~"), "~")}). A verifier reads each against its cited lines at ea12cc3f44, signs what it confirms with `node scripts/tools/docs-truth.mjs --sign verifier:<run> --only <confirmed hashes>`, the orchestrator lists the run in the runs file, and `node scripts/tools/api-contract-check.mjs --require-independent --verifier-runs <runs file>` must exit 0 (it reports exactly these {len(owed)} now).',
        f'Cloud job at this tested head (gcloud reauth first): {CLOUD} (suites, check:reference, build, pagefind, dist checks, the 756-view walk with this round\'s walk texts, and all 533 plants offline and re-signed).',
    ],
    'previous_round': 'git show 2e4fc361:.omega/program/DOCS-API-SWEEP/evidence.json (fix round 3 after ruling 138), then round 5 in .omega/program/DOCS-API-SWEEP/r5/checks.json',
}
json.dump(ev, open(os.path.join(R, 'evidence.json'), 'w'), indent=1, ensure_ascii=False)
open(os.path.join(R, 'evidence.json'), 'a').write('\n')
print('evidence.json written')
