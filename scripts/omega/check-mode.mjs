// Prints `staging` or `strict` on stdout (the reason on stderr) for the Omega Docs Sync workflow.
// Usage: node scripts/omega/check-mode.mjs --omega <omega checkout>
import { detectCheckMode } from './lib/check-mode.mjs';

const index = process.argv.indexOf('--omega');
const omegaDir = index === -1 ? undefined : process.argv[index + 1];
if (!omegaDir) {
  console.error('Usage: node scripts/omega/check-mode.mjs --omega <omega checkout>');
  process.exit(2);
}
const { mode, reason } = detectCheckMode(omegaDir);
console.error(`omega check mode: ${mode} (${reason})`);
console.log(mode);
