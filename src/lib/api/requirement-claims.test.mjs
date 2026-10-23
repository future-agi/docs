// Prose that says when a request field is required must be code-cited (requirement-claims.mjs).
// Launch-review finding (r4 docs r3 verify2, P3): "Requires `language` when `true`" planted on
// updatepersona's multilingual passed; PersonaSerializer.validate checks nothing. The class fix
// found three false or partial requirement sentences: createagentdefinition's livekit_url (never
// required), api_key/assistant_id/authentication_method/contact_number (the livekit and others
// exceptions were missing), and createscenario's agent_definition_id (required for the default
// source_type whatever generate_graph is).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareRequirements, requirementSentences } from './requirement-claims.mjs';
import { checkContracts, loadEvidence, loadViews } from '../../../scripts/tools/api-contract-check.mjs';
import { loadBackendSource } from '../../../scripts/tools/api-backend-source.mjs';
import { contractsFromReference, schemaLookupFromReference } from './backend-contract.mjs';
import { requestsFromReference } from './request-contract.mjs';
import { readPageContract } from './page-contract.mjs';
import { readPageRequest } from './page-request.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const b = loadBackendSource({ root: ROOT });
const backend = { contracts: contractsFromReference(b.doc), requests: requestsFromReference(b.doc), lookup: schemaLookupFromReference(b.doc), views: loadViews(ROOT).pages, evidence: loadEvidence(ROOT) };

function problems(rel, old, next) {
  const full = path.join(ROOT, 'src/pages/docs/api', rel);
  const source = fs.readFileSync(full, 'utf8');
  if (old !== undefined) assert.equal(source.split(old).length - 1, 1, `${rel}: ${old}`);
  const text = old === undefined ? source : source.replace(old, next);
  const r = `src/pages/docs/api/${rel}`;
  return checkContracts([{ rel: r, ...readPageContract(text, r), request: readPageRequest(text, r) }], backend.contracts,
    { endpointRefs: backend.evidence.endpointRefs, pages: backend.evidence.pages[r] ? { [r]: backend.evidence.pages[r] } : {} }, null, backend.lookup, { requests: backend.requests, views: backend.views }).problems.join('\n');
}

test('requirement sentences: a condition or a named field; a description of the field is not one', () => {
  assert.deepEqual(requirementSentences('Turns it on. Requires `language` when `true`.'), ['Requires `language` when `true`']);
  assert.deepEqual(requirementSentences('Number of annotations required per item (default: 1).'), []);
  assert.deepEqual(requirementSentences('UUID. **Required** when `kind` is `"dataset"`.'), ['**Required** when `kind` is `"dataset"`']);
  assert.deepEqual(requirementSentences('This endpoint does not require `language`.'), ['This endpoint does not require `language`']);
});

test('an uncited requirement fails, a cited one passes, and a listed one the page dropped fails', () => {
  const claim = { requirements: ['Required when `run` is `true`'] };
  const field = (description) => ({ kind: 'body', path: 'x', description });
  assert.deepEqual(compareRequirements([field('UUID. Required when `run` is `true`.')], () => claim), []);
  assert.match(compareRequirements([field('UUID. Required when `run` is `false`.')], () => claim).join('\n'), /"Required when `run` is `false`" says when it is required/);
  assert.match(compareRequirements([field('UUID.')], () => claim).join('\n'), /lists the requirement "Required when `run` is `true`", which the page no longer states/);
});

test('the committed pages pass', () => {
  for (const rel of ['personas/updatepersona.mdx', 'personas/createpersona.mdx', 'agent-definitions/createagentdefinition.mdx', 'scenarios/createscenario.mdx', 'eval-tasks/update-eval-task.mdx']) {
    assert.equal(problems(rel), '', rel);
  }
});

test('the verifier plant update-multilingual-requires-language is caught', () => {
  const out = problems('personas/updatepersona.mdx',
    'Turns multi-language support on or off. Unlike creating a persona, this endpoint does not require `language` when you set it to `true`.',
    'Enables multi-language support. Requires `language` when `true`.');
  assert.match(out, /body field multilingual: "Requires `language` when `true`" says when it is required/);
});

test('the requirement sentences the class fix corrected cannot come back', () => {
  assert.match(problems('agent-definitions/createagentdefinition.mdx',
    'This endpoint accepts a request without it for every provider, `livekit` and `livekit_bridge` included.',
    'Required for `livekit` and `livekit_bridge` providers.'), /body field livekit_url: "Required for `livekit` and `livekit_bridge` providers" says when it is required/);
  assert.match(problems('scenarios/createscenario.mdx',
    'Required when `source_type` is `"agent_definition"`, the default.',
    'Required when `generate_graph` is `true` and `source_type` is `"agent_definition"`.'), /body field agent_definition_id: "Required when `generate_graph` is `true`/);
});

test('a Try it sample that breaks a cited pattern fails (createagentdefinition contact_number)', () => {
  assert.match(problems('agent-definitions/createagentdefinition.mdx', 'contact_number: "+14155551234",', 'contact_number: "+1xxxxxxxxxx",'),
    /Try it's request body\.contact_number: "\+1xxxxxxxxxx" does not match/);
});

test('a default stated twice (attribute badge and sentence) fails', () => {
  assert.match(problems('annotations/scores/create-score.mdx', '<ParamField body="score_source" type="string">', '<ParamField body="score_source" type="string" default="human">'),
    /body field score_source: states its default twice/);
});

// Launch-review finding (r4 docs r3 verify3, P3): 7 of 7 wordings of an uncited requirement passed on
// updatepersona.language, one of them in a <Note> outside the field.
test('every wording of a requirement, and a requirement outside the field, fails', () => {
  const at = 'in `language_choices`, each with a display label.';
  for (const extra of ['Needed when `multilingual` is `true`.', 'You must send it when `multilingual` is `true`.', 'Required together with `multilingual`.',
    'Optional unless `multilingual` is `true`.', 'Cannot be empty when `multilingual` is `true`.', 'Must be non-empty when `multilingual` is `true`.']) {
    assert.match(problems('personas/updatepersona.mdx', at, `${at} ${extra}`), /body field language: ".*" says when it is required/, extra);
  }
  assert.match(problems('personas/updatepersona.mdx', '<ApiSection title="Authentication">', '<Note>`language` is required when `multilingual` is `true`.</Note>\n\n<ApiSection title="Authentication">'),
    /body field language: "`language` is required when `multilingual` is `true`" says when it is required/);
  assert.match(problems('personas/updatepersona.mdx', '<ApiSection title="Authentication">', '<Note>A key is required for every write.</Note>\n\n<ApiSection title="Authentication">'),
    /line \d+: "A key is required for every write" says when something is required; list it in the page's requirements/);
  assert.deepEqual(requirementSentences('Cannot be blank or whitespace-only.'), [], 'a hyphenated "only" is no condition');
});

// Fix round 1 probes past the verifier's plants.
test('"has to be", "send it whenever", "expected when" and "only valid with" are requirement wordings', () => {
  const at = 'in `language_choices`, each with a display label.';
  for (const extra of ['Has to be sent when `multilingual` is `true`.', 'Send it whenever `multilingual` is `true`.', 'Expected when `multilingual` is `true`.', 'Only valid with `multilingual` set to `true`.']) {
    assert.match(problems('personas/updatepersona.mdx', at, `${at} ${extra}`), /body field language: ".*" says when it is required/, extra);
  }
  for (const s of ['The expected output for this row.', 'Values to send.', 'Whether the label has a default.']) assert.deepEqual(requirementSentences(s), [], s);
});
