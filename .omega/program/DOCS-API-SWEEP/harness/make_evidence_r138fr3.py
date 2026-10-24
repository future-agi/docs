"""Evidence for fix round 3 after ruling 138 (DOCS-API-SWEEP, verify at 0387c59d, BLOCKED: one P2, one BLOCKING owed
review, four P3): writes .omega/program/DOCS-API-SWEEP/evidence.json from this round's plant results and checks.
usage: python3 -I make_evidence_r138fr3.py <worktree> <checks.json>"""
import json
import os
import subprocess
import sys

WT, CHECKS = sys.argv[1:3]
R = os.path.join(WT, '.omega/program/DOCS-API-SWEEP')
F = os.path.join(R, 'r138fr3')
git = lambda *a: subprocess.run(['git', '-C', WT, *a], capture_output=True, text=True).stdout.strip()


def summary(path):
    if not os.path.exists(path):
        return None
    d = json.load(open(path))
    keep = ('resign', 'args', 'baseline', 'baseline_after', 'plants', 'applicable', 'caught', 'errors', 'known_gaps', 'known_gaps_caught', 'moot', 'must_pass', 'must_pass_passed', 'resign_must_catch', 'resign_must_catch_caught')
    out = {k: d.get(k) for k in keep}
    out['missed'] = [r['id'] for r in d['results'] if not r.get('moot') and not r.get('error') and not r.get('not_applicable') and not r.get('known_gap') and r.get('expect') != 'pass' and not r.get('caught')]
    out['refused_true'] = [r['id'] for r in d['results'] if r.get('expect') == 'pass' and not r.get('passed')]
    out['known_gap_ids'] = [r['id'] for r in d['results'] if r.get('known_gap')]
    out['error_ids'] = [r['id'] for r in d['results'] if r.get('error')]
    return out


base = '0387c59d35d6b835894ff6809186e76992ab6941'
sheet = json.load(open(os.path.join(R, 'r138fr2/review-sheet.json')))
ev = {
    'lane': 'DOCS-API-SWEEP',
    'round': 'Fix round 3 after ruling 138 (round 5 of the sweep; verify at 0387c59d: BLOCKED, one P2, the owed independent review, four P3). Started from release/docs-launch at 0387c59d with a clean worktree.',
    'worktree': WT,
    'branch': 'release/docs-launch',
    'base': base,
    'tested_head': git('rev-parse', 'HEAD'),
    'pushed': 'no: the docs repo is never pushed',
    'commits': git('log', '--format=%h %s', f'{base}..HEAD').splitlines(),
    'verdict_findings': {
        'P2 add-items duplicates': 'Fixed. The sentence now reads "Number of duplicate items skipped, whether repeated in the request or already in the queue." (the verifier\'s verified wording, no colon), cited to annotation_queues.py:5159-5160 (repeated in the payload), 5186-5187 (already in the queue) and 5392 (the filter path). The count rule reads its new citations: plant r138fr3-duplicates-items-skipped ("Number of items skipped, whether ...") is caught re-signed. The old sentence, put back with its signed entry (r138fr3-duplicates-old-sentence), names the field and its count, so only the ledger review holds it: declared review-held.',
        'BLOCKING independent review': 'Still owed to a verifier (a writer may not sign verifier: labels). The 1616 entry hashes no verifier record confirms are split into 8 shard files of 195 to 217 hashes, cut at page boundaries, outside the worktree (docs-api-sweep-r5/shard-01.txt .. shard-08.txt). The 69 hashes of the vfy9 and vfy10 records are all current entries and are not in the shards.',
        'P3 explanation-summary response': 'Fixed. Typed "object | array | null"; a second sentence says it is `[]` (or `null`) until a generation has completed and the last completed generation\'s clusters after that, whatever `status` says. eval_reasons is written only by a completed generation (eval_reasons.py:199-201) and never reset, so after one completion a later insufficient_data, pending (refresh) or failed status still returns the old clusters: a sentence tied to the status values would be false. The example\'s min_rows_required is the constant 15, not 10. The type and empty forms of a free-form JSONField are read by no check (plant r138fr3-explanation-typed-object, KNOWN GAP): the review holds them.',
        'P3 count-unit one-word paraphrase': 'Fixed in entry-keys.mjs: the unit must be named in the counted noun phrase (the words after "of" up to the first comma, semicolon, parenthesis or linking word), or in a code span that phrase is "in", "of" or "from". vfy10-count-failed-records-with-errors and three neighbours are caught re-signed; two true counts pass. All 11 live count sentences still pass.',
        'P3 needle in the building literal': 'Disclosed limit, not fixed: binding each inner key of a refined shape to the dict literal that builds that entry needs the proof chain to say which literal builds which sub-shape, and a reader of the append calls under --git; that is not a small change. A refined shape\'s inner key needs only some proof needle of its response to quote it (plant vfy10-ev-key-from-warning-literal, as the verifier recorded it). The seven refined shapes\' `why` and needles stay for the review.',
        'P3 KEYS_ON_EACH "are on every"': 'Fixed in entry-keys.mjs: the participle is optional and "appears", "exists", "occurs" and "shows up" are read. vfy10-keys-are-on-every and three neighbours are caught re-signed.',
        'P3 stale review sheet': 'Fixed. r138fr2/review-sheet.json and review-hashes.txt list the 1685 current entry hashes, the same set as the ledger and reviews.json; 1da955b35206 is listed and ac3b9e4f300e is not. The sheet marks the 2 entries changed since 0387c59d (first) and the 69 confirmed hashes.',
    },
    'plants': {
        'round_offline': summary(os.path.join(F, 'plants-offline.json')),
        'round_offline_resign': summary(os.path.join(F, 'plants-offline-resign.json')),
        'git_resign_subset': summary(os.path.join(F, 'plants-git-resign.json')),
        'dry_apply': 'plant-apply.py: 521 plants (25 moot) all apply at the tested head; at 0387c59d 0 failed, after this round\'s page edits 7 r138fr2 plants failed until ported',
    },
    'reviews': {
        'entries': sheet['entries'],
        'writer_signed_this_round': ['22ba0b380fc3 (add-items duplicates)', 'eb7b2045e6c0 (explanation-summary empty forms)'],
        'independently_confirmed_in_records': sheet.get('independentlyConfirmed'),
        'not_yet_signed_by_a_verifier': sheet['entries'] - (sheet.get('independentlyConfirmed') or 0),
        'sheet': '.omega/program/DOCS-API-SWEEP/r138fr2/review-sheet.json', 'hashes': '.omega/program/DOCS-API-SWEEP/r138fr2/review-hashes.txt',
        'shards': '~/.futureagi-local/program/docs-api-sweep-r5/shard-01.txt .. shard-08.txt (outside the worktree)',
    },
    'checks': json.load(open(CHECKS)),
    'limitations': [
        'The count rule is lexical: it reads the counted noun phrase, not what the noun means. A phrase that names the field or the counted variable with the wrong meaning is held by the review (plant r138fr3-duplicates-old-sentence: "Number of duplicate items skipped because they were already in the queue" names the field). A count cited to a line without len() or .count() is not read (r138fr2-count-cite-swapped, KNOWN GAP).',
        'entry-keys.mjs is a pattern gate; a key list worded with none of its forms is held by the review.',
        'A refined shape\'s inner key needs only some proof needle of the response to quote it; the needle need not sit in the literal that builds that entry (verify at 0387c59d, finding 5; plant vfy10-ev-key-from-warning-literal as the verifier ran it). Not fixed this round.',
        'The type and empty forms of a free-form JSONField response key are read by no check (plant r138fr3-explanation-typed-object, KNOWN GAP).',
        'No cloud job ran this round (gcloud expired). The suites, build, pagefind, dist checks, browser walk and the full plant set ran last at 58915741; this round ran the named API tests, the route and contract checks offline and under --git, docs-truth --write, the plant dry run and this round\'s plants locally behind host-guard.',
    ],
    'owed': [
        'Independent ledger review (ruling 138 item 4): 1616 entries no verifier record confirms, in 8 shard files (~/.futureagi-local/program/docs-api-sweep-r5/shard-01.txt .. shard-08.txt). Each verifier reads its shard\'s rows of r138fr2/review-sheet.json against the cited lines at ea12cc3f44 and signs what it confirmed with `node scripts/tools/docs-truth.mjs --sign verifier:<run> --only <confirmed hashes>`; together with the vfy9 and vfy10 records (69 hashes, not yet signed into reviews.json), the orchestrator lists every verifier:<run> in a runs file outside the worktree, and `node scripts/tools/api-contract-check.mjs --require-independent --verifier-runs <that file>` must exit 0.',
        'Cloud job at this head (gcloud reauth first): CLOUDSDK_ACTIVE_CONFIG_NAME=omega-staging omega-cloud exec --lane po-docs-api-sweep --repo <worktree> --machine n2d-standard-16 --life 2h --timeout 80m --prepare \'npm ci && mkdir -p $HOME/pw && cd $HOME/pw && npm init -y >/dev/null && npm install --no-audit --no-fund playwright@1.61.1 && PLAYWRIGHT_BROWSERS_PATH=$HOME/ms-pw npx playwright install chromium firefox webkit\' --pull \'r138fr3cloud/**\' --detach -- bash .omega/program/DOCS-API-SWEEP/harness/cloud-r138fr3.sh (suites, build, pagefind, dist checks, the 756-view walk with this round\'s walk texts, and all 521 plants offline and re-signed).',
        'The verifier vfy10 lease release: CLOUDSDK_ACTIVE_CONFIG_NAME=omega-staging omega-cloud lease release --lane po-docs-api-sweep-vfy10 (its VM deletes itself at 2026-10-24T14:40Z).',
    ],
    'previous_round': 'git show 0387c59d:.omega/program/DOCS-API-SWEEP/evidence.json',
}
json.dump(ev, open(os.path.join(R, 'evidence.json'), 'w'), indent=1, ensure_ascii=False)
open(os.path.join(R, 'evidence.json'), 'a').write('\n')
print('evidence.json written')
