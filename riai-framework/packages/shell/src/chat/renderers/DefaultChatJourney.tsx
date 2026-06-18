/**
 * Default chat+journey skin — PLACEHOLDER (pending F5).
 *
 * This is intentionally inline-styled and dependency-free so the `./chat`
 * standalone export, the build reshape, and the F8 tree-shaking proof can land
 * without waiting on the design team. Under spec F5 the design team replaces
 * this with the real Untitled UI skin built from `@riai/canvas-ui` primitives —
 * the brains and the renderer contract do not change when they do.
 *
 * It contains NO logic: it reads the stores and calls their actions.
 */
import type { ChatMessage } from '../contracts';
import { groupByPhase } from '../journey';
import type { ChatJourneyRendererProps } from './types';

export function DefaultChatJourney({ chat, journey }: ChatJourneyRendererProps) {
  return (
    <div style={{ display: 'flex', height: '100%', fontFamily: 'system-ui, sans-serif', color: '#101828' }}>
      <Canvas journey={journey} />
      <ChatRail chat={chat} />
    </div>
  );
}

function Canvas({ journey }: { journey: ChatJourneyRendererProps['journey'] }) {
  const { mode, document, askDoc, loading } = journey();
  return (
    <section style={{ flex: 1, minWidth: 0, padding: 24, overflow: 'auto', background: '#f7f8fa' }}>
      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: '#98a2b3', marginBottom: 16 }}>
        CANVAS · placeholder skin (F5)
      </div>
      {loading && <Note>Fetching journey from the server…</Note>}
      {!loading && mode === 'empty' && <Note>Ask for a journey, an outline, or an explanation.</Note>}
      {!loading && mode === 'ask' && askDoc && (
        <div style={{ background: '#fff', border: '1px solid #e4e7ec', borderRadius: 12, padding: 24, maxWidth: 720 }}>
          <h2 style={{ marginTop: 0 }}>{askDoc.title}</h2>
          <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', color: '#667085', margin: 0 }}>{askDoc.markdown}</pre>
        </div>
      )}
      {!loading && mode === 'flow' && document && (
        <div>
          <h2 style={{ margin: '0 0 16px' }}>{document.title}</h2>
          <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start' }}>
            {groupByPhase(document).map(({ phase, steps }) => (
              <div key={phase.id} style={{ minWidth: 220 }}>
                <div style={{ fontWeight: 600, marginBottom: 10, color: '#6941c6' }}>{phase.title}</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {steps.map((step) => (
                    <div key={step.id} style={{ background: '#fff', border: '1px solid #e4e7ec', borderRadius: 10, padding: '12px 14px' }}>
                      <div style={{ fontWeight: 500 }}>{step.title}</div>
                      <div style={{ fontSize: 12, color: '#667085', marginTop: 4 }}>{step.definitionStatus}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ border: '1px dashed #e4e7ec', borderRadius: 12, padding: 40, color: '#667085', maxWidth: 520, textAlign: 'center' }}>
      {children}
    </div>
  );
}

function ChatRail({ chat }: { chat: ChatJourneyRendererProps['chat'] }) {
  const { messages, isStreaming, draft, setDraft, sendMessage } = chat();
  return (
    <aside style={{ width: 380, borderLeft: '1px solid #e4e7ec', background: '#fff', display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: '16px 20px', borderBottom: '1px solid #e4e7ec', fontWeight: 600 }}>Assistant</div>
      <div style={{ flex: 1, overflow: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {messages.length === 0 && <div style={{ color: '#667085', fontSize: 14 }}>Try: “build me a migration journey”.</div>}
        {messages.map((m) => (
          <Bubble key={m.id} message={m} />
        ))}
      </div>
      <form
        style={{ padding: 16, borderTop: '1px solid #e4e7ec', display: 'flex', gap: 8 }}
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message the assistant…"
          style={{ flex: 1, padding: '10px 12px', border: '1px solid #e4e7ec', borderRadius: 8, fontSize: 14, outline: 'none' }}
        />
        <button
          type="submit"
          disabled={isStreaming}
          style={{ padding: '10px 16px', background: isStreaming ? '#98a2b3' : '#6941c6', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 600, cursor: isStreaming ? 'default' : 'pointer' }}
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
    <div style={{ alignSelf: isUser ? 'flex-end' : 'flex-start', maxWidth: '85%', background: isUser ? '#f4ebff' : '#f2f4f7', borderRadius: 12, padding: '10px 12px', fontSize: 14 }}>
      {message.parts.map((part, i) =>
        part.kind === 'text' ? (
          <span key={i}>{part.text}</span>
        ) : (
          <a key={i} href={part.url} style={{ display: 'block', marginTop: 6, color: '#6941c6', fontWeight: 600 }} onClick={(e) => e.preventDefault()}>
            {part.label} →
          </a>
        ),
      )}
      {message.streaming && <span style={{ color: '#667085' }}> ▍</span>}
    </div>
  );
}
