import cors from "@fastify/cors";
import Fastify from "fastify";
import { z } from "zod";
import { createWorkflowPlan } from "./claude-planner.js";

const DEFAULT_TOOLS = ["research", "draft", "review"];

const workflowSchema = z.object({
  objective: z.string().min(8),
  customerTier: z.enum(["starter", "growth", "enterprise"]).default("growth"),
  riskTolerance: z.enum(["low", "medium", "high"]).default("medium"),
  tools: z
    .array(z.string().min(2))
    .max(20)
    .default(DEFAULT_TOOLS)
    // An empty list means "use the defaults", as it always has.
    .transform((tools) => (tools.length > 0 ? [...new Set(tools)] : DEFAULT_TOOLS))
});

const app = Fastify({ logger: true });

await app.register(cors, { origin: true });

app.get("/health", async () => ({
  ok: true,
  service: "agentic-workflow-api",
  timestamp: new Date().toISOString()
}));

app.post("/workflows/run", async (request, reply) => {
  const parsed = workflowSchema.safeParse(request.body);

  if (!parsed.success) {
    return reply.code(400).send({
      error: "Invalid workflow request",
      issues: z.flattenError(parsed.error)
    });
  }

  const plan = await createWorkflowPlan(parsed.data, request.log);
  return reply.code(201).send(plan);
});

const port = Number(process.env.PORT ?? 4000);
app.listen({ port, host: "0.0.0.0" }).catch((error) => {
  app.log.error(error);
  process.exit(1);
});
