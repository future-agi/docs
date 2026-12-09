import os

import uvicorn
from a2a.helpers import new_text_message
from a2a.server.agent_execution import AgentExecutor
from a2a.server.request_handlers import DefaultRequestHandler
from a2a.server.routes import create_agent_card_routes, create_jsonrpc_routes
from a2a.server.tasks import InMemoryTaskStore
from a2a.types import AgentCapabilities, AgentCard, AgentInterface, AgentSkill
from fi_instrumentation import register
from fi_instrumentation.fi_types import ProjectType
from starlette.applications import Starlette
from traceai_a2a import A2AInstrumentor, A2ATracingMiddleware

PORT = int(os.environ.get("A2A_PORT", "9999"))

provider = register(
    project_type=ProjectType.OBSERVE,
    project_name="agent-workflows",
)
# Route the A2A SDK's own spans to this provider, without making it the global one.
A2AInstrumentor().instrument(tracer_provider=provider)
tracer = provider.get_tracer("release-notes-agent")


class ReleaseNotesExecutor(AgentExecutor):
    async def execute(self, context, event_queue):
        # Your agent's own work. Instrument your model or framework here as usual.
        with tracer.start_as_current_span("summarize_release_notes"):
            words = len(context.get_user_input().split())
            reply = f"Received a {words}-word request. The release adds faster exports."
        await event_queue.enqueue_event(new_text_message(reply))

    async def cancel(self, context, event_queue):
        raise NotImplementedError("This agent does not support cancellation.")


card = AgentCard(
    name="Release notes agent",
    description="Summarizes release notes.",
    version="1.0.0",
    supported_interfaces=[
        AgentInterface(protocol_binding="JSONRPC", protocol_version="1.0", url=f"http://127.0.0.1:{PORT}/")
    ],
    capabilities=AgentCapabilities(streaming=False),
    default_input_modes=["text/plain"],
    default_output_modes=["text/plain"],
    skills=[
        AgentSkill(id="summarize", name="Summarize", description="Summarizes release notes.", tags=["summary"])
    ],
)
handler = DefaultRequestHandler(
    agent_executor=ReleaseNotesExecutor(),
    task_store=InMemoryTaskStore(),
    agent_card=card,
)
a2a_app = Starlette(routes=[*create_agent_card_routes(card), *create_jsonrpc_routes(handler, rpc_url="/")])
# Continue the caller's trace: extract the incoming context around the A2A application.
app = A2ATracingMiddleware(a2a_app, tracer_provider=provider)

if __name__ == "__main__":
    try:
        uvicorn.run(app, host="127.0.0.1", port=PORT)
    finally:
        provider.shutdown()
