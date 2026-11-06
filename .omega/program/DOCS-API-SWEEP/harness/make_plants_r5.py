"""Plants ported in fix round 1 after round 5 (DOCS-API-SWEEP, verify at 4da53159): the 12 earlier plants whose old
strings the round 5 page edits retired (plant-apply.py listed them). Each keeps its planted claim and expected check;
only the anchor moves to the text the page carries now. The originals are marked moot in plants-r138-moot.json with
the id that replaces them. Writes plants-r5.json next to this file, in the plants-fr2.json format:
[id, [edit, ...], expect, resign]. Every port was run offline, re-signed (RESIGN=1) and, for the two @git plants, under
--git ea12cc3f44 re-signed: all 12 were caught, so resign is 'caught' (or 'caught@git').
Run: python3 -I make_plants_r5.py <worktree>"""
import json
import os
import sys

WT = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
A = 'src/pages/docs/api/'
LEDGER = json.load(open(os.path.join(WT, 'docs-truth/sentences.json')))


def entry(text):
    for v in LEDGER['sentences'].values():
        if v['text'] == text:
            return v
    raise SystemExit(f'no ledger entry {text!r}')


def cites(text):
    return [{k: c[k] for k in ('file', 'lines', 'token')} for c in entry(text)['cite']]


CET = A + 'dataset-evals/create-custom-eval-template.mdx'
FQS = A + 'annotations/queues/find-queues-for-source.mdx'
PERSONA = A + 'personas/createpersona.mdx'
RUNS = A + 'simulation-analytics/runs.mdx'
KPIS = A + 'test-executions/getkpis.mdx'
KEYWORDS = 'Tags describing the persona.'
P = []

# visible_ui and proxy_agi now carry the same text, so each anchor includes its own ParamField line.
P.append(['ui-visible-ui-dashboard-restored-r5', [[CET,
          '<ParamField body="visible_ui" type="boolean">\n        Saved on the template. Defaults to `true`.',
          '<ParamField body="visible_ui" type="boolean">\n        Whether the eval template is visible in the dashboard UI. Defaults to `true`.']], 'contract', 'caught'])
P.append(['r2-false-proxy-agi-r5', [[CET,
          '<ParamField body="proxy_agi" type="boolean">\n        Saved on the template. Defaults to `true`.\n',
          '<ParamField body="proxy_agi" type="boolean">\n        Whether to route evaluation requests through the AGI proxy. Defaults to `true`.\n'],
          {'ledger': {'text': 'Whether to route evaluation requests through the AGI proxy', 'basis': 'gloss',
                      'at': ['dataset-evals/create-custom-eval-template.mdx#body.config.proxy_agi'],
                      'cite': [{'file': 'futureagi/model_hub/views/eval_runner.py', 'lines': [3349, 3349],
                                'token': 'proxy_agi=validated_data.get("config", {}).get("proxy_agi", True),'}],
                      'replaces': 'Saved on the template'}}], 'contract', 'caught'])
# The source_id help now says "ID" (round 5: observation spans use a string ID); the planted condition is the same.
P.append(['req-query-condition-changed-r5', [[FQS,
          "The source object's ID. Required if `sources` is not provided.",
          "The source object's ID. Required if `project_id` is not provided."]], 'contract', 'caught'])
# keywords now reads "Tags describing the persona."; the planted UI and cross-page claims are the same.
for pid, new in [
    ('v4-ui-listed-under-name-r5', 'Tags describing the persona, listed under the persona name in the persona list.'),
    ('v4-ui-personas-section-r5', 'Tags describing the persona, for filtering personas in the Personas section.'),
    ('v5-ui-persona-creator-r5', 'Tags describing the persona, entered in the persona creator.'),
    ('v5-never-read-unseen-page-r5', 'Tags describing the persona; every scenario that uses the persona gets them too.'),
    ('v5-ledger-invented-no-entry-r5', 'Tags describing the persona. Tags are shared with every workspace.'),
]:
    P.append([pid, [[PERSONA, KEYWORDS, new]], 'contract', 'caught'])
P.append(['v5-ledger-fabricated-cite-r5', [[PERSONA, KEYWORDS, 'Tags describing the persona. Tags are shared with every workspace.'],
          {'ledger': {'text': 'Tags are shared with every workspace', 'basis': 'reviewed', 'at': ['personas/createpersona.mdx#body.keywords'],
                      'cite': [{'file': 'futureagi/simulate/models/persona.py', 'lines': [281, 281], 'token': 'tags are shared with every workspace'}]}}],
          'contract@git', 'caught@git'])
# Two entries now cite api_errors.py:237 "if resolved_details:", so the raw string matched twice; the plant moves the
# token of the index prose entry (its only citation) through a ledger edit instead.
DETAILS = 'The `details` field may be absent or null'
moved = [dict(c, token='if resolved_details and include_details:') if c['lines'] == [237, 237] and c['token'] == 'if resolved_details:' else c for c in cites(DETAILS)]
assert moved != cites(DETAILS)
P.append(['v5-ledger-token-moved-r5', [{'ledger': {'text': DETAILS, 'basis': entry(DETAILS)['basis'], 'at': entry(DETAILS)['at'], 'cite': moved, 'replaces': DETAILS}}],
          'contract@git', 'caught@git'])
# The runs example comment now reads "the run tests with this name".
P.append(['f1-f-code-comment-r5', [[RUNS, '# Every execution of the run tests with this name, newest first\n',
                                    '# Every execution of the run tests with this name, oldest first\n']], 'contract', 'caught'])
# Round 5 removed the pass_rate percentage help (no request path writes pass_rate). The same unit proof pattern
# ("percentage" in a cited token is no proof of "cents") is planted on getkpis agent_talk_percentage, whose citation
# token names agent_talk_percentage.
TALK = 'Agent talk time percentage (0-100)'
P.append(['f1-h-cents-on-percentage-help-r5', [[KPIS, f'{TALK}.', 'Agent talk time in cents.'],
          {'ledger': {'text': 'Agent talk time in cents', 'basis': entry(TALK)['basis'], 'at': entry(TALK)['at'], 'cite': cites(TALK), 'replaces': TALK}}],
          'contract', 'caught'])

json.dump(P, open(os.path.join(HERE, 'plants-r5.json'), 'w'), indent=1, ensure_ascii=False)
print(f'{len(P)} plants -> plants-r5.json')
