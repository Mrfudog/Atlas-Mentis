-- Einstellungen der Installation, gesetzt in der Seite (Admin › Transfer,
-- REQ-490): heute die Gegenstelle der Übernahme (Adresse, Token
-- verschlüsselt) und ob diese Installation Übernahmen annimmt. Bisher
-- standen sie nur in `.env` und brauchten einen Neustart; `.env` gilt
-- weiter, wo hier nichts steht.
--
-- Kein Artikel, kein Register: die Tabelle wandert weder mit einer
-- Ausfuhr noch mit einer Übernahme (REQ-199). Nur neu angelegt, nichts
-- geändert oder entfernt. Nummer auf origin/preprod nachgesehen (188 ist
-- die letzte).

create table if not exists install_setting (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);
