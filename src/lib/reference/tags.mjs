/**
 * Display titles of REST tags and MCP tool groups (their module slugs).
 */
// Words a tag title keeps in capitals or in their brand spelling (not 'Api', 'Mcp', 'V1').
const TAG_WORDS = { ai: 'AI', api: 'API', mcp: 'MCP', sdk: 'SDK', saml2: 'SAML2', saml: 'SAML', sso: 'SSO', llm: 'LLM', id: 'ID', url: 'URL', http: 'HTTP', json: 'JSON', csv: 'CSV', '2fa': '2FA', totp: 'TOTP', otel: 'OTel', agentcc: 'AgentCC', websocket: 'WebSocket' };
// Whole REST tags whose slug is no name a reader knows (recheck P2: 'AgentCC', 'API', 'V1 API', 'SDK'): named
// for what their endpoints do. Product names follow STYLE-GUIDE.md ('Agent Command Center').
const TAG_NAMES = {
  agentcc: 'Agent Command Center',
  'observe-public': 'Observe Public API',
  api: 'General',
  sdk: 'SDK endpoints',
  v1: 'Licensing and activation',
  'run-tests---eval-configs': 'Run test eval configs',
  'run-tests---eval-summary': 'Run test eval summaries',
};
/**
 * 'run-tests---eval-configs' or 'Run Tests - Eval Configs' -> 'Run tests: eval configs'; 'ai-tools' -> 'AI tools', 'v1' -> 'V1 API'.
 * A tag in TAG_NAMES gets its name there; `names: false` (a path segment, not a tag) skips that map.
 */
export function tagTitle(s, { names = true } = {}) {
  if (names && Object.hasOwn(TAG_NAMES, String(s))) return TAG_NAMES[String(s)];
  const t = String(s).replace(/\s*-{2,}\s*|\s+-\s+/g, ': ').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  if (/^v\d+$/.test(t)) return `${t.toUpperCase()} API`;
  const words = t.split(' ').map((w) => TAG_WORDS[w] || w);
  return words.join(' ').replace(/^[a-z]/, (c) => c.toUpperCase());
}

