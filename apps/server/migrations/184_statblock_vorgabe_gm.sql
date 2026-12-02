-- Der Statblock ist Spielenden verborgen (REQ-405, SV-1 b, Leitung 2.12.2026).
--
-- Die Ausnahme (Spielerfigur und Gefolge) setzte 179; die Vorgabe selbst
-- blieb offen, weil ein verborgener Statblock sein Token auf der Karte
-- mitnahm. Seit SV-1 b steht das Token für sich (`tokenShownRegardless`,
-- `redactMap`): Lage, Grösse und Name nach Kartenregel bleiben, die Werte
-- gehen nicht hinaus.
--
-- Nur, wo die Art noch keine Vorgabe trägt (eine andere Stufe bleibt), und
-- als Migration nur einmal: wer sie danach im Register auf offen stellt,
-- behält das. Kein Artikel wird geändert:
-- ein Statblock mit eigener Stufe (`Visibility.audience`) behält sie.
-- Zurück: `update interface_def set default_audience = null where name = 'Statblock';`
-- Nummer nach dem Stand von preprod (183 inspiration-arcadia) und offenen Zweigen (#514 ohne Migration).

update interface_def set default_audience = 'gm'
 where name = 'Statblock' and default_audience is null;
