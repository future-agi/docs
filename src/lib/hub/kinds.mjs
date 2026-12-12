/** Display names for Hub entry kinds. "mcp" is an acronym, so it is never title-cased into "Mcp". */
const KINDS = {
  app: ['App', 'Apps'],
  agent: ['Agent', 'Agents'],
  team: ['Team', 'Teams'],
  workflow: ['Workflow', 'Workflows'],
  skill: ['Skill', 'Skills'],
  plugin: ['Plugin', 'Plugins'],
  mcp: ['MCP server', 'MCP servers']
};
const fallback = (kind) => String(kind).charAt(0).toUpperCase() + String(kind).slice(1);
export const kindLabel = (kind) => KINDS[kind]?.[0] ?? fallback(kind);
export const kindPlural = (kind) => KINDS[kind]?.[1] ?? `${fallback(kind)}s`;
