import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node";
import { BatchSpanProcessor } from "@opentelemetry/sdk-trace-base";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { StrandsSpanExporter, StrandsSpanProcessor } from "@traceai/strands/native";

if (!process.env.FI_API_KEY || !process.env.FI_SECRET_KEY) {
  throw new Error("Set FI_API_KEY and FI_SECRET_KEY before starting the app");
}

export const strandsProcessor = new StrandsSpanProcessor(
  new BatchSpanProcessor(new StrandsSpanExporter(
    new OTLPTraceExporter({
      url: process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT
        ?? "https://api.futureagi.com/tracer/v1/traces",
      headers: {
        "x-api-key": process.env.FI_API_KEY,
        "x-secret-key": process.env.FI_SECRET_KEY,
      },
    }),
    { modelProvider: "openai" },
  )),
);
export const provider = new NodeTracerProvider({
  resource: resourceFromAttributes({
    "service.name": "strands-app",
    project_name: "strands-app",
    project_type: "observe",
  }),
  spanProcessors: [strandsProcessor],
});
provider.register();
