// The status scan reads the code a handler calls, so a page must name every status a helper sends.
// Launch-review finding (r2 verify3, P3): four run-test handlers call _voice_sim_gate_response, a
// module-level helper that imports tfc.ee_gates.voice_sim_gate_response inside its body; that answers
// 403 (plan without voice simulation) or 402 (a build without the voice code). The scan followed
// only self.method() calls, so none of the four pages had to name 402 or 403.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanHandler, headerLines } from './status-scan.mjs';
import { functionResolver, importedNames, modulePaths } from './python-calls.mjs';
import { pythonSymbolSource } from './python-source.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

// A small backend in the shape of origin/dev's run_test.py and tfc/ee_gates.py.
const FILES = {
  'futureagi/simulate/__init__.py': '',
  'futureagi/tfc/__init__.py': '',
  'futureagi/simulate/views/run_test.py': `from django.shortcuts import get_object_or_404
from rest_framework.response import Response

from tfc.utils.api_errors import build_error_envelope


def _voice_sim_gate_response(user_organization, _gm):
    """Two layers: 402 (OSS) and 403 (plan)."""
    from tfc.ee_gates import voice_sim_gate_response

    return voice_sim_gate_response(user_organization)


def _load_or_404(pk):
    return get_object_or_404(Thing, pk=pk)


class CreateRunTestView(APIView):
    def post(self, request):
        try:
            thing = _load_or_404(request.data["id"])
        except Exception:
            return self.gm.internal_server_error_response("x")
        forbidden = _voice_sim_gate_response(request.organization, self.gm)
        if forbidden is not None:
            return forbidden
        return Response(build_error_envelope("ok"), status=201)
`,
  'futureagi/tfc/ee_gates.py': `from rest_framework.response import Response

from tfc.utils.api_errors import build_error_envelope


def voice_sim_oss_gate_response():
    if not extra_available("livekit"):
        return _voice_sim_code_unavailable_response()
    return None


def voice_sim_gate_response(user_organization):
    oss_gate = voice_sim_oss_gate_response()
    if oss_gate is not None:
        return oss_gate
    return Response(build_error_envelope("plan", status_code=403), status=403)


def _voice_sim_code_unavailable_response():
    return Response(build_error_envelope("oss", status_code=402), status=402)
`,
  'futureagi/tfc/utils/api_errors.py': `def build_error_envelope(
    value,
    *,
    status_code: int = status.HTTP_400_BAD_REQUEST,
    code=None,
):
    return {"status": False, "result": value}
`,
};

function backend() {
  const reads = [];
  const readFile = (p) => {
    reads.push(p);
    if (!(p in FILES)) throw new Error(`no ${p}`);
    return FILES[p];
  };
  return { readFile, reads };
}

const handler = () => {
  const text = FILES['futureagi/simulate/views/run_test.py'];
  return { text, cls: pythonSymbolSource(text, 'CreateRunTestView'), post: pythonSymbolSource(text, 'CreateRunTestView.post') };
};

test('a module-level helper and the gate it imports inside its body are read (402 and 403)', () => {
  const { readFile } = backend();
  const h = handler();
  const r = scanHandler(h.post, h.cls, { resolve: functionResolver(readFile), file: 'futureagi/simulate/views/run_test.py' });
  assert.ok(r.sends.includes(402), JSON.stringify(r));
  assert.ok(r.sends.includes(403), JSON.stringify(r));
  assert.ok(r.sends.includes(201) && r.sends.includes(500));
});

test('without the resolver only the handler and its self.methods are read (the old blind spot)', () => {
  const h = handler();
  const r = scanHandler(h.post, h.cls);
  assert.ok(!r.sends.includes(402) && !r.sends.includes(403), JSON.stringify(r));
});

test('a raise inside a called helper, under the caller\'s broad except, is swallowed, not sent', () => {
  const { readFile } = backend();
  const h = handler();
  const r = scanHandler(h.post, h.cls, { resolve: functionResolver(readFile), file: 'futureagi/simulate/views/run_test.py' });
  assert.ok(!r.sends.includes(404), JSON.stringify(r));
  assert.ok(r.swallowed.includes(404), JSON.stringify(r));
});

test('a parameter default in a def header is not a status the function sends', () => {
  const src = FILES['futureagi/tfc/utils/api_errors.py'];
  assert.deepEqual([...headerLines(src.split('\n'))], [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(scanHandler(src).sends, []);
});

test('names imported from libraries are not looked up in the backend', () => {
  const { readFile, reads } = backend();
  const resolve = functionResolver(readFile);
  assert.equal(resolve('get_object_or_404', 'futureagi/simulate/views/run_test.py'), null);
  assert.equal(resolve('Response', 'futureagi/simulate/views/run_test.py'), null);
  // Only the package probe (is there a futureagi/django/__init__.py?) is read, never a module of it.
  assert.ok(!reads.some((p) => /^futureagi\/(?:django|rest_framework)\/(?!__init__\.py$)/.test(p)), reads.join(', '));
});

test('import lists and relative modules resolve to backend paths', () => {
  assert.deepEqual(importedNames('from a.b import (c,\n    d as e,  # note\n)\nfrom .x import f\n'), [
    { module: 'a.b', name: 'c', alias: 'c' }, { module: 'a.b', name: 'd', alias: 'e' }, { module: '.x', name: 'f', alias: 'f' },
  ]);
  assert.deepEqual(modulePaths('tfc.ee_gates', 'futureagi/simulate/views/run_test.py'), ['futureagi/tfc/ee_gates.py', 'futureagi/tfc/ee_gates/__init__.py']);
  assert.deepEqual(modulePaths('..helpers', 'futureagi/simulate/views/run_test.py'), ['futureagi/simulate/helpers.py', 'futureagi/simulate/helpers/__init__.py']);
});

test('the committed views record the gate statuses, and the four run-test pages name them', () => {
  const views = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/api/backend-views.json'), 'utf8')).pages;
  for (const rel of ['run-tests/createruntest.mdx', 'run-tests/executeruntest.mdx', 'run-tests/reruntestexecutions.mdx', 'test-executions/reruncalls.mdx']) {
    const key = `src/pages/docs/api/${rel}`;
    assert.ok(views[key].scan.sends.includes(402) && views[key].scan.sends.includes(403), rel);
    const page = fs.readFileSync(path.join(ROOT, key), 'utf8');
    assert.match(page, /name="402"/, rel);
    assert.match(page, /name="403"[^>]*>\s*Your plan does not include voice simulation/, rel);
  }
});
