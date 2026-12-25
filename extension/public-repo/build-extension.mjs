// Construit l'extension pour Chrome et Firefox à partir de extension/ (copie des fichiers ; manifeste adapté pour Firefox).
// Les calculs (butin, fret, vol, combat) sont ceux du site : public/assets/js/calc.js et report.js sont recopiés dans extension/lib.
import { cpSync, copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'extension'), dist = join(root, 'dist');
for (const f of ['calc.js', 'report.js']) copyFileSync(join(root, 'public', 'assets', 'js', f), join(src, 'lib', f));
// Fichiers de langue : toutes les langues de lib/lang sont chargées (manifeste et panneau), sans liste à tenir à jour
function langFiles(dir) { try { return readdirSync(join(dir, 'lib', 'lang')).filter((f) => f.endsWith('.js')).sort().map((f) => 'lib/lang/' + f); } catch (e) { return []; } }
function withLangs(list, files) { const i = list.findIndex((f) => f.startsWith('lib/lang/')); if (i < 0) return list; const rest = list.filter((f) => !f.startsWith('lib/lang/')); rest.splice(i, 0, ...files); return rest; }
function panelLangs(html, files) { return html.replace(/(\s*<script src="\.\.\/lib\/lang\/[^"]+"><\/script>)+/, files.map((f) => '\n<script src="../' + f + '"></script>').join('')); }
rmSync(dist, { recursive: true, force: true });
for (const target of ['chrome', 'firefox']) {
  const out = join(dist, target);
  mkdirSync(out, { recursive: true });
  cpSync(src, out, { recursive: true });
  const m = JSON.parse(readFileSync(join(src, 'manifest.json'), 'utf8'));
  for (const cs of m.content_scripts) cs.js = withLangs(cs.js, langFiles(out));
  const panel = join(out, 'sidepanel', 'panel.html');
  writeFileSync(panel, panelLangs(readFileSync(panel, 'utf8'), langFiles(out)));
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
