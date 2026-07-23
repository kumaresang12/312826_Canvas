import { describe, expect, it } from 'vitest';

import { getRenderableVideoSource, toYouTubeEmbedUrl } from '../../src/mcp/components/McpVideoRenderer';

describe('McpVideoRenderer URL host validation', () => {
  it('accepts canonical youtube.com watch URLs', () => {
    const embed = toYouTubeEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(embed).toBe('https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1');
  });

  it('accepts youtu.be short URLs', () => {
    const embed = toYouTubeEmbedUrl('https://youtu.be/dQw4w9WgXcQ');
    expect(embed).toBe('https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1');
  });

  it('rejects attacker-controlled hosts that include youtube.com as substring', () => {
    expect(toYouTubeEmbedUrl('https://youtube.com.evil-example.net/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(toYouTubeEmbedUrl('https://evil-youtube.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(toYouTubeEmbedUrl('https://evil-example.net/path/youtube.com/watch?v=dQw4w9WgXcQ')).toBeNull();
  });

  it('does not classify untrusted hosts as renderable youtube sources', () => {
    const source = getRenderableVideoSource('https://youtube.com.evil-example.net/watch?v=dQw4w9WgXcQ');
    expect(source).toBeNull();
  });
});
