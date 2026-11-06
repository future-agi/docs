"""Builds .omega/program/DOCS-API-SWEEP/evidence.json for fix round 2 (keeps round 1 under previous_round)."""
import json, sys
WT, PLANTS_OFF, PLANTS_GIT, CLOUD = sys.argv[1:5]
old = json.load(open(f'{WT}/.omega/program/DOCS-API-SWEEP/evidence.json'))
po = json.load(open(PLANTS_OFF)) if PLANTS_OFF != '-' else None
pg = json.load(open(PLANTS_GIT)) if PLANTS_GIT != '-' else None
cloud = json.load(open(CLOUD)) if CLOUD != '-' else {}
def res(p, pid):
    if not p: return 'not run'
    r = next((x for x in p['results'] if x['id'] == pid), None)
    if not r: return 'not in this run'
    if r.get('error'): return 'ERROR ' + r['error']
    if r.get('known_gap'): return 'KNOWN GAP (caught)' if r['caught'] else 'KNOWN GAP (missed)'
    if r.get('not_applicable'): return 'n/a offline'
    return 'caught' if r['caught'] else 'MISSED'
VF13 = [
 ('vf-ch-tryit-enum', 'page-markup.mjs: a Try it parameter key the panel does not render or that prints values ("enum") is refused'),
 ('vf-ch-table-code-values', 'page-sentences.mjs isStructural: a code-only table cell is a sentence unless every span is a page name or an X- header'),
 ('vf-ch-card-expr-title', 'page-markup.mjs: an expression prop other than the data props is refused'),
 ('vf-ch-note-expr-title', 'page-markup.mjs: an expression prop other than the data props is refused'),
 ('vf-ch-tooltip-expr-tip', 'page-markup.mjs: an expression prop other than the data props is refused'),
 ('vf-ch-export-const', 'page-markup.mjs: an import or export statement is refused (and the {tipText} prop as an expression prop)'),
 ('vf-ch-img-alt', 'page-sentences.mjs blocks: an HTML tag\'s prose attributes (alt, title, aria-label) are read as sentences'),
 ('vf-ch-python-trailing-comment', 'page-sentences.mjs trailingComment: a comment after code is prose'),
 ('vf-ch-json-comment', 'page-markup.mjs: every json block parses (no comments), wherever it stands'),
 ('vf-json-nohead-invented', 'page-markup.mjs: a json block stands in its field or under a 2xx heading'),
 ('vf-gloss-ui-attribution', 'gloss-words.mjs (dashboard, editor stand in no cited line) and ui-claims.mjs (a UI surface needs a frontend citation)'),
 ('vf-gloss-behaviour-false', 'gloss-words.mjs: translated, English, before, call stand in no cited line'),
 ('vf-reviewed-ui-kpi', 'ui-claims.mjs: "card", "run page" with no frontend citation'),
]
ev = {
 'lane': 'DOCS-API-SWEEP',
 'round': 'fix round 2 of the r77 verify (verdict BLOCKED on tested head 97e16d97, 2026-10-23: one P2, two P3); parity P04 (DOCS-API-SWEEP fix). Started clean at 97e16d97 (the evidence commit of round 1 was committed; no uncommitted change or untracked log from an earlier attempt was left).',
 'worktree': WT, 'branch': 'release/docs-launch', 'base': '97e16d976502e5690bc0f4d6eb6a0527de5b8f68 (the verdict\'s tested head)',
 'tested_head': None, 'pushed': 'nothing: the docs repo (future-agi/unified-docs) is never pushed; the branch has no upstream',
 'commits': [
  '48460611 Docs API sweep: three false glosses and thirteen doubled defaults and lengths',
  '6197735f API checks: a gloss uses naming words only; every gloss opened',
  '28b1b946 API checks: a sentence about the UI cites frontend code',
  'cb9fe102 API checks: every channel that puts text on an API page is read or refused',
  'fb903bae API checks: a naming line proves only a name, whatever the basis',
  '23b534f9 Docs API sweep harness: the walk checks this round\'s rewritten sentences',
  'plus the evidence commit (.omega/program/DOCS-API-SWEEP/ only)'],
 'owned_paths': ['src/pages/docs/api/** (133 pages changed since 97e16d97)', 'docs-truth/sentences.json', 'src/lib/api/{gloss-words,ui-claims,page-markup}.mjs and their .test.mjs (new); page-sentences.mjs, truth-gate.mjs', 'scripts/tools/api-contract-check.mjs (wiring)', '.omega/program/DOCS-API-SWEEP/** (harness: ledger-edit, ground-glosses, gloss-sheet, apply-gloss-sheet, make_plants_r2.py, plants-r2.json, plants.py, walk.mjs; r2/ review records; evidence.json)'],
 'verdict_findings': {
  'P2 false behaviour sentences pass as glosses (three published, plus the gate admits UI and behaviour claims through a ledger entry)': {
   'text_fix': '48460611: createruntest body.dataset_row_ids "Dataset row UUIDs. Saved on the run test." (run_test.py:698 RunTest.objects.create, :704 the store; nothing else reads it at ea12cc3f44, git grep dataset_row_ids); create-custom-eval-template config.proxy_agi "Saved on the template. Defaults to `true`." (eval_runner.py:3335 EvalTemplate.objects.create, :3349 the store; nothing reads it); getkpis path.test_execution_id says only "The test execution ID." (RunTestKPIsView returns every field for both agent types). Follow-up found by the new rule (fb903bae): getruntestdetails response.dataset_row_ids said "Specific dataset row UUIDs this test run is restricted to" (reviewed, cited to a ListField declaration), the same false claim; it now says "Dataset row UUIDs saved on the run test." cited to the response field list and the create call. createruntest response.dataset_row_ids is a grounded gloss. Every ledger sentence on dataset_row_ids, proxy_agi and "vary by agent type" was listed and checked (r2 review).',
   'class_fix': '6197735f gloss-words.mjs: every word of a gloss (outside code spans and URLs) stands in one of its own cited tokens at that location, in the location\'s field path, for a title or page description in the page\'s method, endpoint or handler class (backend-views.json), or in a closed set of function, shape and relation words (by root; short forms eval, auth, config, id, kb, avg ...). Any other word is a claim about what the code does. fb903bae: the same test holds a reviewed or evidence field description whose every citation is a naming line (a def, a declaration with no arguments, a store of a request value, a response key set from a name, a serializer field-list entry): such a line shows what a field is, not what code does. 28b1b946 ui-claims.mjs: a ledger sentence of any basis that names a UI surface (dashboard, editor, card, tab, button, "<x> page" outside paging, form, click ...) cites a file under frontend/ at every location.',
   'every_gloss_opened': 'At the start of the round 1213 gloss locations (775 entries); 746 locations had words their citations did not carry. ground-glosses.mjs added 237 naming lines (the handler class or def line, the field\'s enclosing class, the field\'s own help_text/verbose_name/label in the app\'s models and serializers) for 233 locations; the other 431 locations (337 sentences) were opened one by one against the code at ea12cc3f44 (r2/gloss-review/sheet.txt, decisions.txt): 279 rewritten to naming words or to the model\'s own help_text, 23 kept with a cited line that carries the words, 28 re-based as reviewed citing the code that does it, 5 removed. The reviewed pass: 182 field locations (141 sentences) were reviewed or evidence entries cited only to naming lines with words those lines do not carry; 35 were grounded by the field\'s help_text or declaration arguments, and the rest opened (r2/reviewed-review): 127 rewritten, 6 re-based on the doing code, 21 removed (nullability and condition clauses no line showed), 2 list items rewritten by hand.',
   'regression_tests': 'src/lib/api/gloss-words.test.mjs (6 tests: the three false glosses, the verifier\'s two gloss plants, naming words, titles, location-scoped citations, the reviewed naming-line rule with the getruntestdetails instance); src/lib/api/ui-claims.test.mjs (2 tests: surfaces and paging, the KPI-card plant and the Keys page entries).',
  },
  'P3 channels no sentence check read (13 of the verifier\'s 35 plants missed)': {
   'class_fix': 'cb9fe102: page-markup.mjs refuses expression props outside the data props, MDX expressions in text, import/export statements, Try it parameter keys the panel does not render (enum prints a dropdown) and Try it types that are not type words, json blocks that do not parse, and json blocks outside their field and not under a 2xx heading. page-sentences.mjs reads HTML tag prose attributes and drops closing tags, reads comments after code, and reads a code-only table cell as a sentence unless every span is a page name or an X- header. The committed pages pass every new rule unchanged (a survey found no expression prop, no MDX expression, no export, no Try it key outside name/in/required/description/type, no trailing code comment, and 55 json blocks that all parse: 44 inside fields, 10 under 2xx headings, 1 on the landing page).',
   'the_13': [{'plant': p, 'rule': r, 'offline_at_head': res(po, p), 'git_ea12cc3f44': res(pg, p)} for p, r in VF13],
   'regression_tests': 'src/lib/api/page-markup.test.mjs (expression props, MDX expressions and ESM; Try it keys and types; json parse and placement; HTML attributes, trailing comments and value cells; restated defaults and lengths).',
  },
  'P3 a hand sentence restating a generated default or maximum length (twelve at the verdict, thirteen found)': {
   'text_fix': '48460611: add-label required, export-to-dataset status_filter, create-eval-task name, update-eval-task name, createruntest name, createscenario generate_graph, no_of_rows, custom_columns.name, custom_columns.description, voice_provider, voice_name, listscenarios page, and update-column-type preview (the thirteenth: "When `true` (the default)" next to the generated "Defaults to `true`"). Where the hand half carried a minimum it is now "Must not be empty", cited to min_length=1 (eval_task.py:328, :420) or validate_name (scenarios.py:18-19).',
   'class_fix': 'cb9fe102 truth-gate.mjs restatedFacts: a hand sentence in a field whose default the generator or a default="x" badge shows may not name a default, and one in a field with a generated "Max N characters" may not state N (with or without thousands separators). The verifier\'s grep returns 0 at head.',
  },
 },
 'plants': {
  'offline_at_head': (lambda p: None if not p else {k: p[k] for k in ('baseline', 'baseline_after', 'plants', 'applicable', 'caught', 'errors', 'known_gaps', 'known_gaps_caught')})(po),
  'git_ea12cc3f44_subset': (lambda p: None if not p else {k: p[k] for k in ('args', 'baseline', 'baseline_after', 'plants', 'applicable', 'caught', 'errors', 'known_gaps', 'known_gaps_caught')})(pg),
  'files': 'r2/plants-offline-head.{json,txt}, r2/plants-git-ea12cc3f44.{json,txt}; the plant list is harness/plants.py PLANTS plus harness/plants-r2.json (written by harness/make_plants_r2.py): the verifier\'s 35 by its ids (vf-*, the two updatepersona gloss plants re-anchored to the help_text gloss this round wrote), the three false glosses and the restricted-to sentence restored with their old entries, the dashboard-offers class as a gloss, the three doubled forms, and seven channel plants. 11 older plants whose anchors this round rewrote were re-anchored to the new text.',
 },
 'checks': [],
 'limitations': [
  'A reviewed page description, status row or prose sentence cited only to naming lines is held by its review, not by the naming test: 94 such locations (84 descriptions, 8 status rows, 2 prose), listed in r2/reviewed-review/reviewed-endpoint-level.json. A reviewed field sentence that cites a non-naming line is likewise held by the review: the gate proves the token stands on the cited line in code the handler reaches, not that the line does what the sentence says.',
  'The UI rule is a vocabulary of surfaces: a paraphrase with no surface word ("as the run view prints it") passes it and is held by the review (plant r2-gap-ui-paraphrase-reviewed, reported as a known gap).',
  'Words compare by root with a crude suffix list, so a gloss word can be grounded by a related code word ("typed" by "type").',
  'A code block\'s statements are still read by no check (round 1\'s four f1-g plants, reported as known gaps): only comments (now trailing ones too) are prose and only a 2xx block\'s keys are compared; a json block inside a field must parse but its keys are not compared.',
  'The verifier\'s cloud lease po-docs-api-sweep-vfy (VM omega-exec-po-docs-api-sweep-vfy-b25161) was still listed by omega-cloud fleet status at 08:2x; it is that lane\'s, so this lane left it.',
 ],
 'module_sizes': 'gloss-words 122, ui-claims 54, page-markup 122, page-sentences 292, truth-gate 146, api-contract-check.mjs 388; tests: gloss-words 82, ui-claims 48, page-markup 77.',
 'cleanup': None, 'owed': [], 'previous_round': old,
}
ev.update(cloud)
json.dump(ev, open(f'{WT}/.omega/program/DOCS-API-SWEEP/evidence.json', 'w'), indent=1, ensure_ascii=False)
print('written')
