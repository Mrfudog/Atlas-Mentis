-- Die Sitzung zeigt ihr Board und ihr Kapitel (REQ-399).
--
-- Ganz oben in der Vollansicht stehen zwei Collections:
-- die Boards, die `partOf` auf die Sitzung zeigen, als Kacheln in ihrer
-- Kurzansicht (der Skizze), und das Kapitel (Arc), zu dem die Sitzung
-- gehört, aufklappbar (`show: 'expand'`) — aufgeklappt mit seinem Inhalt.
-- Dieselbe Zeile wie in `packages/registry/src/interfaces.ts` (Session).
--
-- Eingefügt vorn, vor allem anderen: so kommt dieselbe Reihenfolge heraus,
-- ob T-151 (171, ordnet hinter `se-live` neu) vorher oder nachher läuft.
-- Nur wo die Anordnung ein Array ist und `se-boards` noch fehlt —
-- zweimal laufen ändert nichts. Kein Artikel und keine Kante wird geändert.
-- Nummer beim Anlegen nachgesehen: 171 gehört T-151 (#450), 172 ist vergeben, 173 belegt feature/gruppenpool.

with alt as (
  select e.el, e.ord
    from interface_def d
    cross join jsonb_array_elements(d.views::jsonb -> 'full') with ordinality as e(el, ord)
   where d.name = 'Session'
     and jsonb_typeof(d.views::jsonb -> 'full') = 'array'
     and not exists (
       select 1 from jsonb_array_elements(d.views::jsonb -> 'full') as x where x ->> 'id' = 'se-boards'
     )
),
stelle as (
  select 0::bigint as ord
),
neu as (
  select el, ord, 0 as sub from alt
  union all
  select b.el, s.ord, b.sub
    from (values
      ('{"id":"se-boards","el":"collection","text":"Boards","path":[{"relation":"partOf","dir":"in"}],"types":["Board"],"show":"tiles","sort":{"by":"name"}}'::jsonb, 1),
      ('{"id":"se-chapters","el":"collection","text":"Chapters","path":[{"relation":"partOf"}],"types":["Arc","Chapter"],"show":"expand","sort":{"by":"name"}}'::jsonb, 2)
    ) as b(el, sub)
    cross join stelle s
)
update interface_def d
   set views = jsonb_set(d.views::jsonb, '{full}', (select jsonb_agg(el order by ord, sub) from neu))
 where d.name = 'Session'
   and exists (select 1 from alt);
