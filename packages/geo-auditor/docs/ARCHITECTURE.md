# GEO Auditor — Architecture

## Overview

`geo-auditor` is a zero-dependency CLI tool that audits a website's **Generative Engine Optimization (GEO)** readiness. It fetches a URL, runs 7 checks, scores the result, and optionally generates an `llms.txt` file.

## How it works

```
┌─────────────┐     fetch     ┌──────────────┐
│  geo-auditor │ ──────────── │  Target URL   │
│  (Bun/TS)    │              │  (live site)  │
└──────┬──────┘              └──────────────┘
       │
       ├── robots.txt  → check AI crawlers allowed
       ├── llms.txt    → check exists & valid
       ├── HTML        → check JSON-LD, meta tags, headings, FAQ
       └── sitemap     → check referenced in robots.txt
       │
       ▼
┌─────────────┐
│  GEO Report │  score + checks + recommendations
└─────────────┘
```

## Checks (7 total, 75 points)

| # | Check | Weight | What it tests |
|---|-------|--------|---------------|
| 1 | AI crawlers in robots.txt | 10 | GPTBot, ClaudeBot, PerplexityBot, OAI-SearchBot, Claude-Web, anthropic-ai allowed |
| 2 | llms.txt exists & valid | 15 | File exists at /llms.txt with title + description |
| 3 | JSON-LD structured data | 15 | schema.org markup (Organization, FAQ, Service, etc.) |
| 4 | Essential meta tags | 10 | title, description, og:title, og:description, canonical |
| 5 | Clear heading structure | 10 | Exactly 1 H1, 2+ H2s |
| 6 | FAQ section present | 10 | FAQ or "pertanyaan yang sering" detected |
| 7 | Sitemap referenced | 5 | Sitemap URL in robots.txt |

## Scoring

- **Score** = sum of weights for passed checks
- **Max** = 75
- **Percentage** = score / 75 × 100
- **Below 60%** → priority fixes listed

## llms.txt generation

When `--generate-llms` is passed (or llms.txt is missing), the tool generates a draft `llms.txt` from the fetched HTML:
- Title from `<title>` tag
- Description from meta description
- Key pages (hardcoded defaults, customizable)
- Contact section

The generated file should be saved to `public/llms.txt` in the website's source.

## Tech stack

- **Runtime:** Bun (no dependencies)
- **Language:** TypeScript
- **No build step** — runs directly with `bun run src/index.ts`

## File structure

```
geo-auditor/
├── src/
│   └── index.ts          # Main CLI (all logic in one file)
├── docs/
│   ├── ARCHITECTURE.md   # This file
│   ├── USAGE.md          # Detailed usage guide
│   └── SAMPLE-LLMS.txt   # Sample llms.txt for Lion Parcel
├── README.md
├── package.json
└── .gitignore
```
