-- Der Stand der Kampagne und die Boards der Leitung in Play
-- (REQ-411, REQ-412; Auftrag der Leitung 02.12.2026).
--
-- Typ `CampaignState` (eigene Karte), den `Campaign` dazunimmt — wie
-- `VisibilityRules` (097). Kein Feld von `CampaignInfo`: das sind die
-- Regeloptionen (T-190), und welche Sitzung gerade läuft, ist keine Regel.
--
-- 1. `currentSession`: die Sitzung am Tisch (Verweis auf eine Session).
--    Play nimmt sie, wenn die Adresse keine nennt.
-- 2. `mode`: `prep` oder `play`; ohne Angabe wie bisher.
-- 3. `playBoards`: weitere Boards, die die Leitung in Play umschaltet.
--
-- Nur, wo schon ein Register steht, und nur, was fehlt; kein Artikel wird
-- geändert, nichts entfernt. Nummer auf origin/preprod nachgesehen (187 ist
-- die letzte).

insert into interface_def (name, label, abstract, extends, schema)
select 'CampaignState', 'Campaign state', true, array[]::text[],
       '{"type":"object","properties":{"currentSession":{"type":"string","format":"link","title":"Current session","description":"The session at the table now. Play opens it for everyone unless a link names another session.","target":{"interfaces":["Session"]}},"mode":{"type":"string","title":"Mode","description":"Preparing or playing. While preparing, the GM’s Play opens on the campaign board and players see that the session has not started.","enum":["prep","play"]},"playBoards":{"type":"array","format":"link","title":"Boards in Play (GM)","description":"More boards the GM can switch to in Play, besides the session’s and the campaign’s. Players do not see this choice.","items":{"type":"string"},"target":{"interfaces":["Board"]}}}}'::json
 where exists (select 1 from interface_def)
on conflict (name) do nothing;

update interface_def
   set extends = extends || array['CampaignState']
 where name = 'Campaign' and not ('CampaignState' = any(extends))
   and exists (select 1 from interface_def where name = 'CampaignState');
