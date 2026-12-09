import { provider } from "./tracing.mjs";
import { Agent } from "@strands-agents/sdk";
import { OpenAIModel } from "@strands-agents/sdk/models/openai";

try {
  const agent = new Agent({
    name: "assistant",
    model: new OpenAIModel({
      api: "chat",
      modelId: process.env.OPENAI_MODEL ?? "gpt-4o-mini",
    }),
    printer: false,
  });
  const result = await agent.invoke("Explain what an API is in one sentence.");
  console.log(result.lastMessage);
} finally {
  await provider.shutdown();
}
