# ClubPilot Campus – AI agents for campus opportunities and student clubs

**Problem.** A campus is full of clubs, events, people and know-how, but students rarely use them well:
- **Resources don't match people.** An accounting student who wants investment experience and can take photos does not know that the Finance & Investment Society hires researchers, a valuation competition closes in 16 days, and the Sports Club badly needs a photographer this Saturday.
- **Collaboration is expensive.** Clubs that need cameras, sponsors or an MC don't know which other club already has them.
- **Club knowledge is lost every year.** Each new committee re-learns how to find sponsors, vendors and venues.

**ClubPilot Campus** is a campus opportunity and club resource platform run by two AI agents:

| Agent | What it does |
|---|---|
| **Campus Concierge** (student + club side) | One chat box over the whole campus graph. 12 tools: match opportunities, search events, club wiki, compare clubs, find talent, match resources between clubs, read demand signals, ask club memory, build a CV, list deadlines, extract an event from a poster, compile a handover pack. Every result says *why* it was chosen. |
| **Event Planner** (club side) | From one sentence to a checked event plan: deadlines worked back from the rules, venue, budget, compliance, tasks for each committee member, registration, 12 kinds of documents and receipt checks. 13 tools. Nothing is submitted until the organiser approves. |

## What students and clubs can do

The platform is a working product, not only a chat demo. Everything below writes to the data and shows up for the other side:

| Student | Club organiser |
|---|---|
| Create a profile (skills with levels, goals, interests, availability, opt-in for short gigs) and edit it at any time | Edit the club page: intro, weekly hours, fee, recruitment window, open roles |
| Follow clubs: their events rank higher, with a "club you follow" reason | Applicant table with an explainable **fit score** per role → interview / offer / reject, each step notifies the student |
| Apply to club roles, sign up for opportunities, register for events, add them to a calendar (.ics) | Invite people from the talent network; see invites sent and their replies |
| **Inbox**: invites (accept → recorded as experience), application updates, new events from followed clubs, 3-day reminders | Offer and request resources, propose collaborations to other clubs |
| "Find teammates" on a competition → a team project with suggested people per role | Respond to a wish cluster → proposed event, the students who asked are notified |
| Upload event photos (after the event), review, ask questions, share interview experience | Draft an **event report** from the event's numbers → save to club memory → used by search and the handover pack |
| "Me too" on the wish board; accept an offer or withdraw an application | Dashboard: members, fill rate, ratings, application funnel and demand, as charts |

**Interface.** A consumer-style campus app rather than an admin console: top navigation for students, organiser tools tucked into a "For clubs" menu, image-led event, club and opportunity cards with generated cover art, a welcoming home feed, a notification bell, **Ctrl/⌘ K** search across pages, clubs, events, opportunities and projects, and an **Ask AI** panel that keeps the concierge one click away on every page. All icons are inline SVG drawn for this project; no web fonts or icon libraries are loaded.

**Languages.** English, Chinese (中文), Malay (Bahasa Melayu) and Russian (Русский). On first visit the app picks the first of these in the browser's language list (otherwise English); the choice in the avatar menu is remembered. The interface and the fictional demo content are fully translated. The demo data itself stays in English (it is what matching and search run on), and the translations in `public/content-zh.js` and `public/lang-ms.js` / `lang-ru.js` are keyed by the English text, so only what is shown changes. Limits: the rule-based concierge and the poster/request parsers understand English and Chinese; Malay and Russian questions need an LLM key, and then the concierge replies in the interface language. Planning documents are generated in English or Chinese.

## Five layers

| Layer | Student side | Club side |
|---|---|---|
| 🔭 **Discover** | Personal matches across events, opportunities, club roles and project slots, with reasons · campus calendar with categories, "this weekend", "friends interested", free · opportunity square (competitions, company visits, ambassadors, crews, research) | Publish events; extract them from posters |
| 💬 **Exchange** | Club wiki: what the club does, hours per week, fee, peak season · anonymous member reviews (rating + workload) · Q&A answered from the club archive · interview experience · side-by-side club comparison · **club space**: announcements feed (public or members-only), member list with ranks, join or leave in one click | Answer questions; recruitment pages · **announcements** by the president and members they allow (pin, notify members and followers) · **create a club** (the founder becomes president) |
| 🔗 **Connect** | Wish board ("I wish there was…") · teams and cross-major projects with suggested teammates | **Talent network**: find photographers, MCs, designers who opted in, ranked by skill, past work, rating and availability · **resource network**: club needs ↔ other clubs' offers, with two-way swaps · cross-club collaboration requests |
| 🧰 **Organise** | Registration, reminders (.ics), application tracker | **AI event planner** · recruitment pipeline · analytics (fill rate, ratings, interest) · respond to demand clusters |
| 🧠 **Remember** | Personal experience record → CV / master's-application bullets (fact-checked) | **Club memory**: BM25 search over past reports, sponsor notes, vendors and lessons, with citations · one-click **handover pack** for the next committee |

**Information comes from four sources**, each labelled on the event page: official listings, public club channels (with permission), student posts, and AI extraction from posters (the original text and link are kept, duplicates are flagged).

## Design principles

1. **The LLM plans and writes; code decides.** Dates, money, compliance verdicts, match scores and rankings are computed by deterministic engines. The model chooses tools and phrases the answer.
2. **Every answer is grounded and explained.** Concierge cards always come from tool results, never from model memory; each recommendation lists its reasons (goal, skill, programme, friends, deadline, availability).
3. **Works with or without an LLM.** With an OpenAI-compatible model configured, the model drives tool calling. Without one, or if it fails, a rule-based router and planner run the same tools, so the demo never breaks.
4. **Guardrails.** If the model answers without the tool the question needs, that tool runs anyway (`guardrail` in the trace). Model-supplied values are validated. AI-written documents and CVs are rejected if they contain amounts, dates or numbers that are not in the record.
5. **Humans stay in control.** Plans wait for approval; invites and collaboration proposals are drafts the user sends; public posts are checked for personal data.
6. **Full trace.** Every tool call shows who made it (`llm`, `planner`, `guardrail`), its arguments and its duration.

## 5-minute demo path

1. **Discover** → click *"I'm an accounting student who wants investment research experience…"*. The concierge returns the valuation competition, the FIS research role, a research assistant post and photographer crews, each with reasons, plus the tool trace. The **Ask AI** button opens the same concierge beside any page.
2. Ask *"Compare FIS, Business Case Club and PhotoSoc"* → side-by-side table with the best fit and lightest load.
3. **Opportunities** → *Find teammates* on the valuation competition → a team project with suggested teammates per role → *Invite*.
4. **Events → Add from a poster** → *Use sample poster* → *Extract* → *Publish*. The event appears in the calendar, labelled "AI-extracted", with the original text.
5. **Talent**: *"2 photographers and an MC for Saturday"* → ranked candidates and clubs that can help → *Invite*. Switch the sidebar student to the person you invited → **Me → Inbox** → *Accept*: it is added to his experience and the club is told.
6. **Resources & collabs**: Sports Club's photo need matched to Photography Society with a two-way swap. **Wish board**: 9 students asked for Excel modelling → *Respond* creates a proposed event and notifies them.
7. **Club Hub → Recruitment**: applicants ranked by fit, with reasons → move one to *Offer*; the student sees it in their inbox. **Club page** tab: edit the intro and roles.
8. **Club Hub → Club memory**: *"How did we get the jersey sponsor?"* → answer with citations. Open a past event → *Draft event report* → *Save to club memory* → **Handover** pack.
9. **Event planner**: one sentence → full checked plan (the original ClubPilot agent).
10. **Me → CV**: bullets built only from the recorded experience. Switch the language (EN / 中文 / BM / RU, top-right avatar menu) at any point.

Settings → Reset restores the demo data after a run-through.

## Run it

Requires Node.js 18 or newer. No dependencies, no build step.

```bash
node server.js          # http://localhost:3000
npm test                # test & validation report -> reports/TEST_REPORT.md
npm run eval:llm        # same tests against your real model (needs LLM settings)
```

Optional environment variables: `PORT`, `APP_PASSWORD` (basic-auth password for the whole site), `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, `LLM_VISION_MODEL`, `LLM_TIMEOUT_MS`, `CAMPUS_PATH`. The model can also be set on the Settings page. Any OpenAI-compatible endpoint works (OpenAI, DeepSeek, Qwen/DashScope, Moonshot, Zhipu, OpenRouter, Ollama…). Settings → Reset restores both demo datasets.

See [docs/DEPLOY.md](docs/DEPLOY.md) for server deployment.

## Testing

`npm test` runs 150 checks in about 2 seconds: request parsing (EN/ZH) with a **held-out set kept honest** (3 known failures are reported, not hidden), the rule engine, receipts, the planning agent end to end, the LLM loop against a **simulated OpenAI-compatible model** (tool calls, bad values, skipped steps, invented numbers), documents, and the campus layer: matching, poster extraction, talent and resources, demand clusters, club memory, CV fact-checking, concierge routing (18 EN/ZH questions), guardrail and LLM-failure fallback, the personal-data guard, and the **platform write flows** through the real API handlers on a temporary data file (onboarding, profile editing, follows, applications and status changes, invites, notifications, club page editing, photo uploads, event reports, wishes). The concierge routing questions were used while building the router, so they are a regression set, not a held-out accuracy estimate.

## Project layout

```
server.js               HTTP server + JSON API (zero dependencies)
src/agent.js            event-planning agent (LLM function calling + planner + guardrails)
src/tools.js            the 13 event-planning tools
src/rules.js            rule engine: timeline, budget, compliance, health score, receipts
src/parser.js           English / Chinese request parser
src/docs.js             12 document templates (EN/中文) + fact-checked LLM rewrite
src/llm.js              OpenAI-compatible client (timeouts, retry, usage counters)
src/store.js            event-planner store + fictional demo club
src/campus/taxonomy.js  skill / interest tags with EN+ZH synonyms, programmes
src/campus/engine.js    matching, club comparison, poster extraction, talent, resources,
                        wish clustering, BM25 club memory, handover, CV, analytics
src/campus/agent.js     Campus Concierge (12 tools, LLM loop, router, guardrail)
src/campus/routes.js    /api/campus/* routes (read + write) + personal-data guard + notifications
src/campus/seed.js      fictional campus: 14 clubs, 18 students, 27 events, 16 opportunities…
src/campus/store.js     JSON store (data/campus.json)
config/rules.json       SAMPLE rules – replace with official ECA rules (with permission)
public/                 front end (vanilla JS, EN/中文/Bahasa Melayu/Русский, no build step)
  campus.js             campus platform pages, concierge panel, inbox, search palette
  app.js                shell, router and the event planner
  styles.css            design system (tokens, components, layouts)
  icons.js              inline SVG icon set
tests/                  test cases + runner
reports/                generated test report
```

## Data and rules notice
- `config/rules.json` contains **sample rules invented for this prototype**. They are not official XMUM / ECA policy.
- Every club, student, event, review, archive entry and receipt is **fictional**. See [docs/PNC.md](docs/PNC.md).
- Tools and platforms used are listed in [docs/TOOLS.md](docs/TOOLS.md).
