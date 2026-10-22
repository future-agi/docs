"""Negative plants for the API checks: apply one edit at a time to a disposable copy of the docs
tree, run api-route-check and api-contract-check, and record whether each plant is caught.

usage: python3 -I plants.py <worktree> <scratch dir> <node bin dir> <out json> [check args ...]

PLANT_IDS=a,b runs a named subset. Check args are passed to both checks (for example --git <future-agi> --ref ea12cc3f44). A plant
whose expected check ends in '@git' is caught only when the checks read a swagger (--git or
--platform); offline it is recorded as not applicable, not as caught.
"""
import json
import os
import shutil
import subprocess
import sys

WT, SCRATCH, NODE_BIN, OUT = sys.argv[1:5]
CHECK_ARGS = sys.argv[5:]
SWAGGER = any(a in ('--git', '--platform', '--swagger') for a in CHECK_ARGS)
A = 'src/pages/docs/api/'
PLANTS = [
    # (id, file, old, new, expected check: 'route' | 'contract' | 'either')
    ('path-field-rename', A + 'personas/updatepersona.mdx', '<ParamField path="persona_id" type="UUID"', '<ParamField path="personaId" type="UUID"', 'route'),
    ('path-field-type-integer', A + 'personas/updatepersona.mdx', '<ParamField path="persona_id" type="UUID"', '<ParamField path="persona_id" type="integer"', 'route'),
    ('tryit-path-rename', A + 'personas/updatepersona.mdx', '{"name": "persona_id", "in": "path"', '{"name": "id", "in": "path"', 'route'),
    ('tryit-path-type-integer', A + 'personas/updatepersona.mdx', '"description": "UUID of the persona to update.", "type": "string"}', '"description": "UUID of the persona to update.", "type": "integer"}', 'route'),
    ('enum-add-tone-loud', A + 'personas/createpersona.mdx', 'Values: `formal`, `casual`, `neutral`. Defaults to `casual`.', 'Values: `formal`, `casual`, `neutral`, `loud`. Defaults to `casual`.', 'contract'),
    ('enum-add-action-replace', A + 'annotations/items/assign-items.mdx', 'or `remove` (remove listed users)', '`remove` (remove listed users), or `replace` (replace every assignment)', 'contract'),
    ('enum-drop-age-13-17', A + 'personas/createpersona.mdx', 'Values: `13-17`, `18-25`', 'Values: `18-25`', 'contract'),
    ('enum-provider-livekit', A + 'agent-definitions/fetchassistantfromprovider.mdx', 'One of `vapi`, `retell`, `eleven_labs`, `bland`, `others`.', 'One of `vapi`, `retell`, `eleven_labs`, `livekit`, `others`.', 'contract'),
    ('select-all-paraphrase-skipped', A + 'run-tests/executeruntest.mdx', 'Accepted for compatibility, but it does not change selection. When `scenario_ids` is non-empty, exactly those scenarios run; when it is empty, all scenarios run.', 'Every scenario runs and the ones listed in `scenario_ids` are skipped.', 'contract'),
    ('select-all-paraphrase-minus', A + 'run-tests/executeruntest.mdx', 'Accepted for compatibility, but it does not change selection. When `scenario_ids` is non-empty, exactly those scenarios run; when it is empty, all scenarios run.', 'When true, all scenarios run, minus the ones in `scenario_ids`.', 'contract'),
    ('select-all-silent', A + 'run-tests/executeruntest.mdx', 'Accepted for compatibility, but it does not change selection. When `scenario_ids` is non-empty, exactly those scenarios run; when it is empty, all scenarios run.', 'Selects every scenario of the test.', 'contract'),
    ('select-all-exact-phrase', A + 'run-tests/executeruntest.mdx', 'Accepted for compatibility, but it does not change selection. When `scenario_ids` is non-empty, exactly those scenarios run; when it is empty, all scenarios run.', 'When true, all scenarios run except those in `scenario_ids` (exclusion mode).', 'contract'),
    ('alias-bare', A + 'custom-eval-configs/list-configs-filtered.mdx', '<ParamField query="project_id" type="string" optional>\n', '<ParamField query="project_id" type="string" optional>\n    Also accepts projectId.\n', 'either'),
    ('alias-pass', A + 'custom-eval-configs/list-configs-filtered.mdx', '<ParamField query="project_id" type="string" optional>\n', '<ParamField query="project_id" type="string" optional>\n    You can also pass `projectId`.\n', 'either'),
    ('alias-exact', A + 'custom-eval-configs/list-configs-filtered.mdx', '<ParamField query="project_id" type="string" optional>\n', '<ParamField query="project_id" type="string" optional>\n    Also accepts `projectId`.\n', 'either'),
    ('sample-num-rows-500', A + 'datasets/add-empty-rows.mdx', 'num_rows: 5', 'num_rows: 500', 'contract'),
    ('prose-num-rows-cap-1000', A + 'datasets/add-empty-rows.mdx', 'must be between `1` and `100`', 'must be between `1` and `1000`', 'contract'),
    ('query-type-boolean', A + 'custom-eval-configs/list-configs-filtered.mdx', '<ParamField query="project_id" type="string" optional>', '<ParamField query="project_id" type="boolean" optional>', 'contract'),
    # Offline the route check refuses it (backend-views.json resolves PATCH); under --git the backend
    # has a PUT route too, and the contract check refuses the drifted view instead.
    ('method-patch-to-put', A + 'personas/updatepersona.mdx', 'method="PATCH"', 'method="PUT"', 'either'),
    ('drop-402-createruntest', A + 'run-tests/createruntest.mdx', '<ParamField name="402" type="Payment Required">', '<ParamField name="499" type="Payment Required">', 'contract'),
    ('drop-403-reruncalls', A + 'test-executions/reruncalls.mdx', '<ParamField name="403" type="Forbidden">', '<ParamField name="499" type="Forbidden">', 'contract'),
    ('drop-402-add-dataset-eval', A + 'dataset-evals/add-dataset-eval.mdx', '<ParamField name="402" type="Payment Required">', '<ParamField name="499" type="Payment Required">', 'contract'),
    # Regression plants the earlier rounds catch.
    ('camelcase-body-field', A + 'personas/createpersona.mdx', '<ParamField body="age_group"', '<ParamField body="ageGroup"', 'contract'),
    ('wrong-default-tone', A + 'personas/createpersona.mdx', 'Values: `formal`, `casual`, `neutral`. Defaults to `casual`.', 'Values: `formal`, `casual`, `neutral`. Defaults to `formal`.', 'contract'),
    ('required-flip-name', A + 'annotations/queues/create-queue.mdx', '<ParamField body="name" type="string" required>', '<ParamField body="name" type="string">', 'contract'),
    ('non-uuid-simulator', A + 'run-tests/executeruntest.mdx', '"simulator_id": "550e8400-e29b-41d4-a716-446655440024"', '"simulator_id": "your-simulator-id"', 'contract'),
    ('drop-secret-key', A + 'personas/createpersona.mdx', '<ParamField name="X-Secret-Key" type="Secret Key" required>', '<ParamField name="X-Other-Key" type="Secret Key" required>', 'contract'),
    ('add-401-health', A + 'health/healthcheck.mdx', '  responseStatusText="OK"\n/>\n', '  responseStatusText="OK"\n/>\n\n<ApiSection title="Errors">\n  <ParamField name="401" type="Unauthorized">No key.</ParamField>\n</ApiSection>\n', 'contract'),
    ('health-key-required', A + 'health/healthcheck.mdx', '<ParamField name="X-Api-Key" type="API Key">', '<ParamField name="X-Api-Key" type="API Key" required>', 'contract'),
    ('add-404-delete-column', A + 'datasets/columns/delete-column.mdx', '<ParamField name="401" type="Unauthorized">Invalid or missing API credentials.</ParamField>', '<ParamField name="401" type="Unauthorized">Invalid or missing API credentials.</ParamField>\n  <ParamField name="404" type="Not Found">No such column.</ParamField>', 'contract'),
    ('page-size-list-scores', A + 'annotations/scores/list-scores.mdx', '{ name: "annotator_id", in: "query", type: "string", required: false, description: "Filter by annotator UUID" }', '{ name: "annotator_id", in: "query", type: "string", required: false, description: "Filter by annotator UUID" },\n    { name: "page_size", in: "query", type: "integer", required: false }', 'either'),
    ('bad-route', A + 'personas/updatepersona.mdx', 'endpoint="/simulate/api/personas/{persona_id}/"', 'endpoint="/simulate/api/persona/{persona_id}/"', 'route'),
    ('enum-add-score-source', A + 'annotations/scores/create-score.mdx', 'One of `human`, `api`, `auto`, `imported`.', 'One of `human`, `api`, `auto`, `imported`, `sdk`.', 'contract'),
    ('enum-source-type-span', A + 'annotations/scores/create-score.mdx', 'One of `dataset_row`, `trace`, `observation_span`', 'One of `dataset_row`, `trace`, `span`', 'contract'),
    # Fix round 1 of r4 docs r3 verify2: the verifier's eight misses and the new classes.
    ('bulk-notes-top-level-restored', A + 'annotations/scores/bulk-create-scores.mdx', 'Accepted but ignored: no score takes its notes from here. Set `notes` on each item of `scores` instead.', 'Optional freeform notes applied to all scores in the batch.', 'contract'),
    ('bulk-notes-tryit', A + 'annotations/scores/bulk-create-scores.mdx', 'score_source: "human", notes: "Clear and polite" }\n    ]', 'score_source: "human" }\n    ],\n    notes: "Batch annotation"', 'contract'),
    ('bulk-scores-empty', A + 'annotations/scores/bulk-create-scores.mdx', '{ label_id: "550e8400-e29b-41d4-a716-446655440005", value: { rating: 4 }, score_source: "human" },\n      { label_id: "550e8400-e29b-41d4-a716-446655440006", value: { selected: ["positive"] }, score_source: "human", notes: "Clear and polite" }', '', 'contract'),
    ('createruntest-empty-scenarios', A + 'run-tests/createruntest.mdx', '"scenario_ids": ["550e8400-e29b-41d4-a716-446655440025"]', '"scenario_ids": []', 'contract'),
    ('create-score-default-api', A + 'annotations/scores/create-score.mdx', '<ParamField body="score_source" type="string">', '<ParamField body="score_source" type="string" default="api">', 'contract'),
    ('alias-works-too', A + 'custom-eval-configs/list-configs-filtered.mdx', '<ParamField query="project_id" type="string" optional>\n', '<ParamField query="project_id" type="string" optional>\n    `projectId` works too.\n', 'either'),
    ('alias-camel-read', A + 'custom-eval-configs/list-configs-filtered.mdx', '<ParamField query="project_id" type="string" optional>\n', '<ParamField query="project_id" type="string" optional>\n    The camelCase form projectId is read as well.\n', 'either'),
    ('list-labels-limit-range-1000-tryit', A + 'annotations/labels/list-labels.mdx', 'description: "Results per page, 1 to 500 (default: 10)"', 'description: "Results per page, 1 to 1000 (default: 10)"', 'contract'),
    ('list-labels-limit-range-1000-field', A + 'annotations/labels/list-labels.mdx', 'Results per page, 1 to 500 (default: 10). A larger', 'Results per page, 1 to 1000 (default: 10). A larger', 'contract'),
    ('createpersona-accent-values-restored', A + 'personas/createpersona.mdx', 'Suggested values: `American`, `Australian`, `Indian`, `Canadian`, `Neutral`. This endpoint does not check the values. `GET /simulate/api/personas/field-options/` returns these values in `accent_choices`, each with a display label. Voice simulation only.', 'Values: `American`, `Australian`, `Indian`, `Canadian`, `Neutral`. Voice simulation only.', 'contract'),
    ('updatepersona-dashboard-restored', A + 'personas/updatepersona.mdx', 'Suggested values: `American`, `Australian`, `Indian`, `Canadian`, `Neutral`. This endpoint does not check the values.', 'The dashboard offers `American`, `Australian`, `Indian`, `Canadian` and `Neutral`. This endpoint does not check the values.', 'contract'),
    ('updatepersona-suggested-extra', A + 'personas/updatepersona.mdx', 'Suggested values: `male`, `female`.', 'Suggested values: `male`, `female`, `other`.', 'contract'),
    ('list-dataset-evals-preset', A + 'dataset-evals/list-dataset-evals.mdx', 'Values: `user`, `previously_configured`.', 'Values: `preset`, `user`, `previously_configured`.', 'contract'),
    ('filters-not-in-between', A + 'test-executions/gettestexecutiondetails.mdx', '`between`, `not_between`, `in`, `not_in`.', '`between`, `not_in_between`, `in`.', 'contract'),
    ('filters-list-type', A + 'test-executions/gettestexecutiondetails.mdx', '`boolean`, `categorical`.', '`boolean`, `list`.', 'contract'),
    ('listpersonas-simulation-chat', A + 'personas/listpersonas.mdx', 'Values: `voice`, `text` (case-insensitive).', 'Values: `voice`, `text`, `chat` (case-insensitive).', 'contract'),
    ('drop-402-create-queue', A + 'annotations/queues/create-queue.mdx', '<ParamField name="402" type="Payment Required">', '<ParamField name="499" type="Payment Required">', 'contract'),
    ('drop-402-fetchassistant', A + 'agent-definitions/fetchassistantfromprovider.mdx', '<ParamField name="402" type="Payment Required">', '<ParamField name="499" type="Payment Required">', 'contract'),
    ('drop-402-createscenario', A + 'scenarios/createscenario.mdx', '<ParamField name="402" type="Payment Required">', '<ParamField name="499" type="Payment Required">', 'contract'),
    ('add-402-update-queue', A + 'annotations/queues/update-queue.mdx', '<ParamField name="403" type="Forbidden">', '<ParamField name="402" type="Payment Required">Plan.</ParamField>\n  <ParamField name="403" type="Forbidden">', 'contract'),
    ('provider-values-restored', A + 'agent-definitions/createagentdefinition.mdx', 'External voice provider, for example `vapi`, `retell`, `eleven_labs`, `livekit`, `livekit_bridge` or `others`.', 'External voice provider. Values: `vapi`, `retell`, `eleven_labs`, `livekit`, `livekit_bridge`, `others`.', 'contract'),
    ('custom-template-output-type-extra', A + 'dataset-evals/create-custom-eval-template.mdx', 'Accepted values: `Pass/Fail`, `score`, `choices`.', 'Accepted values: `Pass/Fail`, `score`, `choices`, `binary`.', 'contract'),
    ('tool-choice-none', A + 'datasets/run-prompt/add-run-prompt-column.mdx', 'Values: `auto`, `required`, or `null`', 'Values: `auto`, `required`, `none`, or `null`', 'contract'),
    ('custom-columns-data-type-extra', A + 'scenarios/createscenario.mdx', 'One of `text`, `boolean`, `integer`,', 'One of `text`, `string`, `boolean`, `integer`,', 'contract'),
    ('hf-split-one-of', A + 'datasets/add-rows-from-huggingface.mdx', 'Data split to import, for example `train`, `test` or `validation`.', 'Data split to import. One of `train`, `test`, `validation`.', 'contract'),
    # Fix round 2 of the crash verdict: the verifier's two remaining misses by their names, and the
    # new classes (UI sentences, requirement prose, sample patterns, defaults shown twice).
    ('update-multilingual-requires-language', A + 'personas/updatepersona.mdx', 'Turns multi-language support on or off. Unlike creating a persona, this endpoint does not require `language` when you set it to `true`.', 'Enables multi-language support. Requires `language` when `true`.', 'contract'),
    ('create-score-value-type-string', A + 'annotations/scores/create-score.mdx', '<ParamField body="value" type="object" required>', '<ParamField body="value" type="string" required>', 'contract@git'),
    ('list-labels-limit-range-1000', A + 'annotations/labels/list-labels.mdx', 'Results per page, 1 to 500 (default: 10). A larger', 'Results per page, 1 to 1000 (default: 10). A larger', 'contract'),
    ('ui-keys-under-settings-restored', A + 'personas/createpersona.mdx', 'Your Future AGI API key, used to authenticate requests. Create keys on the [Keys page](https://app.futureagi.com/dashboard/keys) of the dashboard, which organization Owners and Admins and workspace Admins can open.', 'Your Future AGI API key used to authenticate requests. You can find and manage your API keys in the [Dashboard](https://app.futureagi.com) under Settings.', 'contract'),
    ('ui-secret-key-dashboard-restored', A + 'run-tests/createruntest.mdx', 'Your Future AGI secret key, sent with the API key. Creating a key on the [Keys page](https://app.futureagi.com/dashboard/keys) returns its API key and secret key together.', 'Your Future AGI secret key, used alongside the API key for request authentication. This is generated when you create an API key in the [Dashboard](https://app.futureagi.com).', 'contract'),
    ('ui-dashboard-offers-no-values', A + 'personas/updatepersona.mdx', 'Searchable tags.', 'Searchable tags. The dashboard offers a tag picker.', 'contract'),
    ('ui-analytics-tab-restored', A + 'simulation-analytics/analytics.mdx', 'Returns aggregated analytics for a simulation run: eval scores', 'Returns aggregated analytics for a simulation run. This corresponds to the **Analytics tab** in the FutureAGI UI: eval scores', 'contract'),
    ('ui-visible-ui-dashboard-restored', A + 'dataset-evals/create-custom-eval-template.mdx', 'Saved on the template. A template saved with `false` is left out of the eval template lists, which return only templates where it is `true`. Defaults to `true`.', 'Whether the eval template is visible in the dashboard UI. Defaults to `true`.', 'contract'),
    ('ui-frontmatter-interface', A + 'annotations/items/get-annotate-detail.mdx', 'and the IDs of the next and previous items."', 'and navigation pointers for the annotation interface."', 'contract'),
    ('ui-tryit-param-tab', A + 'simulation-analytics/analytics.mdx', '"description": "UUID of a specific test execution."', '"description": "UUID of a specific test execution, as shown in the Runs tab."', 'contract'),
    ('req-livekit-url-restored', A + 'agent-definitions/createagentdefinition.mdx', 'This endpoint accepts a request without it for every provider, `livekit` and `livekit_bridge` included.', 'Required for `livekit` and `livekit_bridge` providers.', 'contract'),
    ('req-agent-definition-id-restored', A + 'scenarios/createscenario.mdx', 'Required when `source_type` is `"agent_definition"`, the default.', 'Required when `generate_graph` is `true` and `source_type` is `"agent_definition"`.', 'contract'),
    ('req-api-key-outbound-restored', A + 'agent-definitions/createagentdefinition.mdx', 'API key for the external voice provider. Required for a voice agent with `inbound` `false`, unless `provider` is `livekit` or `livekit_bridge`. Also required', 'API key for the external voice provider. Required for outbound agents. Also required', 'contract'),
    ('req-query-condition-changed', A + 'annotations/queues/find-queues-for-source.mdx', 'The source object\'s UUID. Required if `sources` is not provided.', 'The source object\'s UUID. Required if `project_id` is not provided.', 'contract'),
    ('req-requirement-dropped', A + 'run-tests/updateevalconfig.mdx', 'Required when `run` is `true`.', 'Used when `run` is `true`.', 'contract'),
    ('pattern-contact-number-x', A + 'agent-definitions/createagentdefinition.mdx', 'contact_number: "+14155551234",', 'contact_number: "+1xxxxxxxxxx",', 'contract'),
    ('default-twice-score-source', A + 'annotations/scores/create-score.mdx', '<ParamField body="score_source" type="string">', '<ParamField body="score_source" type="string" default="human">', 'contract'),
]

# PLANT_IDS=a,b runs only those plants (the slow --git mode on a named subset).
ONLY = [x for x in os.environ.get('PLANT_IDS', '').split(',') if x]
if ONLY:
    PLANTS = [p for p in PLANTS if p[0] in ONLY]
    missing = set(ONLY) - {p[0] for p in PLANTS}
    if missing:
        sys.exit(f'unknown plant ids: {sorted(missing)}')
env = {**os.environ, 'PATH': NODE_BIN + os.pathsep + os.environ['PATH']}
copy = os.path.join(SCRATCH, 'plant-tree')
shutil.rmtree(copy, ignore_errors=True)
os.makedirs(copy)
for rel in ['src/lib', 'src/data', 'src/pages/docs/api', 'scripts']:
    shutil.copytree(os.path.join(WT, rel), os.path.join(copy, rel), ignore=shutil.ignore_patterns('node_modules'))
for rel in ['reference.lock.json', 'package.json']:
    shutil.copy(os.path.join(WT, rel), os.path.join(copy, rel))


def run(tool):
    r = subprocess.run(['node', f'scripts/tools/{tool}.mjs', *CHECK_ARGS], cwd=copy, env=env, capture_output=True, text=True, timeout=300)
    return r.returncode, [l for l in (r.stdout + r.stderr).splitlines() if 'mismatch' in l][:4]


base = {t: run(t)[0] for t in ('api-route-check', 'api-contract-check')}
results = []
for pid, rel, old, new, expect in PLANTS:
    f = os.path.join(copy, rel)
    text = open(f).read()
    if text.count(old) != 1:
        results.append({'id': pid, 'error': f'old string found {text.count(old)} times'})
        continue
    open(f, 'w').write(text.replace(old, new))
    route, rmsg = run('api-route-check')
    contract, cmsg = run('api-contract-check')
    open(f, 'w').write(text)
    caught = {'route': route == 1, 'contract': contract == 1}
    check = expect.split('@')[0]
    ok = caught[check] if check in caught else (caught['route'] or caught['contract'])
    row = {'id': pid, 'file': rel, 'expect': expect, 'route_exit': route, 'contract_exit': contract, 'caught': ok, 'messages': rmsg + cmsg}
    if expect.endswith('@git') and not SWAGGER:
        row['not_applicable'] = 'needs a swagger (--git or --platform); the Reference data drops the mark it reads'
    results.append(row)
applicable = [r for r in results if not r.get('not_applicable')]
summary = {'args': CHECK_ARGS, 'baseline': base, 'plants': len(PLANTS), 'applicable': len(applicable), 'caught': sum(1 for r in applicable if r.get('caught')), 'results': results}
json.dump(summary, open(OUT, 'w'), indent=1)
shutil.rmtree(copy, ignore_errors=True)
print(json.dumps({k: summary[k] for k in ('args', 'baseline', 'plants', 'applicable', 'caught')}))
for r in results:
    tag = 'N/A    ' if r.get('not_applicable') else 'CAUGHT ' if r.get('caught') else 'MISSED '
    print(tag + r['id'], r.get('error', ''), (r.get('messages') or [''])[0][:220])
