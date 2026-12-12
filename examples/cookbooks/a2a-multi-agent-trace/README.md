# A2A multi-agent trace

The two agents from the [A2A Multi-Agent Tracing](https://docs.futureagi.com/docs/cookbook/quickstart/a2a-multi-agent-trace) cookbook.

- `remote_agent.py` serves an A2A agent on `127.0.0.1:9999` and continues incoming trace context with `A2ATracingMiddleware`.
- `client_agent.py` calls it with the instrumented A2A client and prints the answer and the shared trace ID.
- `tests/` runs both files as separate processes against a recording OTLP/HTTP receiver on loopback, with a stub model and synthetic credentials, and checks that the client span and the remote agent's spans share one trace.

```bash
pip install -r requirements.txt
python -I -m unittest discover -s tests -t tests -v
```

The pull-request workflow `.github/workflows/cookbook-a2a-multi-agent-trace.yml` runs the tests with loopback networking only.
