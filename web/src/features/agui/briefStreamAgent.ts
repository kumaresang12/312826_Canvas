/**
 * BriefStreamAgent — HttpAgent subclass that sends UMP's CreateBriefRequest
 * body shape ({ projectId, prompt }) instead of the default RunAgentInput.
 *
 * Rationale: UMP's /v1/briefs:stream endpoint shares the request schema with
 * the existing REST /v1/briefs handler — same canon enrichment path, just
 * different wire-out. Keeping the request body identical between the two
 * means the streaming path is a pure delivery-channel change, not a new API.
 *
 * The SSE response is parsed by the base HttpAgent unchanged — that's the
 * whole point of using @ag-ui/client: spec-compliant event validation +
 * automatic JSON-Patch application to agent state.
 */

import { HttpAgent, type HttpAgentConfig, type RunAgentInput } from '@ag-ui/client';

export interface BriefStreamAgentConfig extends HttpAgentConfig {
  /** Stays static across runs — the project we're authoring the brief in. */
  projectId: string;
  /** Initial prompt; overridable per-run via `forwardedProps.prompt`. */
  prompt: string;
}

export class BriefStreamAgent extends HttpAgent {
  projectId: string;
  prompt: string;

  constructor(config: BriefStreamAgentConfig) {
    super(config);
    this.projectId = config.projectId;
    this.prompt = config.prompt;
  }

  /**
   * Override the default body serialization. The base HttpAgent sends a
   * full RunAgentInput; UMP's endpoint expects the existing
   * CreateBriefRequest contract: `{ projectId, prompt }`.
   *
   * `forwardedProps.prompt` (if set) wins over the constructor default,
   * so the same agent instance can be reused for follow-up runs.
   */
  protected requestInit(input: RunAgentInput): RequestInit {
    const forwardedPrompt = (input.forwardedProps as { prompt?: string } | undefined)?.prompt;
    return {
      method: 'POST',
      // Cookie-based BFF auth (RIAI-5824): send `canvas_bff_session` so the
      // canvas-backend UMP proxy can inject the upstream Bearer for the stream,
      // matching the REST path in ump-api.ts.
      credentials: 'include',
      headers: {
        ...this.headers,
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify({
        projectId: this.projectId,
        prompt: forwardedPrompt ?? this.prompt,
      }),
      signal: this.abortController.signal,
    };
  }
}
