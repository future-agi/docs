"""Plants for fix round 3 after ruling 138 (DOCS-API-SWEEP, verify at 0387c59d): the verifier's two pattern misses
recreated (vfy10-count-failed-records-with-errors, vfy10-keys-are-on-every) with neighbours of each, the two
sentences the verdict found false or incomplete put back as they stood with their signed entries, and positive
controls for the count rule's noun phrase. Writes plants-r138fr3.json next to this file, in the plants-fr2.json
format: [id, [edit, ...], expect, resign]. Run: python3 -I make_plants_r138fr3.py <worktree>  (reads the ledger as
committed at 0387c59d from git for the old entries)"""
import json
import os
import subprocess
import sys

WT = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
A = 'src/pages/docs/api/'
LEDGER = json.load(open(os.path.join(WT, 'docs-truth/sentences.json')))
OLD = json.loads(subprocess.run(['git', '-C', WT, 'show', '0387c59d:docs-truth/sentences.json'], check=True, capture_output=True, text=True).stdout)


def entry(text, ledger=LEDGER):
    for v in ledger['sentences'].values():
        if v['text'] == text:
            return v
    raise SystemExit(f'no ledger entry {text!r}')


def cites(text, ledger=LEDGER):
    return [{k: c[k] for k in ('file', 'lines', 'token')} for c in entry(text, ledger)['cite']]


BULK = A + 'annotations/bulk/bulk-annotate-spans.mdx'
B = 'annotations/bulk/bulk-annotate-spans.mdx#response.result.'
ERRORS_COUNT = 'Number of error entries; one record can add several'
COUNT_CITE = [{'file': 'futureagi/tracer/views/annotation.py', 'lines': [1315, 1315], 'token': '"errors_count": len(errors),'}]
AI = A + 'annotations/items/add-items.mdx'
DUP_LOC = 'annotations/items/add-items.mdx#response.result.duplicates'
DUP_NOW = 'Number of duplicate items skipped, whether repeated in the request or already in the queue'
DUP_OLD = 'Number of duplicate items skipped because they were already in the queue'
XS = A + 'datasets/analytics/explanation-summary.mdx'
XS_LOC = 'datasets/analytics/explanation-summary.mdx#response.result.response'
XS_EMPTY = "`[]` (or `null`) until a generation has completed; after that, the last completed generation's clusters, whatever `status` says"
GT = A + 'eval-tasks/get-eval-task.mdx'
GT_LOC = 'eval-tasks/get-eval-task.mdx#response.evals'
GT_FIELD = '<ResponseField name="evals" type="array"></ResponseField>'
# The verifier's citation (eval_task.py:88, a declaration with arguments, so no naming line): only the key-list
# rule can refuse the plant once its entry is signed.
GT_CITE = [{'file': 'futureagi/tracer/models/eval_task.py', 'lines': [88, 88], 'token': 'evals_details = models.JSONField(default=list, blank=True, null=True)'}]

P = []


def count_plant(pid, text, expect='contract', resign='caught'):
    P.append([pid, [[BULK, f'{ERRORS_COUNT}.', f'{text}.'],
                    {'ledger': {'text': text, 'basis': 'reviewed', 'at': [B + 'errors_count'], 'cite': COUNT_CITE, 'replaces': ERRORS_COUNT}}], expect, resign])


# --- Finding 4 (P3): a count sentence that names one word of len(x) outside its counted noun phrase.
count_plant('vfy10-count-failed-records-with-errors', 'Number of failed records with errors')
count_plant('r138fr3-count-records-with-span', 'Number of failed records with `errors`')
count_plant('r138fr3-count-records-that-had-errors', 'Number of records that had errors')
count_plant('r138fr3-count-spans-whose-errors', 'Number of spans whose annotations raised errors')
# Positive controls: TRUE counts of len(errors), worded with the unit in the phrase or in a span it is "in".
count_plant('r138fr3-pass-count-errors', 'Number of errors; one record can add several', 'pass', 'pass')
count_plant('r138fr3-pass-count-entries-in-span', 'Number of entries in the `errors` list', 'pass', 'pass')

# --- Finding 6 (P3): a key list as "`x` and `y` are on every item", and its neighbours.
for pid, text in [
    ('vfy10-keys-are-on-every', '`id` and `name` are on every item'),
    ('r138fr3-keys-appears-in-each', '`id` appears in each entry'),
    ('r138fr3-keys-always-on-every', '`id` and `name` are always on every item'),
    ('r138fr3-keys-exist-for-every', '`id` and `name` exist for every item'),
]:
    P.append([pid, [[GT, GT_FIELD, f'<ResponseField name="evals" type="array">{text}.</ResponseField>'],
                    {'ledger': {'text': text, 'basis': 'reviewed', 'at': [GT_LOC], 'cite': GT_CITE}}], 'contract', 'caught'])

# --- Finding 1 (P2): the duplicates sentence as it stood at 0387c59d, with its signed entry. Its words name the
# field and its citation's count, so no structural check reads the wrong reason: the ledger review holds it.
P.append(['r138fr3-duplicates-old-sentence', [[AI, f'{DUP_NOW}.', f'{DUP_OLD}.'],
          {'ledger': {'text': DUP_OLD, 'basis': 'reviewed', 'at': [DUP_LOC], 'cite': cites(DUP_OLD, OLD), 'replaces': DUP_NOW}}], 'contract', 'review'])
# The count rule still reads the new citations: a reason with no word of the field or of len(existing_ids).
P.append(['r138fr3-duplicates-items-skipped', [[AI, f'{DUP_NOW}.', 'Number of items skipped, whether repeated in the request or already in the queue.'],
          {'ledger': {'text': 'Number of items skipped, whether repeated in the request or already in the queue', 'basis': 'reviewed', 'at': [DUP_LOC], 'cite': cites(DUP_NOW), 'replaces': DUP_NOW}}], 'contract', 'caught'])

# --- Finding 3 (P3): explanation-summary `response` typed object with no empty forms, as at 0387c59d. A
# free-form JSONField's type and its empty values are read by no check (the swagger says any): KNOWN GAP,
# held by the ledger review.
P.append(['r138fr3-explanation-typed-object', [[XS, f'<ResponseField name="response" type="object | array | null">The clusters, keyed by evaluation name. {XS_EMPTY}.</ResponseField>', '<ResponseField name="response" type="object">The clusters, keyed by evaluation name.</ResponseField>'],
          {'ledger': {'replaces': XS_EMPTY, 'at': [XS_LOC]}}], 'gap', 'gap'])

json.dump(P, open(os.path.join(HERE, 'plants-r138fr3.json'), 'w'), indent=1, ensure_ascii=False)
print(f'{len(P)} plants')
