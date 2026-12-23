-- Valeur des vaisseaux reçus (expéditions, récompenses d'anomalie) : coût de construction en unités standard
-- (1 cristal = 1,5 métal, 1 deutérium = 3 métal), recalculée depuis le détail par type.
UPDATE journal_entry j SET data = jsonb_set(j.data, '{shipsValue}', to_jsonb(v.val))
FROM (
  SELECT e.id, round(sum(s.n::numeric * c.msu)) AS val
  FROM journal_entry e, jsonb_each_text(e.data->'shipsFound') AS s(id, n)
  JOIN (VALUES (202,5000), (203,15000), (204,4500), (205,12000), (206,36500), (207,67500), (208,70000), (209,25000), (210,1500), (211,132500), (212,4500), (213,180000), (214,14000000), (215,135000), (217,8000), (218,227500), (219,54500)) AS c(id, msu) ON c.id = s.id::int
  WHERE jsonb_typeof(e.data->'shipsFound') = 'object'
  GROUP BY e.id
) v
WHERE v.id = j.id;
