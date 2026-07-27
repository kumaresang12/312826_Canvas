import type {
  ChatSessionHistoryMessage,
} from "../api/session-api";
import { extractMetadataFromText } from "../llm-form-engine/formMetadataParser";
import { isHydratedMcpAssistantPayload } from "../mcp/hooks/useMcpParser";

import { parseLinkContent } from "../utils/parseLinkContent";

import { normalizeDurationSeconds } from "./duration";
import type { ChatMessage, MessagePart, LinkItem } from "./sessionTypes";

function normalizeHistoryMessageType(apiType: string | undefined): string {
  return (apiType ?? "").toLowerCase().replace(/_/g, "-");
}

function isHistoryApiMcpUiType(apiType: string | undefined): boolean {
  return normalizeHistoryMessageType(apiType) === "mcp-ui";
}

/** Journey JSON rows are persisted for canvas/backend; hide from chat transcript. */
export function isJourneyJsonHistoryMessage(
  apiMessage: ChatSessionHistoryMessage,
): boolean {
  return normalizeHistoryMessageType(apiMessage.type) === "journey-json";
}

/** Project-context system rows are injected for LLM context only; hide from chat transcript. */
function isProjectContextSystemMessage(
  apiMessage: ChatSessionHistoryMessage,
): boolean {
  return normalizeHistoryMessageType(apiMessage.type) === "project-context";
}

/** Remediate bootstrap prompts are internal context payloads; keep out of UI transcript. */
function isRemediateContextHistoryMessage(
  apiMessage: ChatSessionHistoryMessage,
): boolean {
  return normalizeHistoryMessageType(apiMessage.type) === "remediate-context";
}

/**
 * `workflow_id`, `execution_payload`, `conversation_summary`, and `conversation_title`
 * rows are persisted only so Integration Hub can replay/summarize them; they carry no
 * user-facing content. Hide from the chat transcript.
 */
function isInternalIhReplayHistoryMessage(
  apiMessage: ChatSessionHistoryMessage,
): boolean {
  const type = normalizeHistoryMessageType(apiMessage.type);
  return (
    type === "workflow-id" ||
    type === "execution-payload" ||
    type === "conversation-summary" ||
    type === "conversation-title"
  );
}

function getMcpUiExtraFromHistory(
  msg: ChatSessionHistoryMessage,
): string | undefined {
  const s = (msg["mcp-ui"] ?? msg.mcp_ui ?? "").trim();
  return s || undefined;
}

/** Return the most recent `flow_name` from any `journey_source` row, or null. */
export function extractFlowNameFromHistory(
  msgs: ChatSessionHistoryMessage[],
): string | null {
  for (let i = msgs.length - 1; i >= 0; i--) {
    if (normalizeHistoryMessageType(msgs[i].type) !== "journey-source") continue;
    const raw = (msgs[i].content ?? "").trim();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as { flow_name?: unknown };
      if (typeof parsed?.flow_name === "string" && parsed.flow_name.trim()) {
        return parsed.flow_name.trim();
      }
    } catch {
      /* ignore unparseable */
    }
  }
  return null;
}

/** Build a `request_id → submitted_inputs` map from history. */
export function buildHitlSubmissionMap(
  msgs: ChatSessionHistoryMessage[],
): Map<string, Record<string, unknown>> {
  const out = new Map<string, Record<string, unknown>>();
  for (const m of msgs) {
    if (normalizeHistoryMessageType(m.type) !== "hitl-response") continue;
    const mcp = (m["mcp-ui"] ?? m.mcp_ui ?? "").trim();
    if (!mcp) continue;
    try {
      const parsed = JSON.parse(mcp) as {
        _hitl?: { request_id?: string; submitted_inputs?: Record<string, unknown> };
      };
      const hitl = parsed?._hitl;
      if (hitl?.request_id && hitl.submitted_inputs && typeof hitl.submitted_inputs === "object") {
        out.set(hitl.request_id, hitl.submitted_inputs);
      }
    } catch {
      /* ignore unparseable */
    }
  }
  return out;
}

function getArtifactTypeFromFileName(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase();
  if (!ext) return "file";
  if (ext === "ppt" || ext === "pptx") return "ppt";
  if (ext === "doc" || ext === "docx") return "docx";
  if (ext === "pdf") return "pdf";
  if (ext === "xls" || ext === "xlsx") return "xlsx";
  return ext;
}

/** Assistant rows that are JSON but not MCP forms (canvas / journey payloads). */
function isAssistantHistoryTypeExcludedFromMcpHeuristic(
  apiType: string | undefined,
): boolean {
  if (!apiType) return false;
  const n = apiType.toLowerCase().replace(/_/g, "-");
  return (
    n === "journey-json" ||
    n === "journey-run-content" ||
    n === "visualization" ||
    n === "conversation-title"
  );
}

// -----------------------------------------------------------------------------
// Canvas data helpers
// -----------------------------------------------------------------------------

/** Extract the first # heading from markdown, falling back to the first non-empty line. */
export function extractMarkdownTitle(md: string): string {
  if (!md) return "";
  for (const line of md.split("\n")) {
    const stripped = line.trim();
    if (stripped.startsWith("#")) {
      return stripped.replace(/^#+\s*/, "").trim();
    }
  }
  for (const line of md.split("\n")) {
    const stripped = line.trim();
    if (stripped) return stripped.slice(0, 80);
  }
  return "";
}

// -----------------------------------------------------------------------------
// Stream / markdown formatting
// -----------------------------------------------------------------------------

export const BULLET_LINE_START_TOKENS = new Set(["- ", "-- ", "— "]);
export const PHASE_HEADING_START_PATTERN = /^\*\*Phase\b/i;
export const CONVERSATION_TITLE_FIELD_PATTERN =
  /<field\b[^>]*name="ConversationTitle"[^>]*value="([^"]+)"[^>]*\/?>(?:<\/field>)?/gi;

// IH internal tool-use markup that should never be shown to the user.
const IH_READ_FILE_PATTERN = /<read_file\b[^>]*>[\s\S]*?<\/read_file>/gi;

/**
 * Ensures streamed chunks are formatted for markdown (newlines before bullets, phase headings).
 */
export function ensureChunkFormattingForMarkdown(
  chunk: string,
  existingText: string,
): string {
  let formattedChunk = chunk;

  if (BULLET_LINE_START_TOKENS.has(formattedChunk)) {
    if (!existingText || existingText.endsWith("\n")) {
      return formattedChunk;
    }
    formattedChunk = `\n${formattedChunk}`;
  }

  if (
    formattedChunk.trimStart().startsWith("\u2014") &&
    existingText &&
    !existingText.endsWith("\n")
  ) {
    formattedChunk = `\n${formattedChunk}`;
  }

  const trimmedChunk = formattedChunk.trimStart();
  if (!PHASE_HEADING_START_PATTERN.test(trimmedChunk)) {
    return formattedChunk;
  }

  if (!existingText) {
    return formattedChunk;
  }

  const endsWithBlankLine = /\n\s*\n\s*$/.test(existingText);
  if (endsWithBlankLine) {
    return formattedChunk;
  }

  return existingText.endsWith("\n")
    ? `\n${formattedChunk}`
    : `\n\n${formattedChunk}`;
}

export function extractConversationTitleValues(chunk: string): string[] {
  if (!chunk) return [];
  const titles: string[] = [];
  for (const match of chunk.matchAll(CONVERSATION_TITLE_FIELD_PATTERN)) {
    const title = match[1]?.trim();
    if (title) titles.push(title);
  }
  return titles;
}

export function stripConversationTitleFields(chunk: string): string {
  if (!chunk) return chunk;
  return chunk
    .replace(CONVERSATION_TITLE_FIELD_PATTERN, "")
    .replace(IH_READ_FILE_PATTERN, "");
}

/**
 * Get the conversation title from hydrated session messages (e.g. after resume).
 * 1) Scans metadata parts for a field with id "ConversationTitle".
 * 2) If not found (e.g. only last metadata block is in parts, or parser didn't include it), scans raw message content with the same regex used in streaming.
 * Returns the last occurrence so the most recent title wins.
 */
export function getConversationTitleFromSessionMessages(
  messages: ChatMessage[],
): string | null {
  if (!messages?.length) return null;

  // 1) From parsed metadata parts
  for (let i = messages.length - 1; i >= 0; i--) {
    const parts = messages[i].parts?.filter(
      (p): p is MessagePart & { type: "metadata" } => p.type === "metadata",
    );
    if (!parts?.length) continue;
    for (const p of parts) {
      const meta = p.value;
      const field = meta?.fields?.find((f) => f.id === "ConversationTitle");
      const v = field?.value;
      if (typeof v === "string" && v.trim()) return v.trim();
    }
  }

  // 2) Fallback: scan raw content (same as streaming) so we find title even when it's in a metadata block we didn't parse into parts (e.g. we only push the last block per message)
  let lastTitle: string | null = null;
  for (let i = 0; i < messages.length; i++) {
    const content = messages[i].content;
    if (typeof content !== "string" || !content) continue;
    const titles = extractConversationTitleValues(content);
    if (titles.length > 0) lastTitle = titles[titles.length - 1]?.trim();
  }
  return lastTitle ?? null;
}

// -----------------------------------------------------------------------------
// History → ChatMessage
// -----------------------------------------------------------------------------

/**
 * True when the history message is only the ProjectInit HIDDEN metadata (no visible content).
 * Such messages are not rendered in the general flow; we skip them when hydrating from history too.
 */
export function isProjectInitHiddenOnlyMessage(
  apiMessage: ChatSessionHistoryMessage,
): boolean {
  const content = (apiMessage.content ?? "").trim();
  if (!content) return false;
  return /^<metadata>\s*<field\s+name="ProjectInit"\s+type="HIDDEN"\s+value="true"\s*\/?>\s*<\/metadata>$/is.test(
    content,
  );
}

/** Derive display file name from document_path (last segment after /). */
function fileNameFromDocumentPath(documentPath: string | undefined): string {
  if (!documentPath || !documentPath.trim()) return "document";
  const segments = documentPath.trim().split("/").filter(Boolean);
  return segments.length > 0 ? segments[segments.length - 1] : "document";
}

/**
 * The initial journey-plan array is persisted inside the assistant welcome
 * message for IH replay. It is canvas context, not user-facing chat text.
 */
function stripWelcomeJourneyPlanForDisplay(
  content: string,
  apiMessage: ChatSessionHistoryMessage,
): string {
  if (
    apiMessage.role !== "assistant" ||
    normalizeHistoryMessageType(apiMessage.type) !== "chat-message"
  ) {
    return content;
  }

  const match = content.match(
    /^(Welcome! You are exploring [\s\S]*?)\s*```json\s*([\s\S]*?)\s*```\s*$/,
  );
  if (!match) return content;

  try {
    const plan = JSON.parse(match[2]);
    if (
      Array.isArray(plan) &&
      plan.length > 0 &&
      plan.every(
        (step) =>
          typeof step === "object" && step !== null && "Step No." in step,
      )
    ) {
      return match[1].trim();
    }
  } catch {
    // Keep the original message if the fenced content is not a journey plan.
  }

  return content;
}

function buildChatMessageFromHistoryContent(
  apiMessage: ChatSessionHistoryMessage,
): ChatMessage {
  const content = stripWelcomeJourneyPlanForDisplay(
    (apiMessage.content ?? "").replace(IH_READ_FILE_PATTERN, ""),
    apiMessage,
  );
  const { cleanText, metadata } = extractMetadataFromText(content);
  const parts: MessagePart[] = [];
  if (cleanText.trim()) {
    parts.push({ type: "text", value: cleanText.trim() });
  }
  if (metadata?.metadata) {
    parts.push({ type: "metadata", value: metadata.metadata });
  }
  return {
    id: apiMessage.message_id,
    role: apiMessage.role,
    content,
    parts: parts.length > 0 ? parts : undefined,
    timestamp: new Date(apiMessage.created_at),
    timeTakenSeconds: normalizeDurationSeconds(apiMessage.time_taken_ms),
    isFinal: true,
  };
}

/**
 * Map one history API row to one or more ChatMessages (same ordering as live stream: prose, then MCP_UI).
 * - `mcp-ui` / `mcp_ui` beside `content` → assistant text bubble + separate MCP_UI message.
 * - `type: journey_json` → skip (not shown in chat).
 * - Propagates `is_draft` onto ChatMessage.isDraft for unsaved-version gating.
 */
export function historyApiMessageToChatMessages(
  apiMessage: ChatSessionHistoryMessage,
  hitlSubmissions?: Map<string, Record<string, unknown>>,
): ChatMessage[] {
  const mapped = mapHistoryApiMessageToChatMessages(apiMessage, hitlSubmissions);
  if (!apiMessage.is_draft) return mapped;
  return mapped.map((m) => ({ ...m, isDraft: true }));
}

function mapHistoryApiMessageToChatMessages(
  apiMessage: ChatSessionHistoryMessage,
  hitlSubmissions?: Map<string, Record<string, unknown>>,
): ChatMessage[] {
  const content = apiMessage.content ?? "";

  if (normalizeHistoryMessageType(apiMessage.type) === "hitl-response") {
    return [];
  }

  if (apiMessage.type === "document") {
    const documentPath = apiMessage.document_path ?? "";
    const fileName = fileNameFromDocumentPath(documentPath || undefined);
    const bucketName = apiMessage.minio_bucket_name ?? "";
    const artifactType = getArtifactTypeFromFileName(fileName);

    // Artifact generated by tools service — render as artifact card (presign on demand)
    if (apiMessage.source === "tools") {
      return [
        {
          id: apiMessage.message_id,
          role: "assistant" as const,
          type: "artifact" as const,
          artifactType,
          content: apiMessage.content ?? "",
          fileName,
          ...(bucketName && documentPath
            ? { minioBucketName: bucketName, documentPath }
            : {}),
          timestamp: new Date(apiMessage.created_at),
          isFinal: true,
        },
      ];
    }

    return [
      {
        id: apiMessage.message_id,
        role: apiMessage.role as "user" | "assistant" | "system",
        content: "",
        fileUploads: [
          {
            fileName,
            uploading: false,
            ...(bucketName && documentPath
              ? { minioBucketName: bucketName, documentPath }
              : {}),
          },
        ],
        timestamp: new Date(apiMessage.created_at),
        isFinal: true,
      },
    ];
  }

  if (isJourneyJsonHistoryMessage(apiMessage)) {
    return [];
  }

  if (isProjectContextSystemMessage(apiMessage)) {
    return [];
  }

  if (isRemediateContextHistoryMessage(apiMessage)) {
    return [];
  }

  if (isInternalIhReplayHistoryMessage(apiMessage)) {
    return [];
  }

  if (normalizeHistoryMessageType(apiMessage.type) === "journey-source") {
    return [];
  }

  // system_generated rows carry reasoning/chain-of-thought data; they are
  // processed separately by mergeHistoryChainOfThought and must not appear
  // as visible chat bubbles (mirrors the streaming path where these events
  // are routed to reasoningThread, never to message content).
  if (normalizeHistoryMessageType(apiMessage.type) === "system-generated") {
    return [];
  }

  const role = apiMessage.role as "user" | "assistant" | "system";
  const mcpExtra = getMcpUiExtraFromHistory(apiMessage);

  if (role === "assistant" && mcpExtra) {
    // mdRenderer payloads belong to the canvas panel, not the chat box.
    // Skip adding them as a chat MCP_UI message — the canvas restores them
    // via the llm-system-event dispatched in sessionInitResume.
    // Attach canvasData so ChatPanel can render the canvas button.
    try {
      const parsed = JSON.parse(mcpExtra) as {
        uiKind?: string;
        title?: string;
        data?: { markdown?: string };
      };
      if (parsed.uiKind === "mdRenderer") {
        const md = parsed.data?.markdown ?? "";
        const title = parsed.title || extractMarkdownTitle(md) || "Details";
        const sourceEntry = {
          subject: "Source",
          content: "LLM",
          kind: "journey_source" as const,
        };
        const baseMsg = content.trim()
          ? buildChatMessageFromHistoryContent(apiMessage)
          : null;
        if (baseMsg) {
          return [
            {
              ...baseMsg,
              canvasData: { kind: "ask", title, markdown: md },
              reasoningThread: [
                ...(baseMsg.reasoningThread ?? []),
                sourceEntry,
              ],
            },
          ];
        }
        // No prose content — synthesise a minimal message just for the canvas button
        return [
          {
            id: apiMessage.message_id,
            role: "assistant" as const,
            content: "",
            timestamp: new Date(apiMessage.created_at),
            isFinal: true,
            canvasData: { kind: "ask", title, markdown: md },
            reasoningThread: [sourceEntry],
          },
        ];
      }
    } catch {
      /* fall through to default handling */
    }

    const out: ChatMessage[] = [];
    if (content.trim()) {
      out.push(buildChatMessageFromHistoryContent(apiMessage));
    }
    const mcpMsg: ChatMessage = {
      id: `${apiMessage.message_id}-mcp`,
      role: "assistant",
      type: "MCP_UI",
      content: mcpExtra,
      timestamp: new Date(apiMessage.created_at),
      isFinal: true,
      isStreaming: false,
    };
    if (hitlSubmissions && hitlSubmissions.size > 0) {
      try {
        const parsed = JSON.parse(mcpExtra) as {
          _hitl?: { request_id?: string };
        };
        const reqId = parsed?._hitl?.request_id;
        if (reqId && hitlSubmissions.has(reqId)) {
          mcpMsg.submittedInputs = hitlSubmissions.get(reqId);
        }
      } catch {
        /* ignore unparseable mcp_ui */
      }
    }
    out.push(mcpMsg);
    return out;
  }

  const trimmed = content.trim();
  if (
    role === "assistant" &&
    trimmed &&
    !isAssistantHistoryTypeExcludedFromMcpHeuristic(apiMessage.type) &&
    (isHistoryApiMcpUiType(apiMessage.type) ||
      isHydratedMcpAssistantPayload(trimmed))
  ) {
    return [
      {
        id: apiMessage.message_id,
        role: "assistant",
        type: "MCP_UI",
        content: trimmed,
        timestamp: new Date(apiMessage.created_at),
        isFinal: true,
        isStreaming: false,
      },
    ];
  }

  return [buildChatMessageFromHistoryContent(apiMessage)];
}

export function versionHistoryMsgToChatMessage(
  apiMessage: ChatSessionHistoryMessage,
): ChatMessage[] {
  const base = historyApiMessageToChatMessages(apiMessage);
  return base.map((m) => ({
    ...m,
    ...(apiMessage.is_draft ? { isDraft: true } : {}),
    ...(apiMessage.version_tag ? { versionTag: apiMessage.version_tag } : {}),
  }));
}

export function getLatestHistoryAgentValue(
  rawMessages: ChatSessionHistoryMessage[],
): "Agent" | "Ask" | undefined {
  for (let i = rawMessages.length - 1; i >= 0; i--) {
    const message = rawMessages[i];

    // Skip non-chat messages (system events, visualizations, etc.) — they don't
    // carry mode info and shouldn't override the actual chat mode.
    const msgType = (message.type ?? "").toLowerCase().replace(/_/g, "-");
    const isNonChatMessage =
      msgType === "system-generated" ||
      msgType === "visualization" ||
      msgType === "conversation-title" ||
      msgType === "journey-json" ||
      msgType === "journey-run-content";
    if (isNonChatMessage) continue;

    if (typeof message.ask_mode === "boolean") {
      return message.ask_mode ? "Ask" : "Agent";
    }

    // Skip messages that have no explicit mode fields rather than defaulting to "Agent".
    // Project save confirmations and other untyped messages land here — skipping them
    // lets earlier messages (with ask_mode/chatMode set) determine the real mode.
    if (message.ask_mode == null && message.chatMode == null) {
      continue;
    }

    if (typeof message.chatMode !== "string") continue;

    const normalizedMode = message.chatMode.trim().toLowerCase();
    if (!normalizedMode) continue;

    if (normalizedMode === "ask") {
      return "Ask";
    }

    return "Agent";
  }

  return undefined;
}

export function getLatestHistoryModelValue(
  rawMessages: ChatSessionHistoryMessage[],
): string | undefined {
  for (let i = rawMessages.length - 1; i >= 0; i--) {
    const message = rawMessages[i];

    const msgType = (message.type ?? "").toLowerCase().replace(/_/g, "-");
    const isNonChatMessage =
      msgType === "system-generated" ||
      msgType === "visualization" ||
      msgType === "conversation-title" ||
      msgType === "journey-json" ||
      msgType === "journey-run-content";
    if (isNonChatMessage) continue;

    const modelUsed = message.model_used?.trim();
    if (modelUsed) return modelUsed;

    const systemEvent = message.system_event;
    if (systemEvent && typeof systemEvent === "object") {
      const payloadModel = (systemEvent as { model?: unknown }).model;
      if (typeof payloadModel === "string" && payloadModel.trim()) {
        return payloadModel.trim();
      }
    }
  }

  return undefined;
}

/**
 * Scan raw history messages for `system_generated` rows that carry a `chain_of_thought`
 * array and attach those entries as `reasoningThread` on the first assistant ChatMessage
 * that follows each such row. Mirrors the streaming flow where reasoning events are emitted
 * just before the assistant reply.
 *
 * Call this after `flatMap(historyApiMessageToChatMessages)` so ChatMessage ids are resolved.
 */
export function mergeHistoryChainOfThought(
  rawMessages: ChatSessionHistoryMessage[],
  chatMessages: ChatMessage[],
): ChatMessage[] {
  if (!rawMessages.length || !chatMessages.length) return chatMessages;

  // Map assistant message_id → reasoning thread entries to attach
  type ReasoningEntry = {
    subject: string;
    content: string;
    kind?: "journey_source";
    mode?: string;
    model?: string;
    links?: LinkItem[];
    eventSource?: string;
  };
  const threadByMsgId = new Map<string, ReasoningEntry[]>();
  let pending: ReasoningEntry[] = [];

  for (const raw of rawMessages) {
    const cot = raw.chain_of_thought;
    if (
      raw.type === "system_generated" &&
      Array.isArray(cot) &&
      cot.length > 0
    ) {
      for (const entry of cot) {
        // Skip blank placeholder entries
        if (!entry.subject && !entry.content) continue;

        if (entry.subject?.toLowerCase() === "journey source") {
          // Mirror stream: push as Source entry with journey_source kind
          const content = entry.content ?? "";
          pending.push({
            subject: "Source",
            content,
            kind: "journey_source",
            eventSource: entry?.content ?? undefined,
            links: parseLinkContent(content),
          } as (typeof pending)[number]);
        } else {
          pending.push({
            subject: entry.subject ?? "",
            content: entry.content ?? "",
          });
        }
      }
    } else if (raw.role === "assistant") {
      // Also process chain_of_thought entries on the assistant message itself
      if (Array.isArray(cot) && cot.length > 0) {
        for (const entry of cot) {
          if (!entry.subject && !entry.content) continue;

          if (entry.subject?.toLowerCase() === "journey source") {
            const content = entry.content ?? "";
            pending.push({
              subject: "Source",
              content,
              kind: "journey_source",
              eventSource: entry?.content ?? undefined,
              links: parseLinkContent(content),
            } as (typeof pending)[number]);
          } else {
            pending.push({
              subject: entry.subject ?? "",
              content: entry.content ?? "",
            });
          }
        }
      }
      // Ensure a journey_source entry exists so Sources/Mode/Model render on
      // history load. Enrich (or seed) it with mode/model from the API row.
      if (raw.model_used) {
        const mode =
          raw.ask_mode === true
            ? "Ask"
            : raw.ask_mode === false
              ? "Agent"
              : undefined;
        const existing = pending.find(
          (e) => e.kind === "journey_source",
        );
        if (existing) {
          existing.mode = existing.mode ?? mode;
          existing.model = existing.model ?? raw.model_used ?? undefined;
          existing.eventSource = existing.eventSource ?? raw.eventSource ?? undefined;
          if (!existing.links?.length && existing.content) {
            existing.links = parseLinkContent(existing.content);
          }
        } else {
          pending.unshift({
            subject: "Source",
            content: "",
            kind: "journey_source",
            mode,
            model: raw.model_used,
            eventSource: raw.eventSource,
          } as (typeof pending)[number]);
        }
      }
      if (pending.length > 0) {
        // Mirror the live stream_end behaviour: append a synthetic "Done"
        // entry as the terminating marker on the reasoning thread.
        const hasDone = pending.some(
          (e) => e.subject?.trim().toLowerCase() === "done",
        );
        if (!hasDone) {
          pending.push({ subject: "Done", content: "" });
        }
        threadByMsgId.set(raw.message_id, pending);
        pending = [];
      }
    } else if (raw.role === "user") {
      pending = []; // reset on new user turn
    }
  }

  if (threadByMsgId.size === 0) return chatMessages;

  // Trailing block of "- [label](url)" or "[label](url)" lines (blank lines
  // allowed in between, may also start at beginning of the text) that backends
  // sometimes append to the assistant text on history load. Extract & strip so
  // they render as link cards inside the Sources panel instead of raw markdown
  // in the bubble.
  const TRAILING_LINK_BLOCK_RE =
    /(?:(?:^|\n)[ \t]*(?:[-*]\s*)?\[[^\]]+\]\([^)]+\)[ \t]*|\n[ \t]*)+\s*$/;

  return chatMessages.map((msg) => {
    const thread = threadByMsgId.get(msg.id);
    if (!thread) return msg;

    // Find the journey_source entry to attach links to.
    const sourceEntry = thread.find((e) => e.kind === "journey_source");
    if (!sourceEntry) {
      return { ...msg, reasoningThread: thread };
    }

    // Helper: extract trailing link block from a text, return {stripped, links}.
    const extract = (text: string) => {
      const m = text.match(TRAILING_LINK_BLOCK_RE);
      if (!m) return { stripped: text, links: [] as LinkItem[] };
      const links = parseLinkContent(m[0]);
      if (links.length === 0) return { stripped: text, links: [] as LinkItem[] };
      return { stripped: text.slice(0, m.index).trimEnd(), links };
    };

    let collected: LinkItem[] = [];
    let nextContent = msg.content;
    if (typeof nextContent === "string" && nextContent.trim()) {
      const r = extract(nextContent);
      collected = collected.concat(r.links);
      nextContent = r.stripped;
    }

    let nextParts = msg.parts;
    if (nextParts && nextParts.length > 0) {
      nextParts = nextParts
        .map((p) => {
          if (p.type !== "text" || typeof p.value !== "string") return p;
          const r = extract(p.value);
          if (r.links.length === 0) return p;
          collected = collected.concat(r.links);
          return { ...p, value: r.stripped };
        })
        .filter((p) => p.type !== "text" || (p.value ?? "").trim().length > 0);
    }

    if (collected.length === 0) {
      return { ...msg, reasoningThread: thread };
    }

    // Dedupe by URL and merge with any existing links on the source entry.
    const seen = new Set<string>();
    const merged: LinkItem[] = [];
    for (const l of [...(sourceEntry.links ?? []), ...collected]) {
      if (seen.has(l.url)) continue;
      seen.add(l.url);
      merged.push(l);
    }

    const nextThread = thread.map((e) =>
      e === sourceEntry ? { ...e, links: merged } : e,
    );

    return {
      ...msg,
      content: nextContent,
      ...(nextParts ? { parts: nextParts } : {}),
      reasoningThread: nextThread,
    };
  });
}

/**
 * Extract guardrails snap-back selection entries from history so ChatPanel can
 * restore `contextSelectionHistory` after a tab switch or login.
 */
export function extractSnapBackSelectionsFromHistory(
  msgs: ChatSessionHistoryMessage[],
): Array<{ id: string; label: string; timestamp: number }> {
  return msgs
    .filter((m) => m.type === "context_switch_snap_back")
    .map((m) => {
      const action = m.system_event?.action as string | undefined;
      const label =
        action === "new_project" ? "Selected: Create new project" : "Selected: Snap back";
      return {
        id: `sel-hist-${m.message_id}`,
        label,
        timestamp: new Date(m.created_at).getTime(),
      };
    });
}

/**
 * Scan raw history messages for `system_event` rows that carry `journey_created`
 * and attach `canvasData` (kind: 'journey') on the last assistant ChatMessage
 * that precedes each such event in history order.
 *
 * Call this after `mergeHistoryChainOfThought` so all other message mutations are done.
 */
export function mergeHistoryCanvasData(
  rawMessages: ChatSessionHistoryMessage[],
  chatMessages: ChatMessage[],
): ChatMessage[] {
  if (!rawMessages.length || !chatMessages.length) return chatMessages;

  // Walk raw messages in order; remember the id of the last assistant message seen.
  // When we encounter a system_event with journey_created, map that id → journeyId.
  const canvasDataByMsgId = new Map<string, ChatMessage["canvasData"]>();
  let lastAssistantMsgId: string | null = null;

  for (const raw of rawMessages) {
    // Only track assistant messages that actually appear in the chat transcript.
    // journey_json, system_generated, visualization are all filtered out of chatMessages.
    const normalizedType = (raw.type ?? "").toLowerCase().replace(/_/g, "-");
    const isVisibleAssistant =
      raw.role === "assistant" &&
      normalizedType !== "journey-json" &&
      normalizedType !== "journey-run-content" &&
      normalizedType !== "system-generated" &&
      normalizedType !== "visualization" &&
      normalizedType !== "conversation-title";
    if (isVisibleAssistant) {
      lastAssistantMsgId = raw.message_id;
    }

    // Check system_event on ANY message (system_generated rows carry journey_created)
    const sysEv = raw.system_event;
    if (sysEv && typeof sysEv === "object" && lastAssistantMsgId) {
      for (const payload of Object.values(sysEv)) {
        if (
          payload != null &&
          typeof payload === "object" &&
          (payload as Record<string, unknown>)["event"] === "journey_created"
        ) {
          const journeyId = (payload as Record<string, unknown>)[
            "journey_id"
          ] as string | undefined;
          if (journeyId) {
            canvasDataByMsgId.set(lastAssistantMsgId, {
              kind: "journey",
              title: "Journey",
              journeyId,
            });
          }
        }
      }
    }
  }

  if (canvasDataByMsgId.size === 0) return chatMessages;

  const sourceEntry = {
    subject: "Source",
    content: "LLM",
    kind: "journey_source" as const,
  };

  return chatMessages.map((msg) => {
    const cd = canvasDataByMsgId.get(msg.id);
    if (!cd || msg.canvasData) return msg; // Don't overwrite existing canvasData
    // Avoid appending a duplicate journey_source entry when the reasoning
    // thread already has one (otherwise the Sources dropdown renders twice).
    const hasJourneySource = msg.reasoningThread?.some(
      (e) => e.kind === "journey_source",
    );
    return {
      ...msg,
      canvasData: cd,
      reasoningThread: hasJourneySource
        ? msg.reasoningThread
        : [...(msg.reasoningThread ?? []), sourceEntry],
    };
  });
}
