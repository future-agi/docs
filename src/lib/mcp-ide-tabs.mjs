// @ts-check
/**
 * How each editor connects to the Future AGI MCP server. MCPIDETabs.astro shows it as tabs, and the Markdown version of a
 * page writes the same steps one after the other, so the address and the settings live only here.
 */

const MCP_URL = 'https://api.futureagi.com/mcp';
const httpConfig = { type: 'http', url: MCP_URL };
const cursorConfig = btoa(JSON.stringify(httpConfig));
const vscodeConfig = encodeURIComponent(JSON.stringify({ name: 'futureagi', ...httpConfig }));

/**
 * @typedef {{ type: 'deeplink' | 'copy', label: string, url?: string, code?: string }} Action
 * @typedef {{ id: string, label: string, filePath: string, code: string, action?: Action, hint?: string, note?: string, noteCode?: string }} IdeTab
 */

/** @type {IdeTab[]} */
export const MCP_IDE_TABS = [
  {
    id: 'cursor',
    label: 'Cursor',
    filePath: '~/.cursor/mcp.json',
    action: { type: 'deeplink', label: 'Open in Cursor', url: `cursor://anysphere.cursor-deeplink/mcp/install?name=futureagi&config=${cursorConfig}` },
    code: `{\n  "mcpServers": {\n    "futureagi": {\n      "url": "${MCP_URL}"\n    }\n  }\n}`,
  },
  {
    id: 'claudecode',
    label: 'Claude Code',
    filePath: 'Run in terminal',
    action: { type: 'copy', label: 'Copy command', code: `claude mcp add futureagi --transport http ${MCP_URL}` },
    code: `claude mcp add futureagi --transport http ${MCP_URL}`,
  },
  {
    id: 'codex',
    label: 'Codex',
    filePath: '~/.codex/config.toml',
    code: `[mcp_servers.futureagi]\nurl = "${MCP_URL}"`,
    note: 'Then sign in from your terminal. Codex opens the login in your browser:',
    noteCode: 'codex mcp login futureagi',
  },
  {
    id: 'vscode',
    label: 'VS Code',
    filePath: 'MCP server URL',
    hint: 'Or enter this URL in a remote HTTP server configuration:',
    action: { type: 'deeplink', label: 'Open in VS Code', url: `vscode:mcp/install?${vscodeConfig}` },
    code: MCP_URL,
  },
  {
    id: 'geminicli',
    label: 'Gemini CLI',
    filePath: 'Run in terminal',
    hint: 'Run this command in your project folder:',
    code: `gemini mcp add --transport http futureagi ${MCP_URL}`,
    note: 'Then start Gemini CLI in the same folder and sign in. It opens the login in your browser:',
    noteCode: '/mcp auth futureagi',
  },
  {
    id: 'claudedesktop',
    label: 'Claude Desktop',
    filePath: 'MCP server URL',
    hint: 'Use this URL for a remote connector:',
    code: MCP_URL,
  },
  {
    id: 'windsurf',
    label: 'Windsurf',
    filePath: '~/.codeium/windsurf/mcp_config.json',
    code: `{\n  "mcpServers": {\n    "futureagi": {\n      "serverUrl": "${MCP_URL}"\n    }\n  }\n}`,
  },
];

/** The tabs as Markdown, without the buttons that open an editor. */
export function mcpIdeTabsMarkdown() {
  const block = (/** @type {string} */ code) => `\`\`\`\n${code}\n\`\`\``;
  return MCP_IDE_TABS.flatMap(({ label, filePath, code, note, noteCode }) => [
    `**${label}**`,
    filePath.startsWith('~') ? `Add to \`${filePath}\`:` : `${filePath}:`,
    block(code),
    ...(note && noteCode ? [note, block(noteCode)] : []),
  ]).join('\n\n');
}
