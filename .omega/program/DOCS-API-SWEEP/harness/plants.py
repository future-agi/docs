"""Negative plants for the API checks: apply one edit at a time to a disposable copy of the docs
tree, run api-route-check and api-contract-check, and record whether each plant is caught.

usage: python3 -I plants.py <worktree> <scratch dir> <node bin dir> <out json>
"""
import json
import os
import shutil
import subprocess
import sys

WT, SCRATCH, NODE_BIN, OUT = sys.argv[1:5]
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
    ('method-patch-to-put', A + 'personas/updatepersona.mdx', 'method="PATCH"', 'method="PUT"', 'route'),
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
]

env = {**os.environ, 'PATH': NODE_BIN + os.pathsep + os.environ['PATH']}
copy = os.path.join(SCRATCH, 'plant-tree')
shutil.rmtree(copy, ignore_errors=True)
os.makedirs(copy)
for rel in ['src/lib', 'src/data', 'src/pages/docs/api', 'scripts']:
    shutil.copytree(os.path.join(WT, rel), os.path.join(copy, rel), ignore=shutil.ignore_patterns('node_modules'))
for rel in ['reference.lock.json', 'package.json']:
    shutil.copy(os.path.join(WT, rel), os.path.join(copy, rel))


def run(tool):
    r = subprocess.run(['node', f'scripts/tools/{tool}.mjs'], cwd=copy, env=env, capture_output=True, text=True, timeout=300)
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
    ok = caught[expect] if expect in caught else (caught['route'] or caught['contract'])
    results.append({'id': pid, 'file': rel, 'expect': expect, 'route_exit': route, 'contract_exit': contract, 'caught': ok, 'messages': rmsg + cmsg})
summary = {'baseline': base, 'plants': len(PLANTS), 'caught': sum(1 for r in results if r.get('caught')), 'results': results}
json.dump(summary, open(OUT, 'w'), indent=1)
shutil.rmtree(copy, ignore_errors=True)
print(json.dumps({k: summary[k] for k in ('baseline', 'plants', 'caught')}))
for r in results:
    print(('CAUGHT ' if r.get('caught') else 'MISSED ') + r['id'], r.get('error', ''), (r.get('messages') or [''])[0][:220])
