export PLAYWRIGHT_BROWSERS_PATH=$HOME/ms-pw; O=r138fr2cloud2; mkdir -p $O/tests $O/out $O/walk/shots; echo "head $(git rev-parse HEAD 2>/dev/null)" > $O/out/head.txt; rc=0
NB=$(dirname "$(command -v node)"); mkdir -p $O/plants /tmp/pl-a /tmp/pl-b
python3 -I .omega/program/DOCS-API-SWEEP/harness/plants.py "$PWD" /tmp/pl-a "$NB" $O/plants/plants-all-offline.json > $O/plants/offline.log 2>&1 & PA=$!
RESIGN=1 python3 -I .omega/program/DOCS-API-SWEEP/harness/plants.py "$PWD" /tmp/pl-b "$NB" $O/plants/plants-all-offline-resign.json > $O/plants/offline-resign.log 2>&1 & PB=$!
for s in test:api test:reference test:hub test:omega test:community check:reference; do npm run -s $s > "$O/tests/npm-$s.log" 2>&1; e=$?; echo "$s exit=$e"; [ $e -ne 0 ] && rc=1; done
node --test --test-concurrency=2 "src/lib/**/*.test.mjs" > $O/tests/test-lib.log 2>&1; e=$?; echo "lib exit=$e"; [ $e -ne 0 ] && rc=1
node scripts/tools/api-route-check.mjs > $O/tests/route.log 2>&1; e=$?; echo "route exit=$e"; [ $e -ne 0 ] && rc=1
node scripts/tools/api-contract-check.mjs > $O/tests/contract.log 2>&1; e=$?; echo "contract exit=$e"; [ $e -ne 0 ] && rc=1
node scripts/tools/api-contract-check.mjs --require-independent > $O/tests/contract-independent.log 2>&1; echo "contract --require-independent exit=$? (owed to the verifier: 0 only after verifier reviews)"
node scripts/hub/fetch-registry.mjs --fixture > $O/out/fixture.log 2>&1 || { echo FIXTURE-FAIL; exit 1; }
NODE_OPTIONS=--max-old-space-size=8192 npx astro build --outDir /tmp/dist > $O/out/build.log 2>&1; e=$?; echo "build exit=$e"; tail -5 $O/out/build.log; [ $e -ne 0 ] && exit 1
npx pagefind --site /tmp/dist > $O/out/pagefind.log 2>&1; e=$?; echo "pagefind exit=$e"; [ $e -ne 0 ] && exit 1
for c in "api-method-check.mjs --dist /tmp/dist" "internal-links.mjs --dist /tmp/dist" "count-token-check.mjs --dist /tmp/dist"; do node scripts/tools/$c >> $O/out/dist-checks.log 2>&1; e=$?; echo "$c exit=$e"; [ $e -ne 0 ] && rc=1; done
node scripts/reference/page-budget.mjs --dist /tmp/dist >> $O/out/dist-checks.log 2>&1; e=$?; echo "page-budget exit=$e"; [ $e -ne 0 ] && rc=1
npm run -s audit-links >> $O/out/dist-checks.log 2>&1; e=$?; echo "audit-links exit=$e"; [ $e -ne 0 ] && rc=1
node scripts/tools/nav-reachability.mjs >> $O/out/dist-checks.log 2>&1; e=$?; echo "nav exit=$e"; [ $e -ne 0 ] && rc=1
node scripts/tools/shared-styles-check.mjs >> $O/out/dist-checks.log 2>&1; e=$?; echo "styles exit=$e"; [ $e -ne 0 ] && rc=1
python3 -m http.server 4417 --bind 127.0.0.1 --directory /tmp/dist > $O/walk/server.log 2>&1 & SV=$!; sleep 5
node .omega/program/DOCS-API-SWEEP/harness/walk.mjs $HOME/pw http://127.0.0.1:4417 $O/walk/walk.json $O/walk/shots > $O/walk/walk.log 2>&1; w=$?; kill $SV
echo "walk exit=$w"; tail -8 $O/walk/walk.log; [ $w -ne 0 ] && rc=1
wait $PA; echo "plants offline exit=$?"; head -c 600 $O/plants/offline.log; echo; wait $PB; echo "plants resign exit=$?"; head -c 600 $O/plants/offline-resign.log; echo
rm -rf $O/walk/shots; echo "r138fr2 job2 rc=$rc"; exit $rc
