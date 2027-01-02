#!/usr/bin/env node
/**
 * Validates documented quickstart and installation code blocks across the docs site.
 *
 * Usage:
 *   node scripts/check-quickstart-blocks.mjs          # fast static checks (offline)
 *   node scripts/check-quickstart-blocks.mjs --live   # also runs published @future-agi/omega in a clean HOME
 */
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { OMEGA_CURRENT_VERSION, OMEGA_SOURCE_VERSION } from './omega/lib/site-notes.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

function extractFencedBlocks(markdown) {
  const blocks = [];
  const re = /```([a-zA-Z0-9_-]*)[^\n]*\n([\s\S]*?)```/g;
  let m;
  while ((m = re.exec(markdown)) !== null) {
    blocks.push({ lang: m[1].toLowerCase(), body: m[2], index: m.index });
  }
  return blocks;
}

export function checkQuickstartBlocks(repoRoot = ROOT) {
  const errors = [];

  // 1. Omega Quickstart must be npm-first, at OMEGA_CURRENT_VERSION, with keyless echo turn before any git clone
  const omegaQsPath = join(repoRoot, 'src/pages/docs/omega/get-started/quickstart.mdx');
  const omegaQs = readFileSync(omegaQsPath, 'utf8');
  const npmInstallIdx = omegaQs.indexOf('npm i -g @future-agi/omega');
  const gitCloneIdx = omegaQs.indexOf('git clone https://github.com/future-agi/omega');
  if (npmInstallIdx < 0) errors.push('omega quickstart: missing `npm i -g @future-agi/omega` install command');
  if (gitCloneIdx >= 0 && npmInstallIdx > gitCloneIdx) {
    errors.push('omega quickstart: `npm i -g @future-agi/omega` must appear before `git clone`');
  }
  if (!omegaQs.includes('echo "hello there" | omega chat --backend echo --json')) {
    errors.push('omega quickstart: missing keyless `echo "hello there" | omega chat --backend echo --json` command');
  }
  if (!omegaQs.includes('"Echo: hello there"')) {
    errors.push('omega quickstart: missing expected `"Echo: hello there"` output');
  }
  const npmSection = gitCloneIdx === -1 ? omegaQs : omegaQs.slice(0, gitCloneIdx);
  const sourceSection = gitCloneIdx === -1 ? '' : omegaQs.slice(gitCloneIdx);
  if (/```text\n\d+\.\d+\.\d+\n```/.test(npmSection)) {
    errors.push('omega quickstart: unpinned npm install must use a version-independent `omega --version` checkpoint (not a hardcoded exact semver)');
  }
  if (!npmSection.includes('omega --version') || !/```text\n(?:1\.x\.y|<major>\.<minor>\.<patch>)\n```/.test(npmSection)) {
    errors.push('omega quickstart: missing version-independent `omega --version` checkpoint before `git clone`');
  }
  if (sourceSection.includes('node packages/cli/dist/index.js --version')) {
    if (!sourceSection.includes(`\`\`\`text\n${OMEGA_SOURCE_VERSION}\n\`\`\``)) {
      errors.push(`omega quickstart: source-build checkpoint must print workspace version \`${OMEGA_SOURCE_VERSION}\``);
    }
    if (
      OMEGA_SOURCE_VERSION !== OMEGA_CURRENT_VERSION &&
      sourceSection.includes(`\`\`\`text\n${OMEGA_CURRENT_VERSION}\n\`\`\``)
    ) {
      errors.push(`omega quickstart: source-build checkpoint must not claim published version \`${OMEGA_CURRENT_VERSION}\``);
    }
  }

  // 2. Omega Installation must split Quick install channels into separate copyable blocks
  const omegaInstPath = join(repoRoot, 'src/pages/docs/omega/get-started/installation.mdx');
  const omegaInst = readFileSync(omegaInstPath, 'utf8');
  const quickInstallEnd = omegaInst.indexOf('## Before you start');
  const quickInstallSection = quickInstallEnd > 0 ? omegaInst.slice(0, quickInstallEnd) : omegaInst;
  const quickBlocks = extractFencedBlocks(quickInstallSection);
  if (quickBlocks.length < 6) {
    errors.push(`omega installation: expected separate per-channel Quick install code blocks (>=6), found ${quickBlocks.length}`);
  }
  for (const b of quickBlocks) {
    const channels = [
      /\bnpm i -g\b/.test(b.body),
      /\bbrew install\b/.test(b.body),
      /\bpip install\b/.test(b.body),
      /\bdocker pull\b/.test(b.body),
    ].filter(Boolean).length;
    if (channels > 1) {
      errors.push('omega installation: multiple install channels are combined in a single Quick install code block');
    }
  }
  if (!/omega-client.*library/is.test(quickInstallSection)) {
    errors.push('omega installation: must clarify that `omega-client` is a Python library only (not a CLI executable)');
  }
  for (const heading of ['## Before you start', '### Clone and build', '### Check your setup', '### What gets written where', '### What Omega contacts on its own']) {
    if (!omegaInst.includes(heading)) {
      errors.push(`omega installation: missing required section heading ${JSON.stringify(heading)}`);
    }
  }

  // 3. CLI Quickstart must default Step 4 to HTTP + FI_TRACES_URL and gate gRPC behind [grpc]
  const cliQsPath = join(repoRoot, 'src/pages/docs/cli/quickstart.mdx');
  const cliQs = readFileSync(cliQsPath, 'utf8');
  const step4Idx = cliQs.indexOf('Step title="Send a trace from your app"');
  const accordionIdx = cliQs.indexOf('<Accordion', step4Idx > 0 ? step4Idx : 0);
  if (step4Idx < 0) {
    errors.push('cli quickstart: missing Step 4 ("Send traces from your code")');
  } else {
    const defaultSection = accordionIdx > step4Idx ? cliQs.slice(step4Idx, accordionIdx) : cliQs.slice(step4Idx);
    if (!defaultSection.includes('Transport.HTTP')) {
      errors.push('cli quickstart: Step 4 default snippet must use Transport.HTTP');
    }
    if (defaultSection.includes('Transport.GRPC')) {
      errors.push('cli quickstart: Step 4 default snippet must not use Transport.GRPC before the gRPC accordion');
    }
    if (!defaultSection.includes('FI_TRACES_URL')) {
      errors.push('cli quickstart: Step 4 default snippet must document FI_TRACES_URL for self-hosted/local collectors');
    }
    if (accordionIdx < 0 || !cliQs.slice(accordionIdx).includes('fi-instrumentation-otel[grpc]')) {
      errors.push('cli quickstart: gRPC accordion must install `fi-instrumentation-otel[grpc]`');
    }
  }

  return errors;
}

export function runLiveOmegaQuickstart() {
  const home = mkdtempSync(join(tmpdir(), 'omega-qs-live-'));
  const env = {
    ...process.env,
    HOME: home,
    OMEGA_NO_UPDATE_CHECK: '1',
    OMEGA_OFFLINE: '1',
  };
  try {
    const ver = spawnSync('npx', ['-y', `@future-agi/omega@${OMEGA_CURRENT_VERSION}`, '--version'], {
      env,
      encoding: 'utf8',
      timeout: 120000,
    });
    if (ver.status !== 0) {
      throw new Error(`omega --version failed (${ver.status}): ${ver.stderr || ver.stdout}`);
    }
    const versionOut = ver.stdout.trim().split(/\r?\n/)[0]?.trim();
    if (versionOut !== OMEGA_CURRENT_VERSION) {
      throw new Error(`omega --version expected ${JSON.stringify(OMEGA_CURRENT_VERSION)}, got ${JSON.stringify(versionOut)}`);
    }

    const chat = spawnSync('npx', ['-y', `@future-agi/omega@${OMEGA_CURRENT_VERSION}`, 'chat', '--backend', 'echo', '--json'], {
      env,
      input: 'hello there\n',
      encoding: 'utf8',
      timeout: 120000,
    });
    if (chat.status !== 0) {
      throw new Error(`omega chat --backend echo --json failed (${chat.status}): ${chat.stderr || chat.stdout}`);
    }
    const jsonLine = chat.stdout
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.startsWith('{') && l.endsWith('}'));
    if (!jsonLine) {
      throw new Error(`omega chat --backend echo --json produced no JSON line: ${chat.stdout}`);
    }
    const receipt = JSON.parse(jsonLine);
    if (receipt.content !== 'Echo: hello there') {
      throw new Error(`unexpected echo content: ${JSON.stringify(receipt.content)}`);
    }
    return { version: versionOut, content: receipt.content };
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const errors = checkQuickstartBlocks(ROOT);
  if (errors.length) {
    console.error('quickstart-blocks check failed:');
    for (const err of errors) console.error('  -', err);
    process.exit(1);
  }
  console.log('quickstart-blocks static check passed');
  if (process.argv.includes('--live')) {
    const res = runLiveOmegaQuickstart();
    console.log(`quickstart-blocks live check passed: @future-agi/omega ${res.version} -> ${JSON.stringify(res.content)}`);
  }
}
