#!/usr/bin/env bun
import { $ } from 'bun';

const PROTECTED: Record<string, true> = {
  main: true,
  master: true,
  develop: true,
  dev: true,
  release: true,
  staging: true,
  production: true,
};

const PORT = parseInt(process.env.PORT ?? '3000', 10);

async function git(repoPath: string, cmd: string[]): Promise<string> {
  const result = await $`git -C ${repoPath} ${cmd}`.quiet().text();
  return result.trim();
}

async function getStaleBranches(repoPath: string, days: number) {
  const branches = (await git(repoPath, ['branch', '-r', '--format=%(refname:short)']))
    .split('\n')
    .map((b) => b.trim())
    .filter((b) => b && !b.includes('HEAD'));

  const stale: { branch: string; lastCommit: string; author: string; daysAgo: number }[] = [];
  const now = Date.now();

  for (const branch of branches) {
    const shortName = branch.replace(/^origin\//, '');
    if (PROTECTED[shortName]) continue;

    const log = await git(repoPath, ['log', '-1', '--format=%ci|%an', branch]);
    if (!log) continue;
    const [dateStr, author] = log.split('|');
    const lastCommitDate = new Date(dateStr);
    const daysAgo = Math.floor((now - lastCommitDate.getTime()) / (1000 * 60 * 60 * 24));

    if (daysAgo >= days) {
      stale.push({ branch: shortName, lastCommit: dateStr.slice(0, 10), author, daysAgo });
    }
  }
  return stale.sort((a, b) => b.daysAgo - a.daysAgo);
}

async function getRepoSlug(repoPath: string): Promise<string | null> {
  try {
    const url = await git(repoPath, ['remote', 'get-url', 'origin']);
    // https://github.com/owner/repo.git or git@github.com:owner/repo.git
    const m = url.match(/github\.com[:/](.+?)(?:\.git)?$/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

async function deleteBranch(repoPath: string, branch: string): Promise<boolean> {
  if (PROTECTED[branch]) return false;
  const slug = await getRepoSlug(repoPath);
  if (!slug) return false;
  try {
    // Use gh CLI (already authenticated) instead of git push
    await $`gh api repos/${slug}/git/refs/heads/${branch} -X DELETE`.quiet();
    return true;
  } catch {
    // Fallback to git push
    try {
      await $`git -C ${repoPath} push origin --delete ${branch}`.quiet();
      return true;
    } catch {
      return false;
    }
  }
}

const HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Stale Branch Cleaner</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: system-ui, sans-serif; background: #0f172a; color: #e2e8f0; padding: 2rem; }
    h1 { margin-bottom: 1rem; }
    .controls { display: flex; gap: 1rem; margin-bottom: 1.5rem; align-items: center; flex-wrap: wrap; }
    input, button { padding: 0.5rem 1rem; border-radius: 0.5rem; border: 1px solid #334155; background: #1e293b; color: #e2e8f0; font-size: 1rem; }
    button { cursor: pointer; background: #3b82f6; border: none; }
    button:hover { background: #2563eb; }
    button.danger { background: #ef4444; }
    button.danger:hover { background: #dc2626; }
    button:disabled { opacity: 0.5; cursor: not-allowed; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 0.75rem 1rem; text-align: left; border-bottom: 1px solid #334155; }
    th { background: #1e293b; font-weight: 600; }
    tr:hover { background: #1e293b; }
    .days { color: #f87171; font-weight: 600; }
    .empty { text-align: center; padding: 3rem; color: #94a3b8; }
    .status { margin-top: 1rem; color: #94a3b8; font-size: 0.875rem; }
  </style>
</head>
<body>
  <h1>🧹 Stale Branch Cleaner</h1>
  <div class="controls">
    <label>Repo path: <input id="repo" value="." style="width: 300px;" /></label>
    <label>Days: <input id="days" type="number" value="30" style="width: 80px;" /></label>
    <button id="scan">Scan</button>
    <button id="deleteAll" class="danger" disabled>Delete all stale</button>
  </div>
  <div id="result"></div>
  <div class="status" id="status"></div>
  <script>
    const result = document.getElementById('result');
    const status = document.getElementById('status');
    const scanBtn = document.getElementById('scan');
    const deleteAllBtn = document.getElementById('deleteAll');
    let currentBranches = [];

    async function scan() {
      const repo = document.getElementById('repo').value;
      const days = document.getElementById('days').value;
      status.textContent = 'Scanning...';
      result.innerHTML = '';
      deleteAllBtn.disabled = true;
      try {
        const res = await fetch('/api/stale?repo=' + encodeURIComponent(repo) + '&days=' + days);
        const data = await res.json();
        currentBranches = data.branches;
        if (currentBranches.length === 0) {
          result.innerHTML = '<div class="empty">No stale branches found. 🎉</div>';
          status.textContent = 'Done.';
          return;
        }
        let html = '<table><thead><tr><th>Branch</th><th>Last commit</th><th>Days ago</th><th>Author</th><th>Action</th></tr></thead><tbody>';
        for (const b of currentBranches) {
          html += '<tr><td>' + b.branch + '</td><td>' + b.lastCommit + '</td><td class="days">' + b.daysAgo + '</td><td>' + b.author + '</td><td><button class="danger" onclick="del(\\'' + b.branch.replace(/'/g, "\\\\'") + '\\')">Delete</button></td></tr>';
        }
        html += '</tbody></table>';
        result.innerHTML = html;
        deleteAllBtn.disabled = false;
        status.textContent = currentBranches.length + ' stale branch(es) found.';
      } catch (e) {
        status.textContent = 'Error: ' + e.message;
      }
    }

    async function del(branch) {
      const repo = document.getElementById('repo').value;
      const typed = prompt('Type the branch name to confirm deletion:\n\n' + branch);
      if (typed !== branch) {
        status.textContent = 'Cancelled — branch name did not match.';
        return;
      }
      status.textContent = 'Deleting ' + branch + '...';
      const res = await fetch('/api/delete?repo=' + encodeURIComponent(repo) + '&branch=' + encodeURIComponent(branch), { method: 'DELETE' });
      const data = await res.json();
      if (data.ok) {
        status.textContent = 'Deleted ' + branch;
        scan();
      } else {
        status.textContent = 'Failed to delete ' + branch;
      }
    }

    async function deleteAll() {
      const repo = document.getElementById('repo').value;
      const typed = prompt('Type DELETE ALL to confirm deleting ' + currentBranches.length + ' branches:');
      if (typed !== 'DELETE ALL') {
        status.textContent = 'Cancelled.';
        return;
      }
      status.textContent = 'Deleting all...';
      for (const b of currentBranches) {
        await fetch('/api/delete?repo=' + encodeURIComponent(repo) + '&branch=' + encodeURIComponent(b.branch), { method: 'DELETE' });
      }
      status.textContent = 'Done.';
      scan();
    }

    scanBtn.addEventListener('click', scan);
    deleteAllBtn.addEventListener('click', deleteAll);
    scan();
  </script>
</body>
</html>`;

const server = Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);

    if (url.pathname === '/') {
      return new Response(HTML, { headers: { 'Content-Type': 'text/html' } });
    }

    if (url.pathname === '/api/stale') {
      const repo = url.searchParams.get('repo') ?? '.';
      const days = parseInt(url.searchParams.get('days') ?? '30', 10);
      try {
        const branches = await getStaleBranches(repo, days);
        return Response.json({ branches });
      } catch (e) {
        return Response.json({ error: String(e) }, { status: 500 });
      }
    }

    if (url.pathname === '/api/delete' && req.method === 'DELETE') {
      const repo = url.searchParams.get('repo') ?? '.';
      const branch = url.searchParams.get('branch') ?? '';
      const ok = await deleteBranch(repo, branch);
      return Response.json({ ok });
    }

    return new Response('Not found', { status: 404 });
  },
});

console.log(`🧹 Stale Branch Cleaner running at http://localhost:${PORT}`);
console.log('Press Ctrl+C to stop.');
