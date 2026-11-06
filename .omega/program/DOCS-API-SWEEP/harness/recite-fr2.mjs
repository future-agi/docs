// Fix round 2 after ruling 105 (finding 2): citations that stood only because a helper class or a model
// was reached whole. Re-cite each to code the page's handler runs (read at ea12cc3f44):
//   - "Unexpected server error" (status.500) on the pages listed in <fail500.txt>, whose handlers never
//     call GeneralMethods.internal_server_error_response: an exception they do not catch reaches
//     accounts.authentication.custom_exception_handler (settings EXCEPTION_HANDLER), which defers to
//     DRF's exception_handler; that returns None for a non-API exception, so Django answers 500.
//   - "Linked knowledge base UUID" on getagentversion: the read path is AgentVersionResponseSerializer
//     .to_representation (it stringifies the snapshot's knowledge_base), the writer AgentVersion
//     .create_snapshot (reached through AgentVersion.save); restore_from_snapshot runs on another endpoint.
//   node recite-fr2.mjs <worktree> <fail500.txt>
import fs from 'node:fs';
import path from 'node:path';
const [WT, FAIL] = process.argv.slice(2);
const { LEDGER_FILE, formatLedger } = await import(path.join(WT, 'src/lib/api/truth-ledger.mjs'));
const file = path.join(WT, LEDGER_FILE);
const ledger = JSON.parse(fs.readFileSync(file, 'utf8'));
const entry = (prefix) => Object.entries(ledger.sentences).find(([k]) => k.startsWith(prefix))[1];
const fail = fs.readFileSync(FAIL, 'utf8').split('\n').filter(Boolean);
const e500 = entry('e0d3bc2b2d97');
const gm = e500.cite.find((c) => c.file === 'futureagi/tfc/utils/general_methods.py');
if (!gm?.at) throw new Error('the general cite has no at list');
gm.at = gm.at.filter((l) => !fail.includes(l));
e500.cite.push({ file: 'futureagi/accounts/authentication.py', lines: [1032, 1032], token: 'response = exception_handler(exc, context)', at: fail });
const kb = entry('08652864cac1');
const loc = 'agent-versions/getagentversion.mdx#response.configuration_snapshot.knowledge_base';
kb.cite = kb.cite.filter((c) => !(c.at || []).includes(loc));
kb.cite.push(
  { file: 'futureagi/simulate/serializers/response/agent_version.py', lines: [48, 48], token: 'for key in ["organization", "knowledge_base", "workspace", "id"]:', at: [loc] },
  { file: 'futureagi/simulate/models/agent_version.py', lines: [171, 171], token: 'str(agent.knowledge_base_id) if agent.knowledge_base_id else None', at: [loc] },
);
fs.writeFileSync(file, formatLedger(ledger));
console.log(`re-cited ${fail.length} status.500 locations and ${loc}`);
