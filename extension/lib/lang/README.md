# Langues de l'interface Radar

Les textes de l'extension sont écrits en français dans le code. Chaque fichier de ce dossier traduit ces textes dans une autre langue ; `lib/i18n.js` les applique à l'affichage, seulement dans ce que Radar dessine (les pages du jeu ne sont pas touchées).

- `en.js` — anglais.

## Ajouter une langue

1. Créer le fichier à partir du modèle : `node lang-template.mjs de Deutsch` (depuis la racine du dépôt : `node bin/lang-template.mjs de Deutsch`). Le code est celui de la langue du jeu (balise `ogame-language` : `de`, `es`, `it`, `pl`…).
2. Traduire les valeurs. Une valeur vide reste en français : on peut traduire petit à petit. `en.js` sert de référence.
3. Remplir `words` pour les abréviations (vaisseaux, unités), par exemple `{ GT: 'GT', PT: 'KT', Md: 'Mrd' }`.
4. Reconstruire l'extension. Le fichier est chargé tout seul (manifeste et panneau) et la langue apparaît dans Radar › Apparence › Langue. En mode « Automatique », elle est choisie quand le jeu est dans cette langue.

## Format

```js
(globalThis.RadarLang = globalThis.RadarLang || {}).de = {
  name: 'Deutsch',
  words: { GT: 'GT' },
  strings: {
    "Butin": "Beute",
    "Attaquer": "Angreifen"
  }
};
```

La clé est le texte français exact (ou un morceau de phrase) ; les textes assemblés avec des nombres sont traduits morceau par morceau.
