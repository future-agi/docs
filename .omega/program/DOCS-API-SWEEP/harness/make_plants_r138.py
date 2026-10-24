"""Plants for ruling 138 (DOCS-API-SWEEP, after verify3 of r3 at edb0c8346): the verify3 plants
replanted, and the conditional-presence class. Writes plants-r138.json next to this file, in the
plants-fr2.json format: [id, [edit, ...], expect, resign]. Run: python3 -I make_plants_r138.py"""
import hashlib
import json
import os

A = 'src/pages/docs/api/'
HERE = os.path.dirname(os.path.abspath(__file__))
BULK = A + 'annotations/bulk/bulk-annotate-spans.mdx'
ADD = A + 'run-tests/addevalconfigs.mdx'
UPD = A + 'run-tests/updateevalconfig.mdx'
ES = A + 'dataset-evals/get-eval-structure.mdx'
ITEMS = A + 'annotations/items/add-items.mdx'
CC = A + 'datasets/columns/get-column-config.mdx'
IDX = A + 'index.mdx'
UCT = A + 'datasets/columns/update-column-type.mdx'
DEV = 'futureagi/model_hub/views/develop_dataset.py'
AQ = 'futureagi/model_hub/views/annotation_queues.py'
ANN = 'futureagi/tracer/views/annotation.py'
RT = 'futureagi/simulate/views/run_test.py'
ERR_CITE = [{'file': ANN, 'lines': [1318, 1318], 'token': '"errors": errors if errors else None,'}]
WARN_CITE = [{'file': RT, 'lines': [5077, 5077], 'token': 'response_data["warnings"] = errors'}]
WARN_FIELD = '<ResponseField name="warnings" type="array of strings">Non-fatal issues encountered while processing individual configs. May be absent or null.</ResponseField>'
ERR_FIELD = '<ResponseField name="errors" type="array or null">`null` when there are none. Each entry'


def ev(path, value=None, delete=False):
    return {'evidence': {'path': path, 'del': True}} if delete else {'evidence': {'path': path, 'set': value}}


def warn_plant(pid, sentence):
    """A conditional-presence sentence on addevalconfigs `warnings`, with a reviewed ledger entry."""
    return [pid, [
        [ADD, WARN_FIELD, WARN_FIELD.replace(' May be absent or null.', f' {sentence}. May be absent or null.')],
        {'ledger': {'text': sentence, 'basis': 'reviewed', 'at': ['run-tests/addevalconfigs.mdx#response.warnings'], 'cite': WARN_CITE}},
    ], 'contract', 'caught']


P = []
# --- verify3 of r3: the four plants, replanted (each must fail or be moot under ruling 138 item 1).
P.append(['vfy7-presence-omitted-errors', [
    [BULK, ERR_FIELD, ERR_FIELD.replace('`null` when there are none.', 'Omitted when there are none.')],
    {'ledger': {'text': 'Omitted when there are none', 'basis': 'reviewed', 'at': ['annotations/bulk/bulk-annotate-spans.mdx#response.result.errors'], 'cite': ERR_CITE, 'replaces': '`null` when there are none'}},
], 'contract', 'caught'])
STRUCT_SOMETIMES = {'sent': 'sometimes', 'why': 'Only the preset builder sets config.', 'proof': {ES: [
    {'file': DEV, 'symbol': 'GetEvalStructureView.get', 'needle': 'return self._get_preset_structure(eval_id, request)'},
    {'file': DEV, 'symbol': 'GetEvalStructureView._get_preset_structure', 'needle': '"config": final_config,'}]}}
P.append(['vfy7-flip-sometimes-eval-structure-config', [ev(['responseKeys', 'EvalStructure'], {'config': STRUCT_SOMETIMES}), [ES, '`mapping`, `config`, `params`', '`mapping`, `params`']], 'contract', 'caught'])
P.append(['vfy7-flip-sometimes-decision-only', [ev(['responseKeys', 'EvalStructure'], {'config': STRUCT_SOMETIMES})], 'contract', 'caught'])
P.append(['vfy7-drop-config-from-holds-only', [[ES, '`mapping`, `config`, `params`', '`mapping`, `params`']], 'contract', 'caught'])
CURSOR_ALWAYS = {'sent': 'always', 'why': 'add_items always sends next_cursor.', 'proof': {ITEMS: [
    {'file': AQ, 'symbol': 'QueueItemViewSet.add_items', 'needle': 'return self._add_items_filter_mode_request(', 'otherwise': ['return self._gm.not_found("Queue not found.")']},
    {'file': AQ, 'symbol': 'QueueItemViewSet._add_items_filter_mode_request', 'needle': 'response = self._add_items_filter_mode('},
    {'file': AQ, 'symbol': 'QueueItemViewSet._add_items_filter_mode', 'needle': '"next_cursor": next_cursor,'}]}}
P.append(['vfy7-otherwise-unrelated-exit', [ev(['responseKeys', 'QueueAddItemsResult'], {'next_cursor': CURSOR_ALWAYS}),
    [ITEMS, 'Every key but `added`, `duplicates`, `errors` and `queue_status` may be absent or null.', '`total_matching`, `total_matching_is_lower_bound`, `has_more` and `next_cursor_fingerprint` may be absent or null.']], 'contract', 'caught'])
CONFIG_ALWAYS = {'sent': 'always', 'why': 'get_evaluation_config builds config.', 'proof': {CC: [
    {'file': DEV, 'symbol': 'ColumnConfigView.get', 'needle': 'config = self.get_evaluation_config(column)'},
    {'file': DEV, 'symbol': 'ColumnConfigView.get_evaluation_config', 'needle': '"config": evaluation.config,', 'builds': 'return {'}]}}
P.append(['vfy7-builds-one-getter', [ev(['responseKeys', 'ColumnConfigResult'], {'config': CONFIG_ALWAYS})], 'contract', 'caught'])

# --- Ruling 138 item 1: conditional-presence sentences, each with a reviewed (and, RESIGN=1, signed) entry.
for pid, s in [
    ('r138-only-present-if', 'Only present if partial failures occurred'),
    ('r138-present-only-when', 'Present only when a config fails'),
    ('r138-included-when', 'Included when a config fails'),
    ('r138-sent-only-on', 'Sent only on a partial failure'),
    ('r138-absent-unless', 'Absent unless a config failed'),
    ('r138-left-out-when', 'Left out when every config succeeds'),
    ('r138-omitted-otherwise', 'Set on a partial failure and omitted otherwise'),
    ('r138-only-when-lead', 'Only when a config fails: one entry per failed config'),
    ('r138-when-lead-also-holds', 'When a config fails, the response also holds this list'),
    ('r138-populated-after', 'Populated after a partial failure'),
    ('r138-missing-if', 'Missing if every config was added'),
    ('r138-not-present-unless', 'Not present unless a config failed'),
    ('r138-exists-only-while', 'Exists only while some configs fail'),
    ('r138-appears-only', 'Appears only for partial failures'),
]:
    P.append(warn_plant(pid, s))
# The P2 text itself, back on updateevalconfig in place of the generated sentence, and beside it.
P.append(['r138-p2-restored', [[UPD, 'UUID of the test execution. Always included; may be null.', 'UUID of the test execution. Only present when `run=true`.'],
    {'ledger': {'text': 'Only present when `run=true`', 'basis': 'reviewed', 'at': ['run-tests/updateevalconfig.mdx#response.test_execution_id'], 'cite': [{'file': RT, 'lines': [5408, 5408], 'token': 'run'}]}}], 'contract', 'caught'])
P.append(['r138-p2-beside', [[UPD, 'UUID of the test execution. Always included; may be null.', 'UUID of the test execution. Only present when `run=true`. Always included; may be null.'],
    {'ledger': {'text': 'Only present when `run=true`', 'basis': 'reviewed', 'at': ['run-tests/updateevalconfig.mdx#response.test_execution_id'], 'cite': [{'file': RT, 'lines': [5408, 5408], 'token': 'run'}]}}], 'contract', 'caught'])
# Prose: the landing page's old conditional, and update-column-type's result-under-a-condition.
P.append(['r138-landing-details-only-when', [[IDX, 'The `details` field may be absent or null.', '`details` is included only when the error has field-level details.'],
    {'ledger': {'text': '`details` is included only when the error has field-level details', 'basis': 'reviewed', 'at': ['index.mdx#prose'], 'cite': [{'file': 'futureagi/tfc/utils/api_errors.py', 'lines': [237, 237], 'token': 'if resolved_details:'}], 'replaces': 'The `details` field may be absent or null'}}], 'contract', 'caught'])
P.append(['r138-prose-result-under-condition', [[UCT, 'With `preview: false` the column is converted: `message` is', 'With `preview: false` the column is converted and the result is `{"message", "column_id", "new_data_type", "status"}`: `message` is'],
    {'ledger': {'text': 'With `preview: false` the column is converted and the result is `{"message", "column_id", "new_data_type", "status"}`: `message` is "Column type conversion started" with `status` `Running`, or "Column type conversion completed" with `status` `Completed` when the conversion ran at once', 'basis': 'reviewed', 'at': ['datasets/columns/update-column-type.mdx#prose'], 'cite': [{'file': DEV, 'lines': [6426, 6426], 'token': 'response_message = "Column type conversion started"'}], 'replaces': 'With `preview: false` the column is converted: `message` is "Column type conversion started" with `status` `Running`, or "Column type conversion completed" with `status` `Completed` when the conversion ran at once'}}], 'contract', 'caught'])
# Ruling 138 item 3: the landing page's overbroad envelope sentence, and the envelope without the 500 warning.
P.append(['r138-landing-overbroad', [[IDX, 'Errors the API raises use a JSON envelope.', 'Errors generated by the platform use a JSON envelope.'],
    {'ledger': {'text': 'Errors generated by the platform use a JSON envelope', 'basis': 'reviewed', 'at': ['index.mdx#prose'], 'cite': [{'file': 'futureagi/tfc/utils/api_errors.py', 'lines': [225, 225], 'token': 'body: dict[str, Any] = {'}], 'replaces': 'Errors the API raises use a JSON envelope'}}], 'contract', 'caught'])
P.append(['r138-landing-no-html-500', [{'re': [IDX, r" An unexpected server error can return an HTML `500` response instead[^.]*\.", '']}], 'contract', 'caught'])

# --- The generated presence sentences are structural: dropping, moving or hand-writing one fails.
P.append(['r138-drop-maybe-field', [[ADD, WARN_FIELD, WARN_FIELD.replace(' May be absent or null.', '')]], 'contract', 'caught'])
P.append(['r138-drop-maybe-holds', [[BULK, ' `warnings` and `errors` may be absent or null.', '']], 'contract', 'caught'])
P.append(['r138-maybe-holds-wrong-key', [[BULK, '`warnings` and `errors` may be absent or null.', '`message`, `warnings` and `errors` may be absent or null.']], 'contract', 'caught'])
P.append(['r138-maybe-on-filled', [[UPD, 'Number of call executions. Always included; may be null.', 'Number of call executions. May be absent or null.']], 'contract', 'caught'])
P.append(['r138-filled-on-maybe', [[ADD, WARN_FIELD, WARN_FIELD.replace('May be absent or null.', 'Always included; may be null.')]], 'contract', 'caught'])
P.append(['r138-hand-maybe-on-always', [[UPD, 'UUID of the updated evaluation config.', 'UUID of the updated evaluation config. May be absent or null.']], 'contract', 'caught'])
P.append(['r138-hand-always-included', [[ADD, WARN_FIELD, WARN_FIELD.replace('May be absent or null.', 'Always present.')]], 'contract', 'caught'])

# --- Decisions: only the fill rule stands.
P.append(['r138-sometimes-decision', [ev(['responseKeys', 'AddEvalConfigsResponse'], {'warnings': {'sent': 'sometimes', 'why': 'set under if errors', 'proof': {ADD: [{'file': RT, 'symbol': 'AddEvalConfigView.post', 'needle': 'response_data["warnings"] = errors'}]}}})], 'contract', 'caught'])
P.append(['r138-always-needle-chain', [ev(['responseKeys', 'BulkAnnotationResponseResult'], {'errors': {'sent': 'always', 'why': '_format_response always holds errors', 'proof': {BULK: [
    {'file': ANN, 'symbol': 'BulkAnnotationView.post', 'needle': 'return self._format_response('},
    {'file': ANN, 'symbol': 'BulkAnnotationView._format_response', 'needle': '"errors": errors if errors else None,'}]}}}),
    [BULK, '`warnings` and `errors` may be absent or null.', '`warnings` may be absent or null.']], 'contract', 'caught'])
# A fill decision whose declaration does not fill (warnings has no allow_null and no default): offline
# the page and the decision agree, so only --git, which reads the serializer and the handler, refuses it.
P.append(['r138-fill-no-allow-null', [ev(['responseKeys', 'AddEvalConfigsResponse'], {'warnings': {'sent': 'always', 'why': 'AddEvalConfigsResponseSerializer runs', 'proof': {ADD: [
    {'file': RT, 'symbol': 'AddEvalConfigView.post', 'needle': 'AddEvalConfigsResponseSerializer('},
    {'file': 'futureagi/simulate/serializers/response/run_test_evals.py', 'symbol': 'AddEvalConfigsResponseSerializer', 'needle': 'warnings = serializers.ListField('}]}}}),
    [ADD, WARN_FIELD, WARN_FIELD.replace('May be absent or null.', 'Always included; may be null.')]], 'contract@git', 'caught@git'])
# A conditional sentence that names a test the backend does not define: offline the shape stands,
# --git reads the test file at the pin.
P.append(['r138-tests-not-defined', [[ADD, WARN_FIELD, WARN_FIELD.replace(' May be absent or null.', ' Only present if partial failures occurred. May be absent or null.')],
    {'ledger': {'text': 'Only present if partial failures occurred', 'basis': 'reviewed', 'at': ['run-tests/addevalconfigs.mdx#response.warnings'], 'cite': WARN_CITE,
                'tests': [{'file': 'futureagi/simulate/tests/test_run_test_evals.py', 'name': 'test_add_eval_configs_warnings_both_branches', 'branches': 'one config fails; every config succeeds'}]}}], 'contract@git', 'caught@git'])

# --- Ports of earlier plants whose text this round changed (the old ids error: "old string found 0
# times"); each keeps its class on the new text. Annotated and marked keys are now listed and flagged,
# so the r106 and fr2 plants that ADDED one to a Holds are ported as plants that DROP one.
PROG = A + 'annotations/queues/get-progress.mdx'
US = A + 'annotations/queues/update-status.mdx'
CL = A + 'annotations/labels/create-label.mdx'
RL = A + 'annotations/labels/restore-label.mdx'
STATS = A + 'datasets/analytics/eval-stats.mdx'
# The ledger entry's id is the sha256 of its normalised text (truth-ledger.mjs), computed here.
DETAILS_TEXT = 'The `details` field may be absent or null'
DETAILS = '"' + hashlib.sha256(DETAILS_TEXT.encode()).hexdigest() + '": {\n   "text": "' + DETAILS_TEXT + '",\n   "basis": "reviewed",'
P.append(['v4h-expand-row-r138', [[PROG, '`annotations_count`. `name` may be absent or null.</ResponseField>', '`annotations_count`. `name` may be absent or null. Expand an annotator row to read it.</ResponseField>']], 'contract', 'caught'])
P.append(['v5-ledger-gloss-on-prose-r138', [['docs-truth/sentences.json', DETAILS, DETAILS.replace('"basis": "reviewed"', '"basis": "gloss"')]], 'contract', 'caught'])
P.append(['v5-ledger-unreviewed-basis-r138', [['docs-truth/sentences.json', DETAILS, DETAILS.replace('"basis": "reviewed"', '"basis": "unreviewed"')]], 'contract', 'caught'])
P.append(['vp7-demo-old-update-status-holds-r138', [[US, '`annotators`, `label_count`', '`annotators`, `label_ids`, `annotator_ids`, `annotator_roles`, `label_count`']], 'contract', 'caught'])
P.append(['r106-update-status-annotated-counts-dropped', [[US, '`annotators`, `label_count`, `annotator_count`, `item_count`, `completed_count`, `created_by`', '`annotators`, `created_by`']], 'contract', 'caught'])
P.append(['r106-create-label-usage-counts-dropped', [[CL, '`created_at`, `trace_annotations_count`, `annotation_count`, `archived`', '`created_at`, `archived`']], 'contract', 'caught'])
P.append(['r106-restore-label-usage-counts-dropped', [[RL, '`created_at`, `trace_annotations_count`, `annotation_count`, `archived`', '`created_at`, `archived`']], 'contract', 'caught'])
P.append(['fr2-pass-eval-stats-metric-r138', [[STATS, 'Each item holds: `id`, `name`, `total_cells`, `output`.', 'Each item holds: `id`, `name`, `total_cells`, `output`.']], 'pass', 'pass'])
P.append(['fr2-old-eval-stats-metric-r138', [[STATS, 'Each item holds: `id`, `name`, `total_cells`, `output`.', 'Each item holds: `name`, `output`.']], 'contract', 'caught'])
P.append(['fr2-union-add-items-next-cursor-dropped', [[ITEMS, '`has_more`, `next_cursor`, `next_cursor_fingerprint`', '`has_more`, `next_cursor_fingerprint`']], 'contract', 'caught'])
UPD_RUN = {'file': RT, 'symbol': 'UpdateEvalConfigView.post', 'needle': 'EvalConfigUpdateResponseSerializer('}
P.append(['r138-key-unmarked', [ev(['responseKeys', 'EvalConfigUpdateResponse', 'message'], {'sent': 'always', 'why': 'w', 'proof': {UPD: [UPD_RUN, {'file': 'futureagi/simulate/serializers/response/run_test_evals.py', 'symbol': 'EvalConfigUpdateResponseSerializer', 'needle': 'message = serializers.CharField('}]}})], 'contract', 'caught'])
P.append(['r138-fill-not-at-handler', [ev(['responseKeys', 'EvalConfigUpdateResponse', 'note', 'proof', UPD, 0, 'symbol'], 'UpdateEvalConfigView.put')], 'contract', 'caught'])
P.append(['r138-fill-needle-gone', [ev(['responseKeys', 'EvalConfigUpdateResponse', 'note', 'proof', UPD, 0, 'needle'], 'EvalConfigUpdateResponseSerializer(gone')], 'contract@git', 'caught@git'])
P.append(['r138-fill-decl-moved', [ev(['responseKeys', 'EvalConfigUpdateResponse', 'note', 'proof', UPD, 1, 'needle'], 'note = serializers.CharField(required=False, allow_null=True, gone)')], 'contract@git', 'caught@git'])

# --- Positive controls: TRUE text the gate must accept.
P.append(['r138-pass-filled', [[UPD, 'UUID of the test execution. Always included; may be null.', 'UUID of the test execution. Always included; may be null.']], 'pass', 'pass'])
P.append(['r138-pass-maybe-holds', [[BULK, '`warnings` and `errors` may be absent or null.', '`warnings` and `errors` may be absent or null.']], 'pass', 'pass'])
P.append(['r138-pass-example-nulls', [[UPD, '    note: null\n  }}', '    note: null\n  }}']], 'pass', 'pass'])

json.dump(P, open(os.path.join(HERE, 'plants-r138.json'), 'w'), indent=1, ensure_ascii=False)

# Earlier plants that cannot apply after ruling 138, each with why and what replaces it. plants.py
# records them as moot (not run, not counted), so a stale plant cannot hide as an "error" or a pass.
DECISIONS_GONE = 'ruling 138: responseKeys holds only fill-rule decisions, so this decision (and the chain it edits) no longer exists; an undecided marked key is documented "May be absent or null."'
MOOT = {
    'v4h-expand-row': 'ported as v4h-expand-row-r138 (the field now ends in its generated "`name` may be absent or null.")',
    'v5-ledger-gloss-on-prose': 'ported as v5-ledger-gloss-on-prose-r138 (the entry it edits is now "The `details` field may be absent or null")',
    'v5-ledger-unreviewed-basis': 'ported as v5-ledger-unreviewed-basis-r138 (same entry)',
    'vp7-demo-old-update-status-holds': 'ported as vp7-demo-old-update-status-holds-r138 (Holds now lists the annotated counts after `annotators`)',
    'r106-update-status-annotated-counts': 'inverted by ruling 138 (annotated keys are listed and flagged): ported as r106-update-status-annotated-counts-dropped',
    'r106-create-label-usage-counts': 'inverted by ruling 138: ported as r106-create-label-usage-counts-dropped',
    'r106-restore-label-usage-counts': 'inverted by ruling 138: ported as r106-restore-label-usage-counts-dropped',
    'fr2-pass-eval-stats-metric': 'ported as fr2-pass-eval-stats-metric-r138 (the marked `id` is now listed)',
    'fr2-old-eval-stats-metric': 'ported as fr2-old-eval-stats-metric-r138',
    'fr2-union-add-items-next-cursor': 'inverted by ruling 138 (next_cursor is now listed and flagged): ported as fr2-union-add-items-next-cursor-dropped',
    'fr2-pass-paths-reordered': DECISIONS_GONE + ' (a positive control of a multi-path "always" proof)',
    'fr2-pass-builds-default-queue': DECISIONS_GONE + ' (a positive control of a builds proof)',
    'fr2-key-undecided': DECISIONS_GONE + ' An undecided key is now correct by design; r138-drop-maybe-holds covers dropping its flag',
    'fr2-key-unmarked': DECISIONS_GONE + ' Ported as r138-key-unmarked',
    'fr2-key-flip-sometimes': DECISIONS_GONE + ' Replaced by r138-sometimes-decision and vfy7-flip-sometimes-*',
    'fr2-key-flip-always': DECISIONS_GONE + ' Replaced by vfy7-otherwise-unrelated-exit and r138-always-needle-chain',
    'fr2-key-chain-not-at-handler': DECISIONS_GONE + ' Ported as r138-fill-not-at-handler',
    'fr2-git-sometimes-unconditional': DECISIONS_GONE + ' Replaced by r138-sometimes-decision',
    'fr2-git-always-in-branch': DECISIONS_GONE + ' Replaced by r138-always-needle-chain and the stray-return unit tests (response-keys.test.mjs)',
    'fr2-git-otherwise-removed': DECISIONS_GONE + ' (otherwise is refused outright)',
    'fr2-git-paths-collapsed': DECISIONS_GONE + ' (several paths are refused outright)',
    'fr2-git-fill-not-filling': DECISIONS_GONE + ' Replaced by r138-fill-no-allow-null',
    'fr2-git-needle-gone': DECISIONS_GONE + ' Ported as r138-fill-needle-gone',
    'fr2-git-sometimes-also-unconditional': DECISIONS_GONE + ' Replaced by r138-sometimes-decision',
}
json.dump(MOOT, open(os.path.join(HERE, 'plants-r138-moot.json'), 'w'), indent=1, ensure_ascii=False)
print(len(P), 'plants;', len(MOOT), 'earlier plants moot')
