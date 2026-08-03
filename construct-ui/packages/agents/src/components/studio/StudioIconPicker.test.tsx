import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { StudioIconPicker } from './StudioIconPicker';

vi.mock('@riai/canvas-ui', () => ({
  Button: ({
    children,
    onPress,
    ...rest
  }: {
    children?: React.ReactNode;
    onPress?: () => void;
    [key: string]: unknown;
  }) => (
    <button type="button" onClick={onPress} {...rest}>
      {children}
    </button>
  ),
  resolveIcon: () => null,
}));

describe('StudioIconPicker', () => {
  it('adds selected image as the second-to-last icon (before upload)', async () => {
    const onChange = vi.fn();
    const onUploaded = vi.fn();

    const { rerender } = render(
      <StudioIconPicker
        value="bot"
        customIcons={[]}
        onChange={onChange}
        onUploaded={onUploaded}
      />,
    );

    expect(screen.getByTestId('studio-icon-upload')).toBeInTheDocument();

    const fileInput = screen.getByTestId('studio-icon-file-input') as HTMLInputElement;
    const file = new File(['fake-image'], 'avatar.png', { type: 'image/png' });
    const dataUrl = 'data:image/png;base64,aaa';

    vi.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementation(function (
      this: FileReader,
    ) {
      Object.defineProperty(this, 'result', { value: dataUrl, configurable: true });
      this.onload?.({ target: this } as ProgressEvent<FileReader>);
    });

    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(onUploaded).toHaveBeenCalledWith([dataUrl], 'custom:0');
    });

    rerender(
      <StudioIconPicker
        value="custom:0"
        customIcons={[dataUrl]}
        onChange={onChange}
        onUploaded={onUploaded}
      />,
    );

    expect(screen.getByLabelText('Select uploaded icon 1')).toBeInTheDocument();
    expect(screen.getByLabelText('Select uploaded icon 1').querySelector('img')).toHaveAttribute(
      'src',
      dataUrl,
    );

    const tiles = screen.getByRole('listbox').querySelectorAll('button, label');
    expect(tiles).toHaveLength(14);
    expect(tiles[tiles.length - 2]).toHaveAttribute('aria-label', 'Select uploaded icon 1');
    expect(tiles[tiles.length - 1]).toHaveAttribute('aria-label', 'Upload custom icon');
  });
});
