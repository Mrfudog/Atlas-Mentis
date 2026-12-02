---
id: "F-010"
title: "Anmeldung & Konten"
typ: "feature"
epic: "[[EP-02 Zugang & Betrieb]]"
beschreibung: "Passwort je Konto, Einladungen, Kontoverwaltung in der Seite, Demo."
tags: ["vtt", "feature"]
---
# F-010 Anmeldung & Konten

Passwort je Konto, Einladungen, Kontoverwaltung in der Seite, Demo.

Epic: [[EP-02 Zugang & Betrieb]]

## Verwaltung › Konten (REQ-229, 02.12.2026)

Die Seite **Admin** (`/admin`, nur `is_admin`) vergibt die Verwaltung, sperrt und
entsperrt Konten und zeigt den Stand der Installation. Geprüft wird am Server.

```mermaid
flowchart LR
  A[Admin-Seite] -->|PATCH /api/admin/accounts/:id| R{nur is_admin?}
  R -- nein --> X[403]
  R -- ja --> S{selbst entziehen<br/>oder letzte Verwaltung?}
  S -- ja --> K[409 mit Grund]
  S -- nein --> U[app_user schreiben]
  U --> L[event_log<br/>account.admin / account.disabled]
  U -->|gesperrt| D[Sitzungen weg]
```

## Stories

<!-- stories:anfang — erzeugt von anforderungen.mjs, nicht von Hand ändern -->
7 Stories · 17 Punkte · 4 steht · 2 offen · 1 verworfen

| Story | Rolle | Prio | Stand |
|---|---|---|---|
| [[REQ-031]] Anmelden mit Passwort | Spieler | 1 | steht |
| [[REQ-032]] Anmeldung über Nextcloud/OIDC | – | 4 | verworfen |
| [[REQ-033]] Konten | Verwaltung | 1 | steht |
| [[REQ-034]] Einladen per Link | Spielleitung | 2 | steht |
| [[REQ-228]] Verlorene Einladung neu ausgeben | Spielleitung | 4 | offen |
| [[REQ-229]] Konten in der Seite verwalten | Verwaltung | 3 | steht |
| [[REQ-266]] Demo-Zugang | Verwaltung | 5 | offen |
<!-- stories:ende -->
