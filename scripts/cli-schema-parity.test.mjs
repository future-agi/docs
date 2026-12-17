/**
 * Regression guard for OME-1745:
 * Every runnable `fagi ...` line in CLI docs (and doctor --clients references) must match
 * the pinned @future-agi/cli 0.3.1 schema OR sit under an explicit upcoming/later-release notice.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schema = JSON.parse(readFileSync(path.join(ROOT, "scripts/fixtures/fagi-0.3.1-schema.json"), "utf8"));

const COMMANDS = new Map(
  schema.commands.map((c) => [c.path, new Set((c.flags || []).map((f) => f.long || f.name))])
);
const GLOBAL_FLAGS = new Set([...(schema.global_flags || []).map((f) => f.long || f.name), "help", "h"]);
const SIM_PERSISTENT_FLAGS = new Set(["yes", "y", "wait-timeout"]);
const API_SHARED_FLAGS = new Set(["data", "data-file", "dry-run", "fields", "yes", "y"]);
const SHORT_OK = new Set(["y", "o", "f", "m", "h", "q"]);
const UPCOMING_RE = /Upcoming CLI release \(post-0\.3\.1\)|upcoming CLI release|later CLI release|not shipped in[^\n]*0\.3\.1|not included in published `@future-agi\/cli` \*\*0\.3\.1\*\*/i;

function tokenizeShell(line) {
  const tokens = [];
  const re = /"([^"]*)"|\u0027([^\u0027]*)\u0027|(\S+)/g;
  let m;
  while ((m = re.exec(line)) !== null) tokens.push(m[1] ?? m[2] ?? m[3]);
  return tokens;
}

function resolveCommand(tokens) {
  const args = [];
  for (const tok of tokens.slice(1)) {
    if (tok.startsWith("-")) break;
    const cand = ["fagi", ...args, tok].join(" ");
    if (COMMANDS.has(cand)) args.push(tok);
    else break;
  }
  return { pathStr: ["fagi", ...args].join(" "), args };
}

function checkFencedLine(line, nearbyContext, pageUpcomingPrefixes) {
  const clean = line.replace(/(^|\s)#.*$/, "").trim();
  if (!clean) return [];
  const errors = [];
  for (const rawSeg of clean.split(/\s*(?:\|\||&&|\||;)\s*/)) {
    const seg = rawSeg.replace(/^[A-Z_][A-Z0-9_]*=\$\(/, "").trim();
    if (!/\bfagi\s+/.test(seg)) continue;
    const tokens = tokenizeShell(seg.slice(seg.search(/\bfagi\s+/)));
    if (tokens[0] !== "fagi" || tokens.length < 2 || tokens[1].startsWith("[")) continue;
    if (pageUpcomingPrefixes && pageUpcomingPrefixes.has(tokens[1])) continue;
    if (UPCOMING_RE.test(nearbyContext)) continue;

    const { pathStr, args } = resolveCommand(tokens);
    const allowed = new Set([...(COMMANDS.get(pathStr) || []), ...GLOBAL_FLAGS]);
    if (pathStr.startsWith("fagi sim")) for (const f of SIM_PERSISTENT_FLAGS) allowed.add(f);
    if (pathStr.startsWith("fagi api ")) for (const f of API_SHARED_FLAGS) allowed.add(f);

    const rest = tokens.slice(1 + args.length);
    const hasSubcommands = [...COMMANDS.keys()].some((k) => k.startsWith(`${pathStr} `));
    if (pathStr === "fagi" && !tokens[1].startsWith("-")) {
      errors.push(`unknown top-level command: ${tokens.slice(0, 3).join(" ")}`);
      continue;
    }
    if (hasSubcommands && rest.length > 0 && !rest[0].startsWith("-") && /^[a-z][a-z0-9-]*$/.test(rest[0])) {
      errors.push(`unknown subcommand under "${pathStr}": ${rest[0]}`);
      continue;
    }

    for (const tok of rest) {
      if (tok === "--") break;
      if (tok.startsWith("--")) {
        const name = tok.slice(2).split("=", 1)[0];
        if (!allowed.has(name)) errors.push(`unknown flag --${name} on "${pathStr}"`);
      } else if (tok.startsWith("-") && tok.length === 2 && !SHORT_OK.has(tok[1])) {
        errors.push(`unknown short flag ${tok} on "${pathStr}"`);
      }
    }
  }
  return errors;
}

test("all fenced fagi invocations on CLI, Developer Settings, and Client Lifecycle pages match 0.3.1 schema or sit under an explicit upcoming note", () => {
  const cliDir = path.join(ROOT, "src/pages/docs/cli");
  const files = [
    ...readdirSync(cliDir).filter((f) => f.endsWith(".mdx")).sort().map((f) => `src/pages/docs/cli/${f}`),
    "src/pages/docs/admin-settings/developer.mdx",
    "src/pages/docs/sdk/client-lifecycle.mdx",
  ];
  const failures = [];

  for (const rel of files) {
    const lines = readFileSync(path.join(ROOT, rel), "utf8").split("\n");
    const prefix = rel.endsWith("/agents.mdx") ? new Set(["agents", "github"]) : rel.endsWith("/settings-as-code.mdx") ? new Set(["settings"]) : null;
    if (rel.endsWith("/agents.mdx")) assert.ok(UPCOMING_RE.test(lines.slice(0, 12).join("\n")), "agents.mdx needs top upcoming notice");
    if (rel.endsWith("/settings-as-code.mdx")) assert.ok(UPCOMING_RE.test(lines.slice(0, 12).join("\n")), "settings-as-code.mdx needs top upcoming notice");

    let inFence = false;
    let fenceOpenLine = 0;
    for (let i = 0; i < lines.length; i++) {
      if (/^\s*```/.test(lines[i])) {
        inFence = !inFence;
        if (inFence) fenceOpenLine = i;
        continue;
      }
      if (!inFence) continue;
      let combined = lines[i];
      const startLine = i + 1;
      while (combined.trimEnd().endsWith("\\") && i + 1 < lines.length) {
        i += 1;
        combined = `${combined.trimEnd().slice(0, -1)} ${lines[i].trim()}`;
      }
      const ctxStart = Math.max(0, fenceOpenLine - 14);
      const context = [...lines.slice(ctxStart, fenceOpenLine), ...lines.slice(fenceOpenLine, i + 1)].join("\n");
      for (const err of checkFencedLine(combined, context, prefix)) {
        failures.push(`${rel}:${startLine}: ${err} (${combined.trim()})`);
      }
    }
  }
  assert.deepEqual(failures, []);
});

test("navigation.ts marks unreleased CLI pages (Agents, Settings as code) with Upcoming badge", () => {
  const nav = readFileSync(path.join(ROOT, "src/lib/navigation.ts"), "utf8");
  assert.match(nav, /title:\s*\u0027Agents\u0027,\s*href:\s*\u0027\/docs\/cli\/agents\u0027,\s*badge:\s*\u0027Upcoming\u0027/);
  assert.match(nav, /title:\s*\u0027Settings as code\u0027,\s*href:\s*\u0027\/docs\/cli\/settings-as-code\u0027,\s*badge:\s*\u0027Upcoming\u0027/);
});
