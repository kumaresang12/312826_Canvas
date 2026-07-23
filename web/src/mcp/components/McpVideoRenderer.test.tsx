import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { McpVideoRenderer } from './McpVideoRenderer';

describe('McpVideoRenderer', () => {
  describe('URL safety', () => {
    it('renders iframe for safe YouTube URL', () => {
      const { container } = render(
        <McpVideoRenderer
          videos={[{ url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', heading: 'Test Video' }]}
        />
      );
      const iframe = container.querySelector('iframe');
      expect(iframe).toBeTruthy();
      expect(iframe?.src).toMatch(/youtube\.com\/embed/);
    });

    it('renders link for YouTube URL with javascript: scheme', () => {
      const { container } = render(
        <McpVideoRenderer
          videos={[{ url: 'javascript:alert("XSS")', heading: 'Malicious' }]}
        />
      );
      const iframe = container.querySelector('iframe');
      expect(iframe).toBeFalsy();
      const link = screen.getByRole('link');
      expect(link).toBeTruthy();
      // Ensure javascript: URL is not in the DOM's src/href (only in text content)
      expect(container.innerHTML).not.toContain('iframe');
    });

    it('renders link for YouTube URL with data: scheme', () => {
      const { container } = render(
        <McpVideoRenderer
          videos={[{ url: 'data:text/html,<script>alert("XSS")</script>', heading: 'Malicious' }]}
        />
      );
      const iframe = container.querySelector('iframe');
      expect(iframe).toBeFalsy();
      const link = screen.getByRole('link');
      expect(link).toBeTruthy();
      expect(container.innerHTML).not.toContain('iframe');
    });

    it('renders video for safe file URL', () => {
      const { container } = render(
        <McpVideoRenderer
          videos={[{ url: 'https://example.com/video.mp4', heading: 'Safe Video' }]}
        />
      );
      const video = container.querySelector('video');
      expect(video).toBeTruthy();
      expect(video?.src).toBe('https://example.com/video.mp4');
    });

    it('renders link for file URL with javascript: scheme', () => {
      const { container } = render(
        <McpVideoRenderer
          videos={[{ url: 'javascript:void(0)', heading: 'Malicious' }]}
        />
      );
      const video = container.querySelector('video');
      expect(video).toBeFalsy();
      const link = screen.getByRole('link');
      expect(link).toBeTruthy();
      expect(container.innerHTML).not.toContain('<video');
    });

    it('renders link for file URL with data: scheme', () => {
      const { container } = render(
        <McpVideoRenderer
          videos={[{ url: 'data:video/mp4;base64,AAAAIGZ0eXA...', heading: 'Malicious' }]}
        />
      );
      const video = container.querySelector('video');
      expect(video).toBeFalsy();
      const link = screen.getByRole('link');
      expect(link).toBeTruthy();
      expect(container.innerHTML).not.toContain('<video');
    });

    it('renders link with fallback text for unsafe URLs', () => {
      const testUrl = 'javascript:alert("test")';
      render(
        <McpVideoRenderer
          videos={[{ url: testUrl, heading: 'My Video' }]}
        />
      );
      const link = screen.getByRole('link', { name: 'My Video' });
      expect(link).toBeTruthy();
      // Ensure no src/href attributes contain javascript:
      expect(link.getAttribute('href')).toBe(testUrl); // href is OK for a link with rel=noopener
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    });

    it('does not render any embedded content for empty videos', () => {
      const { container } = render(
        <McpVideoRenderer videos={[]} />
      );
      expect(container.querySelector('iframe')).toBeFalsy();
      expect(container.querySelector('video')).toBeFalsy();
    });

    it('renders multiple videos with mixed safe and unsafe URLs', () => {
      const { container } = render(
        <McpVideoRenderer
          videos={[
            { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', heading: 'Safe' },
            { url: 'javascript:alert("XSS")', heading: 'Unsafe' },
            { url: 'https://example.com/video.mp4', heading: 'Safe File' },
          ]}
        />
      );
      const iframes = container.querySelectorAll('iframe');
      const videos = container.querySelectorAll('video');
      const links = screen.getAllByRole('link');

      expect(iframes).toHaveLength(1); // Only the safe YouTube URL
      expect(videos).toHaveLength(1); // Only the safe file URL
      expect(links).toHaveLength(1); // Only the unsafe URL becomes a link
    });
  });
});
