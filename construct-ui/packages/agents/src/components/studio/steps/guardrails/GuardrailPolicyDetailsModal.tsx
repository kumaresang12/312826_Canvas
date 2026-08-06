import React from 'react';
import { Modal, ModalContent, ModalOverlay } from '@riai/canvas-ui';
import {
  GUARDRAIL_POLICY_CATEGORIES,
  type StudioGuardrailPolicy,
} from '../../../../types/studio';

const categoryLabel = (value: string) =>
  GUARDRAIL_POLICY_CATEGORIES.find((item) => item.value === value)?.label ?? value;

export type GuardrailPolicyDetailsModalProps = {
  policy: StudioGuardrailPolicy | null;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * View-details modal for a Guardrails catalog policy (Framework Modal).
 */
export const GuardrailPolicyDetailsModal: React.FC<GuardrailPolicyDetailsModalProps> = ({
  policy,
  isOpen,
  onOpenChange,
}) => {
  if (!policy) return null;

  const meta = `Policy ID · ${policy.policyId} · ${categoryLabel(policy.category)}`;

  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable
      data-testid="studio-guardrail-details-modal"
    >
      <Modal className="w-full sm:max-w-xl">
        <ModalContent title={policy.title} description={meta}>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
              paddingBottom: 24,
            }}
          >
            <p
              style={{
                margin: 0,
                fontSize: 14,
                lineHeight: 1.55,
                color: 'var(--color-text-secondary, #667085)',
              }}
            >
              {policy.summary}
            </p>
            {policy.rules.map((rule) => (
              <p
                key={rule}
                style={{
                  margin: 0,
                  fontSize: 14,
                  lineHeight: 1.5,
                  fontWeight: 600,
                  color: 'var(--color-text-primary, #0f172a)',
                }}
              >
                {rule}
              </p>
            ))}
          </div>
        </ModalContent>
      </Modal>
    </ModalOverlay>
  );
};
