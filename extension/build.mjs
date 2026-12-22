// Construit les paquets Chrome/Edge et Firefox de l'extension dans extension/dist/.
// Usage : node extension/build.mjs
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, 'dist');
// La bibliothèque de calcul est celle du site : une seule source de vérité.
copyFileSync(join(here, '..', 'public', 'assets', 'js', 'calc.js'), join(here, 'lib', 'calc.js'));
copyFileSync(join(here, '..', 'public', 'assets', 'js', 'report.js'), join(here, 'lib', 'report.js'));
rmSync(dist, { recursive: true, force: true });
const base = JSON.parse(readFileSync(join(here, 'manifest.json'), 'utf8'));
const files = ['background.js', 'content', 'sidepanel', 'lib', 'icons', '_locales'];

for (const target of ['chrome', 'firefox']) {
  const out = join(dist, target);
  mkdirSync(out, { recursive: true });
  for (const f of files) cpSync(join(here, f), join(out, f), { recursive: true });
  const m = structuredClone(base);
  if (target === 'firefox') {
    m.background = { scripts: ['background.js'] };
    delete m.side_panel;
    m.permissions = m.permissions.filter((p) => p !== 'sidePanel');
    m.sidebar_action = { default_panel: 'sidepanel/panel.html', default_title: 'Radar Galactique', default_icon: 'icons/icon.png' };
    m.browser_specific_settings = { gecko: { id: 'companion@radargalactique.com', strict_min_version: '128.0' } };
  }
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(m, null, 2));
  console.log('Extension prête :', out);
}
