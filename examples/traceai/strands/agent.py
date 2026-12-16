from fi_instrumentation import register
from fi_instrumentation.fi_types import ProjectType
from fi_instrumentation.otel import HTTPSpanExporter
from traceai_strands import StrandsSpanExporter

# Install one global provider before constructing an Agent.
provider = register(
    project_type=ProjectType.OBSERVE,
    project_name="my-strands-agent",
    set_global_tracer_provider=True,
    span_exporter=StrandsSpanExporter(HTTPSpanExporter()),
)

from strands import Agent, tool
from strands.models.openai import OpenAIModel


@tool
def weather(city: str) -> str:
    """Look up example weather data for a city (not a live weather service).

    Args:
        city: The city name.
    """
    return {"paris": "Sunny", "london": "Cloudy"}.get(city.lower(), "No example data")


try:
    agent = Agent(
        model=OpenAIModel(model_id="gpt-4o-mini"),
        tools=[weather],
        trace_attributes={"gen_ai.provider.name": "openai"},
        callback_handler=None,
    )
    print(agent("What is the weather in Paris?"))
finally:
    provider.force_flush()
    provider.shutdown()
