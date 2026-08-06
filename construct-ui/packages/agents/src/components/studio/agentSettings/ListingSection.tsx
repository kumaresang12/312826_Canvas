import React from 'react';
import { Button, Input } from '@riai/canvas-ui';
import { LISTING_CATEGORY_OPTIONS } from '../../../types/studio';
import { StudioSelectField } from '../StudioSelectField';
import { StudioTextArea } from '../StudioTextArea';
import { fieldLabelStyle } from '../studioFieldStyles';
import { CloseIcon } from '../StudioIcons';
import type { AgentSettingsSectionProps } from './types';

export type ListingSectionProps = AgentSettingsSectionProps & {
  tagInput: string;
  setTagInput: (value: string) => void;
  addTag: () => void;
  removeTag: (tag: string) => void;
};

export const ListingSection: React.FC<ListingSectionProps> = ({
  state,
  patch,
  tagInput,
  setTagInput,
  addTag,
  removeTag,
}) => {

  return (
    <>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: 12,
        }}
      >
        <Input
          label="Listing name"
          aria-label="Listing name"
          size="sm"
          value={state.listingName}
          onChange={(listingName) => patch({ listingName })}
        />
        <StudioSelectField
          label="Category"
          size="sm"
          value={state.listingCategory}
          options={LISTING_CATEGORY_OPTIONS}
          onChange={(listingCategory) => patch({ listingCategory })}
        />
      </div>
      <Input
        label="Short tagline"
        aria-label="Short tagline"
        placeholder="One sentence summary"
        size="sm"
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
        <span style={fieldLabelStyle}>Tags</span>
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
            <Input
              aria-label="Add a tag"
              placeholder="Add a tag and press Enter"
              size="sm"
              value={tagInput}
              onChange={setTagInput}
            />
          </div>
          <Button type="button" color="secondary" size="md" onPress={addTag}>
            Add
          </Button>
        </div>
      </div>
    </>
  );
};
