import { Component, computed, inject, signal } from '@angular/core';
import { Api, ApiError, type AdminEreignis, type AdminKonto, type AdminSeite, type AdminUebernahme, type AdminUebernahmePruefung } from '../kern/api';
import { Session } from '../kern/session';
import { Stapel } from '../kern/stapel';

/**
 * **Admin — Konten und Installation** (REQ-229).
 *
 * Die Verwaltung der Installation (`is_admin`) vergibt hier die Verwaltung,
 * sperrt und entsperrt Konten und sieht, auf welchem Stand die Installation
 * läuft, und richtet die Übernahme ein (Abschnitt Transfer, REQ-490:
 * Gegenstelle, Token, „Accept transfers"). Was nicht geht, sagt der Server (sich selbst entziehen, die letzte
 * Verwaltung) — die Seite zeigt seinen Satz. Passwörter stehen hier nicht.
 */
@Component({
  selector: 'nw-admin',
  template: `
    <div class="seite">
      <header class="kopf">
        <h1>Admin</h1>
        <p class="dim">Accounts and the state of this installation. Only admins see this page.</p>
      </header>

      @if (!session.isAdmin()) {
        <p class="problem" role="alert">This page is for admins of the installation. Ask an admin to make you one.</p>
      } @else {
        @if (meldung(); as m) {
          <p class="ergebnis" role="status">{{ m }}</p>
        }
        @if (problem(); as p) {
          <p class="problem" role="alert">{{ p }}</p>
        }

        <section class="kasten" aria-label="Accounts">
          <h2>Accounts</h2>
          <div class="tabelle">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Campaigns</th>
                  <th>Last seen</th>
                  <th>Admin</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                @for (k of konten(); track k.id) {
                  <tr [class.aus]="k.disabled">
                    <td>
                      {{ k.name }}
                      @if (k.self) {
                        <span class="dim">(you)</span>
                      }
                    </td>
                    <td class="dim">
                      @for (r of k.roles; track r.campaign; let last = $last) {
                        {{ r.role }} in {{ r.name }}{{ last ? '' : ', ' }}
                      } @empty {
                        —
                      }
                    </td>
                    <td class="dim">{{ k.lastSeen ? datum(k.lastSeen) : '—' }}</td>
                    <td>
                      <label class="schalter">
                        <input
                          type="checkbox"
                          [checked]="k.isAdmin"
                          [disabled]="arbeitet() || (k.self && k.isAdmin)"
                          [attr.aria-label]="'Admin: ' + k.name"
                          [title]="k.self && k.isAdmin ? 'You cannot remove your own admin right.' : 'Admin of this installation'"
                          (change)="setzen(k, { isAdmin: $any($event.target).checked })"
                        />
                        admin
                      </label>
                    </td>
                    <td>
                      @if (k.disabled) {
                        <span class="marke aus">disabled</span>
                        <button type="button" [disabled]="arbeitet()" (click)="setzen(k, { disabled: false })">Enable</button>
                      } @else if (!k.self) {
                        <button type="button" [disabled]="arbeitet()" (click)="setzen(k, { disabled: true })">Disable</button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <p class="fuss">
            Disabling signs the account out everywhere. Passwords are not shown or set here — on the server, use
            <code>user passwd</code>.
          </p>
        </section>

        @if (seite(); as s) {
          <section class="kasten" aria-label="Installation">
            <h2>Installation</h2>
            <dl class="werte">
              <dt>Environment</dt>
              <dd>{{ s.env ?? 'not set' }}</dd>
              <dt>Build</dt>
              <dd>{{ s.build ?? '—' }}</dd>
              <dt>Migrations</dt>
              <dd>
                @if (s.migrations; as m) {
                  {{ m.count }} run, latest <code>{{ m.latest ?? '—' }}</code>
                  @if (m.at) {
                    <span class="dim">({{ datum(m.at) }})</span>
                  }
                } @else {
                  — (no database)
                }
              </dd>
              <dt>Accounts</dt>
              <dd>{{ s.accounts.total }} · {{ s.accounts.admins }} admin · {{ s.accounts.disabled }} disabled</dd>
              <dt>Articles</dt>
              <dd>{{ s.articles }}</dd>
              <dt>Running campaign</dt>
              <dd>
                <select aria-label="Running campaign" [disabled]="arbeitet()" (change)="laufendSetzen($any($event.target).value)">
                  @if (!s.currentCampaign) {
                    <option value="" selected>none</option>
                  }
                  @for (c of s.campaigns; track c.id) {
                    <option [value]="c.id" [selected]="c.id === s.currentCampaign?.id">{{ c.name }}</option>
                  }
                </select>
              </dd>
            </dl>
          </section>

          <section class="kasten" aria-label="Layer owners">
            <h2>Layer owners</h2>
            <p class="fuss">Whoever owns a layer says who else edits it. Adding an owner takes nobody away.</p>
            <ul class="ebenen">
              @for (l of s.layers; track l.id) {
                <li>
                  <span class="name">{{ l.name }}</span>
                  <span class="dim">
                    @for (o of l.owners; track o.id; let last = $last) {
                      {{ o.name }}{{ last ? '' : ', ' }}
                    } @empty {
                      no owner
                    }
                  </span>
                  <select [attr.aria-label]="'Add owner to ' + l.name" [disabled]="arbeitet()"
                          (change)="besitzerDazu(l.id, $any($event.target))">
                    <option value="">add owner…</option>
                    @for (k of aktive(); track k.id) {
                      @if (!besitzt(l, k.id)) {
                        <option [value]="k.id">{{ k.name }}</option>
                      }
                    }
                  </select>
                </li>
              }
            </ul>
          </section>
        }

        @if (uebernahme(); as u) {
          <section class="kasten" aria-label="Transfer">
            <h2>Transfer</h2>
            <p class="fuss">
              Moves articles between this installation and another one (dev ↔ prod), started under Workbench › Transfer.
              Changes here work at once — no restart.
            </p>

            @if (u.canTrigger) {
              <h3>Other installation</h3>
              @if (u.peer; as p) {
                <dl class="werte">
                  <dt>Address</dt>
                  <dd><code>{{ p.url }}</code></dd>
                  <dt>Token</dt>
                  <dd>
                    @if (p.source === 'env') {
                      set in the server’s .env
                    } @else if (!p.readable) {
                      <span class="problem">stored, but this server cannot read it (its secret changed) — enter the token again</span>
                    } @else {
                      set, ends in <code>…{{ p.tokenEnds }}</code>
                    }
                  </dd>
                  <dt>Set</dt>
                  <dd class="dim">
                    @if (p.source === 'env') {
                      from the server’s .env (ATLAS_PEER_URL) — saving here takes over
                    } @else {
                      here{{ p.by ? ' by ' + p.by : '' }}{{ p.updatedAt ? ', ' + datum(p.updatedAt) : '' }}
                    }
                  </dd>
                </dl>
              } @else {
                <p class="dim">No other installation is set up yet.</p>
              }

              <form class="formular" (submit)="$event.preventDefault(); peerSpeichern()">
                <label>
                  Address of the other installation
                  <input type="url" name="peerUrl" autocomplete="off" placeholder="https://atlas.example.org"
                         [value]="peerUrl()" (input)="peerUrl.set($any($event.target).value)" />
                </label>
                <label>
                  API token
                  <input type="password" name="peerToken" autocomplete="new-password"
                         [placeholder]="u.peer?.source === 'page' ? 'leave empty to keep the stored token' : 'atm_… (Account › API tokens there, scope write)'"
                         [value]="peerToken()" (input)="peerToken.set($any($event.target).value)" />
                </label>
                <div class="knoepfe">
                  <button type="submit" [disabled]="arbeitet() || !u.keyAvailable">Save</button>
                  <button type="button" [disabled]="arbeitet()" (click)="pruefen()">Check connection</button>
                  @if (u.peer?.source === 'page') {
                    <button type="button" [disabled]="arbeitet()" (click)="peerEntfernen()">Remove</button>
                  }
                </div>
                @if (!u.keyAvailable) {
                  <p class="problem">The server has no secret to encrypt the token with — set ATLAS_SECRET in its .env first.</p>
                }
              </form>
              @if (pruefung(); as c) {
                <p [class.ergebnis]="c.ok" [class.problem]="!c.ok" role="status" class="pruefung">
                  @if (c.ok) {
                    Connected to {{ c.peer }} ({{ c.remote?.env ?? 'no environment set' }}, {{ c.remote?.articles ?? '?' }} articles,
                    {{ c.remote?.accept ? 'accepts transfers' : 'does not accept transfers' }}).
                    @if (c.hint) {
                      <br />{{ c.hint }}
                    }
                  } @else {
                    {{ c.error }}
                  }
                </p>
              }
            }

            <h3>Accept transfers</h3>
            <label class="schalter">
              <input type="checkbox" aria-label="Accept transfers" [checked]="u.accept.on" [disabled]="arbeitet()"
                     (change)="annehmen($any($event.target).checked)" />
              Accept transfers from another installation
            </label>
            <p class="fuss">
              @switch (u.accept.source) {
                @case ('page') { Set here{{ u.accept.by ? ' by ' + u.accept.by : '' }}{{ u.accept.updatedAt ? ', ' + datum(u.accept.updatedAt) : '' }}. }
                @case ('env') { Switched on in the server’s .env (ATLAS_TRANSFER_ACCEPT) — the switch here takes over. }
                @default { Off by default. }
              }
              Switch it off again when no transfer is planned. Reading (pulling) works without it.
            </p>

            @if (uebernahmeLog().length) {
              <ul class="log">
                @for (e of uebernahmeLog(); track e.id) {
                  <li><span class="dim">{{ datum(e.at) }}</span> {{ uebernahmeText(e.payload) }}</li>
                }
              </ul>
            }
          </section>
        }

        <section class="kasten" aria-label="Account changes">
          <h2>Account changes</h2>
          <ul class="log">
            @for (e of log(); track e.id) {
              <li><span class="dim">{{ datum(e.at) }}</span> {{ logText(e) }}</li>
            } @empty {
              <li class="dim">No changes yet.</li>
            }
          </ul>
        </section>
      }
    </div>
  `,
  styles: `
    .seite { max-width: 1100px; margin: 0 auto; padding: 16px; }
    .kasten { margin: 1.5rem 0; }
    .tabelle { overflow-x: auto; }
    table { border-collapse: collapse; width: 100%; }
    th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--linie, #d8cdb4); vertical-align: middle; }
    tr.aus td:first-child { text-decoration: line-through; }
    .dim, .fuss { opacity: 0.75; }
    .marke.aus { margin-right: 0.5rem; font-size: 0.85em; }
    .schalter { display: inline-flex; gap: 0.35rem; align-items: center; }
    .werte { display: grid; grid-template-columns: max-content 1fr; gap: 0.35rem 1rem; }
    .werte dt { font-weight: 600; }
    .werte dd { margin: 0; }
    .ebenen, .log { list-style: none; padding: 0; }
    .ebenen li { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; padding: 4px 0; border-bottom: 1px solid var(--linie, #d8cdb4); }
    .ebenen .name { font-weight: 600; }
    .ebenen select { margin-left: auto; }
    .problem { color: var(--fehler, #a02020); }
    .formular { display: grid; gap: 0.6rem; max-width: 560px; margin-top: 0.75rem; }
    .formular label { display: grid; gap: 0.2rem; }
    .formular input { width: 100%; box-sizing: border-box; }
    .knoepfe { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .pruefung { margin-top: 0.5rem; }
    h3 { margin: 1rem 0 0.4rem; font-size: 1rem; }
    @media (max-width: 600px) {
      th:nth-child(2), td:nth-child(2), th:nth-child(3), td:nth-child(3) { display: none; }
    }
  `,
})
export class Admin {
  protected readonly session = inject(Session);
  private readonly api = inject(Api);
  private readonly stapel = inject(Stapel);

  protected readonly konten = signal<AdminKonto[]>([]);
  protected readonly seite = signal<AdminSeite | null>(null);
  protected readonly log = signal<AdminEreignis[]>([]);
  protected readonly arbeitet = signal(false);
  protected readonly meldung = signal<string | null>(null);
  protected readonly problem = signal<string | null>(null);
  protected readonly aktive = computed(() => this.konten().filter((k) => !k.disabled));
  /* Admin › Transfer (REQ-490). Das Token steht nur im Eingabefeld, bis es gespeichert ist. */
  protected readonly uebernahme = signal<AdminUebernahme | null>(null);
  protected readonly uebernahmeLog = signal<{ id: string; at: string; payload: Record<string, unknown> }[]>([]);
  protected readonly pruefung = signal<AdminUebernahmePruefung | null>(null);
  protected readonly peerUrl = signal('');
  protected readonly peerToken = signal('');

  constructor() {
    if (this.session.isAdmin()) void this.laden();
  }

  private async laden(): Promise<void> {
    try {
      const [k, s, l] = await Promise.all([this.api.adminAccounts(), this.api.adminSite(), this.api.adminAccountLog()]);
      this.konten.set(k.accounts);
      this.seite.set(s);
      this.log.set(l.events);
      const [u, ul] = await Promise.all([this.api.adminTransfer(), this.api.adminTransferLog()]);
      this.uebernahme.set(u);
      this.uebernahmeLog.set(ul.events);
      if (!this.peerUrl()) this.peerUrl.set(u.peer?.url ?? '');
    } catch (e) {
      this.problem.set(this.grund(e));
    }
  }

  private grund(e: unknown): string {
    if (e instanceof ApiError) return (e.body as { error?: string } | undefined)?.error ?? e.message;
    return 'Something went wrong — reload the page and try again.';
  }

  private async tun(was: () => Promise<unknown>, gut: string): Promise<void> {
    this.arbeitet.set(true);
    this.problem.set(null);
    this.meldung.set(null);
    try {
      await was();
      this.meldung.set(gut);
    } catch (e) {
      this.problem.set(this.grund(e));
    } finally {
      this.arbeitet.set(false);
      await this.laden();
    }
  }

  protected setzen(k: AdminKonto, aenderung: { isAdmin?: boolean; disabled?: boolean }): Promise<void> {
    const text =
      aenderung.isAdmin === true ? `${k.name} is now an admin.`
      : aenderung.isAdmin === false ? `${k.name} is no longer an admin.`
      : aenderung.disabled ? `${k.name} is disabled and signed out.`
      : `${k.name} is enabled again.`;
    return this.tun(() => this.api.adminAccountSet(k.id, aenderung), text);
  }

  protected laufendSetzen(id: string): Promise<void> {
    if (!id) return Promise.resolve();
    return this.tun(() => this.stapel.wechseln(id), 'Running campaign changed.');
  }

  protected besitzt(l: { owners: { id: string }[] }, id: string): boolean {
    return l.owners.some((o) => o.id === id);
  }

  protected besitzerDazu(layer: string, sel: HTMLSelectElement): Promise<void> {
    const user = sel.value;
    sel.value = '';
    if (!user) return Promise.resolve();
    const name = this.konten().find((k) => k.id === user)?.name ?? user;
    return this.tun(() => this.api.adminLayerOwner(layer, user), `${name} now owns this layer.`);
  }

  protected async peerSpeichern(): Promise<void> {
    const url = this.peerUrl().trim();
    const token = this.peerToken().trim();
    this.pruefung.set(null);
    await this.tun(() => this.api.adminTransferPeer(url, token || undefined), 'Saved. Use “Check connection” to see that it answers.');
    if (!this.problem()) this.peerToken.set('');
  }

  protected peerEntfernen(): Promise<void> {
    this.pruefung.set(null);
    this.peerUrl.set('');
    this.peerToken.set('');
    return this.tun(() => this.api.adminTransferPeerRemove(), 'The other installation is removed; its token is deleted here.');
  }

  /** Mit den Werten im Formular, sonst mit dem gespeicherten. */
  protected async pruefen(): Promise<void> {
    const url = this.peerUrl().trim();
    const token = this.peerToken().trim();
    const gespeichert = this.uebernahme()?.peer?.url;
    const werte = token || (url && url !== gespeichert) ? { ...(url ? { url } : {}), ...(token ? { token } : {}) } : {};
    this.arbeitet.set(true);
    this.pruefung.set(null);
    try {
      this.pruefung.set(await this.api.adminTransferCheck(werte));
    } catch (e) {
      this.pruefung.set({ ok: false, error: this.grund(e) });
    } finally {
      this.arbeitet.set(false);
    }
  }

  protected annehmen(on: boolean): Promise<void> {
    return this.tun(() => this.api.adminTransferAccept(on), on ? 'This installation now accepts transfers.' : 'This installation no longer accepts transfers.');
  }

  protected uebernahmeText(p: Record<string, unknown>): string {
    const wer = String(p['byName'] ?? p['by'] ?? 'someone');
    if (p['what'] === 'accept') return `${wer} switched accepting transfers ${p['on'] ? 'on' : 'off'}`;
    if (p['what'] === 'peer.removed') return `${wer} removed the other installation ${String(p['url'] ?? '')}`;
    return `${wer} set the other installation to ${String(p['url'] ?? '')}${p['tokenChanged'] ? ' with a new token' : ''}`;
  }

  protected datum(iso: string): string {
    return new Date(iso).toLocaleString('de-CH', { dateStyle: 'medium', timeStyle: 'short' });
  }

  protected logText(e: AdminEreignis): string {
    const p = e.payload ?? {};
    const wer = p.byName ?? p.by ?? 'someone';
    const wen = p.name ?? e.subject ?? 'an account';
    if (e.name === 'account.admin') return p.isAdmin ? `${wer} made ${wen} an admin` : `${wer} removed admin from ${wen}`;
    return p.disabled ? `${wer} disabled ${wen}` : `${wer} enabled ${wen}`;
  }
}
