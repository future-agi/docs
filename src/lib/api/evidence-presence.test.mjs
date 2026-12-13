// Presence in code-cited response shapes (evidence-presence.mjs): the verify after ruling 138 found every
// key of the 29 code-cited shapes treated as always sent (finding 1, P2) and the per-evaluation shape
// missing avg_score (finding 4, P3). These pin the marks' form offline and the return rule under --git.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evidenceObjects, evidencePresenceProblems } from './evidence-presence.mjs';
import { parseCompactShape } from './contract-compare.mjs';
import { presenceOf, wrapperOf } from './response-holds.mjs';

const F = 'futureagi/simulate/utils/eval_summary.py';
const SRC = [
  'def summary(template, stats):',
  '    result = {"name": template.name, "result": stats}',
  '    if template.kind == "Pass/Fail":',
  '        result["total_pass_rate"] = 1',
  '    return result',
  '',
  '',
  'def config_stats(cfg, outputs):',
  '    if not outputs:',
  '        return {"name": cfg.name, "output": {}}',
  '    return {"name": cfg.name, "output": outputs, "avg_score": 1}',
].join('\n');
const read = (f) => { if (f === F) return SRC; throw new Error('no file'); };
const proof = [
  { file: F, symbol: 'summary', needle: '"name": template.name' }, { file: F, symbol: 'summary', needle: 'result["total_pass_rate"] = 1' },
  { file: F, symbol: 'summary', needle: '"result": stats' }, { file: F, symbol: 'config_stats', needle: '"avg_score": 1' },
];
const inner = (o = {}) => ({ object: { name: 'string', output: 'any', avg_score: 'number' }, maybe: ['avg_score'], builder: { file: F, symbol: 'config_stats' }, ...o });
const shape = (top = {}, nested = {}) => ({ object: { status: 'boolean', result: { array: { object: { name: 'string', result: { array: inner(nested) }, total_pass_rate: 'number' }, maybe: ['total_pass_rate'], builder: { file: F, symbol: 'summary' }, ...top } } } });

test('a correct mark passes offline and under --git; maybe becomes the shape\'s optional, which Holds and the field flag', () => {
  const response = { shape: shape(), proof };
  assert.deepEqual(evidencePresenceProblems('p.mdx', response), []);
  assert.deepEqual(evidencePresenceProblems('p.mdx', response, read), []);
  const parsed = parseCompactShape(response.shape);
  const item = parsed.props.result.items;
  assert.deepEqual(item.optional, ['total_pass_rate']);
  assert.deepEqual(wrapperOf(parsed.props.result), { mode: 'item', keys: ['name', 'result', 'total_pass_rate'], maybe: ['total_pass_rate'] });
  assert.equal(presenceOf(parsed, 'result.total_pass_rate'), 'maybe');
  assert.equal(presenceOf(parsed, 'result.name'), null);
  assert.equal(presenceOf(parsed, 'result.result.avg_score'), 'maybe');
  assert.deepEqual(evidenceObjects(response.shape).map((o) => o.at), ['(top)', 'result[]', 'result[].result[]']);
});

test('offline: a key documented as always sent with no builder, a maybe naming no key, a builder no proof cites', () => {
  const noBuilder = shape({ builder: undefined });
  delete noBuilder.object.result.array.builder;
  assert.match(evidencePresenceProblems('p.mdx', { shape: noBuilder, proof }).join('\n'), /result\[\]: "name", "result" would be documented as always sent, and the object names no builder/);
  assert.match(evidencePresenceProblems('p.mdx', { shape: shape({ maybe: ['total_pass_rate', 'nope'] }), proof }).join('\n'), /maybe names "nope", which is not one of its keys/);
  assert.match(evidencePresenceProblems('p.mdx', { shape: shape({ builder: { file: F, symbol: 'other' } }), proof }).join('\n'), /the builder .* other is cited by no proof/);
  assert.match(evidencePresenceProblems('p.mdx', { shape: shape({ builder: { file: F } }), proof }).join('\n'), /builder must be \{ file, symbol \}/);
  // Every key in maybe needs no builder.
  const allMaybe = shape({ maybe: ['name', 'result', 'total_pass_rate'] });
  delete allMaybe.object.result.array.builder;
  assert.deepEqual(evidencePresenceProblems('p.mdx', { shape: allMaybe, proof }), []);
});

test('--git: a key set only on some paths and not in maybe fails (the P2 class)', () => {
  const p = evidencePresenceProblems('p.mdx', { shape: shape({ maybe: [] }), proof }, read).join('\n');
  assert.match(p, /result\[\]: "total_pass_rate" is not in every object summary returns on success .*set only on some paths.*list it in "maybe"/);
});

test('--git: a key a success return builds and the shape leaves out fails (finding 4: avg_score), and an invented key fails', () => {
  const dropped = shape({}, { object: { name: 'string', output: 'any' }, maybe: [] });
  assert.match(evidencePresenceProblems('p.mdx', { shape: dropped, proof }, read).join('\n'), /result\[\]\.result\[\]: config_stats returns "avg_score" on a success path, and the shape leaves it out/);
  const invented = shape({}, { object: { name: 'string', output: 'any', avg_score: 'number', restored: 'boolean' }, maybe: ['avg_score', 'restored'] });
  assert.match(evidencePresenceProblems('p.mdx', { shape: invented, proof }, read).join('\n'), /no success return of config_stats builds "restored"/);
  assert.match(evidencePresenceProblems('p.mdx', { shape: shape({ builder: { file: F, symbol: 'gone' } }), proof: [...proof, { file: F, symbol: 'gone', needle: 'x' }] }, read).join('\n'), /gone is not a function of/);
});

test('the envelope and the paginator\'s own keys need no builder; the extra of a named schema is read like an object', () => {
  const env = { object: { status: 'boolean', result: 'string' } };
  assert.deepEqual(evidencePresenceProblems('p.mdx', { shape: env, proof: [] }), []);
  const page = { object: { count: 'integer', next: 'any', previous: 'any', results: { array: 'any' }, total_pages: 'integer' } };
  const pp = [{ file: 'futureagi/tfc/utils/pagination.py', symbol: 'ExtendedPageNumberPagination.get_paginated_response', needle: 'response.data["total_pages"] = total_pages' }];
  assert.match(evidencePresenceProblems('p.mdx', { shape: page, proof: pp }).join('\n'), /\(top\): "total_pages" would be documented as always sent/);
  const extra = { schema: 'Agent', extra: { versions: 'any' } };
  assert.match(evidencePresenceProblems('p.mdx', { shape: extra, proof: [] }).join('\n'), /\(top\): "versions" would be documented as always sent/);
  const lookup = () => ({ kind: 'object', props: { id: { kind: 'string' } }, required: ['id'], optional: ['id'] });
  assert.deepEqual(parseCompactShape({ schema: 'Agent', extra: { versions: 'any' }, maybe: ['versions'] }, lookup).optional, ['id', 'versions']);
});

// Fix round 2 after ruling 138 (verify finding 1, P2): an array's entry keys move from hand sentences to
// a code-cited shape, which overrides the shape of a key the swagger already declares (`errors`: an array
// of any). Such a key keeps the schema's presence; a key the schema does not declare still needs a builder.
test('an extra key the named schema declares refines its shape and keeps the schema\'s presence', () => {
  const lookup = (name) => {
    if (name !== 'BulkResult') throw new Error(`no schema ${name}`);
    return { kind: 'object', props: { message: { kind: 'string' }, errors: { kind: 'array', items: { kind: 'any' } } }, required: ['message'], optional: ['errors'] };
  };
  const refine = { object: { status: 'boolean', result: { schema: 'BulkResult', extra: { errors: { array: { object: { record_index: 'integer', span_id: 'string' }, maybe: ['record_index', 'span_id'] } } } } } };
  assert.deepEqual(evidencePresenceProblems('p.mdx', { shape: refine, proof: [] }, null, undefined, lookup), []);
  // Without the schemas (or for a key the schema lacks) the old rule stands: a builder, or "maybe".
  assert.match(evidencePresenceProblems('p.mdx', { shape: refine, proof: [] }).join('\n'), /result: "errors" would be documented as always sent/);
  const added = { object: { status: 'boolean', result: { schema: 'BulkResult', extra: { invented: 'integer' } } } };
  assert.match(evidencePresenceProblems('p.mdx', { shape: added, proof: [] }, null, undefined, lookup).join('\n'), /result: "invented" would be documented as always sent/);
  // An entry key nothing proves always sent still needs "maybe".
  const unflagged = { object: { status: 'boolean', result: { schema: 'BulkResult', extra: { errors: { array: { object: { record_index: 'integer' } } } } } } };
  assert.match(evidencePresenceProblems('p.mdx', { shape: unflagged, proof: [] }, null, undefined, lookup).join('\n'), /result\.errors\[\]: "record_index" would be documented as always sent/);
  // The generator lists the entries' keys, every one flagged.
  assert.deepEqual(wrapperOf(parseCompactShape(refine, lookup).props.result.props.errors), { mode: 'item', keys: ['record_index', 'span_id'], maybe: ['record_index', 'span_id'] });
});
