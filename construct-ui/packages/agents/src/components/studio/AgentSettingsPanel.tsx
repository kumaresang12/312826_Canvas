import React, { useState } from 'react';
import { Badge, Button, TextField, Toggle } from '@riai/canvas-ui';
import type {
  StudioAccessWho,
  StudioAgentSettingsSection,
  StudioAgentSettingsState,
  StudioMemoryStrategy,
  StudioTelemetryRouting,
} from '../../types/studio';
import {
  ACCESS_WHO_OPTIONS,
  AGENT_VERSION_HISTORY,
  LISTING_CATEGORY_OPTIONS,
  MEMORY_STRATEGY_OPTIONS,
  TELEMETRY_CAPTURE_OPTIONS,
  TELEMETRY_ROUTING_OPTIONS,
  sampleTelemetryPayload,
} from '../../types/studio';
import { StudioSelectField } from './StudioSelectField';
import { StudioTextArea } from './StudioTextArea';
import {
  BarChartIcon,
  ChevronDownIcon,
  CloseIcon,
  InfoIcon,
  RocketIcon,
} from './StudioIcons';

export type AgentSettingsPanelProps = {
  state: StudioAgentSettingsState;
  onChange: (state: StudioAgentSettingsState) => void;
};

const cardStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
  width: '100%',
  boxSizing: 'border-box' as const,
  padding: '14px 16px',
  borderRadius: 12,
  border: '1px solid var(--color-border-secondary, #e5e7eb)',
  background: 'var(--color-bg-primary, #ffffff)',
};

const sectionLabelStyle = {
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: '0.06em',
  textTransform: 'uppercase' as const,
  color: 'var(--color-text-tertiary, #94a3b8)',
};

const parseNumber = (raw: string, fallback: number) => {
  const next = Number(raw);
  return Number.isFinite(next) ? next : fallback;
};

const AccordionSection: React.FC<{
  id: StudioAgentSettingsSection;
  title: string;
  open: boolean;
  onToggle: () => void;
  summary?: React.ReactNode;
  titleExtra?: React.ReactNode;
  children: React.ReactNode;
}> = ({ id, title, open, onToggle, summary, titleExtra, children }) => (
  <section style={cardStyle} data-testid={`studio-agent-settings-${id}`}>
    <button
      type="button"
      aria-expanded={open}
      aria-controls={`agent-settings-panel-${id}`}
      id={`agent-settings-heading-${id}`}
      onClick={onToggle}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        width: '100%',
        margin: 0,
        padding: 0,
        border: 'none',
        background: 'transparent',
        cursor: 'pointer',
        font: 'inherit',
      }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        <span style={sectionLabelStyle}>{title}</span>
        {titleExtra}
      </span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        {!open && summary ? (
          <span style={{ fontSize: 12, color: 'var(--color-text-tertiary, #94a3b8)' }}>
            {summary}
          </span>
        ) : null}
        <span
          aria-hidden
          style={{
            display: 'inline-flex',
            color: 'var(--color-fg-tertiary, #9ca3af)',
            transform: open ? undefined : 'rotate(-90deg)',
            transition: 'transform 120ms ease',
          }}
        >
          <ChevronDownIcon />
        </span>
      </span>
    </button>
    {open ? (
      <div
        id={`agent-settings-panel-${id}`}
        role="region"
        aria-labelledby={`agent-settings-heading-${id}`}
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        {children}
      </div>
    ) : null}
  </section>
);

const SegmentedControl: React.FC<{
  value: StudioAccessWho;
  onChange: (value: StudioAccessWho) => void;
}> = ({ value, onChange }) => (
  <div
    role="group"
    aria-label="Who can run this agent"
    style={{
      display: 'inline-flex',
      width: '100%',
      maxWidth: '100%',
      boxSizing: 'border-box',
      padding: 3,
      borderRadius: 10,
      border: '1px solid var(--color-border-secondary, #e5e7eb)',
      background: 'var(--color-bg-secondary, #f9fafb)',
      gap: 2,
    }}
  >
    {ACCESS_WHO_OPTIONS.map((option) => {
      const active = value === option.value;
      return (
        <button
          key={option.value}
          type="button"
          aria-pressed={active}
          onClick={() => onChange(option.value)}
          style={{
            flex: 1,
            margin: 0,
            padding: '9px 12px',
            border: 'none',
            borderRadius: 8,
            background: active ? 'var(--color-fg-brand-primary, #46afb8)' : 'transparent',
            color: active ? '#ffffff' : 'var(--color-text-secondary, #6b7280)',
            font: 'inherit',
            fontSize: 13,
            fontWeight: 500,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          {option.label}
        </button>
      );
    })}
  </div>
);

/** Lovable Agent Settings body — accordion listing / runtime / access / memory / telemetry. */
export const AgentSettingsPanel: React.FC<AgentSettingsPanelProps> = ({ state, onChange }) => {
  const patch = (partial: Partial<StudioAgentSettingsState>) => onChange({ ...state, ...partial });
  const [tagInput, setTagInput] = useState('');

  const toggleSection = (section: StudioAgentSettingsSection) => {
    patch({ openSection: state.openSection === section ? null : section });
  };

  const addTag = () => {
    const next = tagInput.trim().toLowerCase();
    if (!next || state.tags.includes(next)) return;
    patch({ tags: [...state.tags, next] });
    setTagInput('');
  };

  const removeTag = (tag: string) => {
    patch({ tags: state.tags.filter((t) => t !== tag) });
  };

  const payload = sampleTelemetryPayload(state.listingName, state.telemetryRouting);

  return (
    <div
      data-testid="studio-agent-settings"
      style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}
    >
      <div
        role="status"
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: 10,
          padding: '12px 14px',
          borderRadius: 10,
          border: '1px solid var(--color-border-brand, #b8e0e4)',
          background: 'var(--color-bg-brand-primary, rgba(70, 175, 184, 0.08))',
          color: 'var(--color-text-secondary, #475569)',
          fontSize: 13,
          lineHeight: 1.45,
        }}
      >
        <span
          aria-hidden
          style={{
            display: 'inline-flex',
            marginTop: 2,
            color: 'var(--color-fg-brand-primary, #46afb8)',
          }}
        >
          <RocketIcon />
        </span>
        <span>
          Deployment is managed by <strong>Reinvention.AI Marketplace</strong>. No external cloud
          setup required.
        </span>
      </div>

      <AccordionSection
        id="listing"
        title="Marketplace Listing"
        open={state.openSection === 'listing'}
        onToggle={() => toggleSection('listing')}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 12,
          }}
        >
          <TextField
            label="Listing name"
            aria-label="Listing name"
            value={state.listingName}
            onChange={(listingName) => patch({ listingName })}
          />
          <StudioSelectField
            label="Category"
            value={state.listingCategory}
            options={LISTING_CATEGORY_OPTIONS}
            onChange={(listingCategory) => patch({ listingCategory })}
          />
        </div>
        <TextField
          label="Short tagline"
          aria-label="Short tagline"
          placeholder="One sentence summary"
          value={state.shortTagline}
          onChange={(shortTagline) => patch({ shortTagline })}
        />
        <StudioTextArea
          label="Long description"
          placeholder="Describe what this agent does and who it’s for"
          value={state.longDescription}
          onChange={(longDescription) => patch({ longDescription })}
          rows={4}
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="ui-text-field__label">Tags</span>
          {state.tags.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {state.tags.map((tag) => (
                <span
                  key={tag}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 10px',
                    borderRadius: 999,
                    background: 'var(--color-bg-secondary, #f3f4f6)',
                    border: '1px solid var(--color-border-secondary, #e5e7eb)',
                    fontSize: 12,
                    color: 'var(--color-text-secondary, #4b5563)',
                  }}
                >
                  {tag}
                  <button
                    type="button"
                    aria-label={`Remove tag ${tag}`}
                    onClick={() => removeTag(tag)}
                    style={{
                      display: 'inline-flex',
                      margin: 0,
                      padding: 0,
                      border: 'none',
                      background: 'transparent',
                      cursor: 'pointer',
                      color: 'inherit',
                    }}
                  >
                    <CloseIcon />
                  </button>
                </span>
              ))}
            </div>
          ) : null}
          <div
            style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addTag();
              }
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <TextField
                aria-label="Add a tag"
                placeholder="Add a tag and press Enter"
                value={tagInput}
                onChange={setTagInput}
              />
            </div>
            <Button type="button" variant="secondary" size="md" onPress={addTag}>
              Add
            </Button>
          </div>
        </div>
      </AccordionSection>

      <AccordionSection
        id="version"
        title="Version & Release"
        open={state.openSection === 'version'}
        onToggle={() => toggleSection('version')}
      >
        <TextField
          label="Version"
          aria-label="Version"
          value={state.version}
          onChange={(version) => patch({ version })}
        />
        <StudioTextArea
          label="Release notes"
          placeholder="What changed in this version"
          value={state.releaseNotes}
          onChange={(releaseNotes) => patch({ releaseNotes })}
          rows={3}
        />
        <div
          style={{
            height: 1,
            background: 'var(--color-border-secondary, #e5e7eb)',
            margin: '2px 0',
          }}
        />
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text-primary)' }}>
              Version control
            </span>
            <span style={{ fontSize: 12, color: 'var(--color-text-secondary, #64748b)' }}>
              Maintain multiple versions of your agent, switch between versions, and restore a
              previous version whenever needed.
            </span>
          </div>
          <Toggle
            aria-label="Version control"
            isSelected={state.versionControlEnabled}
            onChange={(versionControlEnabled) => patch({ versionControlEnabled })}
          />
        </div>
        {state.versionControlEnabled ? (
          <div
            data-testid="studio-version-history"
            style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
          >
            {AGENT_VERSION_HISTORY.map((entry) => (
              <div
                key={entry.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '12px 14px',
                  borderRadius: 10,
                  border: '1px solid var(--color-border-secondary, #e5e7eb)',
                  background: 'var(--color-bg-primary, #ffffff)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    minWidth: 0,
                    flexWrap: 'wrap',
                  }}
                >
                  <span
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: 'var(--color-text-primary, #0f172a)',
                    }}
                  >
                    {entry.title}
                  </span>
                  <span style={{ color: 'var(--color-text-tertiary, #94a3b8)', fontSize: 13 }}>
                    · {entry.description}
                  </span>
                  {entry.active ? (
                    <Badge color="brand" size="sm">
                      ACTIVE
                    </Badge>
                  ) : null}
                </div>
                <span
                  style={{
                    flexShrink: 0,
                    fontSize: 12,
                    color: 'var(--color-text-tertiary, #94a3b8)',
                  }}
                >
                  {entry.author} · {entry.at}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </AccordionSection>

      <AccordionSection
        id="runtime"
        title="Runtime Configuration"
        open={state.openSection === 'runtime'}
        onToggle={() => toggleSection('runtime')}
        summary="Reinvention.AI (managed)"
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 12,
          }}
        >
          <TextField
            label="Request timeout (s)"
            aria-label="Request timeout (s)"
            value={String(state.requestTimeout)}
            onChange={(value) =>
              patch({ requestTimeout: Math.max(1, parseNumber(value, state.requestTimeout)) })
            }
          />
          <TextField
            label="Max session (mins)"
            aria-label="Max session (mins)"
            value={String(state.maxSession)}
            onChange={(value) =>
              patch({ maxSession: Math.max(1, parseNumber(value, state.maxSession)) })
            }
          />
        </div>
      </AccordionSection>

      <AccordionSection
        id="access"
        title="Access & Entitlements"
        open={state.openSection === 'access'}
        onToggle={() => toggleSection('access')}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span
            style={{
              fontSize: 14,
              fontWeight: 500,
              color: 'var(--color-text-primary, #0f172a)',
            }}
          >
            Who can run this agent
          </span>
          <SegmentedControl
            value={state.accessWho}
            onChange={(accessWho) => patch({ accessWho })}
          />
          {state.accessWho === 'users' ? (
            <TextField
              aria-label="Specific users"
              placeholder="alice@co.com, bob@co.com"
              value={state.allowedUsers}
              onChange={(allowedUsers) => patch({ allowedUsers })}
            />
          ) : null}
        </div>
      </AccordionSection>

      <AccordionSection
        id="memory"
        title="Memory & Context"
        open={state.openSection === 'memory'}
        onToggle={() => toggleSection('memory')}
        titleExtra={
          <span
            title="How the agent handles what it remembers within and across sessions."
            style={{ display: 'inline-flex', color: 'var(--color-fg-quaternary, #9ca3af)' }}
          >
            <InfoIcon />
          </span>
        }
      >
        <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-secondary, #64748b)' }}>
          How the agent handles what it remembers within and across sessions.
        </p>
        <div
          role="radiogroup"
          aria-label="Memory strategy"
          style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          {MEMORY_STRATEGY_OPTIONS.map((option) => {
            const active = state.memoryStrategy === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => patch({ memoryStrategy: option.value as StudioMemoryStrategy })}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 12,
                  width: '100%',
                  margin: 0,
                  padding: '12px 14px',
                  textAlign: 'left',
                  borderRadius: 10,
                  border: `1px solid ${
                    active
                      ? 'var(--color-border-brand-solid, #46afb8)'
                      : 'var(--color-border-secondary, #e5e7eb)'
                  }`,
                  background: active
                    ? 'var(--color-bg-brand-primary, rgba(70, 175, 184, 0.08))'
                    : 'var(--color-bg-primary, #ffffff)',
                  cursor: 'pointer',
                  font: 'inherit',
                }}
              >
                <span
                  aria-hidden
                  style={{
                    width: 16,
                    height: 16,
                    marginTop: 2,
                    borderRadius: 999,
                    border: `2px solid ${
                      active
                        ? 'var(--color-fg-brand-primary, #46afb8)'
                        : 'var(--color-border-secondary, #d1d5db)'
                    }`,
                    boxSizing: 'border-box',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {active ? (
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 999,
                        background: 'var(--color-fg-brand-primary, #46afb8)',
                      }}
                    />
                  ) : null}
                </span>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                  <span
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      color: 'var(--color-text-primary, #0f172a)',
                    }}
                  >
                    {option.label}
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--color-text-secondary, #64748b)' }}>
                    {option.description}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 12,
          }}
        >
          <TextField
            label="Max conversation turns"
            aria-label="Max conversation turns"
            value={String(state.maxConversationTurns)}
            onChange={(value) =>
              patch({
                maxConversationTurns: Math.max(1, parseNumber(value, state.maxConversationTurns)),
              })
            }
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span className="ui-text-field__label">Persist across sessions</span>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                minHeight: 40,
                padding: '0 12px',
                borderRadius: 8,
                border: '1px solid var(--color-border-secondary, #e5e7eb)',
                background: 'var(--color-bg-secondary, #f9fafb)',
              }}
            >
              <span style={{ fontSize: 13, color: 'var(--color-text-secondary, #6b7280)' }}>
                {state.persistAcrossSessions ? 'On — memory persists' : 'Off — sessions isolated'}
              </span>
              <Toggle
                aria-label="Persist across sessions"
                isSelected={state.persistAcrossSessions}
                onChange={(persistAcrossSessions) => patch({ persistAcrossSessions })}
              />
            </div>
          </div>
        </div>
      </AccordionSection>

      <AccordionSection
        id="telemetry"
        title="Telemetry"
        open={state.openSection === 'telemetry'}
        onToggle={() => toggleSection('telemetry')}
      >
        <div style={{ ...cardStyle, padding: '12px 14px', gap: 12 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <span
              style={{
                ...sectionLabelStyle,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <span
                aria-hidden
                style={{ display: 'inline-flex', color: 'var(--color-fg-brand-primary, #46afb8)' }}
              >
                <BarChartIcon />
              </span>
              Telemetry Configuration
            </span>
            <Button
              type="button"
              variant="link"
              size="sm"
              onPress={() => patch({ telemetryDetailsOpen: !state.telemetryDetailsOpen })}
            >
              {state.telemetryDetailsOpen ? 'Hide' : 'Show'}
            </Button>
          </div>
          {state.telemetryDetailsOpen ? (
            <>
              <div
                style={{
                  height: 1,
                  background: 'var(--color-border-secondary, #e5e7eb)',
                }}
              />
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 16,
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                  <span
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      color: 'var(--color-text-primary)',
                    }}
                  >
                    Enable Agent Telemetry
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--color-text-secondary, #64748b)' }}>
                    Capture runtime signals from this agent.
                  </span>
                </div>
                <Toggle
                  aria-label="Enable Agent Telemetry"
                  isSelected={state.enableTelemetry}
                  onChange={(enableTelemetry) => patch({ enableTelemetry })}
                />
              </div>
              {state.enableTelemetry ? (
                <>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <span
                      style={{
                        fontSize: 14,
                        fontWeight: 500,
                        color: 'var(--color-text-primary, #0f172a)',
                      }}
                    >
                      What to capture
                    </span>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                        gap: '10px 16px',
                      }}
                    >
                      {TELEMETRY_CAPTURE_OPTIONS.map((option) => (
                        <label
                          key={option.key}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 8,
                            fontSize: 13,
                            color: 'var(--color-text-primary, #0f172a)',
                            cursor: 'pointer',
                          }}
                        >
                          <input
                            type="checkbox"
                            aria-label={option.label}
                            checked={state.telemetryCapture[option.key]}
                            onChange={(e) =>
                              patch({
                                telemetryCapture: {
                                  ...state.telemetryCapture,
                                  [option.key]: e.target.checked,
                                },
                              })
                            }
                            style={{
                              width: 16,
                              height: 16,
                              accentColor: 'var(--color-fg-brand-primary, #46afb8)',
                              cursor: 'pointer',
                            }}
                          />
                          {option.label}
                        </label>
                      ))}
                    </div>
                  </div>
                  <StudioSelectField
                    label="Telemetry routing destination"
                    value={state.telemetryRouting}
                    options={TELEMETRY_ROUTING_OPTIONS}
                    onChange={(telemetryRouting) =>
                      patch({
                        telemetryRouting: telemetryRouting as StudioTelemetryRouting,
                      })
                    }
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <span className="ui-text-field__label">Sample telemetry payload</span>
                    <pre
                      data-testid="studio-telemetry-payload"
                      style={{
                        margin: 0,
                        padding: 14,
                        maxHeight: 220,
                        overflow: 'auto',
                        borderRadius: 10,
                        border: '1px solid var(--color-border-secondary, #e5e7eb)',
                        background: 'var(--color-bg-secondary, #f3f4f6)',
                        fontSize: 12,
                        lineHeight: 1.5,
                        color: 'var(--color-text-secondary, #475569)',
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                      }}
                    >
                      {payload}
                    </pre>
                  </div>
                </>
              ) : null}
            </>
          ) : null}
        </div>
      </AccordionSection>
    </div>
  );
};
