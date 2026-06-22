import { describe, it, expect } from 'vitest';
import { parseLinkContent } from '../../src/utils/parseLinkContent';

describe('parseLinkContent', () => {
  it('should parse simple markdown links', () => {
    const content = '[Demo Video](https://example.com/media)';
    const result = parseLinkContent(content);
    expect(result).toEqual([{ label: 'Demo Video', url: 'https://example.com/media' }]);
  });

  it('should parse multiple markdown links', () => {
    const content = `[Demo Video](https://example.com/media)
- [View in Console](https://example.com/console)
- [Another Link](https://example.com/another)`;
    const result = parseLinkContent(content);
    expect(result).toHaveLength(3);
    expect(result[0]).toEqual({ label: 'Demo Video', url: 'https://example.com/media' });
    expect(result[1]).toEqual({ label: 'View in Console', url: 'https://example.com/console' });
    expect(result[2]).toEqual({ label: 'Another Link', url: 'https://example.com/another' });
  });

  it('should handle URLs with parentheses', () => {
    const content = '[Wikipedia](https://en.wikipedia.org/wiki/Example_(disambiguation))';
    const result = parseLinkContent(content);
    expect(result).toEqual([
      { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Example_(disambiguation)' }
    ]);
  });

  it('should handle URLs with query parameters', () => {
    const content = '[Preview](https://example.com/preview?mode=reader&id=123)';
    const result = parseLinkContent(content);
    expect(result).toEqual([
      { label: 'Preview', url: 'https://example.com/preview?mode=reader&id=123' }
    ]);
  });

  it('should handle URLs with multiple nested parentheses', () => {
    const content = '[Link](https://example.com/path(with(nested)parens)end)';
    const result = parseLinkContent(content);
    expect(result).toEqual([
      { label: 'Link', url: 'https://example.com/path(with(nested)parens)end' }
    ]);
  });

  it('should handle mixed content with text and links', () => {
    const content = `Here are some useful links:
- [Demo Video](https://mediaexchange.accenture.com/media/t/1_j0qpbv98)
- [View in Console](https://reinventionconsole.accenture.com/briefcase/preview)
- [Knowledge](https://kxdocuments.accenture.com/contribution/22ba9076-d126-41a1-ba74-98437c1bdc8c)
Some more text here.`;
    const result = parseLinkContent(content);
    expect(result).toHaveLength(3);
    expect(result[0].label).toBe('Demo Video');
    expect(result[1].label).toBe('View in Console');
    expect(result[2].label).toBe('Knowledge');
  });

  it('should handle empty content', () => {
    const content = '';
    const result = parseLinkContent(content);
    expect(result).toEqual([]);
  });

  it('should handle content with no links', () => {
    const content = 'This is just plain text with no links.';
    const result = parseLinkContent(content);
    expect(result).toEqual([]);
  });

  it('should handle labels with special characters', () => {
    const content = '[Demo & Test (v2)](https://example.com)';
    const result = parseLinkContent(content);
    expect(result).toEqual([
      { label: 'Demo & Test (v2)', url: 'https://example.com' }
    ]);
  });
});

