# Native Together guide checks

Checks for the "Trace the native Together client" section of
`src/pages/docs/integrations/traceai/togetherai.mdx`. They need no Together AI or Future AGI account: provider
replies are generated in-process and traces go to a receiver on `127.0.0.1`. The `native-providers-a` workflow runs
them in a network namespace that has only the loopback interface.

`test_recipe.py` runs the section's install line and Python block and checks the span names, kinds, token usage,
stream lifecycle, errors and hide settings that the section describes. The OpenAI-client route on the same page is
checked separately in `examples/providers/together-openai/`.
