# Canvas Guardrails

Content-validation layer built on
[NVIDIA NeMo Guardrails](https://github.com/NVIDIA-NeMo/Guardrails), running
in front of every chat message (`POST /v1/chat-sessions/{id}/stream`) and every
uploaded document (`POST /artifacts/upload`).

The self-check rails call **the same LiteLLM proxy and model that BFF already
uses** for the chat itself (`LLM_PROXY_URL` / `LLM_PROXY_API_KEY` /
`LLM_MODEL_NAME`). No separate credentials or models — if BFF can chat,
guardrails can run.

**All rules are LLM-driven.** There are no regex / Presidio / pattern-matching
heuristics. Every check — PII, injection, jailbreak, invisible characters,
oversized inputs, context switches, confidentiality — runs through the
classifier prompts in `prompt/prompts.yml` and `doc/prompts.yml`. The runner
adds only operational logic (session disengagement counter, soft-confirmation
flow for context switches and confidential acknowledgements, audit logging).

## Layout

The two scopes are physically separate bundles because NeMo Guardrails 0.17
has no per-call mechanism to subset which input flows run. Two bundles =
two independent `LLMRails` instances, no cross-contamination of chat rules
over document content or vice versa.

```
guardrails/
  prompt/        # chat-prompt scope
    config.yml
    prompts.yml
    rails.co
  doc/           # document-upload scope
    config.yml
    prompts.yml
    rails.co
  __init__.py    # get_prompt_rails() / get_doc_rails() + warmup()
  runner.py      # check_user_prompt() / check_document()
  extractors.py  # extract_text() for PDF / DOCX / XLSX / CSV / TXT
```

Within each bundle:

| File          | Purpose                                                      |
|---------------|--------------------------------------------------------------|
| `config.yml`  | LLM provider + which Colang flows run as input rails.        |
| `prompts.yml` | One prompt per rule-set, returning a strict JSON schema.     |
| `rails.co`    | Colang flows that read the JSON and surface a rule name.     |

## Adding a new rule (no Python change required)

1. Open the right bundle's `prompts.yml` (`prompt/` for chat rules, `doc/` for
   document rules).
2. Append one boolean field to the relevant prompt's JSON schema. Use a
   stable snake_case name describing the *failure* condition
   (e.g. `mentions_pii`).
3. Open the same bundle's `rails.co` and add a matching bot-intent definition
   + flow branch:
   ```
   define bot doc_mentions_pii
     "doc_mentions_pii"

   define flow doc_classifier
     ...existing branches...
     if $result.mentions_pii
       bot doc_mentions_pii
       stop
   ```
4. Done. The rule name in the bot-intent utterance is what surfaces in API
   responses and `rail.decision` logs — keep it stable.

## Wiring knobs (via env / Settings)

| Setting                       | Default                                  | What it does                                                                |
|-------------------------------|------------------------------------------|-----------------------------------------------------------------------------|
| `guardrails_input_enabled`    | `true`                                   | Run input rails on chat messages.                                           |
| `guardrails_doc_enabled`      | `true`                                   | Run input rails on uploaded documents.                                      |
| `guardrails_enforce`          | `false`                                  | Shadow mode by default. Flip to `true` to block rejected requests.          |
| `guardrails_enforced_rules`   | `[]`                                     | When global enforce is off, still block these specific rule names.          |
| `guardrails_prompt_config_path` | `src/app/guardrails/prompt`            | Where the chat-prompt bundle lives.                                          |
| `guardrails_doc_config_path`    | `src/app/guardrails/doc`               | Where the document-upload bundle lives.                                      |
| `guardrails_max_doc_chars`    | `6000`                                   | Max chars of extracted document text passed to rails (sampled head/mid/tail). |

## Rollout

1. Deploy with `guardrails_enforce=false`. Watch `rail.decision` log lines
   (`rule_violated` field) for a week to measure the false-positive rate per
   rule.
2. Enable rules one at a time via `guardrails_enforced_rules=["prompt_injection"]`,
   starting with the cheapest / least controversial rules.
3. Once stable, set `guardrails_enforce=true` to enforce every rule.

## Failure modes (by design)

- **Scanned PDFs / legacy `.doc` / `.xls`**: `extract_text` returns an empty
  result. We log `extraction: empty` and *fail open* — the upload is allowed
  but the artifact row carries `content_rails_status = skipped_no_text` for
  downstream review. Failing closed would punish users for a parser limit.
- **Rails LLM error / timeout**: we log a structured error and *fail open* in
  shadow mode; in enforce mode we surface a 503-equivalent reject so the user
  retries rather than silently being scanned.
