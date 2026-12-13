// The API pages' code samples and the explorer's Send come from one request object
// (request-sample.cjs). These tests pin that, and run each sample against a local server with the
// language's own toolchain, so a sample on the site is one that has worked.
//
// Launch-review finding: on the two file-upload endpoints the page sample sent JSON with
// "file": "(binary)" and the explorer's sample dropped the file, while Send posted multipart.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFile, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const R = createRequire(import.meta.url)('./request-sample.cjs');

// The upload-dataset page's props (src/pages/docs/api/datasets/upload-dataset.mdx), with values that
// need quoting in every language.
const TRICKY = `It's "Q3" $HOME #{x} \\ ; @y é`;
const UPLOAD = { method: 'POST', url: 'https://api.futureagi.com/model-hub/develops/create-dataset-from-local-file/', contentType: 'multipart',
  body: { file: '(binary)', new_dataset_name: TRICKY, tags: ['a', 'b'] }, hidden: { model_type: 'GenerativeLLM' } };
const JSON_BODY = { name: TRICKY, enabled: true, paused: false, note: null, count: 3, ratio: 0.5, nested: { list: [1, 'two', { deep: true }], empty: {} }, none: [] };

test('a file upload is multipart in every sample: the file part, the text fields and the hidden fields', () => {
  const req = R.build(UPLOAD);
  assert.equal(req.mode, 'multipart');
  assert.deepEqual(req.files.map((f) => [f.name, f.filename]), [['file', 'data.csv']]);
  assert.deepEqual(Object.keys(req.fields), ['new_dataset_name', 'tags', 'model_type']);
  for (const lang of R.languages(req)) {
    const code = R.render(lang, req);
    assert.doesNotMatch(code, /application\/json|\(binary\)/, `${lang} sends JSON or the "(binary)" placeholder`);
    assert.match(code, /data\.csv/, `${lang} has no file part`);
    assert.match(code, /model_type/, `${lang} drops the hidden model_type field`);
    assert.match(code, /X-Api-Key/);
    assert.match(code, /X-Secret-Key/);
  }
  assert.match(R.render('curl', req), /-F "file=@data\.csv"/);
  assert.match(R.render('python', req), /files=\{"file": open\("data\.csv", "rb"\)\}/);
  assert.match(R.render('javascript', req), /new FormData\(\)/);
});

test('the explorer\'s chosen file names the file part; a file not chosen is a missing file for Send', () => {
  const chosen = R.build({ ...UPLOAD, files: [{ name: 'file', filename: 'rows.csv', file: null }] });
  assert.match(R.render('curl', chosen), /-F "file=@rows\.csv"/);
  assert.deepEqual(R.missingFiles(chosen), ['file']);
  const withFile = R.build({ ...UPLOAD, files: [{ name: 'file', filename: 'rows.csv', file: new Blob(['a,b\n1,2\n']) }] });
  assert.deepEqual(R.missingFiles(withFile), []);
});

test('Send posts what the sample shows', async () => {
  const upload = R.toFetch(R.build({ ...UPLOAD, apiKey: 'k', secretKey: 's', files: [{ name: 'file', filename: 'rows.csv', file: new Blob(['a,b\n1,2\n']) }] }));
  assert.equal(upload.method, 'POST');
  assert.deepEqual(upload.headers, { 'X-Api-Key': 'k', 'X-Secret-Key': 's' });
  assert.ok(upload.body instanceof FormData);
  assert.equal(upload.body.get('file').name, 'rows.csv');
  assert.equal(await upload.body.get('file').text(), 'a,b\n1,2\n');
  assert.equal(upload.body.get('new_dataset_name'), TRICKY);
  assert.equal(upload.body.get('tags'), '["a","b"]');
  assert.equal(upload.body.get('model_type'), 'GenerativeLLM');

  const json = R.toFetch(R.build({ method: 'DELETE', url: 'u', body: { ids: [1] }, hidden: { force: true } }));
  assert.equal(json.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(json.body), { ids: [1], force: true }, 'a DELETE with a body sends it, hidden fields merged');

  const get = R.toFetch(R.build({ method: 'GET', url: 'u', body: { ignored: 1 }, apiKey: '', secretKey: '' }));
  assert.deepEqual(get, { method: 'GET', headers: {} }, 'a GET sends no body, no Content-Type, and no empty key header');
});

test('no sample offers a language whose upload sample is not run here, and none mentions a session token', () => {
  const req = R.build(UPLOAD);
  assert.deepEqual(R.languages(req), ['curl', 'python', 'javascript', 'go', 'ruby']);
  assert.equal(R.render('java', req), R.render('curl', req), 'a language the upload does not offer falls back to cURL');
  for (const lang of R.LANGS) for (const req of [R.build(UPLOAD), R.build({ method: 'POST', url: 'u', body: JSON_BODY })]) {
    assert.doesNotMatch(R.render(lang, req), /Bearer|Authorization/);
  }
});

// ---------------------------------------------------------------- run the samples
function serve() {
  return new Promise((resolve) => {
    const seen = [];
    const server = http.createServer((rq, rs) => {
      const chunks = [];
      rq.on('data', (c) => chunks.push(c));
      rq.on('end', () => {
        seen.push({ method: rq.method, url: rq.url, headers: rq.headers, body: Buffer.concat(chunks) });
        rs.writeHead(200, { 'content-type': 'application/json' });
        rs.end('{"ok": true}');
      });
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, seen, port: server.address().port }));
  });
}

const has = (cmd, args) => spawnSync(cmd, args, { stdio: 'ignore' }).status === 0;
function pythonWithRequests() {
  for (const p of [process.env.FAGI_SAMPLE_PYTHON, 'python3', 'python3.13', 'python3.12', 'python3.11', '/opt/homebrew/opt/python@3.12/bin/python3.12'].filter(Boolean)) {
    if (has(p, ['-c', 'import requests'])) return p;
  }
  return null;
}
const PY = pythonWithRequests();
const RUNNERS = {
  curl: { ok: has('curl', ['--version']), file: 'run.sh', cmd: (f) => ['sh', [f]] },
  python: { ok: !!PY, file: 'run.py', cmd: (f) => [PY, ['-I', f]] },
  javascript: { ok: true, file: 'run.mjs', cmd: (f) => [process.execPath, [f]] },
  go: { ok: has('go', ['version']), file: 'run.go', cmd: (f) => ['go', ['run', f]] },
  ruby: { ok: has('ruby', ['--version']), file: 'run.rb', cmd: (f) => ['ruby', [f]] },
};
const CSV = 'question,answer\n"a, b",1\n';

for (const [lang, runner] of Object.entries(RUNNERS)) {
  test(`the ${lang} samples work against a server (upload, JSON body, GET with a query)`, { skip: runner.ok ? false : `${lang} toolchain not installed` }, async () => {
    const { server, seen, port } = await serve();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `fagi-sample-${lang}-`));
    try {
      fs.writeFileSync(path.join(dir, 'data.csv'), CSV);
      const base = `http://127.0.0.1:${port}`;
      const cases = [
        R.build({ ...UPLOAD, url: `${base}/upload/`, apiKey: 'key-1', secretKey: 'secret-1' }),
        R.build({ method: 'PATCH', url: `${base}/json/`, body: JSON_BODY, hidden: { model_type: 'GenerativeLLM' }, apiKey: 'key-1', secretKey: 'secret-1' }),
        R.build({ method: 'GET', url: `${base}/list/?page=2&q=a b`.replace(' ', '%20'), body: null, apiKey: 'key-1', secretKey: 'secret-1' }),
      ];
      for (const req of cases) {
        const file = path.join(dir, runner.file);
        fs.writeFileSync(file, R.render(lang, req));
        const [cmd, args] = runner.cmd(file);
        // Asynchronous: the server answers from this process's event loop while the sample runs.
        const out = await new Promise((resolve) => {
          execFile(cmd, args, { cwd: dir, encoding: 'utf8', timeout: 120000 }, (err, stdout, stderr) => resolve({ status: err ? (err.code ?? 1) : 0, stdout, stderr }));
        });
        assert.equal(out.status, 0, `${lang} ${req.method} exited ${out.status}: ${out.stderr}\n--- sample ---\n${fs.readFileSync(file, 'utf8')}`);
        assert.match(out.stdout, /ok/, `${lang} ${req.method} did not print the response`);
        const got = seen.pop();
        assert.ok(got, `${lang} ${req.method}: the server saw no request`);
        assert.equal(got.method, req.method);
        assert.equal(got.url, new URL(req.url).pathname + new URL(req.url).search);
        assert.equal(got.headers['x-api-key'], 'key-1');
        assert.equal(got.headers['x-secret-key'], 'secret-1');
        if (req.mode === 'json') {
          assert.match(got.headers['content-type'], /^application\/json/);
          assert.deepEqual(JSON.parse(got.body.toString('utf8')), { ...JSON_BODY, model_type: 'GenerativeLLM' });
        } else if (req.mode === 'multipart') {
          assert.match(got.headers['content-type'], /^multipart\/form-data; boundary=/);
          const form = await new Response(got.body, { headers: { 'content-type': got.headers['content-type'] } }).formData();
          assert.equal(form.get('file').name, 'data.csv');
          assert.equal(await form.get('file').text(), CSV);
          assert.equal(form.get('new_dataset_name'), TRICKY);
          assert.equal(form.get('tags'), '["a","b"]');
          assert.equal(form.get('model_type'), 'GenerativeLLM');
        } else {
          assert.equal(got.body.length, 0, `${lang} GET sent a body`);
          assert.equal(got.headers['content-type'], undefined, `${lang} GET sent a Content-Type`);
        }
      }
    } finally {
      server.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}
