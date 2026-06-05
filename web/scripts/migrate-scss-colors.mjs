/**
 * One-off helper: replace hardcoded hex in SCSS with theme CSS variables.
 * Run: node scripts/migrate-scss-colors.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.join(__dirname, '..');

const files = [
  'library/styles/tokens.scss',
  'src/styles/mcp.scss',
  'src/components/agent-creation/agent-creation.scss',
  'src/styles/journey-flow.scss',
  'src/styles/app-shell/chat.scss',
  'src/styles/notification-center.scss',
  'src/styles/index.scss',
  'src/styles/home-page.scss',
  'src/styles/app-shell/layout.scss',
  'src/styles/app-shell/canvas.scss',
  'src/styles/app-shell/canvas-overrides.scss',
  'src/styles/EarlyPreviewPage.scss',
  'src/components/markdown/MermaidDiagram.scss',
  'src/styles/preview.scss',
  'src/styles/mock-form-client.scss',
].map((f) => path.join(webRoot, f));

/** Order matters: longer / more specific patterns first. */
const replacements = [
  [/var\(\s*(--[\w-]+)\s*,\s*#[0-9a-fA-F]{3,8}\s*\)/gi, 'var($1)'],
  [/var\(\s*(--[\w-]+)\s*,\s*rgba?\([^)]+\)\s*\)/gi, 'var($1)'],
  [/#46AFB8\b/gi, 'var(--color-brand-teal)'],
  [/#46afb8\b/gi, 'var(--color-brand-teal)'],
  [/#D9A439\b/gi, 'var(--color-gradient-end)'],
  [/#d9a439\b/gi, 'var(--color-gradient-end)'],
  [/#27[Dd]58[Ff]\b/g, 'var(--color-journey-badge-completed)'],
  [/#1[eE]163[cCe]\b/g, 'var(--color-text-primary)'],
  [/#1[eE]1[bB]3[fF]\b/g, 'var(--color-chat-tab-active-text)'],
  [/#1[fF]2937\b/g, 'var(--color-text-primary)'],
  [/#111827\b/g, 'var(--color-text-primary)'],
  [/#374151\b/g, 'var(--color-text-primary)'],
  [/#1[dD]163[dD]\b/g, 'var(--color-reassignment-banner-text)'],
  [/#74777[Aa]\b/g, 'var(--color-text-muted)'],
  [/#74777[aA];;/g, 'var(--color-text-muted);'],
  [/#5[fF]6872\b/g, 'var(--color-text-secondary)'],
  [/#5[cC]5[fF]62\b/g, 'var(--color-text-secondary)'],
  [/#6[bB]747[dD]\b/g, 'var(--color-chat-muted-text)'],
  [/#6[eE]7781\b/g, 'var(--color-chat-secondary-text)'],
  [/#818992\b/g, 'var(--color-chat-tertiary-text)'],
  [/#6[bB]7280\b/g, 'var(--color-text-tertiary)'],
  [/#9[cC][aA]3[aA][fF]\b/g, 'var(--color-text-tertiary)'],
  [/#667085\b/g, 'var(--color-text-tertiary)'],
  [/#808283\b/g, 'var(--color-icon-default)'],
  [/#75787[aA]\b/g, 'var(--color-mcp-label)'],
  [/#[Ff]{2}[Ff]{4}\b/g, 'var(--color-white)'],
  [/#[Ff][Cc][Ff][Cc][Ff][Cc]\b/g, 'var(--color-bg-default)'],
  [/#[Ff][Aa][Ff][Bb][Ff][Bb]\b/g, 'var(--color-journey-card-surface)'],
  [/#[Ff]9[Ff][Bb][Ff][Cc]\b/g, 'var(--color-chat-composer-bg)'],
  [/#[Ff]5[Ff]8[Ff]8\b/g, 'var(--color-bg-muted)'],
  [/#[Ff]3[fF]4[fF]6\b/g, 'var(--color-bg-muted-alt)'],
  [/#[Ff]2[fF]3[fF]5\b/g, 'var(--color-mcp-code-bg)'],
  [/#[Ff]2[fF]6[fF]8\b/g, 'var(--color-chat-tab-hover-bg)'],
  [/#[Ff]6[fF]9[fF]8\b/g, 'var(--color-agent-surface)'],
  [/#[Ff]7[fF]7[fF]7\b/g, 'var(--color-bg-muted)'],
  [/#[Ee]5[eE]7[eE][bB]\b/g, 'var(--color-border-default-alt)'],
  [/#[Dd][Ff][Ee]7[eE]8\b/g, 'var(--color-border-default)'],
  [/#[Cc][Ff][Dd]7[dD][dD]\b/g, 'var(--color-chat-composer-border)'],
  [/#[Dd]9[eE]0[eE]5\b/g, 'var(--color-chat-tab-border)'],
  [/#[Cc]7[dD]2[dD]4\b/g, 'var(--color-journey-readonly-border)'],
  [/#[Bb][Dd][Cc]5[cC][bB]\b/g, 'var(--color-chat-scrollbar)'],
  [/#[Ee]7[eE]9[eE][eE]\b/g, 'var(--color-mcp-code-bg-hover)'],
  [/#[Ee]6[eE]9[eE][cC]\b/g, 'var(--color-border-default-alt)'],
  [/#[Dd][Bb][Ee]1[eE]6\b/g, 'var(--color-border-default-alt)'],
  [/#[Dd]1[dD]5[dD][bB]\b/g, 'var(--color-border-muted)'],
  [/#[Ee][Ff]4444\b/g, 'var(--color-danger)'],
  [/#[Dd][Cc]2626\b/g, 'var(--color-danger)'],
  [/#10[bB]981\b/g, 'var(--color-success)'],
  [/#[Ff]59[eE]0[bB]\b/g, 'var(--color-warning)'],
  [/#[Ee]67[eE]22\b/g, 'var(--color-journey-warning-alt)'],
  [/#6366[fF]1\b/g, 'var(--color-accent-indigo)'],
  [/#4[fF]46[eE]5\b/g, 'var(--color-info)'],
  [/#4[aA][bB]8[bB]3\b/g, 'var(--color-brand-teal)'],
  [/#8[bB]5[cC][fF]6\b/g, 'var(--color-journey-purple-accent)'],
  [/#7[cC]3[aA][eE][dD]\b/g, 'var(--color-journey-purple-border)'],
  [/#[Bb]7[aA]8[fF]9\b/g, 'var(--color-journey-mix-accent)'],
  [/#1[eE]1[aA]44\b/g, 'var(--color-mcp-code-dark-bg)'],
  [/#3[aA]9[aA][aA]3\b/g, 'var(--color-accent-teal-dark)'],
  [/#[Cc]69433\b/g, 'var(--color-secondary-hover)'],
  [/#000000\b/g, 'var(--color-black)'],
  [/#fff\b/g, 'var(--color-white)'],
  [/#FFF\b/g, 'var(--color-white)'],
  [/#111\b/g, 'var(--color-text-primary)'],
  [/#666\b/g, 'var(--color-text-muted)'],
];

for (const file of files) {
  if (!fs.existsSync(file)) continue;
  let content = fs.readFileSync(file, 'utf8');
  const before = content;
  for (const [pattern, replacement] of replacements) {
    content = content.replace(pattern, replacement);
  }
  if (content !== before) {
    fs.writeFileSync(file, content);
    console.log('Updated:', path.relative(webRoot, file));
  }
}

console.log('Done.');
