# Tools Monorepo

A collection of simple developer tools built with Bun.

## Packages

| Package | Description |
|---------|-------------|
| `packages/stale-branch-cleaner` | Find and delete stale git branches (no commits in N days). CLI + web UI. |
| `packages/geo-auditor` | Audit a website's GEO (Generative Engine Optimization) readiness and generate `llms.txt`. CLI + web UI. |

## Usage

```bash
# Install all dependencies
bun install

# Run a specific tool
bun run --filter stale-branch-cleaner dev
bun run --filter geo-auditor dev

# Serve web UI
bun run --filter stale-branch-cleaner serve
bun run --filter geo-auditor serve

# Lint all
bun run lint

# Format all
bun run format
```

## Adding a new tool

1. Create `packages/<tool-name>/`
2. Add `package.json` with `"name": "<tool-name>"`
3. Add `src/index.ts` as entry point
4. Run `bun install` from root to link workspace
EOF