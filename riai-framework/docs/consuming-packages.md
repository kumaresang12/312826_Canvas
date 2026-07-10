# Consuming @riai/canvas-* Packages from CodeArtifact

The four core packages (`@riai/canvas-contracts`, `@riai/canvas-ui`, `@riai/canvas-federation`, `@riai/canvas-shell`) are published to AWS CodeArtifact — not the public npm registry. This page covers how to configure a consumer project and authenticate locally.

---

## Registry details

| | |
|---|---|
| **Domain** | `riai` |
| **Domain owner** | `952787156724` |
| **Repository** | `npm-internal` |
| **Region** | `us-east-1` |
| **Registry URL** | `https://riai-952787156724.d.codeartifact.us-east-1.amazonaws.com/npm/npm-internal/` |

---

## Prerequisites

1. **AWS CLI ≥ 2.32** — the SSO auth flow used here requires a recent CLI. Check your version:

   ```bash
   aws --version
   # Should print: aws-cli/2.32.x ...
   ```

   If you're on an older version, upgrade:

   ```bash
   curl "https://awscli.amazonaws.com/AWSCLIV2.pkg" -o /tmp/AWSCLIV2.pkg
   sudo installer -pkg /tmp/AWSCLIV2.pkg -target /
   ```

2. **SSO access to account `952787156724`** — ask your team lead or follow the AWS SSO onboarding instructions Sergio sent. You need an active SSO session before the CodeArtifact login step will work.

   **Browser login (first time or when SSO has expired):** open the [ACP AWS app in MyApps](https://myapps.microsoft.com/signin/113614_952787156724_ACP_AWS_APP/3a5a118a-eea1-46dd-84cb-4ba437a8bd25?tenantId=e0793d39-0939-496d-b129-198edd916feb) and sign in with your Accenture credentials. This grants access to the `952787156724` AWS account. You only need this when you don't already have a valid SSO session — the `aws login` step below will also open a browser tab if one is required.

---

## Daily auth workflow

CodeArtifact tokens last **12 hours**. Run these two commands at the start of each work session (or whenever you get a 401):

```bash
# 1. Log in to AWS (opens a browser tab — select the correct account and role)
aws login

# 2. Write a CodeArtifact token into ~/.npmrc for the @riai scope
aws codeartifact login \
  --tool npm \
  --repository npm-internal \
  --domain riai \
  --domain-owner 952787156724 \
  --region us-east-1
```

The second command writes a scoped `_authToken` line into your **user-level** `~/.npmrc` automatically. You do not need to touch any project file.

After these two commands, `npm install` / `pnpm install` will resolve `@riai/*` packages from CodeArtifact for the next 12 hours.

---

## Consumer project .npmrc

Add a `.npmrc` at the root of your project (or in the sub-directory that runs `npm install`) to route the `@riai` scope to CodeArtifact:

```ini
# Route @riai/* packages to the internal CodeArtifact registry.
# All other packages continue to resolve from the public npm registry.
#
# Auth is managed separately — do NOT commit tokens here:
#   Local dev: run the daily auth commands above
#   CI:        add aws codeartifact login before npm ci / pnpm install
@riai:registry=https://riai-952787156724.d.codeartifact.us-east-1.amazonaws.com/npm/npm-internal/
```

**Do not** add an `_authToken` line to the project `.npmrc`. If a token is present in the project file it overrides the user-level `~/.npmrc` value — an empty token causes a 401 for everyone who hasn't set the env var.

---

## CI / GitHub Actions

In CI, authenticate before the install step using OIDC (no stored secrets needed). The IAM role `arn:aws:iam::952787156724:role/github-actions-ecr-push` already has the required CodeArtifact permissions.

```yaml
- name: Configure AWS credentials (OIDC)
  uses: aws-actions/configure-aws-credentials@v4
  with:
    role-to-assume: arn:aws:iam::952787156724:role/github-actions-ecr-push
    aws-region: us-east-1

- name: Authenticate npm with CodeArtifact
  run: |
    aws codeartifact login \
      --tool npm \
      --repository npm-internal \
      --domain riai \
      --domain-owner 952787156724 \
      --region us-east-1

- name: Install dependencies
  run: npm ci   # or: pnpm install --frozen-lockfile
```

The job also needs `permissions: id-token: write` to use OIDC.

---

## Troubleshooting

**`Unable to parse config file: ~/.aws/credentials`**
A corrupt or malformed `~/.aws/credentials` file. Open it in a text editor and look for truncated section headers (e.g. `[profile %`). Remove any malformed lines. If there are no active profiles you rely on, it is safe to delete the file entirely — `aws configure sso` stores config in `~/.aws/config`, not credentials.

**`aws: error: argument operation: Invalid choice: 'login'`**
Your AWS CLI is too old. Follow the upgrade steps under [Prerequisites](#prerequisites).

**`401 Unauthorized` from npm/pnpm during install**
Your CodeArtifact token has expired (12-hour TTL). Re-run both daily auth commands. Also confirm the project `.npmrc` does not contain a stale `_authToken` that overrides your user-level token.

**`No profiles found in ~/.aws/config`**
Run `aws login` again — it will open the browser and re-create the session.
