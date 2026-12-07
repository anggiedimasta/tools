#!/usr/bin/env bun

interface GeoCheck {
  name: string;
  passed: boolean;
  weight: number;
  detail: string;
}

interface GeoReport {
  url: string;
  score: number;
  maxScore: number;
  checks: GeoCheck[];
  llmsTxt: string;
}

const args = process.argv.slice(2);
const url = args.find((a) => !a.startsWith('--')) ?? '';
const generateLlms = args.includes('--generate-llms');

if (!url) {
  console.log('Usage: geo-auditor <url> [--generate-llms]');
  console.log('Example: geo-auditor https://lionparcel.com --generate-llms');
  process.exit(1);
}

async function fetchText(path: string): Promise<string | null> {
  try {
    const res = await fetch(url.replace(/\/$/, '') + path);
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

async function fetchHtml(): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

function checkRobotsAiCrawlers(robots: string | null): GeoCheck {
  if (!robots) {
    return { name: 'robots.txt exists', passed: false, weight: 5, detail: 'No robots.txt found' };
  }
  const aiBots = ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'OAI-SearchBot', 'Claude-Web', 'anthropic-ai'];
  const allowed = aiBots.filter((bot) => {
    const regex = new RegExp(`User-agent:\\s*${bot}\\s*\\nAllow:\\s*/`, 'i');
    return regex.test(robots);
  });
  const passed = allowed.length >= 3;
  return {
    name: 'AI crawlers allowed in robots.txt',
    passed,
    weight: 10,
    detail: passed
      ? `${allowed.length}/${aiBots.length} AI bots allowed: ${allowed.join(', ')}`
      : `Only ${allowed.length}/${aiBots.length} AI bots allowed. Missing: ${aiBots.filter((b) => !allowed.includes(b)).join(', ')}`,
  };
}

function checkLlmsTxt(llms: string | null): GeoCheck {
  if (!llms) {
    return { name: 'llms.txt exists', passed: false, weight: 15, detail: 'No llms.txt found. Create one at /llms.txt' };
  }
  const hasTitle = /^#\s+.+/m.test(llms);
  const hasDescription = llms.length > 50;
  const passed = hasTitle && hasDescription;
  return {
    name: 'llms.txt exists and valid',
    passed,
    weight: 15,
    detail: passed
      ? `llms.txt found (${llms.length} chars, ${llms.split('\\n').length} lines)`
      : 'llms.txt exists but may be incomplete (needs title + description)',
  };
}

function checkJsonLd(html: string | null): GeoCheck {
  if (!html) {
    return { name: 'JSON-LD structured data', passed: false, weight: 15, detail: 'Could not fetch HTML' };
  }
  const matches = html.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  if (!matches || matches.length === 0) {
    return { name: 'JSON-LD structured data', passed: false, weight: 15, detail: 'No JSON-LD found. Add schema.org markup (Organization, FAQ, Service, etc.)' };
  }
  const types = matches.map((m) => {
    try {
      const json = JSON.parse(m.replace(/<script[^>]*>/, '').replace(/<\/script>/, ''));
      return json['@type'] ?? 'unknown';
    } catch {
      return 'invalid';
    }
  });
  return {
    name: 'JSON-LD structured data',
    passed: true,
    weight: 15,
    detail: `Found ${matches.length} JSON-LD block(s): ${types.join(', ')}`,
  };
}

function checkMetaTags(html: string | null): GeoCheck {
  if (!html) {
    return { name: 'Essential meta tags', passed: false, weight: 10, detail: 'Could not fetch HTML' };
  }
  const checks = {
    title: /<title[^>]*>.+<\/title>/i.test(html),
    description: /<meta[^>]*name=["']description["'][^>]*content=["'].+["']/i.test(html),
    ogTitle: /<meta[^>]*property=["']og:title["']/i.test(html),
    ogDescription: /<meta[^>]*property=["']og:description["']/i.test(html),
    canonical: /<link[^>]*rel=["']canonical["']/i.test(html),
  };
  const passed = Object.values(checks).filter(Boolean).length >= 4;
  const missing = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k);
  return {
    name: 'Essential meta tags',
    passed,
    weight: 10,
    detail: passed
      ? 'All essential meta tags present'
      : `Missing: ${missing.join(', ')}`,
  };
}

function checkHeadings(html: string | null): GeoCheck {
  if (!html) {
    return { name: 'Clear heading structure', passed: false, weight: 10, detail: 'Could not fetch HTML' };
  }
  const h1s = html.match(/<h1[^>]*>/gi) ?? [];
  const h2s = html.match(/<h2[^>]*>/gi) ?? [];
  const passed = h1s.length === 1 && h2s.length >= 2;
  return {
    name: 'Clear heading structure (H1/H2)',
    passed,
    weight: 10,
    detail: passed
      ? `1 H1, ${h2s.length} H2s — good structure`
      : `Found ${h1s.length} H1(s), ${h2s.length} H2(s). Aim for 1 H1 and 2+ H2s.`,
  };
}

function checkFaq(html: string | null): GeoCheck {
  if (!html) {
    return { name: 'FAQ section', passed: false, weight: 10, detail: 'Could not fetch HTML' };
  }
  const hasFaq = /faq|frequently asked|pertanyaan yang sering/i.test(html);
  return {
    name: 'FAQ section present',
    passed: hasFaq,
    weight: 10,
    detail: hasFaq
      ? 'FAQ section detected'
      : 'No FAQ section found. Add an FAQ with clear Q&A pairs for AI extraction.',
  };
}

function checkSitemap(html: string | null, robots: string | null): GeoCheck {
  const hasSitemap = robots?.includes('Sitemap:') ?? false;
  return {
    name: 'Sitemap referenced',
    passed: hasSitemap,
    weight: 5,
    detail: hasSitemap ? 'Sitemap found in robots.txt' : 'No sitemap reference in robots.txt',
  };
}

function generateLlmsTxt(html: string | null, url: string): string {
  const domain = new URL(url).hostname;
  const title = html?.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() ?? domain;
  const desc = html?.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i)?.[1]?.trim() ?? '';

  let lines = [`# ${title}`, ''];
  if (desc) {
    lines.push(`> ${desc}`, '');
  }
  lines.push(`## About`, '');
  lines.push(`This is the official website of ${domain}.`, '');
  lines.push('## Key Pages', '');
  lines.push('- / : Home page');
  lines.push('- /faq : Frequently Asked Questions');
  lines.push('- /track/stt : Shipment tracking');
  lines.push('- /check-price : Price calculator');
  lines.push('- /product : Our products and services');
  lines.push('', '## Contact', '');
  lines.push('For inquiries, visit the contact page or reach out via the website.', '');

  return lines.join('\n');
}

async function main() {
  console.log(`\n🔍 GEO Auditor — scanning ${url}\n`);

  const [html, robots, llms] = await Promise.all([
    fetchHtml(),
    fetchText('/robots.txt'),
    fetchText('/llms.txt'),
  ]);

  const checks: GeoCheck[] = [
    checkRobotsAiCrawlers(robots),
    checkLlmsTxt(llms),
    checkJsonLd(html),
    checkMetaTags(html),
    checkHeadings(html),
    checkFaq(html),
    checkSitemap(html, robots),
  ];

  const maxScore = checks.reduce((sum, c) => sum + c.weight, 0);
  const score = checks.filter((c) => c.passed).reduce((sum, c) => sum + c.weight, 0);

  console.log('Checks:');
  for (const c of checks) {
    const icon = c.passed ? '✅' : '❌';
    console.log(`  ${icon} ${c.name} (${c.weight}pts) — ${c.detail}`);
  }

  console.log(`\nGEO Score: ${score}/${maxScore} (${Math.round((score / maxScore) * 100)}%)`);

  if (score < maxScore * 0.6) {
    console.log('\n⚠️  GEO score below 60%. Priority fixes:');
    for (const c of checks.filter((c) => !c.passed)) {
      console.log(`   - ${c.name}: ${c.detail}`);
    }
  } else {
    console.log('\n✅ GEO score is good. Consider adding more structured data and content.');
  }

  if (generateLlms || !llms) {
    const generated = generateLlmsTxt(html, url);
    console.log('\n--- Generated llms.txt ---');
    console.log(generated);
    console.log('--- End ---');
    console.log('\nSave this as /llms.txt in your public directory.');
  }
}

main();
