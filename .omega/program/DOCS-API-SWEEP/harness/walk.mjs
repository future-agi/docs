// Browser walk of the changed API pages: each page in Chromium, Firefox and WebKit at 1280 and 390,
// light and dark. Per view: no page or console error, no horizontal overflow, the method badge, the
// page's error codes rendered, Try it opened, path parameters filled, the base pointed at a local
// mock, Send recorded (method, path, body keys) and no request to api.futureagi.com.
// usage: node walk.mjs <playwright dir> <site url> <out json> <screens dir>
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const [PW_DIR, SITE, OUT, SHOTS] = process.argv.slice(2);
const { chromium, firefox, webkit } = createRequire(path.join(PW_DIR, 'package.json'))('playwright');

// Fix round 1 of r4 docs r3 verify2: every page this round changed, plus createruntest (minItems) and
// update-label (the misattributed 402 citation), and pages whose Try it form now starts with the
// sample's fields because no field is required (add-items, executeruntest, updatepersona).
// Fix round 2 (crash verdict fd373e9b): the key text on every ParamField page (Keys page, not
// "under Settings"), the requirement and UI sentences this round rewrote, and createagentdefinition's
// contact_number sample. `text` may be a list; `body` checks what Send put in the request.
const U = (n) => `550e8400-e29b-41d4-a716-4466554400${n}`;
const PAGES = [
  { path: 'annotations/scores/create-score', method: 'POST', codes: ['400', '404', '409'], text: 'Defaults to human', once: 'Defaults to', body: (b) => (b.value && b.value.rating === 5 ? null : `value ${JSON.stringify(b.value)}`) },
  { path: 'annotations/scores/bulk-create-scores', method: 'POST', codes: ['400', '404', '409'], text: ['Accepted but ignored', 'Holds: scores, errors.'], body: (b) => (Array.isArray(b.scores) && b.scores.length === 2 && b.scores[0].value?.rating === 4 && b.scores[1].label_id && !('notes' in b) ? null : `scores ${JSON.stringify(b.scores)} notes ${'notes' in b}`) },
  { path: 'personas/createpersona', method: 'POST', codes: ['400'], text: ['accent_choices', 'each with a display label', 'Requires language when true'] },
  { path: 'personas/updatepersona', method: 'PATCH', codes: ['403', '404'], text: ['age_group_choices', 'each with a display label', 'does not require language'], path_params: { persona_id: U(20) }, body: (b) => (b.name === 'Updated Persona Name' && b.description ? null : `name ${JSON.stringify(b.name)} description ${JSON.stringify(b.description)}`) },
  { path: 'annotations/items/add-items', method: 'POST', codes: ['400'], text: 'Holds: added, duplicates, errors, queue_status', path_params: { queue_id: U(55) }, body: (b) => (Array.isArray(b.items) && b.items.length === 2 && b.items.every((i) => i.source_type === 'trace' && i.source_id) ? null : `items ${JSON.stringify(b.items)}`) },
  { path: 'personas/listpersonas', method: 'GET', codes: ['400'], text: 'Any other value answers 400' },
  { path: 'dataset-evals/list-dataset-evals', method: 'GET', codes: [], text: 'previously_configured', path_params: { dataset_id: U(41) } },
  { path: 'test-executions/gettestexecutiondetails', method: 'GET', codes: [], text: 'not_between', path_params: { test_execution_id: U(31) } },
  { path: 'scenarios/createscenario', method: 'POST', codes: ['400', '402'], text: ['Synthetic Data', 'is "agent_definition", the default'] },
  { path: 'scenarios/addscenariorowswithai', method: 'POST', codes: ['400', '402', '404'], text: 'Agentic Evaluations', path_params: { scenario_id: U(32) } },
  { path: 'annotations/queues/create-queue', method: 'POST', codes: ['400', '402'], text: 'limit on annotation queues' },
  { path: 'annotations/queues/get-or-create-default', method: 'POST', codes: ['402', '404'], text: 'creating or restoring one' },
  { path: 'annotations/queues/add-label', method: 'POST', codes: ['402', '404'], text: 'Required Labels', path_params: { id: U(50) } },
  { path: 'annotations/queues/update-queue', method: 'PUT', codes: ['403', '404'], text: 'The ID of the annotation queue.', absent: 'Payment Required', path_params: { id: U(51) } },
  { path: 'agent-definitions/fetchassistantfromprovider', method: 'POST', codes: ['400', '402'], text: 'Voice Simulation' },
  { path: 'agent-definitions/createagentdefinition', method: 'POST', codes: [], text: ['does not check the value against a list', 'accepts a request without it for every provider', 'or assistant_id is set'], absent: '+1xxxxxxxxxx' },
  { path: 'agent-versions/createagentversion', method: 'POST', codes: [], text: 'does not check the value against a list', path_params: { agent_id: U(52) } },
  { path: 'custom-eval-configs/create-custom-eval-config', method: 'POST', codes: [], text: 'This endpoint does not check the value' },
  { path: 'custom-eval-configs/update-custom-eval-config', method: 'PATCH', codes: [], text: 'This endpoint does not check the value', path_params: { id: U(53) } },
  { path: 'datasets/add-rows-from-huggingface', method: 'POST', codes: [], text: 'for example train', path_params: { id: U(54) } },
  { path: 'datasets/create-dataset-from-huggingface', method: 'POST', codes: [], text: 'for example train' },
  { path: 'run-tests/executeruntest', method: 'POST', codes: ['402', '403'], text: 'Accepted but ignored.', path_params: { run_test_id: U(30) }, body: (b) => ('select_all' in b ? 'Try it sends select_all' : Array.isArray(b.scenario_ids) && b.simulator_id ? null : `scenario_ids ${JSON.stringify(b.scenario_ids)} simulator_id ${JSON.stringify(b.simulator_id)}`) },
  { path: 'run-tests/createruntest', method: 'POST', codes: ['402', '403'], text: 'Your plan does not include voice simulation', body: (b) => (Array.isArray(b.scenario_ids) && b.scenario_ids.length === 1 ? null : `scenario_ids ${JSON.stringify(b.scenario_ids)}`) },
  { path: 'annotations/labels/update-label', method: 'PUT', codes: ['400', '404'], text: 'cannot be changed after creation', absent: 'Payment Required', path_params: { id: U(43) } },
  { path: 'eval-tasks/update-eval-task', method: 'PATCH', codes: ['400'], text: 'Required in the same request when' },
  { path: 'simulation-analytics/analytics', method: 'GET', codes: [], text: 'Returns aggregated analytics for a simulation run', absent: ['Analytics tab', 'Critical Issues panel', 'Dashboard integration'], auth: false },
  { path: 'annotations/items/get-annotate-detail', method: 'GET', codes: ['403', '404', '409'], text: 'the IDs of the next and previous items', path_params: { queue_id: U(56), item_id: U(57) } },
  { path: 'dataset-evals/create-custom-eval-template', method: 'POST', codes: ['400'], text: 'left out of the eval template lists', absent: 'dashboard UI', expand: true },
  { path: 'run-tests/updateevalconfig', method: 'POST', codes: ['400', '404'], text: 'Required when run is true', path_params: { run_test_id: U(58), eval_config_id: U(59) } },
  // executeruntest's select_all says the generated "Accepted but ignored." since dc72baad (ruling 77).
// Fix round 1 of the r77 verify (2026-10-23): the analytics tables are ParamFields now, the KPI and
  // call-detail fields were re-read against the code, and updatepersona's description has no
  // emptiness claim.
  { path: 'simulation-analytics/runs', method: 'GET', codes: [], text: ['Number of results per page. Defaults to 10.', 'One of run_test_name, execution_id or call_execution_id is required.'], auth: false },
  { path: 'simulation-analytics/metrics', method: 'GET', codes: [], text: 'Returns aggregated metrics for that execution.', auth: false },
  { path: 'test-executions/getkpis', method: 'GET', codes: ['404'], text: ['Average response time in milliseconds.', 'Average agent latency in milliseconds.'], absent: ['Average response time in seconds', 'Average agent latency in seconds'], path_params: { test_execution_id: U(60) } },
  { path: 'test-executions/getcallexecutiondetails', method: 'GET', codes: ['404'], text: ['User interruptions per minute.', 'name the speaker in speaker_role', 'The baseline session or trace ID', 'else the message count of both sides'], path_params: { call_execution_id: U(61) }, expand: true },
  { path: 'datasets/columns/get-column-config', method: 'GET', codes: ['400', '404'], text: 'Names of the tools attached to the run prompt.', path_params: { column_id: U(62) }, expand: true },
  // Ruling 105 (2026-10-23): generated wrapper and path-id sentences render, and no API page carries the
  // Keys page sentence.
  { path: 'annotations/queues/delete-queue', method: 'DELETE', codes: ['404'], text: ['Holds: deleted, archived, queue_id.', 'The ID of the annotation queue.'], absent: ['Keys page', 'The archived queue'], path_params: { id: U(64) } },
  { path: 'annotations/items/skip-item', method: 'POST', codes: ['400', '403', '404'], text: ['Holds: skipped_item_id, next_item.', 'The ID of the queue item.'], absent: ['completed_item_id', 'Keys page'], path_params: { queue_id: U(65), item_id: U(66) } },
  { path: 'run-tests/compareevalsummaries', method: 'GET', codes: ['400', '404'], text: 'execution_ids', path_params: { run_test_id: U(63) } },
];
PAGES.find((p) => p.path === 'personas/updatepersona').absent = ['Non-empty'];
// Fix round 2 of the r77 verify (2026-10-23): the three false glosses and the restricted-to sentence are
// gone, the doubled defaults and lengths are said once, and a title this round grounded in its endpoint.
PAGES.push(
  { path: 'run-tests/getruntestdetails', method: 'GET', codes: [], text: 'Dataset row UUIDs saved on the run test.', absent: 'restricted to', path_params: { run_test_id: U(64) } },
  { path: 'datasets/run-prompt/get-column-values', method: 'POST', codes: [], text: 'Get Column Values', absent: 'Get Run Prompt Column Values' },
  { path: 'run-tests/addevalconfigs', method: 'POST', codes: [], text: 'error_localizer (boolean). Off when omitted.', absent: 'Enables granular error localization', path_params: { run_test_id: U(65) } },
);
// Fix round 1 after ruling 105 (verify after ruling 105): Holds from the serializer (no write-only or
// annotated keys), the aggregation flags and dates as the code has them, the filters that are skipped.
PAGES.push(
  // Ruling 138: the annotated counts are listed and flagged, not left out (see the r138 block below).
  { path: 'annotations/queues/update-status', method: 'POST', codes: [], text: 'The ID of the annotation queue.', absent: ['label_ids', 'annotator_roles'], path_params: { id: U(67) } },
  { path: 'annotations/labels/create-label', method: 'POST', codes: [], text: 'Holds: id, name, type' },
  { path: 'eval-tasks/eval-task-aggregations', method: 'GET', codes: [], text: ['With neither flag true, the response is the task', 'one without the other is answered with 400', 'Without it, an aggregation has no lower bound'], absent: ['At least one of', 'When omitted, no lower bound'] },
);
// Fix round 2 after ruling 105: Holds lists the keys the handler always sends (decided in responseKeys),
// and eval-task-aggregations says what aggregation mode adds.
PAGES.push(
  { path: 'annotations/queues/get-analytics', method: 'GET', codes: [], text: 'Each item holds: user_id, name, completed, last_active.', absent: 'Each item holds: completed.', path_params: { id: U(68) } },
  { path: 'annotations/items/get-annotate-detail', method: 'GET', codes: [], text: 'progress, next_item_id, prev_item_id.', path_params: { queue_id: U(69), item_id: U(70) } },
  { path: 'annotations/bulk/bulk-annotate-spans', method: 'POST', codes: [], text: 'warnings_count, warnings, errors.' },
  { path: 'datasets/create-empty-dataset', method: 'POST', codes: [], text: 'Holds: message, dataset_id, dataset_name, dataset_model_type.' },
);
const also = (path, text, absent) => { const p = PAGES.find((x) => x.path === path); p.text = [...[].concat(p.text), ...[].concat(text)]; p.absent = [...[].concat(p.absent || []), ...[].concat(absent)]; };
also('test-executions/gettestexecutiondetails', 'is skipped, not refused', 'Each object must contain');
also('run-tests/createruntest', ['Dataset row UUIDs. Saved on the run test.', 'Max 255 characters.'], ['restrict execution', 'Cannot exceed 255 characters']);
also('dataset-evals/create-custom-eval-template', 'Saved on the template. Defaults to true.', 'route evaluation requests through the AGI proxy');
also('test-executions/getkpis', [], 'vary by agent type');
also('scenarios/createscenario', 'Max 100 characters.', ['Default: "elevenlabs"', 'Default: "marissa"', '1 to 50 characters']);
also('annotations/queues/add-label', 'Whether this label is required for annotators. Defaults to false.', '(default: false)');
also('eval-tasks/eval-task-aggregations', ['Holds: query_complete, sampled, error, provenance, row_limit, rows_scanned, rows_matched.'], []);
// Ruling 138 (DOCS-API-SWEEP after verify3 of r3): no conditional-presence sentence renders; a key the
// code does not provably always send reads "May be absent or null." (in a Holds, "x may be absent or
// null."), the fill rule's keys "Always included; may be null."; the landing page qualifies the envelope.
also('eval-tasks/eval-task-aggregations', 'Every key but eval_task_id may be absent or null.', ['it also holds aggregation_metadata', 'Present only when']);
also('annotations/queues/update-status', 'label_count, annotator_count, item_count and completed_count may be absent or null.', []);
also('annotations/labels/create-label', 'trace_annotations_count and annotation_count may be absent or null.', []);
also('annotations/queues/get-analytics', 'user_id, name and last_active may be absent or null.', []);
also('annotations/items/get-annotate-detail', 'next_item_id and prev_item_id may be absent or null.', []);
also('annotations/bulk/bulk-annotate-spans', 'warnings and errors may be absent or null.', 'Omitted when');
also('annotations/items/add-items', 'Every key but added, duplicates, errors and queue_status may be absent or null.', []);
also('run-tests/updateevalconfig', ['UUID of the test execution. Always included; may be null.', 'Note on the parallel tasks. Always included; may be null.'], 'Only present when');
also('run-tests/addevalconfigs', 'Non-fatal issues encountered while processing individual configs. May be absent or null.', 'Only present if');
PAGES.push(
  { path: 'annotations/scores/get-scores-for-source', method: 'GET', codes: [], text: 'followed by older span notes from annotators who have none of those. May be absent or null.', absent: ['Only when source_type', 'Every whole-item note written on the span'] },
  { path: 'datasets/columns/get-column-details', method: 'GET', codes: [], text: 'May be absent or null.', absent: 'Absent when the ID', path_params: { dataset_id: U(71) }, expand: true },
  { path: 'datasets/columns/update-column-type', method: 'PUT', codes: ['400'], text: 'With preview: false the column is converted: message is', absent: 'the result is {', path_params: { dataset_id: U(72), column_id: U(73) } },
  { path: 'agent-versions/getversioncallexecutions', method: 'GET', codes: [], text: 'Always completed: the endpoint lists completed calls that have eval outputs.', absent: 'only completed returned', path_params: { agent_id: U(74), version_id: U(75) } },
  { path: 'annotations/labels/list-labels', method: 'GET', codes: [], text: 'trace_annotations_count, annotation_count and output_type may be absent or null.', absent: 'When include_usage_count=true, also includes' },
  { path: 'annotations/queues/list-queues', method: 'GET', codes: [], text: 'label_count, annotator_count, item_count and completed_count may be absent or null.', absent: 'When include_counts=true, also includes' },
  // The landing page: no method badge and no Try it; its text and layout are checked like the rest.
  { path: '', landing: true, method: null, codes: [], text: ['Errors the API raises use a JSON envelope.', 'An unexpected server error can return an HTML 500 response instead', 'The details field may be absent or null.'], absent: ['Errors generated by the platform', 'is included only when'], auth: false },
);
// Ruling 105 item 5 removed the Keys page sentence (a UI claim) from every API page: each page with an
// Authentication section says what the key is, and none names the Keys page or "under Settings". (The
// walk never ran between that ruling and ruling 138, so the old "Keys page" expectation stood here.)
for (const pg of PAGES) {
  if (pg.auth === false) continue;
  pg.text = [...[].concat(pg.text), 'Your Future AGI API key, used to authenticate requests.'];
  pg.absent = [...[].concat(pg.absent || []), 'under Settings', 'Keys page'];
}
// Texts earlier rounds changed after this walk last ran: ruling 105 dropped the tautological glosses
// ("Voice provider.", "Name for the test run."); nested fields sit in collapsibles the walk opens.
also('scenarios/createscenario', 'Defaults to elevenlabs. Max 100 characters.', 'Voice provider. Defaults to elevenlabs.');
for (const p of ['eval-tasks/eval-task-aggregations', 'annotations/queues/get-analytics', 'agent-versions/getversioncallexecutions']) PAGES.find((x) => x.path === p && !x.expand).expand = true;
// Fix round 1 after ruling 138 (verify at 7415476e): the eval summary pages flag the keys their builder sets
// only on some paths (the return rule) and document total_avg, total_choices_avg and avg_score; the case-lead
// and "depends on" wording is gone from eval-stats, annotation-summary, update-column-type and analytics.
const SUMMARY = {
  text: ['total_pass_rate, total_avg and total_choices_avg may be absent or null.', 'avg_score may be absent or null.',
    "Percentage of the template's results that passed across its evaluations, 0 to 100. May be absent or null.",
    'counting a missing avg_score as 0. May be absent or null.', "for the choices in its first evaluation's output. May be absent or null.",
    "Average of the evaluation's numeric scores, each times 100. May be absent or null.", 'the percentiles p5 to p100 of its numeric scores times 100 (score)',
    'or unknown when the template sets none.'],
  absent: ['Pass/Fail templates:', 'Score templates have', 'instead.'],
};
PAGES.push(
  { path: 'run-tests/getevalsummary', method: 'GET', codes: ['401', '404', '500'], ...SUMMARY, path_params: { run_test_id: U(76) }, expand: true },
  { path: 'agent-versions/getversionevalsummary', method: 'GET', codes: ['401', '404', '500'], ...SUMMARY, path_params: { agent_id: U(77), version_id: U(78) }, expand: true },
  { path: 'run-tests/compareevalsummaries', method: 'GET', codes: ['400', '401', '404', '500'], ...SUMMARY, path_params: { run_test_id: U(79) }, expand: true },
  { path: 'datasets/analytics/eval-stats', method: 'GET', codes: ['400', '401', '500'], text: ["Percentage of cells that passed across all the template's evaluations, 0 to 100. May be absent or null.", 'or other keys (choices and reason templates).'], absent: ['Its fields depend on', 'Pass/Fail templates:'], path_params: { dataset_id: U(80) }, expand: true },
  { path: 'datasets/analytics/annotation-summary', method: 'GET', codes: ['400', '401', '403', '500'], text: ['Entries of different label types hold different keys.', 'Average Pearson correlation between annotators, or null.', "each category's count divided by the total of all category counts (categorical labels)"], absent: ['Numeric and star labels carry', 'Categorical labels:', 'Numeric labels:'], path_params: { dataset_id: U(81) }, expand: true },
);
for (const p of PAGES.slice(-5)) { p.text = [...p.text, 'Your Future AGI API key, used to authenticate requests.']; p.absent = [...p.absent, 'under Settings', 'Keys page']; }
also('simulation-analytics/analytics', 'Each entry summarises one eval template, with its evaluations in result.', 'depending on the eval type');
also('datasets/columns/update-column-type', 'Sample values that cannot be converted. May be absent or null.', 'Preview: sample values');
PAGES.find((x) => x.path === 'datasets/columns/update-column-type').expand = true;
// Fix round 2 after ruling 138 (verify at e487b09c): entry and object keys come from the generator over a
// code-cited shape (each flagged), a count names what it counts, and the false analytics key form is gone.
also('annotations/bulk/bulk-annotate-spans', ['Each item holds: record_index, span_id, note_index, error, annotation_error, note_error. Each of them may be absent or null.', 'Number of error entries; one record can add several.'], ['Each entry has', 'Number of records that failed']);
PAGES.find((x) => x.path === 'annotations/bulk/bulk-annotate-spans').expand = true;
also('simulation-analytics/analytics', ['holding its average, or 0 when there is none.', 'A choices evaluation whose calls recorded a choice adds its name'], ['Flat key-value map', 'Keys follow the pattern']);
also('annotations/items/get-annotate-detail', 'Holds: id, name, status, instructions. Each of them may be absent or null.', ['Queue summary with', 'Queue progress with']);
PAGES.find((x) => x.path === 'annotations/items/get-annotate-detail' && !x.expand).expand = true;
also('annotations/queues/get-analytics', 'Per-label value distribution keyed by label UUID. Each value holds: name, type, values. Each of them may be absent or null.', 'Each entry has');
also('datasets/analytics/eval-stats', 'An item may be null, as it is for a template whose output type is none of Pass/Fail, score, choices and reason.', []);
also('test-executions/getcallexecutiondetails', "The call's dataset row, keyed by column name. Each value holds: value, visible, dataset_column_id, dataset_id, column_name, data_type.", "The values of the call's dataset row");
also('datasets/columns/get-column-config', 'Each item holds: id, name. Each of them may be absent or null. May be absent or null.', 'The linked evaluation templates');
PAGES.push(
  { path: 'eval-tasks/get-eval-task', method: 'GET', codes: ['401', '404'], text: ['Stored JSON, [] by default.', 'Your Future AGI API key, used to authenticate requests.'], absent: ['Expanded details for each', 'under Settings', 'Keys page'], path_params: { id: U(82) } },
  { path: 'datasets/analytics/explanation-summary', method: 'GET', codes: ['400', '401', '404', '500'], text: ['The clusters, keyed by evaluation name.', 'Your Future AGI API key, used to authenticate requests.'], absent: ['each cluster carries', 'under Settings', 'Keys page'], path_params: { dataset_id: U(83) }, expand: true },
);
// The value-shape sweep (same round): list-scenarios dataset_column_config, get-scenario agent_type, eval_metrics.
also('test-executions/getcallexecutiondetails', "a pending evaluation's entry is {}.", []);
// Fix round 3 after ruling 138 (verify at 0387c59d): add-items `duplicates` counts repeats within the request,
// and explanation-summary `response` states its empty forms.
also('annotations/items/add-items', 'Number of duplicate items skipped, whether repeated in the request or already in the queue.', 'skipped because they were already in the queue');
also('datasets/analytics/explanation-summary', "[] (or null) until a generation has completed; after that, the last completed generation's clusters, whatever status says.", []);
// Fix round 1 after round 5 (verify at 4da53159): the add-items 413 states its cause, the executeruntest 400 adds
// body validation and the executor's start failure, and eval_aggregation quotes "Evaluation" (no code span).
also('annotations/items/add-items', 'The request lists more items than one add may take; split them into smaller batches.', []);
// Round 6 (verify at a14416a4): the executeruntest 400 causes are stated for the scenario selection
// (scenario_ids, or all of the run's scenarios), as the gate checks them, not for the run's scenarios.
also('run-tests/executeruntest', ["The body is not valid; or the scenario selection (scenario_ids, or all of the test run's scenarios when it is empty or omitted) is empty", 'or the executor could not start the run, in which case its error message is returned.'], ['or the test run has no scenarios, contains scenarios']);
also('eval-tasks/eval-task-aggregations', 'Keys are eval config names ("Evaluation" for an unnamed config).', 'Keys are eval config names (Evaluation');
PAGES.push(
  { path: 'scenarios/listscenarios', method: 'GET', codes: [], text: ['Keyed by column ID; [] when the scenario has no dataset. Each value holds: name, type. Each of them may be absent or null.', 'Your Future AGI API key, used to authenticate requests.'], absent: ['{name, type}', 'under Settings', 'Keys page'], expand: true },
  { path: 'scenarios/getscenario', method: 'GET', codes: [], text: ["The agent definition's type, \"voice\" or \"text\" (\"voice\" when it sets none)", 'Your Future AGI API key, used to authenticate requests.'], absent: ['null if undetermined', 'Raw agent type value', 'under Settings', 'Keys page'], path_params: { scenario_id: U(84) } },
);

// A mock API: records every request and answers 200 {"status": true, "result": {}} with CORS.
const seen = [];
const mock = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
    if (req.method !== 'OPTIONS') seen.push({ method: req.method, url: req.url, body, contentType: req.headers['content-type'] || '' });
    res.writeHead(200, { 'Content-Type': 'application/json', ...cors });
    res.end(req.method === 'OPTIONS' ? '' : '{"status": true, "result": {}}');
  });
});
await new Promise((r) => mock.listen(0, '127.0.0.1', r));
const MOCK = `http://127.0.0.1:${mock.address().port}`;

const results = [];
// WALK_ENGINES=chromium,firefox runs a subset; the results file is rewritten after every view, so a
// stopped walk keeps what it saw.
const wanted = (process.env.WALK_ENGINES || 'chromium,firefox,webkit').split(',');
const engines = Object.fromEntries(Object.entries({ chromium, firefox, webkit }).filter(([n]) => wanted.includes(n)));
const save = () => fs.writeFileSync(OUT, JSON.stringify({ site: SITE, engines: Object.keys(engines), views: results.length, failed: results.filter((r) => r.problems.length).length, results }, null, 1));
for (const [name, engine] of Object.entries(engines)) {
  const browser = await engine.launch({ headless: true });
  for (const width of [1280, 390]) {
    for (const scheme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme });
      for (const pg of PAGES) {
        const page = await context.newPage();
        const errors = [];
        const external = [];
        page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
        page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
        // WALK_DEV=1 (astro dev, node_modules linked from another checkout): Vite refuses the dev
        // toolbar's /@fs/ script outside the project (403). The built site has no dev toolbar, so only
        // that failure is set aside, and only in this mode.
        const failed = [];
        page.on('response', (resp) => { if (resp.status() >= 400) failed.push(resp.url()); });
        page.on('request', (r) => { if (/api\.futureagi\.com/.test(r.url())) external.push(r.url()); });
        const r = { engine: name, width, scheme, page: pg.path, problems: [] };
        try {
          // The trailing slash is the built page itself (a static server answers the bare path with a
          // 301, which WebKit stalled on behind python's http.server on a loaded host).
          const resp = await page.goto(pg.path ? `${SITE}/docs/api/${pg.path}/` : `${SITE}/docs/api/`, { waitUntil: 'load' });
          // 304: Firefox revalidated its cached copy of the built page with the static server (fix round
          // 1 of the r77 verify, 2026-10-23, 7 of 140 Firefox views); the body checks below still run on it.
          if (resp.status() === 304) r.notModified = true;
          else if (resp.status() !== 200) r.problems.push(`status ${resp.status()}`);
          // Nested fields sit in "Show N properties" collapsibles; a reader opens them.
          if (pg.expand) for (const b of await page.locator('.api-collapsible-trigger').all()) await b.click();
          // The site sets typographic apostrophes (an MDX ' renders as \u2019) and quotes (" as \u201c/\u201d);
          // the expectations use ' and ".
          const body = (await page.locator('body').innerText()).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');
          for (const text of [].concat(pg.text)) if (!body.includes(text)) r.problems.push(`text missing: ${text}`);
          for (const code of pg.codes) if (!new RegExp(`\\b${code}\\b`).test(body)) r.problems.push(`error code ${code} not shown`);
          for (const absent of [].concat(pg.absent || [])) if (body.includes(absent)) r.problems.push(`shows ${absent}`);
          if (pg.once && body.split(pg.once).length - 1 !== 1) r.problems.push(`"${pg.once}" shown ${body.split(pg.once).length - 1} times`);
          const optionalStatus = await page.evaluate(() => [...document.querySelectorAll('.fapi-param')].filter((el) => /^\d{3}$/.test((el.querySelector('.fapi-param-name')?.textContent || '').trim()) && el.querySelector('.fapi-param-optional, .fapi-param-required')).length);
          if (optionalStatus) r.problems.push(`${optionalStatus} Errors rows show Optional or Required`);
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          if (overflow > 1) r.problems.push(`horizontal overflow ${overflow}px`);
          const badge = await page.evaluate((m) => [...document.querySelectorAll('main *')].some((el) => el.children.length === 0 && el.textContent.trim() === m), pg.method);
          if (!badge && !pg.landing) r.problems.push(`no ${pg.method} badge`);
          if (scheme === 'light' && (name === 'chromium' || name === 'webkit')) await page.screenshot({ path: path.join(SHOTS, `${name}-${(pg.path || 'index').replace(/\//g, '_')}-${width}.png`) });
          // Try it: open, fill path parameters, point the base at the mock, send.
          const tryIt = page.getByRole('button', { name: /try it/i }).first();
          if (await tryIt.count()) {
            await tryIt.click();
            await page.locator('#api-explorer:not([inert])').waitFor({ timeout: 5000 });
            await page.waitForTimeout(300);
            for (const [key, value] of Object.entries(pg.path_params || {})) {
              const input = page.locator(`#api-explorer .apx-path-input[data-key="${key}"]`).first();
              if (await input.count()) await input.fill(value);
              else r.problems.push(`no input for path parameter ${key}`);
            }
            await page.locator('#api-explorer:not([inert])').waitFor({ timeout: 5000 });
            const base = page.locator('#apx-url-base');
            if (await base.count()) {
              await base.fill(MOCK);
              const before = seen.length;
              await page.locator('#apx-send-top').click();
              await page.waitForTimeout(800);
              const sent = seen.slice(before);
              if (!sent.length) r.problems.push('Send made no request to the mock');
              else {
                r.sent = { method: sent[0].method, url: sent[0].url, keys: (() => { try { return Object.keys(JSON.parse(sent[0].body || '{}')); } catch { return sent[0].contentType; } })() };
                if (sent[0].method !== pg.method) r.problems.push(`Send used ${sent[0].method}`);
                const endpoint = await page.locator('.apg[data-endpoint]').first().getAttribute('data-endpoint');
                const expected = endpoint.replace(/\{([^}]+)\}/g, (_, k) => (pg.path_params || {})[k] ?? `{${k}}`);
                if (sent[0].url.split('?')[0] !== expected) r.problems.push(`Send went to ${sent[0].url}, expected ${expected}`);
                if (/\{[^}]+\}/.test(decodeURIComponent(sent[0].url))) r.problems.push(`unfilled placeholder in ${sent[0].url}`);
                if (Array.isArray(r.sent.keys) && r.sent.keys.some((k) => /[a-z][A-Z]/.test(k))) r.problems.push(`camelCase body key ${r.sent.keys}`);
                if (pg.body) {
                  let parsed = null;
                  try { parsed = JSON.parse(sent[0].body || '{}'); } catch { r.problems.push('Send body is not JSON'); }
                  const bad = parsed && pg.body(parsed);
                  if (bad) r.problems.push(`Send body: ${bad}`);
                  if (parsed && name === 'chromium' && width === 1280 && scheme === 'light') r.body = parsed;
                }
              }
            } else r.tryIt = 'no base URL field';
          } else r.tryIt = 'no Try it button';
        } catch (e) {
          r.problems.push(`exception: ${e.message.split('\n')[0]}`);
        }
        const devOnly = process.env.WALK_DEV === '1' && failed.length && failed.every((u) => /\/@fs\/.*\/dev-toolbar\//.test(u));
        // Chromium and WebKit log the 403; Firefox logs the blocked module with its URL.
        const real = devOnly ? errors.filter((e) => !/^console: Failed to load resource: the server responded with a status of 403/.test(e) && !/\/@fs\/[^"\s]*\/dev-toolbar\/entrypoint\.js/.test(e)) : errors;
        if (devOnly) r.devToolbar403 = failed.length;
        if (real.length) r.problems.push(...real.slice(0, 3));
        if (external.length) r.problems.push(`request to api.futureagi.com: ${external[0]}`);
        results.push(r);
        save();
        await page.close();
      }
      await context.close();
    }
  }
  await browser.close();
}
mock.close();
const failed = results.filter((r) => r.problems.length);
save();
console.log(`${results.length} views, ${failed.length} with problems`);
for (const r of failed.slice(0, 30)) console.log(`${r.engine} ${r.width} ${r.scheme} ${r.page}: ${r.problems.join(' | ')}`);
const noTry = results.filter((r) => r.tryIt);
if (noTry.length) console.log(`Try it not exercised on ${noTry.length} views: ${[...new Set(noTry.map((r) => `${r.page} (${r.tryIt})`))].join(', ')}`);
process.exit(failed.length ? 1 : 0);
