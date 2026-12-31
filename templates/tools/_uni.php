<label class="field">Univers (réglages de vitesse et de débris)
  <select data-uni>
    <option value="" data-fleet="1" data-eco="1" data-gal="9" data-sys="499" data-dg="1" data-ds="1" data-df="0.3" data-dfd="0" data-deut="1" data-top="0">Réglages standard</option>
    <?php foreach ($universes as $un): ?>
      <option value="<?= (int) $un['id'] ?>" <?= $u && (int) $u['id'] === (int) $un['id'] ? 'selected' : '' ?>
        data-fleet="<?= (int) $un['speed_fleet_war'] ?>" data-fleet-peace="<?= (int) $un['speed_fleet_peaceful'] ?>" data-fleet-hold="<?= (int) ($un['speed_fleet_holding'] ?? $un['speed_fleet_peaceful']) ?>" data-eco="<?= (int) $un['speed'] ?>"
        data-gal="<?= (int) $un['galaxies'] ?>" data-sys="<?= (int) $un['systems'] ?>" data-dg="<?= $un['donut_galaxy'] ? 1 : 0 ?>" data-ds="<?= $un['donut_system'] ? 1 : 0 ?>"
        data-df="<?= e($un['debris_factor']) ?>" data-dfd="<?= e($un['debris_factor_def']) ?>" data-deut="<?= e($un['deut_save_factor']) ?>" data-top="<?= (int) $un['top_score'] ?>"
        ><?= e(strtoupper($un['community']) . ' · ' . ($un['name'] ?: $un['host'])) ?></option>
    <?php endforeach; ?>
  </select>
</label>
