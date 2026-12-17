import asyncio
import os
from uuid import uuid4

import httpx
from a2a.client import ClientConfig, create_client
from a2a.types import SendMessageRequest
from fi_instrumentation import register
from fi_instrumentation.fi_types import ProjectType
from traceai_a2a import A2AInstrumentor

# Configure tracing before creating clients.
provider = register(
    project_type=ProjectType.OBSERVE,
    project_name="agent-workflows",
)
instrumentor = A2AInstrumentor()
instrumentor.instrument(tracer_provider=provider)


async def main():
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
                print(event)
        finally:
            await client.close()


try:
    asyncio.run(main())
finally:
    instrumentor.uninstrument()
    provider.shutdown()
