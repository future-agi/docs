"""Evidence for ruling 138 (DOCS-API-SWEEP after verify3 of r3 at edb0c8346): writes
.omega/program/DOCS-API-SWEEP/evidence.json from the round's plant results, cloud job and checks.
usage: python3 -I make_evidence_r138.py <worktree> <scratch dir> <checks.json> <cloud.json>"""
import json
import os
import subprocess
import sys

WT, SCRATCH, CHECKS, CLOUD = sys.argv[1:5]
R = os.path.join(WT, '.omega/program/DOCS-API-SWEEP')
git = lambda *a: subprocess.run(['git', '-C', WT, *a], capture_output=True, text=True).stdout.strip()


def summary(path):
    if not os.path.exists(path):
        return None
    d = json.load(open(path))
    keep = ('resign', 'args', 'baseline', 'baseline_after', 'plants', 'applicable', 'caught', 'errors', 'known_gaps', 'known_gaps_caught', 'moot', 'must_pass', 'must_pass_passed', 'resign_must_catch', 'resign_must_catch_caught')
    out = {k: d.get(k) for k in keep}
    out['missed'] = [r['id'] for r in d['results'] if not r.get('moot') and not r.get('error') and not r.get('not_applicable') and not r.get('known_gap') and r.get('expect') != 'pass' and not r.get('caught')]
    out['refused_true'] = [r['id'] for r in d['results'] if r.get('expect') == 'pass' and not r.get('passed')]
    out['not_applicable'] = [r['id'] for r in d['results'] if r.get('not_applicable')]
    return out


def copy_plants(src, name):
    if os.path.exists(src):
        d = json.load(open(src))
        for r in d['results']:
            r['messages'] = [m[:300] for m in r.get('messages', [])]
        json.dump(d, open(os.path.join(R, 'r138', name), 'w'), indent=1)


plants = {
    'all_offline': summary(f'{SCRATCH}/pF/all-offline.json'),
    'all_offline_resign': summary(f'{SCRATCH}/pFR/all-offline-resign.json'),
    'git_resign_subset': summary(f'{SCRATCH}/pG2/git-resign.json'),
}
copy_plants(f'{SCRATCH}/pF/all-offline.json', 'plants-all-offline.json')
copy_plants(f'{SCRATCH}/pFR/all-offline-resign.json', 'plants-all-offline-resign.json')
copy_plants(f'{SCRATCH}/pG2/git-resign.json', 'plants-git-resign.json')
checks = json.load(open(CHECKS))
cloud = json.load(open(CLOUD)) if os.path.exists(CLOUD) else None
commits = git('log', '--format=%h %s', 'edb0c834..HEAD').splitlines()

ev = {
    'lane': 'DOCS-API-SWEEP',
    'round': 'Ruling 138 round after verify3 of r3 (BLOCKED at edb0c8346: one P2, three P3, one OWED). Started from release/docs-launch at edb0c834 with a clean worktree: the task line about an uncommitted evidence.json and untracked logs was stale (git status --porcelain printed nothing).',
    'worktree': WT,
    'branch': 'release/docs-launch',
    'base': 'edb0c83468c373805900ccd8f0743a789b3fc102 (the verify3 tested head)',
    'tested_head': os.environ.get('TESTED_HEAD') or git('rev-parse', 'HEAD'),
    'pushed': 'nothing: the docs repo (future-agi/unified-docs) is never pushed; the branch has no upstream',
    'commits': commits,
    'owned_paths': [
        'src/lib/api/presence-claims.mjs and presence-claims.test.mjs (new)',
        'src/lib/api/{response-keys,response-holds,response-serializers,templates,truth-gate,ledger-review,landing-page}.mjs and response-keys.test.mjs, response-serializers.test.mjs, r105-gate.test.mjs, api-contract.test.mjs',
        'scripts/tools/api-contract-check.mjs, scripts/tools/docs-truth.mjs',
        'src/data/api/backend-evidence.json (responseKeys: the three fill-rule decisions only), docs-truth/sentences.json, docs-truth/reviews.json',
        'src/pages/docs/api/** (the 35 pages the commits list, all generated or rewritten presence text)',
        '.omega/program/DOCS-API-SWEEP/** (harness: make_plants_r138.py, plants-r138.json, plants-r138-moot.json, plants.py moot rows and ledger tests, walk.mjs r138 texts and the landing page, cloud-r138.sh, review-sheet-r138.mjs, make_evidence_r138.py; r138/: ledger ops, plant results, review sheet, cloud results, checks)',
    ],
    'ruling_138': {
        '1 no conditional-presence claims': 'Conservative wording is generated, not written. A Response field whose key the code does not provably always send (conditional on a ModelSerializer, or marked required=False on a documenting serializer without a fill-rule decision) carries "May be absent or null."; a wrapper\'s Holds lists every declared child and flags those ("`warnings` and `errors` may be absent or null.", "Every key but `added`, `duplicates`, `errors` and `queue_status` may be absent or null.", "Each of them may be absent or null."). The leads are reserved templates, so a hand-written one fails and dropping or moving one fails. presence-claims.mjs refuses every ledger sentence that ties a key\'s presence to a condition unless the entry names a backend test (file, name, branches), re-read under --git (`def test_x(` must stand at the pin). sometimesPath is deleted; needleBranch is no longer called by any check (python-blocks.mjs keeps it for its own tests and statementRange/ERROR for the fill rule). 183 of 186 responseKeys decisions were removed: every "sometimes" and every needle-chain "always" (otherwise, builds, several paths); a decision of any other form now fails.',
        '2 updateevalconfig': 'test_execution_id, call_execution_count and note read "UUID of the test execution. Always included; may be null." etc., generated from the fill decisions. Under --git the fill rule now reads every return statement of UpdateEvalConfigView.post: three run EvalConfigUpdateResponseSerializer(...).data, the others are error exits (not_found, bad_request x2, internal_server_error_response); the declarations carry allow_null=True. The run=false responseExample shows the three keys as null.',
        '3 landing sentence': 'src/pages/docs/api/index.mdx: "Errors the API raises use a JSON envelope. An unexpected server error can return an HTML `500` response instead, so check the response\'s content type before you parse an error body as JSON." and "The `details` field may be absent or null." (build_error_envelope adds details only when resolved_details is truthy). Cited to custom_exception_handler (response = exception_handler(exc, context) ... return response) and api_errors.py. "can return", not "returns": views that catch their own exceptions answer with internal_server_error_response, which is JSON. landing-page.mjs now fails a page that says every platform error uses the envelope or that drops the HTML 500 warning. "response", not "page": the UI backstop reads "HTML page" as a screen.',
        '4 independent review': 'OWED to the verifier: 1688 ledger entries remain (7 written this round, listed first). r138/review-sheet.json lists each with its hash, locations and citations; r138/review-hashes.txt holds every hash. The writer signed its own reading of the 7 new entries (writer:docs-api-sweep-r138); no entry carries a verifier: review, so --require-independent exits 1 until a verifier signs.',
        '5 acceptance': 'Offline gate, --git gate, 291 lib tests and every plant run locally (named-file and gate runs only, under host-guard). The build, pagefind, dist checks and the three-browser walk ran on cloud exec this round (see cloud).',
    },
    'verdict_findings': {
        'P2 updateevalconfig "Only present when run=true"': 'Fixed as ruling 138 item 2. Class: the phrase gate (presence-claims.mjs) refuses the sentence and its variants with or without a signed entry; the generator renders the fill text; plants r138-p2-restored and r138-p2-beside are caught offline and with RESIGN=1. vfy7-presence-omitted-errors ("Omitted when there are none" with a reviewed, re-signed entry) is caught by the presence rule.',
        'P3 a "sometimes" flip drops a key from Holds; decisions not under review': 'Closed by design: Holds lists every declared child whatever the decisions say, and a "sometimes" decision is refused outright. vfy7-flip-sometimes-eval-structure-config is caught twice (the decision and the Holds edit), and its two halves are caught alone (vfy7-flip-sometimes-decision-only, vfy7-drop-config-from-holds-only). The remaining decisions (the three fill-rule ones) need no review to be safe: the --git check reads every return of the routed handler and the declaration; the review covers only ledger sentences, as ruling 138 item 4 says.',
        'P3 python-blocks guard forms (else, except, for, with, nested, splat, filter, pop)': 'Moot for presence: no check uses needleBranch any more. The fill rule reads return statements, so an early success return in else, except, for, with or a nested block fails it (response-keys.test.mjs pins each form). A conditional splat after the serializer output only adds keys; a None filter or a pop of a serializer-built key cannot happen to `.data` passed straight to Response, which is what the fill rule requires. vfy7-otherwise-unrelated-exit and vfy7-builds-one-getter are refused (the proof forms are gone).',
        'P3 landing sentence overbroad': 'Fixed as ruling 138 item 3 (see ruling_138).',
        'OWED build, pagefind, dist checks, walk; independent review': 'Build, pagefind, dist checks and the walk ran on cloud exec (see cloud). The independent review is owed to the verifier (see owed).',
        'RECORD crash-verdict items': 'Unchanged and still held: the persona pages, bulk-create-scores notes, the 402 rows and the status-row tags; plants create-score-value-type-string and createruntest-empty-scenarios caught again under --git.',
    },
    'plants': plants,
    'cloud': cloud,
    'checks': checks,
    'reviews': {'entries': 1688, 'writer_reviewed': 1688, 'independent': 0, 'written_this_round': 7, 'sheet': '.omega/program/DOCS-API-SWEEP/r138/review-sheet.json', 'hashes': '.omega/program/DOCS-API-SWEEP/r138/review-hashes.txt'},
    'limitations': [
        'The phrase gate is a structural refusal of the wordings ruling 138 names and their variants (presence words with conditions, condition leads, case-before-colon leads, a named key present under a condition, a result under a condition); a conditional claim worded with none of those (for example a value claim that implies presence) is held only by the ledger review, which is owed.',
        'Request slots (body, query, path, header, Try it) and status rows are not read by the presence rule: they say what a client sends and when a status is answered (status-claims.mjs checks those conditions).',
        'Keys a serializer declares without required=False on a documenting serializer are listed in Holds without a flag, as ruling 105 item 1 accepts (the backend\'s declared contract); the handler is not read to prove each one is sent. The one serializer with its own to_representation behind a page (AgentVersionResponseSerializer) calls super().to_representation first and only adds keys, so its declared fields stay.',
        'The fill rule counts a return as an error exit by python-blocks.mjs ERROR (an error response name, a 4xx/5xx status or a raise in the statement); the review reads that classification.',
        'A test citation is checked for existence at the pin (def test_x( in the named file); whether it drives both branches is the review\'s reading. No entry names one this round.',
        'The independent ledger review is the verifier\'s (ruling 138 item 4).',
    ],
    'owed': [
        'Independent ledger review (ruling 138 item 4): a verifier reads the entries of .omega/program/DOCS-API-SWEEP/r138/review-sheet.json against their cited lines at ea12cc3f44 (the 7 written this round first), signs what it confirmed with `node scripts/tools/docs-truth.mjs --sign verifier:<run> --only <file of confirmed hashes>`, the orchestrator adds verifier:<run> to a verifier-runs file outside the worktree, and `node scripts/tools/api-contract-check.mjs --require-independent --verifier-runs <that file>` must exit 0.',
    ],
    'cleanup': 'Scratch on the SSD under /Volumes/nikm4/omega-launch/tmp/docs-api-sweep (deleted at the end); no local server, browser, VM or container was started; the stack lock was not touched; the cloud lease is released after the last job.',
    'previous_round': '.omega/program/DOCS-API-SWEEP/fr2/ and the git history of this file (edb0c834).',
}
json.dump(ev, open(os.path.join(R, 'evidence.json'), 'w'), indent=1, ensure_ascii=False)
print('evidence.json written;', len(commits), 'commits')
