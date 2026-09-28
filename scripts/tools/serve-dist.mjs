#!/usr/bin/env node
/**
 * serve-dist.mjs: a tiny static server for a built site (no dependencies).
 *
 * Usage
 *   node scripts/tools/serve-dist.mjs                    # serves ./dist on http://127.0.0.1:4400
 *   node scripts/tools/serve-dist.mjs --root <dir>       # serve another build output
 *   node scripts/tools/serve-dist.mjs --port 0           # any free port (printed on start)
 *   node scripts/tools/serve-dist.mjs --host 0.0.0.0     # listen on every interface
 *
 * As a module (scripts/tools/shots.mjs uses this)
 *   import { startServer } from './serve-dist.mjs';
 *   const { url, close } = await startServer({ root: 'dist', port: 0 });
 *
 * How a request path is resolved (query string and hash are ignored)
 *   1. the exact file                  /favicon.svg        -> <root>/favicon.svg
 *   2. <path>/index.html               /docs/observe       -> <root>/docs/observe/index.html
 *   3. <path>.html                     /docs/omega/x/index -> <root>/docs/omega/x/index.html
 *   Nothing matched: <root>/404.html with status 404 (plain text when absent).
 *   Paths that escape <root> get 403. Only GET and HEAD are served.
 *
 * Every response carries `Cache-Control: no-store` and `X-Resolved-File`
 * (the file served, relative to root) so tools can report what they got.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.rss': 'application/rss+xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.mdx': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.yaml': 'text/yaml; charset=utf-8',
  '.yml': 'text/yaml; charset=utf-8',
  '.py': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.bmp': 'image/bmp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.eot': 'application/vnd.ms-fontobject',
  '.wasm': 'application/wasm',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.gz': 'application/gzip',
  '.zip': 'application/zip',
  // pagefind search index chunks
  '.pf_meta': 'application/octet-stream',
  '.pf_index': 'application/octet-stream',
  '.pf_fragment': 'application/octet-stream',
};

export function contentType(file) {
  return TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
}

function isFile(p) {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

/** Map a URL pathname to a file under root. Returns { file, status }. */
export function resolveFile(root, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return { file: null, status: 400 };
  }
  if (decoded.includes('\0')) return { file: null, status: 400 };
  const target = path.resolve(root, '.' + path.posix.normalize('/' + decoded));
  if (target !== root && !target.startsWith(root + path.sep)) return { file: null, status: 403 };

  const candidates = [target, path.join(target, 'index.html')];
  if (!decoded.endsWith('/')) candidates.push(target + '.html');
  for (const c of candidates) {
    if (isFile(c)) return { file: c, status: 200 };
  }
  const notFound = path.join(root, '404.html');
  return { file: isFile(notFound) ? notFound : null, status: 404 };
}

/**
 * Start the server. Resolves once it is listening.
 * @param {{ root?: string, port?: number, host?: string, log?: boolean }} opts
 * @returns {Promise<{ server: http.Server, url: string, port: number, root: string, close: () => Promise<void> }>}
 */
export function startServer({ root = path.join(REPO_ROOT, 'dist'), port = 4400, host = '127.0.0.1', log = false } = {}) {
  const absRoot = path.resolve(root);
  if (!fs.existsSync(absRoot) || !fs.statSync(absRoot).isDirectory()) {
    return Promise.reject(new Error(`serve-dist: root is not a directory: ${absRoot}`));
  }

  const server = http.createServer((req, res) => {
    const method = req.method || 'GET';
    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed\n');
      return;
    }
    let pathname = '/';
    try {
      pathname = new URL(req.url || '/', 'http://localhost').pathname;
    } catch {
      /* keep "/" */
    }
    const { file, status } = resolveFile(absRoot, pathname);
    if (log) console.log(`${status} ${method} ${pathname}${file ? ' -> ' + path.relative(absRoot, file) : ''}`);

    if (!file) {
      const text = status === 403 ? 'Forbidden\n' : status === 400 ? 'Bad Request\n' : 'Not Found\n';
      res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(method === 'HEAD' ? undefined : text);
      return;
    }

    let size = 0;
    try {
      size = fs.statSync(file).size;
    } catch {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Internal Server Error\n');
      return;
    }
    res.writeHead(status, {
      'Content-Type': contentType(file),
      'Content-Length': size,
      'Cache-Control': 'no-store',
      'X-Resolved-File': encodeURI(path.relative(absRoot, file).split(path.sep).join('/')),
    });
    if (method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(file);
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      const shownHost = host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host;
      resolve({
        server,
        port: actualPort,
        root: absRoot,
        url: `http://${shownHost}:${actualPort}`,
        close: () =>
          new Promise((done) => {
            server.closeAllConnections?.();
            server.close(() => done());
          }),
      });
    });
  });
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--quiet') out.quiet = true;
    else if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) out[a.slice(2, eq)] = a.slice(eq + 1);
      else out[a.slice(2)] = argv[++i];
    }
  }
  return out;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('Usage: node scripts/tools/serve-dist.mjs [--root dist] [--port 4400] [--host 127.0.0.1] [--quiet]');
    process.exit(0);
  }
  const root = args.root ? path.resolve(args.root) : path.join(REPO_ROOT, 'dist');
  const port = args.port !== undefined ? Number(args.port) : 4400;
  startServer({ root, port, host: args.host || '127.0.0.1', log: !args.quiet })
    .then(({ url, root: r, close }) => {
      console.log(`serve-dist: ${r} at ${url}  (Ctrl+C to stop)`);
      const stop = () => close().then(() => process.exit(0));
      process.on('SIGINT', stop);
      process.on('SIGTERM', stop);
    })
    .catch((err) => {
      console.error(err.message || err);
      process.exit(1);
    });
}
