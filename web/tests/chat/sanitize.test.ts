/**
 * Tests for the chat XSS sanitization utility.
 *
 * Verifies that DOMPurify correctly strips dangerous tags and attributes
 * from chat message content to prevent Cross-Site Scripting (XSS) attacks.
 */

import { describe, expect, it } from 'vitest';

import { sanitizeHtml, sanitizeMarkdownContent } from '../../src/chat/utils/sanitize';

// ---------------------------------------------------------------------------
// sanitizeHtml — strict allow-list used by SafeHtml component
// ---------------------------------------------------------------------------

describe('sanitizeHtml', () => {
  it('removes <script> tags and their content', () => {
    const result = sanitizeHtml('<b>Hello</b><script>alert("xss")</script>');
    expect(result).not.toContain('<script>');
    expect(result).not.toContain('alert');
    expect(result).toContain('<b>Hello</b>');
  });

  it('removes <style> tags', () => {
    const result = sanitizeHtml('<p>Text</p><style>body{display:none}</style>');
    expect(result).not.toContain('<style>');
    expect(result).toContain('<p>Text</p>');
  });

  it('removes inline event handlers (onerror, onclick, etc.)', () => {
    const result = sanitizeHtml('<a href="https://example.com" onclick="alert(1)">link</a>');
    expect(result).not.toContain('onclick');
    expect(result).toContain('<a');
    expect(result).toContain('href="https://example.com"');
  });

  it('preserves allowed tags: b, i, em, strong, a, p, br', () => {
    const input = '<b>bold</b> <i>italic</i> <em>em</em> <strong>st</strong> <p>p</p> <br> <a href="#">link</a>';
    const result = sanitizeHtml(input);
    expect(result).toContain('<b>bold</b>');
    expect(result).toContain('<i>italic</i>');
    expect(result).toContain('<em>em</em>');
    expect(result).toContain('<strong>st</strong>');
    expect(result).toContain('<p>p</p>');
    expect(result).toContain('<br>');
    expect(result).toContain('<a href="#">link</a>');
  });

  it('strips disallowed tags (e.g. <div>, <img>, <iframe>)', () => {
    const result = sanitizeHtml('<div>safe text</div><iframe src="evil.com"></iframe>');
    expect(result).not.toContain('<div>');
    expect(result).not.toContain('<iframe>');
    // Text content of stripped tags is still preserved by DOMPurify
    expect(result).toContain('safe text');
  });

  it('enforces allow-list by removing non-allowed tags and attributes', () => {
    const result = sanitizeHtml('<img src="x" alt="x"><svg><g>icon</g></svg><p style="color:red">ok</p>');
    expect(result).not.toContain('<img');
    expect(result).not.toContain('<svg');
    expect(result).not.toContain('style=');
    expect(result).toContain('<p>ok</p>');
  });

  it('removes javascript: URLs from href attributes', () => {
    const result = sanitizeHtml('<a href="javascript:alert(1)">click</a>');
    expect(result).not.toContain('javascript:');
  });

  it('removes data: URLs from href attributes', () => {
    const result = sanitizeHtml('<a href="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">click</a>');
    expect(result).not.toContain('data:');
  });

  it('removes vbscript: URLs from href attributes', () => {
    const result = sanitizeHtml('<a href="vbscript:msgbox(1)">click</a>');
    expect(result).not.toContain('vbscript:');
  });

  it('removes non-allowlisted attributes from allowed tags', () => {
    const result = sanitizeHtml('<a href="https://example.com" title="x" rel="noopener">link</a>');
    expect(result).toContain('<a href="https://example.com">link</a>');
    expect(result).not.toContain('title=');
    expect(result).not.toContain('rel=');
  });

  it('returns empty string for empty input', () => {
    expect(sanitizeHtml('')).toBe('');
  });

  it('handles plain text without markup safely', () => {
    const result = sanitizeHtml('Hello, world!');
    expect(result).toBe('Hello, world!');
  });

  it('does not alter protocol-like substrings in plain text', () => {
    const result = sanitizeHtml('metadata: keep this; javascript: appears as plain text');
    expect(result).toContain('metadata:');
    expect(result).toContain('javascript:');
  });

  it('strips <script> injected within an attribute value', () => {
    const result = sanitizeHtml('<a href="x" title="<script>alert(1)</script>">link</a>');
    expect(result).not.toContain('<script>');
  });

  it('removes re-emergent HTML comment markers after repeated replacement', () => {
    const result = sanitizeHtml('<!<!--- comment --->>');
    expect(result).not.toContain('<!--');
    expect(result).not.toContain('-->');
  });

  it('removes re-emergent script tags from nested script payloads', () => {
    const result = sanitizeHtml('<scrip<script>is removed</script>t>alert(123)</script>');
    expect(result).not.toContain('<script');
    expect(result).not.toContain('</script>');
    expect(result).not.toContain('alert(123)');
  });

  it('removes script blocks closed with parser-error attributes', () => {
    const result = sanitizeHtml('<script>alert(1)</script foo="bar">');
    expect(result).not.toContain('<script');
    expect(result).not.toContain('alert(1)');
  });
});

// ---------------------------------------------------------------------------
// sanitizeMarkdownContent — broader allow-list used by MarkdownRenderer
// ---------------------------------------------------------------------------

describe('sanitizeMarkdownContent', () => {
  it('removes <script> tags from markdown with embedded HTML', () => {
    const result = sanitizeMarkdownContent('**Bold** <script>alert("xss")</script>');
    expect(result).not.toContain('<script>');
    expect(result).not.toContain('alert');
  });

  it('removes <iframe> tags', () => {
    const result = sanitizeMarkdownContent('Text <iframe src="https://evil.com"></iframe>');
    expect(result).not.toContain('<iframe>');
  });

  it('preserves common markdown-generated tags (h1, code, table, ul)', () => {
    const input = '<h1>Title</h1><code>snippet</code><ul><li>item</li></ul>';
    const result = sanitizeMarkdownContent(input);
    expect(result).toContain('<h1>Title</h1>');
    expect(result).toContain('<code>snippet</code>');
    expect(result).toContain('<ul>');
    expect(result).toContain('<li>item</li>');
  });

  it('strips on* event handler attributes', () => {
    const result = sanitizeMarkdownContent('<img src="x.png" onerror="alert(1)" alt="img">');
    expect(result).not.toContain('onerror');
    expect(result).toContain('<img');
  });

  it('returns empty string for empty input', () => {
    expect(sanitizeMarkdownContent('')).toBe('');
  });

  it('removes style tags that could hide content or inject CSS', () => {
    const result = sanitizeMarkdownContent('<p>Text</p><style>.x{content:"xss"}</style>');
    expect(result).not.toContain('<style>');
    expect(result).toContain('<p>Text</p>');
  });

  it('removes data: and vbscript: URLs in markdown HTML attributes', () => {
    const result = sanitizeMarkdownContent('<a href="data:text/html,hi">d</a><a href="vbscript:msgbox(1)">v</a>');
    expect(result).not.toContain('data:');
    expect(result).not.toContain('vbscript:');
  });
});
