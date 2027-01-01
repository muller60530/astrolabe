// Construit les paquets Chrome/Edge et Firefox de l'extension dans extension/dist/ :
//  - dist/chrome, dist/firefox : version complète (développement, tests) ;
//  - dist/public-chrome, dist/public-firefox : première version publique et bêta, sans la partie alertes
//    (alerte d'attaque, menaces Orion, relève des missions d'anomalie). Mêmes sources : lib/flavor.js dit ce qui est actif.
// Usage : node extension/build.mjs
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync, readdirSync } from 'node:fs';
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

const FLAVORS = {
  full: { alerts: true },
  // Version publique (soumise aux ToolDev) : sans alertes ni rappels, sans envois directs de flotte, sans requête au jeu
  public: { alerts: false, strict: true, off: ['gx.spyDirect', 'combat.recycleDirect', 'gx.recycleDirect', 'recall', 'recall.orion', 'ev.recallLast', 'mv.recallLast'], drop: ['content/dispatch.js', 'content/raidqueue.js', 'content/recall.js', 'content/phalanx.js', 'content/gxscan.js'] }
};
// Fichiers de langue : toutes les langues de lib/lang sont chargées (manifeste et panneau), sans liste à tenir à jour
function langFiles(dir) { try { return readdirSync(join(dir, 'lib', 'lang')).filter((f) => f.endsWith('.js')).sort().map((f) => 'lib/lang/' + f); } catch (e) { return []; } }
function withLangs(list, files) { const i = list.findIndex((f) => f.startsWith('lib/lang/')); if (i < 0) return list; const rest = list.filter((f) => !f.startsWith('lib/lang/')); rest.splice(i, 0, ...files); return rest; }
function panelLangs(html, files) { return html.replace(/(\s*<script src="\.\.\/lib\/lang\/[^"]+"><\/script>)+/, files.map((f) => '\n<script src="../' + f + '"></script>').join('')); }
// Version stricte : les blocs entre « // @strict-remove » et « // @strict-end » sont retirés du code livré,
// les lignes « // @strict-add … » deviennent du code. Version complète : les lignes « @strict-add » sont retirées.
function strictify(dir, strict) {
  for (const f of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, f.name);
    if (f.isDirectory()) { strictify(p, strict); continue; }
    if (!/\.(js|css)$/.test(f.name)) continue;
    const src = readFileSync(p, 'utf8');
    if (!src.includes('@strict-')) continue;   // lignes « // @strict-… » et marques en ligne « /*@strict-remove*/…/*@strict-end*/ »
    const out = []; let skip = false;
    for (const line of src.split('\n')) {
      const t = line.trim();
      if (t === '// @strict-remove' || t === '/* @strict-remove */') { skip = strict; continue; }
      if (t === '// @strict-end' || t === '/* @strict-end */') { skip = false; continue; }
      if (t.startsWith('// @strict-add ')) { if (strict) out.push(line.replace('// @strict-add ', '')); continue; }
      if (!skip) out.push(line);
    }
    let txt = out.join('\n');
    if (strict) txt = txt.replace(/\/\*@strict-remove\*\/[\s\S]*?\/\*@strict-end\*\//g, '');
    writeFileSync(p, txt);
  }
}
for (const [flavor, flags] of Object.entries(FLAVORS)) for (const target of ['chrome', 'firefox', 'orion']) {
  const out = join(dist, flavor === 'full' ? target : flavor + '-' + target);
  mkdirSync(out, { recursive: true });
  for (const f of files) cpSync(join(here, f), join(out, f), { recursive: true });
  const m = structuredClone(base);
  // Drapeaux de la version : un petit fichier lu en premier par les pages, le panneau et le service de fond
  const flavorJs = '/* Version de l\'extension (généré par build.mjs) */\nglobalThis.RadarFlavor = ' + JSON.stringify(flags.strict ? { name: flavor } : Object.assign({ name: flavor }, flags)) + ';\n';
  writeFileSync(join(out, 'lib', 'flavor.js'), flavorJs);
  writeFileSync(join(out, 'background.js'), flavorJs + readFileSync(join(here, 'background.js'), 'utf8'));
  const panel = join(out, 'sidepanel', 'panel.html');
  writeFileSync(panel, readFileSync(panel, 'utf8').replace('<script src="../lib/calc.js"></script>', '<script src="../lib/flavor.js"></script>\n<script src="../lib/calc.js"></script>'));
  if (flags.strict) m.description = 'Espionnage, combats, galaxie, empire, InfoCompte et suivi du compte à côté d\'OGame. Lecture seule de la page : aucune action dans le jeu à la place du joueur.';
  for (const cs of m.content_scripts) {
    if (cs.world !== 'MAIN' && cs.js.includes('content/guard.js')) cs.js.splice(cs.js.indexOf('content/guard.js') + 1, 0, 'lib/flavor.js');
    if (!flags.alerts) cs.js = cs.js.filter((j) => j !== 'content/alerts.js');
    if (flags.drop) cs.js = cs.js.filter((j) => !flags.drop.includes(j));
    cs.js = withLangs(cs.js, langFiles(out));
  }
  writeFileSync(panel, panelLangs(readFileSync(panel, 'utf8'), langFiles(out)));
  if (!flags.alerts) rmSync(join(out, 'content', 'alerts.js'), { force: true });
  // Barre d'envoi de flotte (remplit et clique le formulaire du jeu) : absente de la version officielle
  for (const f of flags.drop || []) rmSync(join(out, f), { force: true });
  strictify(out, !!flags.strict);
  if (flags.strict) {
    m.permissions = m.permissions.filter((p) => p !== 'notifications' && p !== 'alarms');
    writeFileSync(panel, readFileSync(panel, 'utf8')
      .replace(/\s*<button role="tab" data-tab="alerts">[^<]*<\/button>/, '')
      .replace(/\s*<section data-panel="alerts" hidden>[\s\S]*?<\/section>/, ''));
  }
  if (target === 'firefox') {
    m.background = { scripts: ['lib/ogame-request-guard.js', 'background.js'] };
    delete m.side_panel;
    m.permissions = m.permissions.filter((p) => p !== 'sidePanel');
    m.sidebar_action = { default_panel: 'sidepanel/panel.html', default_title: 'Radar Galactique', default_icon: 'icons/icon.png' };
    m.browser_specific_settings = { gecko: { id: 'companion@radargalactique.com', strict_min_version: '128.0' } };
  }
  if (target === 'orion') {
    // Orion (Kagi, WebKit) : script de fond classique, ni panneau latéral ni barre Firefox, pont de page chargeable par balise
    m.background = { scripts: ['lib/ogame-request-guard.js', 'background.js'] };
    delete m.side_panel;
    m.permissions = m.permissions.filter((p) => p !== 'sidePanel');
    m.browser_specific_settings = { gecko: { id: 'companion@radargalactique.com' } };
    m.web_accessible_resources = [{ resources: ['content/page-bridge.js'], matches: ['https://*.ogame.gameforge.com/*'] }];
    m.content_scripts = m.content_scripts.filter((cs) => cs.world !== 'MAIN');
  }
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(m, null, 2));
  console.log('Extension prête :', out);
}
