-- Namensteile und Aufpreis der umgebauten Varianten nachtragen (E-220, D114).
--
-- Migration 163 machte die eingelesenen Varianten zu Enhancements; ihre
-- Namensteile (`namePrefix`, `nameSuffix`) und Aufpreise (`priceAdd`,
-- `priceMult`) kannte der Importer damals noch nicht (T-300 kam später),
-- also stehen sie an keiner. Der Abgleich vom 02.12.2026 (5etools-src
-- v2.41.4, dieselben Quellen wie dev) fand 87 solche Varianten — ein
-- `only-new` legt sie nicht noch einmal an (Peg-Id wieder mit `Item`,
-- `PEG_TYP`), füllt aber auch nichts nach. Das tut diese Migration:
--
-- **Nur, wo leer.** Je Peg-Id die Werte aus der Datei; was am Artikel
-- schon steht, bleibt (`neu || bestehend`, rechts gewinnt). Nur Artikel
-- der Art `Enhancement`; auf einer Installation ohne sie (frisch, oder
-- ohne diese Bücher) ist nichts zu tun. Gelöscht wird nichts.
-- Zurück: die Schlüssel wieder entfernen, wo sie den Werten hier gleichen.
-- Nummer nach dem Stand von preprod (184 statblock-vorgabe-gm).

create temp table _e220 (id text primary key, werte jsonb) on commit drop;
insert into _e220 (id, werte) values
  ('e5_0077a88623e6', '{"namePrefix": "+3 "}'::jsonb),
  ('e5_017d69a96734', '{"namePrefix": "Drow +2 "}'::jsonb),
  ('e5_0413389fee65', '{"namePrefix": "Frost Brand "}'::jsonb),
  ('e5_0fcb2915c98b', '{"namePrefix": "Gloomwrought "}'::jsonb),
  ('e5_130df23a51d7', '{"nameSuffix": " of the Fallen"}'::jsonb),
  ('e5_18678b2e5071', '{"nameSuffix": " of the Planes"}'::jsonb),
  ('e5_18deefa6170f', '{"namePrefix": "Dragon Slayer "}'::jsonb),
  ('e5_19ead03a9581', '{"nameSuffix": " of Necrotic Resistance"}'::jsonb),
  ('e5_1a2e8644b95b', '{"namePrefix": "Drow +1 "}'::jsonb),
  ('e5_1c4acc2799a6', '{"nameSuffix": " of Fire Resistance"}'::jsonb),
  ('e5_1e9348036a44', '{"namePrefix": "Dried Leech "}'::jsonb),
  ('e5_1f3b69d82e07', '{"namePrefix": "Holy Avenger "}'::jsonb),
  ('e5_226a4452cd0e', '{"namePrefix": "Defender "}'::jsonb),
  ('e5_22dc5ca12444', '{"namePrefix": "Giant Slayer "}'::jsonb),
  ('e5_2632e9ddd119', '{"namePrefix": "Moon-Touched "}'::jsonb),
  ('e5_27668b570f4b', '{"namePrefix": "Fool''s "}'::jsonb),
  ('e5_28ff13533cea', '{"namePrefix": "+2 "}'::jsonb),
  ('e5_2f547e042ddd', '{"namePrefix": "Cast-Off "}'::jsonb),
  ('e5_32afda49c801', '{"namePrefix": "Adamantine ", "priceAdd": 50000}'::jsonb),
  ('e5_339dee1e4fff', '{"nameSuffix": " of Lightning Resistance"}'::jsonb),
  ('e5_33cfae483312', '{"nameSuffix": " of Throne''s Command"}'::jsonb),
  ('e5_35d3394abf00', '{"nameSuffix": " of Cold Resistance"}'::jsonb),
  ('e5_3760b8553340', '{"nameSuffix": " of Acid Resistance"}'::jsonb),
  ('e5_3aa1d08f6faa', '{"namePrefix": "+2 "}'::jsonb),
  ('e5_3fbb4682bc64', '{"nameSuffix": " of Thunder Resistance"}'::jsonb),
  ('e5_42509493da99', '{"namePrefix": "+3 "}'::jsonb),
  ('e5_436d88ab03b8', '{"namePrefix": "Dragon Wing "}'::jsonb),
  ('e5_46ba2a4d5bfa', '{"nameSuffix": " of Psychic Resistance"}'::jsonb),
  ('e5_4a777548ec9a', '{"nameSuffix": " of Poison Resistance"}'::jsonb),
  ('e5_4c073910e0f0', '{"nameSuffix": " of Weightlessness"}'::jsonb),
  ('e5_5003438082e5', '{"namePrefix": "+3 "}'::jsonb),
  ('e5_56ae011ee16b', '{"namePrefix": "Vorpal "}'::jsonb),
  ('e5_5ba567fd7cfa', '{"namePrefix": "+1 "}'::jsonb),
  ('e5_5d7f5270574b', '{"nameSuffix": " of Wounding"}'::jsonb),
  ('e5_64d189a8ffae', '{"nameSuffix": " of Slaying"}'::jsonb),
  ('e5_6a07e8d41918', '{"nameSuffix": " of Melodies"}'::jsonb),
  ('e5_75ccdbb3e904', '{"namePrefix": "Berserker "}'::jsonb),
  ('e5_7bf4f6acfb6f', '{"namePrefix": "Drow +2 "}'::jsonb),
  ('e5_7ca98b619ab7', '{"namePrefix": "Feywrought "}'::jsonb),
  ('e5_7e5e1195207a', '{"namePrefix": "+1 "}'::jsonb),
  ('e5_82e3e7172520', '{"nameSuffix": " of Force Resistance"}'::jsonb),
  ('e5_89668b9b2e82', '{"namePrefix": "Bloodseeker "}'::jsonb),
  ('e5_903b240ac649', '{"namePrefix": "Winged "}'::jsonb),
  ('e5_915548d2c4b1', '{"namePrefix": "Starshot "}'::jsonb),
  ('e5_95128e64700d', '{"namePrefix": "Flame Tongue "}'::jsonb),
  ('e5_95d83c484a67', '{"namePrefix": "Drow +3 "}'::jsonb),
  ('e5_968c3ea9066f', '{"namePrefix": "Dancing "}'::jsonb),
  ('e5_96a96dcfe7f6', '{"nameSuffix": " of Gleaming"}'::jsonb),
  ('e5_98495e4d702b', '{"namePrefix": "+3 "}'::jsonb),
  ('e5_9b4b8547f633', '{"namePrefix": "+1 "}'::jsonb),
  ('e5_9caebc6a598f', '{"nameSuffix": " of Vengeance"}'::jsonb),
  ('e5_9ffa11bceac2', '{"namePrefix": "+3 "}'::jsonb),
  ('e5_a0f3fdb2687d', '{"namePrefix": "Antimagic "}'::jsonb),
  ('e5_a4420d1ef6d5', '{"namePrefix": "Mithral "}'::jsonb),
  ('e5_a47872a5a4a8', '{"nameSuffix": " of Fungal Spores"}'::jsonb),
  ('e5_acc2b0560eb5', '{"namePrefix": "Smoldering "}'::jsonb),
  ('e5_add339d8332d', '{"namePrefix": "Mariner''s "}'::jsonb),
  ('e5_b091bae7340e', '{"namePrefix": "Forcebreaker "}'::jsonb),
  ('e5_b6458c3ff827', '{"namePrefix": "Adamantine "}'::jsonb),
  ('e5_b8fb6ace32bc', '{"namePrefix": "Crystal "}'::jsonb),
  ('e5_bad3a8090727', '{"namePrefix": "+1 "}'::jsonb),
  ('e5_bbdad297343a', '{"namePrefix": "+1 "}'::jsonb),
  ('e5_bcd535929c61', '{"namePrefix": "Slumbering Dragon''s Wrath "}'::jsonb),
  ('e5_be7b432568a5', '{"namePrefix": "Walloping "}'::jsonb),
  ('e5_c1eb84f59825', '{"namePrefix": "Silvered ", "priceAdd": 10000}'::jsonb),
  ('e5_c6cf875b524d', '{"namePrefix": "Clockwork "}'::jsonb),
  ('e5_c86f6facfdd8', '{"namePrefix": "Luck Blade "}'::jsonb),
  ('e5_cb0bf8262dbb', '{"namePrefix": "Silvered "}'::jsonb),
  ('e5_cd2a91889e41', '{"namePrefix": "+2 "}'::jsonb),
  ('e5_cf9e9641bb3d', '{"nameSuffix": " of Life Stealing"}'::jsonb),
  ('e5_d07f7e1a082b', '{"namePrefix": "Nine Lives Stealer "}'::jsonb),
  ('e5_d46779c980b3', '{"namePrefix": "Ascendant Dragon''s Wrath "}'::jsonb),
  ('e5_d49de97e4e8c', '{"nameSuffix": " of Sharpness"}'::jsonb),
  ('e5_d4fc8d3630dc', '{"namePrefix": "Wakened Dragon''s Wrath "}'::jsonb),
  ('e5_d5d194dd8d14', '{"namePrefix": "Stirring Dragon''s Wrath "}'::jsonb),
  ('e5_dc6c60b2ce29', '{"namePrefix": "Adamantine "}'::jsonb),
  ('e5_dc8f3b60c00f', '{"namePrefix": "+2 "}'::jsonb),
  ('e5_dd076fe5dedd', '{"namePrefix": "Vicious "}'::jsonb),
  ('e5_e16ca87b0c54', '{"namePrefix": "Drow +1 "}'::jsonb),
  ('e5_e6351b9eaf1f', '{"namePrefix": "Dragonlance "}'::jsonb),
  ('e5_ea2cc6b48270', '{"nameSuffix": " of Warning"}'::jsonb),
  ('e5_f2cfa74a4c5d', '{"namePrefix": "Drow +3 "}'::jsonb),
  ('e5_f93c3e8fb1f5', '{"nameSuffix": " Barding", "priceMult": 4}'::jsonb),
  ('e5_fa02d3c42de6', '{"nameSuffix": " of Radiant Resistance"}'::jsonb),
  ('e5_fb78da625ed4', '{"namePrefix": "+2 "}'::jsonb),
  ('e5_fe19b003412d', '{"namePrefix": "Glimmering Moon "}'::jsonb),
  ('e5_feeecb9e2d4f', '{"nameSuffix": " of Conflagration"}'::jsonb);

create temp table _e220_ziel on commit drop as
select e.id, e.werte
  from _e220 e
  join component m on m.entity_id = e.id and m.type = '__meta' and m.payload -> 'interfaces' ->> 0 = 'Enhancement'
 where not exists (
   select 1 from component f
    where f.entity_id = e.id and f.type = 'ItemFeature'
      and (e.werte - array(select jsonb_object_keys(f.payload))) = '{}'::jsonb
 );

update component f
   set payload = t.werte || f.payload
  from _e220_ziel t
 where f.entity_id = t.id and f.type = 'ItemFeature';

insert into component (entity_id, type, payload)
select t.id, 'ItemFeature', t.werte
  from _e220_ziel t
 where not exists (select 1 from component f where f.entity_id = t.id and f.type = 'ItemFeature');

update entity set updated_at = now(), revision = revision + 1 where id in (select id from _e220_ziel);
