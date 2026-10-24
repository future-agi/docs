"""Evidence for fix round 2 after ruling 138 (DOCS-API-SWEEP, verify at e487b09c, BLOCKED: one P2, four P3, one
RECORD, one OWED): writes .omega/program/DOCS-API-SWEEP/evidence.json from this round's plant results, cloud job
and checks. usage: python3 -I make_evidence_r138fr2.py <worktree> <checks.json> <cloud.json>"""
import json
import os
import subprocess
import sys

WT, CHECKS, CLOUD = sys.argv[1:4]
R = os.path.join(WT, '.omega/program/DOCS-API-SWEEP')
F = os.path.join(R, 'r138fr2')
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
    out['error_ids'] = [r['id'] for r in d['results'] if r.get('error')]
    out['known_gap_ids'] = [r['id'] for r in d['results'] if r.get('known_gap')]
    return out


checks = json.load(open(CHECKS))
cloud = json.load(open(CLOUD)) if os.path.exists(CLOUD) else None
base = 'e487b09cd1479c37ed98949dd695c1ecc3e4f999'
commits = git('log', '--format=%h %s', f'{base}..HEAD').splitlines()
plants = {
    # The first local run of this round's plants: its one refused positive (r138fr2-pass-value-null-case) was
    # replaced by r138fr2-pass-value-zero-case before the cloud run (see checks).
    'new_offline': summary(os.path.join(F, 'plants-new-offline.json')),
    'new_offline_resign': summary(os.path.join(F, 'plants-new-offline-resign.json')),
    'git_resign_subset': summary(os.path.join(F, 'plants-git-resign.json')),
    'git_resign_before_fix': summary(os.path.join(F, 'plants-git-resign-before-fix.json')),
    'all_offline_job1': summary(os.path.join(F, 'cloud/plants/plants-all-offline.json')),
    'all_offline_resign_job1': summary(os.path.join(F, 'cloud/plants/plants-all-offline-resign.json')),
    'all_offline': summary(os.path.join(F, 'cloud2/plants/plants-all-offline.json')),
    'all_offline_resign': summary(os.path.join(F, 'cloud2/plants/plants-all-offline-resign.json')),
}
PLANT_RULES = {
    'vfy9-f1-bulk-original': 'entry-keys.mjs EACH: the verdict\'s errors and warnings key lists, with the page and evidence of e487b09c (refined shape deleted) and the entries re-signed',
    'vfy9-f1-errors-count-records': 'entry-keys.mjs countUnitClaim: "Number of records that failed" over len(errors)',
    'vfy9-f1-analytics-original': 'entry-keys.mjs KEY_FORM: "Keys follow the pattern `avg_{eval_name}`" (with "Flat key-value map ..." beside it)',
    'vfy9-f1-analytics-flat-alone': 'KNOWN GAP: "Flat key-value map of averaged eval scores across all calls" names no key; a value-shape claim is held by the review',
    'vfy9-tests-wrong-test': 'presence-claims.mjs under --git: the cited test quotes none of the keys the sentence names',
    'vfy9-p-*': 'presence-claims.mjs ALONE, NULL_UNLESS, KIND_LACKS, ONLY_KIND, ABSENT_FROM (the probe\'s quoted paraphrases)',
    'r138fr2-keys-*': 'entry-keys.mjs EACH, EACH_KEYS, KEYS_ON_EACH, PLURAL, OBJECT_WITH, LEAD_VERB, KEY_FORM on free-form fields',
    'r138fr2-count-*': 'entry-keys.mjs countUnitClaim; r138fr2-count-cite-swapped is a KNOWN GAP (cited to a line without len(), the review holds it)',
    'r138fr2-wrapper-bare-gloss': 'truth-gate.mjs WRAPPER_QUALIFIER: a gloss beside a generated Holds without "keyed by" still fails',
    'r138fr2-ev-*': 'response-holds.mjs evidenceChildProblems (an inner key no needle quotes), evidence-presence.mjs (an undeclared extra key, a dropped maybe)',
    'r138fr2-pass-*': 'positive controls, signed in both runs',
}
ev = {
    'lane': 'DOCS-API-SWEEP',
    'round': 'Fix round 2 after ruling 138 (verify at e487b09c: BLOCKED, one P2, four P3, one RECORD, one OWED). Started from release/docs-launch at e487b09c with a clean worktree (git status --porcelain printed nothing; the task line about an uncommitted evidence.json and untracked logs was stale).',
    'worktree': WT, 'branch': 'release/docs-launch', 'base': base + ' (the verify tested head)',
    'tested_head': cloud.get('head') if cloud else git('rev-parse', 'HEAD'),
    'pushed': 'no: the docs repo (future-agi/unified-docs) is never pushed; commits are local only',
    'commits': commits,
    'owned_paths': [
        'src/lib/api/entry-keys.mjs, code-examples.mjs and their tests (new); presence-claims.mjs, evidence-presence.mjs, response-holds.mjs, truth-gate.mjs, truth-inputs.mjs and their tests',
        'scripts/tools/api-contract-check.mjs (entry-keys wired in; the schemas passed to the presence marks under --git)',
        'src/data/api/backend-evidence.json (seven refined response shapes), docs-truth/sentences.json, docs-truth/reviews.json',
        'src/pages/docs/api/: bulk-annotate-spans, add-items, get-annotate-detail, get-analytics, annotation-summary, eval-stats, explanation-summary, get-column-config, get-eval-task, list-eval-tasks-filtered, simulation-analytics/analytics, getcallexecutiondetails, listscenarios, getscenario',
        '.omega/program/DOCS-API-SWEEP/** (harness: evidence-r138fr2.py, make_plants_r138fr2.py, plants-r138fr2.json, plants.py, plants-r138-moot.json, walk.mjs, cloud-r138fr2.sh, cloud-r138fr2-2.sh, make_evidence_r138fr2.py; r138fr2/: ledger ops, plant results, review sheet, cloud results, checks)',
    ],
    'design': {
        'repeats': 'Finding 1 (P2) repeats the ruling 138 class (verify3 of r3, then the verify after ruling 138): keys documented as present without proof, this time in hand sentences that list an entry\'s or an object\'s keys on fields whose children the page does not declare, and a count named by another unit. As before, the fix is the gate, not the page edits: entry-keys.mjs refuses every such ledger sentence whatever its basis or review, so a signed entry cannot stand, and the keys move to the generator over a code-cited shape with each key the return rule cannot prove flagged "may be absent or null".',
        'entry keys': 'entry-keys.mjs keyListClaim: in a response slot, a sentence that lists keys every entry holds (EACH "each/every/all ... has/holds/carries/with `x`", EACH_KEYS "each entry\'s keys: `x`", KEYS_ON_EACH "`x` and `y` are set on every entry", PLURAL "entries carry `x`") or the object holds (OBJECT_WITH "Queue summary with `id`", LEAD_VERB "Contains `x`"); in a response or prose slot, the form of every key (KEY_FORM "Keys follow the pattern ...") and the EACH forms. Not read: a per-case clause ("... with `pass_count` (`Pass/Fail`), ..."), an object\'s keys in prose ("an object with `code`, `message` and `detail`" on the landing page), request slots and status rows.',
        'count units': 'entry-keys.mjs countUnitClaim: a response-slot sentence opening "Number of", "Count of", "Total number of" or "How many", whose citations at that location count with len(x) or x.count(), must name a word of x or of the field (code spans count). Lexical: it fires only when a citation counts.',
        'refined shapes': 'backend-evidence.json: a page\'s response is { "schema": <response>, "extra": { "result": { "schema": <result>, "extra": { <key>: <shape> } } } }, which keeps the swagger\'s schemas and their serializer facts (response-serializers.mjs) and refines one declared key. evidence-presence.mjs: an extra key the named schema declares keeps the schema\'s presence (no builder needed) and so does a key the builder returns that the schema declares; response-holds.mjs evidenceChildProblems: such a key needs no needle of its own, and every inner key is quoted in a proof needle that --git re-reads in its symbol. The six shapes mark every inner key maybe: the lists are built by append calls in several functions, the objects are nested literals, the map values are set in loops, and the return rule reads none of them.',
        'presence paraphrases': 'presence-claims.mjs widerClaim, after the earlier forms: ALONE ("for score templates alone"), NULL_UNLESS (a sentence that opens "Null unless ... <kind>"), KIND_LACKS ("Pass/Fail templates lack/omit it"), ONLY_KIND ("Only score templates send this"), ABSENT_FROM ("Absent from Pass/Fail summaries"). A value\'s null case ("UUID of the agent, or `null` if using a prompt template") and "excluded from both rollups" (what a sum counts) stay.',
        'cited tests': 'presence-claims.mjs under --git: each cited test\'s body (def to the next line at its indentation) must quote a key the sentence names in a code span or its `branches` names, and the cited tests together every key the sentence names. Lexical: what the test asserts about the key is the review\'s reading.',
        'keyed by': 'truth-gate.mjs WRAPPER_QUALIFIER gains "keyed by": beside a generated "Each value holds: ..." a sentence may say what a map is keyed by, which Holds cannot. A gloss that only names the object again still fails (truth-gate.test.mjs, plant r138fr2-wrapper-bare-gloss).',
        'code examples': 'code-examples.mjs (wired into checkContracts): in every fenced block but JSON, a query parameter in a URL to the page\'s own endpoint or a params literal must be a query parameter the page documents, and a key an example reads (a subscript of a value, .get(), a destructuring) must be a name the page documents outside its code examples: a field name (each dotted part), a key of a JSON block or of the evaluated response example at any depth, a prose code span, or the envelope status and result. A bare `word:` (a frontmatter key, a JSX attribute) documents nothing (plant r138fr2-example-frontmatter-key). It ties examples to the page; whether the backend sends a key is the contract check\'s. 0 problems on the committed pages.',
        'value-shape sweep': 'Beyond the gate, the writer read every reviewed response sentence on a free-form field (or its child) that states a value\'s shape (map, list, object, JSON, keyed, per, each ...): 34 sentences against ea12cc3f44. Three were false and are fixed: list-scenarios dataset_column_config "Map of column ID -> `{name, type}`" (get_dataset_column_config returns [] when the scenario has no dataset; the keys now come from a refined shape, and entry-keys.mjs refuses brace key lists: plant r138fr2-keys-brace); get-scenario agent_type "`null` if undetermined" and "Raw agent type value" (the view defaults to voice when the agent definition sets none and to text without one, so it is never null), and its note said list-scenarios returns four values (it can also return null); getcallexecutiondetails eval_metrics "with each evaluation\'s template type and error-localizer state" (a pending evaluation\'s entry is {}). The other 31 match their code or are only loose (eval_aggregation keyed by name falls back to "Evaluation" for an unnamed config). The sweep is writer-signed; it does not replace the independent review.',
        'wiring bug found by a plant': 'The first --git plant run missed vfy9-tests-wrong-test: api-contract-check kept only the "test file" and "defines no" lines of checkPresenceClaims under --git, so the new body check was computed and dropped. 679dd81f passes its two messages through; the plant is caught and the two real tests entries pass. The unit tests had passed, because they call checkPresenceClaims directly; the plant is what reads the CLI.',
        'plants harness': 'plants.py signs a positive control\'s planted entries in both runs (a reviewer signs true text); before, a control that adds an entry passed only with RESIGN=1. No negative changed.',
    },
    'verdict_findings': {
        'P2 four false ledger sentences; the hand key-list and count-unit class': 'Fixed by design (see design.repeats). 464b8dfde6bb and 492080958302 (errors and warnings key lists) are gone: the refined shape renders "Each item holds: `record_index`, `span_id`, `note_index`, `error`, `annotation_error`, `note_error`. Each of them may be absent or null." (and the warnings list). 3208c86e702e reads "Number of error entries; one record can add several." (cited to len(errors) and both append sites). 97bec6e31e6d and 7dcfe9a86a20 are replaced by three sentences per output type: avg_<name> for Pass/Fail and score (0 when there is none), how that average counts Passed, Failed and a score, and a choice count map under <name> for a choices evaluation whose calls recorded a choice (keys lower-cased; two choices that differ only in case share one key), or avg_<name> for numeric choices. The gate found nine more live instances of the class, each read against its code and rewritten or moved to a refined shape: get-annotate-detail queue and progress, get-analytics label_distribution, explanation-summary response (cluster keys dropped: the clusters come from an LLM agent), get-column-config user_eval_template_ids, get-eval-task evals_details (the "id and name" children were invented: the model field is a JSONField(default=list, null=True) that no backend code fills; it holds what was stored through EvalTaskSerializer, which lists it with no read_only), list-eval-tasks-filtered metadata, add-items duplicates and annotation-summary count_records (counts named by what len() counts). All four hashes the verdict named are no longer entries.',
        'P3 presence paraphrases': 'Fixed for the quoted forms: the eight quoted paraphrases are refused (presence-claims.test.mjs; plants vfy9-p-*). The probe\'s other 20 were not quoted in the verdict; the rule names the forms used, and a conditional claim worded otherwise is held by the review.',
        'P3 a cited test that drives another branch': 'Fixed lexically: under --git the cited test\'s body must quote the keys the sentence names (plant vfy9-tests-wrong-test, caught under --git). Whether the test drives both branches is still the review\'s reading.',
        'P3 eval-stats null item': 'Hedged: get_eval_stats returns None for a template whose output is none of Pass/Fail, score, choices or reason (no else branch), and DatasetEvalStatsView extends final_data with every result; result now reads "An item may be `null`, as it is for a template whose output type is none of `Pass/Fail`, `score`, `choices` and `reason`." Whether fid_score or clip_score can be attached to a dataset was not proven either way, so the hedge stays.',
        'P3 code examples; scenario_columns': 'Fixed: code-examples.mjs reads every fenced block but JSON (design.code examples), and the four f1-g plants, KNOWN GAP since fix round 1 of the r77 verify, are caught offline and re-signed (cloud job). scenario_columns: its values\' keys now come from a refined shape ("Each value holds: `value`, `visible`, `dataset_column_id`, `dataset_id`, `column_name`, `data_type`. Each of them may be absent or null."), after "The call\'s dataset row, keyed by column name."',
        'RECORD': 'Unchanged and still held; the generator restores generated sentences byte for byte (docs-truth --write is a no-op on the tree).',
        'OWED independent review': 'Still owed to a verifier (see owed). 17 entries changed this round, listed first in r138fr2/review-sheet.json; the 16 hashes the verifier confirmed are all still current entries (none of them changed). The six refined shapes in backend-evidence.json are code-cited, not ledger entries: --git re-reads every needle; a reader should check the why of each.',
    },
    'pre_existing_false_claims_found': [
        'bulk-annotate-spans errors: "Each entry has `record_index`, `span_id`, and an error message field" (verdict).',
        'bulk-annotate-spans errors_count: "Number of records that failed" over len(errors) (verdict).',
        'simulation-analytics/analytics eval_averages: "Flat key-value map ..." and "Keys follow the pattern `avg_{eval_name}`" (verdict).',
        'list-scenarios dataset_column_config, get-scenario agent_type (two sentences and its note) and getcallexecutiondetails eval_metrics (the value-shape sweep, see design).',
        'get-eval-task evals_details: "Expanded details for each attached eval config, including `id` and `name`" with child fields id ("UUID of the eval config") and name ("Eval config name"): EvalTask.evals_details is a JSONField(default=list, null=True) that no backend code fills (git grep at ea12cc3f44: the model, the serializer\'s field list and two size checks in views/eval_task.py); it holds what a client stored through EvalTaskSerializer. The example showed [{ id, name }]; the children are removed, the field reads "Stored JSON, `[]` by default." and the example shows [].',
        'datasets/analytics/explanation-summary response: "each cluster carries `eval_config_id`, `eval_template_id` and `eval_name`" is set in a loop over clusters an LLM agent returns; the keys are not documented by hand now.',
    ],
    'precision_lost': [
        'Every inner key of the six refined shapes is flagged "may be absent or null", including keys every entry has (record_index on every error and warning, all four warning keys from the one literal that builds a warning): the return rule reads one builder\'s returns, not lists that append calls build in several functions. Conservative wording is true.',
        'label_distribution no longer says that `values` maps an annotation value, as a string, to its count: that sentence stood beside the generated Holds and named the object again.',
    ],
    'plants': {**plants, 'rules': PLANT_RULES},
    'cloud': cloud,
    'tested_head_note': 'Two cloud jobs with results: j-20261024t0928-2583ba at 7bf52b1c, and j-20261024t1145-8bafd8 at 58915741, the head after the value-shape sweep and the cite-scope fix (one job between them lost its Spot VM twice), each running the suites, build, pagefind, dist checks, the walk and every plant offline and re-signed. The --git gate and the --git plant subset were run locally at that head. Commits after it add only .omega evidence files.',
    'checks': checks,
    'reviews': {'writer': 'writer:docs-api-sweep-r138fr2 signed the 17 entries this round changed, each read against its cited lines at ea12cc3f44', 'sheet': '.omega/program/DOCS-API-SWEEP/r138fr2/review-sheet.json', 'hashes': '.omega/program/DOCS-API-SWEEP/r138fr2/review-hashes.txt'},
    'limitations': [
        'entry-keys.mjs is a pattern gate: it refuses the key-list forms named in the design; a key list worded with none of them (a JSON literal of an entry, a per-case clause) is held by the review. The per-type statistics sentences on the eval summary pages (b745ec4908ec) and eval-stats (7a32aabbb716) list keys per output type and are review-held by design.',
        'The count rule fires only when a citation at that location counts with len() or .count(); a count cited to another line is held by the review (plant r138fr2-count-cite-swapped, KNOWN GAP).',
        'A value-shape claim that names no key ("Flat key-value map of averaged eval scores") is not read by any check (plant vfy9-f1-analytics-flat-alone, KNOWN GAP); the review holds it.',
        'The cited-test check is lexical (the body quotes the keys); whether the test drives both branches is the review\'s reading.',
        'code-examples.mjs reads only URLs to the page\'s own endpoint, params literals, subscripts, .get() and destructurings; a request body key in an example (json={...}) and a key read any other way are not compared, and a key that is documented anywhere on the page (another field\'s name, a nested example key) passes wherever an example reads it.',
        'Deviation from the lane rule (suites cloud-only): the writer ran the lib suite (node --test --test-concurrency=2 src/lib/**/*.test.mjs) locally once and the --git contract check (about 800 MB RSS, 60 s) about five times, plus the plant subsets, each behind host-guard.sh (which passed or waited each time). The cloud jobs are the runs of record for the suites, the build, the walk and the full plant set.',
        'The independent ledger review is the verifier\'s (ruling 138 item 4).',
    ],
    'owed': [
        'Independent ledger review (ruling 138 item 4): a verifier reads .omega/program/DOCS-API-SWEEP/r138fr2/review-sheet.json against the cited lines at ea12cc3f44 (the 17 changed this round first), signs what it confirmed with `node scripts/tools/docs-truth.mjs --sign verifier:<run> --only <file of confirmed hashes>` (r138fr2/review-hashes.txt lists every entry hash, the 17 changed first in the sheet; the 16 hashes in C-DOCS-API-SWEEP-vfy9-confirmed-hashes.txt are all current), the orchestrator lists verifier:<run> in a verifier-runs file outside the worktree, and `node scripts/tools/api-contract-check.mjs --require-independent --verifier-runs <that file>` must exit 0.',
    ],
    'cleanup': 'No local VM, stack, browser or server was started. Scratch under /Volumes/nikm4/omega-launch/tmp/docs-api-sweep removed after the evidence was copied; the cloud lease released.',
    'previous_round': '.omega/program/DOCS-API-SWEEP/r138fr1/ and the git history of this file (e487b09c).',
}
json.dump(ev, open(os.path.join(R, 'evidence.json'), 'w'), indent=1, ensure_ascii=False)
print('evidence.json written;', len(commits), 'commits')
