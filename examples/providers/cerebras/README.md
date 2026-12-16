# Cerebras guide checks

Checks for `src/pages/docs/integrations/providers/cerebras.mdx`. They need no Cerebras or Future AGI account:
provider replies come from in-process or loopback stand-ins and traces go to a receiver on `127.0.0.1`. The
`native-providers-a` workflow runs them in a network namespace that has only the loopback interface.

- `test_recipe.py` runs the guide's Python blocks and checks the span name, token usage, server timing, streaming,
  errors and hide settings that the guide describes.
- `typescript/run_page.mjs` runs the guide's JS/TS blocks and checks the exported `Cerebras Chat Completions` span.
