import test from 'node:test';
import assert from 'node:assert/strict';
import { getModel } from '../../src/lib/reference/load.mjs';

test('curated REST reference hides internal, admin, pricing, telemetry, and sign-up routes and includes Observe Public v1', () => {
  const model = getModel({ fresh: true });
  const restOps = [...model.symbols.values()].filter((s) => s.kind === 'operation');
  const paths = new Set(restOps.map((s) => s.rest.path));

  const forbidden = [
    /^\/usage\/admin\//,
    /^\/usage\/pricing\//,
    /^\/v1\/enterprise\//,
    /^\/telemetry\//,
    /^\/saml2_auth\//,
    /^\/accounts\/signup\/?$/,
    /^\/accounts\/login\/?$/,
    /^\/accounts\/appsmith\//,
    /^\/mcp\/oauth\//,
    /\/internal\//,
  ];
  for (const p of paths) {
    for (const re of forbidden) {
      assert.equal(re.test(p), false, `Forbidden REST path leaked into curated reference: ${p}`);
    }
  }

  assert.ok(paths.has('/tracer/public/v1/projects/'), 'Observe Public /projects/ present');
  assert.ok(paths.has('/tracer/public/v1/projects/{project_id}/traces/'), 'Observe Public /traces/ present');

  const simOps = restOps.filter((s) => s.rest.path.startsWith('/simulate/'));
  assert.ok(simOps.length > 0, 'Deprecated Simulate routes remain listed for migration');
  for (const s of simOps) {
    assert.ok(s.deprecated, `Simulate route must be marked deprecated: ${s.rest.path}`);
  }
});
