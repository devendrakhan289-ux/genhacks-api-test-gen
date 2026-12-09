# SpecProbe AI — API Test Case Generator & Live Runner

> **GenHacks Submission** · Track: **AI, Agentic Systems, Cybersecurity, and Dev Tools**
>
> Paste an OpenAPI/Swagger document (JSON or YAML) or a plain-English endpoint description → automatically synthesize **Happy Path**, **Boundary**, and **Negative / Security** test cases → execute live HTTP requests in one click (or export runnable Node.js / Pytest / cURL test files) → inspect and export clean pass/fail QA reports.

![SpecProbe AI Workbench](./screenshots/01-openapi-workbench.png)

---

## Why We Built SpecProbe AI (Problem & Developer Impact)

Writing comprehensive API tests by hand is tedious, so student developers and fast-moving engineering teams usually test only the **"happy path"** (`200 OK`) in Postman or `curl`—leaving missing-field validation gaps, off-by-one query bounds, `404` edge cases, and injection-triggered `500` crashes undetected until production.

**SpecProbe AI** eliminates the blank-page problem for API testing and security verification:

1. **Zero Backend Setup**: Runs 100% client-side in the browser—no database, paid servers, or complex CLI installation needed to try it immediately.
2. **Catches Real Server-Side Validation Bugs**: Generates negative and boundary probes alongside happy-path requests, exposing real schema-enforcement omissions (for example, endpoints that silently accept missing required fields with `201 Created` instead of rejecting with `400 Bad Request`).
3. **Fits Every Workflow**: Execute live HTTP assertions right inside the browser, or export standalone runnable test files for **Node.js (`node --test`)**, **Python (`pytest`)**, and **Bash (`curl`)** to drop directly into CI/CD pipelines.

---

## Core Features

### 1. Flexible Specification Input + 1-Click Live Demo Presets
- **OpenAPI 3.0 & Swagger 2.0 Support**: Paste JSON or YAML specifications (including internal `$ref` schema resolution, path/query parameters, constraints like `minLength`/`maxLength`/`minimum`, and `requestBody` schemas).
- **Plain-Text / Hand-Written Endpoint Notes**: Don't have an OpenAPI spec yet? Paste free-form endpoint notes (HTTP method, URL, parameters, sample JSON body, expected status codes) and watch SpecProbe AI parse them into structured endpoints in real time.
- **3 Built-In CORS-Enabled Live Presets**: Try **DummyJSON E-Commerce & Auth (YAML)**, **JSONPlaceholder Posts (JSON)**, or **Users & Todos Microservice (Plain Text)** in one click.

### 2. Dual-Mode AI + Deterministic Schema Fuzzing Generation
- **Cloud LLM Engines**: Connect **Google Gemini API (`gemini-2.5-flash`)** via Structured JSON generation or **DeepSeek API (`deepseek-chat`)** for semantic, context-aware test synthesis. API keys stay strictly in browser `localStorage`.
- **Instant Zero-Key Schema & Fuzzing Engine**: Includes a deterministic client-side OpenAPI/Spec analyzer and fuzzing generator so judges and developers can test *any* pasted OpenAPI YAML/JSON or plain-text spec instantaneously without entering an API key.
- **3 Test Categories Generated per Endpoint**:
  - **Happy Path**: Schema-valid parameters and JSON payloads verifying documented `2xx` responses and expected JSON keys.
  - **Boundary**: Upper string lengths, UTF-8/Unicode stress payloads, and lower/upper numeric pagination limits.
  - **Negative & Security**: Non-existent resource IDs (`404` checks), omitted required fields (`400`/`422` validation checks), and SQL meta-character query probes confirming safe handling without `500` server crashes.

### 3. 1-Click Browser Test Runner & Runnable Code Exporters
- **In-Browser Live Execution**: Dispatches real `fetch()` HTTP requests in controlled concurrent batches with millisecond `performance.now()` latency tracking, timeout protection, and inline editable URLs, JSON payloads, and expected status codes.
- **Runnable Test Suite Exporters** (also ideal for non-CORS local/private APIs):
  - **Node.js 18+ (`api-tests.test.mjs`)** — zero npm dependencies required (`node --test api-tests.test.mjs`)
  - **Python (`test_api.py`)** — ready for `pytest` + `requests`
  - **Bash (`run-api-tests.sh`)** — standalone `curl` status-assertion runner

### 4. Actionable Visual Report & Export
- **At-a-Glance KPIs**: Live Pass Rate %, Passed count, Failed / QA Findings count, and Average / Peak Latency (`ms`).
- **Expandable Diagnostics**: Per-assertion pass/fail checklist and pretty-printed live JSON response bodies.
- **1-Click Report Export**: Download complete QA reports as **Markdown (`api-test-report.md`)** (ready to paste into GitHub Pull Requests) or **JSON (`api-test-report.json`)**.

---

## Screenshots

### Live Execution & Assertion Breakdown
![Live Execution Report](./screenshots/02-live-execution-report.png)

### Catching Real Validation Gaps (Negative Security Probe)
![Security & Schema Finding Diagnosis](./screenshots/03-security-finding-diagnosis.png)

### Plain-Text Endpoint Description Mode
![Plain-Text Spec Runner](./screenshots/04-plaintext-spec-runner.png)

### Pluggable Generation Engines (Zero-Key Schema Engine, Gemini, DeepSeek)
![AI Engine Configuration](./screenshots/05-ai-engine-settings.png)

---

## Tech Stack, APIs & Models Used

| Layer | Tools / APIs / Models |
| :--- | :--- |
| **Frontend Framework** | React 19, TypeScript, Vite 8 |
| **Styling & Icons** | Tailwind CSS v4 (`@tailwindcss/vite`), Lucide React |
| **Spec Parsing** | `js-yaml` (OpenAPI 3.0 / Swagger 2.0 YAML & JSON parser) + custom Plain-Text endpoint parser |
| **AI & Generation Engines** | **Google Gemini API** (`gemini-2.5-flash` JSON mode), **DeepSeek API** (`deepseek-chat` JSON mode), and custom TypeScript **OpenAPI Schema & Fuzzing Engine** |
| **Live Demo Target APIs** | [DummyJSON REST API](https://dummyjson.com/) & [JSONPlaceholder API](https://jsonplaceholder.typicode.com/) |

---

## How to Run Locally

### Prerequisites
- **Node.js 18+** and `npm`

### 1. Clone & Install
```bash
git clone https://github.com/devendrakhan289-ux/genhacks-api-test-gen.git
cd genhacks-api-test-gen
npm install
```

### 2. (Optional) Configure AI API Keys
SpecProbe AI works out of the box using its built-in **OpenAPI Schema & Fuzzing Engine** with zero configuration. To enable cloud LLM generation via environment variables (or simply enter your key in the top-right **Engine** modal inside the app):

```bash
cp .env.example .env.local
# Edit .env.local and add VITE_GEMINI_API_KEY or VITE_DEEPSEEK_API_KEY
```

### 3. Start the Development Server
```bash
npm run dev
```
Open `http://localhost:5173` in your browser, pick a preset (or paste your own OpenAPI spec), and click **Run All Tests**!

### 4. Build for Production
```bash
npm run build
npm run preview
```

---

## License

MIT License — built for **GenHacks**.
