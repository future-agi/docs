// A gloss uses naming words only (gloss-words.mjs). Launch review (DOCS-API-SWEEP fix-round-1 verify,
// 2026-10-23, finding 1, P2): three published glosses stated effects no code has, and plants with a UI
// attribution and an invented behaviour passed as glosses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLAIM_WORDS, checkGlossWords, codeRoots, glossWords, isNamingLine, roots, ungroundedWords } from './gloss-words.mjs';
import { normaliseSentence, sentenceHash } from './page-text.mjs';

const ledgerOf = (rows) => ({
  commit: 'abc',
  sentences: Object.fromEntries(rows.map(([text, basis, at, cite]) => {
    const t = normaliseSentence(text);
    return [sentenceHash(t), { text: t, basis, at, cite }];
  })),
});
const cite = (token, extra = {}) => ({ file: 'futureagi/x.py', lines: [1, 1], token, ...extra });

test('the three false glosses of the verify fail on their effect words', () => {
  assert.deepEqual(ungroundedWords('Array of dataset row UUIDs to restrict execution to specific data entries', 'run-tests/createruntest.mdx#body.dataset_row_ids', ['dataset_row_ids=validated_data.get("dataset_row_ids", []),']), ['restrict', 'execution', 'specific']);
  assert.deepEqual(ungroundedWords('Whether to route evaluation requests through the AGI proxy', 'dataset-evals/create-custom-eval-template.mdx#body.config.proxy_agi', ['proxy_agi=validated_data.get("config", {}).get("proxy_agi", True),']), ['route', 'evaluation', 'through']);
  assert.deepEqual(ungroundedWords('Response fields vary by agent type (voice vs. text)', 'test-executions/getkpis.mdx#path.test_execution_id', ['def get(self, request, test_execution_id, *args, **kwargs):']), ['vary', 'agent', 'voice', 'vs']);
});

test('the verifier plants: a UI attribution and an invented behaviour in a gloss', () => {
  const tok = ['additional_instruction = models.TextField('];
  const at = 'personas/updatepersona.mdx#body.additional_instruction';
  assert.deepEqual(ungroundedWords('Free-form behavioral instructions, typed into the persona editor of the dashboard', at, tok), ['Free', 'form', 'behavioral', 'persona', 'editor', 'dashboard']);
  const loose = ungroundedWords('Free-form behavioral instructions, translated to English before each call', at, tok);
  for (const w of ['translated', 'English', 'before', 'call']) assert.ok(loose.includes(w), w);
});

test('naming words: the field path, the cited tokens, a help_text, the closed sets', () => {
  assert.deepEqual(ungroundedWords('UUID of the label', 'a.mdx#response.label_id', ['label_id = serializers.UUIDField(source="label.id", read_only=True)']), []);
  assert.deepEqual(ungroundedWords('Creation timestamp', 'a.mdx#response.created_at', ['created_at = models.DateTimeField(auto_now_add=True)']), []);
  assert.deepEqual(ungroundedWords('Whether the agent handles inbound calls', 'a.mdx#body.inbound', ['inbound = models.BooleanField(help_text="Whether the agent handles inbound calls")']), []);
  // A class name grounds nothing (ruling 105): `class TTSVoice` names the model, not what `id` is.
  assert.deepEqual(ungroundedWords('UUID of the TTS voice', 'a.mdx#response.results.id', ['class TTSVoice(BaseModel):']), ['TTS', 'voice']);
  assert.deepEqual(ungroundedWords('The rows imported', 'a.mdx#response.result', ['result = DatasetRowsImportedResultSerializer()']), ['rows', 'imported']);
  // A help_text's words do; a lower-case identifier's parts do.
  assert.deepEqual(ungroundedWords('Rows added', 'a.mdx#response.result', ['result = X(help_text="Rows added")']), []);
  assert.deepEqual(ungroundedWords('UUID of a knowledge base', 'a.mdx#body.kb_id', []), []);
  assert.deepEqual(ungroundedWords('Average CSAT score', 'a.mdx#response.avg_csat_score', []), []);
  // Code spans and URLs are names, not words to ground.
  assert.deepEqual(ungroundedWords('LiveKit URL (e.g. `wss://your-server.livekit.cloud`)', 'a.mdx#body.livekit_url', []), []);
  // A word the code carries in another form: one root is enough.
  assert.ok([...roots('assignment')].some((r) => codeRoots('def assign_items(self, request, queue_id=None):').has(r)));
  assert.deepEqual(glossWords('Owner of the `name` field (see https://x.y/z)'), ['Owner', 'of', 'the', 'field', 'see']);
});

test('a title is grounded by the page method, endpoint and handler; other slots are not', () => {
  const view = { method: 'DELETE', endpoint: '/model-hub/annotations-labels/{id}/', symbol: 'AnnotationsLabelsViewSet.destroy' };
  assert.deepEqual(ungroundedWords('Delete Annotation Label', 'labels/delete-label.mdx#title', [], view), []);
  assert.deepEqual(ungroundedWords('UUID of the label to delete', 'labels/delete-label.mdx#path.id', ['id = models.UUIDField(primary_key=True)'], view), ['label', 'delete']);
});

test('the gate reads glosses only, location by location, with that location\'s citations', () => {
  const out = checkGlossWords(ledgerOf([
    ['Dataset row UUIDs', 'gloss', ['r.mdx#body.dataset_row_ids'], [cite('dataset_row_ids=validated_data.get("dataset_row_ids", []),')]],
    ['Array of dataset row UUIDs to restrict execution', 'gloss', ['r.mdx#body.dataset_row_ids'], [cite('dataset_row_ids=validated_data.get("dataset_row_ids", []),')]],
    // A reviewed entry cites the code that does what it says; this module does not read it.
    ['Saved on the run test', 'reviewed', ['r.mdx#body.dataset_row_ids'], [cite('run_test = RunTest.objects.create(')]],
    // A citation scoped to another location grounds nothing here.
    ['Name of the persona', 'gloss', ['a.mdx#body.name', 'b.mdx#body.name'], [cite('class Persona(BaseModel):', { at: ['a.mdx#body.name'] }), cite('name = models.CharField(')]],
  ]));
  // The class line scoped to a.mdx grounds nothing there either: a class name never grounds (ruling 105).
  assert.equal(out.length, 3);
  assert.match(out[0], /"Array of dataset row UUIDs to restrict execution" at r\.mdx#body\.dataset_row_ids: a gloss only names, and "restrict", "execution" stand in none of its cited lines/);
  assert.match(out[1], /at a\.mdx#body\.name: a gloss only names, and "persona" stands in none/);
  assert.match(out[2], /at b\.mdx#body\.name: a gloss only names, and "persona" stands in none/);
});

test('a reviewed field sentence cited only to naming lines is held to the same words', () => {
  for (const t of ['def get(self, request, run_test_id, *args, **kwargs):', 'model_details = models.JSONField(', 'livekit_url = serializers.SerializerMethodField()', 'languages = ArrayField(', 'api_key = validated.get("api_key")', 'dataset_row_ids=validated_data.get("dataset_row_ids", []),', '"agents_updated": updated_agents,', '"dataset_row_ids",']) assert.ok(isNamingLine(t), t);
  for (const t of ['name = models.CharField(max_length=255)', 'trace_annotations_count=Coalesce(', 'queryset = queryset[start : start + page_size]', 'scenario = ScenarioResponseSerializer(read_only=True)', 'help_text="Total customer-reported cost in cents"']) assert.ok(!isNamingLine(t), t);
  const out = checkGlossWords(ledgerOf([
    // The follow-up of the verify's finding 1: the same false claim on another page, reviewed.
    ['Specific dataset row UUIDs this test run is restricted to', 'reviewed', ['run-tests/getruntestdetails.mdx#response.dataset_row_ids'], [cite('dataset_row_ids = serializers.ListField(')]],
    // A reviewed sentence that cites the code doing it is the review's to hold.
    ['Saved on the run test', 'reviewed', ['run-tests/createruntest.mdx#body.dataset_row_ids'], [cite('run_test = RunTest.objects.create('), cite('dataset_row_ids=validated_data.get("dataset_row_ids", []),')]],
    // A page description or a status row summarises the endpoint: not read here.
    ['Create a full copy of an existing dataset', 'reviewed', ['datasets/duplicate-dataset.mdx#description'], [cite('def post(self, request, dataset_id, *args, **kwargs):')]],
    // Naming words only: a reviewed entry may be a plain name.
    ['UUID of the dataset row', 'reviewed', ['a.mdx#response.dataset_row_id'], [cite('"dataset_row_id",')]],
  ]));
  assert.equal(out.length, 1);
  assert.match(out[0], /"Specific dataset row UUIDs this test run is restricted to" at run-tests\/getruntestdetails\.mdx#response\.dataset_row_ids: basis reviewed, and every citation there is a naming line/);
  assert.match(out[0], /"Specific", "test", "run", "restricted" stand in none of them/);
});

test('ruling 105: the claim words are out of the closed sets', () => {
  // verify3 round 2 plant vf6-created-at-last-modified-gloss: "Last-modified timestamp." on created_at.
  assert.deepEqual(ungroundedWords('Last-modified timestamp', 'agent-definitions/getagentdefinition.mdx#response.created_at', ['"created_at",']), ['Last', 'modified']);
  for (const w of CLAIM_WORDS) assert.deepEqual(ungroundedWords(`The ${w} value`, 'a.mdx#response.x', ['"x",']), [w], w);
  // Its field path may still name one: `total_rows` grounds "Total".
  assert.deepEqual(ungroundedWords('Total rows', 'a.mdx#response.total_rows', ['"total_rows",']), []);
});
