# Contributing to the Future AGI docs

This repository is the unified documentation site for the Future AGI platform and for Omega, the open-source TypeScript framework for agents that work together. This guide covers setup, where your change goes, and how to get it merged. No web development experience is needed for a content change.

Read these once before your first change:

- [STYLE-GUIDE.md](./STYLE-GUIDE.md): how we write, page types, the checklist every page passes.
- [WRITING_DOCS.md](./WRITING_DOCS.md): frontmatter, components, navigation, images, API pages, common build errors.
- [AGENTS.md](./AGENTS.md): if you work with a coding agent, it reads this file; the rules apply to people too.

## Setup

You need [Node.js](https://nodejs.org/) 22 (what CI uses) and npm. The Omega sync and check use Node.js 21+ APIs, so older versions fail there.

```bash
git clone https://github.com/future-agi/unified-docs.git
cd unified-docs
npm install
npm run dev
```

Open http://localhost:4321. Edits to `.mdx` files reload in the browser.

## Where your change goes

The site is organized by the agent lifecycle: **Home, Build, Test, Deploy, Monitor**, and **Products and setup**. Each menu has tabs, and each tab has sidebar groups. The [README](./README.md#how-the-site-is-organized) has the full map of which product lives in which menu.

| You are changing... | Edit... |
|---|---|
| A Future AGI platform page (evaluation, simulation, observe, protect, ...) | `src/pages/docs/<product>/...mdx` in this repo |
| An Omega page (anything under `/docs/omega/`) | The [omega repo](https://github.com/future-agi/omega), then sync it here (see [Omega pages](#omega-pages)) |
| Where a page appears in the menus or sidebar | `src/lib/navigation.ts` |
| An API reference page | `src/pages/docs/api/` (its `<ApiPlayground method>` sets every method badge for it) and its sidebar entry in `src/lib/navigation.ts` (API tab) |
| A URL that moved | `src/lib/redirects.ts` |

The file path is the URL: `src/pages/docs/evaluation/overview.mdx` is served at `/docs/evaluation/overview`, and an `index.mdx` is served at its directory's URL.

## Workflow

1. Branch from `main`: `git checkout -b docs/<short-description>`.
2. Make the change and preview it with `npm run dev`.
3. Run the checks:

   ```bash
   node scripts/tools/nav-reachability.mjs  # every page is reachable from the navigation
   npx astro build                          # the whole site must build
   npm run audit-links                      # no broken links in the navigation or in pages
   node scripts/tools/internal-links.mjs    # every link and #anchor in the built site resolves
   ```

   The build runs at Node's default heap: about 1.2 GB of live heap, a 2 to 3 GB footprint, and about 55 seconds for the whole site. If you changed anything Omega-related, also run `npm run check:omega -- --omega /path/to/omega`, with omega checked out at the commit in `omega.lock.json`.
4. Push and open a pull request against `main`. Say what changed, why, and which pages to look at. If you could not confirm a technical detail, say so.
5. A maintainer reviews. CI (below) must be green.

`dev` came over with the history of future-agi/docs; the unified site does not use it yet.

## Add a page

```bash
npm run new-doc docs/evaluation/my-eval "My Custom Eval"
```

The scaffold creates `src/pages/docs/evaluation/my-eval.mdx` and inserts a navigation entry next to its siblings (or prints the line for you to add). Then:

1. Set `title` and a `description` of 120 to 160 characters.
2. Write the content, starting at `##`. Pick the page type (overview, concept or feature) from [STYLE-GUIDE.md](./STYLE-GUIDE.md) and follow its structure.
3. Components (`<Note>`, `<Steps>`, `<Tabs>`, `<CardGroup>`, ...) need no imports, and pages need no `layout:` line: the build injects both.
4. In `src/lib/navigation.ts`, check the entry is in the right sidebar group of `tabNavigation`. The product menu picks up whole groups by name, so the group decides which menu and tab the page appears in. A page missing from the navigation still renders at its URL, but has no sidebar entry and no previous/next links.

To add a page by hand instead, create the `.mdx` file and add `{ title: 'My Page', href: '/docs/section/my-page' }` to the right group in `tabNavigation`. A new sidebar group also needs a place in the product menu (`lifecycleMenu` in the same file); until it has one, it shows under **Platform setup > More** and the build prints a warning. [WRITING_DOCS.md](./WRITING_DOCS.md#navigation) explains the navigation types and nesting.

## Move, rename or delete a page

Existing URLs must keep working. When a page moves or goes away, add an entry for its old URL to `src/lib/redirects.ts`, and update links that pointed at it (`npm run audit-links` finds them). CI fails a pull request that deletes a page without a redirect.

## Omega pages

The Omega docs are written and tested in the omega repo. This repository holds a generated copy, pinned to one omega commit in `omega.lock.json`. `npm run sync:omega` writes `src/pages/docs/omega/**`, `src/lib/omega-navigation.ts`, `public/omega/**` and `omega.lock.json`. **Do not edit those files here**: the next sync overwrites them, and `npm run check:omega` fails on any hand edit.

To change an Omega page:

1. Edit it in the omega repo, following that repo's docs rules (`docs/public-docs/AGENTS.md`, `docs/public-docs/contributing/writing-docs.md`), and merge it there.
2. Check out the omega commit to publish. Use a clean checkout: a dirty one only warns, records `"dirty": true` in `omega.lock.json`, and then fails `check:omega`.
3. In this repo, run `npm run sync:omega -- --omega /path/to/omega` (or `OMEGA_REPO=/path/to/omega npm run sync:omega`).
4. If the sync removed or moved pages under `src/pages/docs/omega/`, add a redirect for each old URL in `src/lib/redirects.ts`, or `pr-checks.yml` fails the pull request.
5. Commit everything the sync wrote, including `omega.lock.json`, in one pull request, in commits of their own (apart from hand-written changes).

To check without writing, run `npm run check:omega -- --omega /path/to/omega` (or with `OMEGA_REPO` set), with omega checked out at the commit in `omega.lock.json`. Without `--omega` or `OMEGA_REPO` it stops with "no Omega checkout".

Links from platform pages to Omega pages use the site path, for example `/docs/omega/get-started/quickstart`, never a link to the Markdown file in the omega repo.

## Images

Put images in `public/images/docs/<section>/` and reference them from the site root: `![Evaluation results table](/images/docs/evaluation/results.png)`. Relative paths such as `./images/foo.png` do not resolve. Use descriptive file names and alt text, and compress screenshots before committing.

## CI

| Workflow | Runs on | Checks |
|---|---|---|
| `unified-checks.yml` | Every pull request | Build job: `npm install`, `node scripts/tools/nav-reachability.mjs`, `npx astro build`, `npm run audit-links`, `node scripts/tools/internal-links.mjs`. Omega job: `npm run check:omega` against omega at the commit in `omega.lock.json` |
| `pr-checks.yml` | Pull requests to `main` or `dev` | Link audit; every deleted page has a redirect |

The build job runs on a standard `ubuntu-latest` runner with a 4096 MB heap limit. The optional repository variables `DOCS_BUILD_HEAP_MB` and `DOCS_BUILD_RUNNER` override the heap and the runner; the job's first step fails fast when the heap does not fit the runner's RAM.

`check:omega` needs the omega repository at the commit in `omega.lock.json`. It is private, so CI reads it with the `OMEGA_REPO_TOKEN` repository secret (read-only Contents access to `future-agi/omega`). Until an admin adds that secret, the Omega job fails with "Omega check not run" on pull requests from this repository's branches. Pull requests from forks and Dependabot never see secrets: for them the job skips with a notice, and a maintainer runs `npm run check:omega -- --omega /path/to/omega` locally.

This repository does not deploy. The inherited `deploy.yml`, which publishes docs.futureagi.com from `future-agi/docs`, is switched off in this branch until the owner decides how the unified site ships. Until that copy is on `main`, the owner should also keep the workflow disabled in the repository settings, because main's copy has no guard.

## Troubleshooting

| Problem | Fix |
|---|---|
| Build fails with `Unexpected character '#'` | Add a blank line between the closing `---` of the frontmatter and the first line of content. |
| Build fails with `Unexpected character '<'` | A `<` or `<=` in prose is read as JSX. Wrap it in backticks: `` `<= 100` ``. |
| A `---` line in the content breaks the page | It is read as frontmatter. Use `***` or `<hr />` for a rule. |
| Page renders but is not in the sidebar | Add it to `src/lib/navigation.ts`. |
| Link audit reports a broken link | Fix the target, or add a redirect if the page moved. Links need a leading `/`. |
| `check:omega` fails | A generated Omega file differs from a fresh sync of the pinned commit; the check lists which. Undo hand edits to generated files, or re-run `npm run sync:omega -- --omega /path/to/omega` against the commit in `omega.lock.json`. |
| `check:omega` says "no Omega checkout" | Pass the checkout: `npm run check:omega -- --omega /path/to/omega`, or set `OMEGA_REPO`. |
| `nav-reachability` lists an unreachable page | Add the page to its sidebar group in `src/lib/navigation.ts`, or, if it is hidden on purpose, add it with a reason to `scripts/tools/nav-hidden.json`. |
| Build dies with `JavaScript heap out of memory` | The full site normally peaks near 1.2 GB of heap. Check that `astro.config.mjs` still has `mdx({ optimize: true })`: without it the build needs about 8 GB. Do not raise the heap to hide it; CI builds with a 4096 MB limit and fails the same way. |
| Strange build errors after switching branches | `rm -rf .astro node_modules/.astro` and build again. |

## Getting help

Open an issue with the page URL, what you expected, and what the page says. For a question about your pull request, comment on it.
