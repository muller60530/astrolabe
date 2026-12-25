// Crée un fichier de langue à traduire : node lang-template.mjs <code> "<Nom de la langue>"
// Exemple : node lang-template.mjs de Deutsch  →  lib/lang/de.js, avec toutes les clés et des valeurs vides.
// Une valeur vide reste affichée en français : on peut traduire petit à petit.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const dir = [join(here, 'lib', 'lang'), join(here, '..', 'extension', 'lib', 'lang')].find(existsSync);
const [code, name] = process.argv.slice(2);
if (!dir || !/^[a-z]{2}$/.test(code || '') || !name) { console.error('Usage : node lang-template.mjs <code à 2 lettres> "<Nom de la langue>"'); process.exit(1); }
const out = join(dir, code + '.js');
if (existsSync(out)) { console.error('Existe déjà : ' + out); process.exit(1); }
globalThis.RadarLang = {};
new Function(readFileSync(join(dir, 'en.js'), 'utf8'))();
const en = globalThis.RadarLang.en;
const strings = Object.fromEntries(Object.keys(en.strings).sort().map((k) => [k, '']));
writeFileSync(out, `/*
 * Radar Galactique Companion — fichier de langue : ${name}.
 * Clé = texte français de l'extension, valeur = traduction. Une valeur vide reste en français.
 * Modèle : lib/lang/en.js (même clés, traduites en anglais).
 */
(globalThis.RadarLang = globalThis.RadarLang || {}).${code} = {
  name: ${JSON.stringify(name)},
  // Abréviations remplacées dans les textes de Radar (mot entier) : vaisseaux et unités. Exemple anglais : ${JSON.stringify(en.words || {})}
  words: {},
  strings: ${JSON.stringify(strings, null, 4).replace(/\n/g, '\n  ')}
};
`);
console.log('Créé : ' + out + ' (' + Object.keys(strings).length + ' textes à traduire)');
