import React from 'react';
import { Button } from '@riai/canvas-ui';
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
  accentColor: 'var(--color-fg-brand-primary)',
  cursor: 'pointer',
  borderRadius: 4,
};

/** Category pill — light gray fill, gray text, fully rounded (design screenshot). */
const categoryPillStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  flexShrink: 0,
  padding: '2px 8px',
  borderRadius: 9999,
  fontSize: 12,
  fontWeight: 500,
  lineHeight: '18px',
  background: 'var(--color-bg-tertiary, #f2f4f7)',
  color: 'var(--color-text-tertiary, #667085)',
};

export type GuardrailPolicyListProps = {
  policies: StudioGuardrailPolicy[];
  selectedIds: string[];
  onTogglePolicy: (id: string) => void;
  onViewDetails: (policy: StudioGuardrailPolicy) => void;
};

export const GuardrailPolicyList: React.FC<GuardrailPolicyListProps> = ({
  policies,
  selectedIds,
  onTogglePolicy,
  onViewDetails,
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
        data-testid="studio-guardrail-policies-empty"
        style={{
          listStyle: 'none',
          margin: 0,
          padding: '48px 16px',
          textAlign: 'center',
          fontSize: 14,
          lineHeight: 1.5,
          color: 'var(--color-text-tertiary, #94a3b8)',
        }}
      >
        The searched policy is not available, please try search with other keyword
      </li>
    ) : (
      policies.map((policy) => {
        const checked = selectedIds.includes(policy.id);
        const selectionDisabled = Boolean(policy.selectionDisabled);
        return (
          <li
            key={policy.id}
            style={{
              display: 'flex',
              gap: 12,
              margin: 0,
              padding: '16px',
              borderRadius: 8,
              border: checked
                ? '1px solid var(--color-border-brand, #99f6e4)'
                : '1px solid var(--color-border-secondary, #e5e7eb)',
              background: 'var(--color-bg-primary, #ffffff)',
              opacity: selectionDisabled ? 0.72 : 1,
            }}
          >
            <input
              type="checkbox"
              aria-label={`Select ${policy.title}`}
              checked={checked}
              disabled={selectionDisabled}
              onChange={() => {
                if (!selectionDisabled) onTogglePolicy(policy.id);
              }}
              style={{
                ...guardrailCheckboxStyle,
                marginTop: 2,
                cursor: selectionDisabled ? 'not-allowed' : 'pointer',
              }}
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
                    lineHeight: '20px',
                    color: 'var(--color-text-primary, #101828)',
                  }}
                >
                  {policy.title}
                </span>
                <span
                  data-testid={`studio-guardrail-category-${policy.id}`}
                  style={categoryPillStyle}
                >
                  {categoryLabel(policy.category)}
                </span>
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: 13,
                  lineHeight: 1.5,
                  color: 'var(--color-text-secondary, #667085)',
                }}
              >
                {policy.summary}
              </p>
              <div>
                <Button
                  type="button"
                  color="link-color"
                  size="xs"
                  data-testid={`studio-guardrail-details-${policy.id}`}
                  onPress={() => onViewDetails(policy)}
                  style={{
                    fontWeight: 500,
                    fontSize: 14,
                    lineHeight: '20px',
                  }}
                >
                  View details
                </Button>
              </div>
            </div>
          </li>
        );
      })
    )}
  </ul>
);
