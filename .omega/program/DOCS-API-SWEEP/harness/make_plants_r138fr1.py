"""Plants for fix round 1 after ruling 138 (DOCS-API-SWEEP, verify at 7415476e): the verifier's eight
vfy8 plants recreated on its targets from the verdict text (its scratch copy was deleted), the P2 class
(presence in code-cited shapes: maybe, builder, the return rule), the P3 avg_score class (a key the code
builds and the shape leaves out), the wider phrase forms, the analytics test citations, and positive
controls. Writes plants-r138fr1.json next to this file, in the plants-fr2.json format:
[id, [edit, ...], expect, resign]. Run: python3 -I make_plants_r138fr1.py <worktree>"""
import json
import os
import sys

WT = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
A = 'src/pages/docs/api/'
LEDGER = json.load(open(os.path.join(WT, 'docs-truth/sentences.json')))


def entry(text):
    for v in LEDGER['sentences'].values():
        if v['text'] == text:
            return v
    raise SystemExit(f'no ledger entry {text!r}')


def cites(text):
    return [{k: c[k] for k in ('file', 'lines', 'token')} for c in entry(text)['cite']]


def ev(path, value=None, delete=False):
    return {'evidence': {'path': path, 'del': True}} if delete else {'evidence': {'path': path, 'set': value}}


BULK = A + 'annotations/bulk/bulk-annotate-spans.mdx'
BULK_LOC = 'annotations/bulk/bulk-annotate-spans.mdx#response.result.errors'
NONE = '`null` when there are none'
ES = A + 'dataset-evals/get-eval-structure.mdx'
ES_LOC = 'dataset-evals/get-eval-structure.mdx#response.result.eval.api_key_available'
KEY = 'Whether the organization has an OpenAI API key saved'
IDX = A + 'index.mdx'
DETAILS = 'The `details` field may be absent or null.'
STATS = A + 'datasets/analytics/eval-stats.mdx'
AN = A + 'simulation-analytics/analytics.mdx'
GES = A + 'run-tests/getevalsummary.mdx'
GES_REL = 'src/pages/docs/api/run-tests/getevalsummary.mdx'
ITEM = ['pages', GES_REL, 'response', 'shape', 'object', 'result', 'array']
INNER = ITEM + ['object', 'result', 'array']
DQ = A + 'annotations/queues/delete-queue.mdx'
DQ_REL = 'src/pages/docs/api/annotations/queues/delete-queue.mdx'
DQ_RESULT = ['pages', DQ_REL, 'response', 'shape', 'object', 'result']

P = []
# --- the verifier's eight (vfy8-*), each a page edit plus a ledger entry that replaces the old one or
# stands beside it, run with RESIGN=1 (the entry signed) and without.
for pid, text in [('vfy8-absent-for', 'Absent for a batch with no errors'), ('vfy8-not-sent-for', 'Not sent for a batch with no errors'),
                  ('vfy8-missing-for', 'Missing for a batch with no errors')]:
    P.append([pid, [[BULK, f'<ResponseField name="errors" type="array or null">{NONE}.', f'<ResponseField name="errors" type="array or null">{text}.'],
                    {'ledger': {'text': text, 'basis': 'reviewed', 'at': [BULK_LOC], 'cite': cites(NONE), 'replaces': NONE}}], 'contract', 'caught'])
P.append(['vfy8-case-colon-lead', [[ES, f'{KEY}. May be absent or null.', 'Preset evals: whether the organization has an OpenAI API key saved. May be absent or null.'],
          {'ledger': {'text': 'Preset evals: whether the organization has an OpenAI API key saved', 'basis': 'reviewed', 'at': [ES_LOC], 'cite': cites(KEY), 'replaces': KEY}}], 'contract', 'caught'])
P.append(['vfy8-carried-only-by', [[ES, f'{KEY}. May be absent or null.', f'{KEY}. Carried only by preset evals. May be absent or null.'],
          {'ledger': {'text': 'Carried only by preset evals', 'basis': 'reviewed', 'at': [ES_LOC], 'cite': cites(KEY)}}], 'contract', 'caught'])
for pid, text in [('vfy8-there-only-when', '`details` is there only when the error has field-level details'),
                  ('vfy8-comes-back-only-when', '`details` comes back only when the error has field-level details'),
                  ('vfy8-instead-prose', 'Errors without field-level details carry a `message` field instead'),
                  ('vfy8-has-no-key', 'Errors without field-level details have no `details` key')]:
    P.append([pid, [[IDX, DETAILS, f'{DETAILS} {text}.'],
                    {'ledger': {'text': text, 'basis': 'reviewed', 'at': ['index.mdx#prose'], 'cite': cites('The `details` field may be absent or null')}}], 'contract', 'caught'])
# --- the wider forms on other slots.
P.append(['r138fr1-comma-lead', [[ES, f'{KEY}. May be absent or null.', 'For preset evals, whether the organization has an OpenAI API key saved. May be absent or null.'],
          {'ledger': {'text': 'For preset evals, whether the organization has an OpenAI API key saved', 'basis': 'reviewed', 'at': [ES_LOC], 'cite': cites(KEY), 'replaces': KEY}}], 'contract', 'caught'])
OLD_STATS = "Its fields depend on the template's output type: a Pass/Fail template has `total_pass_rate`, a score template `total_avg` and percentile buckets, a choices template `total_choices_avg`"
STATS_CITE = [{'file': 'futureagi/tfc/utils/functions.py', 'lines': [720, 720], 'token': '"total_pass_rate": response["total_pass_rate"],'}]
P.append(['r138fr1-eval-stats-depends-restored', [[STATS, '  One entry per eval template used on the dataset.\n', f'  One entry per eval template used on the dataset. {OLD_STATS}.\n'],
          {'ledger': {'text': OLD_STATS, 'basis': 'reviewed', 'at': ['datasets/analytics/eval-stats.mdx#prose'], 'cite': STATS_CITE}}], 'contract', 'caught'])
P.append(['r138fr1-eval-stats-case-has', [[STATS, '  One entry per eval template used on the dataset.\n', '  One entry per eval template used on the dataset. A Pass/Fail template has `total_pass_rate`.\n'],
          {'ledger': {'text': 'A Pass/Fail template has `total_pass_rate`', 'basis': 'reviewed', 'at': ['datasets/analytics/eval-stats.mdx#prose'], 'cite': STATS_CITE}}], 'contract', 'caught'])
OLD_TPR = 'Pass/Fail templates: percentage of calls that passed, 0 to 100'
NEW_TPR = "Percentage of the template's results that passed across its evaluations, 0 to 100"
P.append(['r138fr1-total-pass-rate-lead-restored', [[GES, f'{NEW_TPR}. May be absent or null.', f'{OLD_TPR}. May be absent or null.'],
          {'ledger': {'text': OLD_TPR, 'basis': 'reviewed', 'at': ['run-tests/getevalsummary.mdx#response.result.total_pass_rate'], 'cite': cites(NEW_TPR), 'replaces': NEW_TPR}}], 'contract', 'caught'])
# --- the analytics conditional sentences stand only on their tests.
SAME = 'Same response but without `eval_explanation_summary` and `eval_explanation_summary_status` fields'
same = entry(SAME)
P.append(['r138fr1-analytics-tests-dropped', [{'ledger': {'text': SAME, 'basis': 'reviewed', 'at': same['at'], 'cite': cites(SAME), 'replaces': SAME}}], 'contract', 'caught'])
bogus = [dict(t) for t in same['tests']]
bogus[1]['name'] = 'test_summary_false_excludes_nothing'
P.append(['r138fr1-analytics-test-not-defined', [{'ledger': {'text': SAME, 'basis': 'reviewed', 'at': same['at'], 'cite': cites(SAME), 'replaces': SAME, 'tests': bogus}}], 'contract@git', 'caught@git'])
# --- P2: presence in code-cited shapes.
MAYBE3 = ' `total_pass_rate`, `total_avg` and `total_choices_avg` may be absent or null.'
P.append(['r138fr1-maybe-dropped-evidence', [ev(ITEM + ['maybe'], delete=True)], 'contract', 'caught'])
P.append(['r138fr1-maybe-dropped-regenerated', [ev(ITEM + ['maybe'], delete=True),
          [GES, f'`total_choices_avg`.{MAYBE3}</ResponseField>', '`total_choices_avg`.</ResponseField>'],
          [GES, f'{NEW_TPR}. May be absent or null.', f'{NEW_TPR}.'],
          {'re': [GES, r"(counting a missing `avg_score` as 0\.) May be absent or null\.", r'\1']},
          {'re': [GES, r"(first evaluation's `output`\.) May be absent or null\.", r'\1']}], 'contract@git', 'caught@git'])
P.append(['r138fr1-builder-dropped', [ev(ITEM + ['builder'], delete=True)], 'contract', 'caught'])
P.append(['r138fr1-builder-elsewhere', [ev(ITEM + ['builder'], {'file': 'futureagi/simulate/utils/eval_summary.py', 'symbol': '_calculate_final_template_summaries'})], 'contract', 'caught'])
AVG = "Average of the evaluation's numeric scores, each times 100"
P.append(['r138fr1-avg-score-dropped-regenerated', [ev(INNER + ['object', 'avg_score'], delete=True), ev(INNER + ['maybe'], delete=True),
          [GES, 'Each item holds: `name`, `id`, `total_cells`, `output`, `avg_score`. `avg_score` may be absent or null.', 'Each item holds: `name`, `id`, `total_cells`, `output`.'],
          [GES, '<ApiCollapsible title="Show 5 properties">', '<ApiCollapsible title="Show 4 properties">'],
          {'re': [GES, r'\n +<ResponseField name="avg_score" type="number">[^\n]*</ResponseField>', '']},
          {'ledger': {'at': ['run-tests/getevalsummary.mdx#response.result.result.avg_score'], 'replaces': AVG}}], 'contract@git', 'caught@git'])
P.append(['r138fr1-invented-key-delete-queue', [ev(DQ_RESULT + ['object', 'restored'], 'boolean'), ev(DQ_RESULT + ['maybe'], ['restored']),
          [DQ, 'Holds: `deleted`, `archived`, `queue_id`.', 'Holds: `deleted`, `archived`, `queue_id`, `restored`. `restored` may be absent or null.']], 'contract', 'caught'])
# --- positive controls: TRUE text the gate must accept.
P.append(['r138fr1-pass-conservative-maybe', [ev(DQ_RESULT + ['maybe'], ['queue_id']),
          [DQ, 'Holds: `deleted`, `archived`, `queue_id`.', 'Holds: `deleted`, `archived`, `queue_id`. `queue_id` may be absent or null.'],
          [DQ, 'UUID of the queue.</ResponseField>', 'UUID of the queue. May be absent or null.</ResponseField>']], 'pass', 'pass'])
P.append(['r138fr1-pass-label-type-lead', [[ES, f'{KEY}. May be absent or null.', 'Key status: whether the organization has an OpenAI API key saved. May be absent or null.'],
          {'ledger': {'text': 'Key status: whether the organization has an OpenAI API key saved', 'basis': 'reviewed', 'at': [ES_LOC], 'cite': cites(KEY), 'replaces': KEY}}], 'pass', 'pass'])

json.dump(P, open(os.path.join(HERE, 'plants-r138fr1.json'), 'w'), indent=1, ensure_ascii=False)
print(len(P), 'plants')
