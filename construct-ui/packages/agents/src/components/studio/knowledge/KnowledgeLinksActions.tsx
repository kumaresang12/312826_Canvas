import React from 'react';
import { Button } from '@riai/canvas-ui';

export type KnowledgeLinksActionsProps = {
  canPreview: boolean;
};

export const KnowledgeLinksActions: React.FC<KnowledgeLinksActionsProps> = ({ canPreview }) => (
  <div
    style={{
      display: 'flex',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 8,
    }}
  >
    <Button type="button" color="tertiary" onPress={() => undefined}>
      Cancel
    </Button>
    <Button type="button" color="secondary" isDisabled={!canPreview} onPress={() => undefined}>
      Preview content
    </Button>
    <Button type="button" color="secondary" onPress={() => undefined}>
      Save as draft
    </Button>
    <Button
      type="button"
      color="primary"
      onPress={() => undefined}
      style={{
        background: 'var(--gradient-linear-01)',
        borderColor: 'transparent',
      }}
    >
      Add knowledge source
    </Button>
  </div>
);
