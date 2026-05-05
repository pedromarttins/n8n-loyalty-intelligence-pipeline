# Loyalty Points Intelligence Pipeline

[![Stack](https://img.shields.io/badge/stack-n8n%20%7C%20Node.js%20%7C%20Redis%20%7C%20PostgreSQL%20%7C%20Docker-blue)](https://n8n.io)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)

> **English** | [Português](README.pt.md)

An automated, multi-source loyalty program intelligence pipeline built on [n8n](https://n8n.io). It scrapes partner point-conversion rates from multiple loyalty programs daily, transforms raw HTML and JSON into ranked reports, and delivers them to a WhatsApp group — resilient to site layout changes and API inconsistencies.

---

## Business Impact

This architecture replaces a **manual, error-prone daily routine** of checking loyalty program websites with a **fully automated, 24/7 intelligence pipeline**:

- **Zero manual data entry** — eliminates transcription errors and missed opportunities
- **Daily ranked reports** — partners sorted by point value, delivered on schedule
- **Layout-resilient scraping** — simulated DOM parsing survives site redesigns more gracefully than brittle CSS selectors
- **API typo tolerance** — handles known production API inconsistencies (e.g., `amout` vs `amount`)
- **Blacklist-driven hygiene** — irrelevant partners (travel agencies, theme parks, etc.) filtered automatically

The result: loyalty program strategists always know the best point-conversion opportunities without opening a browser.

---

## Architecture Overview

```
Cron Trigger (Daily @ 11:00)        Manual Trigger
        │                                │
        └────────────┬───────────────────┘
                     │
        ┌────────────┴────────────┐
        ▼                         ▼
┌──────────────┐          ┌──────────────┐
│ Livelo       │          │ Esfera       │
│ HTTP GET     │          │ HTTP GET     │
│ (HTML page)  │          │ (JSON API)   │
└──────┬───────┘          └──────┬───────┘
       │                         │
       ▼                         ▼
┌──────────────┐          ┌──────────────┐
│ Format       │          │ Format       │
│ HTML Parser  │          │ JSON Parser  │
│ + Transform  │          │ + Transform  │
└──────┬───────┘          └──────┬───────┘
       │                         │
       ▼                         ▼
┌──────────────┐          ┌──────────────┐
│ Wait 10s     │          │ Wait 0s      │
│ (rate limit) │          │              │
└──────┬───────┘          └──────┬───────┘
       │                         │
       ▼                         ▼
┌──────────────┐          ┌──────────────┐
│ Send Livelo  │          │ Send Esfera  │
│ WhatsApp Msg │          │ WhatsApp Msg │
└──────────────┘          └──────────────┘
       │                         │
       └────────────┬────────────┘
                    ▼
                  END
```

---

## Why This Architecture?

### Resilience Against Layout Changes

Loyalty program websites change their HTML structure frequently. Traditional CSS-selector or XPath-based scraping breaks on every redesign. This pipeline uses a **depth-tracking simulated DOM parser** (`getFirstTagContent`) that:

- Locates elements by `data-testid` attributes (more stable than CSS classes)
- Tracks `<div>` nesting depth to extract content without relying on a specific DOM path
- Falls back gracefully: if a parity card type is missing (BAU, PROMOTION, CLUB), the parser continues with the next

### Dual-Source Normalization

Livelo returns raw HTML; Esfera returns structured JSON. The pipeline normalizes both into the same ranked report format via shared `transform-logic.js` utilities:

| Step | Livelo Path | Esfera Path |
|------|-------------|-------------|
| Fetch | HTTP GET → HTML | HTTP GET → JSON |
| Parse | `data-testid` depth tracker | `items[].externalInfo` |
| Filter | Blacklist + card type | Blacklist + `accumulationProductType` |
| Transform | `extrairPontos()` + `agruparERanquear()` | Same shared functions |
| Deliver | WhatsApp via Evolution API | Same |

### Rate Limiting via Wait Nodes

The Livelo scraper includes a 10-second wait node before sending the WhatsApp message. This prevents aggressive scraping patterns and allows the Evolution API to process messages sequentially.

---

## Project Structure

```
.
├── workflows/
│   └── loyalty-points-pipeline.json    # Sanitized n8n workflow
├── scripts/
│   ├── transform-logic.js              # Shared: decode, extract, group, format
│   └── transform-logic.test.js         # Unit tests (17 test cases)
├── docker-compose.yml                  # n8n + PostgreSQL 16 + Redis 7
├── .env.example                        # Environment variable template
├── .gitignore
├── README.md                           # This file (English)
└── README.pt.md                        # Portuguese version
```

---

## Quick Start

### Prerequisites

- Docker & Docker Compose
- An Evolution API instance (WhatsApp gateway)
- Loyalty program URLs (scraping targets)

### 1. Clone & Configure

```bash
git clone https://github.com/your-username/n8n-loyalty-intelligence-pipeline.git
cd n8n-loyalty-intelligence-pipeline

cp .env.example .env
# Edit .env with your API keys, WhatsApp group JID, and scraping URLs
```

### 2. Start the Stack

```bash
docker compose up -d
```

### 3. Import the Workflow

1. Open `http://localhost:5678` and log in
2. Navigate to **Settings → Credentials** and configure:
   - Evolution API
   - Redis (host: `redis`, password from `.env`)
   - PostgreSQL (host: `postgres`, credentials from `.env`)
3. Go to **Workflows → Import from File** and select `workflows/loyalty-points-pipeline.json`
4. **Re-link credentials**: The import dialog will prompt you to map credentials. Select those configured in step 2.
5. Activate the workflow

### 4. Run Tests

```bash
node --test scripts/transform-logic.test.js
```

---

## Key Workflow Nodes

| Node | Type | Purpose |
|------|------|---------|
| Cron Trigger (Daily @ 11:00) | Schedule | Runs the pipeline every day at 11:00 |
| Manual Trigger | Manual | On-demand execution for testing |
| Livelo Request | HTTP Request | Fetches partner listing as raw HTML |
| Esfera Request | HTTP Request | Fetches partner listing as JSON |
| Format Message - Livelo | Code (JS) | Parses HTML via simulated DOM, extracts points, filters, ranks |
| Format Message - Esfera | Code (JS) | Parses JSON, filters by type, extracts points, ranks |
| Wait Livelo | Wait | 10s rate-limiting delay |
| Send Livelo Report | Evolution API | Sends ranked report to WhatsApp group |
| Send Esfera Report | Evolution API | Sends ranked report to WhatsApp group |

---

## Shared Transform Logic

Both Code Nodes delegate to `scripts/transform-logic.js` for:

| Function | Responsibility |
|----------|---------------|
| `decodificarEntidades(str)` | Converts HTML entities (`&#9992;` → `✈`, `&amp;` → `&`) |
| `extrairPontos(texto)` | Extracts integer points from formatted strings (`1.500 pontos` → `1500`) |
| `estaNaBlacklist(nome, list)` | Case-insensitive substring matching against exclusion list |
| `agruparERanquear(entradas, programa)` | Groups by point value descending, sorts alphabetically, formats report |

Extracting these to a testable module ensures the pipeline logic is verifiable independently of the n8n runtime.

---

## Customization

### Adapting to Other Loyalty Programs

1. **Add a new HTTP Request node** targeting the partner listing URL
2. **Add a Format Message node** with parsing logic specific to that program's HTML/JSON structure
3. **Wire it** through the same `agruparERanquear()` function for consistent report formatting
4. **Add a blacklist** env var for the new program and filter accordingly

### Adjusting the Schedule

Edit the Cron Trigger node in n8n or modify the `rule.interval` in the workflow JSON to change execution frequency.

### Changing the Delivery Channel

The Evolution API nodes can be swapped for any n8n-supported messaging channel — Telegram, Slack, email, or custom webhooks.

---

## Technical Highlights

- **Depth-tracking HTML parser**: Avoids brittle DOM paths by counting `<div>` nesting depth instead of relying on fixed selectors
- **API typo resilience**: The Esfera parser handles the known `amout`/`amount` misspelling via fallback property access
- **Blacklist via environment variables**: Partner exclusions are configurable without modifying workflow code
- **Dual trigger**: Cron for scheduled daily reports + Manual trigger for ad-hoc runs
- **Shared transform module**: Testable, reusable logic extracted from n8n Code Nodes

---

## Stack

| Component | Technology | Role |
|-----------|-----------|------|
| Orchestrator | [n8n](https://n8n.io) | Workflow automation & scheduling |
| Scraping | Node.js (n8n Code Nodes) | HTML parsing, data extraction |
| Queue / Cache | Redis 7 | Rate limiting, caching |
| Persistence | PostgreSQL 16 | Execution logs, workflow state |
| Messaging | Evolution API | WhatsApp delivery |
| Infrastructure | Docker Compose | Local dev & deployment |

---

## License

MIT — see [LICENSE](LICENSE) for details.

---

*This project is a sanitized, portfolio-ready version of a production pipeline that monitors loyalty program point values daily.*
