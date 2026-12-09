# Tools and platforms used (disclosure)

The competition requires every tool and platform used to be disclosed.

| Tool / platform | Used for |
|---|---|
| **Node.js** (v18+, built-in modules only) | Web server, JSON API, agent loop, rule engine, tests. No third-party npm packages. |
| **Vanilla HTML / CSS / JavaScript** | Front end (no framework, no build step). Icons are inline SVG paths written for this project; system fonts only, no CDN, web font or icon library. |
| **OpenAI-compatible large language model API** – *fill in the provider and model you actually use, e.g. DeepSeek `deepseek-chat` / OpenAI `gpt-4o-mini` / Qwen `qwen-plus`* | Tool calling for both agents (Event Planner and Campus Concierge), rewriting documents and CV bullets, reading receipt photos and event posters (vision model). Optional: everything also runs without it. |
| **Claude (Anthropic), as a coding assistant** | Helped write and test the code and documentation. Not used at runtime. |
| **Claude (Anthropic), as a translator** | Drafted the Chinese, Malay and Russian interface text and demo-content translations (`public/i18n.js`, `public/content-zh.js`, `public/lang-ms.js`, `public/lang-ru.js`). Machine translation: a native speaker should review it before real use. Not used at runtime. |
| *(add any others you use, e.g. hosting provider, Nginx, pm2, PowerPoint)* | Deployment / presentation |

Every date, money amount and compliance verdict in a plan is computed by ClubPilot's own rule engine (`src/rules.js`), and every match score, ranking, demand cluster and archive search result by the campus engine (`src/campus/engine.js`), not by the language model.

No external data sources, scraping services or third-party datasets are used: the campus dataset is invented and ships with the code.
