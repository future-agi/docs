# Strands Agents with traceai-strands and @traceai/strands

Runnable companion to the docs page `docs/integrations/traceai/strands`.

Python:

```bash
python -m pip install -r requirements.txt
export FI_API_KEY=... FI_SECRET_KEY=... OPENAI_API_KEY=...
python agent.py
```

TypeScript (Node.js 22 or later):

```bash
npm install
export FI_API_KEY=... FI_SECRET_KEY=... OPENAI_API_KEY=...
node app.mjs
```

`tests/` runs `agent.py` and `app.mjs` (the page's code blocks, checked to be identical) against a local
OpenAI-compatible stand-in and a local OTLP receiver. They make no call to OpenAI or Future AGI.
