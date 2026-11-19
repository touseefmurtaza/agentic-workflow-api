export type WorkflowRequest = {
  objective: string;
  customerTier: "starter" | "growth" | "enterprise";
  riskTolerance: "low" | "medium" | "high";
  tools: string[];
};

export type WorkflowStep = {
  id: string;
  title: string;
  tool: string;
  status: "queued" | "running" | "completed" | "needs-review";
  rationale: string;
};

export type PlannerSource = "claude" | "rules";

export type WorkflowPlan = {
  runId: string;
  objective: string;
  planner: PlannerSource;
  reviewRequired: boolean;
  estimatedMinutes: number;
  steps: WorkflowStep[];
  summary: string;
};

// What a planner (Claude or the rules) proposes, before policy is applied.
export type DraftStep = {
  title: string;
  tool: string;
  rationale: string;
  needsReview: boolean;
};

export type DraftPlan = {
  steps: DraftStep[];
  summary: string;
  estimatedMinutes: number;
};

export const APPROVAL_TOOL = "approval";

export function requiresHumanReview(request: WorkflowRequest) {
  return request.customerTier === "enterprise" || request.riskTolerance === "low";
}

// Turns a draft into the final plan. Rules that must always hold live here,
// in code, so a planner can't skip them:
// - every step uses a tool the caller actually provided
// - enterprise or low-risk-tolerance requests always end with a human approval step
// - steps the planner flagged as risky are marked needs-review
export function finalizePlan(
  request: WorkflowRequest,
  draft: DraftPlan,
  planner: PlannerSource
): WorkflowPlan {
  const allowed = new Set(request.tools);
  const unknown = draft.steps.filter((step) => !allowed.has(step.tool));
  if (unknown.length > 0) {
    throw new Error(`Planner used tools that weren't provided: ${unknown.map((s) => s.tool).join(", ")}`);
  }
  if (draft.steps.length === 0) {
    throw new Error("Planner returned no steps");
  }

  const steps: WorkflowStep[] = draft.steps.map((step, index) => ({
    id: `step-${index + 1}`,
    title: step.title,
    tool: step.tool,
    status: step.needsReview ? "needs-review" : index === 0 ? "running" : "queued",
    rationale: step.rationale
  }));

  const reviewRequired = requiresHumanReview(request);
  if (reviewRequired) {
    steps.push({
      id: `step-${steps.length + 1}`,
      title: "Human approval checkpoint",
      tool: APPROVAL_TOOL,
      status: "needs-review",
      rationale:
        request.customerTier === "enterprise"
          ? "Enterprise requests are always reviewed by a person before results go out."
          : "The caller asked for low risk tolerance, so a person reviews the output before it's used."
    });
  }

  return {
    runId: `run_${Date.now().toString(36)}`,
    objective: request.objective.trim(),
    planner,
    reviewRequired,
    estimatedMinutes: draft.estimatedMinutes,
    steps,
    summary: draft.summary
  };
}

// The original keyword-free fallback: one step per tool, in the order given.
// Used when no API key is configured or the Claude call fails.
export function draftWithRules(request: WorkflowRequest): DraftPlan {
  const objective = request.objective.trim();
  const steps = request.tools.map((tool) => ({
    title: `Use ${tool.replace(/[-_]/g, " ")}`,
    tool,
    rationale: `This step helps progress the objective: ${objective}.`,
    needsReview: false
  }));

  return {
    steps,
    summary: `Prepared ${steps.length} workflow steps for: ${objective}`,
    estimatedMinutes: 4 + steps.length * 3
  };
}
