export PLAYWRIGHT_BROWSERS_PATH=$HOME/ms-pw; O=r138fr1walk; mkdir -p $O/out $O/walk/shots; echo "head $(git rev-parse HEAD 2>/dev/null)" > $O/out/head.txt; rc=0
node scripts/tools/api-contract-check.mjs > $O/out/contract.log 2>&1; e=$?; echo "contract exit=$e"; [ $e -ne 0 ] && rc=1
node scripts/hub/fetch-registry.mjs --fixture > $O/out/fixture.log 2>&1 || { echo FIXTURE-FAIL; exit 1; }
NODE_OPTIONS=--max-old-space-size=8192 npx astro build --outDir /tmp/dist > $O/out/build.log 2>&1; e=$?; echo "build exit=$e"; tail -5 $O/out/build.log; [ $e -ne 0 ] && exit 1
npx pagefind --site /tmp/dist > $O/out/pagefind.log 2>&1; e=$?; echo "pagefind exit=$e"; [ $e -ne 0 ] && exit 1
python3 -m http.server 4417 --bind 127.0.0.1 --directory /tmp/dist > $O/walk/server.log 2>&1 & SV=$!; sleep 5
node .omega/program/DOCS-API-SWEEP/harness/walk.mjs $HOME/pw http://127.0.0.1:4417 $O/walk/walk.json $O/walk/shots > $O/walk/walk.log 2>&1; w=$?; kill $SV
echo "walk exit=$w"; tail -8 $O/walk/walk.log; [ $w -ne 0 ] && rc=1
rm -rf $O/walk/shots; echo "r138fr1 walk job rc=$rc"; exit $rc
