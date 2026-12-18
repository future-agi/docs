/**
 * Curated Public Observe Query API (/tracer/public/v1/*) operations injected
 * into the rest:futureagi reference model so /reference/rest includes the
 * versioned public Observe API alongside the OpenAPI shard without mutating
 * the generated shard JSON.
 */

export const OBSERVE_PUBLIC_MODULE = {
  id: 'rest:futureagi/observe-public',
  slug: 'observe-public',
  summary: 'Versioned Public Observe API (/tracer/public/v1/*): query projects, traces, spans, threads, scores, metrics, monitors, export schedules, automation rules, eval tasks, comments, media, and annotation queues.',
};

function pathParamsOf(path) {
  const out = [];
  for (const m of path.matchAll(/\{([^}]+)\}/g)) {
    out.push({
      name: m[1],
      in: 'path',
      required: true,
      type: { text: 'string' },
      doc: { summary: `Identifier for ${m[1].replace(/_/g, ' ')}.` },
    });
  }
  return out;
}

const RAW_OPS = [
  ['get', '/tracer/public/v1/projects/', 'observe_public_projects_list', 'List Observe projects', 'List accessible Observe projects in the workspace.'],
  ['get', '/tracer/public/v1/score-configs/', 'observe_public_score_configs_list', 'List score configs', 'List workspace score configuration definitions.'],
  ['get', '/tracer/public/v1/score-configs/{config_id}/', 'observe_public_score_configs_read', 'Retrieve score config', 'Retrieve a single score configuration definition.'],
  ['get', '/tracer/public/v1/model-prices/', 'observe_public_model_prices_list', 'List model prices', 'List effective model pricing rows used for span cost attribution.'],
  ['get', '/tracer/public/v1/model-prices/{price_id}/', 'observe_public_model_prices_read', 'Retrieve model price', 'Retrieve a single model pricing record.'],
  ['get', '/tracer/public/v1/projects/{project_id}/traces/', 'observe_public_traces_list', 'List project traces', 'List project traces with time-range, filter, and cursor pagination.'],
  ['get', '/tracer/public/v1/projects/{project_id}/traces/{trace_id}/', 'observe_public_traces_read', 'Retrieve project trace', 'Fetch a single trace and its span tree.'],
  ['post', '/tracer/public/v1/projects/{project_id}/traces/delete/', 'observe_public_traces_delete', 'Delete project traces', 'Delete matching traces in a project.'],
  ['post', '/tracer/public/v1/projects/{project_id}/traces/tags/', 'observe_public_traces_tags', 'Bulk tag project traces', 'Bulk add or update tags on project traces.'],
  ['get', '/tracer/public/v1/projects/{project_id}/runs/', 'observe_public_runs_list', 'List project runs', 'List observation spans / runs in the project.'],
  ['get', '/tracer/public/v1/projects/{project_id}/runs/{run_id}/', 'observe_public_runs_read', 'Retrieve project run', 'Fetch a single observation span / run detail.'],
  ['get', '/tracer/public/v1/projects/{project_id}/threads/', 'observe_public_threads_list', 'List conversation threads', 'List conversation threads / sessions in the project.'],
  ['get', '/tracer/public/v1/projects/{project_id}/threads/{session_id}/', 'observe_public_threads_read', 'Retrieve conversation thread', 'Fetch ordered turns for a conversation thread (GET only).'],
  ['post', '/tracer/public/v1/projects/{project_id}/threads/{session_id}/delete/', 'observe_public_threads_delete', 'Delete conversation thread', 'Delete a conversation thread by session ID.'],
  ['get', '/tracer/public/v1/projects/{project_id}/scores/', 'observe_public_scores_list', 'List trace scores', 'Query evaluation and human scores on project traces.'],
  ['get', '/tracer/public/v1/projects/{project_id}/metrics/', 'observe_public_metrics_query', 'Query project metrics', 'Query aggregated latency, token, cost, and error-rate series.'],
  ['get', '/tracer/public/v1/projects/{project_id}/metrics/daily/', 'observe_public_metrics_daily', 'Query daily project metrics', 'Query daily aggregated project metrics rollup.'],
  ['get', '/tracer/public/v1/projects/{project_id}/monitors/', 'observe_public_monitors_list', 'List project monitors', 'List monitors and alert rules on the project.'],
  ['get', '/tracer/public/v1/projects/{project_id}/monitors/{monitor_id}/', 'observe_public_monitors_read', 'Retrieve project monitor', 'Fetch a single monitor definition.'],
  ['post', '/tracer/public/v1/projects/{project_id}/monitors/{monitor_id}/mute/', 'observe_public_monitors_mute', 'Mute project monitor', 'Mute alert notifications for a monitor.'],
  ['post', '/tracer/public/v1/projects/{project_id}/monitors/{monitor_id}/unmute/', 'observe_public_monitors_unmute', 'Unmute project monitor', 'Unmute a muted monitor.'],
  ['get', '/tracer/public/v1/projects/{project_id}/eval-tasks/', 'observe_public_eval_tasks_list', 'List online eval tasks', 'List automated online evaluation tasks on the project.'],
  ['get', '/tracer/public/v1/projects/{project_id}/eval-tasks/{task_id}/', 'observe_public_eval_tasks_read', 'Retrieve online eval task', 'Fetch a single online evaluation task.'],
  ['post', '/tracer/public/v1/projects/{project_id}/eval-tasks/{task_id}/pause/', 'observe_public_eval_tasks_pause', 'Pause online eval task', 'Pause an active online evaluation task.'],
  ['post', '/tracer/public/v1/projects/{project_id}/eval-tasks/{task_id}/resume/', 'observe_public_eval_tasks_resume', 'Resume online eval task', 'Resume a paused online evaluation task.'],
  ['post', '/tracer/public/v1/projects/{project_id}/exports/', 'observe_public_exports_create', 'Create trace export job', 'Start an asynchronous trace export job (POST only).'],
  ['get', '/tracer/public/v1/projects/{project_id}/exports/{export_id}/', 'observe_public_exports_read', 'Retrieve trace export job', 'Retrieve export job status and download URL.'],
  ['get', '/tracer/public/v1/projects/{project_id}/export-schedules/', 'observe_public_export_schedules_list', 'List export schedules', 'List recurring trace export schedules.'],
  ['get', '/tracer/public/v1/projects/{project_id}/export-schedules/{schedule_id}/', 'observe_public_export_schedules_read', 'Retrieve export schedule', 'Retrieve a single recurring trace export schedule.'],
  ['post', '/tracer/public/v1/projects/{project_id}/export-schedules/{schedule_id}/pause/', 'observe_public_export_schedules_pause', 'Pause export schedule', 'Pause a recurring export schedule.'],
  ['post', '/tracer/public/v1/projects/{project_id}/export-schedules/{schedule_id}/resume/', 'observe_public_export_schedules_resume', 'Resume export schedule', 'Resume a paused export schedule.'],
  ['get', '/tracer/public/v1/projects/{project_id}/automation-rules/', 'observe_public_automation_rules_list', 'List automation rules', 'List project automation rules.'],
  ['get', '/tracer/public/v1/projects/{project_id}/automation-rules/{rule_id}/', 'observe_public_automation_rules_read', 'Retrieve automation rule', 'Retrieve a single project automation rule.'],
  ['post', '/tracer/public/v1/projects/{project_id}/automation-rules/{rule_id}/enable/', 'observe_public_automation_rules_enable', 'Enable automation rule', 'Enable a project automation rule.'],
  ['post', '/tracer/public/v1/projects/{project_id}/automation-rules/{rule_id}/disable/', 'observe_public_automation_rules_disable', 'Disable automation rule', 'Disable a project automation rule.'],
  ['get', '/tracer/public/v1/projects/{project_id}/annotation-queues/', 'observe_public_annotation_queues_list', 'List annotation queues', 'List annotation queues linked to the project.'],
  ['get', '/tracer/public/v1/projects/{project_id}/annotation-queues/{queue_id}/items/', 'observe_public_annotation_queue_items_list', 'List annotation queue items', 'List items in a project annotation queue.'],
  ['post', '/tracer/public/v1/projects/{project_id}/annotation-queues/{queue_id}/items/{item_id}/complete/', 'observe_public_annotation_queue_items_complete', 'Complete annotation queue item', 'Mark an annotation queue item complete.'],
  ['get', '/tracer/public/v1/projects/{project_id}/comments/', 'observe_public_comments_list', 'List trace comments', 'List trace and span review comments in the project.'],
  ['get', '/tracer/public/v1/projects/{project_id}/users/', 'observe_public_users_list', 'List observed end users', 'List distinct end-user identifiers observed in project traces.'],
  ['get', '/tracer/public/v1/projects/{project_id}/media/{media_id}/', 'observe_public_media_read', 'Retrieve trace media metadata', 'Retrieve signed access metadata for trace media attachments.'],
  ['get', '/tracer/public/v1/projects/{project_id}/datasets/{dataset_id}/items/', 'observe_public_dataset_items_list', 'List project dataset items', 'List dataset items associated with the project.'],
];

export const OBSERVE_PUBLIC_OPERATIONS = RAW_OPS.map(([method, path, slug, title, description]) => ({
  id: `rest:futureagi/observe-public/${slug}`,
  name: `${method.toUpperCase()} ${path}`,
  slug,
  kind: 'operation',
  module: OBSERVE_PUBLIC_MODULE.id,
  doc: {
    summary: title,
    markdown: `${description} Authenticate with \`X-Api-Key\` and \`X-Secret-Key\`. See also [Public Observe API guide](/docs/api/observe-public).`,
  },
  rest: {
    method,
    path,
    operationId: slug,
    tags: ['observe-public'],
    security: ['ApiKey', 'SecretKey'],
    stability: 'Public',
    parameters: pathParamsOf(path),
    responses: [
      { status: method === 'post' ? '200' : '200', description: 'Success' },
      { status: '401', description: 'Missing or invalid API credentials' },
      { status: '404', description: 'Resource not found' },
    ],
  },
}));
