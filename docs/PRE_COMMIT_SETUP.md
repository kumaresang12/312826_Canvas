# Pre-commit Setup Guide

This repository uses [pre-commit](https://pre-commit.com/) to run lint checks automatically before each commit.

Configured checks:

- Backend (`backend/**/*.py`):
  - `ruff` (lint)
  - `ruff-format --check` (format validation)
- Frontend (`web/**/*.{js,jsx,ts,tsx}`):
  - `eslint --max-warnings=0`
- General hygiene checks:
  - merge conflict markers
  - trailing whitespace
  - end-of-file newline

## 1) Prerequisites

Install project dependencies first (needed for ESLint hook):

```bash
pnpm install
```

## 2) Install pre-commit

Choose one method below.

### Windows

Option A (recommended): `pipx`

```powershell
py -m pip install --user pipx
py -m pipx ensurepath
pipx install pre-commit
```

Option B: `pip`

```powershell
py -m pip install --user pre-commit
```

### macOS

Option A (Homebrew)

```bash
brew install pre-commit
```

Option B (`pipx`)

```bash
python3 -m pip install --user pipx
python3 -m pipx ensurepath
pipx install pre-commit
```

### Linux

Option A (`pipx`, recommended)

```bash
python3 -m pip install --user pipx
python3 -m pipx ensurepath
pipx install pre-commit
```

Option B (`pip`)

```bash
python3 -m pip install --user pre-commit
```

## 3) Enable Git hook in this repo

From repo root:

```bash
pre-commit install
```

This installs `.git/hooks/pre-commit` so checks run automatically on `git commit`.

## 4) Run checks manually

Run all checks on all files:

```bash
pre-commit run --all-files
```

Run only on staged files (same behavior as commit):

```bash
pre-commit run
```

Run a specific hook:

```bash
pre-commit run ruff --all-files
pre-commit run eslint-web --all-files
```

## 5) Keep hook versions updated

Periodically update and commit new revisions:

```bash
pre-commit autoupdate
pre-commit run --all-files
```

## 6) Common troubleshooting

- `pre-commit: command not found`
  - Reopen terminal after install so PATH changes are loaded.
- ESLint hook fails with missing packages
  - Run `pnpm install` at repo root.
- Hook is not running on commit
  - Run `pre-commit install` again at repo root.
- You need to skip checks temporarily (not recommended)
  - Use `git commit --no-verify`.

## 7) Configuration details

The hook configuration is in `.pre-commit-config.yaml` at repository root.

Current scope:

- Python hooks are restricted to `backend/`.
- ESLint hook is restricted to `web/` JavaScript/TypeScript files.

If you add new packages/folders later, update `.pre-commit-config.yaml` to include them.
