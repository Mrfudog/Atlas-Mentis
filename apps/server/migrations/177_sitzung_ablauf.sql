-- Der Ablauf einer Sitzung, ihr Board und ihre Notizen (REQ-401, REQ-402).
--
-- 1. Die `partOf`-Kante trägt neben `rank` eine Gruppe (`group`,
--    „Faction scenes") und `optional` — so ordnet die Leitung die Szenen
--    eines Abends, ohne die Reihenfolge im Kapitel anzufassen. Nur, wo die
--    Eigenschaften noch fehlen.
-- 2. Die Vollansicht der Session: das Board als Board (`show: 'board'`),
--    darunter die Notizen (`se-notes`, neu), der Ablauf (`se-contains`
--    mit `show: 'flow'`, Rang und Gruppe an der Kante) und das Kapitel —
--    alle vor `se-live`; jeder Bereich einklappbar (`fold`). Dieselbe Zeile
--    wie in `packages/registry/src/interfaces.ts` (Session).
--    Bekannte Elemente bekommen ihre neuen Einstellungen dazu (eine eigene
--    Angabe, die hier nicht genannt ist, bleibt); was niemand kennt, bleibt
--    in seiner Reihenfolge hinter `se-live`. Nur, wo die Anordnung ein
--    Array ist und `se-notes` noch fehlt — zweimal laufen ändert nichts.
--    Kein Artikel und keine Kante wird geändert.
-- Nummer beim Anlegen nachgesehen (30.11.2026): 175 ist die letzte auf preprod, 176 belegt feature/play-dashboards-ebenen (#493); beide fassen andere Zeilen an, die Folge ist gleich.

update relation_def
   set props = jsonb_set(
         jsonb_set(
           props,
           '{properties,group}',
           '{"type":"string","title":"Group","description":"A group in the order of the larger article, e.g. “Faction scenes”."}'::jsonb
         ),
         '{properties,optional}',
         '{"type":"boolean","title":"Optional","description":"This part may be skipped, e.g. an optional faction scene."}'::jsonb
       )
 where type = 'partOf'
   and jsonb_typeof(props -> 'properties') = 'object'
   and not ((props -> 'properties') ? 'group');

with alt as (
  select e.el, e.ord
    from interface_def d
    cross join jsonb_array_elements(d.views::jsonb -> 'full') with ordinality as e(el, ord)
   where d.name = 'Session'
     and jsonb_typeof(d.views::jsonb -> 'full') = 'array'
     and not exists (
       select 1 from jsonb_array_elements(d.views::jsonb -> 'full') as x where x ->> 'id' = 'se-notes'
     )
),
neu_einstellung(id, patch, rang) as (
  values
    ('se-boards', '{"text":"Board","show":"board","fold":true}'::jsonb, 1),
    ('se-contains', '{"text":"Scenes","show":"flow","sort":{"by":"rank"},"groupBy":"group","fold":true}'::jsonb, 3),
    ('se-chapters', '{"fold":true}'::jsonb, 4),
    ('se-live', '{}'::jsonb, 5),
    ('se-people', '{"fold":true}'::jsonb, null),
    ('se-fight', '{"fold":true}'::jsonb, null),
    ('se-places', '{"fold":true}'::jsonb, null),
    ('se-maps', '{"fold":true}'::jsonb, null),
    ('se-prep', '{"text":"Preparation","fold":true}'::jsonb, null),
    ('se-desc', '{"text":"Description","fold":true}'::jsonb, null),
    ('se-f', '{"text":"Fields","fold":true}'::jsonb, null),
    ('se-b', '{"text":"Text","fold":true}'::jsonb, null)
),
neu as (
  select a.el || coalesce(n.patch, '{}'::jsonb) as el,
         coalesce(n.rang, 100 + a.ord) as ord
    from alt a
    left join neu_einstellung n on n.id = a.el ->> 'id'
  union all
  select '{"id":"se-notes","el":"notes","text":"Notes","fold":true}'::jsonb, 2
   where exists (select 1 from alt)
)
update interface_def d
   set views = jsonb_set(d.views::jsonb, '{full}', (select jsonb_agg(el order by ord) from neu))
 where d.name = 'Session'
   and exists (select 1 from alt);
