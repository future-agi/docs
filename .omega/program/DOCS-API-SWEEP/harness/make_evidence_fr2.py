"""Write .omega/program/DOCS-API-SWEEP/evidence.json for fix round 2 after ruling 105 (the verdict on
8727a9cf) from the plant results in fr2/ and the check results in fr2/checks.json (each from a command
output of this round). The previous round's evidence moves to previous_round.
usage: python3 -I make_evidence_fr2.py <worktree> <tested head>"""
import json
import os
import subprocess
import sys

WT, HEAD = sys.argv[1:3]
E = os.path.join(WT, '.omega/program/DOCS-API-SWEEP')
prev = json.load(open(os.path.join(E, 'evidence.json')))
prev.pop('previous_round', None)


def plants(name):
    f = os.path.join(E, 'fr2', name)
    if not os.path.exists(f):
        return None
    d = json.load(open(f))
    out = {k: d.get(k) for k in ('resign', 'args', 'baseline', 'baseline_after', 'plants', 'applicable', 'caught', 'errors', 'known_gaps', 'known_gaps_caught', 'must_pass', 'must_pass_passed', 'resign_must_catch', 'resign_must_catch_caught')}
    out['missed'] = [{'id': r['id'], 'resign_expect': r.get('resign_expect')} for r in d['results'] if r.get('expect') != 'pass' and not r.get('caught') and not r.get('not_applicable') and not r.get('known_gap') and not r.get('error')]
    out['refused_true'] = [r['id'] for r in d['results'] if r.get('expect') == 'pass' and not r.get('passed')]
    out['error_ids'] = [r['id'] for r in d['results'] if r.get('error')]
    out['not_applicable'] = [r['id'] for r in d['results'] if r.get('not_applicable')]
    return out


log = subprocess.run(['git', '-C', WT, 'log', '--format=%h %s', '8727a9cf..HEAD'], capture_output=True, text=True).stdout.strip().split('\n')
checks = json.load(open(os.path.join(E, 'fr2', 'checks.json')))
ev = {
    'lane': 'DOCS-API-SWEEP',
    'round': 'Fix round 2 after ruling 105 (verdict BLOCKED at 8727a9cf: one P2, three P3, one OWED). Started from release/docs-launch at 8727a9cf with a clean worktree: the task line about an uncommitted evidence.json and untracked logs was stale again (git status --porcelain printed nothing).',
    'worktree': WT,
    'branch': 'release/docs-launch',
    'base': '8727a9cf9162483b5955d35fa23834dfa3836d76 (the verdict tested head)',
    'tested_head': HEAD,
    'pushed': 'nothing: the docs repo (future-agi/unified-docs) is never pushed; the branch has no upstream',
    'commits': log,
    'owned_paths': [
        'src/lib/api/{response-keys,python-blocks}.mjs and response-keys.test.mjs (new)',
        'src/lib/api/{response-serializers,cite-reach,ui-claims,page-fixture}.mjs and response-serializers.test.mjs, cite-reach.test.mjs, ui-claims.test.mjs',
        'scripts/tools/api-contract-check.mjs (applies the decided facts), scripts/tools/docs-truth.mjs (the generator applies them too)',
        'src/data/api/backend-evidence.json (responseKeys: 186 decisions), src/data/api/backend-views.json (responseSerializers: marked keys and pages, at ea12cc3f44), docs-truth/sentences.json, docs-truth/reviews.json',
        'src/pages/docs/api/** (the 19 pages the commits list)',
        '.omega/program/DOCS-API-SWEEP/** (harness: propose-response-keys.mjs, make_response_keys.py, recite-fr2.mjs, make_plants_fr2.py, plants-fr2.json, plants.py positive controls and evidence edits, walk.mjs pages, cloud-fr2.sh, make_evidence_fr2.py; fr2/ ops, fail500.txt, plant results, checks)',
    ],
    'verdict_findings': {
        'P2 Holds took required=False on a plain documenting serializer as "may be missing" (the ruling 105 item 1 class)': (
            'Class fix, not instance: on a plain Serializer the marker now decides nothing. response-serializers.mjs records it as `marked` (with the pages behind each definition), '
            'and every marked key behind a page needs a decision in backend-evidence.json responseKeys, "always" or "sometimes", proven by a chain of code from the page\'s handler '
            '(response-keys.mjs). Under --git every needle is re-read and its paths judged by python-blocks.mjs (if/elif/else/except/match/case blocks, and guards: an earlier if that '
            'returns another success body; loops, try, with and conditional expressions are no branch). "always" needs no conditional link, unless the link names the error exits '
            'of the other paths (otherwise), the key is an entry of the literal that builds the object (builds), the handler runs the serializer and the declaration fills a missing '
            'key (allow_null or default), or every success path is listed. "sometimes" needs a conditional link that sets the key, or a body built on a conditional path without it. '
            'The generator (docs-truth --write), the gate and the test fixture apply the same decided facts. 186 decisions over 37 definitions, each read in the handler at ea12cc3f44 '
            '(harness/make_response_keys.py; propose-response-keys.mjs drafted candidates). The verdict\'s fourteen pages now list every always-sent key: get-or-create-default '
            '(queue description, instructions; labels[] description), add-label and find-queues-for-source (label description), get-analytics (user_id, name, last_active), get-progress '
            '(name), get-annotate-detail (span_notes_source_id, next_item_id, prev_item_id, through AnnotateDetailSerializer.to_representation), bulk-annotate-spans (warnings, errors), '
            'get-model-voices (default_voice, default_format), get-eval-template-names (description), create-empty-dataset (otherwise: the else returns bad_request), '
            'create-dataset-from-huggingface, upload-dataset (dataset_model_type), list-dataset-evals (eval_recommendations), annotation-summary (header, and its three keys). '
            'Reading the code found more: updateevalconfig\'s test_execution_id, call_execution_count and note are always sent (the handler runs EvalConfigUpdateResponseSerializer, '
            'whose allow_null=True fills them with null); eval-stats metrics always carry total_cells (four builders); get-eval-structure\'s 18 shared keys come from both builders; '
            'getversioncallexecutions\' error localizer tasks always carry their ten keys (serialize_error_localizer_task); retrieve-run-prompt-options tools always carry yaml_config, '
            'config, config_type and description. Mode-dependent keys stay out (no union): add-items cursor keys (filter mode), ColumnConfigResult (by source), the SDK analytics bodies '
            '(by query), eval-task usage vs aggregation, update-column-type preview vs conversion. The write_only and ModelSerializer annotated-only rules are unchanged. '
            'The evidence claim of the last round ("Keys the backend marks required=False are left out of Holds") is withdrawn. Tests: response-keys.test.mjs (every proof form and '
            'refusal; the seven positive controls and their incomplete lists), response-serializers.test.mjs. Plants: 16 must-pass positive controls (fr2-pass-*: the verify\'s seven '
            'and the verdict\'s other pages), their 16 incomplete lists (fr2-old-*), two union regressions, five decision plants caught offline and seven caught only under --git.'
        ),
        'P3 cite-reach reached a named backend class whole (repeats r2-verify3\'s sibling-method class)': (
            'Design fix: a plain helper class and a Django model are reached by method (cite-reach.mjs): class-level statements, the methods reached code names (a def line does not name '
            'itself), dunders, save and delete for a model, and the full_clean hooks once that model or code outside models names full_clean. Serializers, fields, permissions, views, '
            'tasks, exceptions and any class with a base outside the backend stay whole (the framework calls their hooks). Method names are read with string literals blanked: the first '
            '--git plant run still missed vp8-model-clean-not-run because Persona\'s choices line `CLEAN = "clean", "Clean"` named clean (fixed in 287f394c, test red before it). '
            'vp8-gm-429-whole-class and vp8-model-clean-not-run are now caught under --git with the entry re-signed. It surfaced 48 ledger locations that stood only on the whole-class reach: "Unexpected server error" on 47 pages whose handlers never '
            'call internal_server_error_response (re-cited to accounts.authentication.custom_exception_handler, which defers to DRF\'s exception_handler, so an uncaught exception '
            'answers 500; fr2/fail500.txt), and getagentversion\'s knowledge_base gloss, which cited restore_from_snapshot of the restore endpoint (re-cited to '
            'AgentVersionResponseSerializer.to_representation and AgentVersion.create_snapshot). Tests: cite-reach.test.mjs (helper method named or not, model clean with and without '
            'full_clean, a property, a class-level line, a serializer still whole).'
        ),
        'P3 review-only survivors; uiSurfaces flagged 9 of 30': (
            'Confirmed limitation, held by the owed independent review (ruling 105 item 6). The cheap part: ui-claims.mjs knows the probe\'s surfaces now (Agent Playground, Studio, wizard, '
            'dataset grid, notification, selector, inbox, "in the persona list", "shown in the ...", "reviewers see", "appears next to", "above each"), each checked against the ledger '
            'first (no current entry names one). vp8-ui-outside-vocab-reviewed is caught re-signed ("names the UI"). vp8-requirement-unworded and vp8-holds-false-condition stay '
            'review-only (resign "review"), as the verdict expects. The 30 probe sentences were not in the verdict, so only the named ones were tested.'
        ),
        'P3 eval-task-aggregations listed one key for a mode-dependent result': (
            'The result now says, cited to get_usage, that when eval_aggregation or span_aggregation is true it also holds aggregation_metadata and the aggregation for each flag that is '
            'true; aggregation_metadata is a Response field with its generated Holds (query_complete, sampled, error, provenance, row_limit, rows_scanned, rows_matched), and the example '
            'shows it (row_limit 5000, the EVAL_TASK_USAGE_AGGREGATION_ROW_LIMIT default). The decisions make the usage and aggregation keys "sometimes" with the early aggregation return as proof.'
        ),
        'OWED build, pagefind, dist checks, walk; independent review': 'Still owed: gcloud for omega-staging is expired (omega-cloud exit 74, HOST-BUDGET 6b). Commands below; the walk now also covers this round\'s four Holds pages and the aggregation text.',
    },
    'plants': {k: v for k, v in {
        'fr2_offline': plants('plants-fr2-offline.json'),
        'fr2_offline_resign': plants('plants-fr2-offline-resign.json'),
        'fr2_git_resign': plants('plants-fr2-git-resign.json'),
        'all_offline': plants('plants-all-offline.json'),
        'all_offline_resign': plants('plants-all-offline-resign.json'),
        'positive_decisions_offline': plants('plants-fr2-positive-offline.json'),
        'positive_decisions_git': plants('plants-fr2-positive-git.json'),
    }.items() if v},
    'checks': checks,
    'reviews': 'Entries whose citations changed this round (the 500 entry, the knowledge_base gloss) and the two new aggregation sentences were read against their cited lines at ea12cc3f44 and signed writer:docs-api-sweep-fr2 (the writer; not independent). The responseKeys decisions are evidence entries: each was read in the handler; the independent verifier should read them with the ledger.',
    'limitations': [
        'The independent ledger review (ruling 105 item 6) is the verifier\'s: no entry carries a verifier: review; --require-independent fails until a verifier signs what it reads.',
        'The responseKeys checks are structural: whether otherwise names every other exit, whether several paths are all the success paths, whether another literal builds the same object without an "always" key, whether a body a "sometimes" path ends at lacks the key, and whether every success path runs a filling serializer are the review\'s. A key without required=False is listed from the declared fields (ruling 105 item 1) and takes no decision.',
        'Guards count only an earlier if whose body ends in a return that names no error (bad_request, not_found, forbidden, error_response, server_error, refusal, a 4xx or 5xx status, raise): a success return worded as one of those is not seen as a guard.',
        'By-method reach matches method names, not types: a reached name reaches every same-named method of every class reached by method (over-reach, so a false claim cited to such a method can still pass); a method run only through getattr or a framework hook outside the listed ones is not reached (a true claim then fails and is re-cited).',
        'The UI and requirement vocabularies remain backstops; review-only survivors of this round: vp8-requirement-unworded, vp8-holds-false-condition.',
        'Offline (CI) the citation scope and the decision chains are not re-read (no backend files): the fr2-git-* and vp8 citation plants are caught only with --git.',
        'The fill rule (an always key the handler fills through a serializer it runs) rests on DRF 3.16.1 Field.get_attribute, read from the primary source this round (raw.githubusercontent.com/encode/django-rest-framework/3.16.1/rest_framework/fields.py): on KeyError or AttributeError it returns get_default() when a default is set, None when allow_null, and raises SkipField only when not required. The backend pins djangorestframework==3.16.1 (futureagi/ee/requirements.txt:307).',
        'On the 47 pages re-cited to custom_exception_handler, the 500 an uncaught exception produces is Django\'s default server_error response (no handler500 in the backend at ea12cc3f44; HTML, not the JSON envelope). The row says only "Unexpected server error." and none of those pages claims an error body; the API landing page\'s "Errors generated by the platform use a JSON envelope" does not cover Django\'s own 500, and a reader could take it to. Left for the verifier to rule on (an added landing sentence would need its own proof of framework behaviour).',
        'Of the 18 must-pass positive controls, 16 are identity edits: they assert the gate keeps accepting the true complete lists now on the pages (the fr2-old-* negatives prove those lists are checked); two re-express a decision\'s proof another true way (paths reordered; builds on the return literal) and pass offline and under --git.',
        'A whole-disk `find /` for a local DRF copy was started by mistake (outside the named paths) and stopped after about two minutes; it read file names only and wrote nothing. The DRF source was then read from GitHub instead.',
        'Known gaps from earlier rounds are unchanged (5 plants: hand-written code example statements no check reads).',
        'No build, pagefind, dist checks or three-browser walk ran: gcloud for omega-staging is expired (exit 74, HOST-BUDGET 6b); owed below with the exact command.',
    ],
    'cleanup': 'Scratch trees under /Volumes/nikm4/omega-launch/tmp/docs-api-sweep removed; no VM, stack, container, browser or dev server was started; the backend (core/future-agi) was only read with git show at ea12cc3f44.',
    'owed': [
        'After the owner runs `gcloud auth login`: CLOUDSDK_ACTIVE_CONFIG_NAME=omega-staging ~/.futureagi-local/bin/omega-cloud exec --lane po-docs-api-sweep --repo ' + WT + ' --machine n2d-standard-16 --life 2h --timeout 80m --prepare \'npm ci && mkdir -p $HOME/pw && cd $HOME/pw && npm init -y >/dev/null && npm install --no-audit --no-fund playwright@1.61.1 && PLAYWRIGHT_BROWSERS_PATH=$HOME/ms-pw npx playwright install chromium firefox webkit\' --pull \'fr2cloud/**\' --detach -- bash -c "$(cat ' + WT + '/.omega/program/DOCS-API-SWEEP/harness/cloud-fr2.sh)"; then CLOUDSDK_ACTIVE_CONFIG_NAME=omega-staging ~/.futureagi-local/bin/omega-cloud job wait --lane po-docs-api-sweep --timeout 540 (repeat while it exits 79); pull fr2cloud/ into .omega/program/DOCS-API-SWEEP/fr2/cloud/ and release the lease (omega-cloud lease release --lane po-docs-api-sweep). It runs every suite, both API checks, the build, pagefind, the dist checks and harness/walk.mjs in Chromium, Firefox and WebKit at 1280 and 390, light and dark.',
        'Independent review (ruling 105 item 6): a verifier reads each docs-truth/sentences.json entry, and the responseKeys decisions of src/data/api/backend-evidence.json, against the cited code at ea12cc3f44, signs the ledger entries it confirms with `node scripts/tools/docs-truth.mjs --sign verifier:<run> --only <file of hashes>`, and the orchestrator runs `node scripts/tools/api-contract-check.mjs --require-independent --verifier-runs <file outside the worktree>`, which must exit 0.',
    ],
    'previous_round': prev,
}
open(os.path.join(E, 'evidence.json'), 'w').write(json.dumps(ev, indent=1, ensure_ascii=False) + '\n')
print('evidence.json written:', len(log), 'commits')
