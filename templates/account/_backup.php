<?php
/** Sauvegarde et reprise du suivi : export complet, reprise d'une sauvegarde Radar Galactique ou OGame Nexus. */
$uni = (int) ($uni ?? 0);
?>
<section class="card tr-backup reveal" id="sauvegarde" data-backup>
  <div class="tr-backup-h">
    <div class="tr-backup-ill" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg></div>
    <div>
      <h2>Sauvegarde et reprise</h2>
      <p class="muted small">Tes rapports sont gardés sur le site. Tu peux en télécharger une copie, ou reprendre un historique : une sauvegarde Radar Galactique, ou celle d'<strong>OGame Nexus</strong> (Centre de données › Sauvegarde du compte, fichier <code>ogame-nexus-backup_….json</code>). Les rapports déjà présents ne sont jamais comptés deux fois.</p>
    </div>
  </div>
  <div class="tr-backup-grid">
    <div class="tr-backup-col">
      <span class="tr-backup-t">Sauvegarder</span>
      <a class="btn small" href="/compte/suivi/sauvegarde.json" download>Tout mon suivi (JSON)</a>
      <?php if ($uni): ?><a class="btn ghost small" href="/compte/suivi/sauvegarde.json?univers=<?= $uni ?>" download>Cet univers seulement</a><?php endif; ?>
    </div>
    <div class="tr-backup-col tr-backup-drop">
      <span class="tr-backup-t">Reprendre une sauvegarde</span>
      <label class="tr-backup-file"><input type="file" accept=".json,application/json" data-backup-file><span>Choisir un fichier ou le déposer ici</span></label>
      <p class="small" data-backup-sum aria-live="polite"></p>
      <button type="button" class="btn primary small" data-backup-go hidden>Reprendre ces rapports</button>
      <progress max="100" value="0" data-backup-bar hidden></progress>
      <p class="muted small" data-backup-out aria-live="polite"></p>
    </div>
  </div>
  <?= csrf_field() ?>
</section>
<script src="<?= asset('js/backup.js') ?>" defer></script>
