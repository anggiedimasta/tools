# stale-branch-cleaner

CLI tool to find and delete stale git branches (no commits in N days).

## Usage

```bash
bun run src/index.ts [repo-path] [--days=30] [--dry-run] [--force]
```

- `--days=N` — threshold in days (default: 30)
- `--dry-run` — preview only, no deletion
- `--force` — actually delete branches

Protected branches (main, master, develop, dev, release, staging, production) are never deleted.
