# Agentic Workflow API

Node.js API prototype for planning AI agent workflows. It accepts a business objective, customer tier, risk tolerance, and available tools, then returns a structured execution plan with review checkpoints.

## Stack

- Node.js
- Fastify
- TypeScript
- Zod validation

## Run locally

```bash
npm install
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

## Why this exists

This project demonstrates practical backend patterns for AI products:

- validated inputs
- structured agent plans
- review gates for enterprise workflows
- predictable local behavior before adding paid model calls

## Next steps

- Add OpenAI tool-calling for dynamic planning
- Persist workflow runs in Postgres
- Stream step updates over Server-Sent Events
- Add API keys and audit logs
