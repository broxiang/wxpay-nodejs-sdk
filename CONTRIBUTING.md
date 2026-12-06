# Contributing to `wxpay-nodejs-sdk`

Thank you for your interest in contributing to `wxpay-nodejs-sdk`!

## Prerequisites

- Node.js `>= 18.0.0` (LTS 20 / 22 recommended)
- npm `>= 9`

## Local Setup

```bash
git clone https://github.com/broxiang/wxpay-nodejs-sdk.git
cd wxpay-nodejs-sdk
npm ci
```

## Development Workflow

```bash
# Type check (strict TypeScript)
npm run typecheck

# Lint source and tests (zero warnings)
npm run lint

# Check code formatting (Prettier)
npm run format:check

# Run unit tests once
npm run test:run

# Run full test suite with v8 coverage (90% threshold for lines/functions/branches)
npm run test:coverage

# Build ESM + CJS + TypeScript declarations
npm run build
```

## Code & Architecture Guidelines

1. **Zero Runtime Dependencies**: Keep `dependencies` empty. Rely exclusively on Node.js built-in modules (`fetch`, `node:crypto`, `node:fs`, `node:os`, `node:zlib`).
2. **Strict TypeScript**: All code under `src/` is checked against `tsconfig.json` strict settings and `typescript-eslint` `strictTypeChecked` rules.
3. **API Surface Snapshots**: `tests/api-surface.test.ts` guards all exported symbols and class methods. When intentionally adding or updating public APIs, update snapshots with `npx vitest run tests/api-surface.test.ts -u` and describe the change in your PR.
4. **Tests & Coverage**: New services or bug fixes must include unit tests and maintain at least **90%** line, function, and branch coverage.
5. **No Real Secrets**: Never include real merchant IDs, AppIDs, APIv3 keys, or PEM private keys in code, tests, or documentation. Pre-commit hooks run `gitleaks` (if installed) and `lint-staged`.

## Commit Convention

This project enforces [Conventional Commits](https://www.conventionalcommits.org/) via `commitlint`:

- `feat:` new API service, method, or capability
- `fix:` bug fix
- `docs:` documentation updates
- `refactor:` internal restructuring without behavior changes
- `perf:` performance improvement
- `test:` test additions or fixes
- `chore:` tooling, dependencies, or release tasks
- `ci:` CI/CD workflow changes

## Pull Requests

1. Fork the repository and branch from `main`.
2. Make focused commits following Conventional Commits.
3. Verify all checks (`typecheck`, `lint`, `format:check`, `test:coverage`, `build`) pass locally.
4. Open a pull request using the PR template and link any relevant WeChat Pay API v3 documentation.
