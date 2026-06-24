import React, { useState } from 'react';
import {
  RiArrowRightLine,
  RiCloseLine,
  RiFlashlightLine,
  RiRefreshLine,
  RiRobotLine,
  RiSendPlaneLine,
  RiSparklingLine,
} from 'react-icons/ri';

// ─── Mock insight data ────────────────────────────────────────────────────────

const MOCK_INSIGHT = {
  question: 'Why did cost spike yesterday?',
  summary:
    'Cost increased 18.2% yesterday, primarily driven by a 42% surge in Support Agent token usage between 14:00–18:00 UTC.',
  rootCause: [
    '42% increase in Support Agent token usage (14:00–18:00 UTC)',
    'Higher context window usage in GPT-4o calls (+3.1K tokens/req avg)',
    'Retry loops due to 3 external API failures causing redundant LLM calls',
  ],
  impact: '+$8,231 vs prior day | +2.3s avg latency on Support Agent',
  actions: [
    { label: 'Reduce context window', description: 'Trim system prompt from 4K → 2K tokens' },
    { label: 'Route to smaller model', description: 'Use GPT-3.5 for classification sub-tasks' },
    { label: 'Enable prompt caching', description: 'Cache repeated system prompts in Redis' },
  ],
};

const SUGGESTED_QUESTIONS = [
  'Why did cost spike yesterday?',
  'Show agents with high error rate',
  'Top cost contributors this week',
  'Latency trend for all agents',
  'Failed traces in last 24h',
];

const QUICK_ACTIONS = [
  { icon: <RiFlashlightLine size={13} />, label: 'High error agents' },
  { icon: <RiFlashlightLine size={13} />, label: 'Top cost by model' },
  { icon: <RiFlashlightLine size={13} />, label: 'Latency trend' },
];

// ─── Types ────────────────────────────────────────────────────────────────────

type Tab = 'ask' | 'history';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  isInsight?: boolean;
}

// ─── Insight card ─────────────────────────────────────────────────────────────

function InsightCard() {
  return (
    <div
      style={{
        border: '1px solid var(--color-border-default)',
        borderRadius: 'var(--radius-lg)',
        overflow: 'hidden',
        background: 'var(--color-bg-elevated)',
        marginBottom: 'var(--spacing-12)',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: 'var(--spacing-12) var(--spacing-16)',
          borderBottom: '1px solid var(--color-border-default)',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <RiSparklingLine size={14} style={{ color: 'var(--color-primary)', flexShrink: 0 }} />
        <p
          style={{
            margin: 0,
            fontSize: 'var(--font-size-body-sm)',
            fontWeight: 600,
            color: 'var(--color-text-primary)',
          }}
        >
          AI Analyst Insight
        </p>
        <span
          style={{
            marginLeft: 'auto',
            fontSize: 'var(--font-size-sidebar-section)',
            color: 'var(--color-text-muted)',
          }}
        >
          Today, 10:24 AM
        </span>
      </div>

      {/* Body */}
      <div style={{ padding: 'var(--spacing-12) var(--spacing-16)', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
          {MOCK_INSIGHT.summary}
        </p>

        {/* Root cause */}
        <div>
          <p style={{ margin: '0 0 4px', fontSize: 'var(--font-size-sidebar-section)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--color-text-muted)' }}>
            Root Cause
          </p>
          <ul style={{ margin: 0, paddingLeft: 'var(--spacing-16)', display: 'flex', flexDirection: 'column', gap: 3 }}>
            {MOCK_INSIGHT.rootCause.map((r, i) => (
              <li key={i} style={{ fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
                {r}
              </li>
            ))}
          </ul>
        </div>

        {/* Impact */}
        <div
          style={{
            padding: 'var(--spacing-8) var(--spacing-12)',
            background: 'var(--color-bg-muted)',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--color-border-muted)',
          }}
        >
          <p style={{ margin: '0 0 2px', fontSize: 'var(--font-size-sidebar-section)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--color-text-muted)' }}>
            Impact
          </p>
          <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', color: 'var(--color-danger)', fontWeight: 500 }}>
            {MOCK_INSIGHT.impact}
          </p>
        </div>

        {/* Recommended actions */}
        <div>
          <p style={{ margin: '0 0 6px', fontSize: 'var(--font-size-sidebar-section)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--color-text-muted)' }}>
            Recommended Actions
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {MOCK_INSIGHT.actions.map((action, i) => (
              <button
                key={i}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                  padding: 'var(--spacing-8) var(--spacing-10)',
                  border: '1px solid var(--color-border-default)',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--color-bg-panel)',
                  cursor: 'pointer',
                  textAlign: 'left',
                  width: '100%',
                  transition: 'border-color var(--transition-fast)',
                }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--color-primary)';
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--color-border-default)';
                }}
              >
                <RiArrowRightLine size={13} style={{ color: 'var(--color-primary)', flexShrink: 0, marginTop: 1 }} />
                <div>
                  <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: 500, color: 'var(--color-text-primary)' }}>
                    {action.label}
                  </p>
                  <p style={{ margin: '2px 0 0', fontSize: 'var(--font-size-sidebar-section)', color: 'var(--color-text-muted)' }}>
                    {action.description}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* CTA buttons */}
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            style={{
              flex: 1,
              padding: 'var(--spacing-8) 0',
              border: '1px solid var(--color-primary)',
              borderRadius: 'var(--radius-md)',
              background: 'var(--color-primary)',
              color: 'var(--color-text-inverse)',
              fontSize: 'var(--font-size-body-sm)',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            View Analysis
          </button>
          <button
            style={{
              flex: 1,
              padding: 'var(--spacing-8) 0',
              border: '1px solid var(--color-border-default)',
              borderRadius: 'var(--radius-md)',
              background: 'transparent',
              color: 'var(--color-text-secondary)',
              fontSize: 'var(--font-size-body-sm)',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            Open in Analyst
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

interface AIAnalystPanelProps {
  onClose?: () => void;
}

export default function AIAnalystPanel({ onClose }: AIAnalystPanelProps) {
  const [activeTab, setActiveTab] = useState<Tab>('ask');
  const [inputValue, setInputValue] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [hasInsight, setHasInsight] = useState(true);

  function handleSend() {
    const text = inputValue.trim();
    if (!text) return;

    setMessages((prev) => [
      ...prev,
      { id: `m-${Date.now()}`, role: 'user', content: text },
      {
        id: `m-${Date.now()}-r`,
        role: 'assistant',
        content: 'Analyzing your AI systems… (mock response — connect to your metrics API to enable live answers)',
      },
    ]);
    setInputValue('');
    setHasInsight(false);
  }

  function handleSuggest(q: string) {
    setInputValue(q);
    setHasInsight(q === SUGGESTED_QUESTIONS[0]);
  }

  return (
    <div
      style={{
        width: 'var(--size-right-panel-width, 26.4375rem)',
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        borderLeft: '1px solid var(--color-border-default)',
        background: 'var(--color-bg-panel)',
        height: '100%',
        overflow: 'hidden',
      }}
    >
      {/* Panel header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '0 var(--spacing-16)',
          height: 'var(--size-header-height)',
          borderBottom: '1px solid var(--color-border-default)',
          flexShrink: 0,
        }}
      >
        <RiRobotLine size={16} style={{ color: 'var(--color-primary)', flexShrink: 0 }} />
        <p
          style={{
            margin: 0,
            fontSize: 'var(--font-size-body-sm)',
            fontWeight: 600,
            color: 'var(--color-text-primary)',
            flex: 1,
          }}
        >
          AI Analyst
        </p>
        <span
          style={{
            padding: '2px 6px',
            borderRadius: 'var(--radius-sm)',
            fontSize: 'var(--font-size-sidebar-section)',
            fontWeight: 700,
            background: 'var(--color-primary)',
            color: 'var(--color-text-inverse)',
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
          }}
        >
          Beta
        </span>
        <button
          onClick={() => setMessages([])}
          title="Clear conversation"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 28,
            height: 28,
            border: 'none',
            background: 'transparent',
            color: 'var(--color-text-secondary)',
            cursor: 'pointer',
            borderRadius: 'var(--radius-md)',
          }}
        >
          <RiRefreshLine size={14} />
        </button>
        {onClose && (
          <button
            onClick={onClose}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 28,
              height: 28,
              border: 'none',
              background: 'transparent',
              color: 'var(--color-text-secondary)',
              cursor: 'pointer',
              borderRadius: 'var(--radius-md)',
            }}
          >
            <RiCloseLine size={14} />
          </button>
        )}
      </div>

      {/* Tabs */}
      <div
        style={{
          display: 'flex',
          borderBottom: '1px solid var(--color-border-default)',
          flexShrink: 0,
        }}
      >
        {(['ask', 'history'] as Tab[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              flex: 1,
              padding: 'var(--spacing-10) 0',
              border: 'none',
              borderBottom: activeTab === tab ? '2px solid var(--color-primary)' : '2px solid transparent',
              background: 'transparent',
              fontSize: 'var(--font-size-body-sm)',
              fontWeight: activeTab === tab ? 600 : 400,
              color: activeTab === tab ? 'var(--color-text-primary)' : 'var(--color-text-secondary)',
              cursor: 'pointer',
              textTransform: 'capitalize',
              transition: 'color var(--transition-fast)',
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Body */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--spacing-16)' }}>
        {activeTab === 'ask' && (
          <>
            {/* Insight card (shown when no custom messages) */}
            {hasInsight && messages.length === 0 && <InsightCard />}

            {/* Messages */}
            {messages.map((msg) => (
              <div
                key={msg.id}
                style={{
                  display: 'flex',
                  justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start',
                  marginBottom: 'var(--spacing-8)',
                }}
              >
                <div
                  style={{
                    maxWidth: '85%',
                    padding: 'var(--spacing-8) var(--spacing-12)',
                    borderRadius: 'var(--radius-lg)',
                    background: msg.role === 'user' ? 'var(--color-primary)' : 'var(--color-bg-elevated)',
                    border: msg.role === 'user' ? 'none' : '1px solid var(--color-border-default)',
                    color: msg.role === 'user' ? 'var(--color-text-inverse)' : 'var(--color-text-secondary)',
                    fontSize: 'var(--font-size-body-sm)',
                    lineHeight: 1.6,
                  }}
                >
                  {msg.content}
                </div>
              </div>
            ))}

            {/* Suggested questions */}
            {messages.length === 0 && (
              <div style={{ marginTop: 'var(--spacing-8)' }}>
                <p style={{ margin: '0 0 var(--spacing-8)', fontSize: 'var(--font-size-sidebar-section)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--color-text-muted)' }}>
                  Suggested Questions
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {SUGGESTED_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      onClick={() => handleSuggest(q)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: 'var(--spacing-8) var(--spacing-10)',
                        border: '1px solid var(--color-border-default)',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--color-bg-elevated)',
                        color: 'var(--color-text-secondary)',
                        fontSize: 'var(--font-size-body-sm)',
                        cursor: 'pointer',
                        textAlign: 'left',
                        width: '100%',
                        transition: 'border-color var(--transition-fast), color var(--transition-fast)',
                      }}
                      onMouseEnter={(e) => {
                        const el = e.currentTarget as HTMLButtonElement;
                        el.style.borderColor = 'var(--color-primary)';
                        el.style.color = 'var(--color-text-primary)';
                      }}
                      onMouseLeave={(e) => {
                        const el = e.currentTarget as HTMLButtonElement;
                        el.style.borderColor = 'var(--color-border-default)';
                        el.style.color = 'var(--color-text-secondary)';
                      }}
                    >
                      <RiSparklingLine size={12} style={{ flexShrink: 0, color: 'var(--color-primary)' }} />
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quick actions */}
            <div style={{ marginTop: 'var(--spacing-16)' }}>
              <p style={{ margin: '0 0 var(--spacing-8)', fontSize: 'var(--font-size-sidebar-section)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--color-text-muted)' }}>
                Quick Actions
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {QUICK_ACTIONS.map((qa) => (
                  <button
                    key={qa.label}
                    onClick={() => handleSuggest(qa.label)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '4px 10px',
                      border: '1px solid var(--color-border-default)',
                      borderRadius: 'var(--radius-full)',
                      background: 'var(--color-bg-elevated)',
                      color: 'var(--color-text-secondary)',
                      fontSize: 'var(--font-size-sidebar-section)',
                      cursor: 'pointer',
                      transition: 'border-color var(--transition-fast)',
                    }}
                    onMouseEnter={(e) => {
                      (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--color-primary)';
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--color-border-default)';
                    }}
                  >
                    {qa.icon}
                    {qa.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {activeTab === 'history' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[
              { q: 'Why did cost spike yesterday?', time: 'Today 10:24 AM' },
              { q: 'Top failing agents this week', time: 'Yesterday 3:12 PM' },
              { q: 'Latency trend for Support Agent', time: 'Yesterday 11:05 AM' },
            ].map((h) => (
              <button
                key={h.q}
                onClick={() => { setActiveTab('ask'); handleSuggest(h.q); }}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                  padding: 'var(--spacing-10) var(--spacing-12)',
                  border: '1px solid var(--color-border-default)',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--color-bg-elevated)',
                  textAlign: 'left',
                  cursor: 'pointer',
                  transition: 'border-color var(--transition-fast)',
                }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--color-primary)';
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--color-border-default)';
                }}
              >
                <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-primary)', fontWeight: 500 }}>
                  {h.q}
                </p>
                <p style={{ margin: 0, fontSize: 'var(--font-size-sidebar-section)', color: 'var(--color-text-muted)' }}>
                  {h.time}
                </p>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Chat input */}
      <div
        style={{
          padding: 'var(--spacing-12) var(--spacing-16)',
          borderTop: '1px solid var(--color-border-default)',
          flexShrink: 0,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 12px',
            border: '1px solid var(--color-border-default)',
            borderRadius: 'var(--radius-lg)',
            background: 'var(--color-bg-elevated)',
            transition: 'border-color var(--transition-fast)',
          }}
          onFocusCapture={(e) => {
            (e.currentTarget as HTMLDivElement).style.borderColor = 'var(--color-primary)';
          }}
          onBlurCapture={(e) => {
            (e.currentTarget as HTMLDivElement).style.borderColor = 'var(--color-border-default)';
          }}
        >
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Ask anything about your AI systems…"
            style={{
              flex: 1,
              border: 'none',
              background: 'transparent',
              outline: 'none',
              fontSize: 'var(--font-size-body-sm)',
              color: 'var(--color-text-primary)',
            }}
          />
          <button
            onClick={handleSend}
            disabled={!inputValue.trim()}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 28,
              height: 28,
              border: 'none',
              borderRadius: 'var(--radius-md)',
              background: inputValue.trim() ? 'var(--color-primary)' : 'transparent',
              color: inputValue.trim() ? 'var(--color-text-inverse)' : 'var(--color-text-muted)',
              cursor: inputValue.trim() ? 'pointer' : 'not-allowed',
              transition: 'background var(--transition-fast)',
              flexShrink: 0,
            }}
          >
            <RiSendPlaneLine size={14} />
          </button>
        </div>
        <p style={{ margin: 'var(--spacing-6) 0 0', fontSize: 'var(--font-size-sidebar-section)', color: 'var(--color-text-muted)', textAlign: 'center' }}>
          AI Analyst — powered by your metrics &amp; traces
        </p>
      </div>
    </div>
  );
}
