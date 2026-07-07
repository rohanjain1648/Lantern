# Lantern — 3-minute demo script

Built for the Devpost submission's "~3-minute demo video" requirement. Everything below runs against the seeded demo org (**CodeBright**, `npm run seed`) and the offline fixture grants in `fixtures/grants.json` — no live Groq-billed search dependency, so it's reproducible on any machine with `.env` filled in.

## Pre-flight (do this before you hit record)

1. `docker compose up -d && npm run migrate && npm run seed` — fresh DB, one seeded nonprofit.
2. `npm run dev` — confirm the terminal prints `⚡ Lantern is running (Socket Mode)`.
3. In Slack, open the **Lantern** app. Do **one throwaway `/lantern scan`** and let it fully post to `#funding` — LLM output is non-deterministic, so you want to have already seen what today's run looks like before you're recording it. If a result seems off, just re-run; the dedupe key is per-grant-per-org so re-running is safe (it won't double-post what's already there — clear `#funding` and rerun `npm run seed` if you want a truly clean channel for the take).
4. Clear/create a fresh `#funding` channel for the actual take, or record in a channel where the throwaway run's messages are acceptable to leave.
5. Have the **App Home** tab and the **#funding** channel both open in separate tabs/windows so you can cut between them without navigating on camera.

**What you should see from the pre-flight run**, so you recognize it live:
- Strong matches (score ≥ 50, will post): **Youth STEM Access Grant 2026**, **Girls in Technology Scholarship & Program Fund**, likely **Digital Equity Community Fund**.
- Filtered out automatically (score < 50, will *not* post): **Metropolitan Arts Residency** (wrong geography/focus — NYC arts), and often **Environmental Justice Youth Corps Grant** (right geography, wrong focus area).

---

## 0:00–0:30 — Cold open on the problem

**Show:** empty/near-empty `#funding` channel, App Home with no pipeline yet (or the seed org's empty state).

**Say:**
> "CodeBright is a two-person nonprofit teaching free coding classes to rural and low-income kids across the Pacific Northwest. Like most small nonprofits, they qualify for grants worth hundreds of thousands of dollars a year — and they apply to a fraction of them, because finding grants, checking eligibility, and writing the first draft is ten to twenty hours a week of work they don't have staff for. That's Lantern's job now."

## 0:30–1:15 — Discover, score, and surface — live

**Do:** In the `#funding` channel, type `/lantern scan`.

**Say (while it runs):**
> "Lantern just searched in real time for freshly-opened grants matching CodeBright's mission and geography — that's the Real-Time Search API. It doesn't just dump results — it's already scored each one against CodeBright's actual profile."

**Show:** the strong-match posts landing in `#funding` — point at one card (e.g. **Youth STEM Access Grant 2026**): fit score, ✅ eligibility, deadline countdown, required documents, and the "why it fits" rationale line.

**Say:**
> "Fit score, eligibility, deadline, required docs — and notice what's *not* here: the Metropolitan Arts Residency grant and a couple of weak matches got scored too, but Lantern kept them out of the channel because they're not a real fit. That's the difference between a search bot and an agent that makes a judgment call."

## 1:15–2:15 — Grounded drafting + Q&A

**Do:** Click **Draft this** on the **Youth STEM Access Grant 2026** card.

**Say (while it drafts):**
> "Now it's writing a first-draft application — not from a template, but grounded in CodeBright's real data: their actual 2025 impact numbers, their real budget, their indirect cost rate. It's pulling all of that through an MCP server we built that exposes the org's own knowledge as tools."

**Show:** the draft lands in-thread. Scroll to the **Citations** block at the bottom — point out that specific numbers (students served, indirect cost rate) are each tied to a source (`get_impact_metrics`, `get_budget`), not invented.

**Say:**
> "Every number in here is cited back to something real — CodeBright's own impact report, their own budget. Now let's push on it."

**Do:** Open the Lantern **Assistant** panel and ask:
> `For the Youth STEM Access Grant application, can we tell them our indirect cost rate is 15%?`

**Show:** the agent checks the org's actual budget data and comes back with the real approved rate (12%) rather than agreeing to the higher number.

**Say:**
> "It didn't just go along with that — it checked the org's real, approved budget and corrected me. That's the guardrail: Lantern is instructed to never guess or fabricate a financial figure, and to say so plainly when it can verify the real one instead."

## 2:15–2:45 — Pipeline and deadlines

**Do:** Switch to the **Home** tab.

**Say:**
> "Every opportunity lives in a pipeline — Discovered, Reviewing, Drafting, Submitted — with deadlines front and center. This isn't a one-off chat, it's a system of record for the org's entire funding pipeline, and Lantern nudges the channel automatically as deadlines approach — no one has to remember to check."

## 2:45–3:00 — Impact close

**Say:**
> "For a nonprofit with no development staff, this is hours of work turned into minutes, and grants that would've been missed entirely now get found, scored, and drafted automatically — inside the tool they already use every day. This is Lantern, built for the Agent for Good track."

---

## Notes for whoever's editing

- The two grounded moments — **citations on the draft** and **the indirect-cost-rate correction** — are the technical proof points judges will remember. Don't cut those for time; cut the pipeline section shorter instead if you're over 3:00.
- If the LLM's live output during recording doesn't score exactly as described above (e.g. Digital Equity Community Fund lands just under threshold), that's fine — the narrative point ("strong matches surface, weak ones don't") holds either way. Don't re-record over score variance; call whichever grant scored highest by name instead.
- Have the architecture diagram (from the pitch artifact) ready as a cutaway slide for the "MCP server" and "Real-Time Search" beats if you want a visual anchor instead of pure screen-recording.
