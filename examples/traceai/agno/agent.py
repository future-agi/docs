import os

from agno.agent import Agent
from agno.models.openai import OpenAIChat
from openinference.instrumentation import TraceConfig
from traceai_agno import configure_agno_tracing


def weather(city: str) -> str:
    """Look up example weather data for a city (not a live weather service)."""
    return {"paris": "Sunny", "london": "Cloudy"}.get(city.lower(), "No example data")


# Configure tracing once, before running agents.
tracing = configure_agno_tracing(
    otlp_endpoint=os.getenv("FI_BASE_URL", "https://api.futureagi.com").rstrip("/")
    + "/tracer/v1/traces",
    otlp_headers={
        "X-Api-Key": os.environ["FI_API_KEY"],
        "X-Secret-Key": os.environ["FI_SECRET_KEY"],
    },
    project_name="agno-agent",
    config=TraceConfig(hide_inputs=True, hide_outputs=True),
)

try:
    agent = Agent(
        name="Weather assistant",
        model=OpenAIChat(id="gpt-4o-mini"),
        tools=[weather],
        instructions=["Use the weather tool to answer weather questions."],
        telemetry=False,
    )
    print(agent.run("What is the weather in Paris?").content)
    tracing.tracer_provider.force_flush()
finally:
    tracing.uninstrument()
