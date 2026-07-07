# 🏮 Lantern: Slack Agent for Good Track

**The autonomous grant-funding agent for small nonprofits — living in Slack.**

Built for the **Slack Agent Builder Challenge** — **Agent for Good** track.

---

## Table of Contents
1. [The Problem](#1-the-problem)
2. [The Solution](#2-the-solution)
3. [Innovation](#3-innovation)
4. [Features](#4-features)
5. [User Journey](#5-user-journey)
6. [System Architecture](#6-system-architecture)
7. [Workflow & Orchestration](#7-workflow--orchestration)
8. [Data Flow & State Management](#8-data-flow--state-management)
9. [Tech Stack](#9-tech-stack)
10. [AI Deep Dive — Groq](#10-ai-deep-dive--groq)
11. [Impact](#11-impact)
12. [Real-World Use Cases](#12-real-world-use-cases)
13. [Comparison](#13-comparison)
14. [Scalability](#14-scalability)
15. [Responsible AI and Ethics](#15-responsible-ai-and-ethics)
16. [Evaluation Criteria Alignment](#16-evaluation-criteria-alignment)
17. [Trade-offs](#17-trade-offs)
18. [Project Complexity Tiers](#18-project-complexity-tiers)
19. [Installation & Setup](#19-installation--setup)
20. [Why This Will Win](#20-why-this-will-win)
21. [Future Scope](#21-future-scope)
22. [FAQ](#22-faq)
23. [Lessons Learned](#23-lessons-learned)

---

## 1. The Problem
Small nonprofits leave real money on the table because nobody has time to find grants, check eligibility, track deadlines, and write the first draft. They often lack a dedicated development staff. This results in ten to twenty hours a week of missed opportunity or overworked founders trying to do it all. The grant application process is heavily fragmented, opaque, and hard to manage.

## 2. The Solution
**Lantern** runs the grant loop autonomously. It discovers freshly-opened funding in real time, scores it against the organization's own data, and drafts grounded, cited first-draft applications. Most importantly, it does all this proactively, right inside Slack — the tool these teams already use every day.

## 3. Innovation
Lantern is not just a search bot; it's an agent that makes a judgment call. 
- **Idempotent Discovery**: Opportunities are automatically deduped, so teams never see the same grant twice.
- **Anti-Hallucination Guardrails**: Every draft's factual claims carry a citation back to an MCP tool call (the organization's actual data).
- **Proactive Context**: It doesn't wait to be asked. It brings curated, high-fit opportunities directly to the team's `#funding` channel.

## 4. Features
- **Real-Time Discovery**: Monitors grant databases and platforms for newly opened funds.
- **Autonomous Fit-Scoring**: Evaluates each grant against the nonprofit's mission, location, and focus areas. Only strong matches are surfaced.
- **Grounded Drafting**: Generates first-draft applications using the organization's real impact metrics, budget data, and historical context via an MCP server.
- **Interactive Q&A**: Users can query the Slack Assistant panel about specific grant requirements or organizational data.
- **Deadline Tracking & Nudges**: Automatic reminders before submission deadlines.
- **Pipeline Dashboard**: A dedicated Slack App Home tab to manage Discovered, Reviewing, Drafting, and Submitted grants.

## 5. User Journey
1. **The Nudge**: The team receives a notification in the `#funding` channel about a high-fit grant.
2. **The Review**: They see the fit score, eligibility checklist, deadline countdown, and a rationale for why it's a good match.
3. **The Action**: A user clicks "Draft this" directly from the Slack message.
4. **The Draft**: Lantern generates a cited draft in a thread, drawing from real organizational data.
5. **The Refinement**: Users can ask Lantern questions (e.g., "What is our approved indirect cost rate?") to refine the draft.
6. **The Submission**: The team finalizes the draft and updates the pipeline status in the App Home tab.

## 6. System Architecture
Lantern is built on a robust, multi-tenant architecture:

```mermaid
flowchart TD
    Slack("Slack Interface<br>(Assistant, #funding, App Home, Slash Cmds)") <--> Lantern

    subgraph Lantern["Lantern Service (Bolt-TS)"]
        direction TB
        Orchestrator("Agent Orchestrator<br>(Groq Tool-Use Loop)")
        Scheduler("Discovery Scheduler<br>(Cron, Idempotent)")
        Guardrails("Guardrails & Audit Log")
    end

    subgraph Infrastructure["Tools & Data"]
        direction LR
        Search("Real-Time Search API")
        MCP("Org-Knowledge MCP Server")
        Groq("Groq Models<br>(llama-3.1, gpt-oss-120b)")
        DB[("PostgreSQL + pgvector")]
    end

    Orchestrator --> Infrastructure
    Scheduler --> Search
    Guardrails --> DB
```

## 7. Workflow & Orchestration
The agentic loop is completely orchestrated via `src/services/`:

```mermaid
flowchart LR
    Discover("Discover<br>(Search API)") --> Score("Score Fit<br>(Llama 3.1 8B)")
    Score --> Surface("Surface<br>(Slack Post)")
    Surface --> Draft("Draft<br>(GPT-OSS-120B + MCP)")
    Draft --> Track("Track<br>(App Home Pipeline)")
    Track --> Answer("Answer<br>(Slack Assistant Q&A)")
```

- `discovery.ts`: Scheduled runs find new opportunities (**Discover**).
- `scoring.ts`: Groq's fast model determines fit via a 0-100 score (**Score**).
- `pipeline.ts`: Strong matches are posted to Slack (**Surface** & **Track**).
- `drafting.ts`: Groq's large model generates a grounded draft upon user request (**Draft** & **Answer**).

## 8. Data Flow & State Management

```mermaid
sequenceDiagram
    participant Slack as Slack (User)
    participant Lantern as Lantern Agent
    participant MCP as MCP Server (Org Data)
    participant Groq as Groq (LLM)
    
    Slack->>Lantern: "Draft this application"
    Lantern->>Groq: Prompt to draft application
    Groq->>Lantern: Tool Call (get_budget, get_metrics)
    Lantern->>MCP: Execute tool queries
    MCP-->>Lantern: Return org data
    Lantern-->>Groq: Provide context
    Groq-->>Lantern: Grounded Draft
    Lantern->>Slack: Post draft with citations
```

- **Multi-tenant database**: Every table is scoped by `org_id` (tied to a Slack workspace).
- **State**: The Slack App Home serves as a read-model for the PostgreSQL database, showing the state of every pipeline item.
- **MCP Server**: Acts as the bridge between the LLM and the organization's internal knowledge base (past grants, impact metrics).

## 9. Tech Stack
- **Platform**: Slack (Bolt-TS for Node.js)
- **AI / LLM**: Groq — `openai/gpt-oss-120b` (drafting, multi-step tool use) + `llama-3.1-8b-instant` (fit-scoring triage)
- **Database**: PostgreSQL with `pgvector` for semantic search
- **Integration**: Model Context Protocol (MCP) for secure organizational knowledge access
- **Runtime**: Node.js 20+, Docker

## 10. AI Deep Dive — Groq
We run on **Groq**, split across two models chosen for what each step actually needs:
- **Triage & Scoring** (`llama-3.1-8b-instant`): no tool use required — pure JSON classification — so we use Groq's fastest, cheapest model to fit-score dozens of grants without meaningfully affecting per-org cost.
- **Grounded Generation** (`openai/gpt-oss-120b`): drafting and Q&A need multi-step tool calling (MCP + real-time search) and longer, higher-quality output, so the larger open-weight model handles those turns.
- **Cost Control**: routing the frequent, high-volume discovery/scoring loop to the cheap model — and reserving the larger model for on-demand drafts a human actually requested — keeps the always-on loop affordable for a nonprofit-scale deployment.

## 11. Impact
For a nonprofit with zero development staff, Lantern transforms 10-20 hours of manual work into a 15-minute review process. Grants that would have been missed entirely are now found, scored, and drafted automatically. This direct intervention leads to more funding, enabling these organizations to scale their real-world impact. 

## 12. Real-World Use Cases
- **CodeBright (Demo Org)**: A small nonprofit teaching free coding classes. Lantern automatically finds STEM and rural education grants, scores them, and drafts applications citing their 2025 impact numbers and 12% indirect cost rate.
- **Local Food Banks**: Can use Lantern to monitor emergency relief funds and immediately draft applications based on their current inventory and community reach.
- **Environmental Groups**: Tracking rolling state-level conservation grants that are often missed due to lack of staff capacity.

## 13. Comparison
| Feature | Traditional Search Tools | Lantern |
| :--- | :--- | :--- |
| **Discovery** | Manual keyword search | Autonomous, real-time |
| **Qualification** | Human reads every page | AI scores fit (0-100) automatically |
| **Drafting** | Start from blank page | 1-click grounded draft with citations |
| **Interface** | Separate dashboard/email | Lives natively in Slack |

## 14. Scalability
- **Multi-Tenant Design**: Built from day one to support multiple Slack workspaces securely. Data is rigidly scoped by `org_id`.
- **Stateless Agent Loop**: The orchestrator can scale horizontally.
- **Idempotency**: Cron jobs and discovery routines use deterministic hashing (`hash(source, externalId)`) so multiple instances don't cause duplicate Slack messages.

## 15. Responsible AI and Ethics
- **Human-in-the-Loop**: Lantern proposes, but humans decide. Nothing leaves Slack unreviewed.
- **Strict Guardrails**: Instructed never to guess financial figures. If asked to inflate numbers, it will check the real data and politely correct the user.
- **Transparency**: Every AI-generated draft includes a citation block tracing factual claims back to specific data sources.

## 16. Evaluation Criteria Alignment
- **Slack Integration**: Deeply integrates with Slack App Home, `#channels`, and the Assistant side-panel.
- **Innovation**: Uses a bespoke MCP server for RAG and autonomous fit-scoring.
- **Social Impact**: Directly targets the resource gap in the nonprofit sector, unlocking capital for good.

## 17. Trade-offs
- **Cost vs. Capability**: We optimized by routing high-volume triage to Groq's fastest, cheapest model (`llama-3.1-8b-instant`) and reserving the larger tool-calling model (`openai/gpt-oss-120b`) for on-demand drafts, instead of using one bloated model for every step.
- **Latency vs. Grounding**: Taking the time to query the MCP server and enforce citations adds a few seconds to draft generation, but the reduction in hallucination risk makes it entirely worth it.

## 18. Project Complexity Tiers
1. **Basic**: Keyword search and simple Slack notifications.
2. **Intermediate**: AI-based summarization of grants.
3. **Advanced (Lantern)**: Full autonomous loop, MCP integration, RAG-based drafting, anti-hallucination guardrails, and complete pipeline state management in Slack.

## 19. Installation & Setup

### Prerequisites
- Node.js 20+
- Docker (for Postgres + pgvector)
- A Slack app (Socket Mode)
- Groq API Key (<https://console.groq.com/keys>)

### Quick Start
```bash
npm install
cp .env.example .env        # fill in SLACK_*, GROQ_API_KEY
docker compose up -d        # Postgres + pgvector on localhost:5432
npm run migrate             # applies db/schema.sql
npm run seed                # seeds one demo nonprofit ("CodeBright") + its corpus
npm run dev                 # starts the Slack app (Socket Mode) + scheduler
```

### Running fully offline (Mock Mode)
Set `SEARCH_PROVIDER=mock` to use `fixtures/grants.json` instead of a live API for easy demos.

### Slack App Setup
1. Create an app at [api.slack.com/apps](https://api.slack.com/apps) → **From scratch**.
2. **Socket Mode**: enable it, generate an app-level token with `connections:write` → `SLACK_APP_TOKEN`.
3. **OAuth & Permissions** → bot token scopes: `chat:write`, `commands`, `app_mentions:read`, `assistant:write`, `channels:history`, `im:history`. Install to workspace → `SLACK_BOT_TOKEN`.
4. **App Home** & **Agents & AI Apps** → Enable both.
5. Create slash command `/lantern`.

## 20. Why This Will Win
Lantern solves a painful, high-stakes problem for an underserved market. It doesn't just use AI as a gimmick; it embeds a complex agentic loop (Search → Score → RAG → Draft) seamlessly into Slack, turning a chat app into a fully-fledged, autonomous development team. It perfectly embodies the "Agent for Good" track.

## 21. Future Scope
- **Direct Submission APIs**: Integrate with platforms like Grants.gov to submit directly from Slack.
- **Multi-Agent Collaboration**: Introduce specialized sub-agents (e.g., a Finance Agent, an Impact Agent) to collaboratively build complex federal proposals.
- **Grant Cycle Tracking**: Post-award reporting management directly within the App Home.

## 22. FAQ
**Q: Can it hallucinate our budget?**
A: No. We built a strict anti-hallucination boundary. It must cite an MCP tool call for financial claims.

**Q: Will it spam our channel?**
A: Only grants scoring above a strict threshold (e.g., 50/100) are posted. Duplicate discoveries are automatically ignored.

## 23. Lessons Learned
- **Context is King**: A generic LLM draft is useless for grants. Building the MCP server to expose real organizational data was the turning point for the project's utility.
- **Slack as an Interface**: Users don't want another dashboard. Bringing the workflow into Slack dramatically reduced the friction of reviewing opportunities.
- **Guardrails Matter**: It took significant prompt engineering and application-level checks to prevent the model from agreeing to inaccurate numbers (like inflating the indirect cost rate).
