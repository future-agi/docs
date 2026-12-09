import asyncio
import os

from agentscope.agent import Agent
from agentscope.credential import OpenAICredential
from agentscope.message import UserMsg
from agentscope.model import OpenAIChatModel
from agentscope.permission import PermissionBehavior, PermissionDecision
from agentscope.state import AgentState
from agentscope.tool import FunctionTool, Toolkit
from traceai_agentscope import TracingMiddleware, configure


def get_weather(city: str) -> str:
    """Get the current weather for a city.

    Args:
        city (`str`): The city name.
    """
    return f"It is 21 C and sunny in {city}."


async def main():
    # 1. Configure the adapter once, before the first reply. Metadata only by default.
    tracing = configure(project_name="my-chatbot")
    try:
        agent = Agent(
            name="weather-agent",
            system_prompt="You are a weather assistant. Always call get_weather before answering.",
            model=OpenAIChatModel(
                credential=OpenAICredential(
                    api_key=os.environ["OPENAI_API_KEY"],
                    base_url=os.environ.get("OPENAI_BASE_URL"),  # any OpenAI-compatible endpoint
                ),
                model=os.environ.get("OPENAI_MODEL", "gpt-4.1"),
            ),
            toolkit=Toolkit(
                tools=[
                    FunctionTool(
                        get_weather,
                        permission=PermissionDecision(behavior=PermissionBehavior.ALLOW, message="allowed"),
                    )
                ]
            ),
            # 2. The adapter's TracingMiddleware, instead of agentscope.middleware.TracingMiddleware.
            middlewares=[TracingMiddleware()],
            state=AgentState(session_id="support-chat-42"),
        )
        reply = await agent.reply(UserMsg(name="user", content="What is the weather in Paris?"))
        print(reply.get_text_content())
    finally:
        # 3. Lifecycle methods are synchronous; keep blocking work off the event loop.
        await asyncio.to_thread(tracing.shutdown, 5000)


asyncio.run(main())
