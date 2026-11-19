# Agentic Workflow API

Node.js API prototype for planning AI agent workflows. You send it an objective, a customer tier, a risk tolerance, and the tools the agent is allowed to use. Claude works out which tools to use, in what order, and why, and the API returns that as a structured plan with review checkpoints.

## How it works

- **Claude plans** (`src/claude-planner.ts`). It answers in a fixed JSON schema built for each request, so the `tool` field can only be one of the tools the caller sent. Claude can't invent a tool.
- **Policy lives in code** (`src/planner.ts`). Once Claude replies, `finalizePlan` checks every tool again and rejects an empty plan. If the request is enterprise-tier or low risk tolerance, it always appends a human approval step. These rules are in code, not the prompt, so the model can't talk its way around them.
- **Claude can flag risky steps.** Steps whose output leaves the system or is hard to undo, like sending an email, come back as `needs-review`.
- **The fallback is labelled.** Without an API key, or if the Claude call fails, the original rules-based planner runs instead. Every response has a `planner` field (`"claude"` or `"rules"`) so you always know which one you got.

## Stack

- Node.js, TypeScript
- Fastify 5
- Anthropic TypeScript SDK with structured outputs (Zod)
- Zod for request validation

## Run locally

**You need an Anthropic API key for Claude planning.** Get one at [platform.claude.com](https://platform.claude.com). Without it the server still runs, but every plan comes from the rules and says `"planner": "rules"`.

```bash
npm install
export ANTHROPIC_API_KEY=sk-ant-...
npm run dev
```

The API runs on `http://localhost:4000`.

## Endpoints

### Health

```bash
curl http://localhost:4000/health
```

### Create a workflow plan

```bash
curl -X POST http://localhost:4000/workflows/run \
  -H "Content-Type: application/json" \
  -d '{
    "objective": "Research competitors and draft an executive summary",
    "customerTier": "enterprise",
    "riskTolerance": "low",
    "tools": ["web-research", "summarizer", "email-draft"]
  }'
```

An empty `tools` list uses the defaults: `research`, `draft`, `review`.

## Tests

```bash
npm test
```

The tests cover the policy rules: the approval step, unknown tools being rejected, and the labelled fallback. They don't call the API.

## Next steps

- Execute plans, not just produce them: run each step through Claude tool use and stop at `needs-review` steps until a person approves
- Persist workflow runs in Postgres
- Stream step updates over Server-Sent Events
- Add API keys and audit logs
