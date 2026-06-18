/**
 * chat/backend — the RIAI backend client.
 *
 * This is the concrete implementation of the chat transport port and the
 * journey API port, parameterised by a backend config. It is the ONE place
 * that knows the RIAI backend's wire shape (streaming, journey-details).
 *
 * An external integrator gives `<ChatJourney backend={config} chatId={id} />`,
 * and under the hood this client talks to that backend. Here it's mock-backed
 * (no real HTTP) but shaped exactly like the real thing: `createRiaiBackend`
 * takes the config and returns the two ports the brains depend on.
 *
 * Swapping the mock for real SSE-over-fetch + real HTTP happens HERE only.
 */
import type { ChatTransport, SendInput, TransportEvent, SystemDirective } from './core';
import type { JourneyApi } from './journey';
import type { JourneyDetailsResponse } from './journey';
import type { MessagePart } from './contracts';

export interface RiaiBackendConfig {
  /** Base URL of the universal RIAI orchestrator backend. */
  baseUrl: string;
  /** Bearer token / API key for the integrating client. */
  token?: string;
  /** Artificial latency + typing speed, for the demo only. */
  simulate?: { tokenIntervalMs?: number; journeyLatencyMs?: number };
}

export interface RiaiBackend {
  transport: ChatTransport;
  journeyApi: JourneyApi;
}

const DEMO_JOURNEY_ID = "journey-demo-1";

interface ReplyPlan {
  parts: MessagePart[];
  directive?: SystemDirective;
}

/** PURE: given user text, decide the reply + the journey directive. (Tested.) */
export function planReply(userText: string): ReplyPlan {
  const t = userText.toLowerCase();
  if (/(journey|roadmap|strateg|\bplan\b|migrat)/.test(t)) {
    return {
      parts: [
        { kind: "text", text: "I've drafted a strategy journey and opened it on the canvas. Refine any phase from here." },
        { kind: "link", url: `https://riai.example/journeys/${DEMO_JOURNEY_ID}`, label: "Open journey" },
      ],
      directive: { type: "journey_created", journeyId: DEMO_JOURNEY_ID },
    };
  }
  if (/(steps|break.*down|how do|outline)/.test(t)) {
    return {
      parts: [{ kind: "text", text: "Here's a quick outline — I've sketched it on the canvas as a preview." }],
      directive: {
        type: "steps_detected",
        steps: [
          { stepNo: 1, stepName: "Discovery" },
          { stepNo: 2, stepName: "Design", prerequisite: "Step: 1" },
          { stepNo: 3, stepName: "Build", prerequisite: "Step: 2" },
          { stepNo: 4, stepName: "Launch", prerequisite: "Step: 3" },
        ],
      },
    };
  }
  if (/(explain|what is|why|tell me about|\bask\b)/.test(t)) {
    return {
      parts: [{ kind: "text", text: "I've put an explainer on the canvas." }],
      directive: {
        type: "ask_mode_context",
        title: "Explainer",
        markdown: "## Summary\n\nThis is an **ask-mode** response — rendered on the canvas as a document rather than a graph.\n\n- It reuses the exact same chat→canvas seam\n- The canvas just chose a different view for this event type",
      },
    };
  }
  return { parts: [{ kind: "text", text: "Got it. Try asking for a journey, asking for the steps, or asking me to explain something — and watch the canvas react." }] };
}

const CANNED_JOURNEY: JourneyDetailsResponse = {
  journey_id: DEMO_JOURNEY_ID,
  journey_title: "Cloud Migration Strategy",
  phases: [
    { phase_id: "p1", title: "Assess", order: 0 },
    { phase_id: "p2", title: "Plan", order: 1 },
    { phase_id: "p3", title: "Migrate", order: 2 },
  ],
  steps: [
    { step_id: "s1", step_name: "Inventory workloads", phase_id: "p1", definition_status: "defined" },
    { step_id: "s2", step_name: "Assess dependencies", phase_id: "p1", prerequisite_step_id: "s1", definition_status: "defined" },
    { step_id: "s3", step_name: "Design target architecture", phase_id: "p2", prerequisite_step_id: "s2", definition_status: "defined" },
    { step_id: "s4", step_name: "Build landing zone", phase_id: "p3", prerequisite_step_id: "s3", definition_status: "draft" },
    { step_id: "s5", step_name: "Cutover & validate", phase_id: "p3", prerequisite_step_id: "s4", definition_status: "draft" },
  ],
};

/**
 * Build the RIAI backend client for a given config. In production this would
 * wire SSE-over-fetch (`POST {baseUrl}/v1/chat-sessions/{chatId}/stream`) and
 * an HTTP client (`GET {baseUrl}/v1/journeys/{id}`). Here it's simulated.
 */
export function createRiaiBackend(config: RiaiBackendConfig): RiaiBackend {
  const tokenInterval = config.simulate?.tokenIntervalMs ?? 22;
  const journeyLatency = config.simulate?.journeyLatencyMs ?? 350;

  const transport: ChatTransport = {
    send({ text, assistantMessageId }: SendInput, onEvent: (e: TransportEvent) => void) {
      const plan = planReply(text);
      onEvent({ type: "stream_start", messageId: assistantMessageId, at: Date.now() });
      const textPart = plan.parts.find((p): p is Extract<MessagePart, { kind: "text" }> => p.kind === "text");
      const words = textPart ? textPart.text.split(" ") : [];
      let i = 0;
      let cancelled = false;

      const finish = () => {
        if (cancelled) return;
        for (const p of plan.parts) {
          if (p.kind === "link") onEvent({ type: "link", messageId: assistantMessageId, url: p.url, label: p.label });
        }
        onEvent({ type: "stream_end", messageId: assistantMessageId });
        if (plan.directive) onEvent({ type: "system", directive: plan.directive });
      };

      const timer = setInterval(() => {
        if (cancelled) return clearInterval(timer);
        if (i >= words.length) {
          clearInterval(timer);
          return finish();
        }
        const chunk = (i === 0 ? "" : " ") + words[i];
        i += 1;
        onEvent({ type: "content", messageId: assistantMessageId, text: chunk });
      }, tokenInterval);

      return { cancel: () => { cancelled = true; clearInterval(timer); } };
    },
  };

  const journeyApi: JourneyApi = {
    getJourneyDetails(journeyId: string) {
      return new Promise((resolve) => setTimeout(() => resolve({ ...CANNED_JOURNEY, journey_id: journeyId }), journeyLatency));
    },
  };

  return { transport, journeyApi };
}
