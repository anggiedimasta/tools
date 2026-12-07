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

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const days = parseInt(args.find((a) => a.startsWith('--days='))?.split('=')[1] ?? '30', 10);
const force = args.includes('--force');

const repoPath = args.find((a) => !a.startsWith('--')) ?? '.';

async function git(cmd: string[]): Promise<string> {
  const result = await $`git -C ${repoPath} ${cmd}`.quiet().text();
  return result.trim();
}

const branches = (await git(['branch', '-r', '--format=%(refname:short)']))
  .split('\n')
  .map((b) => b.trim())
  .filter((b) => b && !b.includes('HEAD'));

const stale: { branch: string; lastCommit: string; author: string; daysAgo: number }[] = [];
const now = Date.now();

for (const branch of branches) {
  const shortName = branch.replace(/^origin\//, '');
  if (PROTECTED[shortName]) continue;

  const log = await git(['log', '-1', '--format=%ci|%an', branch]);
  if (!log) continue;
  const [dateStr, author] = log.split('|');
  const lastCommitDate = new Date(dateStr);
  const daysAgo = Math.floor((now - lastCommitDate.getTime()) / (1000 * 60 * 60 * 24));

  if (daysAgo >= days) {
    stale.push({ branch: shortName, lastCommit: dateStr.slice(0, 10), author, daysAgo });
  }
}

if (stale.length === 0) {
  console.log(`No stale branches (>${days} days). 🎉`);
  process.exit(0);
}

console.log(`\nStale branches (no commits in ${days}+ days):\n`);
console.log('Branch'.padEnd(40) + 'Last commit'.padEnd(14) + 'Days ago'.padEnd(10) + 'Author');
console.log('-'.repeat(74));
for (const s of stale) {
  console.log(s.branch.padEnd(40) + s.lastCommit.padEnd(14) + String(s.daysAgo).padEnd(10) + s.author);
}

if (dryRun) {
  console.log(`\n[dry-run] ${stale.length} branch(es) would be deleted. Use --force to delete.`);
  process.exit(0);
}

if (!force) {
  console.log(`\n${stale.length} branch(es) found. Run with --force to delete, or --dry-run to preview.`);
  process.exit(0);
}

console.log(`\nDeleting ${stale.length} branch(es)...`);
for (const s of stale) {
  try {
    // Use gh CLI (already authenticated) for deletion
    const url = await $`git -C ${repoPath} remote get-url origin`.quiet().text();
    const m = url.trim().match(/github\.com[:/](.+?)(?:\.git)?$/);
    const slug = m ? m[1] : null;
    if (slug) {
      await $`gh api repos/${slug}/git/refs/heads/${s.branch} -X DELETE`.quiet();
    } else {
      await $`git -C ${repoPath} push origin --delete ${s.branch}`.quiet();
    }
    console.log(`  ✓ deleted ${s.branch}`);
  } catch {
    console.log(`  ✗ failed to delete ${s.branch}`);
  }
}
console.log('\nDone.');
