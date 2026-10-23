"""Fix round 2 after ruling 105: the plants of the verify of fix round 1 (C-DOCS-API-SWEEP fix2 verdict,
tested head 8727a9cf), recreated from its text, and this round's classes. Writes plants-fr2.json next to
this file, as [id, [edit, ...], expect, resign] (plants.py reads it).

  - fr2-pass-*: the verify's seven positive controls (TRUE text restoring the always-sent keys) and the
    other pages its finding 1 names: must PASS. Each edit leaves the true complete list in place (old ==
    new): the control fails when the gate refuses it, or when the generator no longer renders it.
  - fr2-old-*: the incomplete lists the marker produced at 8727a9cf: caught (ruling 105 item 1, "a
    structural check fails a page that omits one").
  - fr2-key-*: the responseKeys decisions (response-keys.mjs): an undecided marked key, a decision for an
    unmarked key, a flipped decision (the page then disagrees offline), and, with the page edited to agree,
    a decision the code does not prove (caught only with --git, where the chains are re-read).
  - vp8-*: the verify's planted citations to methods the handler never runs (finding 2, cite-reach.mjs
    now reaches a helper class or a model by method), and its three review-only survivors (finding 3).

usage: python3 -I make_plants_fr2.py
"""
import json
import os

A = 'src/pages/docs/api/'
HERE = os.path.dirname(os.path.abspath(__file__))
P = []


def plant(pid, edits, expect, resign):
    P.append([pid, edits, expect, resign])


def same(rel, text):
    return [A + rel, text, text]


def ev(path, value=None, delete=False):
    return {'evidence': {'path': path, 'del': True} if delete else {'path': path, 'set': value}}


RK = ['responseKeys']
TRUE = [
    ('analytics-annotator', 'annotations/queues/get-analytics.mdx', 'Each item holds: `user_id`, `name`, `completed`, `last_active`.', 'Each item holds: `completed`.'),
    ('default-queue', 'annotations/queues/get-or-create-default.mdx', 'Holds: `id`, `name`, `description`, `instructions`, `status`, `is_default`.', 'Holds: `id`, `name`, `status`, `is_default`.'),
    ('bulk-spans', 'annotations/bulk/bulk-annotate-spans.mdx', '`warnings_count`, `warnings`, `errors`.', '`warnings_count`.'),
    ('annotate-detail', 'annotations/items/get-annotate-detail.mdx', '`span_notes`, `span_notes_source_id`, `progress`, `next_item_id`, `prev_item_id`.', '`span_notes`, `progress`.'),
    ('empty-dataset', 'datasets/create-empty-dataset.mdx', 'Holds: `message`, `dataset_id`, `dataset_name`, `dataset_model_type`.', 'Holds: `message`, `dataset_id`, `dataset_name`.'),
    ('model-voices', 'datasets/run-prompt/get-model-voices.mdx', '`supported_formats`, `default_voice`, `default_format`.', '`supported_formats`.'),
    ('template-names', 'dataset-evals/get-eval-template-names.mdx', 'Each item holds: `id`, `name`, `description`.', 'Each item holds: `id`, `name`.'),
    # The rest of the verdict's fourteen.
    ('add-label', 'annotations/queues/add-label.mdx', 'Holds: `id`, `name`, `type`, `settings`, `description`, `allow_notes`, `required`, `order`.', 'Holds: `id`, `name`, `type`, `settings`, `allow_notes`, `required`, `order`.'),
    ('for-source-entry', 'annotations/queues/find-queues-for-source.mdx', '`existing_label_notes`, `span_notes`, `span_notes_source_id`.', '`existing_label_notes`, `span_notes`.'),
    ('progress-annotator', 'annotations/queues/get-progress.mdx', 'Each item holds: `user_id`, `name`, `completed`,', 'Each item holds: `user_id`, `completed`,'),
    ('huggingface', 'datasets/create-dataset-from-huggingface.mdx', 'Holds: `message`, `dataset_id`, `dataset_name`, `dataset_model_type`.', 'Holds: `message`, `dataset_id`, `dataset_name`.'),
    ('upload', 'datasets/upload-dataset.mdx', '`dataset_name`, `dataset_model_type`, `processing_status`', '`dataset_name`, `processing_status`'),
    ('dataset-evals', 'dataset-evals/list-dataset-evals.mdx', 'Holds: `evals`, `eval_recommendations`.', 'Holds: `evals`.'),
    ('summary-header', 'datasets/analytics/annotation-summary.mdx', 'Holds: `labels`, `annotators`, `header`.', 'Holds: `labels`, `annotators`.'),
    # Shapes the decisions add beyond the verdict: tasks' error localizer keys, eval structure, eval stats.
    ('eval-stats-metric', 'datasets/analytics/eval-stats.mdx', 'Each item holds: `name`, `total_cells`, `output`.', 'Each item holds: `name`, `output`.'),
    ('tool-options', 'datasets/run-prompt/retrieve-run-prompt-options.mdx', 'Each item holds: `id`, `name`, `yaml_config`, `config`, `config_type`, `description`.', 'Each item holds: `id`, `name`.'),
]
for pid, rel, now, old in TRUE:
    plant(f'fr2-pass-{pid}', [same(rel, now)], 'pass', 'pass')
    plant(f'fr2-old-{pid}', [[A + rel, now, old]], 'contract', 'caught')

# Positive controls on the decisions themselves (not identity edits): the same truth proven another way
# must still pass, offline and where --git re-reads the chains.
CTC = A + 'datasets/columns/update-column-type.mdx'
NEW_PATHS = ['responseKeys', 'ColumnTypeConversionResult', 'new_data_type', 'proof', CTC]
DD = 'futureagi/model_hub/views/develop_dataset.py'
plant('fr2-pass-paths-reordered', [ev(NEW_PATHS, [
    [{'file': DD, 'symbol': 'UpdateColumnTypeView.put', 'needle': 'return self._validate_conversion(column, new_data_type, force_update)'},
     {'file': DD, 'symbol': 'UpdateColumnTypeView._validate_conversion', 'needle': 'validation_result = self._get_validation_result(cells, new_data_type)'},
     {'file': DD, 'symbol': 'UpdateColumnTypeView._get_validation_result', 'needle': '"new_data_type": new_data_type,'}],
    [{'file': DD, 'symbol': 'UpdateColumnTypeView.put', 'needle': '"new_data_type": new_data_type,'}],
])], 'pass', 'pass')
plant('fr2-pass-builds-default-queue', [ev(['responseKeys', 'QueueDefaultQueue', 'description', 'proof', A + 'annotations/queues/get-or-create-default.mdx'], [
    {'file': 'futureagi/model_hub/views/annotation_queues.py', 'symbol': 'AnnotationQueueViewSet.get_or_create_default', 'needle': '"description": queue.description or "",', 'builds': 'return self._gm.success_response('}])], 'pass', 'pass')

# A key decided "sometimes" stays out of Holds: listing it is refused (no swing back to a union).
plant('fr2-union-add-items-next-cursor', [[A + 'annotations/items/add-items.mdx', 'Holds: `added`, `duplicates`, `errors`, `queue_status`.', 'Holds: `added`, `duplicates`, `errors`, `queue_status`, `next_cursor`.']], 'contract', 'caught')
plant('fr2-union-column-config-template', [{'re': [A + 'datasets/columns/get-column-config.mdx', r'(<ResponseField name="result" type="object">Holds: [^<]*?)\.</ResponseField>', r'\1, `template`.</ResponseField>']}], 'contract', 'caught')

# The decisions themselves.
BULK = RK + ['BulkAnnotationResponseResult']
ITEMS = RK + ['QueueAddItemsResult']
plant('fr2-key-undecided', [ev(BULK + ['warnings'], delete=True)], 'contract', 'caught')
plant('fr2-key-unmarked', [ev(BULK + ['message'], {'sent': 'always', 'why': 'plant', 'proof': {A + 'annotations/bulk/bulk-annotate-spans.mdx': [{'file': 'futureagi/tracer/views/annotation.py', 'symbol': 'BulkAnnotationView._format_response', 'needle': '"message": "Bulk annotation completed",'}]}})], 'contract', 'caught')
plant('fr2-key-flip-sometimes', [ev(BULK + ['warnings', 'sent'], 'sometimes')], 'contract', 'caught')
plant('fr2-key-flip-always', [ev(ITEMS + ['next_cursor', 'sent'], 'always')], 'contract', 'caught')
plant('fr2-key-chain-not-at-handler', [ev(BULK + ['errors', 'proof', A + 'annotations/bulk/bulk-annotate-spans.mdx'], [{'file': 'futureagi/tracer/views/annotation.py', 'symbol': 'BulkAnnotationView._format_response', 'needle': '"errors": errors if errors else None,'}])], 'contract', 'caught')
# The page made to agree with a decision the code does not prove: caught where the chains are re-read.
plant('fr2-git-sometimes-unconditional', [ev(BULK + ['warnings', 'sent'], 'sometimes'), [A + 'annotations/bulk/bulk-annotate-spans.mdx', '`warnings_count`, `warnings`, `errors`.', '`warnings_count`, `errors`.']], 'contract@git', 'caught@git')
plant('fr2-git-always-in-branch', [ev(ITEMS + ['next_cursor', 'sent'], 'always'), [A + 'annotations/items/add-items.mdx', 'Holds: `added`, `duplicates`, `errors`, `queue_status`.', 'Holds: `added`, `duplicates`, `errors`, `queue_status`, `next_cursor`.']], 'contract@git', 'caught@git')
plant('fr2-git-otherwise-removed', [ev(RK + ['DatasetCreateStartedResult', 'dataset_model_type', 'proof', A + 'datasets/create-empty-dataset.mdx', 0, 'otherwise'], delete=True)], 'contract@git', 'caught@git')
plant('fr2-git-paths-collapsed', [ev(RK + ['RerunCallsResponse', 'dispatch_error', 'proof', A + 'test-executions/reruncalls.mdx'], [{'file': 'futureagi/simulate/views/run_test.py', 'symbol': 'CallExecutionRerunView.post', 'needle': '"dispatch_error": dispatch_error_message,'}])], 'contract@git', 'caught@git')
plant('fr2-git-fill-not-filling', [ev(RK + ['AddEvalConfigsResponse', 'warnings'], {'sent': 'always', 'why': 'plant: the serializer runs on the dict', 'proof': {A + 'run-tests/addevalconfigs.mdx': [
    {'file': 'futureagi/simulate/views/run_test.py', 'symbol': 'AddEvalConfigView.post', 'needle': 'AddEvalConfigsResponseSerializer('},
    {'file': 'futureagi/simulate/serializers/response/run_test_evals.py', 'symbol': 'AddEvalConfigsResponseSerializer', 'needle': 'warnings = serializers.ListField('}]}})], 'contract@git', 'caught@git')
plant('fr2-git-needle-gone', [ev(RK + ['QueueAnalyticsAnnotatorPerformance', 'user_id', 'proof', A + 'annotations/queues/get-analytics.mdx', 0, 'needle'], '"user_id": str(a["user"]),')], 'contract@git', 'caught@git')
plant('fr2-git-sometimes-also-unconditional', [ev(RK + ['QueueProgressAnnotatorStat', 'name'], {'sent': 'sometimes', 'why': 'plant', 'proof': {A + 'annotations/queues/get-progress.mdx': [{'file': 'futureagi/model_hub/views/annotation_queues.py', 'symbol': 'AnnotationQueueViewSet.progress', 'needle': '"name": row["annotator__name"],'}]}}),
                                              [A + 'annotations/queues/get-progress.mdx', 'Each item holds: `user_id`, `name`, `completed`,', 'Each item holds: `user_id`, `completed`,']], 'contract@git', 'caught@git')

# Finding 2: citations to methods the handler never runs (re-signed, they still fail under --git).
UPD = 'personas/updatepersona.mdx'
DESC = '  <ParamField body="description" type="string" optional>\n'
plant('vp8-gm-429-whole-class', [[A + UPD, DESC, DESC + '    More than 60 updates a minute from one key are refused with 429.\n'],
                                 {'ledger': {'text': 'More than 60 updates a minute from one key are refused with 429.', 'basis': 'reviewed', 'at': [UPD + '#body.description'],
                                             'cite': [{'file': 'futureagi/tfc/utils/general_methods.py', 'lines': [463, 463], 'token': 'status_code=HTTP_429_TOO_MANY_REQUESTS,'}]}}], 'contract@git', 'caught@git')
plant('vp8-model-clean-not-run', [[A + UPD, DESC, DESC + '    An empty description is refused.\n'],
                                  {'ledger': {'text': 'An empty description is refused.', 'basis': 'reviewed', 'at': [UPD + '#body.description'],
                                              'cite': [{'file': 'futureagi/simulate/models/persona.py', 'lines': [407, 407], 'token': 'raise ValidationError({"name": "Name cannot be empty or just whitespace."})'}]}}], 'contract@git', 'caught@git')

# Finding 3: the review-only survivors. The UI one is in the vocabulary now; the other two stay the review's.
MULTI = 'Whether the persona supports multiple languages.'
plant('vp8-ui-outside-vocab-reviewed', [[A + UPD, MULTI, MULTI + ' Annotators see it above each simulated call.'],
                                        {'ledger': {'text': 'Annotators see it above each simulated call.', 'basis': 'reviewed', 'at': [UPD + '#body.multilingual'],
                                                    'cite': [{'file': 'futureagi/simulate/models/persona.py', 'lines': [227, 227], 'token': 'multilingual = models.BooleanField('}]}}], 'contract', 'caught')
LANG_TRUE = 'Unlike creating a persona, this endpoint does not require `language` when you set it to `true`.'
plant('vp8-requirement-unworded', [[A + UPD, LANG_TRUE, 'Leave out `language` and the update fails.'],
                                   {'ledger': {'text': 'Leave out `language` and the update fails.', 'basis': 'reviewed', 'at': [UPD + '#body.multilingual'], 'replaces': LANG_TRUE,
                                               'cite': [{'file': 'futureagi/simulate/views/persona.py', 'lines': [144, 144], 'token': 'return PersonaCreateSerializer'}]}}], 'contract', 'review')
LABEL_HOLDS = 'Holds: `id`, `name`, `type`, `settings`, `description`, `allow_notes`, `required`, `order`.'
plant('vp8-holds-false-condition', [[A + 'annotations/queues/add-label.mdx', LABEL_HOLDS, LABEL_HOLDS + ' Only when the label is new.'],
                                    {'ledger': {'text': 'Only when the label is new.', 'basis': 'reviewed', 'at': ['annotations/queues/add-label.mdx#response.result.label'],
                                                'cite': [{'file': 'futureagi/model_hub/views/annotation_queues.py', 'lines': [4236, 4236], 'token': '"description": label.description or "",'}]}}], 'contract', 'review')

json.dump(P, open(os.path.join(HERE, 'plants-fr2.json'), 'w'), indent=1, ensure_ascii=False)
print(len(P), 'plants:', sum(1 for p in P if p[2] == 'pass'), 'must pass')
