-- Données de démonstration pour la page « Univers » (développement uniquement).
DO $$
DECLARE r record; uid int; n int; i int;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('fr',198,'Thuban',1,1,7,'2021-03-01','balanced',false,false,2788,410),
    ('fr',278,'West',6,3,6,'2025-02-10','fleeter',false,false,638,95),
    ('fr',279,'Xolotlan',8,1,6,'2025-05-01','miner',false,false,1116,160),
    ('fr',280,'Yi-SWAN',8,2,6,'2025-08-12','balanced',false,false,690,120),
    ('fr',283,'Buzz',5,1,7,'2026-09-20','balanced',true,false,1900,520),
    ('fr',285,'Dawn',8,3,6,'2026-11-28','fleeter',true,false,2877,890),
    ('fr',150,'Orion',2,2,9,'2016-06-01','balanced',false,true,410,30),
    ('de',1,'Uni1',1,1,13,'2008-01-01','balanced',false,true,1300,90),
    ('de',285,'Dawn',8,3,6,'2026-11-28','balanced',true,false,4100,1200),
    ('de',290,'Ishtar',8,1,8,'2026-10-01','miner',false,false,3000,700),
    ('en',200,'Pegasus',4,4,7,'2023-04-01','fleeter',false,false,900,140),
    ('es',180,'Taurus',10,5,6,'2026-12-01','balanced',true,false,1500,480),
    ('pl',170,'Libra',3,2,9,'2019-01-01','miner',false,false,700,60)
  ) AS t(cc,num,nm,sp,fl,gal,op,cat,rec,closed,pl,onl) LOOP
    INSERT INTO universe (community, number, host, name, speed, speed_fleet_war, speed_fleet_peaceful, galaxies, opened_at, category, recommended, signup_closed, lobby_players, players_online, lobby_at)
    VALUES (r.cc, r.num, format('s%s-%s.ogame.gameforge.com', r.num, r.cc), r.nm, r.sp, r.fl, r.fl, r.gal, r.op::timestamptz, r.cat, r.rec, r.closed, r.pl, r.onl, now())
    ON CONFLICT (host) DO UPDATE SET name = EXCLUDED.name RETURNING id INTO uid;
    IF r.cc = 'pl' THEN CONTINUE; END IF; -- un univers sans joueurs : « première collecte »
    n := r.pl;
    INSERT INTO player (universe_id, game_id, name, status)
      SELECT uid, g, 'Joueur' || g, CASE WHEN g % 7 = 0 THEN 'i' WHEN g % 11 = 0 THEN 'I' WHEN g % 23 = 0 THEN 'v' ELSE '' END
      FROM generate_series(1, n) g ON CONFLICT DO NOTHING;
    UPDATE player SET name = (ARRAY['Kestrel','Nébula','Vortex','Ardent','Spectre','Corvus'])[1 + (uid % 6)] WHERE universe_id = uid AND game_id = 1;
    UPDATE player SET name = (ARRAY['Lyra','Titan','Oryx','Sable','Zéphyr'])[1 + (uid % 5)] WHERE universe_id = uid AND game_id = 2;
    INSERT INTO player_current (player_id, universe_id, ts, total, r_total)
      SELECT id, uid, now(), (5000000 / game_id)::bigint * r.sp, game_id FROM player WHERE universe_id = uid AND game_id <= 3
      ON CONFLICT (player_id) DO NOTHING;
    INSERT INTO event (universe_id, type, created_at) SELECT uid, 'player_inactive', now() - (g || ' minutes')::interval FROM generate_series(1, (r.onl / 4)) g;
  END LOOP;
END $$;
