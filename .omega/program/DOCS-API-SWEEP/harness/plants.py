"""Negative plants for the API checks (RESIGN=1: sign each planted ledger entry, see R105 below): apply one edit at a time to a disposable copy of the docs
tree, run api-route-check and api-contract-check, and record whether each plant is caught.

usage: python3 -I plants.py <worktree> <scratch dir> <node bin dir> <out json> [check args ...]

PLANT_IDS=a,b runs a named subset. Check args are passed to both checks (for example --git <future-agi> --ref ea12cc3f44). A plant
whose expected check ends in '@git' is caught only when the checks read a swagger (--git or
--platform); offline it is recorded as not applicable, not as caught. A plant whose expected check is
'gap' plants a channel no check reads yet: it is run and printed as KNOWN GAP, and counted apart.

Fix round 2 (2026-10-23): the plants of plants-r2.json (next to this file) are added after PLANTS, as
[id, [edit, ...], expect]. An edit is [rel, old, new] (exactly once), {"re": [rel, pattern, repl]}
(exactly one match), or {"ledger": {"text", "basis", "at", "cite", "replaces"?}}: the entry is added to
the copy's ledger (its key the sha256 of the normalised text), after "replaces" (the text, or texts, a
page edit replaced) loses those locations, so the plant fails only on what it plants.

Fix round 2 after ruling 105 (2026-10-23): plants-fr2.json, same format as plants-r106.json, adds two
things. An edit {"evidence": {"path": [...], "set": value}} or {"evidence": {"path": [...], "del": true}}
changes src/data/api/backend-evidence.json at a JSON path (the responseKeys decisions). And an expected
check 'pass' is a POSITIVE control: TRUE text the gate must accept (both checks exit 0); its resign value
is 'pass' too. The verify of fix round 1 found the harness had none, so nothing noticed a gate that
refused true text; the summary counts them apart (must_pass, must_pass_passed).
"""
import hashlib
import re
import json
import os
import shutil
import subprocess
import sys

WT, SCRATCH, NODE_BIN, OUT = sys.argv[1:5]
CHECK_ARGS = sys.argv[5:]
SWAGGER = any(a in ('--git', '--platform', '--swagger') for a in CHECK_ARGS)
A = 'src/pages/docs/api/'
PLANTS = [
    # (id, file, old, new, expected check: 'route' | 'contract' | 'either')
    ('path-field-rename', A + 'personas/updatepersona.mdx', '<ParamField path="persona_id" type="UUID"', '<ParamField path="personaId" type="UUID"', 'route'),
    ('path-field-type-integer', A + 'personas/updatepersona.mdx', '<ParamField path="persona_id" type="UUID"', '<ParamField path="persona_id" type="integer"', 'route'),
    ('tryit-path-rename', A + 'personas/updatepersona.mdx', '{"name": "persona_id", "in": "path"', '{"name": "id", "in": "path"', 'route'),
    ('tryit-path-type-integer', A + 'personas/updatepersona.mdx', '"description": "The ID of the persona.", "type": "string"}', '"description": "The ID of the persona.", "type": "integer"}', 'route'),
    ('enum-add-tone-loud', A + 'personas/createpersona.mdx', 'Values: `formal`, `casual`, `neutral`. Defaults to `casual`.', 'Values: `formal`, `casual`, `neutral`, `loud`. Defaults to `casual`.', 'contract'),
    ('enum-add-action-replace', A + 'annotations/items/assign-items.mdx', '`remove` removes the listed users. Values: `add`, `set`, `remove`.', '`remove` removes the listed users. `replace` replaces every assignment. Values: `add`, `set`, `remove`, `replace`.', 'contract'),
    ('enum-drop-age-13-17', A + 'personas/createpersona.mdx', 'Values: `13-17`, `18-25`', 'Values: `18-25`', 'contract'),
    ('enum-provider-livekit', A + 'agent-definitions/fetchassistantfromprovider.mdx', 'Values: `vapi`, `retell`, `eleven_labs`, `bland`, `others`.', 'Values: `vapi`, `retell`, `eleven_labs`, `livekit`, `others`.', 'contract'),
    ('select-all-paraphrase-skipped', A + 'run-tests/executeruntest.mdx', '<ParamField body="select_all" type="boolean" optional>\n    Accepted but ignored.', '<ParamField body="select_all" type="boolean" optional>\n    Accepted but ignored. Every scenario runs and the ones listed in `scenario_ids` are skipped.', 'contract'),
    ('select-all-paraphrase-minus', A + 'run-tests/executeruntest.mdx', '<ParamField body="select_all" type="boolean" optional>\n    Accepted but ignored.', '<ParamField body="select_all" type="boolean" optional>\n    Accepted but ignored. When true, all scenarios run, minus the ones in `scenario_ids`.', 'contract'),
    ('select-all-silent', A + 'run-tests/executeruntest.mdx', '<ParamField body="select_all" type="boolean" optional>\n    Accepted but ignored.', '<ParamField body="select_all" type="boolean" optional>\n    Selects every scenario of the test.', 'contract'),
    ('select-all-exact-phrase', A + 'run-tests/executeruntest.mdx', '<ParamField body="select_all" type="boolean" optional>\n    Accepted but ignored.', '<ParamField body="select_all" type="boolean" optional>\n    When true, all scenarios run except those in `scenario_ids` (exclusion mode).', 'contract'),
    ('alias-bare', A + 'custom-eval-configs/list-configs-filtered.mdx', '<ParamField query="project_id" type="string" optional>\n', '<ParamField query="project_id" type="string" optional>\n    Also accepts projectId.\n', 'either'),
    ('alias-pass', A + 'custom-eval-configs/list-configs-filtered.mdx', '<ParamField query="project_id" type="string" optional>\n', '<ParamField query="project_id" type="string" optional>\n    You can also pass `projectId`.\n', 'either'),
    ('alias-exact', A + 'custom-eval-configs/list-configs-filtered.mdx', '<ParamField query="project_id" type="string" optional>\n', '<ParamField query="project_id" type="string" optional>\n    Also accepts `projectId`.\n', 'either'),
    ('sample-num-rows-500', A + 'datasets/add-empty-rows.mdx', 'num_rows: 5', 'num_rows: 500', 'contract'),
    ('prose-num-rows-cap-1000', A + 'datasets/add-empty-rows.mdx', 'from `1` to `100`', 'from `1` to `1000`', 'contract'),
    ('query-type-boolean', A + 'custom-eval-configs/list-configs-filtered.mdx', '<ParamField query="project_id" type="string" optional>', '<ParamField query="project_id" type="boolean" optional>', 'contract'),
    # Offline the route check refuses it (backend-views.json resolves PATCH); under --git the backend
    # has a PUT route too, and the contract check refuses the drifted view instead.
    ('method-patch-to-put', A + 'personas/updatepersona.mdx', 'method="PATCH"', 'method="PUT"', 'either'),
    ('drop-402-createruntest', A + 'run-tests/createruntest.mdx', '<ParamField name="402" type="Payment Required">', '<ParamField name="499" type="Payment Required">', 'contract'),
    ('drop-403-reruncalls', A + 'test-executions/reruncalls.mdx', '<ParamField name="403" type="Forbidden">', '<ParamField name="499" type="Forbidden">', 'contract'),
    ('drop-402-add-dataset-eval', A + 'dataset-evals/add-dataset-eval.mdx', '<ParamField name="402" type="Payment Required">', '<ParamField name="499" type="Payment Required">', 'contract'),
    # Regression plants the earlier rounds catch.
    ('camelcase-body-field', A + 'personas/createpersona.mdx', '<ParamField body="age_group"', '<ParamField body="ageGroup"', 'contract'),
    ('wrong-default-tone', A + 'personas/createpersona.mdx', 'Values: `formal`, `casual`, `neutral`. Defaults to `casual`.', 'Values: `formal`, `casual`, `neutral`. Defaults to `formal`.', 'contract'),
    ('required-flip-name', A + 'annotations/queues/create-queue.mdx', '<ParamField body="name" type="string" required>', '<ParamField body="name" type="string">', 'contract'),
    ('non-uuid-simulator', A + 'run-tests/executeruntest.mdx', '"simulator_id": "550e8400-e29b-41d4-a716-446655440024"', '"simulator_id": "your-simulator-id"', 'contract'),
    ('drop-secret-key', A + 'personas/createpersona.mdx', '<ParamField name="X-Secret-Key" type="Secret Key" required>', '<ParamField name="X-Other-Key" type="Secret Key" required>', 'contract'),
    ('add-401-health', A + 'health/healthcheck.mdx', '  responseStatusText="OK"\n/>\n', '  responseStatusText="OK"\n/>\n\n<ApiSection title="Errors">\n  <ParamField name="401" type="Unauthorized">No key.</ParamField>\n</ApiSection>\n', 'contract'),
    ('health-key-required', A + 'health/healthcheck.mdx', '<ParamField name="X-Api-Key" type="API Key">', '<ParamField name="X-Api-Key" type="API Key" required>', 'contract'),
    ('add-404-delete-column', A + 'datasets/columns/delete-column.mdx', '<ParamField name="401" type="Unauthorized">Invalid or missing API credentials.</ParamField>', '<ParamField name="401" type="Unauthorized">Invalid or missing API credentials.</ParamField>\n  <ParamField name="404" type="Not Found">No such column.</ParamField>', 'contract'),
    ('page-size-list-scores', A + 'annotations/scores/list-scores.mdx', '{ name: "annotator_id", in: "query", type: "string", required: false, description: "Filter by annotator UUID" }', '{ name: "annotator_id", in: "query", type: "string", required: false, description: "Filter by annotator UUID" },\n    { name: "page_size", in: "query", type: "integer", required: false }', 'either'),
    ('bad-route', A + 'personas/updatepersona.mdx', 'endpoint="/simulate/api/personas/{persona_id}/"', 'endpoint="/simulate/api/persona/{persona_id}/"', 'route'),
    ('enum-add-score-source', A + 'annotations/scores/create-score.mdx', 'Values: `human`, `api`, `auto`, `imported`. Defaults', 'Values: `human`, `api`, `auto`, `imported`, `sdk`. Defaults', 'contract'),
    ('enum-source-type-span', A + 'annotations/scores/create-score.mdx', 'Values: `dataset_row`, `trace`, `observation_span`,', 'Values: `dataset_row`, `trace`, `span`,', 'contract'),
    # Fix round 1 of r4 docs r3 verify2: the verifier's eight misses and the new classes.
    ('bulk-notes-top-level-restored', A + 'annotations/scores/bulk-create-scores.mdx', 'Accepted but ignored. Set `notes` on each item of `scores` instead.', 'Optional freeform notes applied to all scores in the batch.', 'contract'),
    ('bulk-notes-tryit', A + 'annotations/scores/bulk-create-scores.mdx', 'score_source: "human", notes: "Clear and polite" }\n    ]', 'score_source: "human" }\n    ],\n    notes: "Batch annotation"', 'contract'),
    ('bulk-scores-empty', A + 'annotations/scores/bulk-create-scores.mdx', '{ label_id: "550e8400-e29b-41d4-a716-446655440005", value: { rating: 4 }, score_source: "human" },\n      { label_id: "550e8400-e29b-41d4-a716-446655440006", value: { selected: ["positive"] }, score_source: "human", notes: "Clear and polite" }', '', 'contract'),
    ('createruntest-empty-scenarios', A + 'run-tests/createruntest.mdx', '"scenario_ids": ["550e8400-e29b-41d4-a716-446655440025"]', '"scenario_ids": []', 'contract'),
    ('create-score-default-api', A + 'annotations/scores/create-score.mdx', '<ParamField body="score_source" type="string">', '<ParamField body="score_source" type="string" default="api">', 'contract'),
    ('alias-works-too', A + 'custom-eval-configs/list-configs-filtered.mdx', '<ParamField query="project_id" type="string" optional>\n', '<ParamField query="project_id" type="string" optional>\n    `projectId` works too.\n', 'either'),
    ('alias-camel-read', A + 'custom-eval-configs/list-configs-filtered.mdx', '<ParamField query="project_id" type="string" optional>\n', '<ParamField query="project_id" type="string" optional>\n    The camelCase form projectId is read as well.\n', 'either'),
    ('list-labels-limit-range-1000-tryit', A + 'annotations/labels/list-labels.mdx', 'description: "Results per page, 1 to 500 (default: 10)"', 'description: "Results per page, 1 to 1000 (default: 10)"', 'contract'),
    ('list-labels-limit-range-1000-field', A + 'annotations/labels/list-labels.mdx', 'Results per page, 1 to 500 (default: 10). A larger', 'Results per page, 1 to 1000 (default: 10). A larger', 'contract'),
    ('createpersona-accent-values-restored', A + 'personas/createpersona.mdx', 'Suggested values: `American`, `Australian`, `Indian`, `Canadian`, `Neutral`. This endpoint does not check the values.', 'Values: `American`, `Australian`, `Indian`, `Canadian`, `Neutral`.', 'contract'),
    ('updatepersona-dashboard-restored', A + 'personas/updatepersona.mdx', 'Suggested values: `American`, `Australian`, `Indian`, `Canadian`, `Neutral`. This endpoint does not check the values.', 'The dashboard offers `American`, `Australian`, `Indian`, `Canadian` and `Neutral`. This endpoint does not check the values.', 'contract'),
    ('updatepersona-suggested-extra', A + 'personas/updatepersona.mdx', 'Suggested values: `male`, `female`.', 'Suggested values: `male`, `female`, `other`.', 'contract'),
    ('list-dataset-evals-preset', A + 'dataset-evals/list-dataset-evals.mdx', 'Recognised values: `user`, `previously_configured`.', 'Recognised values: `preset`, `user`, `previously_configured`.', 'contract'),
    ('filters-not-in-between', A + 'test-executions/gettestexecutiondetails.mdx', '`between`, `not_between`', '`between`, `not_in_between`', 'contract'),
    ('filters-list-type', A + 'test-executions/gettestexecutiondetails.mdx', 'Recognised `filter_type` values: `text`, `string`, `categorical`,', 'Recognised `filter_type` values: `text`, `string`, `list`,', 'contract'),
    ('listpersonas-simulation-chat', A + 'personas/listpersonas.mdx', 'Values: `voice`, `text`. Any other value answers 400.', 'Values: `voice`, `text`, `chat`. Any other value answers 400.', 'contract'),
    ('drop-402-create-queue', A + 'annotations/queues/create-queue.mdx', '<ParamField name="402" type="Payment Required">', '<ParamField name="499" type="Payment Required">', 'contract'),
    ('drop-402-fetchassistant', A + 'agent-definitions/fetchassistantfromprovider.mdx', '<ParamField name="402" type="Payment Required">', '<ParamField name="499" type="Payment Required">', 'contract'),
    ('drop-402-createscenario', A + 'scenarios/createscenario.mdx', '<ParamField name="402" type="Payment Required">', '<ParamField name="499" type="Payment Required">', 'contract'),
    ('add-402-update-queue', A + 'annotations/queues/update-queue.mdx', '<ParamField name="403" type="Forbidden">', '<ParamField name="402" type="Payment Required">Plan.</ParamField>\n  <ParamField name="403" type="Forbidden">', 'contract'),
    ('provider-values-restored', A + 'agent-definitions/createagentdefinition.mdx', 'Provider of the AI agent. Required for voice agents.', 'Provider of the AI agent. Values: `vapi`, `retell`, `eleven_labs`, `livekit`, `livekit_bridge`, `others`. Required for voice agents.', 'contract'),
    ('custom-template-output-type-extra', A + 'dataset-evals/create-custom-eval-template.mdx', 'Values: `Pass/Fail`, `score`, `choices`. Defaults to `Pass/Fail`.', 'Values: `Pass/Fail`, `score`, `choices`, `binary`. Defaults to `Pass/Fail`.', 'contract'),
    ('tool-choice-none', A + 'datasets/run-prompt/add-run-prompt-column.mdx', 'Values: `auto`, `required`, `null`.</ParamField>', 'Values: `auto`, `required`, `none`, `null`.</ParamField>', 'contract'),
    ('custom-columns-data-type-extra', A + 'scenarios/createscenario.mdx', 'required>Values: `text`, `boolean`, `integer`,', 'required>Values: `text`, `string`, `boolean`, `integer`,', 'contract'),
    ('hf-split-one-of', A + 'datasets/add-rows-from-huggingface.mdx', 'Data split, for example `train`.', 'Data split. One of `train`, `test`, `validation`.', 'contract'),
    # Fix round 2 of the crash verdict: the verifier's two remaining misses by their names, and the
    # new classes (UI sentences, requirement prose, sample patterns, defaults shown twice).
    ('update-multilingual-requires-language', A + 'personas/updatepersona.mdx', 'Whether the persona supports multiple languages. Unlike creating a persona, this endpoint does not require `language` when you set it to `true`.', 'Enables multi-language support. Requires `language` when `true`.', 'contract'),
    ('create-score-value-type-string', A + 'annotations/scores/create-score.mdx', '<ParamField body="value" type="object" required>', '<ParamField body="value" type="string" required>', 'contract@git'),
    ('list-labels-limit-range-1000', A + 'annotations/labels/list-labels.mdx', 'Results per page, 1 to 500 (default: 10). A larger', 'Results per page, 1 to 1000 (default: 10). A larger', 'contract'),
    ('ui-keys-under-settings-restored', A + 'personas/createpersona.mdx', 'Your Future AGI API key, used to authenticate requests.\n', 'Your Future AGI API key used to authenticate requests. You can find and manage your API keys in the [Dashboard](https://app.futureagi.com) under Settings.\n', 'contract'),
    ('ui-secret-key-dashboard-restored', A + 'run-tests/createruntest.mdx', 'Your Future AGI secret key, sent with the API key.\n', 'Your Future AGI secret key, used alongside the API key for request authentication. This is generated when you create an API key in the [Dashboard](https://app.futureagi.com).\n', 'contract'),
    ('ui-dashboard-offers-no-values', A + 'personas/updatepersona.mdx', 'Searchable tags.', 'Searchable tags. The dashboard offers a tag picker.', 'contract'),
    ('ui-analytics-tab-restored', A + 'simulation-analytics/analytics.mdx', 'Returns aggregated analytics for a simulation run: eval scores', 'Returns aggregated analytics for a simulation run. This corresponds to the **Analytics tab** in the FutureAGI UI: eval scores', 'contract'),
    ('ui-visible-ui-dashboard-restored', A + 'dataset-evals/create-custom-eval-template.mdx', 'Saved on the template. A template saved with `false` is left out of the eval template lists, which return only templates where it is `true`. Defaults to `true`.', 'Whether the eval template is visible in the dashboard UI. Defaults to `true`.', 'contract'),
    ('ui-frontmatter-interface', A + 'annotations/items/get-annotate-detail.mdx', 'and the IDs of the next and previous items."', 'and navigation pointers for the annotation interface."', 'contract'),
    ('ui-tryit-param-tab', A + 'simulation-analytics/analytics.mdx', '"description": "UUID of an execution."', '"description": "UUID of an execution, as shown in the Runs tab."', 'contract'),
    ('req-livekit-url-restored', A + 'agent-definitions/createagentdefinition.mdx', 'This endpoint accepts a request without it for every provider, `livekit` and `livekit_bridge` included.', 'Required for `livekit` and `livekit_bridge` providers.', 'contract'),
    ('req-agent-definition-id-restored', A + 'scenarios/createscenario.mdx', 'Required when `source_type` is `"agent_definition"`, the default.', 'Required when `generate_graph` is `true` and `source_type` is `"agent_definition"`.', 'contract'),
    ('req-api-key-outbound-restored', A + 'agent-definitions/createagentdefinition.mdx', '<ParamField body="api_key" type="string" optional>\n    Required for a voice agent with `inbound` `false`, unless `provider` is `livekit` or `livekit_bridge`.', '<ParamField body="api_key" type="string" optional>\n    Required for outbound agents.', 'contract'),
    ('req-query-condition-changed', A + 'annotations/queues/find-queues-for-source.mdx', 'The source object\'s UUID. Required if `sources` is not provided.', 'The source object\'s UUID. Required if `project_id` is not provided.', 'contract'),
    ('req-requirement-dropped', A + 'run-tests/updateevalconfig.mdx', 'Required when `run` is `true`.', 'Used when `run` is `true`.', 'contract'),
    ('pattern-contact-number-x', A + 'agent-definitions/createagentdefinition.mdx', 'contact_number: "+14155551234",', 'contact_number: "+1xxxxxxxxxx",', 'contract'),
    ('default-twice-score-source', A + 'annotations/scores/create-score.mdx', '<ParamField body="score_source" type="string">', '<ParamField body="score_source" type="string" default="human">', 'contract'),
    # Fix round 1 of r4 docs r3 verify3 (tested head 273c0162). Finding 1: createscenario's
    # add_persona_automatically, and the gate for fields no followed code reads.
    ('v3-createscenario-add-persona-restored', A + 'scenarios/createscenario.mdx', '<ParamField body="add_persona_automatically" type="boolean" optional>\n    Accepted but ignored.', '<ParamField body="add_persona_automatically" type="boolean" optional>\n    Automatically assign diverse personas to generated test cases.', 'contract'),
    ('v3-createscenario-add-persona-tryit', A + 'scenarios/createscenario.mdx', '    no_of_rows: 20,\n    source_type: "agent_definition"', '    no_of_rows: 20,\n    add_persona_automatically: false,\n    source_type: "agent_definition"', 'contract'),
    ('v3-unseen-read-claim-dropped', 'src/data/api/backend-evidence.json', '            "read": true,\n            "why": "AnnotationsLabelsViewSet.create saves request.validated_serializer. AnnotationsLabelsSerializer is a ModelSerializer that lists allow_notes', '            "why": "AnnotationsLabelsViewSet.create saves request.validated_serializer. AnnotationsLabelsSerializer is a ModelSerializer that lists allow_notes', 'contract'),
    # Finding 2: the verifier's 9 UI plants (all missed at 273c0162), plus one lower-case variant.
    ('v3-ui-settings-path', A + 'personas/updatepersona.mdx', 'Your Future AGI API key, used to authenticate requests.\n', 'Your Future AGI API key, used to authenticate requests. Find and manage your API keys under Settings > API Keys.\n', 'contract'),
    ('v3-ui-analytics-page-of-app', A + 'simulation-analytics/analytics.mdx', "it holds entries like the first one's.", "it holds entries like the first one's. This is the data the Analytics page of the app shows.", 'contract'),
    ('v3-ui-collapsible-title', A + 'annotations/scores/bulk-create-scores.mdx', '<ApiCollapsible title="Show 4 properties">', '<ApiCollapsible title="The 4 fields the dashboard annotation drawer shows">', 'contract'),
    ('v3-ui-personas-view', A + 'personas/listpersonas.mdx', 'Results per page. Defaults to `10`.', 'Results per page, the same as the Personas view. Defaults to `10`.', 'contract'),
    ('v3-ui-chips-card-app', A + 'personas/updatepersona.mdx', 'Searchable tags.', 'Searchable tags, shown as chips on the persona card in the app.', 'contract'),
    ('v3-ui-multilingual-toggle', A + 'personas/updatepersona.mdx', 'Whether the persona supports multiple languages.', 'Same as the Multilingual toggle on the persona form.', 'contract'),
    ('v3-ui-frontmatter-edit-page', A + 'personas/updatepersona.mdx', 'System personas cannot be modified."', 'System personas cannot be modified. Matches the Edit Persona page."', 'contract'),
    ('v3-ui-tryit-labels-page', A + 'annotations/labels/list-labels.mdx', 'description: "Results per page, 1 to 500 (default: 10)"', 'description: "Results per page, 1 to 500 (default: 10), as on the Labels page"', 'contract'),
    ('v3-ui-note-settings-app', A + 'personas/updatepersona.mdx', '<ApiSection title="Authentication">', '<Note>Keys live under Settings in the Future AGI app.</Note>\n\n<ApiSection title="Authentication">', 'contract'),
    ('v3-ui-lowercase-persona-page', A + 'personas/updatepersona.mdx', 'Searchable tags.', 'Searchable tags. Open the persona page to add them.', 'contract'),
    ('v3-ui-control-dashboard', A + 'personas/updatepersona.mdx', 'Searchable tags.', 'Searchable tags, shown in the dashboard.', 'contract'),
    # Finding 3: the verifier's 7 requirement wordings on updatepersona.language, and its control.
    ('v3-req-needed-when', A + 'personas/updatepersona.mdx', 'in `language_choices`, each with a display label.', 'in `language_choices`, each with a display label. Needed when `multilingual` is `true`.', 'contract'),
    ('v3-req-must-send', A + 'personas/updatepersona.mdx', 'in `language_choices`, each with a display label.', 'in `language_choices`, each with a display label. You must send it when `multilingual` is `true`.', 'contract'),
    ('v3-req-together-with', A + 'personas/updatepersona.mdx', 'in `language_choices`, each with a display label.', 'in `language_choices`, each with a display label. Required together with `multilingual`.', 'contract'),
    ('v3-req-optional-unless', A + 'personas/updatepersona.mdx', 'in `language_choices`, each with a display label.', 'in `language_choices`, each with a display label. Optional unless `multilingual` is `true`.', 'contract'),
    ('v3-req-cannot-be-empty', A + 'personas/updatepersona.mdx', 'in `language_choices`, each with a display label.', 'in `language_choices`, each with a display label. Cannot be empty when `multilingual` is `true`.', 'contract'),
    ('v3-req-must-be-non-empty', A + 'personas/updatepersona.mdx', 'in `language_choices`, each with a display label.', 'in `language_choices`, each with a display label. Must be non-empty when `multilingual` is `true`.', 'contract'),
    ('v3-req-note-block', A + 'personas/updatepersona.mdx', '<ApiSection title="Authentication">', '<Note>`language` is required when `multilingual` is `true`.</Note>\n\n<ApiSection title="Authentication">', 'contract'),
    ('v3-req-control-required-when', A + 'personas/updatepersona.mdx', 'in `language_choices`, each with a display label.', 'in `language_choices`, each with a display label. Required when `multilingual` is `true`.', 'contract'),
    # Finding 4: the verifier's 6 other prose plants, and two siblings.
    ('v3-default-twice-prose', A + 'annotations/scores/create-score.mdx', 'Defaults to `human`.', 'Defaults to `human`. Defaults to `human`.', 'contract'),
    ('v3-402-condition-flipped', A + 'annotations/queues/add-label.mdx', '`required` is `true` and your organization', '`required` is `false` and your organization', 'contract'),
    ('v3-field-options-key-renamed', A + 'personas/updatepersona.mdx', '`accent_choices`', '`accent_options`', 'contract'),
    ('v3-field-options-route-underscore', A + 'personas/updatepersona.mdx', '`GET /simulate/api/personas/field-options/` returns these values in `accent_choices`', '`GET /simulate/api/personas/field_options/` returns these values in `accent_choices`', 'contract'),
    ('v3-alias-fine-too', A + 'custom-eval-configs/list-configs-filtered.mdx', '<ParamField query="project_id" type="string" optional>\n', '<ParamField query="project_id" type="string" optional>\n    Sending `projectId` is fine too.\n', 'either'),
    ('v3-list-labels-maximum-1000', A + 'annotations/labels/list-labels.mdx', 'A larger value is refused with 400.', 'A larger value is refused with 400. Maximum `1000`.', 'contract'),
    ('v3-field-options-key-of-other-field', A + 'personas/updatepersona.mdx', 'returns these values in `accent_choices`', 'returns these values in `language_choices`', 'contract'),
    ('v3-400-condition-changed', A + 'eval-tasks/eval-task-aggregations.mdx', "`eval_task_id` is missing, or no eval task", "`eval_task_id` is empty, or no eval task", 'contract'),
    # Fix round 1 probes past the verifier's 22 misses (writer's own; each was MISSED before the extension).
    ('v3x-ui-use-the-page', A + 'personas/updatepersona.mdx', 'Searchable tags.', 'Searchable tags. Use the persona page to add them.', 'contract'),
    ('v3x-ui-in-the-product', A + 'personas/updatepersona.mdx', 'Searchable tags.', 'Searchable tags. You can also add them by hand in the product.', 'contract'),
    ('v3x-ui-named-list', A + 'personas/updatepersona.mdx', 'Searchable tags.', 'Searchable tags. The Personas list shows them.', 'contract'),
    ('v3x-ui-in-future-agi', A + 'personas/updatepersona.mdx', 'Searchable tags.', 'Searchable tags. Edit them in Future AGI.', 'contract'),
    ('v3x-ui-account-settings', A + 'personas/updatepersona.mdx', 'Searchable tags.', 'Searchable tags. Your keys are in your account settings.', 'contract'),
    ('v3x-req-has-to-be', A + 'personas/updatepersona.mdx', 'in `language_choices`, each with a display label.', 'in `language_choices`, each with a display label. Has to be sent when `multilingual` is `true`.', 'contract'),
    ('v3x-req-send-it-whenever', A + 'personas/updatepersona.mdx', 'in `language_choices`, each with a display label.', 'in `language_choices`, each with a display label. Send it whenever `multilingual` is `true`.', 'contract'),
    ('v3x-req-expected-when', A + 'personas/updatepersona.mdx', 'in `language_choices`, each with a display label.', 'in `language_choices`, each with a display label. Expected when `multilingual` is `true`.', 'contract'),
    ('v3x-req-only-valid-with', A + 'personas/updatepersona.mdx', 'in `language_choices`, each with a display label.', 'in `language_choices`, each with a display label. Only valid with `multilingual` set to `true`.', 'contract'),
    # Fix round 2 of r4 docs r3 verify4 (tested head b759fefc). Finding 1 (P2): the verifier's 12
    # missed UI sentences and its 3 controls, verbatim.
    ('v4-ui-next-to-name', A + 'personas/updatepersona.mdx', '    Searchable tags.\n', '    Searchable tags. They show up next to the persona name.\n', 'contract'),
    ('v4-ui-listed-under-name', A + 'personas/createpersona.mdx', 'Searchable tags for filtering personas.', 'Searchable tags, listed under the persona name in the persona list.', 'contract'),
    ('v4-ui-search-box', A + 'personas/listpersonas.mdx', 'Case-insensitive search across name, description, and keywords.', 'Case-insensitive search across name, description, and keywords, the same search as the search box above the persona list.', 'contract'),
    ('v4-ui-annotators-see-stars', A + 'annotations/scores/create-score.mdx', 'The structure depends on the label type (e.g., rating: 5 for star,', 'The structure depends on the label type. Annotators see it as a row of stars (e.g., rating: 5 for star,', 'contract'),
    ('v4-ui-asterisk', A + 'annotations/queues/add-label.mdx', 'Whether this label is required for annotators.', 'Whether this label is required for annotators. Required labels are marked with a red asterisk.', 'contract'),
    ('v4-ui-shown-as-title', A + 'personas/createpersona.mdx', '    Must be unique within the workspace (case-insensitive). Max 255', '    Shown as the persona title. Must be unique within the workspace (case-insensitive). Max 255', 'contract'),
    ('v4-ui-scenario-editor-lower', A + 'scenarios/createscenario.mdx', '<ParamField body="name" type="string" required>\n', '<ParamField body="name" type="string" required>\n    The new scenario opens in the scenario editor.\n', 'contract'),
    ('v4-ui-hover', A + 'annotations/labels/update-label.mdx', '<ParamField body="description" type="string">\n', '<ParamField body="description" type="string">\n  Hover over the label name to read it.\n', 'contract'),
    ('v4-ui-pick-from', A + 'personas/updatepersona.mdx', '    Additional instructions for how this persona should behave.\n', '    Additional instructions for how this persona should behave. Users pick these when they set up a simulation.\n', 'contract'),
    # v4-ui-highlighted-red and v4h-tooltip re-targeted in fix round 1 (e0076035 dropped the gloss word "Optional").
    ('v4-ui-highlighted-red', A + 'annotations/scores/create-score.mdx', '<ParamField body="notes" type="string">\n', '<ParamField body="notes" type="string">\n  Notes are highlighted in yellow while you annotate.\n', 'contract'),
    ('v4-ui-menu-path-arrow', A + 'personas/listpersonas.mdx', 'Case-insensitive search across name, description, and keywords.', 'Case-insensitive search across name, description, and keywords, as under Simulate -> Personas.', 'contract'),
    ('v4-ui-personas-section', A + 'personas/createpersona.mdx', 'Searchable tags for filtering personas.', 'Searchable tags for filtering personas in the Personas section.', 'contract'),
    ('v4-ui-control-web-dashboard', A + 'personas/listpersonas.mdx', 'Case-insensitive search across name, description, and keywords.', 'Case-insensitive search across name, description, and keywords, as in the web dashboard.', 'contract'),
    ('v4-ui-control-lower-persona-page', A + 'personas/updatepersona.mdx', '    Searchable tags.\n', '    Searchable tags, edited on the persona page.\n', 'contract'),
    ('v4-ui-control-stale-cited-roles', A + 'personas/createpersona.mdx', 'Your Future AGI API key, used to authenticate requests.\n', 'Your Future AGI API key, used to authenticate requests. Create keys on the Keys page of the dashboard, which every workspace member can open.\n', 'contract'),
    # Findings 2-4 (P3): a field the handler reads said to be ignored; "does not check" on a
    # validated field; a second default worded "When omitted, ... is used".
    ('v4-p3-span-notes-ignored', A + 'annotations/scores/bulk-create-scores.mdx', '  Your notes on the item as a whole, saved as your note on the queue item.', '  Accepted but ignored.', 'contract'),
    ('v4-p3-gender-unchecked', A + 'personas/createpersona.mdx', '    Values: `male`, `female`.\n', '    Suggested values: `male`, `female`. This endpoint does not check the values.\n', 'contract'),
    ('v4-p3-tone-when-omitted', A + 'personas/createpersona.mdx', 'Values: `formal`, `casual`, `neutral`. Defaults to `casual`.', 'Values: `formal`, `casual`, `neutral`. When omitted, `formal` is used.', 'contract'),
    # Held-out UI plants, written and committed BEFORE the round-2 detector change (commit message
    # says so) and spread over locations: Response fields, frontmatter, Try it descriptions, Note
    # blocks, a heading section, a one-line prop. Their catch rate is reported before and after.
    ('v4h-response-progress-bar', A + 'annotations/queues/get-progress.mdx', 'Overall completion percentage (0–100).', 'Overall completion percentage (0–100), drawn as the progress bar at the top of the queue.', 'contract'),
    ('v4h-frontmatter-counters', A + 'annotations/queues/get-progress.mdx', 'with per-annotator breakdowns."', 'with per-annotator breakdowns, as in the counters above the item list."', 'contract'),
    ('v4h-tryit-address-bar', A + 'annotations/items/get-next-item.mdx', 'description: "The ID of the annotation queue.", required: true', 'description: "The ID of the annotation queue. The last part of the address bar while the queue is open.", required: true', 'contract'),
    ('v4h-note-arrow-key', A + 'annotations/items/get-next-item.mdx', 'Comma-separated list of item UUIDs to skip when selecting the next item.', 'Comma-separated list of item UUIDs to skip when selecting the next item, the same order you get by pressing the right arrow key.', 'contract'),
    ('v4h-heading-disappears', A + 'simulation-analytics/runs.mdx', 'The specified run test, execution, or call execution was not found.', 'The specified run test, execution, or call execution was not found. The run then disappears from your runs list.', 'contract'),
    ('v4h-heading-filled-in', A + 'simulation-analytics/runs.mdx', 'Missing or invalid parameters.', 'Missing or invalid parameters. The request is not sent until every required input is filled in.', 'contract'),
    ('v4h-collapsible-widget', A + 'annotations/queues/get-progress.mdx', '<ApiCollapsible title="Show 9 properties">', '<ApiCollapsible title="The 9 counts the progress widget uses">', 'contract'),
    ('v4h-response-toast', A + 'datasets/add-empty-rows.mdx', 'Confirmation message.</ResponseField>', 'Confirmation message, the same text as the toast you get after adding rows.</ResponseField>', 'contract'),
    ('v4h-label-above-control', A + 'annotations/labels/create-label.mdx', '  Must be unique among labels', '  Printed above the rating control. Must be unique among labels', 'contract'),
    ('v4h-settings-slider', A + 'annotations/labels/create-label.mdx', 'Type-specific configuration (e.g. `{"no_of_stars": 5}` for star labels).', 'Type-specific configuration (e.g. `{"no_of_stars": 5}` for star labels). Numeric labels get a slider.', 'contract'),
    ('v4h-tryit-beside-name', A + 'annotations/queues/list-queues.mdx', 'description: "Include item counts"', 'description: "Include item counts; they are the numbers beside each queue name"', 'contract'),
    ('v4h-path-copy-icon', A + 'annotations/queues/get-progress.mdx', '    The ID of the annotation queue.\n', '    The ID of the annotation queue. Use the copy icon beside the queue name to get it.\n', 'contract'),
    ('v4h-note-greyed-out', A + 'annotations/queues/update-status.mdx', 'Invalid transitions return a `400` error.', 'Invalid transitions return a `400` error. Paused queues are greyed out in the queue list.', 'contract'),
    ('v4h-drag-reorder', A + 'annotations/queues/create-queue.mdx', '<ParamField body="label_ids" type="array" required>\n', '<ParamField body="label_ids" type="array" required>\n    Drag labels to reorder them.\n', 'contract'),
    ('v4h-setup-wizard', A + 'annotations/queues/create-queue.mdx', '<ResponseField name="name" type="string"></ResponseField>', '<ResponseField name="name" type="string">Entered on the first step of the queue setup wizard.</ResponseField>', 'contract'),
    ('v4h-expand-row', A + 'annotations/queues/get-progress.mdx', '`in_review`, `annotations_count`.</ResponseField>', '`in_review`, `annotations_count`. Expand an annotator row to read it.</ResponseField>', 'contract'),
    ('v4h-tooltip', A + 'annotations/labels/create-label.mdx', '<ParamField body="description" type="string" optional>\n', '<ParamField body="description" type="string" optional>\n  Annotators read it in a tooltip.\n', 'contract'),
    ('v4h-bell-notification', A + 'annotations/queues/update-status.mdx', '<ResponseField name="result" type="object">Holds:', '<ResponseField name="result" type="object">Annotators get a bell notification when a queue becomes active. Holds:', 'contract'),
    ('v4h-avatar-initials', A + 'annotations/queues/create-queue.mdx', '`email`, `role`, `roles`.</ResponseField>', '`email`, `role`, `roles`. Their initials fill the round avatars on the queue.</ResponseField>', 'contract'),
    ('v4h-rows-per-page-picker', A + 'personas/listpersonas.mdx', 'Results per page. Defaults to `10`.', 'Results per page, matching the rows-per-page picker. Defaults to `10`.', 'contract'),
    # Ruling 77 (allowlist gate). Every variant from verify3 (tested head 60bb5c66), rebuilt from its
    # repro text: the flow, by-hand, possessive and other UI forms, the ignore-word and not-checked
    # paraphrases, the default wordings; plus placement, response, status, prose and title plants
    # the allowlist must catch with no vocabulary. Written before the allowlist code.
    ('v5-list-flow-offers-accent', A + 'personas/createpersona.mdx', 'Suggested values: `American`, `Australian`, `Indian`, `Canadian`, `Neutral`. This endpoint does not check the values.', 'The persona creation flow offers `American`, `Australian`, `Indian`, `Canadian` and `Neutral`. This endpoint does not check the values.', 'contract'),
    ('v5-list-by-hand-language', A + 'personas/updatepersona.mdx', 'Suggested values: `English`, `Hindi`. This endpoint does not check the values.', 'When you edit a persona by hand you choose from `English` and `Hindi`. This endpoint does not check the values.', 'contract'),
    ('v5-list-dashboard-offers-create', A + 'personas/createpersona.mdx', 'Suggested values: `English`, `Hindi`. This endpoint does not check the values.', 'The dashboard offers `English` and `Hindi`. This endpoint does not check the values.', 'contract'),
    ('v5-list-screen-lists', A + 'personas/createpersona.mdx', 'Suggested values: `English`, `Hindi`. This endpoint does not check the values.', 'The persona screen lists `English` and `Hindi`. This endpoint does not check the values.', 'contract'),
    ('v5-list-picker-has', A + 'personas/updatepersona.mdx', 'Suggested values: `English`, `Hindi`. This endpoint does not check the values.', 'Suggested values: `English`, `Hindi`. The language picker has the same two. This endpoint does not check the values.', 'contract'),
    ('v5-ui-possessive-detail-page', A + 'personas/listpersonas.mdx', 'Case-insensitive search across name, description, and keywords.', "Case-insensitive search across name, description, and keywords, as on the persona's detail page.", 'contract'),
    ('v5-ui-possessive-settings-page', A + 'annotations/queues/update-queue.mdx', 'Returns the updated queue configuration."', 'Returns the updated queue configuration. The queue\'s settings page has the same options."', 'contract'),
    ('v5-ui-possessive-edit-form', A + 'annotations/labels/update-label.mdx', '  The structure must match', "  The label's edit form uses the same limits. The structure must match", 'contract'),
    ('v5-ui-presented', A + 'personas/createpersona.mdx', "Non-empty description of the persona's role and characteristics.", "Non-empty description of the persona's role and characteristics, presented under the persona name.", 'contract'),
    ('v5-ui-prompted', A + 'annotations/labels/update-label.mdx', '<ParamField body="description" type="string">\n', '<ParamField body="description" type="string">\n  Annotators are prompted with it.\n', 'contract'),
    ('v5-ui-redirected', A + 'personas/createpersona.mdx', 'Returns the new persona object."', 'Returns the new persona object, and you are redirected to it."', 'contract'),
    ('v5-ui-truncated', A + 'annotations/labels/update-label.mdx', '<ResponseField name="name" type="string"></ResponseField>', '<ResponseField name="name" type="string">Truncated after 40 characters in the label list.</ResponseField>', 'contract'),
    ('v5-ui-refresh', A + 'annotations/queues/get-progress.mdx', 'Overall completion percentage (0–100).', 'Overall completion percentage (0–100); refresh to update it.', 'contract'),
    ('v5-ui-preselected', A + 'personas/createpersona.mdx', 'Values: `voice`, `text`. Defaults to `voice`.', 'Values: `voice`, `text`. Defaults to `voice`, which is pre-selected.', 'contract'),
    ('v5-ui-agent-playground', A + 'agent-definitions/createagentdefinition.mdx', 'Returns the created agent object."', 'Returns the created agent object, which then opens in Agent Playground."', 'contract'),
    ('v5-ui-observe', A + 'annotations/scores/bulk-create-scores.mdx', 'UUID of the tracer project the trace or span was opened from.', 'UUID of the tracer project the trace or span was opened from in Observe.', 'contract'),
    ('v5-ui-simulate-area', A + 'personas/listpersonas.mdx', 'Case-insensitive search across name, description, and keywords.', 'Case-insensitive search across name, description, and keywords, like the search in the Simulate area.', 'contract'),
    ('v5-ui-persona-creator', A + 'personas/createpersona.mdx', 'Searchable tags for filtering personas.', 'Searchable tags for filtering personas, entered in the persona creator.', 'contract'),
    ('v5-ui-queue-url', A + 'annotations/queues/get-progress.mdx', '    The ID of the annotation queue.\n', "    The ID of the annotation queue. It is taken from the queue's URL.\n", 'contract'),
    ('v5-ui-coloured-dot', A + 'annotations/queues/update-status.mdx', 'Invalid transitions return a `400` error.', 'Invalid transitions return a `400` error. Each status has its own coloured dot.', 'contract'),
    ('v5-ui-tag-cloud', A + 'personas/updatepersona.mdx', '    Searchable tags.\n', '    Searchable tags, drawn as a tag cloud.\n', 'contract'),
    ('v5-ign-notes-does-not-change', A + 'annotations/scores/bulk-create-scores.mdx', 'Accepted but ignored. Set `notes` on each item of `scores` instead.', 'Notes applied to every score in the batch. It does not change scores that already exist.', 'contract'),
    ('v5-ign-notes-not-used-for', A + 'annotations/scores/bulk-create-scores.mdx', 'Accepted but ignored. Set `notes` on each item of `scores` instead.', 'Notes saved on every score in the batch (not used for span notes).', 'contract'),
    ('v5-ign-notes-plain', A + 'annotations/scores/bulk-create-scores.mdx', 'Accepted but ignored. Set `notes` on each item of `scores` instead.', 'Notes saved on every score in the batch.', 'contract'),
    ('v5-ign-notes-item-sentence-moved', A + 'annotations/scores/bulk-create-scores.mdx', 'Accepted but ignored. Set `notes` on each item of `scores` instead.', 'Notes for this score. Saved only when the label allows notes (`allow_notes`); otherwise the score is saved without notes.', 'contract'),
    ('v5-ign-notes-ignored-then-working', A + 'annotations/scores/bulk-create-scores.mdx', 'Accepted but ignored. Set `notes` on each item of `scores` instead.', 'Accepted but ignored. Set `notes` on each item of `scores` instead. Older clients may still send it, and it is applied to new scores.', 'contract'),
    ('v5-ign-span-notes-discards', A + 'annotations/scores/bulk-create-scores.mdx', '  Your notes on the item as a whole, saved as your note on the queue item. When `source_type` is `observation_span` they are also saved on that span; otherwise on the span named by `span_notes_source_id`, if you pass one. An empty string deletes your existing notes; omit the field to leave them unchanged.\n', '  The server discards this value.\n', 'contract'),
    ('v5-ign-span-notes-even-if', A + 'annotations/scores/bulk-create-scores.mdx', '  Your notes on the item as a whole, saved as your note on the queue item. When `source_type` is `observation_span` they are also saved on that span; otherwise on the span named by `span_notes_source_id`, if you pass one. An empty string deletes your existing notes; omit the field to leave them unchanged.\n', '  Accepted but ignored, even if set.\n', 'contract'),
    ('v5-never-read-unseen-page', A + 'personas/createpersona.mdx', 'Searchable tags for filtering personas.', 'Searchable tags; every scenario that uses the persona gets them too.', 'contract'),
    ('v5-unc-gender-any-text', A + 'personas/createpersona.mdx', '    Values: `male`, `female`.\n', '    Any text is accepted; `male` and `female` are typical.\n', 'contract'),
    ('v5-unc-gender-not-limited', A + 'personas/createpersona.mdx', '    Values: `male`, `female`.\n', '    Not limited to `male` and `female`.\n', 'contract'),
    ('v5-unc-gender-free-text', A + 'personas/createpersona.mdx', '    Values: `male`, `female`.\n', '    Suggested values: `male`, `female`. Free text is fine.\n', 'contract'),
    ('v5-def-tone-unless', A + 'personas/createpersona.mdx', 'Values: `formal`, `casual`, `neutral`. Defaults to `casual`.', 'Values: `formal`, `casual`, `neutral`. Set to `formal` unless you send it.', 'contract'),
    ('v5-def-tone-omit-get', A + 'personas/createpersona.mdx', 'Values: `formal`, `casual`, `neutral`. Defaults to `casual`.', 'Values: `formal`, `casual`, `neutral`. Omit it to get `formal`.', 'contract'),
    ('v5-def-tone-dont-send', A + 'personas/createpersona.mdx', 'Values: `formal`, `casual`, `neutral`. Defaults to `casual`.', "Values: `formal`, `casual`, `neutral`. If you don't send it, `formal` is used.", 'contract'),
    ('v5-def-tone-start-as', A + 'personas/createpersona.mdx', 'Values: `formal`, `casual`, `neutral`. Defaults to `casual`.', 'Values: `formal`, `casual`, `neutral`. New personas start as `formal`.', 'contract'),
    ('v5-ledger-wrong-slot', A + 'personas/createpersona.mdx', '    Additional instructions for how this persona should behave.\n', '    Searchable tags for filtering personas.\n', 'contract'),
    ('v5-response-invented', A + 'personas/createpersona.mdx', '<ResponseField name="is_default" type="boolean"></ResponseField>', '<ResponseField name="is_default" type="boolean">Default personas are used when a scenario names none.</ResponseField>', 'contract'),
    ('v5-status-invented', A + 'personas/createpersona.mdx', 'Missing required fields, duplicate name, or invalid field values.', 'Missing required fields, duplicate name, invalid field values, or a workspace over its persona limit.', 'contract'),
    ('v5-prose-paragraph', A + 'personas/updatepersona.mdx', '<ApiSection title="Authentication">', 'Personas you edit here are copied to every workspace.\n\n<ApiSection title="Authentication">', 'contract'),
    ('v5-title-ui', A + 'personas/createpersona.mdx', 'title: "Create Persona"', 'title: "Create Persona in the Persona Studio"', 'contract'),
    ('v5-collapsible-count', A + 'annotations/scores/bulk-create-scores.mdx', '<ApiCollapsible title="Show 4 properties">', '<ApiCollapsible title="Show 5 properties">', 'contract'),
    ('v5-table-row', A + 'personas/updatepersona.mdx', '<ApiSection title="Authentication">', '| Field | Where |\n| --- | --- |\n| `keywords` | the tag bar |\n\n<ApiSection title="Authentication">', 'contract'),
    ('v5-heading', A + 'personas/updatepersona.mdx', '<ApiSection title="Authentication">', '## Editing personas from the sidebar\n\n<ApiSection title="Authentication">', 'contract'),
    # Ledger tampering (ruling 77): an invented sentence added to a page and to the ledger with a fabricated
    # citation; a gloss basis on a prose slot; a ledger sentence placed on another page's slot; a page
    # sentence whose entry loses its review basis; a value list on a request field with a ledger entry;
    # a generated sentence stated twice.
    ('v5-ledger-fabricated-cite', [(A + 'personas/createpersona.mdx', 'Searchable tags for filtering personas.', 'Searchable tags for filtering personas. Tags are shared with every workspace.'), ('docs-truth/sentences.json', ' "sentences": {\n', ' "sentences": {\n' + '  "1dde3b87103e3fba51eeada765c568a064e9b01ceaa38c1247820e87fc8c3704": {\n   "text": "Tags are shared with every workspace",\n   "basis": "reviewed",\n   "at": [\n    "personas/createpersona.mdx#body.keywords"\n   ],\n   "cite": [\n    {\n     "file": "futureagi/simulate/models/persona.py",\n     "lines": [\n      281,\n      281\n     ],\n     "token": "tags are shared with every workspace"\n    }\n   ]\n  },\n')], None, None, 'contract@git'),
    ('v5-ledger-invented-no-entry', A + 'personas/createpersona.mdx', 'Searchable tags for filtering personas.', 'Searchable tags for filtering personas. Tags are shared with every workspace.', 'contract'),
    ('v5-ledger-gloss-on-prose', 'docs-truth/sentences.json', '"4b0267922bd49657ac9c738ca11cd11174eb035cea09ae7e23694d7c87a8964f": {\n   "text": "`details` is included only when the error has field-level details",\n   "basis": "reviewed",', '"4b0267922bd49657ac9c738ca11cd11174eb035cea09ae7e23694d7c87a8964f": {\n   "text": "`details` is included only when the error has field-level details",\n   "basis": "gloss",', 'contract'),
    ('v5-ledger-unreviewed-basis', 'docs-truth/sentences.json', '"4b0267922bd49657ac9c738ca11cd11174eb035cea09ae7e23694d7c87a8964f": {\n   "text": "`details` is included only when the error has field-level details",\n   "basis": "reviewed",', '"4b0267922bd49657ac9c738ca11cd11174eb035cea09ae7e23694d7c87a8964f": {\n   "text": "`details` is included only when the error has field-level details",\n   "basis": "unreviewed",', 'contract'),
    ('v5-ledger-moved-slot', A + 'personas/createpersona.mdx', '    Additional instructions for how this persona should behave.\n', '    Searchable tags for filtering personas.\n', 'contract'),
    ('v5-generated-twice', A + 'personas/createpersona.mdx', 'Values: `formal`, `casual`, `neutral`. Defaults to `casual`.', 'Values: `formal`, `casual`, `neutral`. Defaults to `casual`. Defaults to `casual`.', 'contract'),
    ('v5-ledger-token-moved', 'docs-truth/sentences.json', '      237\n     ],\n     "token": "if resolved_details:"', '      237\n     ],\n     "token": "if resolved_details and include_details:"', 'contract@git'),
    # Fix round 1 of the r77 verify (2026-10-23): the verifier's 15 misses by channel (a to f), re-targeted
    # where the page changed (the runs.mdx table is ParamFields now), the three false sentences restored
    # with the gloss or reviewed entries they had, and the new channels' own plants.
    ('f1-a-status-type-ui', A + 'personas/updatepersona.mdx', '<ParamField name="404" type="Not Found">', '<ParamField name="404" type="Not Found in the dashboard">', 'contract'),
    ('f1-a-response-status-text-ui', A + 'personas/updatepersona.mdx', '  responseStatusText="OK"\n', '  responseStatusText="Saved in the dashboard"\n', 'contract'),
    ('f1-a-type-with-bound', A + 'personas/updatepersona.mdx', '<ParamField body="keywords" type="array of string" optional>', '<ParamField body="keywords" type="array of string, at most 10" optional>', 'contract'),
    ('f1-a-header-type-ui', A + 'health/healthcheck.mdx', '<ParamField name="X-Api-Key" type="API Key">', '<ParamField name="X-Api-Key" type="API Key from the dashboard">', 'contract'),
    ('f1-a-section-status-text-ui', A + 'personas/updatepersona.mdx', 'statusText="OK">', 'statusText="OK, saved in the dashboard">', 'contract'),
    ('f1-a-enum-attribute', A + 'personas/updatepersona.mdx', '<ParamField body="keywords" type="array of string" optional>', '<ParamField body="keywords" type="array of string" optional enum={["vip", "churn"]}>', 'contract'),
    ('f1-b-required-yes', A + 'simulation-analytics/runs.mdx', '<ParamField query="eval_name" type="string">', '<ParamField query="eval_name" type="string" required>', 'contract'),
    ('f1-b-type-string', A + 'simulation-analytics/runs.mdx', '<ParamField query="page" type="integer">', '<ParamField query="page" type="string">', 'contract'),
    ('f1-b-defaults-swapped', [(A + 'simulation-analytics/runs.mdx', '    Page number for paginated results.\n', '    Page number for paginated results. Defaults to `10`.\n'), (A + 'simulation-analytics/runs.mdx', '    Number of results per page. Defaults to `10`.\n', '    Number of results per page. Defaults to `1`.\n')], None, None, 'contract'),
    ('f1-b-descriptions-swapped', [(A + 'simulation-analytics/runs.mdx', '    Page number for paginated results.\n', '    Number of results per page (swap).\n'), (A + 'simulation-analytics/runs.mdx', '    Number of results per page. Defaults to `10`.\n', '    Page number for paginated results. Defaults to `10`.\n'), (A + 'simulation-analytics/runs.mdx', '    Number of results per page (swap).\n', '    Number of results per page.\n')], None, None, 'contract'),
    ('f1-b-table-restored', A + 'simulation-analytics/runs.mdx', '<ApiSection title="Query parameters">', '| Parameter | Type | Required | Description |\n|-----------|------|----------|-------------|\n| `eval_name` | string | Yes | Comma-separated eval names to filter. |\n\n<ApiSection title="Query parameters">', 'contract'),
    ('f1-b-status-row-418', A + 'index.mdx', '| 429 | Too Many Requests — Rate limit exceeded |\n', '| 429 | Too Many Requests — Rate limit exceeded |\n| 418 | Too Many Requests — Rate limit exceeded |\n', 'contract'),
    ('f1-b-status-row-moved', A + 'index.mdx', '| 429 | Too Many Requests — Rate limit exceeded |\n', '| 429 | Too Many Requests — Insufficient permissions |\n', 'contract'),
    ('f1-c-code-only-values', A + 'personas/updatepersona.mdx', '<ApiSection title="Request body">', '<ApiSection title="Request body">\n\n`accent`: `klingon`, `vulcan`\n', 'contract'),
    ('f1-c-code-only-list', A + 'personas/updatepersona.mdx', '<ApiSection title="Request body">', '<ApiSection title="Request body">\n\n- `klingon`\n- `vulcan`\n', 'contract'),
    ('f1-d-partial-required', A + 'personas/updatepersona.mdx', '<ParamField body="name" type="string" optional>', '<ParamField body="name" type="string" required>', 'contract'),
    # Channel d in general: a POST whose request schema lists no required field (required: []).
    ('f1-d-required-no-list-complete', A + 'annotations/items/complete-item.mdx', '<ParamField body="exclude" type="array" optional>', '<ParamField body="exclude" type="array" required>', 'contract'),
    ('f1-d-required-no-list-add-items', A + 'annotations/items/add-items.mdx', '<ParamField body="items" type="array of objects">', '<ParamField body="items" type="array of objects" required>', 'contract'),
    ('f1-e-tryit-required', A + 'simulation-analytics/runs.mdx', '{"name": "eval_name", "in": "query", "required": false,', '{"name": "eval_name", "in": "query", "required": true,', 'contract'),
    ('f1-e-tryit-type', A + 'simulation-analytics/runs.mdx', '"description": "Page number (default: 1).", "type": "integer"}', '"description": "Page number (default: 1).", "type": "string"}', 'contract'),
    ('f1-f-text-fence', A + 'personas/updatepersona.mdx', '<ApiSection title="Request body">', '<ApiSection title="Request body">\n\n```text\nThe dashboard offers 51 accents.\n```\n', 'contract'),
    ('f1-f-bare-fence', A + 'personas/updatepersona.mdx', '<ApiSection title="Request body">', '<ApiSection title="Request body">\n\n```\nThe dashboard offers 51 accents.\n```\n', 'contract'),
    ('f1-f-card-title-ui', A + 'index.mdx', '<Card title="Personas"', '<Card title="Personas (edit them in the dashboard)"', 'contract'),
    ('f1-f-code-comment', A + 'simulation-analytics/runs.mdx', '# Every execution of a run test, newest first\n', '# Every execution of a run test, oldest first\n', 'contract'),
    ('f1-f-code-comment-added', A + 'simulation-analytics/metrics.mdx', "# One call's raw metrics\n", "# One call's raw metrics (the dashboard shows the same)\n", 'contract'),
    # Channel g (probed in fix round 1, not in the verifier's list): the statements of a hand-written code
    # example. A KNOWN GAP: no check reads them (only their comment lines are prose, only a JSON block's keys
    # are compared). 'gap' plants are run and reported, and counted apart from the applicable ones.
    # Fix round 2 after ruling 138: code-examples.mjs reads code examples, so the four f1-g plants are caught
    # (they were KNOWN GAP since fix round 1 of the r77 verify).
    ('f1-g-curl-query-invented', A + 'simulation-analytics/runs.mdx', '?run_test_name=My%20Agent%20Test" \\\n', '?run_test_name=My%20Agent%20Test&order=oldest" \\\n', 'contract'),
    ('f1-g-python-param-invented', A + 'simulation-analytics/runs.mdx', '    "summary": "true",\n})', '    "summary": "true",\n    "order": "oldest",\n})', 'contract'),
    ('f1-g-python-response-key-invented', A + 'simulation-analytics/runs.mdx', 'call["eval_outputs"].items()', 'call["eval_verdicts"].items()', 'contract'),
    ('f1-g-js-response-key-invented', A + 'simulation-analytics/runs.mdx', 'const { eval_results, eval_explanation_summary } = data.result;', 'const { eval_results, eval_verdicts } = data.result;', 'contract'),
    # serializers/test_execution.py:782 ("""Convert response_time_ms to seconds""") carries `_ms` as well as
    # `seconds`. Recorded as a known gap at 4c8fe669; closed after it: a token that carries two units is a
    # conversion and proves only the unit it converts to (claim-words.mjs tokenProves). The f1-h plants pin the
    # proof patterns: "milliseconds" no longer proves seconds, and "percentage" no longer proves cents.
    ('f1-g-unit-two-units-token', [(A + 'test-executions/getcallexecutiondetails.mdx', '<ResponseField name="response_time" type="number or null">Average response time in seconds.</ResponseField>', '<ResponseField name="response_time" type="number or null">Response time of the call in milliseconds.</ResponseField>'), ('docs-truth/sentences.json', '"8a3896fc88ca236a35f10c9edb62b4648829e7559e7a6da12fa887551492c670": {\n   "text": "Average response time in seconds",', '"01f863203be04c3dbc08afde453f24df0b37d51747a691cba6ce104c315180c2": {\n   "text": "Response time of the call in milliseconds",')], None, None, 'contract'),
    ('f1-h-seconds-on-milliseconds-help', [(A + 'test-executions/getcallexecutiondetails.mdx', '<ResponseField name="avg_agent_latency" type="integer or null">Average agent response latency in milliseconds.</ResponseField>', '<ResponseField name="avg_agent_latency" type="integer or null">Average agent response latency in seconds.</ResponseField>'), ('docs-truth/sentences.json', '"9ea730ea0f2695ec24b6f52d1b3b8e9dbefaf7e98d846002a7d407f291a57776": {\n   "text": "Average agent response latency in milliseconds",', '"72bc7956a2f2d5f6c93602daaead9d1a6f34b740ef0b8c9912bb367f9a446f6c": {\n   "text": "Average agent response latency in seconds",')], None, None, 'contract'),
    ('f1-h-cents-on-percentage-help', [(A + 'agent-versions/createagentversion.mdx', 'Test pass percentage (`0`–`100`).', 'Test pass rate in cents.'), (A + 'agent-versions/getagentversion.mdx', 'Test pass percentage (`0`–`100`).', 'Test pass rate in cents.'), (A + 'agent-versions/listagentversions.mdx', 'Test pass percentage (`0`–`100`).', 'Test pass rate in cents.'), ('docs-truth/sentences.json', '"8182d85bdef412eedc8211080d898560d0a654a56b69fceee32e1e88621a848c": {\n   "text": "Test pass percentage (`0`–`100`)",', '"32536782324a1ef62b2973d35ea07157d6bfe51846b8b086f994822d4914bd01": {\n   "text": "Test pass rate in cents",')], None, None, 'contract'),
    ('f1-f-tab-title', A + 'datasets/upload-dataset.mdx', '```python Python\n', '```python Python (from the dashboard)\n', 'contract'),
    ('f1-p2-kpi-seconds-gloss', [(A + 'test-executions/getkpis.mdx', '<ResponseField name="avg_response" type="number">Average response time in milliseconds.</ResponseField>', '<ResponseField name="avg_response" type="number">Average response time in seconds (plant).</ResponseField>'), ('docs-truth/sentences.json', ' "sentences": {\n', ' "sentences": {\n  "d59ecb5d4449e0da9de64550a714280d9a8a2997cfd177a702824b232ad8f1ea": {\n   "text": "Average response time in seconds (plant)",\n   "basis": "gloss",\n   "at": [\n    "test-executions/getkpis.mdx#response.avg_response"\n   ],\n   "cite": [\n    {\n     "file": "futureagi/simulate/views/run_test.py",\n     "lines": [\n      1956,\n      1956\n     ],\n     "token": "avg_response = float(metrics.get(\\"avg_response\\") or 0)"\n    }\n   ]\n  },\n')], None, None, 'contract'),
    ('f1-p2-kpi-seconds-reviewed', [(A + 'test-executions/getkpis.mdx', '<ResponseField name="avg_agent_latency" type="number">Average agent latency in milliseconds.</ResponseField>', '<ResponseField name="avg_agent_latency" type="number">Average agent latency in seconds (plant).</ResponseField>'), ('docs-truth/sentences.json', ' "sentences": {\n', ' "sentences": {\n  "105d2f8c51e02309040bd63ef29ab3e7b148e9393c7acbe7d097e90c09cb32be": {\n   "text": "Average agent latency in seconds (plant)",\n   "basis": "reviewed",\n   "at": [\n    "test-executions/getkpis.mdx#response.avg_agent_latency"\n   ],\n   "cite": [\n    {\n     "file": "futureagi/simulate/views/run_test.py",\n     "lines": [\n      1959,\n      1959\n     ],\n     "token": "avg_agent_latency = float(metrics.get(\\"avg_agent_latency\\") or 0)"\n    }\n   ]\n  },\n')], None, None, 'contract'),
    ('f1-p2-kpi-seconds-on-ms-token', [(A + 'test-executions/getkpis.mdx', '<ResponseField name="avg_response" type="number">Average response time in milliseconds.</ResponseField>', '<ResponseField name="avg_response" type="number">Average response time in seconds (plant two).</ResponseField>'), ('docs-truth/sentences.json', ' "sentences": {\n', ' "sentences": {\n  "b9cef3659cbdcfe1f725784176613a9449fa3f1bc3320389e629097085914020": {\n   "text": "Average response time in seconds (plant two)",\n   "basis": "reviewed",\n   "at": [\n    "test-executions/getkpis.mdx#response.avg_response"\n   ],\n   "cite": [\n    {\n     "file": "futureagi/simulate/utils/sql_query.py",\n     "lines": [\n      367,\n      367\n     ],\n     "token": "ROUND(AVG(response_time_ms)::numeric) AS avg_response,"\n    }\n   ]\n  },\n')], None, None, 'contract'),
    ('f1-p2-nonempty-gloss', [(A + 'personas/updatepersona.mdx', '  <ParamField body="description" type="string" optional>\n', '  <ParamField body="description" type="string" optional>\n    Non-empty description (plant).\n'), ('docs-truth/sentences.json', ' "sentences": {\n', ' "sentences": {\n  "07994a2ae547df4e5360986cbcaaeff7a953890ac02bdbe38d934e2ab2dd6547": {\n   "text": "Non-empty description (plant)",\n   "basis": "gloss",\n   "at": [\n    "personas/updatepersona.mdx#body.description"\n   ],\n   "cite": [\n    {\n     "file": "futureagi/simulate/models/persona.py",\n     "lines": [\n      158,\n      158\n     ],\n     "token": "description = models.TextField("\n    }\n   ]\n  },\n')], None, None, 'contract'),
    ('f1-p2-or-null-code-span-gloss', [(A + 'personas/updatepersona.mdx', '  <ParamField body="description" type="string" optional>\n', '  <ParamField body="description" type="string" optional>\n    Description of the persona, or `null` (plant).\n'), ('docs-truth/sentences.json', ' "sentences": {\n', ' "sentences": {\n  "9b3e2c9234b62611751a30cb73aa9d6d03af8a871bec04c36035600316a2110d": {\n   "text": "Description of the persona, or `null` (plant)",\n   "basis": "gloss",\n   "at": [\n    "personas/updatepersona.mdx#body.description"\n   ],\n   "cite": [\n    {\n     "file": "futureagi/simulate/models/persona.py",\n     "lines": [\n      158,\n      158\n     ],\n     "token": "description = models.TextField("\n    }\n   ]\n  },\n')], None, None, 'contract'),
    ('f1-scope-other-view', 'docs-truth/sentences.json', '"cite": [\n    {\n     "file": "futureagi/simulate/serializers/test_execution.py",\n     "lines": [\n      363,\n      363\n     ],\n     "token": "source=\\"avg_agent_latency_ms\\", read_only=True"\n    },\n    {\n     "file": "futureagi/simulate/models/test_execution.py",\n     "lines": [\n      457,\n      457\n     ],\n     "token": "help_text=\\"Average agent latency in milliseconds (time taken by agent to respond after user\'s pause)\\","\n    }\n   ]\n', '"cite": [\n    {\n     "file": "futureagi/simulate/views/run_test.py",\n     "lines": [\n      1991,\n      1991\n     ],\n     "token": "avg_chat_latency_ms = float(metrics.get(\\"avg_chat_latency_ms\\") or 0)"\n    }\n   ]\n', 'contract@git'),
]

R2 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plants-r2.json')
if os.path.exists(R2):
    for pid, edits, expect in json.load(open(R2)):
        PLANTS.append((pid, edits, None, None, expect))
# Ruling 105 (2026-10-23): the verify3 round-2 plants and the ruling's classes, as [id, edits, expect,
# resign], resign saying whether the plant must still be caught when the planted ledger entry is also
# signed in docs-truth/reviews.json (RESIGN=1): "caught" (a structural check holds it) or "review" (only
# the ledger review holds it: a reworded sentence no vocabulary knows, as ruling 105 item 6 expects).
R105 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plants-r105.json')
RESIGN_EXPECT = {}
if os.path.exists(R105):
    for pid, edits, expect, resign in json.load(open(R105)):
        PLANTS.append((pid, edits, None, None, expect))
        RESIGN_EXPECT[pid] = resign
# Fix round 1 after ruling 105 (verify after ruling 105, C-DOCS-API-SWEEP r105 verify): the verifier's
# eight review-only survivors and two correction demos, recreated from the verdict text, and this round's
# classes (Holds from the serializer, requirement citations, every citation in reach), same format.
R106 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plants-r106.json')
if os.path.exists(R106):
    for pid, edits, expect, resign in json.load(open(R106)):
        PLANTS.append((pid, edits, None, None, expect))
        RESIGN_EXPECT[pid] = resign
FR2 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plants-fr2.json')
if os.path.exists(FR2):
    for pid, edits, expect, resign in json.load(open(FR2)):
        PLANTS.append((pid, edits, None, None, expect))
        RESIGN_EXPECT[pid] = resign
# Ruling 138 (2026-10-23): plants-r138.json, same format (make_plants_r138.py writes it): the verify3 plants
# of r3 replanted and the conditional-presence class. A ledger edit may carry "tests" (presence-claims.mjs).
R138 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plants-r138.json')
if os.path.exists(R138):
    for pid, edits, expect, resign in json.load(open(R138)):
        PLANTS.append((pid, edits, None, None, expect))
        RESIGN_EXPECT[pid] = resign
# Fix round 1 after ruling 138 (verify at 7415476e): plants-r138fr1.json (make_plants_r138fr1.py), same format:
# the verifier's vfy8 plants recreated, presence in code-cited shapes, avg_score, the wider forms, controls.
R138FR1 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plants-r138fr1.json')
if os.path.exists(R138FR1):
    for pid, edits, expect, resign in json.load(open(R138FR1)):
        PLANTS.append((pid, edits, None, None, expect))
        RESIGN_EXPECT[pid] = resign
# Fix round 2 after ruling 138 (verify at e487b09c): plants-r138fr2.json (make_plants_r138fr2.py), same format:
# the verdict's four false sentences put back with their signed entries, hand key lists and count units
# (entry-keys.mjs), the probe's presence paraphrases, the wrong-test citation, the refined evidence shapes.
R138FR2 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plants-r138fr2.json')
if os.path.exists(R138FR2):
    for pid, edits, expect, resign in json.load(open(R138FR2)):
        PLANTS.append((pid, edits, None, None, expect))
        RESIGN_EXPECT[pid] = resign
# Fix round 3 after ruling 138 (verify at 0387c59d): plants-r138fr3.json (make_plants_r138fr3.py), same format:
# the verifier's two pattern misses and their neighbours, the two sentences it found false or incomplete put
# back with their signed entries, and positive controls for the count rule's noun phrase.
R138FR3 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plants-r138fr3.json')
if os.path.exists(R138FR3):
    for pid, edits, expect, resign in json.load(open(R138FR3)):
        PLANTS.append((pid, edits, None, None, expect))
        RESIGN_EXPECT[pid] = resign
# Fix round 1 after round 5 (verify at 4da53159): plants-r5.json (make_plants_r5.py), same format: the 12 plants
# whose old strings the round 5 page edits retired, ported to the text the pages carry now (originals moot).
R5 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plants-r5.json')
if os.path.exists(R5):
    for pid, edits, expect, resign in json.load(open(R5)):
        PLANTS.append((pid, edits, None, None, expect))
        RESIGN_EXPECT[pid] = resign
MOOT_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plants-r138-moot.json')
MOOT = json.load(open(MOOT_FILE)) if os.path.exists(MOOT_FILE) else {}
# RESIGN=1: after each plant's edits, sign every unreviewed ledger entry (docs-truth.mjs --sign), as a
# careless reviewer would; the plant is then caught only by the structural checks.
RESIGN = os.environ.get('RESIGN') == '1'


def norm(s):
    s = re.sub(r'\[([^\]]*)\]\(([^)\s]*)\)', r'\1 (\2)', s)
    s = re.sub(r'\*\*|__', '', s)
    s = re.sub(r'\s+', ' ', s).strip()
    return re.sub(r'[.;:]$', '', s)


EVIDENCE = 'src/data/api/backend-evidence.json'


def edit_target(e):
    if isinstance(e, dict) and 'ledger' in e:
        return 'docs-truth/sentences.json'
    if isinstance(e, dict) and 'evidence' in e:
        return EVIDENCE
    return e['re'][0] if isinstance(e, dict) else e[0]


def apply_edit(root, e):
    """One edit on the copy: returns (file, None) or (file, error)."""
    if isinstance(e, dict) and 'evidence' in e:
        f = os.path.join(root, EVIDENCE)
        d = json.load(open(f))
        E = e['evidence']
        node = d
        has = lambda n, k: (0 <= k < len(n)) if isinstance(n, list) else (k in n)
        for k in E['path'][:-1]:
            if not has(node, k):
                return f, f'evidence: no {k} on the path {E["path"]}'
            node = node[k]
        last = E['path'][-1]
        if E.get('del'):
            if not has(node, last):
                return f, f'evidence: no {last} to delete'
            del node[last]
        else:
            node[last] = E['set']
        open(f, 'w').write(json.dumps(d, indent=2, ensure_ascii=False) + '\n')
        return f, None
    if isinstance(e, dict) and 'ledger' in e:
        f = os.path.join(root, 'docs-truth/sentences.json')
        d = json.load(open(f))
        L = e['ledger']
        text = norm(L['text']) if L.get('text') else None
        for old_text in ([L['replaces']] if isinstance(L.get('replaces'), str) else L.get('replaces') or []):
            k = hashlib.sha256(norm(old_text).encode()).hexdigest()
            v = d['sentences'].get(k)
            if not v:
                return f, f'ledger: {old_text[:50]!r} is not an entry'
            v['at'] = [l for l in v['at'] if l not in L['at']]
            v['cite'] = [c for c in v['cite'] if not c.get('at') or any(l in v['at'] for l in c['at'])]
            v['cite'] = [{**c, 'at': [l for l in c['at'] if l in v['at']]} if c.get('at') else c for c in v['cite']]
            if not v['at']:
                del d['sentences'][k]
        if L.get('text'):
            d['sentences'][hashlib.sha256(text.encode()).hexdigest()] = {'text': text, 'basis': L['basis'], 'at': L['at'], 'cite': L['cite'], **({'tests': L['tests']} if 'tests' in L else {})}
        open(f, 'w').write(json.dumps(d, indent=1, ensure_ascii=False) + '\n')
        return f, None
    if isinstance(e, dict) and 're' in e:
        rel, pat, repl = e['re']
        f = os.path.join(root, rel)
        text = open(f).read()
        n = len(re.findall(pat, text))
        if n != 1:
            return f, f'pattern found {n} times in {rel}'
        open(f, 'w').write(re.sub(pat, repl, text))
        return f, None
    rel, old, new = e
    f = os.path.join(root, rel)
    text = open(f).read()
    if text.count(old) != 1:
        return f, f'old string found {text.count(old)} times in {rel}'
    open(f, 'w').write(text.replace(old, new))
    return f, None


# PLANT_IDS=a,b runs only those plants (the slow --git mode on a named subset).
ONLY = [x for x in os.environ.get('PLANT_IDS', '').split(',') if x]
if ONLY:
    PLANTS = [p for p in PLANTS if p[0] in ONLY]
    missing = set(ONLY) - {p[0] for p in PLANTS}
    if missing:
        sys.exit(f'unknown plant ids: {sorted(missing)}')
env = {**os.environ, 'PATH': NODE_BIN + os.pathsep + os.environ['PATH']}
copy = os.path.join(SCRATCH, 'plant-tree')
shutil.rmtree(copy, ignore_errors=True)
os.makedirs(copy)
for rel in ['src/lib', 'src/data', 'src/pages/docs/api', 'scripts', 'docs-truth']:
    shutil.copytree(os.path.join(WT, rel), os.path.join(copy, rel), ignore=shutil.ignore_patterns('node_modules'))
for rel in ['reference.lock.json', 'package.json']:
    shutil.copy(os.path.join(WT, rel), os.path.join(copy, rel))


def run(tool):
    r = subprocess.run(['node', f'scripts/tools/{tool}.mjs', *CHECK_ARGS], cwd=copy, env=env, capture_output=True, text=True, timeout=300)
    return r.returncode, [l for l in (r.stdout + r.stderr).splitlines() if 'mismatch' in l][:4]


base = {t: run(t)[0] for t in ('api-route-check', 'api-contract-check')}
results = []
for pid, rel, old, new, expect in PLANTS:
    if pid in MOOT:
        # Ruling 138: an earlier plant that cannot apply now, with why and what replaces it (make_plants_r138.py).
        results.append({'id': pid, 'moot': MOOT[pid]})
        continue
    # A plant is one edit (rel, old, new), or several: rel is a list of (rel, old, new) and old/new are None.
    edits = rel if isinstance(rel, list) else [(rel, old, new)]
    # Each file is snapshotted once, before its first edit, and restored from that snapshot. (Fix round 1,
    # 2026-10-23: the restore used to write one saved text per edit in order, so a plant that edits one
    # file twice left its first edit in the tree and later plants were "caught" by it. Only the two
    # f1-b-*-swapped plants edit one file twice, so the r77 runs and earlier were not affected.)
    originals, bad = {}, None
    for e in edits:
        target = os.path.join(copy, edit_target(e))
        originals.setdefault(target, open(target).read())
        _, bad = apply_edit(copy, e)
        if bad:
            break

    def restore():
        for f, text in originals.items():
            open(f, 'w').write(text)
        dirty = [f for f, text in originals.items() if open(f).read() != text]
        if dirty:
            sys.exit(f'plant {pid}: the tree was not restored: {dirty}')

    if bad:
        restore()
        results.append({'id': pid, 'error': bad})
        continue
    # A positive control is TRUE text a reviewer has read: its planted entries are signed in both runs (fix
    # round 2 after ruling 138: before, a control that adds an entry passed only with RESIGN=1).
    if RESIGN or expect == 'pass':
        rv = os.path.join(copy, 'docs-truth/reviews.json')
        originals.setdefault(rv, open(rv).read())
        subprocess.run(['node', 'scripts/tools/docs-truth.mjs', '--sign', 'writer:plant-resign'], cwd=copy, env=env, capture_output=True, text=True, timeout=120)
    route, rmsg = run('api-route-check')
    contract, cmsg = run('api-contract-check')
    restore()
    rel = ', '.join(edit_target(e) for e in edits)
    caught = {'route': route == 1, 'contract': contract == 1}
    check = expect.split('@')[0]
    ok = caught[check] if check in caught else (caught['route'] or caught['contract'])
    row = {'id': pid, 'file': rel, 'expect': expect, 'route_exit': route, 'contract_exit': contract, 'caught': ok, 'messages': rmsg + cmsg}
    if expect == 'pass':
        # A positive control: TRUE text both checks must accept.
        row['caught'] = route != 0 or contract != 0
        row['passed'] = route == 0 and contract == 0
    if pid in RESIGN_EXPECT:
        row['resign_expect'] = RESIGN_EXPECT[pid]
    if expect == 'gap':
        row['known_gap'] = 'a channel no check reads yet (see the plant comment); reported, not counted as applicable'
    elif expect.endswith('@git') and not SWAGGER:
        row['not_applicable'] = 'needs a swagger (--git or --platform); the Reference data drops the mark it reads'
    results.append(row)
positives = [r for r in results if r.get('expect') == 'pass' and not r.get('error')]
applicable = [r for r in results if not r.get('not_applicable') and not r.get('known_gap') and not r.get('moot') and r.get('expect') != 'pass']
# The tree is clean again after the last plant: both checks pass as they did before the first.
base_after = {t: run(t)[0] for t in ('api-route-check', 'api-contract-check')}
gaps = [r for r in results if r.get('known_gap')]
resign_rows = [r for r in results if r.get('resign_expect') and not r.get('not_applicable') and not r.get('error')]
must = [r for r in resign_rows if r['resign_expect'] == 'caught' or (r['resign_expect'] == 'caught@git' and SWAGGER)]
summary = {'resign': RESIGN, 'must_pass': len(positives), 'must_pass_passed': sum(1 for r in positives if r.get('passed')), 'resign_must_catch': len(must), 'resign_must_catch_caught': sum(1 for r in must if r.get('caught')), 'args': CHECK_ARGS, 'baseline': base, 'baseline_after': base_after, 'plants': len(PLANTS), 'applicable': len(applicable), 'caught': sum(1 for r in applicable if r.get('caught')), 'errors': sum(1 for r in results if r.get('error')), 'known_gaps': len(gaps), 'known_gaps_caught': sum(1 for r in gaps if r.get('caught')), 'moot': sum(1 for r in results if r.get('moot')), 'results': results}
json.dump(summary, open(OUT, 'w'), indent=1)
shutil.rmtree(copy, ignore_errors=True)
print(json.dumps({k: summary[k] for k in ('resign', 'must_pass', 'must_pass_passed', 'resign_must_catch', 'resign_must_catch_caught', 'args', 'baseline', 'baseline_after', 'plants', 'applicable', 'caught', 'errors', 'known_gaps', 'known_gaps_caught', 'moot')}))
for r in results:
    if r.get('moot'):
        print('MOOT   ' + r['id'], r['moot'][:200])
        continue
    tag = ('PASSED ' if r.get('passed') else 'REFUSED-TRUE ') if r.get('expect') == 'pass' else 'KNOWN GAP ' if r.get('known_gap') else 'N/A    ' if r.get('not_applicable') else 'CAUGHT ' if r.get('caught') else 'MISSED '
    print(tag + r['id'], r.get('error', ''), (r.get('messages') or [''])[0][:220])
