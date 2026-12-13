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
import { LIBRARY_EXCEPTIONS, headerLines, raisedStatus, scanHandler, swallowed } from './status-scan.mjs';
import { classResolver, functionResolver, importedNames, modulePaths } from './python-calls.mjs';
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

// Launch-review finding (r4 docs r3 verify2, P3): the scan modelled returned responses and raised
// 404/400 only, so the 402 that check_ee_feature raises (FeatureUnavailable, an APIException with
// status_code 402 that custom_exception_handler answers) did not have to be documented on the pages
// whose handlers call it.
const GATING = {
  'futureagi/tfc/__init__.py': '',
  'futureagi/tfc/ee_gating.py': `from rest_framework import status as drf_status
from rest_framework.exceptions import APIException


class FeatureUnavailable(APIException):
    status_code = drf_status.HTTP_402_PAYMENT_REQUIRED
    default_code = "ENTITLEMENT_DENIED"


class CapabilityDenied(FeatureUnavailable):
    default_code = "CAPABILITY_DENIED"


def _raise_denied(feature):
    raise FeatureUnavailable(feature)


def check_ee_feature(feature, *, org_id=None):
    if feature not in PAID:
        return
    _raise_denied(feature)
`,
  'futureagi/app/__init__.py': '',
  'futureagi/app/views.py': `from rest_framework.exceptions import PermissionDenied

from tfc.ee_gating import CapabilityDenied, FeatureUnavailable, check_ee_feature


class GateView(APIView):
    def post(self, request):
        check_ee_feature("synthetic_data", org_id=str(org.id))
        return self._gm.success_response({})

    def put(self, request):
        try:
            check_ee_feature("voice_sim")
            return self._gm.success_response({})
        except FeatureUnavailable:
            raise
        except Exception:
            return self._gm.bad_request("Please recheck")

    def patch(self, request):
        try:
            check_ee_feature("voice_sim")
        except Exception:
            return self._gm.bad_request("Please recheck")
        return self._gm.success_response({})

    def delete(self, request):
        if not allowed:
            raise PermissionDenied("no")
        raise CapabilityDenied("x")
`,
};

const gatingScan = (method) => {
  const readFile = (p) => { if (!(p in GATING)) throw new Error(`no ${p}`); return GATING[p]; };
  const text = GATING['futureagi/app/views.py'];
  return scanHandler(pythonSymbolSource(text, `GateView.${method}`), pythonSymbolSource(text, 'GateView'), {
    resolve: functionResolver(readFile), resolveClass: classResolver(readFile), file: 'futureagi/app/views.py',
  });
};

test('a raised backend exception class answers with its status_code, read from the class or a base', () => {
  const readFile = (p) => { if (!(p in GATING)) throw new Error(`no ${p}`); return GATING[p]; };
  const resolveClass = classResolver(readFile);
  assert.deepEqual(raisedStatus('FeatureUnavailable', 'futureagi/app/views.py', GATING['futureagi/app/views.py'], resolveClass), { code: 402, names: ['FeatureUnavailable'] });
  assert.deepEqual(raisedStatus('CapabilityDenied', 'futureagi/app/views.py', GATING['futureagi/app/views.py'], resolveClass), { code: 402, names: ['CapabilityDenied', 'FeatureUnavailable'] });
  assert.equal(raisedStatus('Throttled', '', '', null).code, LIBRARY_EXCEPTIONS.Throttled);
  assert.equal(raisedStatus('SomethingElse', 'futureagi/app/views.py', GATING['futureagi/app/views.py'], resolveClass), null);
});

test('check_ee_feature in a handler sends 402; a library PermissionDenied sends 403', () => {
  assert.ok(gatingScan('post').sends.includes(402), JSON.stringify(gatingScan('post')));
  const del = gatingScan('delete');
  assert.ok(del.sends.includes(403) && del.sends.includes(402), JSON.stringify(del));
});

test('a 402 re-raised past a broad except is sent; one a broad except answers instead is swallowed', () => {
  const put = gatingScan('put');
  assert.ok(put.sends.includes(402), `except FeatureUnavailable: raise comes first: ${JSON.stringify(put)}`);
  const patch = gatingScan('patch');
  assert.ok(!patch.sends.includes(402) && patch.swallowed.includes(402), JSON.stringify(patch));
  const lines = ['try:', '    f()', 'except FeatureUnavailable as exc:', '    raise exc', 'except Exception:', '    return x'];
  assert.equal(swallowed(lines, 1, /\bFeatureUnavailable\b/), false);
});

test('the committed views record the EE-gate 402s, and every page whose handler can send one names it', () => {
  const views = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/api/backend-views.json'), 'utf8')).pages;
  const evidence = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/api/backend-evidence.json'), 'utf8')).pages;
  const gated = ['agent-definitions/fetchassistantfromprovider.mdx', 'annotations/queues/add-label.mdx', 'annotations/queues/create-queue.mdx',
    'annotations/queues/get-or-create-default.mdx', 'scenarios/createscenario.mdx', 'scenarios/addscenariorowswithai.mdx'];
  for (const rel of gated) {
    const key = `src/pages/docs/api/${rel}`;
    assert.ok(views[key].scan.sends.includes(402), rel);
    assert.match(fs.readFileSync(path.join(ROOT, key), 'utf8'), /name="402"[^>]*>\s*(?:Future AGI Cloud only:|Your organization's plan or deployment does not include)/, rel);
  }
  // update-queue's only gate is review_workflow, which needs no license: the scan's 402 is waived by
  // a cited sent:false, and the page does not name 402.
  const uq = 'src/pages/docs/api/annotations/queues/update-queue.mdx';
  assert.ok(views[uq].scan.sends.includes(402));
  assert.equal(evidence[uq].statuses['402'].sent, false);
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, uq), 'utf8'), /name="402"/);
});
