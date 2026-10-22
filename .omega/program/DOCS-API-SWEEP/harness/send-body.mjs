// One page's Try it Send body, recorded at a local mock (Chromium). usage: node send-body.mjs <pw dir> <url>
import { createRequire } from 'node:module';
import http from 'node:http';
import path from 'node:path';
const [PW_DIR, URL] = process.argv.slice(2);
const { chromium } = createRequire(path.join(PW_DIR, 'package.json'))('playwright');
let got = null;
const mock = http.createServer((req, res) => {
  let b = '';
  req.on('data', (c) => { b += c; });
  req.on('end', () => {
    if (req.method !== 'OPTIONS') got = { method: req.method, url: req.url, body: b };
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' });
    res.end('{"status": true, "result": {}}');
  });
});
await new Promise((r) => mock.listen(0, '127.0.0.1', r));
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(URL);
await page.getByRole('button', { name: /try it/i }).first().click();
await page.locator('#api-explorer:not([inert])').waitFor();
await page.locator('#apx-url-base').fill(`http://127.0.0.1:${mock.address().port}`);
await page.locator('#apx-send-top').click();
await page.waitForTimeout(800);
console.log(JSON.stringify(got));
await browser.close();
mock.close();
