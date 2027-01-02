import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const previousRate = /\$0\.(?:030?\/vCPU-h|008\/GiB-h|00000833|00000222|092\b|156\b|048\/vCPU-h|015\/GiB-h)/i;

export function staleSandboxRate(line) {
  // Deployment rates and snapshot storage remain valid.
  return line.split(/\.\s+/).some(sentence =>
    /\b(?:sandbox(?:es)?|standard|performance|epochs?|simulation|compute|deployments?)\b|\/(?:vCPU|GiB)-h/i.test(sentence) &&
    previousRate.test(sentence) &&
    (!/\bdeployments?\b/i.test(sentence) || /\bsandbox(?:es)?\b/i.test(sentence))
  );
}

export function lintDocsPolicies(root = ROOT) {
  const docs = path.join(root, 'src/pages/docs');
  const violations = [];
  for (const file of fs.readdirSync(docs, { recursive: true })) {
    if (!file.endsWith('.mdx')) continue;
    const lines = fs.readFileSync(path.join(docs, file), 'utf8').split('\n');
    lines.forEach((line, index) => {
      if (staleSandboxRate(line)) {
        violations.push({ file, line: index + 1, message: 'Use the Standard and Performance sandbox rates.' });
      }
    });
  }
  return violations;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const violations = lintDocsPolicies();
  for (const item of violations) console.error(item.file + ':' + item.line + ': ' + item.message);
  if (violations.length) process.exitCode = 1;
}
