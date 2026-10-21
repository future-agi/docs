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
import { compareBodyReads, compareBodyReadValue } from './request-compare.mjs';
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
  assert.match(compareBodyReads(fields('Optional freeform notes applied to all scores in the batch.'), contract).join('\n'),
    /body field notes: the serializer accepts it, but the handler does not read it/);
  assert.deepEqual(compareBodyReads(fields('Accepted but ignored.'), contract), []);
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
  const restored = source.replace('Accepted but ignored: no score takes its notes from here. Set `notes` on each item of `scores` instead.', 'Optional freeform notes applied to all scores in the batch.');
  assert.notEqual(restored, source);
  assert.match(run(restored), /body field notes: the serializer accepts it, but the handler does not read it/);
  assert.match(run(source.replace('score_source: "human", notes: "Clear and polite" }\n    ]', 'score_source: "human" }\n    ],\n    notes: "Batch annotation"')), /request body\.notes: the handler does not read this value/);
  assert.match(run(source.replace(/scores: \[[\s\S]*?\n    \]/, 'scores: []')), /request body\.scores: sends 0 item\(s\); the backend requires at least 1/);
});
