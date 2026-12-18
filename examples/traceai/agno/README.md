# Agno with traceai-agno

Runnable companion to the docs page `docs/integrations/traceai/agno`.

```bash
python -m pip install -r requirements.txt
export FI_API_KEY=... FI_SECRET_KEY=... OPENAI_API_KEY=...
python agent.py
```

`tests/` runs `agent.py` (the page's code block, checked to be identical) against a local
OpenAI-compatible stand-in and a local OTLP receiver. It makes no call to OpenAI or Future AGI.
