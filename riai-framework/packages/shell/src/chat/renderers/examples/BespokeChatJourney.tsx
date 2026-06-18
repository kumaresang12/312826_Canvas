/**
 * EXAMPLE — a consumer-supplied renderer (NOT part of the published package).
 *
 * Demonstrates the primary customisation seam: pass your own `renderer` to
 * <ChatJourney renderer={...} /> and it receives the exact same headless stores
 * (chat + journey). This skin shares ZERO styling with the default — dark
 * theme, chat on the LEFT, the journey as a vertical TIMELINE — yet reuses all
 * the brains. Copy this file as a starting point for a fully custom UI.
 *
 * Lives under examples/ and is only imported by a story, so it never ships in
 * the package build.
 */
import type { ChatMessage } from '../../contracts';
import { groupByPhase } from '../../journey';
import type { ChatJourneyRendererProps } from '../types';

const C = {
  bg: '#0b1020',
  panel: '#141b2e',
  border: '#26304a',
  text: '#e6ebf5',
  subtle: '#8a96b0',
  accent: '#22d3ee',
  userBubble: '#1e3a4a',
  botBubble: '#1b2236',
};

export function BespokeChatJourney({ chat, journey }: ChatJourneyRendererProps) {
  return (
    <div style={{ display: 'flex', height: '100%', background: C.bg, color: C.text, fontFamily: "'IBM Plex Sans', system-ui, sans-serif" }}>
      <ChatColumn chat={chat} />
      <Plan journey={journey} />
    </div>
  );
}

function ChatColumn({ chat }: { chat: ChatJourneyRendererProps['chat'] }) {
  const { messages, isStreaming, draft, setDraft, sendMessage } = chat();
  return (
    <aside style={{ width: 420, borderRight: `1px solid ${C.border}`, background: C.panel, display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: '18px 22px', letterSpacing: 1, textTransform: 'uppercase', fontSize: 12, color: C.accent }}>Co-pilot</div>
      <div style={{ flex: 1, overflow: 'auto', padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
        {messages.length === 0 && <div style={{ color: C.subtle, fontSize: 14 }}>Ask for a plan to populate the timeline →</div>}
        {messages.map((m) => (
          <Bubble key={m.id} message={m} />
        ))}
      </div>
      <form style={{ padding: 18, borderTop: `1px solid ${C.border}`, display: 'flex', gap: 8 }} onSubmit={(e) => { e.preventDefault(); sendMessage(); }}>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ask the co-pilot…"
          style={{ flex: 1, padding: '11px 13px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 6, color: C.text, fontSize: 14, outline: 'none' }}
        />
        <button
          type="submit"
          disabled={isStreaming}
          style={{ padding: '11px 18px', background: 'transparent', color: C.accent, border: `1px solid ${C.accent}`, borderRadius: 6, fontWeight: 600, cursor: isStreaming ? 'default' : 'pointer', opacity: isStreaming ? 0.4 : 1 }}
        >
          {isStreaming ? '…' : 'Send'}
        </button>
      </form>
    </aside>
  );
}

function Bubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user';
  return (
    <div style={{ alignSelf: isUser ? 'flex-end' : 'flex-start', maxWidth: '88%', background: isUser ? C.userBubble : C.botBubble, border: `1px solid ${C.border}`, borderRadius: isUser ? '12px 12px 2px 12px' : '12px 12px 12px 2px', padding: '10px 13px', fontSize: 14 }}>
      {message.parts.map((part, i) =>
        part.kind === 'text' ? (
          <span key={i}>{part.text}</span>
        ) : (
          <a key={i} href={part.url} style={{ display: 'block', marginTop: 6, color: C.accent }} onClick={(e) => e.preventDefault()}>
            ↗ {part.label}
          </a>
        ),
      )}
      {message.streaming && <span style={{ color: C.accent }}> ▋</span>}
    </div>
  );
}

function Plan({ journey }: { journey: ChatJourneyRendererProps['journey'] }) {
  const { mode, document, askDoc, loading } = journey();
  return (
    <section style={{ flex: 1, minWidth: 0, padding: 28, overflow: 'auto' }}>
      <div style={{ fontSize: 12, letterSpacing: 1, textTransform: 'uppercase', color: C.subtle, marginBottom: 18 }}>Plan</div>
      {loading && <div style={{ color: C.subtle }}>Resolving plan from server…</div>}
      {!loading && mode === 'empty' && <div style={{ color: C.subtle }}>No plan yet.</div>}
      {!loading && mode === 'ask' && askDoc && (
        <div style={{ borderLeft: `2px solid ${C.accent}`, paddingLeft: 18 }}>
          <h2 style={{ marginTop: 0 }}>{askDoc.title}</h2>
          <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', color: C.subtle, margin: 0 }}>{askDoc.markdown}</pre>
        </div>
      )}
      {!loading && mode === 'flow' && document && (
        <div>
          <h2 style={{ marginTop: 0 }}>{document.title}</h2>
          <div style={{ position: 'relative', paddingLeft: 28 }}>
            <div style={{ position: 'absolute', left: 7, top: 6, bottom: 6, width: 2, background: C.border }} />
            {groupByPhase(document).flatMap(({ phase, steps }) => [
              <div key={phase.id} style={{ position: 'relative', margin: '18px 0 8px' }}>
                <span style={{ position: 'absolute', left: -28, top: 4, width: 16, height: 16, borderRadius: 16, background: C.accent }} />
                <span style={{ fontWeight: 700, color: C.accent }}>{phase.title}</span>
              </div>,
              ...steps.map((step) => (
                <div key={step.id} style={{ position: 'relative', margin: '10px 0' }}>
                  <span style={{ position: 'absolute', left: -24, top: 6, width: 8, height: 8, borderRadius: 8, background: step.definitionStatus === 'defined' ? C.accent : C.subtle }} />
                  <div style={{ fontSize: 14 }}>{step.title}</div>
                  <div style={{ fontSize: 12, color: C.subtle }}>{step.definitionStatus}</div>
                </div>
              )),
            ])}
          </div>
        </div>
      )}
    </section>
  );
}
