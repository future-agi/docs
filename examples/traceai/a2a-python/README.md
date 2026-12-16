# A2A Python with traceAI-a2a

Runnable companion to the docs page `docs/integrations/traceai/a2a-python`: an A2A server and an
A2A client in two processes, joined in one trace.

```bash
python -m pip install -r requirements.txt
export FI_API_KEY=... FI_SECRET_KEY=...
python server.py            # terminal 1
python client.py            # terminal 2
```

`tests/` runs `server.py` and `client.py` (the page's code blocks, checked to be identical) as two
processes against a local OTLP receiver. It makes no call to Future AGI.
