<?php
use Radar\Controller\BetaController as B;
/** @var array $pre */
?>
<link rel="stylesheet" href="<?= asset('css/beta.css') ?>">
<div class="crumbs"><a href="/beta">Bêta-test</a> › Nouveau signalement</div>
<div class="head"><div><h1>Signaler un bug</h1><p class="muted">Plus c'est précis, plus vite c'est corrigé : ce que tu faisais, ce que tu attendais, ce qui s'est passé.</p></div></div>
<form method="post" action="/beta" enctype="multipart/form-data" class="card bt-form"><?= csrf_field() ?>
  <div class="bt-grid3">
    <label class="bt-field"><span>Type</span><select name="type"><?php foreach (B::KINDS as $k => $l): ?><option value="<?= e($k) ?>"><?= e($l) ?></option><?php endforeach; ?></select></label>
    <label class="bt-field"><span>Partie concernée</span><select name="zone"><?php foreach (B::AREAS as $k => $l): ?><option value="<?= e($k) ?>"<?= $pre['area'] === $k ? ' selected' : '' ?>><?= e($l) ?></option><?php endforeach; ?></select></label>
    <label class="bt-field"><span>Gravité <em class="muted">(bug)</em></span><select name="gravite"><?php foreach (B::SEVERITY as $k => $l): ?><option value="<?= e($k) ?>"<?= $k === 'genant' ? ' selected' : '' ?>><?= e($l) ?></option><?php endforeach; ?></select></label>
  </div>
  <label class="bt-field"><span>Titre</span><input type="text" name="titre" required minlength="4" maxlength="140" placeholder="ex. Le panneau d'envoi ne charge pas le deutérium"></label>
  <label class="bt-field"><span>Description</span><textarea name="description" required minlength="10" rows="6" maxlength="8000" placeholder="Ce qui se passe, ce que tu attendais"></textarea></label>
  <label class="bt-field"><span>Étapes pour le reproduire <em class="muted">(facultatif)</em></span><textarea name="etapes" rows="4" maxlength="4000" placeholder="1. J'ouvre l'envoi de flotte&#10;2. Je clique sur …&#10;3. …"></textarea></label>
  <div class="bt-grid3">
    <label class="bt-field"><span>Version de l'extension</span><input type="text" name="version" maxlength="20" value="<?= e($pre['version']) ?>" placeholder="ex. 1.46.0"></label>
    <label class="bt-field"><span>Navigateur</span><input type="text" name="navigateur" maxlength="80" value="<?= e($pre['browser']) ?>" placeholder="ex. Chrome 131, Firefox 133"></label>
    <label class="bt-field"><span>Page du jeu <em class="muted">(facultatif)</em></span><input type="text" name="page" maxlength="300" value="<?= e($pre['page_url']) ?>" placeholder="ex. galaxie, messages"></label>
  </div>
  <label class="bt-field"><span>Capture d'écran <em class="muted">(facultatif : PNG, JPEG ou WebP, 1 Mo au plus)</em></span><input type="file" name="capture" accept="image/png,image/jpeg,image/webp"></label>
  <p class="muted small">Pense à masquer ce que tu ne veux pas montrer (coordonnées, pseudo) sur la capture. Elle n'est visible que de toi et de l'équipe.</p>
  <div class="row"><button type="submit" class="primary">Envoyer le signalement</button><a href="/beta">Annuler</a></div>
</form>
