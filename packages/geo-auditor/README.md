# geo-auditor

CLI tool to audit a website's GEO (Generative Engine Optimization) readiness and generate `llms.txt`.

## Usage

```bash
bun run src/index.ts <url> [--generate-llms]
```

### Example

```bash
bun run src/index.ts https://lionparcel.com --generate-llms
```

### Checks

- AI crawlers allowed in robots.txt (GPTBot, ClaudeBot, PerplexityBot, etc.)
- llms.txt exists and valid
- JSON-LD structured data (schema.org)
- Essential meta tags (title, description, og:*, canonical)
- Clear heading structure (H1/H2)
- FAQ section present
- Sitemap referenced

### Output

- GEO score (0-100)
- Per-check pass/fail with details
- Generated llms.txt (with --generate-llms flag)

### llms.txt

The `llms.txt` file is a new standard (llmstxt.org) that tells AI crawlers what your site is about in a concise, structured format. Think of it as "robots.txt for AI understanding."
