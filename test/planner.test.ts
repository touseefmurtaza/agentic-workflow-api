import assert from "node:assert/strict";
import { test } from "node:test";
import { createWorkflowPlan } from "../src/claude-planner.js";
import { APPROVAL_TOOL, draftWithRules, finalizePlan, type WorkflowRequest } from "../src/planner.js";

const base: WorkflowRequest = {
  objective: "Research competitors and draft an executive summary",
  customerTier: "growth",
  riskTolerance: "medium",
  tools: ["web-research", "summarizer", "email-draft"]
};

test("enterprise requests always end with a human approval step", () => {
  const plan = finalizePlan({ ...base, customerTier: "enterprise" }, draftWithRules(base), "rules");
  assert.equal(plan.reviewRequired, true);
  assert.equal(plan.steps.at(-1)?.tool, APPROVAL_TOOL);
  assert.equal(plan.steps.at(-1)?.status, "needs-review");
});

test("low risk tolerance also gets the approval step", () => {
  const plan = finalizePlan({ ...base, riskTolerance: "low" }, draftWithRules(base), "rules");
  assert.equal(plan.steps.at(-1)?.tool, APPROVAL_TOOL);
});

test("growth tier with medium risk gets no approval step", () => {
  const plan = finalizePlan(base, draftWithRules(base), "rules");
  assert.equal(plan.reviewRequired, false);
  assert.ok(plan.steps.every((step) => step.tool !== APPROVAL_TOOL));
});

test("approval is added even if the planner's draft didn't ask for it", () => {
  const draft = {
    steps: [{ title: "Look things up", tool: "web-research", rationale: "Need facts", needsReview: false }],
    summary: "One step",
    estimatedMinutes: 5
  };
  const plan = finalizePlan({ ...base, customerTier: "enterprise" }, draft, "claude");
  assert.equal(plan.steps.length, 2);
  assert.equal(plan.steps[1].tool, APPROVAL_TOOL);
});

test("a step using a tool the caller didn't provide is rejected", () => {
  const draft = {
    steps: [{ title: "Delete the database", tool: "shell", rationale: "Why not", needsReview: false }],
    summary: "Bad plan",
    estimatedMinutes: 1
  };
  assert.throws(() => finalizePlan(base, draft, "claude"), /weren't provided: shell/);
});

test("an empty draft is rejected", () => {
  assert.throws(() => finalizePlan(base, { steps: [], summary: "", estimatedMinutes: 1 }, "claude"), /no steps/);
});

test("steps the planner flags as risky are marked needs-review", () => {
  const draft = {
    steps: [
      { title: "Draft the email", tool: "summarizer", rationale: "Write it", needsReview: false },
      { title: "Send the email", tool: "email-draft", rationale: "Deliver it", needsReview: true }
    ],
    summary: "Draft then send",
    estimatedMinutes: 6
  };
  const plan = finalizePlan(base, draft, "claude");
  assert.equal(plan.steps[0].status, "running");
  assert.equal(plan.steps[1].status, "needs-review");
});

test("without an API key the rules planner is used and labelled as such", async () => {
  const saved = process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  try {
    const plan = await createWorkflowPlan(base);
    assert.equal(plan.planner, "rules");
    assert.equal(plan.steps.length, 3);
  } finally {
    if (saved !== undefined) process.env.ANTHROPIC_API_KEY = saved;
  }
});
