"""Fix round 2 after ruling 105 (finding 1, P2): the responseKeys decisions of backend-evidence.json.

Every key a plain documenting serializer marks required=False, behind every page's response, read in the
page's handler at ea12cc3f44 (git show), decided "always" or "sometimes" with the chain of code that shows
it (src/lib/api/response-keys.mjs says what each form proves). The writer read every chain below against
the code; propose-response-keys.mjs drafted the candidates. Rewrites only the responseKeys member.

usage: python3 -I make_response_keys.py <worktree>
"""
import json
import os
import sys

WT = sys.argv[1]
EV = os.path.join(WT, 'src/data/api/backend-evidence.json')
P = 'src/pages/docs/api/'

AQ = 'futureagi/model_hub/views/annotation_queues.py'
AQS = 'futureagi/model_hub/serializers/annotation_queues.py'
DA = 'futureagi/model_hub/views/develop_annotations.py'
DD = 'futureagi/model_hub/views/develop_dataset.py'
RT = 'futureagi/simulate/views/run_test.py'
ET = 'futureagi/tracer/views/eval_task.py'
SDK = 'futureagi/sdk/views/analytics.py'
RP = 'futureagi/model_hub/views/run_prompt.py'
FN = 'futureagi/tfc/utils/functions.py'


def L(file, symbol, needle, **kw):
    return {'file': file, 'symbol': symbol, 'needle': needle, **kw}


D = {}


def put(ref, key, sent, why, proof):
    D.setdefault(ref, {})[key] = {'sent': sent, 'why': why, 'proof': proof}


# ── annotation queues (the verdict's items 1-6) ──
ANALYTICS = 'AnnotationQueueViewSet.analytics'
for key, needle in [('user_id', '"user_id": str(a["annotator"]),'), ('name', '"name": a["annotator__name"],'), ('last_active', '"last_active": (')]:
    put('QueueAnalyticsAnnotatorPerformance', key, 'always',
        f'AnnotationQueueViewSet.analytics returns one dict per annotator in the annotator_performance list comprehension of its only success return, with user_id, name, completed and last_active (last_active null when the annotator has none).',
        {P + 'annotations/queues/get-analytics.mdx': [L(AQ, ANALYTICS, needle)]})

DETAIL = 'QueueItemViewSet.annotate_detail'
for key in ['span_notes_source_id', 'next_item_id', 'prev_item_id']:
    put('QueueAnnotateDetailResult', key, 'always',
        f'QueueItemViewSet.annotate_detail returns AnnotateDetailSerializer(...).data, and AnnotateDetailSerializer.to_representation always returns {key} (instance.get, null when the handler has none).',
        {P + 'annotations/items/get-annotate-detail.mdx': [L(AQ, DETAIL, 'serializer = AnnotateDetailSerializer('), L(AQS, 'AnnotateDetailSerializer.to_representation', f'"{key}": instance.get("{key}"),')]})

DEFAULT = 'AnnotationQueueViewSet.get_or_create_default'
put('QueueDefaultQueue', 'description', 'always', 'get_or_create_default always returns the queue dict with description (an empty string when the queue has none).',
    {P + 'annotations/queues/get-or-create-default.mdx': [L(AQ, DEFAULT, '"description": queue.description or "",')]})
put('QueueDefaultQueue', 'instructions', 'always', 'get_or_create_default always returns the queue dict with instructions (an empty string when the queue has none).',
    {P + 'annotations/queues/get-or-create-default.mdx': [L(AQ, DEFAULT, '"instructions": queue.instructions or "",')]})
put('QueueLabelResult', 'description', 'always', 'Each handler builds every label dict with description (the label\'s description, or an empty string).', {
    P + 'annotations/queues/add-label.mdx': [L(AQ, 'AnnotationQueueViewSet.add_label', '"description": label.description or "",')],
    P + 'annotations/queues/find-queues-for-source.mdx': [L(AQ, 'AnnotationQueueViewSet.for_source', '"description": ql.label.description or "",')],
    P + 'annotations/queues/get-or-create-default.mdx': [L(AQ, DEFAULT, '"description": ql.label.description or "",')],
})
put('QueueForSourceEntry', 'span_notes_source_id', 'always', 'for_source builds every entry with _build_queue_entry, whose return dict always holds span_notes_source_id (null when there is none).',
    {P + 'annotations/queues/find-queues-for-source.mdx': [L(AQ, 'AnnotationQueueViewSet.for_source', '"span_notes_source_id": span_notes_lookup_id,')]})
put('QueueProgressAnnotatorStat', 'name', 'always', 'progress builds each annotator_stats entry with name, in the assignment loop and in the else branch that adds annotators with scores only.',
    {P + 'annotations/queues/get-progress.mdx': [L(AQ, 'AnnotationQueueViewSet.progress', '"name": row["assigned_to__name"],')]})

ADD_ITEMS = 'QueueItemViewSet.add_items'
for key, needle in [('total_matching', '"total_matching": result.total_matching,'), ('total_matching_is_lower_bound', '"total_matching_is_lower_bound": result.truncated,'), ('has_more', '"has_more": result.continuation is not None,'), ('next_cursor', '"next_cursor": next_cursor,'), ('next_cursor_fingerprint', '"next_cursor_fingerprint": next_cursor_fingerprint,')]:
    put('QueueAddItemsResult', key, 'sometimes', f'Only filter mode (a `selection`) sends {key}: add_items returns _add_items_filter_mode_request under `if selection:`; the item-list mode result has no cursor keys.',
        {P + 'annotations/items/add-items.mdx': [L(AQ, ADD_ITEMS, 'return self._add_items_filter_mode_request('), L(AQ, 'QueueItemViewSet._add_items_filter_mode_request', 'response = self._add_items_filter_mode('), L(AQ, 'QueueItemViewSet._add_items_filter_mode', needle)]})

# ── bulk annotation (the verdict's item 7) ──
BULK = 'futureagi/tracer/views/annotation.py'
for key, needle in [('warnings', '"warnings": warnings if warnings else None,'), ('errors', '"errors": errors if errors else None,')]:
    put('BulkAnnotationResponseResult', key, 'always', f'BulkAnnotationView.post returns _format_response, whose dict always holds {key} (null when the list is empty).',
        {P + 'annotations/bulk/bulk-annotate-spans.mdx': [L(BULK, 'BulkAnnotationView.post', 'return self._format_response('), L(BULK, 'BulkAnnotationView._format_response', needle)]})

# ── annotation summary (the verdict's item 14) ──
SUMMARY = 'AnnotationSummaryView.get'
put('AnnotationSummaryResult', 'header', 'always', 'AnnotationSummaryView.get sets result["header"] on its only success path, just before its only success return.',
    {P + 'datasets/analytics/annotation-summary.mdx': [L(DA, SUMMARY, 'result["header"] = {')]})
for key in ['dataset_coverage', 'completion_eta', 'overall_agreement']:
    put('AnnotationSummaryHeader', key, 'always', f'The header dict always holds dataset_coverage, completion_eta and overall_agreement (each null when it cannot be computed).',
        {P + 'datasets/analytics/annotation-summary.mdx': [L(DA, SUMMARY, f'"{key}": (')]})

# ── datasets (the verdict's items 8-13) ──
put('DatasetCreateStartedResult', 'dataset_model_type', 'always', 'Both handlers return dataset_model_type in their only success body; create-empty-dataset builds it under `if dataset_serializer.is_valid():`, whose else returns bad_request.', {
    P + 'datasets/create-dataset-from-huggingface.mdx': [L('futureagi/model_hub/views/datasets/create/huggingface.py', 'CreateDatasetFromHuggingFaceView.post', '"dataset_model_type": dataset.model_type,')],
    P + 'datasets/create-empty-dataset.mdx': [L('futureagi/model_hub/views/datasets/create/empty_dataset.py', 'CreateEmptyDatasetView.post', '"dataset_model_type": model_type,', otherwise=['return self._gm.bad_request(parse_serialized_errors(dataset_serializer))'])],
})
put('LocalFileDatasetCreateStartedResult', 'dataset_model_type', 'always', 'CreateDatasetFromLocalFileView.post returns dataset_model_type in its only success body.',
    {P + 'datasets/upload-dataset.mdx': [L('futureagi/model_hub/views/datasets/create/file_upload.py', 'CreateDatasetFromLocalFileView.post', '"dataset_model_type": model_type,')]})
put('EvalListResult', 'eval_recommendations', 'always', 'GetEvalsListView.get returns evals and eval_recommendations in its only success body.',
    {P + 'dataset-evals/list-dataset-evals.mdx': [L(DD, 'GetEvalsListView.get', '"eval_recommendations": eval_recommendations,')]})
put('EvalTemplateNameItem', 'description', 'always', 'GetEvalTemplateNameView.post builds every item with description (an empty string when the template has none).',
    {P + 'dataset-evals/get-eval-template-names.mdx': [L('futureagi/model_hub/views/separate_evals.py', 'GetEvalTemplateNameView.post', '"description": eval_template.description or "",')]})
for key in ['default_voice', 'default_format']:
    put('LiteLLMModelVoicesResult', key, 'always', f'LiteLLMModelVoicesView.get always returns {key} (null when the model lists none).',
        {P + 'datasets/run-prompt/get-model-voices.mdx': [L(RP, 'LiteLLMModelVoicesView.get', f'"{key}": (')]})
for key, needle in [('yaml_config', '"yaml_config": yaml_config,'), ('config', '"config": config,'), ('config_type', '"config_type": tool.get("config_type"),'), ('description', '"description": tool.get("description"),')]:
    put('RunPromptToolOption', key, 'always', f'RetrieveRunPromptOptionsView.get builds every tool option with {key} (yaml_config null unless the tool is YAML).',
        {P + 'datasets/run-prompt/retrieve-run-prompt-options.mdx': [L(RP, 'RetrieveRunPromptOptionsView.get', needle)]})

UCT = 'UpdateColumnTypeView.put'
PREVIEW = [L(DD, UCT, 'return self._validate_conversion(column, new_data_type, force_update)'), L(DD, 'UpdateColumnTypeView._validate_conversion', 'validation_result = self._get_validation_result(cells, new_data_type)')]
put('ColumnTypeConversionResult', 'new_data_type', 'always', 'Both bodies hold new_data_type: the conversion body, and the preview body _get_validation_result builds.', {P + 'datasets/columns/update-column-type.mdx': [
    [L(DD, UCT, '"new_data_type": new_data_type,')],
    PREVIEW + [L(DD, 'UpdateColumnTypeView._get_validation_result', '"new_data_type": new_data_type,')],
]})
for key in ['column_id', 'status']:
    put('ColumnTypeConversionResult', key, 'sometimes', f'Only the conversion body sends {key}; with preview=true the handler returns the validation result instead, which has no {key}.',
        {P + 'datasets/columns/update-column-type.mdx': [PREVIEW[0]]})
put('ColumnTypeConversionResult', 'message', 'sometimes', 'The conversion body always has message; a preview body has it only when some values do not convert.',
    {P + 'datasets/columns/update-column-type.mdx': PREVIEW + [L(DD, 'UpdateColumnTypeView._get_validation_result', 'validation_result["message"] = (')]})
for key, needle in [('invalid_count', '"invalid_count": 0,'), ('invalid_values', '"invalid_values": [],'), ('valid_conversion_samples', '"valid_conversion_samples": {},')]:
    put('ColumnTypeConversionResult', key, 'sometimes', f'Only the preview body (preview=true) holds {key}; the conversion body does not.',
        {P + 'datasets/columns/update-column-type.mdx': PREVIEW + [L(DD, 'UpdateColumnTypeView._get_validation_result', needle)]})
put('DatasetColumnDetailItem', 'data_type', 'sometimes', 'Only a dataset\'s columns carry data_type; an experiment dataset\'s columns are id and name only.',
    {P + 'datasets/columns/get-column-details.mdx': [L(DD, 'GetColumnDetailView.get', '"data_type": column.data_type,')]})
put('DatasetColumnsMutationResult', 'data', 'sometimes', 'data is sent only when columns were added; otherwise the result is the string "Column Already Exists".',
    {P + 'datasets/columns/add-columns.mdx': [L(DD, 'AddColumnsView.post', '"data": columns_data.data,')]})

# ── run tests and test executions ──
put('AddEvalConfigsResponse', 'warnings', 'sometimes', 'warnings is set only when some configs failed (`if errors:`); AddEvalConfigsResponseSerializer then runs on the dict, and a missing required=False key without a default is skipped.',
    {P + 'run-tests/addevalconfigs.mdx': [L(RT, 'AddEvalConfigView.post', 'response_data["warnings"] = errors')]})
for key, decl in [('test_execution_id', 'test_execution_id = serializers.UUIDField(required=False, allow_null=True)'), ('call_execution_count', 'call_execution_count = serializers.IntegerField(required=False, allow_null=True)'), ('note', 'note = serializers.CharField(required=False, allow_null=True)')]:
    put('EvalConfigUpdateResponse', key, 'always', f'Every success body goes through EvalConfigUpdateResponseSerializer(...).data, and {key} is declared allow_null=True, so DRF returns null when the dict lacks it (run false, or no call executions to rerun).',
        {P + 'run-tests/updateevalconfig.mdx': [L(RT, 'UpdateEvalConfigView.post', 'EvalConfigUpdateResponseSerializer('), L('futureagi/simulate/serializers/response/run_test_evals.py', 'EvalConfigUpdateResponseSerializer', decl)]})
put('RerunCallsResponse', 'dispatch_error', 'always', 'Both success bodies hold dispatch_error: the saved-harness restart (null) and the main rerun body (null unless a dispatch failed).', {P + 'test-executions/reruncalls.mdx': [
    [L(RT, 'CallExecutionRerunView.post', '"dispatch_error": dispatch_error_message,')],
    [L(RT, 'CallExecutionRerunView.post', '"dispatch_error": None,')],
]})
put('TestExecutionRerunResult', 'dispatch_error', 'sometimes', 'A test execution with no call executions gets the skipped item, which has no dispatch_error; the others carry it.',
    {P + 'run-tests/reruntestexecutions.mdx': [L(RT, 'TestExecutionRerunView.post', '"reason": "No call executions found",')]})
for key, needle in [('skipped', '"skipped": True,'), ('reason', '"reason": "No call executions found",')]:
    put('TestExecutionRerunResult', key, 'sometimes', f'Only the item for a test execution with no call executions holds {key}.',
        {P + 'run-tests/reruntestexecutions.mdx': [L(RT, 'TestExecutionRerunView.post', needle)]})
for key in ['status', 'provider', 'agent_type']:
    put('TestExecutionDetailResponse', key, 'sometimes', f'Grouped results (`row_groups`) return early with a body that has no {key}; the paginated body sets it.',
        {P + 'test-executions/gettestexecutiondetails.mdx': [L(RT, 'TestExecutionDetailView.get', '"total_pages": (len(call_executions) + page_size - 1)')]})
put('ScoreForSourceResponse', 'span_notes', 'sometimes', 'span_notes is added only for an observation_span source.',
    {P + 'annotations/scores/get-scores-for-source.mdx': [L('futureagi/model_hub/views/scores.py', 'ScoreViewSet.for_source', 'response.data["span_notes"] = payloads')]})

# ── call execution error localizer tasks ──
CE = [L('futureagi/simulate/views/agent_version.py', 'AgentVersionCallExecutionView.get', 'serializer = CallExecutionSerializer(result_page, many=True)'),
      L('futureagi/simulate/serializers/test_execution.py', 'CallExecutionSerializer.get_error_localizer_tasks', 'return [serialize_error_localizer_task(task) for task in tasks]')]
for key, needle in [('eval_explanation', '"eval_explanation": task.eval_explanation,'), ('input_data', '"input_data": task.input_data,'), ('input_keys', '"input_keys": task.input_keys,'), ('input_types', '"input_types": task.input_types,'), ('rule_prompt', '"rule_prompt": task.rule_prompt,'), ('error_analysis', '"error_analysis": task.error_analysis,'), ('selected_input_key', '"selected_input_key": task.selected_input_key,'), ('error_message', '"error_message": task.error_message,'), ('created_at', '"created_at": task.created_at.isoformat() if task.created_at else None,'), ('updated_at', '"updated_at": task.updated_at.isoformat() if task.updated_at else None,')]:
    put('CallExecutionErrorLocalizerTask', key, 'always', f'Every task is built by serialize_error_localizer_task, whose payload literal always holds {key}.',
        {P + 'agent-versions/getversioncallexecutions.mdx': CE + [L('futureagi/model_hub/selectors/error_localizer.py', 'serialize_error_localizer_task', needle, builds='payload: ErrorLocalizerTaskPayload = {')]})


# ── column config: every key depends on the column's source (one getter per source) ──
CC = 'ColumnConfigView.get'
CCP = P + 'datasets/columns/get-column-config.mdx'
for key, getter, needle in [
    ('template', 'get_evaluation_config', '"template": evaluation.template.id,'),
    ('template_config', 'get_evaluation_config', '"template_config": evaluation.template.config,'),
    ('description', 'get_evaluation_config', '"description": evaluation.template.description,'),
    ('config', 'get_evaluation_config', '"config": evaluation.config,'),
    ('status', 'get_experiment_config', '"status": experiment.status,'),
    ('prompt_config', 'get_experiment_config', '"prompt_config": experiment.prompt_config,'),
    ('model', 'get_run_prompt_config', '"model": run_prompt.model,'),
    ('messages', 'get_run_prompt_config', '"messages": run_prompt.messages,'),
    ('output_format', 'get_run_prompt_config', '"output_format": run_prompt.output_format,'),
    ('temperature', 'get_run_prompt_config', '"temperature": run_prompt.temperature,'),
    ('frequency_penalty', 'get_run_prompt_config', '"frequency_penalty": run_prompt.frequency_penalty,'),
    ('presence_penalty', 'get_run_prompt_config', '"presence_penalty": run_prompt.presence_penalty,'),
    ('max_tokens', 'get_run_prompt_config', '"max_tokens": run_prompt.max_tokens,'),
    ('top_p', 'get_run_prompt_config', '"top_p": run_prompt.top_p,'),
    ('response_format', 'get_run_prompt_config', '"response_format": run_prompt.response_format,'),
    ('tool_choice', 'get_run_prompt_config', '"tool_choice": run_prompt.tool_choice,'),
    ('tools', 'get_run_prompt_config', '"tools": tool_names,'),
    ('optimize_type', 'get_optimization_config', '"optimize_type": optimization.optimize_type,'),
    ('optimized_k_prompts', 'get_optimization_config', '"optimized_k_prompts": optimization.optimized_k_prompts,'),
    ('model_config', 'get_optimization_config', '"model_config": optimization.model_config,'),
    ('user_eval_template_ids', 'get_experiment_config', '"user_eval_template_ids": user_eval_template_ids,'),
    ('optimisation_name', 'get_optimisation_evaluation_config', '"optimisation_name": optimisation.name,'),
    ('optimisation_config', 'get_optimisation_evaluation_config', '"optimisation_config": optimisation.model_config,'),
    ('experiment_dataset', 'get_experiment_evaluation_config', '"experiment_dataset": experiment_dataset.name,'),
    ('experiment_dataset_config', 'get_experiment_evaluation_config', '"experiment_dataset_config": experiment_dataset.prompt_config,'),
]:
    put('ColumnConfigResult', key, 'sometimes', f'The config depends on the column\'s source: ColumnConfigView.get calls one getter per source, and only {getter} (and the getters for related sources) builds {key}.',
        {CCP: [L(DD, CC, f'config = self.{getter}(column)'), L(DD, f'ColumnConfigView.{getter}', needle)]})

# ── eval structure: preset and user evals have two builders ──
GES = 'GetEvalStructureView.get'
GESP = P + 'dataset-evals/get-eval-structure.mdx'
PRE = L(DD, GES, 'return self._get_preset_structure(eval_id, request)')
USR = L(DD, GES, 'return self._get_user_structure(')
both = {
    'description': ('"description": template.description,', '"description": template.description,'),
    'eval_tags': ('"eval_tags": template.eval_tags,', '"eval_tags": template.eval_tags,'),
    'template_name': ('"template_name": template.name,', '"template_name": template.name,'),
    'required_keys': ('"required_keys": template.config.get("required_keys", []),', '"required_keys": template.config.get("required_keys", []),'),
    'optional_keys': ('"optional_keys": template.config.get("optional_keys", []),', '"optional_keys": template.config.get("optional_keys", []),'),
    'variable_keys': ('"variable_keys": template.config.get("variable_keys", []),', '"variable_keys": template.config.get("variable_keys", []),'),
    'run_prompt_column': ('"run_prompt_column": template.config.get("run_prompt_column", False),', '"run_prompt_column": template.config.get("run_prompt_column", False),'),
    'mapping': ('"mapping": final_mapping,', '"mapping": final_mapping,'),
    'config': ('"config": final_config,', '"config": final_config,'),
    'params': ('"params": params,', '"params": params,'),
    'function_params_schema': ('"function_params_schema": function_params_schema,', '"function_params_schema": function_params_schema,'),
    'eval_type_id': ('"eval_type_id": eval_type_id,', '"eval_type_id": eval_type_id,'),
    'models': ('"models": template.config.get("models", ""),', '"models": template.config.get("models", ""),'),
    'output': ('"output": template.config.get("output", ""),', '"output": template.config.get("output", ""),'),
    'config_params_desc': ('"config_params_desc": template.config.get("config_params_desc", {}),', '"config_params_desc": template.config.get("config_params_desc", {}),'),
    'config_params_option': ('"config_params_option": strip_turing_from_config_options(', '"config_params_option": strip_turing_from_config_options('),
    'kb_id': ('"kb_id": None,', '"kb_id": eval.kb_id,'),
    'error_localizer': ('"error_localizer": template.error_localizer_enabled,', '"error_localizer": eval.error_localizer,'),
}
for key, (pre, usr) in both.items():
    put('EvalStructure', key, 'always', f'Both builders set {key}: _get_preset_structure (eval_type preset or previously_configured) and _get_user_structure (eval_type user).', {GESP: [
        [PRE, L(DD, 'GetEvalStructureView._get_preset_structure', pre)],
        [USR, L(DD, 'GetEvalStructureView._get_user_structure', usr)],
    ]})
for key, needle in [('choices', '"choices": template.choices,'), ('api_key_available', '"api_key_available": (')]:
    put('EvalStructure', key, 'sometimes', f'Only a preset structure (eval_type preset or previously_configured) holds {key}; a user eval\'s structure does not.',
        {GESP: [PRE, L(DD, 'GetEvalStructureView._get_preset_structure', needle)]})
for key, needle in [('eval_type', '"eval_type": template.eval_type,'), ('reason_column', '"reason_column": eval.config.get("reason_column", False),'), ('selected_model', '"selected_model": eval.model,'), ('run_config', '"run_config": eval.config.get("run_config", {}),')]:
    put('EvalStructure', key, 'sometimes', f'Only a user eval\'s structure (eval_type user) holds {key}; a preset structure does not.',
        {GESP: [USR, L(DD, 'GetEvalStructureView._get_user_structure', needle)]})

# ── eval stats: one builder per output type ──
ES = 'DatasetEvalStatsView.get'
ESP = P + 'datasets/analytics/eval-stats.mdx'
GE = L('futureagi/model_hub/views/eval_runner.py', ES, 'lambda template: get_eval_stats(')
for key, needle in [('total_pass_rate', '"total_pass_rate": response["total_pass_rate"],'), ('total_avg', '"total_avg": response["total_avg"],'), ('total_choices_avg', '"total_choices_avg": response["total_avg"],'), ('is_numeric_eval', '"is_numeric_eval": True,'), ('is_numeric_eval_percentage', '"is_numeric_eval_percentage": numeric_response.get(')]:
    put('DatasetEvalStatsItem', key, 'sometimes', f'get_eval_stats builds each item by the template\'s output type (Pass/Fail, score, numeric choices, other choices); {key} is in only some of those bodies.',
        {ESP: [GE, L(FN, 'get_eval_stats', needle)]})
put('DatasetEvalStatsMetric', 'id', 'sometimes', 'Pass/Fail, score and numeric-choices metrics carry id; get_choices_stats builds categorical-choices metrics with name, total_cells and output only.',
    {ESP: [GE, L(FN, 'get_eval_stats', 'response = get_choices_stats(')]})
put('DatasetEvalStatsMetric', 'total_cells', 'always', 'Each of the four metric builders sets total_cells.', {ESP: [
    [GE, L(FN, 'get_eval_stats', 'response = get_pass_fail_stats('), L(FN, 'get_pass_fail_stats', '"total_cells": total_cells,')],
    [GE, L(FN, 'get_eval_stats', 'response = get_score_stats('), L(FN, 'get_score_stats', '"total_cells": total_cells,')],
    [GE, L(FN, 'get_eval_stats', 'numeric_response = get_numeric_choices_score_format('), L(FN, 'get_numeric_choices_score_format', '"total_cells": total_cells,')],
    [GE, L(FN, 'get_eval_stats', 'response = get_choices_stats('), L(FN, 'get_choices_stats', '"total_cells": total_cells,')],
]})

# ── eval task list rows ──
put('_EvalTaskListRowResponse', 'project_name', 'sometimes', 'This page\'s handler passes include_project_name=False, so its rows never carry project_name; only list_eval_tasks_with_project_name sets it (`if include_project_name:`).',
    {P + 'eval-tasks/list-eval-tasks-filtered.mdx': [L(ET, 'EvalTaskView.list_eval_tasks', 'orm_page = self._eval_task_orm_page('), L(ET, 'EvalTaskView._eval_task_orm_page', 'result = _serialize_eval_task_list_page('), L(ET, '_serialize_eval_task_list_page', 'row["project_name"] = eval_task.project.name')]})

# ── eval task usage: aggregation mode returns early with another body ──
GU = 'EvalTaskView.get_usage'
GUP = P + 'eval-tasks/eval-task-aggregations.mdx'
AGG = L(ET, GU, 'return self._gm.success_response(agg_response)')
for key in ['stats', 'evals', 'chart', 'query_complete', 'query_status', 'query_sampled', 'provenance']:
    put('EvalTaskUsageResult', key, 'sometimes', f'{key} is set only by the include_summary update of the usage body; aggregation mode (eval_aggregation or span_aggregation) returns its own body without it.', {GUP: [AGG]})
for key in ['logs', 'period_requested', 'period_used']:
    put('EvalTaskUsageResult', key, 'sometimes', f'The usage body always holds {key}; aggregation mode returns its own body, which has no logs and has the period keys only with explicit start_date or end_date.', {GUP: [AGG]})
put('EvalTaskUsageResult', 'aggregation_metadata', 'sometimes', 'Only the aggregation-mode body (eval_aggregation or span_aggregation) holds aggregation_metadata, always.',
    {GUP: [L(ET, GU, '"aggregation_metadata": aggregation_metadata,')]})
for key, needle in [('eval_aggregation', 'agg_response["eval_aggregation"] = _compute_eval_aggregation('), ('span_aggregation', 'agg_response["span_aggregation"] = _compute_span_aggregation(')]:
    put('EvalTaskUsageResult', key, 'sometimes', f'Only aggregation mode with {key}=true sets it.', {GUP: [L(ET, GU, needle)]})
put('EvalTaskUsageResult', 'error', 'sometimes', 'error ("sample_limit") is set only when the summary was sampled.', {GUP: [L(ET, GU, 'response["error"] = "sample_limit"')]})
for key in ['has_more', 'count_is_lower_bound', 'page_limit_reached']:
    put('EvalTaskUsageLogs', key, 'always', f'The logs object exists only in the usage body, and its literal always holds {key}.',
        {GUP: [L(ET, GU, f'"{key}": {key},' if key != 'count_is_lower_bound' else '"count_is_lower_bound": logs_count_is_lower_bound,', builds='logs_result = {')]})
for key, needle in [('total_runs_is_lower_bound', '"total_runs_is_lower_bound": total_runs_is_lower_bound,'), ('runs_period_is_lower_bound', '"runs_period_is_lower_bound": period_sampled,')]:
    put('EvalTaskUsageStats', key, 'always', f'The stats object exists only with include_summary, and its literal always holds {key}.',
        {GUP: [L(ET, GU, needle, builds='stats={')]})

# ── SDK simulation analytics: one body per mode ──
SM = 'SimulationMetricsView.get'
SMP = P + 'simulation-analytics/metrics.mdx'
SM_RUN = L(SDK, SM, 'return self._handle_run_test(request, run_test_name, organization)')
SM_CALL = L(SDK, SM, 'return self._handle_call_execution(call_execution_id, organization)')
for key in ['call_execution_id', 'execution_id', 'status', 'duration_seconds', 'started_at', 'completed_at', 'total_calls', 'completed_calls', 'failed_calls', 'latency', 'cost', 'conversation', 'chat_metrics', 'metrics']:
    put('SDKSimulationMetricsResult', key, 'sometimes', f'The body depends on the query: call_execution_id gives CallMetricsSerializer fields, execution_id ExecutionMetricsSerializer fields, run_test_name a page (total_pages, current_page, count, results). The run-test page has no {key}.', {SMP: [SM_RUN]})
for key in ['total_pages', 'current_page', 'count', 'results']:
    put('SDKSimulationMetricsResult', key, 'sometimes', f'Only the run_test_name page holds {key}; the call_execution_id body (CallMetricsSerializer) does not.', {SMP: [SM_CALL]})
SR = 'SimulationRunsView.get'
SRP = P + 'simulation-analytics/runs.mdx'
SR_RUN = L(SDK, SR, 'return self._handle_run_test_executions(')
SR_CALL = L(SDK, SR, 'return self._handle_call_execution(')
for key in ['call_execution_id', 'execution_id', 'scenario_id', 'scenario_name', 'status', 'started_at', 'completed_at', 'duration_seconds', 'ended_reason', 'call_summary', 'total_calls', 'completed_calls', 'failed_calls', 'eval_outputs', 'eval_results', 'latency', 'cost', 'call_results', 'eval_explanation_summary', 'eval_explanation_summary_status']:
    put('SDKSimulationRunsResult', key, 'sometimes', f'The body depends on the query: call_execution_id gives one call\'s detail, execution_id an execution with its call_results page, run_test_name a page of executions (total_pages, current_page, count, results). The run-test page has no {key}.', {SRP: [SR_RUN]})
for key in ['total_pages', 'current_page', 'count', 'results']:
    put('SDKSimulationRunsResult', key, 'sometimes', f'Only the run_test_name page holds {key} at the top level; the call_execution_id body (CallRunDetailSerializer) does not.', {SRP: [SR_CALL]})
SA = 'SimulationAnalyticsView.get'
SAP = P + 'simulation-analytics/analytics.mdx'
SA_RUN = L(SDK, SA, 'return self._handle_run_test(')
for key in ['execution_id', 'status']:
    put('SDKSimulationAnalyticsResult', key, 'sometimes', f'_build_analytics_response sets {key}; a run test with no completed execution gets the "No completed executions found." body instead, without it.',
        {SAP: [SA_RUN, L(SDK, 'SimulationAnalyticsView._handle_run_test', '"run_test_name": run_test_name,')]})
put('SDKSimulationAnalyticsResult', 'message', 'sometimes', 'Only the body for a run test with no completed execution holds message.',
    {SAP: [SA_RUN, L(SDK, 'SimulationAnalyticsView._handle_run_test', '"message": "No completed executions found.",')]})
for key, needle in [('eval_explanation_summary', 'result["eval_explanation_summary"] = execution.eval_explanation_summary'), ('eval_explanation_summary_status', 'result["eval_explanation_summary_status"] = (')]:
    put('SDKSimulationAnalyticsResult', key, 'sometimes', f'{key} is set only when summary is true (`if include_summary:`).',
        {SAP: [L(SDK, SA, 'return self._handle_execution('), L(SDK, 'SimulationAnalyticsView._handle_execution', 'return self._build_analytics_response(execution, eval_names, include_summary)'), L(SDK, 'SimulationAnalyticsView._build_analytics_response', needle)]})

if __name__ == '__main__':
    ev = json.load(open(EV))
    ev['responseKeys'] = {ref: dict(sorted(keys.items())) for ref, keys in sorted(D.items())}
    open(EV, 'w').write(json.dumps(ev, indent=2, ensure_ascii=False) + '\n')
    print(sum(len(v) for v in D.values()), 'decisions written to', EV)
