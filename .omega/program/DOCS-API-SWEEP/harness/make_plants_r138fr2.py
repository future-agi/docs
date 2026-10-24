"""Plants for fix round 2 after ruling 138 (DOCS-API-SWEEP, verify at e487b09c): the verdict's four false sentences
put back as they stood (each with its signed ledger entry), the class around them (hand key lists of an entry or
an object, the form of every key, a count that names another unit), the 28-of-32 presence paraphrases the probe
quoted, the wrong-test citation (vfy9-tests-wrong-test), the refined evidence shapes, and positive controls.
Writes plants-r138fr2.json next to this file, in the plants-fr2.json format: [id, [edit, ...], expect, resign].
Run: python3 -I make_plants_r138fr2.py <worktree>  (reads the ledger as committed at e487b09c from git for the
old entries)"""
import json
import os
import subprocess
import sys

WT = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
A = 'src/pages/docs/api/'
LEDGER = json.load(open(os.path.join(WT, 'docs-truth/sentences.json')))
OLD = json.loads(subprocess.run(['git', '-C', WT, 'show', 'e487b09c:docs-truth/sentences.json'], check=True, capture_output=True, text=True).stdout)


def entry(text, ledger=LEDGER):
    for v in ledger['sentences'].values():
        if v['text'] == text:
            return v
    raise SystemExit(f'no ledger entry {text!r}')


def cites(text, ledger=LEDGER):
    return [{k: c[k] for k in ('file', 'lines', 'token')} for c in entry(text, ledger)['cite']]


def old(text):
    e = entry(text, OLD)
    return {'text': text, 'basis': e['basis'], 'at': e['at'], 'cite': cites(text, OLD)}


def ev(path, value=None, delete=False):
    return {'evidence': {'path': path, 'del': True}} if delete else {'evidence': {'path': path, 'set': value}}


BULK = A + 'annotations/bulk/bulk-annotate-spans.mdx'
BULK_REL = 'src/pages/docs/api/annotations/bulk/bulk-annotate-spans.mdx'
B = 'annotations/bulk/bulk-annotate-spans.mdx#response.result.'
AN = A + 'simulation-analytics/analytics.mdx'
AN_LOC = 'simulation-analytics/analytics.mdx#prose'
XS = A + 'datasets/analytics/explanation-summary.mdx'
XS_LOC = 'datasets/analytics/explanation-summary.mdx#response.result.response'
CLUSTERS = 'The clusters, keyed by evaluation name'
GT = A + 'eval-tasks/get-eval-task.mdx'
GT_LOC = 'eval-tasks/get-eval-task.mdx#response.evals_details'
STORED = 'Stored JSON, `[]` by default'
AI = A + 'annotations/items/add-items.mdx'
GA = A + 'annotations/queues/get-analytics.mdx'
GA_LOC = 'annotations/queues/get-analytics.mdx#response.result.label_distribution'
PER_LABEL = 'Per-label value distribution keyed by label UUID'
GES = A + 'run-tests/getevalsummary.mdx'
TA = 'run-tests/getevalsummary.mdx#response.result.total_avg'
TA_TEXT = "Average of the evaluations' `avg_score`, weighted by their `total_cells`, counting a missing `avg_score` as 0"
ERR_ITEM = ['pages', BULK_REL, 'response', 'shape', 'extra', 'result', 'extra', 'errors', 'array']
NOW = {
    'errors_count': 'Number of error entries; one record can add several',
    'duplicates': 'Number of duplicate items skipped, whether repeated in the request or already in the queue',  # fix round 3
}
OLD_ERRORS = 'Each entry has `record_index`, `span_id`, and an error message field'
OLD_WARNINGS = 'Each entry has `record_index`, `span_id`, `label_id`, `warning`'
NEW_AN = ('A Pass/Fail or score evaluation adds `avg_` and its name in lower case with spaces as underscores, holding its average, or 0 when there is none',
          'That average counts a Pass/Fail result as 100 when `Passed` and 0 when `Failed`, and a score times 100',
          'A choices evaluation whose calls recorded a choice adds its name, written the same way, holding the number of times each choice was chosen, keyed by the choice in lower case (two choices that differ only in case share one key, which holds the count of one of them); one with numeric outputs adds `avg_` and its name, holding their average')
NEW_AN_TEXT = '. '.join(NEW_AN) + '.'
FLAT = 'Flat key-value map of averaged eval scores across all calls'
KEYS_FOLLOW = 'Keys follow the pattern `avg_{eval_name}`'

P = []
# --- Finding 1 (P2): the four false sentences, put back as they stood at e487b09c with their signed entries.
# vfy9-f1-bulk-original: the page and evidence of e487b09c (the refined shape deleted, so errors and warnings are
# free-form again, as the verifier read them): only entry-keys.mjs refuses the two key lists once re-signed.
W_NOW = '`null` when there are none. Each item holds: `record_index`, `span_id`, `label_id`, `warning`. Each of them may be absent or null. May be absent or null.'
E_NOW = '`null` when there are none. Each item holds: `record_index`, `span_id`, `note_index`, `error`, `annotation_error`, `note_error`. Each of them may be absent or null. May be absent or null.'
P.append(['vfy9-f1-bulk-original', [
    ev(['pages', BULK_REL, 'response'], delete=True),
    [BULK, W_NOW, f'`null` when there are none. {OLD_WARNINGS}. May be absent or null.'],
    [BULK, E_NOW, f'`null` when there are none. {OLD_ERRORS}. May be absent or null.'],
    {'ledger': old(OLD_WARNINGS)}, {'ledger': old(OLD_ERRORS)}], 'contract', 'caught'])
P.append(['vfy9-f1-errors-count-records', [
    [BULK, f'{NOW["errors_count"]}.', 'Number of records that failed.'],
    {'ledger': {**old('Number of records that failed'), 'replaces': NOW['errors_count']}}], 'contract', 'caught'])
P.append(['vfy9-f1-analytics-original', [
    [AN, NEW_AN_TEXT, f'{FLAT}. {KEYS_FOLLOW}.'],
    {'ledger': {**old(FLAT), 'replaces': list(NEW_AN)}}, {'ledger': old(KEYS_FOLLOW)}], 'contract', 'caught'])
# "Flat key-value map ..." alone names no key: no check reads a value's shape claim; the review holds it.
P.append(['vfy9-f1-analytics-flat-alone', [
    [AN, NEW_AN_TEXT, f'{FLAT}.'],
    {'ledger': {**old(FLAT), 'replaces': list(NEW_AN)}}], 'gap', 'gap'])

# --- The class on fields whose children the page does not declare (free-form): key lists by hand.
for pid, text in [
    ('r138fr2-keys-each-cluster-carries', 'The clusters, keyed by evaluation name; each cluster carries `eval_config_id`, `eval_template_id` and `eval_name`'),
    ('r138fr2-keys-every-entry-holds', 'Every entry holds `eval_config_id` and `eval_name`'),
    ('r138fr2-keys-object-with', 'Cluster map with `eval_config_id` and `eval_name`'),
    ('r138fr2-keys-all-contain', 'All clusters contain the keys `eval_config_id` and `eval_name`'),
    ('r138fr2-keys-plural-carry', 'The clusters, keyed by evaluation name; clusters carry `eval_config_id` and `eval_name`'),
    ('r138fr2-keys-on-every', '`eval_config_id` and `eval_name` are set on every cluster'),
]:
    # Fix round 3 after ruling 138: the field's second sentence (its empty forms) follows; the plant swaps the first.
    P.append([pid, [[XS, f'{CLUSTERS}. `[]`', f'{text}. `[]`'],
                    {'ledger': {'text': text, 'basis': 'reviewed', 'at': [XS_LOC], 'cite': cites(CLUSTERS), 'replaces': CLUSTERS}}], 'contract', 'caught'])
for pid, text in [
    ('r138fr2-keys-including', 'Expanded details for each attached eval config, including `id` and `name`'),
    ('r138fr2-keys-each-with-its', 'The attached eval configs, each with its `id` and `name`'),
    ('r138fr2-keys-each-has-one', 'Each entry has `id`'),
    ('r138fr2-keys-lead-verb', 'Contains `id` and `name`'),
]:
    P.append([pid, [[GT, f'{STORED}.</ResponseField>', f'{text}.</ResponseField>'],
                    {'ledger': {'text': text, 'basis': 'reviewed', 'at': [GT_LOC], 'cite': cites(STORED), 'replaces': STORED}}], 'contract', 'caught'])
P.append(['r138fr2-keys-form-prose', [[AN, NEW_AN_TEXT, f'{NEW_AN_TEXT} Field names use the form `avg_<name>`.'],
          {'ledger': {'text': 'Field names use the form `avg_<name>`', 'basis': 'reviewed', 'at': [AN_LOC], 'cite': cites(NEW_AN[0])}}], 'contract', 'caught'])
P.append(['r138fr2-keys-each-entry-prose', [[AN, NEW_AN_TEXT, f'{NEW_AN_TEXT} Each entry has `avg_score` and `name`.'],
          {'ledger': {'text': 'Each entry has `avg_score` and `name`', 'basis': 'reviewed', 'at': [AN_LOC], 'cite': cites(NEW_AN[0])}}], 'contract', 'caught'])
# The value-shape sweep's live instance (listscenarios dataset_column_config): an object's keys in braces.
LS = A + 'scenarios/listscenarios.mdx'
LS_LOC = 'scenarios/listscenarios.mdx#response.results.dataset_column_config'
P.append(['r138fr2-keys-brace', [[LS, 'Keyed by column ID; `[]` when the scenario has no dataset.', 'Map of column ID → `{name, type}`.'],
          {'ledger': {'text': 'Map of column ID → `{name, type}`', 'basis': 'reviewed', 'at': [LS_LOC], 'cite': cites('Keyed by column ID'), 'replaces': ['Keyed by column ID', '`[]` when the scenario has no dataset']}}], 'contract', 'caught'])
# The code-example names come from fields, prose code spans, JSON blocks and the response example only: a
# frontmatter key (`title:`) documents nothing.
P.append(['r138fr2-example-frontmatter-key', [[AN, 'eval_averages = data["eval_averages"]', 'eval_averages = data["title"]']], 'contract', 'caught'])
# A count that names another unit than the len() its citation counts.
P.append(['r138fr2-count-items-skipped', [[AI, f'{NOW["duplicates"]}.', 'Number of items skipped because they were already in the queue.'],
          {'ledger': {'text': 'Number of items skipped because they were already in the queue', 'basis': 'reviewed', 'at': ['annotations/items/add-items.mdx#response.result.duplicates'], 'cite': cites(NOW['duplicates']), 'replaces': NOW['duplicates']}}], 'contract', 'caught'])
P.append(['r138fr2-count-spans-failed', [[BULK, f'{NOW["errors_count"]}.', 'Total number of spans that failed.'],
          {'ledger': {'text': 'Total number of spans that failed', 'basis': 'reviewed', 'at': [B + 'errors_count'], 'cite': cites(NOW['errors_count']), 'replaces': NOW['errors_count']}}], 'contract', 'caught'])
# The count rule is lexical and reads only citations that count: cited to a line without len(), the old
# sentence passes (held by the review).
P.append(['r138fr2-count-cite-swapped', [[BULK, f'{NOW["errors_count"]}.', 'Number of records that failed.'],
          {'ledger': {'text': 'Number of records that failed', 'basis': 'reviewed', 'at': [B + 'errors_count'], 'cite': cites('`null` when there are none'), 'replaces': NOW['errors_count']}}], 'gap', 'gap'])
# A gloss beside a generated Holds that only names the object again is still refused ("keyed by" dropped).
P.append(['r138fr2-wrapper-bare-gloss', [[GA, f'{PER_LABEL}. Each value holds', 'Per-label value distribution. Each value holds'],
          {'ledger': {'text': 'Per-label value distribution', 'basis': 'reviewed', 'at': [GA_LOC], 'cite': cites(PER_LABEL), 'replaces': PER_LABEL}}], 'contract', 'caught'])

# vfy7-presence-omitted-errors (ruling 138 round), ported: the key list it edited is generated now.
P.append(['vfy7-presence-omitted-errors-r138fr2', [[BULK, '<ResponseField name="errors" type="array or null">`null` when there are none. Each item', '<ResponseField name="errors" type="array or null">Omitted when there are none. Each item'],
          {'ledger': {'text': 'Omitted when there are none', 'basis': 'reviewed', 'at': [B + 'errors'], 'cite': cites('`null` when there are none'), 'replaces': '`null` when there are none'}}], 'contract', 'caught'])

# --- Finding 2 (P3): the probe's quoted paraphrases, each beside total_avg's sentence (or in the prose).
for pid, text in [
    ('vfy9-p-score-alone', 'Set for score templates alone'), ('vfy9-p-null-unless', 'Null unless the template is a score template'),
    ('vfy9-p-lack-it', 'Pass/Fail templates lack it'), ('vfy9-p-omit-it', 'The weighted average; Pass/Fail templates omit it'),
    ('vfy9-p-only-score-send', 'Only score templates send this'), ('vfy9-p-absent-from', 'Absent from Pass/Fail summaries'),
]:
    P.append([pid, [[GES, f'{TA_TEXT}. May be absent or null.', f'{TA_TEXT}. {text}. May be absent or null.'],
                    {'ledger': {'text': text, 'basis': 'reviewed', 'at': [TA], 'cite': cites(TA_TEXT)}}], 'contract', 'caught'])
# getevalsummary has no prose: the two prose forms stand in the analytics page's prose.
for pid, text in [('vfy9-p-prose-lack', 'Pass/Fail templates lack `total_avg`'), ('vfy9-p-prose-alone', '`total_avg` is set for score templates alone')]:
    P.append([pid, [[AN, NEW_AN_TEXT, f'{NEW_AN_TEXT} {text}.'],
                    {'ledger': {'text': text, 'basis': 'reviewed', 'at': [AN_LOC], 'cite': cites(NEW_AN[0])}}], 'contract', 'caught'])

# --- Finding 3 (P3): vfy9-tests-wrong-test recreated: the summary=false sentence cites an existing test that
# asserts the system summary, not the two keys (the body check runs under --git).
SAME = 'Same response but without `eval_explanation_summary` and `eval_explanation_summary_status` fields'
same = entry(SAME)
wrong = [{**same['tests'][0], 'name': 'test_execution_id_system_summary_populated'}]
P.append(['vfy9-tests-wrong-test', [{'ledger': {'text': SAME, 'basis': 'reviewed', 'at': same['at'], 'cite': cites(SAME), 'replaces': SAME, 'tests': wrong}}], 'contract@git', 'caught@git'])

# --- The refined evidence shapes (evidence-presence.mjs, response-holds.mjs evidenceChildProblems).
P.append(['r138fr2-ev-inner-key-unquoted', [ev(ERR_ITEM + ['object', 'retry_after'], 'integer'), ev(ERR_ITEM + ['maybe'], ['record_index', 'span_id', 'note_index', 'error', 'annotation_error', 'note_error', 'retry_after'])], 'contract', 'caught'])
P.append(['r138fr2-ev-extra-undeclared', [ev(['pages', BULK_REL, 'response', 'shape', 'extra', 'result', 'extra', 'invented_total'], 'integer')], 'contract', 'caught'])
P.append(['r138fr2-ev-maybe-dropped', [ev(ERR_ITEM + ['maybe'], [])], 'contract', 'caught'])

# --- Positive controls: true text the gates must accept (signed, as a reviewer would).
P.append(['r138fr2-pass-count-in-span', [[BULK, f'{NOW["errors_count"]}.', 'Count of the entries in `errors`.'],
          {'ledger': {'text': 'Count of the entries in `errors`', 'basis': 'reviewed', 'at': [B + 'errors_count'], 'cite': cites(NOW['errors_count']), 'replaces': NOW['errors_count']}}], 'pass', 'pass'])
P.append(['r138fr2-pass-keyed-by', [[GA, f'{PER_LABEL}. Each value holds', 'Keyed by label UUID. Each value holds'],
          {'ledger': {'text': 'Keyed by label UUID', 'basis': 'reviewed', 'at': [GA_LOC], 'cite': cites(PER_LABEL), 'replaces': PER_LABEL}}], 'pass', 'pass'])
# (The first draft of this control extended total_avg's sentence, which already says "counting a missing
# `avg_score` as 0": "missing" with "when" is the response rule's presence-and-condition pair, so it was
# refused; that rule predates this round. The control now extends total_pass_rate.)
TPR = "Percentage of the template's results that passed across its evaluations, 0 to 100"
TPR_LOC = 'run-tests/getevalsummary.mdx#response.result.total_pass_rate'
P.append(['r138fr2-pass-value-zero-case', [[GES, f'{TPR}. May be absent or null.', f'{TPR}, or 0 when they have no cells. May be absent or null.'],
          {'ledger': {'text': f'{TPR}, or 0 when they have no cells', 'basis': 'reviewed', 'at': [TPR_LOC], 'cite': [c for c in cites(TPR) if True], 'replaces': TPR}}], 'pass', 'pass'])
P.append(['r138fr2-pass-object-keys-prose', [[AN, NEW_AN_TEXT, f'{NEW_AN_TEXT} The `system_summary` field is an object with `total_calls` and `failed_calls`.'],
          {'ledger': {'text': 'The `system_summary` field is an object with `total_calls` and `failed_calls`', 'basis': 'reviewed', 'at': [AN_LOC], 'cite': cites(NEW_AN[0])}}], 'pass', 'pass'])

json.dump(P, open(os.path.join(HERE, 'plants-r138fr2.json'), 'w'), indent=1, ensure_ascii=False)
print(f'{len(P)} plants')
