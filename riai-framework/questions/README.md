# Open Questions

This folder contains questions that need stakeholder answers **before we implement anything in that area**.

The pattern: if we're about to build something and we don't have the requirement, we stop, drop the question here, and continue with work we *do* have clarity on.

## How to use this

Each file covers a topic area. Questions are marked with:

- `[ ]` — unanswered, blocks future work
- `[x]` — answered (answer is written inline)
- `[~]` — partially answered / assumed for now, revisit when confirmed

When a question is answered, update the file with the answer and the date — don't delete the question.

## Files

| File | Topic |
|------|-------|
| [component-library.md](./component-library.md) | `@riai/canvas-ui` strategy, Storybook, design system ownership |
| [plugin-model.md](./plugin-model.md) | Plugin loading, discovery, auth gating, Phase 2 triggers |
| [design-language.md](./design-language.md) | Per-plugin visual identity, UMP-Brief Figma, token ownership |
| [testing-strategy.md](./testing-strategy.md) | Visual regression, CI requirements, coverage expectations |
| [backend-security.md](./backend-security.md) | BFF auth enforcement, cookie config, CSP, audit logging |
