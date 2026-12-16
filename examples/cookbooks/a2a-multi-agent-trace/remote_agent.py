"""Remote agent: answers A2A messages and joins the caller's trace."""

import os

import uvicorn
from a2a.helpers import new_text_message
from a2a.server.agent_execution import AgentExecutor, RequestContext
from a2a.server.events import EventQueue
from a2a.server.request_handlers import DefaultRequestHandler
from a2a.server.routes import create_agent_card_routes, create_jsonrpc_routes
from a2a.server.tasks import InMemoryTaskStore
from a2a.types import AgentCapabilities, AgentCard, AgentInterface, AgentSkill
from a2a.utils.errors import UnsupportedOperationError
from fi_instrumentation import register
from fi_instrumentation.fi_types import ProjectType
from starlette.applications import Starlette
from traceai_a2a import A2ATracingMiddleware

PORT = int(os.environ.get("REMOTE_AGENT_PORT", "9999"))
URL = f"http://127.0.0.1:{PORT}"

provider = register(
    project_type=ProjectType.OBSERVE,
    project_name="a2a-multi-agent",
)
tracer = provider.get_tracer("remote_agent")


def stub_model(question: str) -> str:
    # Replace with your model call and its traceAI instrumentor.
    return f"Summary of a {len(question.split())}-word request."


class SummaryAgent(AgentExecutor):
    async def execute(self, context: RequestContext, event_queue: EventQueue) -> None:
        with tracer.start_as_current_span("remote-agent.answer"):
            answer = stub_model(context.get_user_input())
        await event_queue.enqueue_event(
            new_text_message(answer, context_id=context.context_id)
        )

    async def cancel(self, context: RequestContext, event_queue: EventQueue) -> None:
        raise UnsupportedOperationError()


card = AgentCard(
    name="Summary agent",
    description="Summarizes the text it receives.",
    version="1.0.0",
    supported_interfaces=[
        AgentInterface(url=URL, protocol_binding="JSONRPC", protocol_version="1.0")
    ],
    capabilities=AgentCapabilities(streaming=False),
    default_input_modes=["text/plain"],
    default_output_modes=["text/plain"],
    skills=[
        AgentSkill(
            id="summarize",
            name="Summarize",
            description="Summarizes text.",
            tags=["summary"],
        )
    ],
)
handler = DefaultRequestHandler(
    agent_executor=SummaryAgent(),
    task_store=InMemoryTaskStore(),
    agent_card=card,
)
a2a_app = Starlette(
    routes=[*create_agent_card_routes(card), *create_jsonrpc_routes(handler, rpc_url="/")]
)
app = A2ATracingMiddleware(a2a_app, tracer_provider=provider)

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=PORT)
