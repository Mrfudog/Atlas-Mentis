-- Spielerebenen nennen keine E-Mail-Adresse mehr (Rückmeldung der Leitung
-- 3.12.2026, Datenschutz).
--
-- Eine Spielerebene hiess „<Kontoname> · <Kampagne>" (T-164, Migration
-- 069, `sorgeSpielerEbene`). Ist der Kontoname eine E-Mail-Adresse, stand
-- die Adresse im Namen der Ebene — in jeder Liste, im Kompendium und im
-- Export. Neu angelegte nennen seither die Figur oder „Player"
-- (`spielerAnzeige`); diese Migration zieht die bestehenden nach, mit
-- derselben Regel: die Figur des Kontos in dieser Kampagne
-- (`app_user_actor.campaign_id`, die erste nach Namen), sonst „Player".
--
-- **Nur der Name**, und nur an Ebenen, die einem Konto als Spielerebene
-- einer Kampagne gehören (`app_user_layer` mit `owner` und
-- `campaign_id`), deren Konto eine Adresse als Namen trägt und deren Name
-- noch mit dieser Adresse beginnt. Wer die Ebene umbenannt hat, behält
-- seinen Namen. Gelöscht wird nichts.
-- Nummer nach dem Stand von preprod (190 installationseinstellung).

create temp table _t191 on commit drop as
select g.layer_id as id,
       left(
         coalesce(
           (select nullif(btrim(fi.payload->>'name'), '')
              from app_user_actor a
              join component fi on fi.entity_id = a.actor_id and fi.type = 'Identity'
             where a.user_id = g.user_id and a.campaign_id = g.campaign_id
               and position('@' in coalesce(fi.payload->>'name', '')) = 0
               and nullif(btrim(fi.payload->>'name'), '') is not null
             order by fi.payload->>'name'
             limit 1),
           'Player'
         ) || substr(i.payload->>'name', length(u.name) + 1),
         80
       ) as name
  from app_user_layer g
  join app_user u on u.id = g.user_id
  join component i on i.entity_id = g.layer_id and i.type = 'Identity'
 where g.owner
   and g.campaign_id is not null
   and position('@' in u.name) > 0
   and left(i.payload->>'name', length(u.name)) = u.name;

update component c
   set payload = jsonb_set(c.payload, '{name}', to_jsonb(t.name))
  from _t191 t
 where c.entity_id = t.id and c.type = 'Identity';

update entity set updated_at = now(), revision = revision + 1 where id in (select id from _t191);
