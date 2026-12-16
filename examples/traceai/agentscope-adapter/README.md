# AgentScope with traceAI-agentscope

Runnable companion to the "Use the traceAI-agentscope adapter" section of the docs page
`docs/integrations/frameworks/agentscope`. The hand-wired exporter on the same page lives in
`examples/frameworks/agentscope`.

```bash
python -m pip install -r requirements.txt
export FI_API_KEY=... FI_SECRET_KEY=... OPENAI_API_KEY=...
python quickstart_adapter.py
```

`tests/` runs `quickstart_adapter.py` (the page's code block, checked to be identical) against a
local OpenAI-compatible stand-in and a local OTLP receiver. It makes no call to OpenAI or Future AGI.
