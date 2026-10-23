"""Write .omega/program/DOCS-API-SWEEP/evidence.json for fix round 1 after ruling 105 (the verdict on
dd3af6d2) from the plant results in r106/ and the check results recorded below (each from a command
output of this round). The previous round's evidence moves to previous_round.
usage: python3 -I make_evidence_r106.py <worktree> <tested head> <checks.json>"""
import json
import os
import subprocess
import sys

WT, HEAD, CHECKS = sys.argv[1:4]
E = os.path.join(WT, '.omega/program/DOCS-API-SWEEP')
prev = json.load(open(os.path.join(E, 'evidence.json')))
prev.pop('previous_round', None)


def plants(name):
    f = os.path.join(E, 'r106', name)
    if not os.path.exists(f):
        return None
    d = json.load(open(f))
    out = {k: d[k] for k in ('resign', 'args', 'baseline', 'baseline_after', 'plants', 'applicable', 'caught', 'errors', 'known_gaps', 'known_gaps_caught')}
    git = '--git' in d['args']
    must = [r for r in d['results'] if r.get('resign_expect') == 'caught' or (r.get('resign_expect') == 'caught@git' and git)]
    out['resign_must_catch'] = len(must)
    out['resign_must_catch_caught'] = sum(1 for r in must if r.get('caught'))
    out['missed'] = [{'id': r['id'], 'resign_expect': r.get('resign_expect')} for r in d['results'] if not r.get('caught') and not r.get('not_applicable') and not r.get('known_gap') and not r.get('error')]
    out['error_ids'] = [r['id'] for r in d['results'] if r.get('error')]
    out['not_applicable'] = [r['id'] for r in d['results'] if r.get('not_applicable')]
    return out


log = subprocess.run(['git', '-C', WT, 'log', '--format=%h %s', 'dd3af6d2..HEAD'], capture_output=True, text=True).stdout.strip().split('\n')
checks = json.load(open(CHECKS))
ev = {
    'lane': 'DOCS-API-SWEEP',
    'round': 'Fix round 1 after ruling 105 (verdict BLOCKED at dd3af6d2: three P2, four P3). Started from release/docs-launch at dd3af6d2 with a clean worktree: the task line about an uncommitted evidence.json and untracked logs was stale (git status --porcelain showed only ignored paths).',
    'worktree': WT,
    'branch': 'release/docs-launch',
    'base': 'dd3af6d2b11cbf08715f394f3886933673157eee (the verdict tested head)',
    'tested_head': HEAD,
    'pushed': 'nothing: the docs repo (future-agi/unified-docs) is never pushed; the branch has no upstream',
    'commits': log,
    'owned_paths': [
        'src/lib/api/{response-serializers,cite-reach}.mjs and their tests (new)',
        'src/lib/api/{ledger-review,page-text,backend-contract,contract-compare,response-holds,truth-inputs,page-fixture,claim-words,cite-scope,ui-claims,truth-gate}.mjs and the tests they change',
        'scripts/tools/api-contract-check.mjs (response serializer facts, --verifier-runs, endpoint refs to cite-scope), scripts/tools/docs-truth.mjs (--sign verifier replacement and prefixes, the facts in --write)',
        'src/data/api/backend-views.json (responseSerializers, 197 at ea12cc3f44), docs-truth/sentences.json, docs-truth/reviews.json',
        'src/pages/docs/api/** (the pages the commits list)',
        '.omega/program/DOCS-API-SWEEP/** (harness: scope-fix.mjs, unscope.mjs, plants-r106.json, plants.py loader, walk.mjs pages, cloud-r106.sh, make_evidence_r106.py; r106/ ops, scope-fix and plant results)',
    ],
    'verdict_findings': {
        'P2 Holds lists keys the response never contains (write_only; annotated-only counts)': 'response-serializers.mjs reads the serializer behind every response definition at --git (resolved from the view file\'s imports, nested ones from the parent serializer\'s file; 197 at ea12cc3f44, committed in backend-views.json responseSerializers and diffed on every --git run). Write-only fields leave the response shape, so Holds drops them and an example key or Response section field with that name fails as not sent (list-items\' example showed source_id: removed). Keys the backend marks required=False (a plain serializer, or a read-only value field a ModelSerializer\'s model does not hold) leave Holds. createpersona, updatepersona, duplicatepersona drop profession, language, custom_properties; update-status drops the three write-only keys and the four counts; create-label and restore-label drop the two usage counts; 30 more generated Holds change by the same rule; annotation-summary header and update-column-type result, whose every key is optional, carry no Holds now. Unit tests: response-serializers.test.mjs. Plants: vp7-demo-old-createpersona-holds, vp7-demo-old-update-status-holds, r106-update-status-annotated-counts, r106-create-label-usage-counts, r106-restore-label-usage-counts, r106-duplicatepersona-write-only, r106-list-items-example-write-only, r106-response-field-write-only.',
        'P2 eval-task-aggregations: a requirement no code has; bounds that hold only in an aggregation': 'The page now says what the code does: with neither flag the response is the usage logs (get_usage 2297, 2337, 2663); without start_date or end_date an aggregation has no bound (569-572, 2311-2312); with neither flag the two dates come together or the request is answered with 400 (EvalTaskUsageQuerySerializer.validate 93-96, api_contracts.py 386-389). The span bound sentences are cited to code, not comments. Class fix (claim-words.mjs): a reviewed or evidence sentence stating a requirement cites, per location, a token that enforces one (a raise, an error response, a validator, required=True, an error message, a failing lookup, a check); a bare field declaration or a computed value does not. It flagged 11 locations: four were removed (the paginator limit "Must be a positive integer" on gettestexecutions and gettestscenarios, since DRF 3.16 falls back to the page size and refuses nothing; the required_keys "must be mapped" gloss; the delete-column path-parameter sentence, with its update-column-name twin) and seven re-cited to their checks. The two entries the verdict found true but unproven were re-cited by hand: 8782edd8 (Required when multilingual is true, now persona.py 557-562) and 23678c31 (Must belong to prompt_template_id, now the original_template_id check). f967 and 6f12 are gone. include_summary, period, eval_id, page and page_size stay undocumented on this aggregation page (missing, not false). Plants: r106-aggregations-at-least-one (the old cite), r106-aggregations-at-least-one-field-cite (cited to the flag declaration), r106-limit-positive-integer.',
        'P2 --sign verifier:<run> --only recorded 0 reviews': 'A verifier signature (it must pass --only) replaces the writer review of the entries it names; a writer never overwrites a verifier; --only takes full hashes or unique prefixes of 12+ hex digits and reports the rest (exit 1). Demo in a scratch copy: 3 reviews recorded from 16-digit prefixes, 13 of the 15 r105/read-this-round.txt hashes recorded (the two split tts-voices entries are one entry now and are reported); --require-independent --verifier-runs counted 16. Tests in r105-gate.test.mjs.',
        'P3 review-only survivors (8 of the verifier\'s 32 plants)': {
            'vp7-holds-plus-reviewed-false': 'truth-gate.mjs: a sentence beside a generated Holds must add a condition, an order, a page or null (WRAPPER_QUALIFIER); "The archived queue" is refused. Caught offline and under --git with the entry re-signed.',
            'vp7-update-multilingual-requires': 'cite-scope.mjs with cite-reach.mjs: a citation into another file must stand in a block the handler reaches by name; PersonaCreateSerializer.validate is not reached from partial_update (get_serializer_class is narrowed to the action\'s serializer). Caught under --git with the entry re-signed; offline it is not applicable (no backend files).',
            'vp7-ui-search-box, vp7-ui-run-summary, vp7-ui-toast, vp7-ui-banner, vp7-ui-greyed, vp7-ui-keyboard': 'ui-claims.mjs UI_RENDERING: boxes, tables, plots and bars, toasts, banners, highlighted and greyed out, colours, press and keys, named views ("the run view"); none of the 1695 ledger texts used those words. Each caught offline with its entry re-signed.',
        },
        'P3 citation scope narrower than claimed': 'Every citation of a request, status or description slot must be in the handler\'s reach (not one of them); a Response field needs one on the read path and may carry a writer\'s citation beside it. The reach follows imports, module instances (_gm = GeneralMethods()), settings.REST_FRAMEWORK authentication and exception handler, the default paginator when the handler paginates, and an endpoint a sentence names. The strict first version flagged 128 locations under --git; 63 request-side locations kept an in-reach citation and lost the stray ones (harness/scope-fix.mjs, r106/scope-fix.json), 29 were re-cited or removed (r106/ops-scope*.json), five response fields lost a citation of another serializer (r106/ops-unscope.json). Plant r106-ride-along-sibling-cite (the scores.py:783 ride-along) is caught under --git.',
        'P3 imprecise wording (gettestexecutiondetails filters)': 'Both the field and its Try it twin now say an object missing column_id or with an empty filter_config is skipped, not refused (test_execution_utils.py 251-255).',
        'P3 process (free verifier label; the splitter)': 'api-contract-check --verifier-runs <file> counts only the verifier labels an orchestrator-kept file lists. The sentence splitter no longer splits inside parentheses: "One page of voices (10 by default; `limit` and `page` change it)" is one ledger entry (only that sentence changed across the API pages).',
        'Also fixed this round': 'get-eval-task filters drops "Query filters applied to eligible spans" (refused under --git by the wrapper rule); the two eval-task response sampling_rate texts and the run-prompt config penalty and top_p ranges are removed (nothing on the read path proves them); create- and update-eval-task sampling_rate say only what the serializer validates.',
    },
    'plants': {
        'r106_offline_resign': plants('plants-offline.json'),
        'r106_git_resign': plants('plants-git.json'),
        'git_resign_sibling_and_new': plants('plants-git-2.json'),
        'all_offline': plants('plants-all-offline.json'),
        'all_offline_resign': plants('plants-all-offline-resign.json'),
        'note': 'resign = every planted ledger entry is signed (docs-truth --sign writer:plant-resign), as if a careless reviewer had read it, so a plant is caught only structurally. Under RESIGN the older plants that only the missing review caught are expected to pass; they are listed in "missed" with their resign_expect "review".',
    },
    'checks': checks,
    'reviews': 'Entries whose text, basis, locations or citations changed this round were read against their cited lines at ea12cc3f44 and signed writer:docs-api-sweep-r106 (the writer; not independent). The 1600-odd carried entries keep their earlier writer reviews; the independent review is owed.',
    'limitations': [
        'The independent ledger review (ruling 105 item 6) is the verifier\'s: no entry carries a verifier: review; --require-independent fails until a verifier signs what it reads. The writer cannot make it independent.',
        'The response-field exception (one in-reach citation, writer citations beside it) leaves a false response claim with one in-reach citation held by the review alone.',
        'Holds leaves out only keys the backend marks: a read-only annotation field a ModelSerializer declares without required=False would still be listed (a documenting ModelSerializer such as RunTestResponseSerializer declares computed keys that way, so the model-attribute test alone was not used). Holds lists keys always sent; conditional keys are named only where a reviewed sentence says when.',
        'The requirement rule and the UI vocabulary are word lists: a requirement or UI claim worded outside them is held by the review. The wrapper qualifier is a closed list of what may stand beside a Holds; a qualifying word does not make the sentence true.',
        'Offline (CI) the citation scope is not judged (no backend files): plants vp7-update-multilingual-requires and r106-ride-along-sibling-cite are caught only with --git.',
        'A sample this round read but did not change: createagentversion\'s "Omitted fields inherit values from the current agent definition" holds for the agent fields the view copies, but the provider credentials other than provider come from the request alone; left for the independent review.',
        'Known gaps from earlier rounds are unchanged (5 plants: hand-written code example statements no check reads).',
        'No build, pagefind, dist checks or three-browser walk ran: gcloud for omega-staging is expired (exit 74, HOST-BUDGET 6b); owed below with the exact command.',
    ],
    'cleanup': 'Scratch trees under /Volumes/nikm4/omega-launch/tmp/docs-api-sweep removed; no VM, stack, container, browser or dev server was started; the backend (core/future-agi) was only read with git show at ea12cc3f44.',
    'owed': [
        "After the owner runs `gcloud auth login`: CLOUDSDK_ACTIVE_CONFIG_NAME=omega-staging ~/.futureagi-local/bin/omega-cloud exec --lane po-docs-api-sweep --repo /Users/nikhilpareek/Documents/futureAGI/code/core/unified-docs-release --machine n2d-standard-16 --life 2h --timeout 80m --prepare 'npm ci && mkdir -p $HOME/pw && cd $HOME/pw && npm init -y >/dev/null && npm install --no-audit --no-fund playwright@1.61.1 && PLAYWRIGHT_BROWSERS_PATH=$HOME/ms-pw npx playwright install chromium firefox webkit' --pull 'r106cloud/**' --detach -- bash -c \"$(cat /Users/nikhilpareek/Documents/futureAGI/code/core/unified-docs-release/.omega/program/DOCS-API-SWEEP/harness/cloud-r106.sh)\"; then CLOUDSDK_ACTIVE_CONFIG_NAME=omega-staging ~/.futureagi-local/bin/omega-cloud job wait --lane po-docs-api-sweep --timeout 540 (repeat while it exits 79); pull r106cloud/ into .omega/program/DOCS-API-SWEEP/r106/cloud/ and release the lease (omega-cloud lease release --lane po-docs-api-sweep). It runs every suite, both API checks, the build, pagefind, the dist checks (api-method-check, internal-links, count-token-check, page-budget, audit-links, nav-reachability, shared-styles) and harness/walk.mjs over 41 pages in Chromium, Firefox and WebKit at 1280 and 390, light and dark.",
        'Independent ledger review (ruling 105 item 6): a verifier reads each docs-truth/sentences.json entry against its cited lines at ea12cc3f44, writes the entry hashes it confirms (one per line; full hashes or unique 12+ digit prefixes) to a file, signs with `node scripts/tools/docs-truth.mjs --sign verifier:<run> --only <that file>` (it replaces the writer review of those entries), removes or reports the rest, and the orchestrator runs `node scripts/tools/api-contract-check.mjs --require-independent --verifier-runs <a file outside the worktree listing verifier:<run>>`, which must exit 0.',
    ],
    'previous_round': prev,
}
open(os.path.join(E, 'evidence.json'), 'w').write(json.dumps(ev, indent=1, ensure_ascii=False) + '\n')
print('evidence written', HEAD)
