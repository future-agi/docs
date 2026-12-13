// The body keys a handler reads after validation are a contract of their own (body-reads.mjs).
// Launch-review finding (r4 docs r3 verify2, P2): bulk-create-scores documented a top-level `notes`
// "applied to all scores in the batch"; BulkCreateScoresSerializer accepts it, but
// ScoreViewSet.bulk_create reads only scores[].notes, so every score was saved without notes. The
// reader read `score_data.get("notes")` as the top-level field (the loop variable was taken for the
// body itself), and `_resolve_queue_item(data.get("queue_item_id"), ...)` counted as handing the whole
// body to a helper, so the handler had no contract and the check compared nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bodyAliases, bodyReadContract, bodyReadsFromSource, dynamicReads, normalise, wholeMappingCalls } from './body-reads.mjs';
import { compareBodyReadValue } from './request-compare.mjs';
import { unreadFields } from './field-facts.mjs';
import { renderTemplates } from './templates.mjs';
import { edited } from './page-fixture.mjs';
import { checkContracts, loadEvidence, loadViews } from '../../../scripts/tools/api-contract-check.mjs';
import { loadBackendSource } from '../../../scripts/tools/api-backend-source.mjs';
import { requestsFromReference } from './request-contract.mjs';
import { contractsFromReference, schemaLookupFromReference } from './backend-contract.mjs';
import { readPageContract } from './page-contract.mjs';
import { readPageRequest } from './page-request.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

// The shape of origin/dev's ScoreViewSet.bulk_create (model_hub/views/scores.py).
const BULK = `    def bulk_create(self, request):
        """Create multiple scores on a single source (provided in config)."""
        data = request.validated_data

        source_type = data["source_type"]
        span_notes = data.get("span_notes")  # None when field was not sent
        queue_item = _resolve_queue_item(
            data.get("queue_item_id"),
            source_type,
            request.organization,
        )
        label_ids = [score_data["label_id"] for score_data in data["scores"]]
        for score_data in data["scores"]:
            value = score_data["value"]
            per_score_notes = (
                score_data.get("notes", "") if label.allow_notes else ""
            )
        return self._gm.success_response({})
`;

test('a loop over a body list reads its items, and a helper given one value keeps the contract', () => {
  const src = normalise(BULK);
  assert.doesNotMatch(src, /provided in config|None when field/, 'docstrings and comments are not code');
  const aliases = bodyAliases(src);
  assert.equal(aliases.get('data'), '');
  assert.equal(aliases.get('score_data'), 'scores');
  // data.get("queue_item_id") is one value, not the body; source_type (one field) handed on is opaque.
  const handed = wholeMappingCalls(src, [...aliases.keys()]);
  assert.deepEqual(handed.filter((c) => aliases.get(c.root) === ''), []);
  assert.deepEqual(handed.map((c) => c.root), ['source_type']);
  const c = bodyReadsFromSource(BULK);
  assert.ok(c?.complete);
  assert.ok(c.reads.includes('scores.notes'));
  assert.ok(!c.reads.includes('notes'), 'the top-level notes is never read');
});

test('a top-level field the handler drops must say it is ignored, and Try it must not send it', () => {
  const contract = bodyReadsFromSource(BULK);
  const fields = (description) => [
    { path: 'source_type', description: '' }, { path: 'scores', description: '' },
    { path: 'scores.notes', description: '' }, { path: 'notes', description },
  ];
  // Ruling 77: the field is ignored structurally (field-facts.mjs), so the generator renders its one
  // fixed sentence and the truth gate refuses any other text (truth-gate.test.mjs).
  assert.deepEqual([...unreadFields(fields(''), contract)], ['notes']);
  assert.deepEqual(renderTemplates({ ignored: true, use: 'scores.notes' }), ['Accepted but ignored', 'Set `notes` on each item of `scores` instead']);
  assert.match(compareBodyReadValue({ source_type: 'trace', notes: 'x' }, contract).join('\n'), /request body\.notes: the handler does not read this value/);
});

test('whole-body hand-offs and key reads that name no key claim nothing; a part handed on is opaque', () => {
  assert.equal(bodyReadsFromSource('    def post(self, request):\n        data = request.validated_data\n        x = data["a"]\n        save(**data)\n'), null);
  assert.equal(bodyReadsFromSource('    def post(self, request):\n        data = request.validated_data\n        x = data["a"]\n        helper(data)\n'), null);
  assert.equal(bodyReadsFromSource('    def post(self, request):\n        data = request.validated_data\n        for k in data:\n            x = data[k]\n        y = data["a"]\n'), null);
  const part = bodyReadsFromSource('    def post(self, request):\n        data = request.validated_data\n        config = data["config"]\n        Column(**config)\n        n = data["name"]\n');
  assert.deepEqual(part.opaque, ['config']);
  assert.ok(part.reads.includes('config') && part.reads.includes('name'));
  const dyn = normalise('    def post(self, request):\n        data = request.validated_data\n        cfg = data["config"]\n        v = cfg[field]\n');
  assert.deepEqual(dynamicReads(dyn, bodyAliases(dyn)), ['cfg']);
});

test('a function given the bare request keeps the contract only when it never reads the body', () => {
  const files = {
    'v.py': `def _org(request):\n    return request.user.organization\n\n\ndef _body(request):\n    return request.data.get("x")\n\n\nclass V(APIView):\n    def post(self, request):\n        data = request.validated_data\n        org = _org(request)\n        n = data["name"]\n        return ok()\n\n    def put(self, request):\n        data = request.validated_data\n        b = _body(request)\n        n = data["name"]\n        return ok()\n`,
  };
  const readFile = (p) => { if (!(p in files)) throw new Error(p); return files[p]; };
  const view = (handler) => ({ validates: { request: true }, handlerFrom: 'v.py:V', handler });
  assert.deepEqual(bodyReadContract(readFile, view('post'))?.reads, ['name']);
  assert.equal(bodyReadContract(readFile, view('put')), null, '_body reads request.data, so the reads are unknown');
});

test('the committed bulk-create-scores contract and page; the r4 verify2 plant is caught', () => {
  const rel = 'src/pages/docs/api/annotations/scores/bulk-create-scores.mdx';
  const views = loadViews(ROOT).pages;
  const c = views[rel].bodyContract;
  assert.ok(c?.complete && c.reads.includes('scores.notes') && !c.reads.includes('notes'));
  const b = loadBackendSource({ root: ROOT });
  const evidence = loadEvidence(ROOT);
  const run = (text) => checkContracts(
    [{ rel, ...readPageContract(text, rel), request: readPageRequest(text, rel) }],
    contractsFromReference(b.doc), { pages: { [rel]: evidence.pages[rel] } }, null, schemaLookupFromReference(b.doc),
    { requests: requestsFromReference(b.doc), views },
  ).problems.join('\n');
  const source = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  assert.equal(run(source), '');
  // The restored r4 verify2 sentence fails the truth gate (ruling 77): notes carries only its generated sentences.
  const restored = edited('annotations/scores/bulk-create-scores.mdx', 'Accepted but ignored. Set `notes` on each item of `scores` instead.', 'Optional freeform notes applied to all scores in the batch.');
  assert.match(restored, /body\.notes: the generator renders "Accepted but ignored\." from the code facts, and the description does not have it/);
  assert.match(run(source.replace('score_source: "human", notes: "Clear and polite" }\n    ]', 'score_source: "human" }\n    ],\n    notes: "Batch annotation"')), /request body\.notes: the handler does not read this value/);
  assert.match(run(source.replace(/scores: \[[\s\S]*?\n    \]/, 'scores: []')), /request body\.scores: sends 0 item\(s\); the backend requires at least 1/);
});

// Fix round 2 (verdict P3: few pages had a body contract): a mapping handed whole to a function
// the reader can resolve is followed, with the parameter it binds to standing for the same path.
test('a helper given the whole body is followed; one that lets it escape claims nothing', () => {
  const files = {
    'futureagi/app/__init__.py': '',
    'futureagi/app/h.py': [
      'def apply(obj, validated, *, org):',
      '    if "name" in validated:',
      '        obj.name = validated.get("name")',
      '    if "mapping" not in validated:',
      '        return obj',
      '    obj.mapping = validated["mapping"]',
      '    return obj',
      '',
      '',
      'def leak(data):',
      '    return data',
      '',
      '',
      'def pick(validated_data):',
      '    out = {}',
      '    allowed = ["filters", "spans_limit"]',
      '    for field in allowed:',
      '        value = validated_data.get(field)',
      '        if value is not None:',
      '            out[field] = value',
      '    return out',
      '',
    ].join('\n'),
    'futureagi/app/v.py': [
      'from app.h import apply, leak, pick',
      '',
      '',
      'class V(APIView):',
      '    def post(self, request):',
      '        validated = request.validated_data',
      '        run = validated.get("run")',
      '        apply(thing, validated, org=1)',
      '        return ok()',
      '',
      '    def put(self, request):',
      '        validated = request.validated_data',
      '        run = validated.get("run")',
      '        leak(validated)',
      '        return ok()',
      '',
      '    def patch(self, request):',
      '        data = request.validated_data',
      '        kind = data["kind"]',
      '        fields = self._fields(data)',
      '        return ok()',
      '',
      '    def _fields(self, validated_data):',
      '        return pick(validated_data)',
      '',
      '    def delete(self, request):',
      '        task_id = self.request.data.get("task_id")',
      '        serializer = EditSerializer(data=self.request.data)',
      '        data = serializer.validated_data',
      '        kind = data["kind"]',
      '        return ok()',
      '',
    ].join('\n'),
  };
  const readFile = (p) => { if (!(p in files)) throw new Error(p); return files[p]; };
  const view = (handler) => ({ validates: { request: true }, handlerFrom: 'futureagi/app/v.py:V', handler });
  assert.deepEqual(bodyReadContract(readFile, view('post'))?.reads, ['mapping', 'name', 'run']);
  assert.equal(bodyReadContract(readFile, view('put')), null, 'leak returns the body, so its reads are unknown');
  assert.deepEqual(bodyReadContract(readFile, view('patch'))?.reads, ['filters', 'kind', 'spans_limit'], 'two levels: _fields hands the body to pick, which reads its literal key list');
  assert.deepEqual(bodyReadContract(readFile, view('delete'))?.reads, ['kind', 'task_id'], 'self.request.data is the body; a second serializer only validates it');
});

test('a key looped over a list of string literals names those keys', () => {
  const src = normalise('    def post(self, request):\n        data = request.validated_data\n        for f in ("a", "b"):\n            x = data.get(f)\n        y = data["c"]\n');
  assert.deepEqual(bodyReadsFromSource(src)?.reads, ['a', 'b', 'c']);
  assert.deepEqual(dynamicReads(src, bodyAliases(src)).length, 1, 'without the loop keys the read is dynamic');
});

// Launch-review finding (r4 docs r3 verify3, P2): createscenario's add_persona_automatically was
// documented as "Automatically assign diverse personas"; nothing reads it. CreateScenarioView.post
// hands validated_data to Temporal starters (re-exported by a package __init__), which wrap it in a
// dataclass; the activity, named by a string, unwraps it and calls a helper through
// otel_sync_to_async(fn)(args). The page had no body contract, so the check compared nothing.
const CARRIER_FILES = {
  'futureagi/app/__init__.py': '',
  'futureagi/tq/__init__.py': 'from tq.client import (  # starters (v2)\n    start_create_sync,\n)\n',
  'futureagi/tq/types.py': [
    'from dataclasses import dataclass', '', '', '@dataclass', 'class CreateInput:', '    """Input."""', '', '    user_id: str',
    '    validated_data: Dict[str, Any]  # Serializer validated data', '    scenario_id: str', '',
  ].join('\n'),
  'futureagi/tq/client.py': [
    'from tq.types import (  # Scenario types (v2+v3)', '    CreateInput,', ')', '', '',
    'def start_create_sync(user_id, validated_data, scenario_id, *, task_queue="x"):',
    '    start_workflow_sync(Wf, CreateInput(user_id=user_id, validated_data=validated_data, scenario_id=scenario_id), workflow_id="w")',
    '    return "w"', '',
  ].join('\n'),
  'futureagi/tq/workflows.py': [
    'from tq.types import CreateInput', '', '', 'class Wf:', '    async def run(self, input: CreateInput) -> Out:',
    '        return await workflow.execute_activity("create_activity", input, start_to_close_timeout=1)', '',
  ].join('\n'),
  'futureagi/tq/activities.py': [
    'from tq.types import CreateInput', '', '',
    'def _create_sync(user_id, scenario_id, validated_data: dict) -> dict:',
    '    kind = validated_data.get("source_type", "agent_definition")',
    '    rows = validated_data.get("no_of_rows", 20)',
    '    return {"status": "COMPLETED"}', '', '',
    'async def create_activity(input: CreateInput) -> Out:',
    '    activity.logger.info(f"creating {input.scenario_id}")',
    '    result = await otel_sync_to_async(_create_sync, thread_sensitive=False)(input.user_id, input.scenario_id, input.validated_data)',
    '    return result', '',
  ].join('\n'),
  'futureagi/app/v.py': [
    'from tq import start_create_sync', '', '', 'class V(APIView):', '    def post(self, request):',
    '        validated_data = request.validated_data', '        scenario = self._temp(request, validated_data)',
    '        start_create_sync(user_id=request.user.id, validated_data=validated_data, scenario_id=str(scenario.id))',
    '        return ok()', '',
    '    def _temp(self, request, validated_data):', '        org = request.user.organization',
    '        return Scenario.objects.create(name=validated_data["name"], organization=org)', '',
  ].join('\n'),
};
const carrierReader = (files) => {
  const readFile = (p) => { if (!(p in files)) throw new Error(p); return files[p]; };
  readFile.grep = (word) => Object.keys(files).filter((f) => new RegExp(String.raw`\b${word}\b`).test(files[f]));
  return readFile;
};
const carrierView = { validates: { request: true }, handlerFrom: 'futureagi/app/v.py:V', handler: 'post' };

test('a body carried to a Temporal activity in a dataclass is read there; the unread field fails', () => {
  const c = bodyReadContract(carrierReader(CARRIER_FILES), carrierView);
  assert.deepEqual(c?.reads, ['name', 'no_of_rows', 'source_type'], 'the activity helper reached through otel_sync_to_async(fn)(args) counts');
  const fields = [{ path: 'name' }, { path: 'no_of_rows' }, { path: 'add_persona_automatically', description: 'Automatically assign diverse personas. Default: `false`.' }];
  assert.deepEqual([...unreadFields(fields, c)], ['add_persona_automatically']);
  assert.deepEqual(compareBodyReadValue({ name: 'x', add_persona_automatically: false }, c), ["Try it's request body.add_persona_automatically: the handler does not read this value"]);
});

test('a carrier the reader cannot follow, or no word search, claims nothing', () => {
  const leaky = { ...CARRIER_FILES, 'futureagi/tq/activities.py': CARRIER_FILES['futureagi/tq/activities.py'].replace('    return result', '    stash(input)\n    return result') };
  assert.equal(bodyReadContract(carrierReader(leaky), carrierView), null, 'the carrier handed to an unknown function');
  const wrapped = { ...CARRIER_FILES, 'futureagi/tq/activities.py': CARRIER_FILES['futureagi/tq/activities.py'].replace('otel_sync_to_async(_create_sync, thread_sensitive=False)', 'getattr(mod, name)') };
  assert.equal(bodyReadContract(carrierReader(wrapped), carrierView), null, 'a wrapper whose function is not a name');
  const plain = (p) => { if (!(p in CARRIER_FILES)) throw new Error(p); return CARRIER_FILES[p]; };
  assert.equal(bodyReadContract(plain, carrierView), null, 'without readFile.grep the readers cannot be found');
  const seen = new Set();
  bodyReadContract(plain, carrierView, 5, seen);
  assert.deepEqual([...seen], ['name'], 'bodySeen still has what the followed code read by name');
});

test('literal key lists: a keyword argument is not one, and each loop reads its own list', () => {
  const src = normalise([
    '    def post(self, request):', '        validated = request.validated_data',
    '        update_fields = ["agent_name", "model"]', '        for field in update_fields:',
    '            if field in validated:', '                setattr(agent, field, validated[field])',
    '        version.save(update_fields=["configuration_snapshot"])', '',
  ].join('\n'));
  assert.deepEqual(bodyReadsFromSource(src)?.reads, ['agent_name', 'model'], 'createagentversion: save(update_fields=[...]) does not replace the list');
  const copy = normalise('    def post(self, request):\n        data = request.validated_data.copy()\n        a = data.pop("tags", [])\n        b = data.setdefault("config", {})\n');
  assert.deepEqual(bodyReadsFromSource(copy)?.reads, ['config', 'tags'], 'a shallow copy is the body; pop and setdefault read a key');
});

test('without a complete contract, a documented field no followed code reads by name must cite its reader', async () => {
  const { compareUnseenReads } = await import('./request-compare.mjs');
  const view = { symbol: 'V.post', bodySeen: ['filters', 'project'] };
  const fields = [{ path: 'project' }, { path: 'filters' }, { path: 'name' }, { path: 'evals' }];
  assert.deepEqual(compareUnseenReads(fields, view, { evals: { read: true } }).map((p) => p.split(':')[0]), ['body field name']);
  assert.deepEqual(compareUnseenReads(fields, { ...view, bodyContract: { complete: true, reads: [] } }), [], 'a complete contract is field-facts unreadFields\'s job');
  assert.deepEqual(compareUnseenReads(fields, { symbol: 'V.post' }), [], 'no bodySeen (a DRF-handled page): nothing to compare');
  // The committed views: every custom handler without a contract records what it reads by name.
  const views = loadViews(ROOT).pages;
  const missing = Object.entries(views).filter(([, v]) => v.validates?.request && v.handlerFrom !== 'rest_framework' && !v.bodyContract && !Array.isArray(v.bodySeen));
  assert.deepEqual(missing.map(([rel]) => rel), []);
  assert.ok(views['src/pages/docs/api/scenarios/createscenario.mdx'].bodyContract?.complete, 'createscenario has a contract now');
  assert.ok(!views['src/pages/docs/api/scenarios/createscenario.mdx'].bodyContract.reads.includes('add_persona_automatically'));
});
