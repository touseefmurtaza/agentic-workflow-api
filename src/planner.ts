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

export type WorkflowPlan = {
  runId: string;
  objective: string;
  reviewRequired: boolean;
  estimatedMinutes: number;
  steps: WorkflowStep[];
  summary: string;
};

export function createWorkflowPlan(request: WorkflowRequest): WorkflowPlan {
  const normalizedObjective = request.objective.trim();
  const chosenTools = request.tools.length > 0 ? request.tools : ["research", "draft", "review"];
  const steps = chosenTools.map((tool, index) => buildStep(tool, index, normalizedObjective));
  const reviewRequired = request.customerTier === "enterprise" || request.riskTolerance === "low";

  if (reviewRequired) {
    steps.push({
      id: `step-${steps.length + 1}`,
      title: "Human approval checkpoint",
      tool: "approval",
      status: "needs-review",
      rationale: "The request is high-impact or low-risk-tolerance, so final output should be reviewed."
    });
  }

  return {
    runId: `run_${Date.now().toString(36)}`,
    objective: normalizedObjective,
    reviewRequired,
    estimatedMinutes: 4 + steps.length * 3,
    steps,
    summary: `Prepared ${steps.length} workflow steps for: ${normalizedObjective}`
  };
}

function buildStep(tool: string, index: number, objective: string): WorkflowStep {
  const label = tool.replace(/[-_]/g, " ");
  return {
    id: `step-${index + 1}`,
    title: `Use ${label}`,
    tool,
    status: index === 0 ? "running" : "queued",
    rationale: `This step helps progress the objective: ${objective}.`
  };
}
