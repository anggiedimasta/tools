#!/usr/bin/env bun

const PORT = parseInt(process.env.PORT ?? '3000', 10);

const HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>GEO Auditor</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: system-ui, sans-serif; background: #0f172a; color: #e2e8f0; padding: 2rem; max-width: 900px; margin: 0 auto; }
    h1 { margin-bottom: 1rem; }
    .controls { display: flex; gap: 1rem; margin-bottom: 1.5rem; align-items: center; flex-wrap: wrap; }
    input, button { padding: 0.5rem 1rem; border-radius: 0.5rem; border: 1px solid #334155; background: #1e293b; color: #e2e8f0; font-size: 1rem; }
    button { cursor: pointer; background: #3b82f6; border: none; }
    button:hover { background: #2563eb; }
    button:disabled { opacity: 0.5; cursor: not-allowed; }
    .check { display: flex; align-items: flex-start; gap: 0.75rem; padding: 0.75rem; border-bottom: 1px solid #334155; }
    .check .icon { font-size: 1.25rem; }
    .check .name { font-weight: 600; }
    .check .detail { color: #94a3b8; font-size: 0.875rem; margin-top: 0.25rem; }
    .score { font-size: 2rem; font-weight: 700; margin: 1.5rem 0; }
    .score.low { color: #f87171; }
    .score.mid { color: #fbbf24; }
    .score.high { color: #4ade80; }
    .llms { background: #1e293b; padding: 1rem; border-radius: 0.5rem; white-space: pre-wrap; font-family: monospace; font-size: 0.875rem; margin-top: 1rem; max-height: 400px; overflow: auto; }
    .status { margin-top: 1rem; color: #94a3b8; font-size: 0.875rem; }
    .fixes { background: #450a0a; padding: 1rem; border-radius: 0.5rem; margin-top: 1rem; }
    .fixes h3 { color: #fca5a5; margin-bottom: 0.5rem; }
    .fixes li { margin-left: 1.5rem; color: #fca5a5; }
  </style>
</head>
<body>
  <h1>🔍 GEO Auditor</h1>
  <p style="color:#94a3b8;margin-bottom:1.5rem;">Audit a website's Generative Engine Optimization readiness</p>
  <div class="controls">
    <input id="url" value="https://lionparcel.com" style="width: 400px;" placeholder="https://example.com" />
    <button id="scan">Scan</button>
    <label><input type="checkbox" id="genllms" checked /> Generate llms.txt</label>
  </div>
  <div id="result"></div>
  <div class="status" id="status"></div>
  <script>
    const result = document.getElementById('result');
    const status = document.getElementById('status');

    async function scan() {
      const url = document.getElementById('url').value;
      const genLlms = document.getElementById('genllms').checked;
      status.textContent = 'Scanning ' + url + '...';
      result.innerHTML = '';
      try {
        const res = await fetch('/api/audit?url=' + encodeURIComponent(url) + '&generate=' + genLlms);
        const data = await res.json();
        const scoreClass = data.percentage >= 70 ? 'high' : data.percentage >= 40 ? 'mid' : 'low';
        let html = '<div class="score ' + scoreClass + '">' + data.score + '/' + data.maxScore + ' (' + data.percentage + '%)</div>';
        html += '<div>';
        for (const c of data.checks) {
          html += '<div class="check"><span class="icon">' + (c.passed ? '✅' : '❌') + '</span><div><div class="name">' + c.name + ' (' + c.weight + 'pts)</div><div class="detail">' + c.detail + '</div></div></div>';
        }
        html += '</div>';
        if (data.fixes && data.fixes.length > 0) {
          html += '<div class="fixes"><h3>Priority fixes:</h3><ul>';
          for (const f of data.fixes) html += '<li>' + f + '</li>';
          html += '</ul></div>';
        }
        if (data.llmsTxt) {
          html += '<h3 style="margin-top:1.5rem;">Generated llms.txt</h3><div class="llms">' + escapeHtml(data.llmsTxt) + '</div>';
        }
        result.innerHTML = html;
        status.textContent = 'Done.';
      } catch (e) {
        status.textContent = 'Error: ' + e.message;
      }
    }

    function escapeHtml(s) {
      return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    }

    document.getElementById('scan').addEventListener('click', scan);
    scan();
  </script>
</body>
</html>`;

async function fetchText(path: string, base: string): Promise<string | null> {
  try {
    const res = await fetch(base.replace(/\/$/, '') + path);
    if (!res.ok) return null;
    return await res.text();
  } catch { return null; }
}

async function fetchHtml(base: string): Promise<string | null> {
  try {
    const res = await fetch(base);
    if (!res.ok) return null;
    return await res.text();
  } catch { return null; }
}

function check(name: string, passed: boolean, weight: number, detail: string) {
  return { name, passed, weight, detail };
}

function runChecks(html: string | null, robots: string | null, llms: string | null) {
  const checks = [];

  // 1. AI crawlers
  const aiBots = ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'OAI-SearchBot', 'Claude-Web', 'anthropic-ai'];
  const allowed = robots ? aiBots.filter((bot) => new RegExp('User-agent:\\s*' + bot + '\\s*\\nAllow:\\s*/', 'i').test(robots)) : [];
  checks.push(check('AI crawlers in robots.txt', allowed.length >= 3, 10, allowed.length >= 3 ? allowed.length + '/' + aiBots.length + ' AI bots allowed' : 'Only ' + allowed.length + '/' + aiBots.length + ' allowed. Missing: ' + aiBots.filter((b) => !allowed.includes(b)).join(', ')));

  // 2. llms.txt
  if (!llms) {
    checks.push(check('llms.txt exists', false, 15, 'No llms.txt found. Create one at /llms.txt'));
  } else {
    const hasTitle = /^#\s+.+/m.test(llms);
    const hasDesc = llms.length > 50;
    checks.push(check('llms.txt exists & valid', hasTitle && hasDesc, 15, hasTitle && hasDesc ? 'llms.txt found (' + llms.length + ' chars)' : 'llms.txt exists but incomplete (needs title + description)'));
  }

  // 3. JSON-LD
  const ldMatches = html?.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  if (!ldMatches || ldMatches.length === 0) {
    checks.push(check('JSON-LD structured data', false, 15, 'No JSON-LD found. Add schema.org markup.'));
  } else {
    const types = ldMatches.map((m) => { try { return JSON.parse(m.replace(/<script[^>]*>/, '').replace(/<\/script>/, ''))['@type'] ?? 'unknown'; } catch { return 'invalid'; } });
    checks.push(check('JSON-LD structured data', true, 15, ldMatches.length + ' block(s): ' + types.join(', ')));
  }

  // 4. Meta tags
  const meta = {
    title: /<title[^>]*>.+<\/title>/i.test(html ?? ''),
    description: /<meta[^>]*name=["']description["'][^>]*content=["'].+["']/i.test(html ?? ''),
    ogTitle: /<meta[^>]*property=["']og:title["']/i.test(html ?? ''),
    ogDesc: /<meta[^>]*property=["']og:description["']/i.test(html ?? ''),
    canonical: /<link[^>]*rel=["']canonical["']/i.test(html ?? ''),
  };
  const metaPassed = Object.values(meta).filter(Boolean).length >= 4;
  const metaMissing = Object.entries(meta).filter(([, v]) => !v).map(([k]) => k);
  checks.push(check('Essential meta tags', metaPassed, 10, metaPassed ? 'All essential meta tags present' : 'Missing: ' + metaMissing.join(', ')));

  // 5. Headings
  const h1s = html?.match(/<h1[^>]*>/gi) ?? [];
  const h2s = html?.match(/<h2[^>]*>/gi) ?? [];
  checks.push(check('Clear heading structure', h1s.length === 1 && h2s.length >= 2, 10, h1s.length === 1 && h2s.length >= 2 ? '1 H1, ' + h2s.length + ' H2s' : h1s.length + ' H1(s), ' + h2s.length + ' H2(s). Aim for 1 H1 and 2+ H2s.'));

  // 6. FAQ
  const hasFaq = /faq|frequently asked|pertanyaan yang sering/i.test(html ?? '');
  checks.push(check('FAQ section present', hasFaq, 10, hasFaq ? 'FAQ section detected' : 'No FAQ found. Add Q&A pairs for AI extraction.'));

  // 7. Sitemap
  const hasSitemap = robots?.includes('Sitemap:') ?? false;
  checks.push(check('Sitemap referenced', hasSitemap, 5, hasSitemap ? 'Sitemap found in robots.txt' : 'No sitemap reference in robots.txt'));

  return checks;
}

function generateLlmsTxt(html: string | null, url: string): string {
  const domain = new URL(url).hostname;
  const title = html?.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() ?? domain;
  const desc = html?.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i)?.[1]?.trim() ?? '';
  const lines = [`# ${title}`, ''];
  if (desc) { lines.push('> ' + desc, ''); }
  lines.push('## About', '', 'This is the official website of ' + domain + '.', '', '## Key Pages', '');
  lines.push('- / : Home page', '- /faq : Frequently Asked Questions', '- /track/stt : Shipment tracking', '- /check-price : Price calculator', '- /product : Products and services', '', '## Contact', '', 'Visit the website for contact information.', '');
  return lines.join('\n');
}

const server = Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);

    if (url.pathname === '/') {
      return new Response(HTML, { headers: { 'Content-Type': 'text/html' } });
    }

    if (url.pathname === '/api/audit') {
      const targetUrl = url.searchParams.get('url') ?? '';
      const genLlms = url.searchParams.get('generate') === 'true';
      if (!targetUrl) return Response.json({ error: 'Missing url param' }, { status: 400 });

      try {
        const [html, robots, llms] = await Promise.all([
          fetchHtml(targetUrl),
          fetchText('/robots.txt', targetUrl),
          fetchText('/llms.txt', targetUrl),
        ]);

        const checks = runChecks(html, robots, llms);
        const maxScore = checks.reduce((s, c) => s + c.weight, 0);
        const score = checks.filter((c) => c.passed).reduce((s, c) => s + c.weight, 0);
        const percentage = Math.round((score / maxScore) * 100);
        const fixes = checks.filter((c) => !c.passed).map((c) => c.name + ': ' + c.detail);

        const result: any = { url: targetUrl, score, maxScore, percentage, checks, fixes };
        if (genLlms || !llms) {
          result.llmsTxt = generateLlmsTxt(html, targetUrl);
        }
        return Response.json(result);
      } catch (e) {
        return Response.json({ error: String(e) }, { status: 500 });
      }
    }

    return new Response('Not found', { status: 404 });
  },
});

console.log('🔍 GEO Auditor running at http://localhost:' + PORT);
console.log('Press Ctrl+C to stop.');
