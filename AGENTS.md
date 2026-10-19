# AGENTS.md

Instructions for coding agents (Claude Code, Codex, Cursor and others) working in this repository. Humans: start with [README.md](./README.md) and [CONTRIBUTING.md](./CONTRIBUTING.md); everything here applies to you too.

This repository is the unified Future AGI documentation site: the **Future AGI platform** docs (written here, as MDX) and the **Omega** framework docs (written in the omega repo, generated into this one). It is an Astro 5 site, not Mintlify: navigation lives in TypeScript under `src/lib/`, not in a `docs.json`.

## Critical rules

1. **Never edit the generated Omega files:** `src/pages/docs/omega/**`, `src/lib/omega-navigation.ts`, `public/omega/**`, `omega.lock.json`. They come from the omega repo. Change the source there, then run `npm run sync:omega -- --omega /path/to/omega` here and commit everything it wrote. `npm run check:omega -- --omega /path/to/omega` rejects hand edits; CI enforces it once the `OMEGA_REPO_TOKEN` secret is set (until then the CI Omega job fails with "Omega check not run").
2. **Never edit build output or dependencies:** `dist/`, `.astro/`, `node_modules/`. Never commit `src/data/omega-hub/` either: it is the Hub data, written at build time by `scripts/hub/fetch-registry.mjs` (gitignored). For local Hub pages without a registry use `npm run fetch:hub -- --fixture`, which labels every Hub page as sample data.
3. **Do not add `layout:` to frontmatter or `import` lines for docs components.** The Vite plugin in `src/plugins/` injects the layout and the component imports. Every page needs `title` and `description`. Cookbook pages also carry the metadata the existing cookbooks use (`slug`, `products`, `difficulty`, `tags`, ...): copy the frontmatter of a neighbouring page rather than inventing keys.
4. **Every new page goes into the navigation**, in the menu, tab and group where a reader would look for it (see [Navigation map](#navigation-map)). A page missing from the navigation still renders but gets no sidebar entry or previous/next links.
5. **Existing URLs keep working.** Moving, renaming or deleting a page needs a redirect from the old URL in `src/lib/redirects.ts`. CI fails a pull request that deletes a page without one.
6. **Do not fabricate.** No SDK method, API field, endpoint, configuration option, limit or number you have not confirmed in source code or an existing page. If you cannot confirm it, leave it out and say so in the pull request.
7. **Before you finish,** run `npx astro build` (Node's default heap is enough; see [Local development](#local-development)), `npm run audit-links` and `node scripts/tools/internal-links.mjs`, and fix what they report in the files you changed. `node scripts/tools/nav-reachability.mjs` must also pass: a page nobody can reach from the navigation needs a sidebar entry, or an entry with a reason in `scripts/tools/nav-hidden.json`. CI runs all four. If you touched Omega sync, `omega.lock.json` or anything under `src/pages/docs/omega/`, also run `npm run check:omega -- --omega /path/to/omega` (omega checked out at the commit in `omega.lock.json`).
8. **Ask before restructuring.** Moving whole sections between menus, renaming menus or tabs, or changing URL schemes is a product decision. Propose it; do not do it as a side effect.
9. **Deployment is off in this repository.** Do not re-enable `.github/workflows/deploy.yml` (in the file or in the repository settings) or add another workflow that publishes to docs.futureagi.com. That is the owner's decision.

## Quick reference

| I need to... | Go to |
|---|---|
| Edit a platform page | `src/pages/docs/<product>/...mdx` (file path = URL) |
| Edit an Omega page | The omega repo: `docs/public-docs/**` (and the files its site builder includes), then `npm run sync:omega -- --omega /path/to/omega` here |
| Add a page to the sidebar or move one | `src/lib/navigation.ts` |
| Add an API reference page | `src/pages/docs/api/` (its `<ApiPlayground method>` sets every method badge for it; `npm run check:api-methods -- --dist <dir>` checks a build). Write its method, path, query parameters, request body, auth headers, status codes, example and Response section from the view code: `npm run check:api-routes` and `npm run check:api-contract` compare them with the backend, including source-derived strict query serializers (add `-- --git <future-agi clone>` for a live branch), and a view that differs from its swagger gets a code-cited entry in `src/data/api/backend-evidence.json`. Sidebar entry in `src/lib/navigation.ts` (API tab) |
| Redirect an old URL | `src/lib/redirects.ts` |
| Use a component (Card, Steps, Tabs, Note, ...) | [WRITING_DOCS.md](./WRITING_DOCS.md#components-reference); source in `src/components/docs/` |
| Add an image | `public/images/docs/<section>/`, referenced as `/images/docs/...` |
| Check tone and page structure | [STYLE-GUIDE.md](./STYLE-GUIDE.md) |
| See which omega commit is published | `omega.lock.json` |

## Navigation map

The site follows the agent lifecycle: **product menu → tabs → sidebar groups → pages**. Each menu item has a description and an icon. The navigation code is the authority; this map says where content belongs.

| Menu | Belongs here | Source |
|---|---|---|
| Home | Overview, quickstarts, first-trace / first-request guides, migration guides, release notes | `src/pages/docs/index.mdx`, `get-started/`, `release-notes.mdx` (`quickstart/` is legacy and hidden from the navigation: new Home pages go in `get-started/`) |
| Build | Omega only: getting started, guides, orchestration, memory, how-to, integrations, examples, reference, help | `src/pages/docs/omega/**` (generated) |
| Test | Evaluation, datasets and knowledge bases, simulation, annotations, optimization | `evaluation/`, `dataset/`, `knowledge-base/`, `simulation/`, `annotations/`, `optimization/` |
| Deploy | Deploy Omega; Agent Command Center (the LLM gateway); Protect guardrails; Prompts (versions and labels decide which prompt is live) | `omega/deploy/` (generated), `command-center/`, `protect/`, `prompt/` |
| Monitor | Observe and tracing (alerts included), Error Feed | `observe/`, `tracing/`, `error-feed/` |
| Products and setup | Platform setup (self-hosting, admin and settings, roles, billing), Agent Playground, Falcon AI, the Omega terminal agent (`omega chat`), integrations, SDKs and API reference, cookbooks | `self-hosting/`, `admin-settings/`, `billing/`, `agent-playground/`, `falcon-ai/`, `omega/chat/` (generated), `integrations/`, `sdk/`, `api/`, `cookbook/` |

Paths are relative to `src/pages/docs/`. When a page could fit two menus, place it by what the reader is doing: writing agent code (Build), checking quality before release (Test), shipping or guarding traffic (Deploy), watching production (Monitor), or running the platform and its tools (Products and setup).

How the navigation is built:

- `tabNavigation` in `src/lib/navigation.ts` is the registry of platform pages: tabs, sidebar groups, items. `npm run audit-links` reads its `href`s, and `npm run new-doc` inserts into it.
- `lifecycleMenu`, further down the same file, is the product menu. It references platform sidebar groups **by name** and adds Omega's sections, so no platform URL depends on the menu.
- `src/lib/omega-navigation.ts` is generated by `npm run sync:omega`. It lists Omega's sections, each tagged with the lifecycle stage it belongs to. Do not edit it.
- A platform group that no menu tab references is shown under **Platform setup > More**, and the build prints a warning. Treat that warning as a to-do: place the group in `lifecycleMenu`.

## Project structure

```text
src/
├── pages/docs/          # every page; the file path is the URL
│   ├── omega/           # GENERATED from the omega repo: do not edit
│   └── <product>/       # platform pages: evaluation/, observe/, protect/, ...
├── lib/
│   ├── navigation.ts        # tabNavigation (platform registry) + lifecycleMenu
│   ├── omega-navigation.ts  # GENERATED: Omega's menu sections
│   ├── api-navigation.ts
│   └── redirects.ts
├── components/docs/     # MDX components, auto-imported
├── components/nav/      # product menu, tabs
├── layouts/             # DocsLayout and friends
└── plugins/             # vite-docs-transform: layout + import injection
public/images/docs/      # images
scripts/                 # new-doc, audit-links, check-deleted-pages
scripts/omega/           # the Omega sync behind sync:omega and check:omega
scripts/tools/           # nav-reachability, internal-links (built site), shots (screenshots)
omega.lock.json          # pinned omega commit
```

The Python scripts in `scripts/` (`fix-*.py`, `migrate-*.py`, `batch-migrate.py`, `convert-api-pages.py`, `generate-api-docs.py`) are one-off tools from the Mintlify migration. Several hard-code paths on the machine they were written on. Do not run them on the current tree.

## Local development

```bash
npm install                              # Node.js 22, as in CI
npm run dev                              # http://localhost:4321
node scripts/tools/nav-reachability.mjs  # every page reachable from the navigation (reads sources; no build)
npx astro build                          # full build, no search index (what CI runs)
npm run build                            # full build + Pagefind search index
npm run audit-links                      # add -- --verbose to list orphan pages
node scripts/tools/internal-links.mjs    # links and #anchors in the built dist/
```

`npx astro build` works at Node's default heap: the full site (about 1,800 pages) peaks at about 1.2 GB of live heap and a 2 to 3 GB footprint, in about 55 seconds. That depends on `mdx({ optimize: true })` in `astro.config.mjs`; without it the build needs an 8 GB heap. Do not remove it. If you hit `JavaScript heap out of memory`, check that setting first instead of raising the heap. CI builds with a 4096 MB heap limit, so a change that brings the old footprint back fails there.

## Add a platform page

1. `npm run new-doc docs/<section>/<slug> "Title"` creates `src/pages/docs/<section>/<slug>.mdx` and inserts an entry into `tabNavigation` after the last sibling it finds. If it finds none, it prints the line to add by hand.
2. Fill in `title` and a 120 to 160 character `description`. Content starts at `##`; follow the page type in [STYLE-GUIDE.md](./STYLE-GUIDE.md) (overview, concept or feature).
3. Open `src/lib/navigation.ts` and make sure the entry sits in the right sidebar group of `tabNavigation`. The group decides the menu and tab. If you created a new group, reference it from `lifecycleMenu` too.
4. Link to other pages with root-relative paths (`/docs/...`, `/docs/omega/...`), never `https://docs.futureagi.com/...`.
5. `node scripts/tools/nav-reachability.mjs`, `npx astro build`, `npm run audit-links` and `node scripts/tools/internal-links.mjs`.

## Change the Omega docs

1. In the omega repo, edit the page under `docs/public-docs/` (or the included source) and follow that repo's rules: `docs/public-docs/AGENTS.md` and `docs/public-docs/contributing/writing-docs.md`. Its docs gates run there.
2. Once the change is merged in omega, check out the commit to publish.
3. Here: `npm run sync:omega -- --omega /path/to/omega` (or `OMEGA_REPO=/path/to/omega npm run sync:omega`). The sync records the checkout's `HEAD`. Use a clean checkout: a dirty one only warns, records `"dirty": true` in `omega.lock.json`, and then fails `check:omega`.
4. If the sync removed or moved pages under `src/pages/docs/omega/`, add a redirect for each old URL in `src/lib/redirects.ts`, or `pr-checks.yml` (the deleted-page redirect check) fails the pull request.
5. Commit everything the sync wrote in the same pull request, in commits of their own: `src/pages/docs/omega/**`, `src/lib/omega-navigation.ts`, `public/omega/**` and `omega.lock.json`. `npm run check:omega -- --omega /path/to/omega` (same run, writes nothing) must pass with omega checked out at the commit in `omega.lock.json`.

The Omega part of the menu is generated too (`src/lib/omega-navigation.ts`). Its groups, labels and order come from the omega repo's docs navigation (`docs/public-docs/site/nav/` there). Which lifecycle menu each Omega tab or group lands in (Build, Deploy, Products and setup) is set by the `TABS` and `SPLITS` tables in `scripts/omega/lib/nav.mjs` here. Change one of those and re-sync; never edit the generated file.

## CI

- `.github/workflows/unified-checks.yml`, on every pull request, two jobs:
  - Build, on a standard `ubuntu-latest` runner with a 4096 MB heap limit: `npm install`, navigation and Hub tests, `npm run test:api`, `npm run check:api-routes`, `npm run check:api-contract`, `npx astro build`, `npm run audit-links`, `node scripts/tools/internal-links.mjs`, and the built API method check. The API contract check covers every `/docs/api` endpoint plus the landing page; with a live backend it re-reads URLconf, query serializers, request serializers, auth permissions and handler status paths. The optional repository variables `DOCS_BUILD_HEAP_MB` and `DOCS_BUILD_RUNNER` override the heap and the runner; the first step fails fast when the heap does not fit the runner.
  - Omega: `npm run check:omega` against omega checked out at the commit in `omega.lock.json`, read with the `OMEGA_REPO_TOKEN` secret. Without the secret the job fails with "Omega check not run" on pull requests from this repository's branches; fork and Dependabot pull requests skip it with a notice.
- `.github/workflows/pr-checks.yml`, on pull requests to `main` or `dev`: link audit and the deleted-page redirect check.
- `.github/workflows/reference-refresh.yml`: daily, on Omega's `omega-dev-updated` dispatch, or by hand, it syncs the Omega pages and the API reference (Omega and platform) from one Omega commit, runs the checks, and opens or updates one pull request from `bot/reference-refresh`. Do not push to that branch; each run replaces it. Setup and secrets: README, "Reference refresh".
- `.github/workflows/changelog-sync.yml`: opens release-notes pull requests on a platform release dispatch.
- `.github/workflows/deploy.yml`: switched off in this repository (see rule 9). Until this guarded copy is on `main`, pushes to `main` run main's unguarded copy, so the owner should also disable the workflow in the repository settings. Do not change either.

When a check fails, read the job log: the build prints the MDX file and line, the link audit prints the file and the broken target, `nav-reachability` lists the unreachable pages, `internal-links` lists the missing targets and anchors with the pages that link to them, and `check:omega` names the generated files that differ.

## Pull requests

- Branch from `main` and open the pull request against `main`.
- Say what changed and why, which pages a reviewer should look at, and anything you could not confirm.
- Say that an agent wrote or edited the change.
- Keep generated Omega changes (sync output) in their own commits, apart from hand-written platform changes.
