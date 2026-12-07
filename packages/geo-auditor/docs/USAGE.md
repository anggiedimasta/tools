# GEO Auditor — Usage Guide

## Installation

```bash
git clone https://github.com/anggiedimasta/geo-auditor.git
cd geo-auditor
bun install  # no dependencies, but creates lockfile
```

## Basic usage

```bash
# Audit a website
bun run src/index.ts https://lionparcel.com

# Audit and generate llms.txt
bun run src/index.ts https://lionparcel.com --generate-llms
```

## Output example

```
🔍 GEO Auditor — scanning https://lionparcel.com

Checks:
  ✅ AI crawlers allowed in robots.txt (10pts) — 6/6 AI bots allowed
  ❌ llms.txt exists and valid (15pts) — No llms.txt found
  ❌ JSON-LD structured data (15pts) — No JSON-LD found
  ✅ Essential meta tags (10pts) — All essential meta tags present
  ❌ Clear heading structure (H1/H2) (10pts) — Found 1 H1(s), 1 H2(s)
  ✅ FAQ section present (10pts) — FAQ section detected
  ✅ Sitemap referenced (5pts) — Sitemap found in robots.txt

GEO Score: 35/75 (47%)
```

## What is GEO?

**Generative Engine Optimization (GEO)** is the practice of optimizing web content so that AI search engines (ChatGPT, Google AI Overviews, Perplexity, Claude) can find, understand, and cite your content in their responses.

Unlike traditional SEO (optimizing for Google's 10 blue links), GEO focuses on:
- Being **citable** by AI engines
- Having **structured data** that AI can extract
- Providing **clear, authoritative answers** to questions
- Using the **llms.txt** standard to guide AI crawlers

## GEO checklist

### 1. Allow AI crawlers (robots.txt)
```
User-agent: GPTBot
Allow: /
User-agent: ClaudeBot
Allow: /
User-agent: PerplexityBot
Allow: /
```

### 2. Create llms.txt
Place at `https://yoursite.com/llms.txt`. Format:
```
# Site Title

> One-line description of what the site does.

## About
Brief description of the organization.

## Key Pages
- / : Home page
- /faq : Frequently Asked Questions
- /pricing : Pricing page

## Contact
Contact information.
```

### 3. Add JSON-LD structured data
Add schema.org markup to your pages:
```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Organization",
  "name": "Lion Parcel",
  "url": "https://lionparcel.com",
  "description": "Jasa pengiriman paket ke seluruh Indonesia"
}
</script>
```

### 4. Clear content structure
- Exactly one `<h1>` per page
- 2+ `<h2>` sections with clear headings
- FAQ section with Q&A pairs
- Tables for structured data

### 5. Sitemap
Reference sitemap in robots.txt:
```
Sitemap: https://yoursite.com/sitemap.xml
```

## Applying to Lion Parcel

The `internal-website` repo (lionparcel.com) already:
- ✅ Allows AI crawlers in robots.txt
- ✅ Has essential meta tags
- ✅ Has FAQ section
- ✅ References sitemap

Missing:
- ❌ llms.txt (needs to be created)
- ❌ JSON-LD structured data (needs to be added to page templates)
- ❌ Clear heading structure (needs more H2s)

## Next steps for Lion Parcel

1. Create `public/llms.txt` in `internal-website` repo
2. Add JSON-LD to page templates (Organization, FAQ, Service schemas)
3. Add GEO audit to CI pipeline (fail build if score < 60%)
4. Re-run auditor to verify improvement
