// Web (Vercel) icin statik cikti: public dosyalari + mobil API katmani.
// Tarayici verisi localStorage'da tutulur; sunucu gerekmez.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'web', 'dist');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

fs.copyFileSync(path.join(root, 'public', 'style.css'), path.join(out, 'style.css'));
fs.copyFileSync(path.join(root, 'public', 'app.js'), path.join(out, 'app.js'));

await build({
  entryPoints: [path.join(root, 'mobile', 'api-local.js')],
  bundle: true,
  format: 'iife',
  outfile: path.join(out, 'api-local.js'),
  logLevel: 'warning',
});

const html = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8')
  .replace('<script src="/app.js"></script>',
    '<script src="/api-local.js"></script><script src="/app.js"></script>');
fs.writeFileSync(path.join(out, 'index.html'), html);
console.log('web/dist hazir');
