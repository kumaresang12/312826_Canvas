import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import AttachmentChip, { type Attachment } from './AttachmentChip';

const attachment: Attachment = { id: 'ref-1', name: 'deck.pdf', source: 'device' };

describe('AttachmentChip (RIAI-6155, FR-03)', () => {
  it('shows the file name and the "attached-only" label (chip variant)', () => {
    render(<AttachmentChip attachment={attachment} variant="chip" />);
    expect(screen.getByText('deck.pdf')).toBeTruthy();
    expect(screen.getByText('attached-only')).toBeTruthy();
  });

  it('shows the "attached-only" label in the card variant too', () => {
    render(<AttachmentChip attachment={attachment} variant="card" />);
    expect(screen.getByText('attached-only')).toBeTruthy();
  });

  it('calls onRemove with the attachment id when × is clicked', () => {
    const onRemove = vi.fn();
    render(<AttachmentChip attachment={attachment} variant="chip" onRemove={onRemove} />);

    fireEvent.click(screen.getByRole('button', { name: /remove deck\.pdf/i }));

    expect(onRemove).toHaveBeenCalledWith('ref-1');
  });

  it('renders no remove button when onRemove is not supplied', () => {
    render(<AttachmentChip attachment={attachment} variant="card" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
