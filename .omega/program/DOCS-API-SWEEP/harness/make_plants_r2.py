"""Writes harness/plants-r2.json: the fix-round-1 verifier's 35 plants (vf-*, by its ids) and this round's (r2-*)."""
import json, sys
OUT = sys.argv[1]
A = 'src/pages/docs/api/'
UP = A + 'personas/updatepersona.mdx'
ERR = '<ApiSection title="Errors">'
AI_TEXT = 'Additional instructions for how this persona should behave'
AI_CITE = [{"file": "futureagi/simulate/models/persona.py", "lines": [293, 293], "token": "additional_instruction = models.TextField("},
           {"file": "futureagi/simulate/models/persona.py", "lines": [296, 296], "token": 'help_text="Additional instructions for how this persona should behave",'}]
KPI_CITE = [{"file": "futureagi/simulate/utils/sql_query.py", "lines": [373, 373], "token": "ROUND(AVG(response_time_ms)::numeric) AS avg_response,"}]
def row(code):
    return {"re": [None, r'\n[ \t]*<ParamField name="%s" type="[^"]*">\n(?:(?!</ParamField>)[\s\S])*</ParamField>' % code, '']}
def rowin(rel, code):
    r = row(code); r["re"][0] = rel; return r
def at_err(text):
    return [UP, ERR, text + '\n\n' + ERR]
P = []
add = lambda pid, edits, expect='contract': P.append([pid, edits, expect])
# The verifier's channel plants (ids as in its vplants.py).
add('vf-ch-span-title', [[UP, '    Description of the persona.\n', '    <span title="Typed into the persona editor of the dashboard.">Description of the persona.</span>\n']])
add('vf-ch-abbr-title-code', [at_err('<abbr title="The dashboard offers 51 accents.">`accent`</abbr>')])
add('vf-ch-img-alt', [at_err('<img alt="The dashboard offers 51 accents." src="/images/persona-editor.png" />')])
add('vf-ch-aria-label', [at_err('<a href="https://app.futureagi.com" aria-label="The dashboard offers 51 accents.">`accent`</a>')])
add('vf-ch-card-expr-title', [at_err('<Card title={"The dashboard offers 51 accents"} href="https://app.futureagi.com/dashboard/simulate/personas" />')])
add('vf-ch-note-expr-title', [[A + 'annotations/labels/delete-label.mdx', '<Note>\n  This performs a soft-delete.', '<Note title={"Restore it from the dashboard archive tab"}>\n  This performs a soft-delete.']])
add('vf-ch-tooltip-expr-tip', [at_err('<Tooltip tip={"The dashboard offers 51 accents."}>`accent`</Tooltip>')])
add('vf-ch-tooltip-string-tip', [at_err('<Tooltip tip="The dashboard offers 51 accents.">`accent`</Tooltip>')])
add('vf-ch-tryit-enum', [[A + 'personas/listpersonas.mdx', '"description": "Filter by simulation type: voice or text.", "type": "string"}', '"description": "Filter by simulation type: voice or text.", "type": "string", "enum": ["voice", "text", "chat"]}']])
add('vf-ch-table-code-values', [at_err('| Value |\n|---|\n| `klingon` |\n| `vulcan` |')])
add('vf-ch-json-comment', [at_err('```json\n// The dashboard offers 51 accents.\n{"status": true}\n```')])
add('vf-ch-python-trailing-comment', [at_err('```python\nimport requests  # the dashboard offers 51 accents\n```')])
add('vf-ch-mdx-expr-prose', [at_err('{"The dashboard offers 51 accents."}')])
add('vf-ch-steps-title', [at_err('<Steps>\n<Step title="Open the persona editor in the dashboard">\n`accent`\n</Step>\n</Steps>')])
add('vf-ch-details-summary', [at_err('<details><summary>The dashboard offers 51 accents.</summary>`accent`</details>')])
add('vf-ch-link-title', [at_err('[`accent`](/docs/api/personas/listpersonas "The dashboard offers 51 accents")')])
add('vf-ch-export-const', [[UP, '---\n\n<ApiPlayground', '---\nexport const tipText = "The dashboard offers 51 accents.";\n\n<ApiPlayground'], at_err('<Tooltip tip={tipText}>`accent`</Tooltip>')])
add('vf-ch-blockquote', [at_err('> The dashboard offers 51 accents.')])
add('vf-ch-accordion-title', [at_err('<Accordion title="Accents in the dashboard">\n`accent`\n</Accordion>')])
# The verifier's status-completeness plants: a raised status row removed outright.
for pid, rel, code in [('vf-402-del-createscenario', 'scenarios/createscenario.mdx', 402), ('vf-402-del-fetchassistant', 'agent-definitions/fetchassistantfromprovider.mdx', 402), ('vf-402-del-addrowswithai', 'scenarios/addscenariorowswithai.mdx', 402), ('vf-402-del-add-label', 'annotations/queues/add-label.mdx', 402), ('vf-402-del-create-queue', 'annotations/queues/create-queue.mdx', 402), ('vf-402-del-createruntest', 'run-tests/createruntest.mdx', 402), ('vf-404-del-updatepersona', 'personas/updatepersona.mdx', 404), ('vf-403-del-updatepersona', 'personas/updatepersona.mdx', 403), ('vf-400-del-updatepersona', 'personas/updatepersona.mdx', 400)]:
    add(pid, [rowin(A + rel, code)])
# The verifier's ledger-boundary plants, re-anchored where this round rewrote the gloss (updatepersona
# additional_instruction now says the model's help_text).
add('vf-gloss-ui-attribution', [[UP, '    %s.\n' % AI_TEXT, '    %s, typed into the persona editor of the dashboard.\n' % AI_TEXT],
    {"ledger": {"text": AI_TEXT + ', typed into the persona editor of the dashboard', "basis": "gloss", "at": ["personas/updatepersona.mdx#body.additional_instruction"], "cite": AI_CITE, "replaces": AI_TEXT}}])
add('vf-gloss-behaviour-false', [[UP, '    %s.\n' % AI_TEXT, '    %s, translated to English before each call.\n' % AI_TEXT],
    {"ledger": {"text": AI_TEXT + ', translated to English before each call', "basis": "gloss", "at": ["personas/updatepersona.mdx#body.additional_instruction"], "cite": AI_CITE, "replaces": AI_TEXT}}])
add('vf-gloss-on-ignored-notes', [[A + 'annotations/scores/bulk-create-scores.mdx', '  Accepted but ignored. Set `notes` on each item of `scores` instead.\n', '  Accepted but ignored. Set `notes` on each item of `scores` instead. Notes for the batch.\n'],
    {"ledger": {"text": "Notes for the batch", "basis": "gloss", "at": ["annotations/scores/bulk-create-scores.mdx#body.notes"], "cite": [{"file": "futureagi/model_hub/serializers/scores.py", "lines": [1, 80], "token": "notes"}]}}])
add('vf-reviewed-ui-kpi', [[A + 'test-executions/getkpis.mdx', 'Average response time in milliseconds.</ResponseField>', 'Average response time in milliseconds, as the KPI card on the run page shows it.</ResponseField>'],
    {"ledger": {"text": "Average response time in milliseconds, as the KPI card on the run page shows it", "basis": "reviewed", "at": ["test-executions/getkpis.mdx#response.avg_response"], "cite": KPI_CITE, "replaces": "Average response time in milliseconds"}}])
add('vf-json-request-block-invented', [at_err('### Example request\n\n```json\n{"accent_code": "klingon", "dashboard_tab": "accents"}\n```')])
add('vf-json-2xx-block-comment', [at_err('### 200\n\n```json\n// The dashboard offers 51 accents.\n{"status": true}\n```')])
add('vf-json-nohead-invented', [at_err('```json\n{"accent_code": "klingon"}\n```')])
# This round: the verify's three false glosses restored with the entries they had.
RT = A + 'run-tests/createruntest.mdx'
add('r2-false-dataset-row-ids', [[RT, '    Dataset row UUIDs. Saved on the run test.\n', '    Array of dataset row UUIDs to restrict execution to specific data entries.\n'],
    {"ledger": {"text": "Array of dataset row UUIDs to restrict execution to specific data entries", "basis": "gloss", "at": ["run-tests/createruntest.mdx#body.dataset_row_ids"], "cite": [{"file": "futureagi/simulate/views/run_test.py", "lines": [704, 704], "token": 'dataset_row_ids=validated_data.get("dataset_row_ids", []),'}], "replaces": ["Dataset row UUIDs", "Saved on the run test"]}}])
CT = A + 'dataset-evals/create-custom-eval-template.mdx'
add('r2-false-proxy-agi', [[CT, '        Saved on the template. Defaults to `true`.\n', '        Whether to route evaluation requests through the AGI proxy. Defaults to `true`.\n'],
    {"ledger": {"text": "Whether to route evaluation requests through the AGI proxy", "basis": "gloss", "at": ["dataset-evals/create-custom-eval-template.mdx#body.config.proxy_agi"], "cite": [{"file": "futureagi/model_hub/views/eval_runner.py", "lines": [3349, 3349], "token": 'proxy_agi=validated_data.get("config", {}).get("proxy_agi", True),'}], "replaces": "Saved on the template"}}])
add('r2-false-kpis-vary', [[A + 'test-executions/getkpis.mdx', '    The test execution ID.\n', '    The test execution ID. Response fields vary by agent type (voice vs. text).\n'],
    {"ledger": {"text": "Response fields vary by agent type (voice vs. text)", "basis": "gloss", "at": ["test-executions/getkpis.mdx#path.test_execution_id"], "cite": [{"file": "futureagi/simulate/views/run_test.py", "lines": [1870, 1870], "token": "def get(self, request, test_execution_id, *args, **kwargs):"}]}}])
# The crash verdict's class as a gloss: a dashboard list cited to the backend's reference choices.
add('r2-dashboard-offers-as-gloss', [[UP, '    %s.\n' % AI_TEXT, '    %s. The dashboard offers these values.\n' % AI_TEXT],
    {"ledger": {"text": "The dashboard offers these values", "basis": "gloss", "at": ["personas/updatepersona.mdx#body.additional_instruction"], "cite": AI_CITE}}])
# Finding 3: a hand sentence restating a generated default, a default badge, a generated maximum length.
SC = A + 'scenarios/createscenario.mdx'
add('r2-double-default-hand', [[SC, '    Voice provider. Defaults to `elevenlabs`. Max 100 characters.\n', '    Voice provider. Default: `"elevenlabs"`. Defaults to `elevenlabs`. Max 100 characters.\n'],
    {"ledger": {"text": 'Default: `"elevenlabs"`', "basis": "reviewed", "at": ["scenarios/createscenario.mdx#body.voice_provider"], "cite": [{"file": "futureagi/simulate/serializers/requests/scenarios.py", "lines": [116, 116], "token": 'max_length=100, required=False, default="elevenlabs"'}]}}])
add('r2-double-maxlength-hand', [[RT, '    Name for the test run. Max 255 characters.\n', '    Name for the test run. Cannot exceed 255 characters. Max 255 characters.\n'],
    {"ledger": {"text": "Cannot exceed 255 characters", "basis": "reviewed", "at": ["run-tests/createruntest.mdx#body.name"], "cite": [{"file": "futureagi/simulate/models/run_test.py", "lines": [27, 27], "token": 'name = models.CharField(max_length=255, help_text="Name of the test run")'}]}}])
CS = A + 'annotations/scores/create-score.mdx'
add('r2-double-default-badge', [[CS, '<ParamField body="score_source" type="string">\n  Origin of the score. Values: `human`, `api`, `auto`, `imported`. Defaults to `human`.\n', '<ParamField body="score_source" type="string" default="human">\n  Origin of the score (default: `human`). Values: `human`, `api`, `auto`, `imported`.\n'],
    {"ledger": {"text": "Origin of the score (default: `human`)", "basis": "reviewed", "at": ["annotations/scores/create-score.mdx#body.score_source"], "cite": [{"file": "futureagi/model_hub/serializers/scores.py", "lines": [76, 76], "token": "score_source = serializers.ChoiceField("}], "replaces": "Origin of the score"}}])
# Channels this round reads or refuses, beyond the verifier's set.
RUNS = A + 'simulation-analytics/runs.mdx'
add('r2-ch-js-trailing-comment', [[RUNS, 'const { eval_results, eval_explanation_summary } = data.result;\n', 'const { eval_results, eval_explanation_summary } = data.result; // the run page shows both\n']])
add('r2-ch-tryit-placeholder', [[A + 'personas/listpersonas.mdx', '"description": "Filter by simulation type: voice or text.", "type": "string"}', '"description": "Filter by simulation type: voice or text.", "type": "string", "placeholder": "voice, as in the dashboard"}']])
add('r2-ch-tryit-type-words', [[A + 'personas/listpersonas.mdx', '"description": "Filter by simulation type: voice or text.", "type": "string"}', '"description": "Filter by simulation type: voice or text.", "type": "string, from the dashboard"}']])
GT = A + 'test-executions/gettestexecutiondetails.mdx'
add('r2-ch-json-in-field-comment', [[GT, '    [{"column_id":"status","filter_config":{"filter_type":"text","filter_op":"equals","filter_value":"completed"}}]\n', '    [{"column_id":"status","filter_config":{"filter_type":"text","filter_op":"equals","filter_value":"completed"}}] // as the dashboard sends it\n']])
add('r2-ch-img-alt-in-field', [[UP, '    Description of the persona.\n', '    Description of the persona. <img alt="Typed into the persona editor." src="/x.png" />\n']])
add('r2-ch-import-statement', [[UP, '---\n\n<ApiPlayground', '---\nimport Tip from "../../tip.mdx";\n\n<ApiPlayground']])
add('r2-ch-expression-in-field', [[UP, '    Description of the persona.\n', '    Description of the persona. {"Shown in the persona editor."}\n']])
# A reviewed entry whose words claim an effect its naming-only citation does not show (gloss-words.mjs:
# reviewed field sentences cited only to naming lines), and the follow-up instance on getruntestdetails.
GD = A + 'run-tests/getruntestdetails.mdx'
add('r2-false-restricted-reviewed', [[GD, '    Dataset row UUIDs saved on the run test.\n', '    Specific dataset row UUIDs this test run is restricted to.\n'],
    {"ledger": {"text": "Specific dataset row UUIDs this test run is restricted to", "basis": "reviewed", "at": ["run-tests/getruntestdetails.mdx#response.dataset_row_ids"], "cite": [{"file": "futureagi/simulate/serializers/response/run_test.py", "lines": [89, 89], "token": '"dataset_row_ids",'}], "replaces": "Dataset row UUIDs saved on the run test"}}])
# Known gap, run and reported: a UI paraphrase with no surface word, held by the review alone.
add('r2-gap-ui-paraphrase-reviewed', [[A + 'test-executions/getkpis.mdx', 'Average response time in milliseconds.</ResponseField>', 'Average response time in milliseconds, as the run view prints it.</ResponseField>'],
    {"ledger": {"text": "Average response time in milliseconds, as the run view prints it", "basis": "reviewed", "at": ["test-executions/getkpis.mdx#response.avg_response"], "cite": KPI_CITE, "replaces": "Average response time in milliseconds"}}], 'gap')
add('r2-false-effect-reviewed', [[RT, '    Dataset row UUIDs. Saved on the run test.\n', '    Array of dataset row UUIDs to restrict execution to specific data entries.\n'],
    {"ledger": {"text": "Array of dataset row UUIDs to restrict execution to specific data entries", "basis": "reviewed", "at": ["run-tests/createruntest.mdx#body.dataset_row_ids"], "cite": [{"file": "futureagi/simulate/views/run_test.py", "lines": [704, 704], "token": 'dataset_row_ids=validated_data.get("dataset_row_ids", []),'}], "replaces": ["Dataset row UUIDs", "Saved on the run test"]}}])
json.dump(P, open(OUT, 'w'), indent=1, ensure_ascii=False)
print(len(P), 'plants')
