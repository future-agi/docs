"""Fix round 2 after ruling 138 (verify at e487b09c, finding 1, P2): move the entry and object key lists that
hand sentences gave (entry-keys.mjs now refuses them) into code-cited response shapes, so the generator lists
the keys ("Each item holds: ...", "Each value holds: ...", "Holds: ..."), each flagged "may be absent or null"
where the return rule cannot prove it (append-built lists, nested literals, values set in a loop).

Each shape refines a key the swagger already declares (as an array of any, or any) through
{ "schema": <the swagger's response schema>, "extra": { "result": { "schema": <its result schema>, "extra": { <key>: <shape> } } } },
so the response serializers stay behind the page (response-serializers.mjs) and such a key keeps the schema's
presence (evidence-presence.mjs). (Rerun it to rewrite the six entries.) Every inner key is quoted in a proof needle, which --git re-reads in its symbol.

usage: python3 -I evidence-r138fr2.py <worktree> <future-agi repo>   (checks every needle at the pin, then writes)
"""
import json
import subprocess
import sys

WT, FA = sys.argv[1:3]
PIN = 'ea12cc3f4456fc568d9694a215c661b15be1cea2'
EV = WT + '/src/data/api/backend-evidence.json'
A = 'src/pages/docs/api/'
ANN = 'futureagi/tracer/views/annotation.py'
AQV = 'futureagi/model_hub/views/annotation_queues.py'
AQS = 'futureagi/model_hub/serializers/annotation_queues.py'
DD = 'futureagi/model_hub/views/develop_dataset.py'
ET = 'futureagi/tracer/views/eval_task.py'
TE = 'futureagi/simulate/serializers/test_execution.py'


def p(file, symbol, needle):
    return {'file': file, 'symbol': symbol, 'needle': needle}


def every(obj):
    return {'object': obj, 'maybe': list(obj)}


SHAPES = {
    A + 'annotations/bulk/bulk-annotate-spans.mdx': {
        'status': 200,
        'shape': {'schema': 'BulkAnnotationResponse', 'extra': {'result': {'schema': 'BulkAnnotationResponseResult', 'extra': {
            'warnings': {'array': every({'record_index': 'integer', 'span_id': 'string', 'label_id': 'string', 'warning': 'string'})},
            'errors': {'array': every({'record_index': 'integer', 'span_id': 'string', 'note_index': 'integer', 'error': 'string', 'annotation_error': 'string', 'note_error': 'string'})},
        }}}},
        'why': 'The swagger declares warnings and errors as arrays of any. _process_records extends both lists with the entries _validate_record, _process_annotations (_process_single_annotation) and _process_notes append, and _format_response sends each, or None when empty. The entries are dict literals built in several places: _validate_record\'s carry no span_id, one carries note_index, and the message key is error, annotation_error or note_error, so every entry key is flagged.',
        'proof': [
            p(ANN, 'BulkAnnotationView._format_response', '"warnings": warnings if warnings else None,'),
            p(ANN, 'BulkAnnotationView._format_response', '"errors": errors if errors else None,'),
            p(ANN, 'BulkAnnotationView._process_records', 'errors.extend(record_validation["errors"])'),
            p(ANN, 'BulkAnnotationView._process_records', 'warnings.extend(annotation_results["warnings"])'),
            p(ANN, 'BulkAnnotationView._validate_record', '"record_index": idx,'),
            p(ANN, 'BulkAnnotationView._validate_record', '"note_index": note_idx,'),
            p(ANN, 'BulkAnnotationView._validate_record', '{"record_index": idx, "span_id": span_id, "error": "Span not found"}'),
            p(ANN, 'BulkAnnotationView._validate_record', '"annotation_error": "Access denied: span ID is Invalid",'),
            p(ANN, 'BulkAnnotationView._process_notes', '{"record_index": idx, "span_id": span.id, "note_error": str(e)}'),
            p(ANN, 'BulkAnnotationView._process_single_annotation', '"label_id": str(annotation_label.id),'),
            p(ANN, 'BulkAnnotationView._process_single_annotation', '"warning": "Existing annotation updated instead of created",'),
            p(ANN, 'BulkAnnotationView._process_single_annotation', '"span_id": str(span.id),'),
        ],
    },
    A + 'annotations/items/get-annotate-detail.mdx': {
        'status': 200,
        'shape': {'schema': 'QueueAnnotateDetailResponse', 'extra': {'result': {'schema': 'QueueAnnotateDetailResult', 'extra': {
            'queue': every({'id': 'string', 'name': 'string', 'status': 'string', 'instructions': 'string'}),
            'progress': every({'total': 'integer', 'completed': 'integer', 'current_position': 'integer',
                               'user_progress': every({'total': 'integer', 'completed': 'integer', 'current_position': 'integer'})}),
        }}}},
        'why': 'The swagger declares queue and progress as any. AnnotateDetailSerializer.to_representation sends queue as a dict literal and progress as the dict annotate_detail builds; both are nested literals the return rule does not read, so their keys are flagged.',
        'proof': [
            p(AQS, 'AnnotateDetailSerializer.to_representation', '"queue": {'),
            p(AQS, 'AnnotateDetailSerializer.to_representation', '"id": str(queue.id),'),
            p(AQS, 'AnnotateDetailSerializer.to_representation', '"name": queue.name,'),
            p(AQS, 'AnnotateDetailSerializer.to_representation', '"status": queue.status,'),
            p(AQS, 'AnnotateDetailSerializer.to_representation', '"instructions": queue.instructions,'),
            p(AQS, 'AnnotateDetailSerializer.to_representation', '"progress": progress,'),
            p(AQV, 'QueueItemViewSet.annotate_detail', '"progress": {'),
            p(AQV, 'QueueItemViewSet.annotate_detail', '"total": total,'),
            p(AQV, 'QueueItemViewSet.annotate_detail', '"completed": completed,'),
            p(AQV, 'QueueItemViewSet.annotate_detail', '"current_position": current_position,'),
            p(AQV, 'QueueItemViewSet.annotate_detail', '"user_progress": {'),
            p(AQV, 'QueueItemViewSet.annotate_detail', '"current_position": user_current_position,'),
        ],
    },
    A + 'annotations/queues/get-analytics.mdx': {
        'status': 200,
        'shape': {'schema': 'QueueAnalyticsResponse', 'extra': {'result': {'schema': 'QueueAnalyticsResult', 'extra': {
            'label_distribution': {'map': every({'name': 'string', 'type': 'string', 'values': {'map': 'integer'}})},
        }}}},
        'why': 'The swagger declares label_distribution as any. analytics builds label_dist keyed by label ID, each value a dict literal set in a loop (name, type and values, a map of each value to its count), so its keys are flagged.',
        'proof': [
            p(AQV, 'AnnotationQueueViewSet.analytics', '"label_distribution": label_dist,'),
            p(AQV, 'AnnotationQueueViewSet.analytics', 'lid = str(row["label__id"])'),
            p(AQV, 'AnnotationQueueViewSet.analytics', '"name": row["label__name"],'),
            p(AQV, 'AnnotationQueueViewSet.analytics', '"type": row["label__type"],'),
            p(AQV, 'AnnotationQueueViewSet.analytics', '"values": {},'),
            p(AQV, 'AnnotationQueueViewSet.analytics', 'label_dist[lid]["values"][val_key] = row["count"]'),
        ],
    },
    A + 'datasets/columns/get-column-config.mdx': {
        'status': 200,
        'shape': {'schema': 'ColumnConfigResponse', 'extra': {'result': {'schema': 'ColumnConfigResult', 'extra': {
            'user_eval_template_ids': {'array': every({'id': 'string', 'name': 'string'})},
        }}}},
        'why': 'The swagger declares user_eval_template_ids as an array of any. get_experiment_config and get_optimization_config send list(... .values("id", "name")); the return rule does not read a queryset, so both keys are flagged.',
        'proof': [
            p(DD, 'ColumnConfigView.get_experiment_config', 'experiment.user_eval_template_ids.values("id", "name")'),
            p(DD, 'ColumnConfigView.get_experiment_config', '"user_eval_template_ids": user_eval_template_ids,'),
            p(DD, 'ColumnConfigView.get_optimization_config', 'optimization.user_eval_template_ids.values("id", "name")'),
        ],
    },
    A + 'eval-tasks/list-eval-tasks-filtered.mdx': {
        'status': 200,
        'shape': {'schema': '_EvalTaskListResponse', 'extra': {'result': {'schema': '_EvalTaskListResultResponse', 'extra': {
            'metadata': every({'total_rows': 'integer'}),
        }}}},
        'why': 'The swagger declares metadata as any. list_eval_tasks sends {"metadata": {"total_rows": total_rows}, ...}, assigned inside its try block, so the return rule cannot prove the key.',
        'proof': [
            p(ET, 'EvalTaskView.list_eval_tasks', '"metadata": {'),
            p(ET, 'EvalTaskView.list_eval_tasks', '"total_rows": total_rows,'),
        ],
    },
    A + 'test-executions/getcallexecutiondetails.mdx': {
        'status': 200,
        'shape': {'schema': 'CallExecutionDetail', 'extra': {
            'scenario_columns': {'map': every({'value': 'any', 'visible': 'boolean', 'dataset_column_id': 'string', 'dataset_id': 'string', 'column_name': 'string', 'data_type': 'string'})},
        }},
        'why': 'The swagger declares scenario_columns as any. get_scenario_columns keys scenario_data by the canonical column name, each value a dict literal set in a loop (the persona column\'s value is parsed into a dict), and returns {} when the call has no dataset row, so the keys are flagged.',
        'proof': [
            p(TE, 'CallExecutionDetailSerializer', '"scenario_columns",'),
            p(TE, 'CallExecutionDetailSerializer.get_scenario_columns', 'scenario_data[canonical_name] = {'),
            p(TE, 'CallExecutionDetailSerializer.get_scenario_columns', '"value": cell_value,'),
            p(TE, 'CallExecutionDetailSerializer.get_scenario_columns', '"visible": True,'),
            p(TE, 'CallExecutionDetailSerializer.get_scenario_columns', '"dataset_column_id": str(dataset_column.id),'),
            p(TE, 'CallExecutionDetailSerializer.get_scenario_columns', '"dataset_id": str(row.dataset.id),'),
            p(TE, 'CallExecutionDetailSerializer.get_scenario_columns', '"column_name": canonical_name,'),
            p(TE, 'CallExecutionDetailSerializer.get_scenario_columns', '"data_type": dataset_column.data_type,'),
        ],
    },
    A + 'scenarios/listscenarios.mdx': {
        'status': 200,
        'shape': {'schema': 'ScenarioListResponse', 'extra': {'results': {'array': {'schema': 'ScenarioResponse', 'extra': {
            'dataset_column_config': {'map': every({'name': 'string', 'type': 'string'})},
        }}}}},
        'why': 'The swagger declares dataset_column_config as any. ScenarioResponseSerializer.get_dataset_column_config keys column_config by column ID, each value a dict literal set in a loop over the dataset\'s column order, and returns [] when the scenario has no dataset, so the keys are flagged (found by the value-shape sweep of fix round 2 after ruling 138).',
        'proof': [
            p('futureagi/simulate/serializers/response/scenarios.py', 'ScenarioResponseSerializer.get_dataset_column_config', 'column_config[f"{column.id}"] = {'),
            p('futureagi/simulate/serializers/response/scenarios.py', 'ScenarioResponseSerializer.get_dataset_column_config', '"name": column.name,'),
            p('futureagi/simulate/serializers/response/scenarios.py', 'ScenarioResponseSerializer.get_dataset_column_config', '"type": column.data_type,'),
            p('futureagi/simulate/serializers/response/scenarios.py', 'ScenarioResponseSerializer.get_dataset_column_config', 'return []'),
        ],
    },
}


def show(path):
    return subprocess.run(['git', '-C', FA, 'show', f'{PIN}:{path}'], check=True, capture_output=True, text=True).stdout


bad = []
for rel, r in SHAPES.items():
    for pr in r['proof']:
        if pr['needle'] not in show(pr['file']):
            bad.append(f"{rel}: {pr['file']} has no {pr['needle']!r}")
if bad:
    sys.exit('\n'.join(bad))
ev = json.load(open(EV))
for rel, r in SHAPES.items():
    page = ev['pages'].setdefault(rel, {})
    page['response'] = r
open(EV, 'w').write(json.dumps(ev, indent=2, ensure_ascii=False) + '\n')
print(f'wrote {len(SHAPES)} response shapes')
