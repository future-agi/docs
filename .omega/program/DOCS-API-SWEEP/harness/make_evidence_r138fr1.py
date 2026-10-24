"""Evidence for fix round 1 after ruling 138 (DOCS-API-SWEEP, verify at 7415476e, BLOCKED: one P2, three
P3, one OWED): writes .omega/program/DOCS-API-SWEEP/evidence.json from this round's plant results,
cloud job and checks. usage: python3 -I make_evidence_r138fr1.py <worktree> <checks.json> <cloud.json>"""
import json
import os
import subprocess
import sys

WT, CHECKS, CLOUD = sys.argv[1:4]
R = os.path.join(WT, '.omega/program/DOCS-API-SWEEP')
F = os.path.join(R, 'r138fr1')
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
    return out


prev = json.load(open(os.path.join(R, 'evidence.json')))
checks = json.load(open(CHECKS))
cloud = json.load(open(CLOUD)) if os.path.exists(CLOUD) else None
base = '7415476ea25c7c80a32b5a4a6f5acd196eff0070'
commits = git('log', '--format=%h %s', f'{base}..HEAD').splitlines()
plants_new = {
    'new_offline_resign': summary(os.path.join(F, 'plants-new-offline-resign.json')),
    'new_offline': summary(os.path.join(F, 'plants-new-offline.json')),
    'git_resign_subset': summary(os.path.join(F, 'plants-git-resign.json')),
    'all_offline': summary(os.path.join(F, 'cloud/plants/plants-all-offline.json')),
    'all_offline_resign': summary(os.path.join(F, 'cloud/plants/plants-all-offline-resign.json')),
}
PLANT_RULES = {
    'vfy8-absent-for': 'presence-claims.mjs PRESENCE_PREP (a presence word bound to a preposition)',
    'vfy8-not-sent-for': 'PRESENCE_PREP', 'vfy8-missing-for': 'PRESENCE_PREP',
    'vfy8-case-colon-lead': 'CASE_LEAD (a lead before a colon that names no kind of value)',
    'vfy8-carried-only-by': 'BOUND_ANY (carried, there, comes back ... only by/when)',
    'vfy8-there-only-when': 'BOUND_ANY', 'vfy8-comes-back-only-when': 'BOUND_ANY',
    'vfy8-instead-prose': 'INSTEAD (a key in place of another)',
    'vfy8-has-no-key': 'HAS_NO (an object has no `x`), the verdict\'s "Errors without field-level details have no `details` key"',
}
ev = {
    'lane': 'DOCS-API-SWEEP',
    'round': 'Fix round 1 after ruling 138 (verify at 7415476e: BLOCKED, one P2, three P3, one OWED). Started from release/docs-launch at 7415476e with a clean worktree (git status --porcelain printed nothing; the task line about an uncommitted evidence.json and untracked logs was stale).',
    'worktree': WT, 'branch': 'release/docs-launch', 'base': base + ' (the verify tested head)',
    'tested_head': git('rev-parse', 'HEAD') if not cloud else cloud.get('head'),
    'pushed': 'no: the docs repo (future-agi/unified-docs) is never pushed; commits are local only',
    'commits': commits,
    'owned_paths': [
        'src/lib/api/builder-keys.mjs, evidence-presence.mjs (new) and their tests; contract-compare.mjs (maybe -> optional), truth-inputs.mjs, presence-claims.mjs and presence-claims.test.mjs',
        'scripts/tools/api-contract-check.mjs (the return rule under --git)',
        'src/data/api/backend-evidence.json (maybe and builder marks on the 29 code-cited shapes; avg_score; one proof), docs-truth/sentences.json, docs-truth/reviews.json',
        'src/pages/docs/api/: the three eval summary pages, eval-stats, annotation-summary, update-column-type, simulation analytics, list-labels',
        '.omega/program/DOCS-API-SWEEP/** (harness: make_plants_r138fr1.py, plants-r138fr1.json, plants.py, walk.mjs, ledger-edit.mjs tests op, cloud-r138fr1.sh, make_evidence_r138fr1.py; r138fr1/: ledger ops, plant results, review sheet, cloud results, checks)',
    ],
    'design': {
        'repeats': 'Finding 1 (P2) repeats the class of verify3\'s P2: a key documented as always sent without proof. Ruling 138 closed it for serializer-backed shapes (the fill rule is the only proof of "always"); the 29 code-cited shapes of backend-evidence.json had no way to say a key may be absent, so every key read as always sent. The fix is the same design carried to them, not a page edit.',
        'return rule': 'builder-keys.mjs reads the return statements of the function that builds a code-cited object, as the fill rule reads the handler\'s: a key is always sent only when every success return holds it (a dict literal at the top level of the return, or of success_response/Response; a name assigned once to a literal at the body\'s indentation, plus subscripts set there; a call into a same-file function or same-class method, read the same way). A set inside any block is only "some"; a pop, del, clear or non-literal update makes keys unprovable. Error exits are read with string literals blanked, so a message saying "refused" stays a success. No branch structure is read.',
        'marks': 'backend-evidence.json: each code-cited object carries "maybe" (keys the code may leave out; parseCompactShape makes them the shape\'s optional, so the generator renders "May be absent or null." and the Holds flag) and "builder". Offline, a key documented as always sent with no builder fails, and the builder must be a function a proof cites. Under --git (api-contract-check checkEvidence) every key not in maybe must be in every success return of the builder, every key a success return surely builds must be in the shape (finding 4: avg_score), and with no open return every shape key must be built somewhere.',
        'wider phrases': 'presence-claims.mjs refuses, in response and prose slots: a presence word bound to a preposition (Absent for, Not sent for, Missing for); a lead before a colon (or, in a field description, a comma) that names a case rather than a kind of value; presence with other verbs bound to only/when/by (there, carried, comes back, shows up, given, available, reported); a kind of object having a named key (a Pass/Fail template has `x`); an object having no `x`, or a response without `x`; a key in place of another (`x` instead); contents that depend on something. A hedge ("do not assume ...") exempts only the preposition form.',
    },
    'verdict_findings': {
        'P2 eval summary Holds claim every key always sent': 'Fixed by design (see design). The three pages now read "Each item holds: `name`, `id`, `output_type`, `result`, `total_pass_rate`, `total_avg`, `total_choices_avg`. `total_pass_rate`, `total_avg` and `total_choices_avg` may be absent or null." (the eval-stats form, generated from the marks), each of the three keys is documented with its own field and "May be absent or null.", the collapsibles read "Show 7 properties" and "Show 5 properties", and the two ledger sentences 9447c6930b and b265496f21 are replaced: total_pass_rate reads "Percentage of the template\'s results that passed across its evaluations, 0 to 100." and b265496f21 is gone; total_avg and total_choices_avg have their own cited sentences. The --git gate proves the marks against _calculate_template_summary and _calculate_config_stats at ea12cc3f44 and refuses the old pages (plants r138fr1-maybe-dropped-evidence, -regenerated, -builder-dropped, -builder-elsewhere).',
        'P3 case-before-colon lead not covered': 'Fixed: CASE_LEAD refuses a lead that names a case ("Pass/Fail templates:", "Preview:", "Preset evals:"); a value lead (a determiner or question word, or a kind of value: type, status, mode, label ...) passes. COMMA_LEAD adds the comma form in field descriptions ("For preset evals, ..."). The live instances rewritten: 9447c6930b, ea7652c4b9, f162abdcc2, fa52071b0b (eval summaries, eval-stats), 7ca77f98b0, 867402d4e2 (annotation-summary), 8931a109d8 (update-column-type). vfy8-case-colon-lead and r138fr1-comma-lead caught with RESIGN=1.',
        'P3 presence words with for; prose forms with other verbs': 'Fixed: all eight vfy8 plants recreated on the verifier\'s targets are caught with the planted entry re-signed (RESIGN=1) and without; each rule is listed under plants.vfy8_rules. The probe\'s paraphrase classes are pinned in presence-claims.test.mjs with the rule that refuses each (34 refused, 16 true sentences kept). The two live prose instances are rewritten: 7d6124423d is removed from eval-stats (the generated Holds already flags the keys), 2f63589c05 reads "Each entry summarises one eval template, with its evaluations in `result`." The analytics summary sentences (56b755efef, a1d890ac02) are true conditional claims: their entries now name the backend tests that drive both branches (TestSimulationAnalyticsView.test_execution_id_returns_correct_structure and test_summary_false_excludes_explanation), re-read under --git.',
        'P3 nested Holds leaves out avg_score': 'Fixed by design: the return rule collects the keys every success return of the builder surely builds and fails a shape that leaves one out (_calculate_config_stats -> _calculate_score_stats returns avg_score). The shape has avg_score in maybe; the pages document it ("Average of the evaluation\'s numeric scores, each times 100. May be absent or null."). Plant r138fr1-avg-score-dropped-regenerated is caught under --git.',
        'RECORD crash-verdict items': 'Unchanged and still held: no "dashboard offers" text, bulk-create-scores top-level notes reads "Accepted but ignored", no Errors row has an Optional tag or default=; the walk checks every Errors row and the create-score "Defaults to" count.',
        'OWED independent review': 'Still owed to a verifier (see owed). 16 entries changed this round, listed first in r138fr1/review-sheet.json; the writer signed its own reading (writer:docs-api-sweep-r138fr1).',
    },
    'pre_existing_false_claims_found': [
        'annotation-summary cat_label_counts: "Categorical labels: a JSON string of counts per category", but the categorical branch pops cat_label_counts (develop_annotations.py r.pop("cat_label_counts")); the description is removed.',
        'annotation-summary graph_data: "Count of values per bucket", but a categorical label\'s graph_data is each category\'s count divided by the total (develop_annotations.py r["graph_data"] = {k: v / total ...}); rewritten for both label types.',
        'eval summary output_type: "`Pass/Fail`, `score` or `choices`", but output_type is template.config.get("output", "unknown"); rewritten as "such as ... or `unknown` when the template sets none".',
    ],
    'precision_lost': [
        'list-labels results[].output_type is now flagged "May be absent or null." although add_output_type sets it in every arm of an if/elif/else inside a loop over the items: the return rule reads return statements, and add_output_type returns its parameter after mutating each item, which the rule cannot prove. Conservative wording is true; the verifier\'s RECORD named this key as set on every branch.',
    ],
    'plants': {**plants_new, 'vfy8_rules': PLANT_RULES},
    'cloud': cloud,
    'checks': checks,
    'reviews': {'writer': 'writer:docs-api-sweep-r138fr1 signed the 16 entries this round changed, each read against its cited lines at ea12cc3f44', 'sheet': '.omega/program/DOCS-API-SWEEP/r138fr1/review-sheet.json', 'hashes': '.omega/program/DOCS-API-SWEEP/r138fr1/review-hashes.txt'},
    'limitations': [
        'The return rule proves that a key is in every success return of the named builder; that the builder\'s return value is the object at that place in the response is read from the proof chain (its why and needles), as the fill rule takes the page\'s handler from backend-views.json.',
        'A key a builder sets only inside a block is not required in the shape (the paginator\'s total_queries, set under `if total_queries:`, which no page\'s handler passes at ea12cc3f44).',
        'Keys a documenting serializer declares without required=False are listed without a flag, as ruling 105 item 1 accepts; the return rule covers code-cited shapes only.',
        'The phrase gate refuses the forms named in the design; a conditional claim worded with none of them is held only by the ledger review, which is owed.',
        'The positive control r138fr1-pass-label-type-lead adds a ledger entry, so it passes only in the RESIGN=1 run (without re-signing the unreviewed-entry rule refuses it, as designed).',
        'The independent ledger review is the verifier\'s (ruling 138 item 4).',
    ],
    'owed': [
        'Independent ledger review (ruling 138 item 4): a verifier reads .omega/program/DOCS-API-SWEEP/r138fr1/review-sheet.json against the cited lines at ea12cc3f44 (the 16 changed this round first), signs what it confirmed with `node scripts/tools/docs-truth.mjs --sign verifier:<run> --only <file of confirmed hashes>`, the orchestrator lists verifier:<run> in a verifier-runs file outside the worktree, and `node scripts/tools/api-contract-check.mjs --require-independent --verifier-runs <that file>` must exit 0.',
    ],
    'cleanup': 'No local VM, stack, browser or server was started. Scratch under /Volumes/nikm4/omega-launch/tmp/docs-api-sweep removed after the evidence was copied; the cloud lease released.',
    'previous_round': '.omega/program/DOCS-API-SWEEP/r138/ and the git history of this file (7415476e).',
}
json.dump(ev, open(os.path.join(R, 'evidence.json'), 'w'), indent=1, ensure_ascii=False)
print('evidence.json written;', len(commits), 'commits')
