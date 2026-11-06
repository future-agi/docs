import json, sys
WT, PO, PG, OUT, HEAD = sys.argv[1:6]
po = json.load(open(PO)); pg = json.load(open(PG))
summ = lambda p: {k: p[k] for k in ('baseline', 'baseline_after', 'plants', 'applicable', 'caught', 'errors', 'known_gaps', 'known_gaps_caught')}
L = '.omega/program/DOCS-API-SWEEP/r2/local'
contract = open(f'{WT}/{L}/contract-offline.log').read().strip().splitlines()[-1]
CMD = "~/.futureagi-local/bin/omega-cloud exec --lane po-docs-api-sweep --repo /Users/nikhilpareek/Documents/futureAGI/code/core/unified-docs-release --machine n2d-standard-16 --life 2h --timeout 80m --prepare 'npm ci && mkdir -p $HOME/pw && cd $HOME/pw && npm init -y >/dev/null && npm install --no-audit --no-fund playwright@1.61.1 && PLAYWRIGHT_BROWSERS_PATH=$HOME/ms-pw npx playwright install chromium firefox webkit' --pull 'r2cloud/**' --detach -- bash -c \"$(cat /Users/nikhilpareek/Documents/futureAGI/code/core/unified-docs-release/.omega/program/DOCS-API-SWEEP/harness/cloud-r2.sh)\"; then ~/.futureagi-local/bin/omega-cloud job wait --lane po-docs-api-sweep --timeout 540 (repeat while it exits 79)"
extra = {
 'tested_head': f'{HEAD} (the last code or page commit; the evidence commit after it changes only .omega/program/DOCS-API-SWEEP/)',
 'checks': [
  {'command': 'node scripts/tools/api-contract-check.mjs; node scripts/tools/api-route-check.mjs (offline, node 22.23.3) at head', 'exit': 0, 'result': contract[:400] + ' (r2/local/contract-offline.log, route-offline.log)'},
  {'command': 'the same with --git core/future-agi --ref ea12cc3f44', 'exit': 0, 'result': 'ok; every citation re-read at ea12cc3f44, cite-scope, claim words, gloss words, the reviewed naming-line rule, the UI rule, shown text and page markup all run (r2/local/contract-ea12cc3f44.log, route-ea12cc3f44.log)'},
  {'command': 'node --test --test-concurrency=2 src/lib/api/*.test.mjs (local, after host-guard; npm run test:api runs the same files)', 'exit': 0, 'result': '141 tests, 141 pass, 0 fail (r2/local/test-api.log); new: gloss-words 6, ui-claims 2, page-markup 5'},
  {'command': 'python3 -I harness/plants.py (every plant, offline) at head', 'exit': 0, 'result': json.dumps(summ(po)) + '; every vf-* and r2-* plant caught; the 5 known gaps are round 1\'s four code-statement plants and r2-gap-ui-paraphrase-reviewed (r2/plants-offline-head.{json,txt})'},
  {'command': 'PLANT_IDS=<the 20 ledger, swagger-only and new-rule plants> plants.py --git core/future-agi --ref ea12cc3f44', 'exit': 0, 'result': json.dumps(summ(pg)) + ' (r2/plants-git-ea12cc3f44.{json,txt})'},
  {'command': 'node harness/mdx-compile.mjs <worktree> <the 133 API pages changed since 97e16d97> (the @mdx-js/mdx parser, local)', 'exit': 0, 'result': 'compiled 133, failed 0 (r2/local/mdx-compile-changed-pages.log): a syntax check of every changed page, run because no build could run (next check)'},
  {'command': 'node scripts/tools/nav-reachability.mjs; npm run -s audit-links (source-only, local)', 'exit': 0, 'result': 'every page reachable, every nav entry resolves; 0 orphan pages (+137 hidden on purpose) (r2/local/)'},
  {'command': 'git grep the verifier\'s doubled-default pattern, and dashboard offers|flow offers|choose from|restrict execution|route evaluation requests|vary by agent type|restricted to, over src/pages/docs/api at HEAD', 'exit': 0, 'result': '0 and 0 hits'},
  {'command': CMD, 'exit': 74, 'result': 'EXEC lane=po-docs-api-sweep job=- exit=74 source=gcloud reason=reauth: the omega-staging gcloud login on this Mac expired; nothing was created or changed. The suites beyond test:api (test:reference, test:hub, test:omega, test:community, check:reference, the whole src/lib test glob), the astro build, pagefind, the dist checks and the three-browser walk at 1280 and 390, light and dark, did not run. Under HOST-BUDGET rule 6b a full build and full suites are not run on this Mac; they are OWED.'},
 ],
 'owed': [f'After the owner runs `gcloud auth login`: {CMD}. It runs every suite, the route and contract checks, the build, pagefind, the dist checks and harness/walk.mjs (now with getruntestdetails, get-column-values, addevalconfigs and this round\'s texts) on {HEAD}; pull r2cloud/ into .omega/program/DOCS-API-SWEEP/r2/cloud/ and release the lease (omega-cloud lease release --lane po-docs-api-sweep).'],
 'cleanup': 'Scratch under /Volumes/nikm4/omega-launch/tmp/docs-api-sweep/r2 deleted after its records were copied into r2/. No cloud job or lease was started (exec refused with 74 before creating anything). No stack lock, local VM, container, browser or dev server. Production untouched; no model calls.',
}
json.dump(extra, open(OUT, 'w'), indent=1, ensure_ascii=False)
print('ok')
