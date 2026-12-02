import { join } from 'node:path';

export interface Config {
  port: number;
  host: string;
  databaseUrl: string;
  /** Wem `X-Forwarded-*` geglaubt wird. Ungesetzt: niemandem. */
  trustProxy: boolean | string;
  /** Welche Umgebung das ist (`ATLAS_ENV`); ungesetzt: keine Angabe. */
  env: AtlasEnv | null;
  /** Wo die Bilder liegen (`ASSET_DIR`, T-114, E-032 a). */
  assetDir: string;
  /** Wie gross ein Bild sein darf, in Bytes (`ASSET_MAX_MB`, Vorgabe 40). */
  assetMaxBytes: number;
  /** Wo die Aufnahmen der Sitzungen liegen (`RECORDING_DIR`, REQ-196) — Vorgabe im Volume der Bilder. */
  recordingDir: string;
  /**
   * **Die Gegenstelle der Übernahme** (T-130): Adresse und API-Token der
   * anderen Installation (`ATLAS_PEER_URL`, `ATLAS_PEER_TOKEN`). Nur am
   * Server — das Token geht nie an den Browser. Ungesetzt: keine.
   */
  peerUrl: string | null;
  peerToken: string | null;
  /** Nimmt diese Installation Übernahmen an? Nur `ATLAS_TRANSFER_ACCEPT=1` (oder `true`). */
  transferAccept: boolean;
  /** Wohin die Sicherung vor einer Übernahme geht (`ATLAS_BACKUP_DIR`); ungesetzt: keine. */
  backupDir: string | null;
}

export type AtlasEnv = 'dev' | 'prod';

/* Die Leitung soll auf einen Blick sehen, ob die Daten hier sicher sind
   (T-070): auf dev ersetzen Ausrollen und Einlesen den Bestand, auf prod
   nicht. Nur die zwei Wörter zählen — ein Tippfehler heisst „keine
   Angabe" und nicht still „prod". */
function atlasEnv(raw: string | undefined): AtlasEnv | null {
  const v = raw?.trim().toLowerCase();
  return v === 'dev' || v === 'prod' ? v : null;
}

/* Hinter Caddy kommt jede Anfrage als http vom Proxy. Ohne Vertrauen
   bekäme das Sitzungs-Cookie nie `secure`, und die Anmeldebremse zählte
   alle Fehlversuche einer einzigen Adresse zu — der des Proxys. Vertraut
   wird nur, wer genannt ist: eine Liste wie `loopback,uniquelocal` oder
   `true` für jeden. */
function trustProxy(raw: string | undefined): boolean | string {
  const v = raw?.trim();
  if (!v || v === 'false') return false;
  if (v === 'true') return true;
  return v;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: Number(env['PORT'] ?? 8080),
    // Bind to loopback by default: the reverse proxy is what faces the network.
    host: env['HOST'] ?? '127.0.0.1',
    databaseUrl:
      env['DATABASE_URL'] ?? 'postgres://nebelwacht:nebelwacht@localhost:5432/nebelwacht',
    trustProxy: trustProxy(env['TRUST_PROXY']),
    env: atlasEnv(env['ATLAS_ENV']),
    /* Im Container ein Volume (`/data/assets`, compose); lokal neben dem
       Arbeitsverzeichnis, damit `pnpm dev:server` ohne Einstellung läuft. */
    assetDir: env['ASSET_DIR']?.trim() || join(process.cwd(), 'daten', 'bilder'),
    /* Im selben Volume wie die Bilder, damit Deploy und Sicherung nichts Neues brauchen. */
    recordingDir: env['RECORDING_DIR']?.trim() || join(env['ASSET_DIR']?.trim() || join(process.cwd(), 'daten', 'bilder'), 'recordings'),
    /* Eine Karte ist 5–30 MB (E-032); darüber ist es meist ein Versehen. */
    assetMaxBytes: Math.max(1, Number(env['ASSET_MAX_MB']) || 40) * 1024 * 1024,
    peerUrl: env['ATLAS_PEER_URL']?.trim() || null,
    peerToken: env['ATLAS_PEER_TOKEN']?.trim() || null,
    transferAccept: ['1', 'true'].includes(env['ATLAS_TRANSFER_ACCEPT']?.trim().toLowerCase() ?? ''),
    backupDir: env['ATLAS_BACKUP_DIR']?.trim() || null,
  };
}
