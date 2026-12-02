-- Der Stand der Kampagne und die Boards der Leitung in Play
-- (REQ-411, REQ-412; Auftrag der Leitung 02.12.2026).
--
-- 1. `Campaign.currentSession`: die Sitzung, die gerade dran ist (Verweis
--    auf eine Session). Play nimmt sie, wenn die Adresse keine nennt.
-- 2. `Campaign.mode`: `prep` oder `play`; ohne Angabe wie bisher.
-- 3. `Campaign.playBoards`: weitere Boards, die die Leitung in Play
--    umschalten kann.
--
-- Nur das Schema wächst, kein Artikel wird geändert, nichts entfernt. Der
-- Seed schreibt nur in eine leere Datenbank, also kommt es hier nach — nur,
-- wo es fehlt. Nummer auf origin/preprod nachgesehen (187 ist die letzte).

update interface_def
   set schema = (schema::jsonb || jsonb_build_object('properties', (schema::jsonb -> 'properties')
         || jsonb_build_object(
              'currentSession', '{"type":"string","format":"link","title":"Current session","description":"The session at the table now. Play opens it for everyone unless a link names another session.","target":{"interfaces":["Session"]}}'::jsonb,
              'mode', '{"type":"string","title":"Mode","description":"Preparing or playing. While preparing, the GM’s Play opens on the campaign board and players see that the session has not started.","enum":["prep","play"]}'::jsonb,
              'playBoards', '{"type":"array","format":"link","title":"Boards in Play (GM)","description":"More boards the GM can switch to in Play, besides the session’s and the campaign’s. Players do not see this choice.","items":{"type":"string"},"target":{"interfaces":["Board"]}}'::jsonb
            )))::json
 where name = 'Campaign'
   and jsonb_typeof(schema::jsonb -> 'properties') = 'object'
   and not ((schema::jsonb -> 'properties') ? 'currentSession');
