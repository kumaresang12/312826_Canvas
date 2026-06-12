import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const target = path.join(__dirname, '../src/i18n/locales/fr/help.json');

let text = fs.readFileSync(target, 'utf8');
text = text.replace(/^\uFEFF/, '');
if (text.includes('Ã')) {
  text = Buffer.from(text, 'latin1').toString('utf8');
}
fs.writeFileSync(target, text, 'utf8');
console.log('Fixed encoding for fr/help.json');
