// Construit les paquets Chrome/Edge et Firefox de l'extension dans extension/dist/ :
//  - dist/chrome, dist/firefox : version complète (développement, tests) ;
//  - dist/public-chrome, dist/public-firefox : première version publique et bêta, sans la partie alertes
//    (alerte d'attaque, menaces Orion, relève des missions d'anomalie). Mêmes sources : lib/flavor.js dit ce qui est actif.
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

const FLAVORS = { full: { alerts: true }, public: { alerts: false } };
for (const [flavor, flags] of Object.entries(FLAVORS)) for (const target of ['chrome', 'firefox']) {
  const out = join(dist, flavor === 'full' ? target : flavor + '-' + target);
  mkdirSync(out, { recursive: true });
  for (const f of files) cpSync(join(here, f), join(out, f), { recursive: true });
  const m = structuredClone(base);
  // Drapeaux de la version : un petit fichier lu en premier par les pages, le panneau et le service de fond
  const flavorJs = '/* Version de l\'extension (généré par build.mjs) */\nglobalThis.RadarFlavor = ' + JSON.stringify(Object.assign({ name: flavor }, flags)) + ';\n';
  writeFileSync(join(out, 'lib', 'flavor.js'), flavorJs);
  writeFileSync(join(out, 'background.js'), flavorJs + readFileSync(join(here, 'background.js'), 'utf8'));
  const panel = join(out, 'sidepanel', 'panel.html');
  writeFileSync(panel, readFileSync(panel, 'utf8').replace('<script src="../lib/calc.js"></script>', '<script src="../lib/flavor.js"></script>\n<script src="../lib/calc.js"></script>'));
  for (const cs of m.content_scripts) {
    if (cs.world !== 'MAIN' && cs.js.includes('content/guard.js')) cs.js.splice(cs.js.indexOf('content/guard.js') + 1, 0, 'lib/flavor.js');
    if (!flags.alerts) cs.js = cs.js.filter((j) => j !== 'content/alerts.js');
  }
  if (!flags.alerts) rmSync(join(out, 'content', 'alerts.js'), { force: true });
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
