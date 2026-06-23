# Testing Strategy Questions

> Camilo flagged visual regression tooling as an open decision (D5, highest risk at the "primitive swap" step).
> Unit and architecture tests are in place. These questions cover what comes next.

---

## Visual Regression (Camilo D5)

- [ ] **Is visual regression testing a CI requirement?**  
  Camilo recommended Playwright snapshot tests (in-repo, no external service) as the lowest-friction option. Chromatic and Percy were listed as alternatives. Before setting any of this up: is visual regression testing actually required, or is it a nice-to-have?

- [ ] **If yes — who reviews visual diffs?**  
  Playwright snapshots fail the build on visual change, requiring a developer to update the snapshot. Chromatic/Percy send diffs to a review UI. The right choice depends on team workflow. Who would be reviewing and approving visual changes?

- [ ] **At what point does visual regression add value?**  
  Right now `@riai/canvas-ui` has no real components — just a placeholder. Visual regression tests on a placeholder are wasted effort. The right trigger is: "we have a stable component that multiple teams depend on and we don't want it to silently change." Are we there yet?

---

## Coverage Requirements

- [ ] **Is there a code coverage target?**  
  Currently there's no coverage threshold enforced in CI. Camilo didn't specify a number. Is there a target (e.g. 80% line coverage) that the team/client expects?

- [ ] **Are integration tests (browser-level) required in CI?**  
  There is a `vitest.integration.config.ts` in the shell. Currently the integration test suite is not populated. Is end-to-end / integration testing a hard requirement for the delivery, or is unit + architecture coverage sufficient for Phase 1 sign-off?

---

## E2E Testing

- [ ] **Is Playwright E2E testing in scope?**  
  Camilo mentioned Playwright for visual regression specifically. It could also be used for full E2E flow testing. Is E2E testing in scope for this engagement, and if so, what flows need to be covered?
