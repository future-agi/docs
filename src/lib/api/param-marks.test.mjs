// Required and type marks on parameters and body fields are compared with the backend
// (request-compare.mjs, query-compare.mjs), on the committed pages through page-fixture.mjs.
//
// Fix round 1 of the r77 verify (DOCS-API-SWEEP, 2026-10-23), finding 2: channel d (a body field
// marked required), channel e (a Try it query parameter's required and type) and the
// simulation-analytics tables converted to ParamFields, whose marks and defaults are now compared.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { edited as edit } from './page-fixture.mjs';

test('Try it query parameters and the analytics ParamFields are compared with the query serializer', () => {
  assert.match(edit('simulation-analytics/runs.mdx', '{"name": "eval_name", "in": "query", "required": false,', '{"name": "eval_name", "in": "query", "required": true,'), /Try it parameter eval_name: marked required; the backend marks it optional/);
  assert.match(edit('simulation-analytics/runs.mdx', '"description": "Page number (default: 1).", "type": "integer"}', '"description": "Page number (default: 1).", "type": "string"}'), /Try it parameter page: typed "string"; the backend takes integer/);
  assert.match(edit('simulation-analytics/runs.mdx', '<ParamField query="eval_name" type="string">', '<ParamField query="eval_name" type="string" required>'), /query field eval_name: the page marks it required; the backend marks it optional/);
  assert.match(edit('simulation-analytics/runs.mdx', '<ParamField query="page" type="integer">', '<ParamField query="page" type="string">'), /query field page: typed "string"; the backend takes integer/);
  assert.match(edit('simulation-analytics/runs.mdx', '    Number of results per page. Defaults to `10`.\n', '    Number of results per page. Defaults to `1`.\n'), /"Defaults to `1`" is a generator template, but from the code facts the generator renders "Defaults to `10`."/);
  assert.match(edit('simulation-analytics/analytics.mdx', '    Include the FMA (Fix My Agent) explanation summary. Defaults to `true`.\n', '    Include the FMA (Fix My Agent) explanation summary. Defaults to `false`.\n'), /renders "Defaults to `true`."/);
});

test('a PATCH served by partial_update may not mark a field required', () => {
  assert.match(edit('personas/updatepersona.mdx', '<ParamField body="name" type="string" optional>', '<ParamField body="name" type="string" required>'), /body field name: the page marks it required; PersonaViewSet.partial_update validates a partial update, which requires no field/);
});

// Verify finding 2d in general: a request schema that lists no required field is a fact (every field
// optional), not an unknown, so a required mark on any of its fields fails.
test('a required mark fails when the request schema lists no required field', () => {
  assert.match(edit('annotations/items/complete-item.mdx', '<ParamField body="exclude" type="array" optional>', '<ParamField body="exclude" type="array" required>'), /body field exclude: the page marks it required; the backend has it optional/);
  assert.match(edit('annotations/items/add-items.mdx', '<ParamField body="items" type="array of objects">', '<ParamField body="items" type="array of objects" required>'), /body field items: the page marks it required; the backend has it optional/);
});
