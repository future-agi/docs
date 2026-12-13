// Code examples use only what the page documents (code-examples.mjs): the four f1-g plants (a curl query,
// a Python parameter, a Python and a JS response key, each invented) fail; the committed pages pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codeExampleProblems, documentedNames } from './code-examples.mjs';

const F = '```';
const page = (code) => [
  '<ApiPlayground method="GET" endpoint="/sdk/api/v1/simulation/runs/" parameters={[{"name": "run_test_name", "in": "query"}, {"name": "summary", "in": "query"}]} />',
  '<ResponseField name="result" type="object">Holds: `eval_results`, `call_results`.</ResponseField>',
  '<ResponseField name="eval_outputs" type="object"></ResponseField>',
  'Each call holds `eval_explanation_summary`.',
  `${F}json\n{"output": 1, "reason": "x"}\n${F}`,
  code,
].join('\n\n');
const run = (code, example) => codeExampleProblems({ rel: 'runs.mdx', source: `---\ntitle: "Runs"\ndescription: "D."\n---\nNote: x.\n\n${page(code)}`, endpoint: '/sdk/api/v1/simulation/runs/', query: ['run_test_name', 'summary'], example }).join('\n');

test('the f1-g plants: an invented query parameter or response key in an example fails', () => {
  assert.match(run(`${F}bash\ncurl "https://api.futureagi.com/sdk/api/v1/simulation/runs/?run_test_name=My%20Agent%20Test&order=oldest" \\\n  -H "X-Api-Key: k"\n${F}`), /bash example sends the query parameter order/);
  assert.match(run(`${F}python\nrequests.get(url, params={\n    "run_test_name": "x",\n    "summary": "true",\n    "order": "oldest",\n})\n${F}`), /python example sends the query parameter order/);
  assert.match(run(`${F}python\nfor k, v in call["eval_verdicts"].items():\n    pass\n${F}`), /reads the key eval_verdicts/);
  assert.match(run(`${F}javascript\nconst { eval_results, eval_verdicts } = data.result;\n${F}`), /javascript example reads the key eval_verdicts/);
  assert.match(run(`${F}python\nprint(call.get("verdict"))\n${F}`), /reads the key verdict/);
  // A bare word before a colon in the page (a frontmatter key, "Note:") documents nothing.
  assert.match(run(`${F}python\nprint(data["title"], data["description"])\n${F}`), /reads the key title[\s\S]*reads the key description/);
});

test('documented names pass: fields, prose code spans, JSON blocks, the envelope; list literals and other endpoints are not read', () => {
  const ok = [
    `${F}bash\ncurl "https://api.futureagi.com/sdk/api/v1/simulation/runs/?run_test_name=x&summary=true"\n${F}`,
    `${F}python\nr = requests.get(url, params={"run_test_name": "x"})\nfor call in r.json()["result"]["call_results"]:\n    print(call["eval_outputs"], call.get("reason"), call.get("output"))\n${F}`,
    `${F}javascript\nconst { eval_results, eval_explanation_summary } = data.result;\n${F}`,
    `${F}python\npayload = {"eval_names": ["tone"]}\n${F}`,
    `${F}bash\ncurl "https://api.futureagi.com/sdk/api/v1/other/?page=2"\n${F}`,
    `${F}json\n{"invented": 1}\n${F}`,
  ];
  for (const c of ok) assert.equal(run(c), '', c);
  assert.ok(documentedNames(page('')).has('reason'), 'a JSON block documents its keys');
  assert.equal(run(`${F}python\nprint(data["result"]["call_results"][0]["duration_ms"])\n${F}`, { status: true, result: { call_results: [{ duration_ms: 1 }] } }), '', 'the response example documents its keys at every depth');
  assert.match(run(`${F}python\nprint(data["duration_ms"])\n${F}`), /reads the key duration_ms/);
});
