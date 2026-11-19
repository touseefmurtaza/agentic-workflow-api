import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import {
  draftWithRules,
  finalizePlan,
  requiresHumanReview,
  type DraftPlan,
  type WorkflowPlan,
  type WorkflowRequest
} from "./planner.js";

const MODEL = "claude-opus-5-5";

const SYSTEM_PROMPT = `You plan multi-step workflows for an AI agent platform.

You'll get an objective and the list of tools the agent is allowed to use. Produce the shortest plan that gets the objective done well.

- Only use tools from the list. You don't have to use all of them, and you can use one more than once if the objective needs it.
- Order the steps so each one has what it needs from earlier steps.
- Give each step a short, specific title (what it does for this objective, not just the tool name) and a one-sentence rationale.
- Set needsReview to true for any step whose output leaves the system or is hard to undo, like sending a message, publishing, or changing customer data. Leave it false for research, drafting, and analysis.
- Don't add a final approval step yourself; the platform adds one when its policy requires it.
- estimatedMinutes is your best guess for the whole run, as a whole number.
- summary is one or two sentences a person could read to understand the plan.`;

let client: Anthropic | null = null;

export function hasApiKey() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export async function draftWithClaude(request: WorkflowRequest): Promise<DraftPlan> {
  // Built per request so the schema only allows the tools this caller provided.
  const PlanSchema = z.object({
    steps: z
      .array(
        z.object({
          title: z.string(),
          tool: z.enum(request.tools as [string, ...string[]]),
          rationale: z.string(),
          needsReview: z.boolean()
        })
      )
      .min(1),
    summary: z.string(),
    estimatedMinutes: z.number().int().min(1)
  });

  client ??= new Anthropic();
  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: zodOutputFormat(PlanSchema) },
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: [
          `Objective: ${request.objective.trim()}`,
          `Customer tier: ${request.customerTier}`,
          `Risk tolerance: ${request.riskTolerance}`,
          `Human approval at the end: ${requiresHumanReview(request) ? "yes, added by the platform" : "no"}`,
          `Available tools: ${request.tools.join(", ")}`
        ].join("\n")
      }
    ]
  });

  if (response.stop_reason === "refusal" || !response.parsed_output) {
    throw new Error(`Claude returned no plan (stop_reason: ${response.stop_reason})`);
  }
  return response.parsed_output;
}

type Logger = { error: (obj: unknown, msg: string) => void };

// Plans with Claude when an API key is set; otherwise, or if the call fails,
// falls back to the rules. Either way the same policy is applied, and the
// response's `planner` field says which one produced the plan.
export async function createWorkflowPlan(request: WorkflowRequest, log?: Logger): Promise<WorkflowPlan> {
  if (hasApiKey()) {
    try {
      return finalizePlan(request, await draftWithClaude(request), "claude");
    } catch (error) {
      log?.error({ err: error }, "Claude planning failed, using rules instead");
    }
  }
  return finalizePlan(request, draftWithRules(request), "rules");
}
