-- Der Bestandsstempel als Zähler (#539; Hebel 2 in
-- docs/vorschlaege/Laden-Analyse.md).
--
-- Bisher war der Stempel `count(*) || max(updated_at)` über `entity`. Das
-- sieht nicht jedes Schreiben: `updated_at` ist `now()`, also der Beginn der
-- Transaktion, und wer gleichzeitig einen Artikel löscht und einen anderen
-- zurückholt, lässt Zahl und jüngste Zeit gleich stehen. Dann hielt der
-- Server den alten Bestand, bis jemand wieder schrieb — ein zurückgeholter
-- Artikel war 404 (loeschen.spec, im CI rot), und am Tisch konnten zwei
-- gleichzeitige Schreiben eines davon unsichtbar machen.
--
-- Jetzt zählt ein Auslöser jede Anweisung, die `entity` ändert. Die Zeile
-- ist gesperrt, bis die Transaktion endet, also steigt der Zähler in der
-- Reihenfolge, in der geschrieben wird, und jedes Schreiben ändert ihn —
-- auch eines aus einem anderen Prozess (Einfuhr). Statt zweier Durchläufe
-- über die Tabelle ist der Stempel eine Zeile.
--
-- Nur neu angelegt, nichts geändert oder entfernt. Nummer: 192 ist die
-- letzte auf preprod, 191 belegt der offene PR #538.

create table if not exists bestand_stand (
  id boolean primary key default true check (id),
  n bigint not null
);
insert into bestand_stand (id, n) values (true, 0) on conflict (id) do nothing;

create or replace function bestand_stand_zaehlen() returns trigger
language plpgsql as $$
begin
  update bestand_stand set n = n + 1 where id;
  return null;
end
$$;

drop trigger if exists entity_bestand_stand on entity;
create trigger entity_bestand_stand
  after insert or update or delete on entity
  for each statement execute function bestand_stand_zaehlen();
