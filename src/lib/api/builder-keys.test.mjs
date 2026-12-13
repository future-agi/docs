// The return rule (builder-keys.mjs): the keys every success return of a function holds, read from its
// return statements, on the forms the real builders behind the code-cited shapes use (verify after
// ruling 138, findings 1 and 4).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankStrings, builderKeys, dictKeys, isErrorExit } from './builder-keys.mjs';

const keys = (r) => ({ always: [...r.always].sort(), built: [...r.built].sort(), some: [...r.some].sort(), open: r.open });

test('a top-level literal and subscripts set in if/elif blocks: the literal keys always, the others some (_calculate_template_summary)', () => {
  const src = [
    'def summary(template, stats):',
    '    output_type = template.config.get("output", "unknown")',
    '    result = {',
    '        "name": template.name,',
    '        "id": str(template.id),',
    '        "result": stats,',
    '    }',
    '    if output_type == "Pass/Fail":',
    '        result["total_pass_rate"] = 1',
    '    elif output_type == "score":',
    '        result["total_avg"] = 2',
    '    return result',
  ].join('\n');
  assert.deepEqual(keys(builderKeys(src, 'summary')), { always: ['id', 'name', 'result'], built: ['id', 'name', 'result'], some: ['total_avg', 'total_pass_rate'], open: false });
});

test('an early return inside an if and calls into same-file functions: a key only one callee returns is some, not always (_calculate_config_stats)', () => {
  const src = [
    'def stats(cfg, outputs):',
    '    if not outputs:',
    '        return {"name": cfg.name, "output": {}}',
    '    if outputs[0] == "score":',
    '        return score_stats(cfg, outputs)',
    '    elif outputs[0] == "Pass/Fail":',
    '        return pass_stats(cfg, outputs)',
    '    else:',
    '        raise ValueError("Invalid output type")',
    '',
    '',
    'def score_stats(cfg, outputs):',
    '    valid = [o for o in outputs if o]',
    '    if not valid:',
    '        return {"name": cfg.name, "output": {}}',
    '    return {"name": cfg.name, "output": valid, "avg_score": 1}',
    '',
    '',
    'def pass_stats(cfg, outputs):',
    '    return {"name": cfg.name, "output": {"pass": 1}}',
  ].join('\n');
  assert.deepEqual(keys(builderKeys(src, 'stats')), { always: ['name', 'output'], built: ['avg_score', 'name', 'output'], some: ['avg_score'], open: false });
});

test('a wrapper around a literal with a splat: the literal keys always, the rest open (AgentDefinitionDetailView.get)', () => {
  const src = [
    'class V:',
    '    def get(self, request, agent_id):',
    '        try:',
    '            data = Serializer(agent).data',
    '            return Response(',
    '                {',
    '                    **data,',
    '                    "versions": versions_data,',
    '                    "version_count": agent.version_count,',
    '                },',
    '                status=status.HTTP_200_OK,',
    '            )',
    '        except Agent.DoesNotExist:',
    '            return self._gm.not_found("Agent definition not found")',
    '        except Exception as e:',
    '            return self._gm.internal_server_error_response(f"Failed: {e}")',
  ].join('\n');
  assert.deepEqual(keys(builderKeys(src, 'V.get')), { always: ['version_count', 'versions'], built: ['version_count', 'versions'], some: [], open: true });
});

test('an open base with top-level subscripts and one set under a branch (ExtendedPageNumberPagination.get_paginated_response)', () => {
  const src = [
    'class P(PageNumberPagination):',
    '    def get_paginated_response(self, data, total_queries=None):',
    '        response = super().get_paginated_response(data)',
    '        response.data["total_pages"] = self.page.paginator.num_pages',
    '        response.data["current_page"] = self.page.number',
    '        if total_queries:',
    '            response.data["total_queries"] = total_queries',
    '',
    '        return response',
  ].join('\n');
  assert.deepEqual(keys(builderKeys(src, 'P.get_paginated_response')), { always: ['current_page', 'total_pages'], built: ['current_page', 'total_pages'], some: ['total_queries'], open: true });
});

test('a loop that mutates items and returns its parameter proves nothing (AnnotationsLabelsViewSet.add_output_type)', () => {
  const src = [
    'class L:',
    '    def add_output_type(self, data):',
    '        for item in data:',
    '            if item.get("type") == "categorical":',
    '                item["output_type"] = "choices"',
    '            else:',
    '                item["output_type"] = "score"',
    '',
    '        return data',
  ].join('\n');
  assert.deepEqual(keys(builderKeys(src, 'L.add_output_type')), { always: [], built: [], some: [], open: true });
});

test('a success return whose message says "refused" is a success; self.method recursion; a popped key is only some', () => {
  const refused = [
    'class Q:',
    '    def go(self, request):',
    '        if request.data.get("bad"):',
    '            return self._gm.bad_request("bad")',
    '        if request.data.get("x"):',
    '            return self._gm.success_response({"message": "Request refused by policy"})',
    '        return self._gm.success_response({"message": "ok", "id": 1})',
  ].join('\n');
  assert.deepEqual(keys(builderKeys(refused, 'Q.go')), { always: ['message'], built: ['id', 'message'], some: ['id'], open: false });
  const method = [
    'class Q:',
    '    def go(self, request):',
    '        return self._build(request)',
    '',
    '    def _build(self, request):',
    '        result = {"a": 1, "b": 2}',
    '        if request.data.get("drop"):',
    '            result.pop("b")',
    '        return result',
  ].join('\n');
  assert.deepEqual(keys(builderKeys(method, 'Q.go')), { always: ['a'], built: ['a'], some: ['b'], open: false });
  assert.equal(builderKeys(method, 'Q.nope').missing, true);
});

test('a name assigned twice, or built inside a block, is not provable; a nested def is not the body', () => {
  const twice = ['def f(x):', '    result = {"a": 1}', '    if x:', '        result = {"b": 2}', '    return result'].join('\n');
  assert.deepEqual(keys(builderKeys(twice, 'f')), { always: [], built: [], some: [], open: true });
  const inBlock = ['def f(x):', '    try:', '        result = {"a": 1}', '    except Exception:', '        raise', '    return result'].join('\n');
  assert.deepEqual(keys(builderKeys(inBlock, 'f')), { always: [], built: [], some: ['a'], open: false });
  const nested = ['def f(x):', '    def g():', '        return {"z": 1}', '    return {"a": g()}'].join('\n');
  assert.deepEqual(keys(builderKeys(nested, 'f')), { always: ['a'], built: ['a'], some: [], open: false });
});

test('the readers: string blanking, dict keys, error exits', () => {
  assert.equal(blankStrings('x = "a{b}" # c'), 'x = "    "    ');
  assert.deepEqual(dictKeys('{"a": {"b": 1}, \'c\': [1, 2]}', 0), { keys: ['a', 'c'], open: false });
  assert.deepEqual(dictKeys('{"a": 1, **rest}', 0), { keys: ['a'], open: true });
  assert.ok(isErrorExit('return self._gm.not_found("x")'));
  assert.ok(isErrorExit('raise ValueError("x")'));
  assert.ok(isErrorExit('return Response({"error": "x"}, status=status.HTTP_400_BAD_REQUEST)'));
  assert.ok(!isErrorExit('return self._gm.success_response({"message": "Access denied for none"})'));
});
