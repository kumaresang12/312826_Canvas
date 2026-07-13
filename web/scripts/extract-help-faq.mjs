import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(__dirname, '../src/pages/helpSupportData.ts'), 'utf8');
const start = src.indexOf('export const FAQ_CONTENT');
const end = src.indexOf('export const SUPPORT_TAB_LABELS');
const block = src.slice(start, end);
const items = {};
const re = /id: '([^']+)',\s*question: '((?:\\'|[^'])*)',\s*answer:\s*\n?\s*'((?:\\'|[^'])*)'/gs;
let m;
while ((m = re.exec(block))) {
  const id = m[1];
  const question = m[2].replace(/\\'/g, "'");
  const answer = m[3].replace(/\\'/g, "'");
  items[id] = { question, answer };
}

const help = {
  tabs: {
    'user-guide': 'User Guide',
    'product-walkthrough': 'Product Walkthrough',
    training: 'Training',
  },
  categories: {
    'getting-started': 'Getting Started',
    chat: 'Chat',
    projects: 'Projects',
    journeys: 'Journeys',
    'agent-mapping-execution': 'Agent Mapping & Execution',
    'human-in-the-loop-hitl': 'Human-in-the-Lead (HITL)',
    'execution-history-audit': 'Execution History & Audit',
    'marketplace-favorites': 'Marketplace & Favorites',
    'what-is-coming-after-mvp': 'What is Coming After MVP',
  },
  bestPractices:
    'Due to high resolution images in the online documents, please do a Refresh (Ctrl + F5 in Windows or Command + Option + R in Mac) and use Google Chrome for the best viewing experience.',
  page: {
    title: 'Help & Support',
    resourcesTitle: 'Resources',
    faqTitle: 'Frequently Asked Questions',
    showMore: 'Show more',
    loadingResources: 'Loading resources…',
    noResources: 'No resources available yet.',
    watchVideo: 'Watch video',
    openResource: 'Open resource',
    copyright: '© 2026 Accenture. All rights reserved.',
  },
  faq: { items },
};

const outDir = path.join(__dirname, '../src/i18n/locales/en');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'help.json'), JSON.stringify(help, null, 2));
console.log(`Wrote ${Object.keys(items).length} FAQ items to help.json`);
