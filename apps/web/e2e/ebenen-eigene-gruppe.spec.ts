/**
 * **Ebenen ohne Gruppe** (Rückmeldung der Leitung 3.12.2026: „Aus Nebel
 * wacht liegt in Astral Adventurer's Guide"): in Campaign › Visibility
 * nach „Layer group → Layer" steht die Ebene der Testkampagne unter
 * „Campaign & player layers" und nicht unter einem Buch. Die Spielerin
 * kommt an die Seite nicht heran; ihr Name in einer Spielerebene ist nie
 * eine Adresse.
 */
import { test, expect } from './hilfen';

test('campaign layers sit in their own group, never under a book', async ({ leitung, spielerin, api, lauf }) => {
  /* Die Kette über die Adresse (geteilter Link) — am Telefon stehen die Vorlagen in einem Menü. */
  await leitung.goto('/campaign?tab=visibility&steps=group:layerGroup,group:layer');
  const gruppe = leitung.getByText('Campaign & player layers', { exact: true }).first();
  await expect(gruppe).toBeVisible();

  /* Am Server: dieselbe Antwort, und jede Kampagnen- oder Spielerebene steht darunter. */
  const als = await api.als('leitung');
  const kampagne = lauf.campaign.id;
  const sicht = (await (await als.get(`/api/campaigns/${kampagne}/visibility?steps=group:layerGroup,group:layer`)).json()) as {
    nodes: { value: string; children: { value: string }[] }[];
  };
  const ebenen = ((await (await als.get(`/api/campaigns/${kampagne}/layers`)).json()) as { layers: { id: string; name: string; kind: string }[] }).layers;
  const kampagnenEbenen = new Set(ebenen.filter((l) => ['campaign', 'player'].includes(l.kind)).map((l) => l.id));
  for (const n of sicht.nodes) {
    if (n.value === '@campaign') continue;
    for (const c of n.children) expect(kampagnenEbenen.has(c.value), `${c.value} unter ${n.value}`).toBe(false);
  }
  for (const l of ebenen.filter((x) => x.kind === 'player')) expect(l.name).not.toContain('@');

  await spielerin.goto('/campaign?tab=visibility&steps=group:layerGroup,group:layer');
  await expect(spielerin.getByText('Campaign & player layers', { exact: true })).toHaveCount(0);
});
