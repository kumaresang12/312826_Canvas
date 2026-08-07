import React, { useMemo, useState } from 'react';
import { Button, Input } from '@riai/canvas-ui';
import {
  GUARDRAIL_POLICIES,
  GUARDRAIL_POLICY_CATEGORIES,
  LOCKED_GUARDRAIL_POLICY_IDS,
  filterGuardrailPolicies,
  withLockedGuardrailPolicyIds,
  type StudioFormState,
  type StudioGuardrailCategory,
  type StudioGuardrailPolicy,
} from '../../../types/studio';
import { StudioSelectField } from '../StudioSelectField';
import { StepShell } from './StepShell';
import {
  GuardrailPolicyList,
  guardrailCheckboxStyle,
} from './guardrails/GuardrailPolicyList';
import { GuardrailPolicyDetailsModal } from './guardrails/GuardrailPolicyDetailsModal';

export type GuardrailsStepProps = {
  state: StudioFormState;
  onStateChange: React.Dispatch<React.SetStateAction<StudioFormState>>;
};

/**
 * Guardrails step — searchable / filterable policy catalog with multi-select checkboxes.
 */
export const GuardrailsStep: React.FC<GuardrailsStepProps> = ({ state, onStateChange }) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<StudioGuardrailCategory>('all');
  const [detailsPolicy, setDetailsPolicy] = useState<StudioGuardrailPolicy | null>(null);

  const selectedIds = state.selectedGuardrailPolicyIds;
  const policies = useMemo(
    () => filterGuardrailPolicies(GUARDRAIL_POLICIES, search, category),
    [search, category],
  );

  const visibleIds = policies.map((p) => p.id);
  const selectableIds = policies.filter((p) => !p.selectionDisabled).map((p) => p.id);
  const selectedVisibleCount = visibleIds.filter((id) => selectedIds.includes(id)).length;
  const selectableSelectedCount = selectableIds.filter((id) => selectedIds.includes(id)).length;
  const allSelectableSelected =
    selectableIds.length > 0 && selectableSelectedCount === selectableIds.length;
  const allVisibleSelected =
    visibleIds.length > 0 && selectedVisibleCount === visibleIds.length;
  const someVisibleSelected = selectedVisibleCount > 0 && !allVisibleSelected;
  const hasClearableSelection = selectedIds.some(
    (id) => !LOCKED_GUARDRAIL_POLICY_IDS.includes(id),
  );

  const patchSelected = (next: string[]) => {
    onStateChange((prev) => ({
      ...prev,
      selectedGuardrailPolicyIds: withLockedGuardrailPolicyIds(next),
    }));
  };

  const togglePolicy = (id: string) => {
    const policy = GUARDRAIL_POLICIES.find((p) => p.id === id);
    if (policy?.selectionDisabled) return;
    patchSelected(
      selectedIds.includes(id)
        ? selectedIds.filter((x) => x !== id)
        : [...selectedIds, id],
    );
  };

  const toggleSelectAllVisible = () => {
    if (allSelectableSelected) {
      patchSelected(selectedIds.filter((id) => !selectableIds.includes(id)));
      return;
    }
    patchSelected([...selectedIds, ...selectableIds]);
  };

  const clearSelection = () => {
    patchSelected([...LOCKED_GUARDRAIL_POLICY_IDS]);
  };

  return (
    <StepShell title="Guardrails" subtitle="Policies, approvals and escalation.">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', width: '100%' }}>
        <span
          style={{
            fontSize: 11,
            fontWeight: 600,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            color: 'var(--color-text-tertiary, #94a3b8)',
          }}
        >
          Policies
        </span>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) minmax(9rem, 11.5rem)',
            gap: 12,
            alignItems: 'end',
          }}
        >
          <Input
            aria-label="Search policies"
            placeholder="Search policies..."
            size="sm"
            value={search}
            onChange={setSearch}
          />
          <StudioSelectField
            aria-label="Filter policies by category"
            size="sm"
            value={category}
            options={GUARDRAIL_POLICY_CATEGORIES}
            onChange={(value) => setCategory(value as StudioGuardrailCategory)}
          />
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontSize: 13,
              fontWeight: 500,
              color: 'var(--color-text-primary, #0f172a)',
              cursor: selectableIds.length ? 'pointer' : 'default',
            }}
          >
            <input
              type="checkbox"
              data-testid="studio-guardrail-select-all"
              aria-label="Select all policies"
              checked={allVisibleSelected}
              ref={(el) => {
                if (el) el.indeterminate = someVisibleSelected;
              }}
              disabled={selectableIds.length === 0}
              onChange={toggleSelectAllVisible}
              style={guardrailCheckboxStyle}
            />
            <span>
              Select all{' '}
              <span style={{ color: 'var(--color-text-tertiary, #94a3b8)', fontWeight: 400 }}>
                ({selectedVisibleCount} of {visibleIds.length} selected)
              </span>
            </span>
          </label>
          <Button
            type="button"
            color="link-gray"
            data-testid="studio-guardrail-clear"
            isDisabled={!hasClearableSelection}
            onPress={clearSelection}
          >
            Clear
          </Button>
        </div>

        <GuardrailPolicyList
          policies={policies}
          selectedIds={selectedIds}
          onTogglePolicy={togglePolicy}
          onViewDetails={setDetailsPolicy}
        />
      </div>

      <GuardrailPolicyDetailsModal
        policy={detailsPolicy}
        isOpen={detailsPolicy !== null}
        onOpenChange={(open) => {
          if (!open) setDetailsPolicy(null);
        }}
      />
    </StepShell>
  );
};
