/*
 * One request, four readers: an API page's code sample (ApiPlayground), the page's Markdown version
 * (mdx-markdown.ts), the Try it explorer's code sample, and the explorer's Send all start from the
 * object build() returns. A sample therefore cannot say something the request does not do: the key
 * headers, a JSON body or multipart form fields and files, and the hidden fields an endpoint always
 * needs.
 *
 * Classic script on purpose: the API components inline it ahead of their own inline scripts (it
 * sets window.FagiRequest), and node:test loads it with createRequire (request-sample.test.mjs).
 * The test runs every sample it can against a local server.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FagiRequest = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var FILE_PLACEHOLDER = '(binary)';
  var DEFAULT_FILENAME = 'data.csv';
  var BODY_METHODS = /^(POST|PUT|PATCH|DELETE)$/;
  var LANGS = ['curl', 'python', 'javascript', 'go', 'java', 'php', 'ruby'];
  // The languages whose file-upload sample the test runs against a server. The menus offer only
  // these for a multipart endpoint.
  var MULTIPART_LANGS = ['curl', 'python', 'javascript', 'go', 'ruby'];

  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  /**
   * build({ method, url, apiKey, secretKey, contentType, body, hidden, files })
   *   contentType  'multipart' for a form upload; anything else is JSON
   *   body         the field values; a value of "(binary)" marks a file part
   *   hidden       fields every request carries (merged after body)
   *   files        [{ name, filename, file }] from file inputs; file is the File to send, or null
   * Returns { method, url, apiKey, secretKey, mode: 'none'|'json'|'multipart', fields, files }.
   */
  function build(o) {
    var method = String(o.method || 'GET').toUpperCase();
    var multipart = o.contentType === 'multipart';
    var fields = {};
    var files = [];
    var seen = {};
    var k;
    (o.files || []).forEach(function (f) {
      if (!f || !f.name || seen[f.name]) return;
      seen[f.name] = true;
      files.push({ name: f.name, filename: f.filename || DEFAULT_FILENAME, file: f.file || null });
    });
    var body = o.body || {};
    for (k in body) {
      if (!own(body, k) || body[k] === undefined) continue;
      if (body[k] === FILE_PLACEHOLDER) {
        if (!seen[k]) { seen[k] = true; files.push({ name: k, filename: DEFAULT_FILENAME, file: null }); }
        continue;
      }
      fields[k] = body[k];
    }
    var hidden = o.hidden || {};
    for (k in hidden) if (own(hidden, k) && hidden[k] !== undefined) fields[k] = hidden[k];
    if (!multipart) files = [];
    var hasContent = Object.keys(fields).length > 0 || files.length > 0;
    var mode = !BODY_METHODS.test(method) || !hasContent ? 'none' : multipart ? 'multipart' : 'json';
    return { method: method, url: o.url, apiKey: o.apiKey || '', secretKey: o.secretKey || '', mode: mode, fields: mode === 'none' ? {} : fields, files: mode === 'multipart' ? files : [] };
  }

  function languages(req) { return (req.mode === 'multipart' ? MULTIPART_LANGS : LANGS).slice(); }

  /** A multipart text field's value as it is sent: strings as they are, anything else as JSON. */
  function formValue(v) { return typeof v === 'string' ? v : JSON.stringify(v); }

  function fieldList(req) { return Object.keys(req.fields).map(function (k) { return [k, req.fields[k]]; }); }

  /** The fetch() options for Send. File parts with no chosen file are left out (see missingFiles). */
  function toFetch(req) {
    var headers = {};
    if (req.apiKey) headers['X-Api-Key'] = req.apiKey;
    if (req.secretKey) headers['X-Secret-Key'] = req.secretKey;
    var out = { method: req.method, headers: headers };
    if (req.mode === 'json') {
      headers['Content-Type'] = 'application/json';
      out.body = JSON.stringify(req.fields);
    } else if (req.mode === 'multipart') {
      // No Content-Type: fetch writes it, with the form's boundary.
      var form = new FormData();
      req.files.forEach(function (f) { if (f.file) form.append(f.name, f.file, f.filename); });
      fieldList(req).forEach(function (p) { form.append(p[0], formValue(p[1])); });
      out.body = form;
    }
    return out;
  }

  function missingFiles(req) { return req.files.filter(function (f) { return !f.file; }).map(function (f) { return f.name; }); }

  // ---------------------------------------------------------------- quoting
  var q = JSON.stringify; // a JSON string literal is also a valid Python, JavaScript and Go string literal
  function shDouble(s) { return '"' + String(s).replace(/(["\\$`])/g, '\\$1') + '"'; }
  function shSingle(s) { return "'" + String(s).replace(/'/g, "'\\''") + "'"; }
  function shUrl(u) { return /^[\w.\/:%@~+=,-]+$/.test(u) ? u : shSingle(u); }
  function rb(s) { return q(String(s)).replace(/#/g, '\\#'); }
  function goRaw(s) { return s.indexOf('`') === -1 ? '`' + s + '`' : q(s); }
  function phpSingle(s) { return "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'"; }

  /** A Python literal for a JSON value, indented as a call argument at `level`. */
  function py(v, level) {
    var pad = new Array(level + 2).join('    ');
    var padIn = pad + '    ';
    if (v === null) return 'None';
    if (v === true) return 'True';
    if (v === false) return 'False';
    if (typeof v === 'number' || typeof v === 'string') return q(v);
    if (Array.isArray(v)) {
      if (!v.length) return '[]';
      return '[\n' + v.map(function (x) { return padIn + py(x, level + 1) + ','; }).join('\n') + '\n' + pad + ']';
    }
    var keys = Object.keys(v);
    if (!keys.length) return '{}';
    return '{\n' + keys.map(function (k) { return padIn + q(k) + ': ' + py(v[k], level + 1) + ','; }).join('\n') + '\n' + pad + '}';
  }

  function keys(req) { return { api: req.apiKey || 'YOUR_API_KEY', secret: req.secretKey || 'YOUR_SECRET_KEY' }; }

  // ---------------------------------------------------------------- languages
  function curl(req) {
    var k = keys(req);
    var lines = ['curl -X ' + req.method + ' ' + shUrl(req.url), '  -H ' + shDouble('X-Api-Key: ' + k.api), '  -H ' + shDouble('X-Secret-Key: ' + k.secret)];
    if (req.mode === 'json') {
      lines.push('  -H "Content-Type: application/json"');
      lines.push('  -d ' + shSingle(JSON.stringify(req.fields, null, 2)));
    } else if (req.mode === 'multipart') {
      req.files.forEach(function (f) { lines.push('  -F ' + shDouble(f.name + '=@' + f.filename)); });
      // --form-string sends the value as it is; -F would read "@x" or "<x" as a file and ";type=" as an option.
      fieldList(req).forEach(function (p) {
        var v = formValue(p[1]);
        lines.push('  ' + (/^[@<]|;/.test(v) ? '--form-string ' : '-F ') + shDouble(p[0] + '=' + v));
      });
    }
    return lines.join(' \\\n');
  }

  function python(req) {
    var k = keys(req);
    var lines = ['import requests', '', 'response = requests.' + req.method.toLowerCase() + '(', '    ' + q(req.url) + ',',
      '    headers={"X-Api-Key": ' + q(k.api) + ', "X-Secret-Key": ' + q(k.secret) + '},'];
    if (req.mode === 'json') lines.push('    json=' + py(req.fields, 0) + ',');
    if (req.mode === 'multipart') {
      var data = {};
      fieldList(req).forEach(function (p) { data[p[0]] = formValue(p[1]); });
      if (Object.keys(data).length) lines.push('    data=' + py(data, 0) + ',');
      if (req.files.length) lines.push('    files={' + req.files.map(function (f) { return q(f.name) + ': open(' + q(f.filename) + ', "rb")'; }).join(', ') + '},');
    }
    lines.push(')', 'print(response.json())');
    return lines.join('\n');
  }

  function javascript(req) {
    var k = keys(req);
    var lines = [];
    if (req.mode === 'multipart') {
      if (req.files.length) lines.push('import { readFile } from "node:fs/promises";', '');
      lines.push('const form = new FormData();');
      req.files.forEach(function (f) { lines.push('form.append(' + q(f.name) + ', new Blob([await readFile(' + q(f.filename) + ')]), ' + q(f.filename) + ');'); });
      fieldList(req).forEach(function (p) { lines.push('form.append(' + q(p[0]) + ', ' + q(formValue(p[1])) + ');'); });
      lines.push('');
    }
    lines.push('const response = await fetch(' + q(req.url) + ', {', '  method: ' + q(req.method) + ',', '  headers: {',
      '    "X-Api-Key": ' + q(k.api) + ',', '    "X-Secret-Key": ' + q(k.secret) + ',');
    if (req.mode === 'json') lines.push('    "Content-Type": "application/json",');
    lines.push('  },');
    if (req.mode === 'json') lines.push('  body: JSON.stringify(' + JSON.stringify(req.fields, null, 2).replace(/\n/g, '\n  ') + '),');
    if (req.mode === 'multipart') lines.push('  body: form, // fetch sets the multipart Content-Type and boundary');
    lines.push('});', 'const data = await response.json();', 'console.log(data);');
    return lines.join('\n');
  }

  function go(req) {
    var k = keys(req);
    var imports = ['"fmt"', '"io"', '"net/http"'];
    var setup = [];
    var bodyArg = 'nil';
    if (req.mode === 'json') {
      imports.push('"strings"');
      setup.push('    body := strings.NewReader(' + goRaw(JSON.stringify(req.fields, null, 2)) + ')');
      bodyArg = 'body';
    } else if (req.mode === 'multipart') {
      imports.push('"bytes"', '"mime/multipart"');
      if (req.files.length) imports.push('"os"');
      setup.push('    var body bytes.Buffer', '    form := multipart.NewWriter(&body)');
      req.files.forEach(function (f, i) {
        var v = i ? String(i + 1) : '';
        setup.push('    file' + v + ', err := os.Open(' + q(f.filename) + ')', '    if err != nil { panic(err) }', '    defer file' + v + '.Close()',
          '    part' + v + ', _ := form.CreateFormFile(' + q(f.name) + ', ' + q(f.filename) + ')', '    io.Copy(part' + v + ', file' + v + ')');
      });
      fieldList(req).forEach(function (p) { setup.push('    form.WriteField(' + q(p[0]) + ', ' + q(formValue(p[1])) + ')'); });
      setup.push('    form.Close()');
      bodyArg = '&body';
    }
    imports.sort();
    var lines = ['package main', '', 'import ('].concat(imports.map(function (i) { return '    ' + i; }), [')', '', 'func main() {']);
    lines = lines.concat(setup, setup.length ? [''] : []);
    lines.push('    req, _ := http.NewRequest(' + q(req.method) + ', ' + q(req.url) + ', ' + bodyArg + ')',
      '    req.Header.Set("X-Api-Key", ' + q(k.api) + ')', '    req.Header.Set("X-Secret-Key", ' + q(k.secret) + ')');
    if (req.mode === 'json') lines.push('    req.Header.Set("Content-Type", "application/json")');
    if (req.mode === 'multipart') lines.push('    req.Header.Set("Content-Type", form.FormDataContentType())');
    lines.push('', '    resp, err := http.DefaultClient.Do(req)', '    if err != nil { panic(err) }', '    defer resp.Body.Close()',
      '    data, _ := io.ReadAll(resp.Body)', '    fmt.Println(string(data))', '}');
    return lines.join('\n');
  }

  function java(req) {
    var k = keys(req);
    var hasBody = req.mode === 'json';
    var lines = ['import java.net.http.*;', 'import java.net.URI;', '', 'HttpClient client = HttpClient.newHttpClient();',
      'HttpRequest request = HttpRequest.newBuilder()', '    .uri(URI.create(' + q(req.url) + '))',
      '    .header("X-Api-Key", ' + q(k.api) + ')', '    .header("X-Secret-Key", ' + q(k.secret) + ')'];
    if (hasBody) lines.push('    .header("Content-Type", "application/json")');
    // HttpRequest.Builder has POST(body), PUT(body), DELETE() and GET(); anything else goes through method().
    var publisher = hasBody ? 'HttpRequest.BodyPublishers.ofString(' + q(JSON.stringify(req.fields)) + ')' : 'HttpRequest.BodyPublishers.noBody()';
    if (req.method === 'POST' || req.method === 'PUT') lines.push('    .' + req.method + '(' + publisher + ')');
    else if (req.method === 'DELETE' && !hasBody) lines.push('    .DELETE()');
    else if (req.method === 'GET') lines.push('    .GET()');
    else lines.push('    .method(' + q(req.method) + ', ' + publisher + ')');
    lines.push('    .build();', '', 'HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());', 'System.out.println(response.body());');
    return lines.join('\n');
  }

  function php(req) {
    var k = keys(req);
    var lines = ['<?php', '', '$ch = curl_init();', 'curl_setopt($ch, CURLOPT_URL, ' + q(req.url) + ');', 'curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);'];
    if (req.method !== 'GET') lines.push('curl_setopt($ch, CURLOPT_CUSTOMREQUEST, ' + q(req.method) + ');');
    var headers = ['    ' + q('X-Api-Key: ' + k.api), '    ' + q('X-Secret-Key: ' + k.secret)];
    if (req.mode === 'json') headers.push('    "Content-Type: application/json"');
    lines.push('curl_setopt($ch, CURLOPT_HTTPHEADER, [', headers.join(',\n'), ']);');
    if (req.mode === 'json') lines.push('curl_setopt($ch, CURLOPT_POSTFIELDS, ' + phpSingle(JSON.stringify(req.fields, null, 2)) + ');');
    lines.push('', '$response = curl_exec($ch);', 'curl_close($ch);', 'echo $response;');
    return lines.join('\n');
  }

  function ruby(req) {
    var k = keys(req);
    var cls = { GET: 'Get', POST: 'Post', PUT: 'Put', DELETE: 'Delete', PATCH: 'Patch' }[req.method] || 'Get';
    var lines = ['require "net/http"', 'require "uri"', '', 'uri = URI(' + rb(req.url) + ')', 'http = Net::HTTP.new(uri.host, uri.port)',
      'http.use_ssl = uri.scheme == "https"', '', 'request = Net::HTTP::' + cls + '.new(uri)',
      'request["X-Api-Key"] = ' + rb(k.api), 'request["X-Secret-Key"] = ' + rb(k.secret)];
    if (req.mode === 'json') {
      lines.push('request["Content-Type"] = "application/json"', 'request.body = ' + rb(JSON.stringify(req.fields, null, 2)));
    } else if (req.mode === 'multipart') {
      var parts = req.files.map(function (f) { return '  [' + rb(f.name) + ', File.open(' + rb(f.filename) + '), { filename: ' + rb(f.filename) + ' }]'; });
      fieldList(req).forEach(function (p) { parts.push('  [' + rb(p[0]) + ', ' + rb(formValue(p[1])) + ']'); });
      lines.push('request.set_form([', parts.join(',\n'), '], "multipart/form-data")');
    }
    lines.push('', 'response = http.request(request)', 'puts response.body');
    return lines.join('\n');
  }

  var RENDER = { curl: curl, python: python, javascript: javascript, go: go, java: java, php: php, ruby: ruby };

  /** The sample for one language; a language the request's mode does not offer falls back to cURL. */
  function render(lang, req) {
    var l = languages(req).indexOf(lang) === -1 ? 'curl' : lang;
    return RENDER[l](req);
  }

  return { build: build, render: render, languages: languages, toFetch: toFetch, missingFiles: missingFiles, formValue: formValue, LANGS: LANGS.slice(), MULTIPART_LANGS: MULTIPART_LANGS.slice() };
});
