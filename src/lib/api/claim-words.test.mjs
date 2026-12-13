// What a ledger sentence's words commit it to (claim-words.mjs), and where a citation may stand
// (cite-scope.mjs). Launch review (r77 fix-round verify, 2026-10-23): getkpis said "in seconds" for
// two millisecond averages and updatepersona said "Non-empty description" for a field nothing checks;
// all three were glosses whose token named the field, not its unit or constraint. getcallexecutiondetails
// cited lines of RunTestKPIsView, another view of the same file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UNITS, checkClaimWords, glossClaims, statedUnits, statesRequirement, tokenEnforces, tokenProves } from './claim-words.mjs';
import { checkCiteScope, handlerReach, reachableBlocks, topLevelBlocks } from './cite-scope.mjs';
import { normaliseSentence, sentenceHash } from './page-text.mjs';
import { backend } from './page-fixture.mjs';

const ledgerOf = (rows) => ({
  commit: 'abc',
  sentences: Object.fromEntries(rows.map(([text, basis, at, cite]) => {
    const t = normaliseSentence(text);
    return [sentenceHash(t), { text: t, basis, at, cite }];
  })),
});
const cite = (token, extra = {}) => ({ file: 'futureagi/x.py', lines: [1, 1], token, ...extra });

test('a gloss names a field; units, bounds, numbers, formats and emptiness are behaviour', () => {
  assert.deepEqual(glossClaims('UUID of the scenario'), []);
  assert.deepEqual(glossClaims('Creation timestamp'), []);
  assert.deepEqual(glossClaims('UUID of the second annotator'), []);
  assert.deepEqual(glossClaims('Average response time in seconds'), ['a unit (seconds)']);
  assert.deepEqual(glossClaims('Non-empty description'), ['whether it may be empty, null or left out']);
  assert.deepEqual(glossClaims('Project UUID, or `null`'), ['whether it may be empty, null or left out']);
  assert.deepEqual(glossClaims('AI model identifier, if set'), ['whether it may be empty, null or left out']);
  assert.deepEqual(glossClaims('ISO 8601 creation timestamp'), ['a number', 'a format']);
  assert.deepEqual(glossClaims('Max concurrent sessions'), ['a bound or range']);
  assert.deepEqual(glossClaims('Percentage of calls that connected'), ['a unit (percent)']);
  // A name in a code span is not a claim (`duration_seconds`, `max_tokens`).
  assert.deepEqual(glossClaims('Same as `duration_seconds` and `max_tokens`'), []);
});

test('the gate refuses a gloss that states behaviour, whatever its citation', () => {
  const out = checkClaimWords(ledgerOf([
    ['Non-empty description', 'gloss', ['p.mdx#body.description'], [cite('description = models.TextField(')]],
    ['Description of the persona', 'gloss', ['p.mdx#body.description'], [cite('description = models.TextField(')]],
  ])).join('\n');
  assert.match(out, /"Non-empty description": a gloss only names what a field is; this states whether it may be empty/);
  assert.doesNotMatch(out, /Description of the persona/);
});

test('a unit is proven by a cited token that carries it, at every location', () => {
  const sec = statedUnits('Average response time in seconds').map((u) => u.unit);
  assert.deepEqual(sec, ['seconds']);
  const run = (text, tokens, at = ['p.mdx#response.x']) => checkClaimWords(ledgerOf([[text, 'reviewed', at, tokens.map((t) => cite(t))]])).join('\n');
  // The verifier's finding: the token only reads the value.
  assert.match(run('Average response time in seconds', ['avg_response = float(metrics.get("avg_response") or 0)']), /states seconds, and no citation's token carries it/);
  // A millisecond token does not prove seconds; it proves milliseconds.
  assert.match(run('Average response time in seconds', ['ROUND(AVG(response_time_ms)::numeric) AS avg_response,']), /states seconds/);
  assert.equal(run('Average response time in milliseconds', ['ROUND(AVG(response_time_ms)::numeric) AS avg_response,']), '');
  assert.equal(run('Average response time in seconds', ['return round(response_time_ms / 1000, 3)']), '');
  assert.equal(run('Percentage of calls that connected', ['round((connected_calls / total_calls * 100), 1)']), '');
  assert.equal(run('Duration in seconds', ['help_text="Duration of the call in seconds"']), '');
  // A citation scoped to another location proves nothing here.
  const scoped = checkClaimWords(ledgerOf([['Duration in seconds', 'reviewed', ['a.mdx#response.d', 'b.mdx#response.d'], [cite('duration_seconds', { at: ['a.mdx#response.d'] }), cite('x = y')]]])).join('\n');
  assert.match(scoped, /at b\.mdx#response\.d: states seconds/);
  assert.doesNotMatch(scoped, /at a\.mdx/);
});

test('a token that converts between two units proves only the unit it converts to', () => {
  const unit = (name) => UNITS.find((u) => u.unit === name);
  const run = (text, tokens) => checkClaimWords(ledgerOf([[text, 'reviewed', ['p.mdx#response.response_time'], tokens.map((t) => cite(t))]])).join('\n');
  // Fix round 1 known gap: getcallexecutiondetails' response_time cites a docstring and a division that
  // name both milliseconds and seconds; "in milliseconds" passed on them although the value is seconds.
  const docstring = '"""Convert response_time_ms to seconds"""';
  const division = 'return round(response_time_ms / 1000, 3)';
  assert.match(run('Response time of the call in milliseconds', [docstring, division]), /states milliseconds, and no citation's token carries it/);
  assert.equal(run('Average response time in seconds', [docstring]), '');
  assert.equal(run('Average response time in seconds', [division]), '');
  assert.equal(tokenProves(unit('milliseconds'), 'duration_seconds * 1000'), true);
  assert.equal(tokenProves(unit('seconds'), 'duration_seconds * 1000'), false);
  // A conversion that names no target proves neither unit.
  assert.equal(tokenProves(unit('seconds'), 'response_time_ms, duration_seconds'), false);
  assert.equal(tokenProves(unit('milliseconds'), 'response_time_ms, duration_seconds'), false);
  // A unit word inside another's is not that unit: "milliseconds" is not seconds, "percentage" not cents.
  assert.equal(tokenProves(unit('seconds'), 'help_text="Average agent latency in milliseconds"'), false);
  assert.equal(tokenProves(unit('milliseconds'), 'help_text="Average agent latency in milliseconds"'), true);
  assert.equal(tokenProves(unit('cents'), 'help_text="Test pass rate percentage"'), false);
  assert.match(run('Average agent latency in seconds', ['help_text="Average agent latency in milliseconds"']), /states seconds/);
  assert.match(run('Pass rate in cents', ['help_text="Test pass rate percentage"']), /states cents/);
});

test('the committed ledger has no gloss that states behaviour and no unproven unit', () => {
  assert.deepEqual(checkClaimWords(backend().ledger), []);
});

const VIEWS = `import x

class KPIView(APIView):
    def get(self, request):
        avg = float(metrics.get("avg_agent_latency") or 0)
        return Response({"avg": avg})


class DetailView(APIView):
    def get(self, request):
        data = _helper(request)
        return Response(DetailSerializer(data).data)


def _helper(request):
    return {"latency": 1}


def _unused():
    return 2
`;

test('a citation stands in code the page\'s handler reaches', () => {
  const blocks = topLevelBlocks(VIEWS);
  assert.deepEqual(blocks.map((b) => [b.name, b.start]), [['KPIView', 3], ['DetailView', 9], ['_helper', 15], ['_unused', 19]]);
  assert.deepEqual([...reachableBlocks(VIEWS, 'DetailView').seen].sort(), ['DetailView', '_helper']);
  const views = { 'src/pages/docs/api/t/detail.mdx': { file: 'v.py', symbol: 'DetailView.get' } };
  const read = (f) => (f === 'v.py' ? VIEWS : null);
  const at = ['t/detail.mdx#response.avg'];
  const run = (cites) => checkCiteScope(ledgerOf([['Average latency', 'reviewed', at, cites]]), views, read).join('\n');
  assert.match(run([{ file: 'v.py', lines: [5, 5], token: 'avg = float' }]), /cites v\.py line 5 \(KPIView\), which DetailView\.get \(the page's handler\) does not reach/);
  assert.equal(run([{ file: 'v.py', lines: [11, 11], token: 'data = _helper' }]), '');
  assert.equal(run([{ file: 'v.py', lines: [16, 16], token: 'latency' }]), '');
  assert.match(run([{ file: 'v.py', lines: [20, 20], token: 'return 2' }]), /_unused/);
  // Another file (a serializer, a model) and module-level lines are not judged.
  assert.equal(run([{ file: 'serializers.py', lines: [5, 5], token: 'x' }]), '');
  assert.equal(run([{ file: 'v.py', lines: [1, 1], token: 'import x' }]), '');
  // One citation in reach is enough.
  assert.equal(run([{ file: 'v.py', lines: [5, 5], token: 'avg' }, { file: 'v.py', lines: [12, 12], token: 'Detail' }]), '');
});

// Ruling 105, item 4: the scope is the routed handler METHOD. Launch review (DOCS-API-SWEEP verify3 round
// 2, finding 3): six item_id glosses cited QueueItemViewSet.bulk_review from the skip-item, complete-item
// and four more pages, and create-score cited a line of bulk_create; a class-level reach passed them.
const VIEWSET = `from x import y


class QueueItemViewSet(ViewSet):
    serializer_class = ItemSerializer

    @action(detail=True, methods=["post"])
    def skip_item(self, request, queue_id=None, pk=None):
        item = self._get_item(queue_id, pk)
        return Response({"skipped_item_id": str(pk)})

    def _get_item(self, queue_id, pk):
        return QueueItem.objects.get(pk=pk, queue_id=queue_id)

    @validated_request(
        request_serializer=BulkSerializer,
    )
    def bulk_review(self, request, queue_id=None):
        for item_id in request.data["item_ids"]:
            errors.append({"item_id": item_id, "error": "Queue item not found."})

    def get_queryset(self):
        return QueueItem.objects.all()


class OtherView(APIView):
    def get(self, request):
        return Response({})
`;

test('a citation in a sibling action of the same ViewSet is out of scope; helpers and class lines are in', () => {
  const r = handlerReach(VIEWSET, 'QueueItemViewSet', 'skip_item');
  assert.ok(r.reachedMethods.has('skip_item') && r.reachedMethods.has('_get_item'));
  assert.ok(!r.reachedMethods.has('bulk_review'), 'a sibling action is not reached');
  const views = { 'src/pages/docs/api/i/skip-item.mdx': { file: 'v.py', symbol: 'QueueItemViewSet.skip_item', handler: 'skip_item' }, 'src/pages/docs/api/i/bulk.mdx': { file: 'v.py', symbol: 'QueueItemViewSet.bulk_review', handler: 'bulk_review' } };
  const read = (f) => (f === 'v.py' ? VIEWSET : null);
  const run = (text, cites, at = ['i/skip-item.mdx#path.item_id']) => checkCiteScope(ledgerOf([[text, 'reviewed', at, cites]]), views, read).join('\n');
  // The verifier's plant vf6-sibling-method-cite-skip-item.
  assert.match(run('The queue item ID. One unknown ID in the list rejects the whole request', [{ file: 'v.py', lines: [21, 21], token: 'Queue item not found.' }]), /cites v\.py line 21 \(QueueItemViewSet\.bulk_review\), which QueueItemViewSet\.skip_item \(the page's handler\) does not reach/);
  assert.match(run('x', [{ file: 'v.py', lines: [16, 16], token: '@validated_request(' }]), /line 16 \(QueueItemViewSet\.bulk_review\)/, 'a sibling\'s decorator is the sibling\'s');
  assert.equal(run('x', [{ file: 'v.py', lines: [13, 13], token: 'QueueItem.objects.get' }]), '', 'a helper the handler calls as self._get_item');
  assert.equal(run('x', [{ file: 'v.py', lines: [5, 5], token: 'serializer_class' }]), '', 'a class statement');
  assert.match(run('x', [{ file: 'v.py', lines: [24, 24], token: 'QueueItem.objects.all()' }]), /line 24 \(QueueItemViewSet\.get_queryset\)/, 'skip_item never calls get_object, so get_queryset is not on its path');
  // A sentence that links another API page may cite that page's handler.
  assert.equal(run('Use Bulk (/docs/api/i/bulk) for many items', [{ file: 'v.py', lines: [21, 21], token: 'Queue item not found.' }], ['i/skip-item.mdx#note']), '');
  assert.match(run('Use bulk review for many items', [{ file: 'v.py', lines: [21, 21], token: 'Queue item not found.' }], ['i/skip-item.mdx#note']), /does not reach/);
});

// Launch review (verify after ruling 105, finding 2, P2): "At least one of `eval_aggregation` or
// `span_aggregation` must be `true`" was cited to a line that computes a flag; no code requires it.
test('a requirement cites a token that enforces it', () => {
  for (const t of ['At least one of `eval_aggregation` or `span_aggregation` must be `true`', 'Required when `multilingual` is `true`', 'Requires `language` when `true`', 'A name another of your datasets already has is refused', 'This endpoint refuses `page`, so the link cannot be followed', 'Must belong to `prompt_template_id`']) assert.ok(statesRequirement(t), t);
  for (const t of ['An object missing `column_id` or with an empty `filter_config` is skipped, not refused', 'Unlike creating a persona, this endpoint does not require `language` when you set it to `true`', 'Annotations required per item', 'Complete list of all template variable keys (required and optional)', 'Whether completed items require review', 'The `required` flag of the label']) assert.ok(!statesRequirement(t), t);
  assert.ok(!tokenEnforces('is_aggregation = attrs["eval_aggregation"] or attrs["span_aggregation"]'));
  assert.ok(!tokenEnforces('Column.objects.filter(dataset=dataset, deleted=False).values_list('));
  assert.ok(!tokenEnforces('page_size_query_param = "limit"'));
  // The same false sentence cited to the flag's declaration: a bare field enforces nothing it shows.
  assert.ok(!tokenEnforces('eval_aggregation = serializers.BooleanField(required=False, default=False)'));
  assert.ok(!tokenEnforces('template_id = serializers.UUIDField('));
  assert.ok(!tokenEnforces('name = serializers.CharField(max_length=450)'.replace('max_length=450', 'help_text="450 rows"')));
  for (const t of ['if not is_aggregation and (start_date is None) != (end_date is None):', 'raise serializers.ValidationError(', 'return self._gm.bad_request(', '"language": "At least one language is required when multilingual is enabled."', 'limit = serializers.IntegerField(required=False, min_value=1, max_value=100)', 'class ScoreListQuerySerializer(StrictInputSerializer):', 'status.HTTP_409_CONFLICT,', 'required=True,', 'return Response(err, status=400)', 'name="unique_name_project_idx",', 'serializer.is_valid(raise_exception=True)']) assert.ok(tokenEnforces(t), t);
  const flag = ['At least one of `eval_aggregation` or `span_aggregation` must be `true`', 'reviewed', ['eval-tasks/eval-task-aggregations.mdx#query.eval_aggregation'], [cite('is_aggregation = attrs["eval_aggregation"] or attrs["span_aggregation"]')]];
  assert.match(checkClaimWords(ledgerOf([flag])).join(), /states a requirement, and no citation's token enforces one/);
  // Per location: a citation scoped to another location does not cover this one.
  const scoped = ['Must be unique within the workspace (case-insensitive)', 'reviewed', ['a.mdx#body.name', 'b.mdx#body.name'], [cite('"A persona with this name already exists in your workspace."', { at: ['a.mdx#body.name'] }), cite('name__iexact=persona_name,')]];
  const r = checkClaimWords(ledgerOf([scoped])).join('\n');
  assert.match(r, /at b\.mdx#body\.name: states a requirement/);
  assert.doesNotMatch(r, /at a\.mdx#body\.name/);
  // A gloss cannot carry "required" at all (CLAIMS), so the requirement rule reads reviewed entries.
  assert.deepEqual(checkClaimWords(ledgerOf([['Must be a positive integer', 'reviewed', ['l.mdx#query.limit'], [cite('limit = serializers.IntegerField(required=False, min_value=1, max_value=100)')]]])), []);
});

// The verifier's sample (verify after ruling 105): the 19 entries it confirmed pass the rule on the
// committed ledger, and the three it found unproven or false are gone or re-cited.
test('the committed ledger: every requirement sentence cites an enforcing token', () => {
  assert.deepEqual(checkClaimWords(backend().ledger).filter((p) => /states a requirement/.test(p)), []);
  const texts = new Set(Object.values(backend().ledger.sentences).map((e) => e.text));
  assert.ok(!texts.has('At least one of `eval_aggregation` or `span_aggregation` must be `true`'));
  assert.ok(!texts.has('When omitted, no lower bound is applied'));
  const recited = Object.values(backend().ledger.sentences).find((e) => e.text === 'Must belong to `prompt_template_id`');
  assert.ok(recited.cite.some((c) => /original_template_id != data\.get/.test(c.token)));
});
