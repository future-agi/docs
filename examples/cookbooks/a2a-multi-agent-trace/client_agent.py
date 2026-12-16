"""Client agent: calls the remote agent over A2A inside its own span."""

import asyncio
import os
from uuid import uuid4

import httpx
from a2a.client import ClientConfig, create_client
from a2a.helpers import get_stream_response_text
from a2a.types import SendMessageRequest
from fi_instrumentation import register
from fi_instrumentation.fi_types import ProjectType
from traceai_a2a import A2AInstrumentor

provider = register(
    project_type=ProjectType.OBSERVE,
    project_name="a2a-multi-agent",
)
A2AInstrumentor().instrument(tracer_provider=provider)
tracer = provider.get_tracer("client_agent")


async def main() -> None:
    with tracer.start_as_current_span("client-agent.plan") as span:
        async with httpx.AsyncClient() as http:
            client = await create_client(
                os.environ.get("A2A_AGENT_URL", "http://127.0.0.1:9999"),
                client_config=ClientConfig(httpx_client=http, streaming=False),
            )
            try:
                request = SendMessageRequest(
                    message={
                        "message_id": str(uuid4()),
                        "role": 1,  # ROLE_USER
                        "parts": [{"text": "Summarize the latest release notes."}],
                    }
                )
                async for event in client.send_message(request):
                    print("Answer:", get_stream_response_text(event))
            finally:
                await client.close()
        print("Trace ID:", format(span.get_span_context().trace_id, "032x"))


try:
    asyncio.run(main())
finally:
    provider.force_flush()
