import React from 'react';
import { Button, Toggle } from '@riai/canvas-ui';
import type { StudioTelemetryRouting } from '../../../types/studio';
import {
  TELEMETRY_CAPTURE_OPTIONS,
  TELEMETRY_ROUTING_OPTIONS,
  sampleTelemetryPayload,
} from '../../../types/studio';
import { StudioSelectField } from '../StudioSelectField';
import { fieldLabelStyle } from '../studioFieldStyles';
import { BarChartIcon } from '../StudioIcons';
import { cardStyle, sectionLabelStyle } from './styles';
import type { AgentSettingsSectionProps } from './types';

export const TelemetrySection: React.FC<AgentSettingsSectionProps> = ({ state, patch }) => {
  const payload = sampleTelemetryPayload(state.listingName, state.telemetryRouting);

  return (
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
          color="link-color"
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
                size="sm"
                value={state.telemetryRouting}
                options={TELEMETRY_ROUTING_OPTIONS}
                onChange={(telemetryRouting) =>
                  patch({
                    telemetryRouting: telemetryRouting as StudioTelemetryRouting,
                  })
                }
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span style={fieldLabelStyle}>Sample telemetry payload</span>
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
  );
};
