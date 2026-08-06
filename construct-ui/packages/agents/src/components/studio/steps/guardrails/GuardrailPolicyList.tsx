import React from 'react';
import { Badge, Button } from '@riai/canvas-ui';
import {
  GUARDRAIL_POLICY_CATEGORIES,
  type StudioGuardrailPolicy,
} from '../../../../types/studio';

const categoryLabel = (value: string) =>
  GUARDRAIL_POLICY_CATEGORIES.find((item) => item.value === value)?.label ?? value;

export const guardrailCheckboxStyle: React.CSSProperties = {
  width: 16,
  height: 16,
  margin: 0,
  flexShrink: 0,
  accentColor: 'var(--color-fg-brand-primary, #0d9488)',
  cursor: 'pointer',
};

export type GuardrailPolicyListProps = {
  policies: StudioGuardrailPolicy[];
  selectedIds: string[];
  expandedIds: Set<string>;
  onTogglePolicy: (id: string) => void;
  onToggleExpanded: (id: string) => void;
};

export const GuardrailPolicyList: React.FC<GuardrailPolicyListProps> = ({
  policies,
  selectedIds,
  expandedIds,
  onTogglePolicy,
  onToggleExpanded,
}) => (
  <ul
    data-testid="studio-guardrail-policies"
    aria-label="Policies"
    style={{
      listStyle: 'none',
      margin: 0,
      padding: 0,
      display: 'flex',
      flexDirection: 'column',
      gap: 10,
    }}
  >
    {policies.length === 0 ? (
      <li
        style={{
          margin: 0,
          padding: '16px 14px',
          borderRadius: 10,
          border: '1px solid var(--color-border-secondary, #e5e7eb)',
          fontSize: 13,
          color: 'var(--color-text-secondary, #64748b)',
        }}
      >
        No policies match your search.
      </li>
    ) : (
      policies.map((policy) => {
        const checked = selectedIds.includes(policy.id);
        const expanded = expandedIds.has(policy.id);
        return (
          <li
            key={policy.id}
            style={{
              display: 'flex',
              gap: 12,
              margin: 0,
              padding: '12px 14px',
              borderRadius: 10,
              border: checked
                ? '1px solid var(--color-border-brand, #99f6e4)'
                : '1px solid var(--color-border-secondary, #e5e7eb)',
              background: 'var(--color-bg-primary, #ffffff)',
              boxShadow: 'var(--shadow-xs, 0 1px 2px rgba(16, 24, 40, 0.04))',
            }}
          >
            <input
              type="checkbox"
              aria-label={`Select ${policy.title}`}
              checked={checked}
              onChange={() => onTogglePolicy(policy.id)}
              style={{ ...guardrailCheckboxStyle, marginTop: 3 }}
            />
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                minWidth: 0,
                flex: 1,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <span
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    color: 'var(--color-text-primary, #0f172a)',
                  }}
                >
                  {policy.title}
                </span>
                <Badge color="brand" size="sm">
                  {categoryLabel(policy.category)}
                </Badge>
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: 13,
                  lineHeight: 1.45,
                  color: 'var(--color-text-secondary, #64748b)',
                }}
              >
                {policy.summary}
              </p>
              {expanded ? (
                <p
                  style={{
                    margin: 0,
                    fontSize: 12,
                    lineHeight: 1.45,
                    color: 'var(--color-text-tertiary, #94a3b8)',
                  }}
                >
                  {policy.detail}
                </p>
              ) : null}
              <div>
                <Button
                  type="button"
                  color="link-color"
                  data-testid={`studio-guardrail-details-${policy.id}`}
                  onPress={() => onToggleExpanded(policy.id)}
                >
                  {expanded ? 'Hide details' : 'View details'}
                </Button>
              </div>
            </div>
          </li>
        );
      })
    )}
  </ul>
);
