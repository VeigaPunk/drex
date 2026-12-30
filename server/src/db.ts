import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type {
  Account,
  AccountRow,
  AuthContext,
  IngestResult,
  NormalizedPixInput,
  UnconfirmedEntry,
  UnconfirmedInput,
  UnconfirmedRow,
  Owner,
  Page,
  PixEntry,
  PixRow,
  ReadFilters,
  Source,
  Connector,
  Direction,
  TokenScope,
} from "./types.ts";
import { documentsContradict, holderContradicts } from "./documents.ts";
import { dayAround } from "./time.ts";
import { fold, HttpError, id, now, token, tokenHash } from "./util.ts";

const PIX_COLUMNS = `
  e2e_id TEXT NOT NULL,
  short_id TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK(direction IN ('in','out')),
  kind TEXT NOT NULL CHECK(kind IN ('pix','refund')),
  amount_cents INTEGER NOT NULL CHECK(amount_cents > 0),
  occurred_at TEXT NOT NULL,
  occurred_ms INTEGER NOT NULL,
  counterparty_name TEXT,
  counterparty_document TEXT,
  counterparty_ispb TEXT,
  counterparty_bank_name TEXT,
  counterparty_key TEXT,
  txid TEXT,
  description TEXT,
  refund_of TEXT,
  source TEXT NOT NULL CHECK(source IN ('api','bcb_pix_webhook','open_finance','receipt','receipt_ocr')),
  ingested_at TEXT NOT NULL,
  raw TEXT,
  PRIMARY KEY (e2e_id, account_id)
`;

const OWNER_COLUMNS = `
  id TEXT PRIMARY KEY,
  document TEXT NOT NULL UNIQUE,
  document_type TEXT NOT NULL CHECK(document_type IN ('cpf','cnpj')),
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
`;

const ACCOUNT_COLUMNS = `
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  ispb TEXT NOT NULL,
  bank_name TEXT,
  branch TEXT,
  number TEXT,
  label TEXT,
    holder_document TEXT NOT NULL,
    connector TEXT NOT NULL CHECK(connector IN ('api','bcb_pix_webhook','open_finance','receipt')),
  created_at TEXT NOT NULL,
  disconnected_at TEXT,
  last_ingest_at TEXT
`;

const UNCONFIRMED_COLUMNS = `
  id TEXT NOT NULL UNIQUE,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  external_id TEXT NOT NULL,
  direction TEXT NOT NULL CHECK(direction IN ('in','out')),
  amount_cents INTEGER NOT NULL CHECK(amount_cents > 0),
  occurred_at TEXT NOT NULL,
  occurred_ms INTEGER NOT NULL,
  counterparty_name TEXT,
  counterparty_document TEXT,
  counterparty_ispb TEXT,
  counterparty_bank_name TEXT,
  counterparty_key TEXT,
  description TEXT,
  source TEXT NOT NULL CHECK(source IN ('api','bcb_pix_webhook','open_finance','receipt','receipt_ocr')),
  ingested_at TEXT NOT NULL,
  confirmed_by TEXT,
  confirmed_at TEXT,
  raw TEXT,
  PRIMARY KEY (account_id,external_id)
`;

export interface PreparedItem {
  e2e_id?: string;
  input?: NormalizedPixInput;
  unconfirmed?: UnconfirmedInput;
  reason?: IngestResult["reason"];
  message?: string;
  repaired?: boolean;
}

interface TokenRow {
  id: string;
  owner_id: string;
  account_id: string | null;
  scope: TokenScope;
  disconnected_at: string | null;
}

export interface StoreOptions {
  scrubInitialDelayMs?: number | undefined;
  scrubMaxDelayMs?: number | undefined;
}

export class Store {
  readonly db: Database;
  private scrubTimer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;
  private nextScrubDelay = 0;
  scrubAttempts = 0;
  private readonly scrubInitialDelay: number;
  private readonly scrubMaxDelay: number;

  constructor(path: string, options: StoreOptions = {}) {
    this.scrubInitialDelay = options.scrubInitialDelayMs ?? 1000;
    this.scrubMaxDelay = options.scrubMaxDelayMs ?? 300000;
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.db = new Database(path, { create: true });
    this.db.exec("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON; PRAGMA busy_timeout=5000; PRAGMA synchronous=NORMAL;");
    this.db.function("fold", fold);
    this.migrate();
    if (this.db.query("SELECT value FROM meta WHERE key='scrub_pending'").get()) this.scheduleErasureScrub(false);
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      INSERT OR IGNORE INTO meta(key,value) VALUES ('schema_version','1');
      CREATE TABLE IF NOT EXISTS owners (${OWNER_COLUMNS});
      CREATE TABLE IF NOT EXISTS accounts (${ACCOUNT_COLUMNS});
      CREATE UNIQUE INDEX IF NOT EXISTS accounts_identity_idx
        ON accounts(owner_id,ispb,ifnull(branch,''),ifnull(number,''));
      CREATE INDEX IF NOT EXISTS accounts_owner_idx ON accounts(owner_id);
      CREATE TABLE IF NOT EXISTS tokens (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
        account_id TEXT REFERENCES accounts(id) ON DELETE CASCADE,
        scope TEXT NOT NULL CHECK(scope IN ('owner','read','ingest')),
        label TEXT,
        token_hash TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL,
        last_used_at TEXT
      );
      CREATE INDEX IF NOT EXISTS tokens_hash_idx ON tokens(token_hash);
      CREATE TABLE IF NOT EXISTS pix (${PIX_COLUMNS});
      CREATE INDEX IF NOT EXISTS pix_history_idx ON pix(occurred_ms DESC,e2e_id,account_id);
      CREATE INDEX IF NOT EXISTS pix_account_history_idx ON pix(account_id,occurred_ms DESC,e2e_id);
      CREATE INDEX IF NOT EXISTS pix_direction_idx ON pix(direction);
      CREATE INDEX IF NOT EXISTS pix_kind_idx ON pix(kind);
      CREATE INDEX IF NOT EXISTS pix_counterparty_document_idx ON pix(counterparty_document);
      CREATE INDEX IF NOT EXISTS pix_refund_idx ON pix(refund_of);
      CREATE TABLE IF NOT EXISTS unconfirmed (${UNCONFIRMED_COLUMNS});
      CREATE INDEX IF NOT EXISTS unconfirmed_history_idx ON unconfirmed(account_id,occurred_ms DESC,id);
      CREATE INDEX IF NOT EXISTS unconfirmed_match_idx ON unconfirmed(account_id,direction,amount_cents,occurred_ms);
      CREATE UNIQUE INDEX IF NOT EXISTS unconfirmed_link_idx ON unconfirmed(account_id,confirmed_by) WHERE confirmed_by IS NOT NULL;
    `);
  }

  eraseOwner(ownerId: string): void {
    this.db.transaction(() => {
      this.db.run("INSERT OR REPLACE INTO meta(key,value) VALUES ('scrub_pending','1')");
      this.db.run("DELETE FROM owners WHERE id=?", [ownerId]);
    })();
    this.scheduleErasureScrub(false);
  }

  purgeAccount(accountId: string): void {
    this.db.transaction(() => {
      this.db.run("INSERT OR REPLACE INTO meta(key,value) VALUES ('scrub_pending','1')");
      this.db.run("DELETE FROM accounts WHERE id=?", [accountId]);
    })();
    this.scheduleErasureScrub(false);
  }

  scheduleErasureScrub(markPending = true): void {
    if (markPending) this.db.run("INSERT OR REPLACE INTO meta(key,value) VALUES ('scrub_pending','1')");
    if (this.closed || this.scrubTimer) return;
    this.scrubTimer = setTimeout(() => {
      this.scrubTimer = null;
      this.scrubAttempts++;
      let busy = false;
      try {
        this.db.exec("PRAGMA busy_timeout=0");
        const first = this.db.query("PRAGMA wal_checkpoint(TRUNCATE)").all() as { busy: number }[];
        busy = first.some((row) => row.busy !== 0);
        if (!busy) {
          this.db.exec("VACUUM");
          const last = this.db.query("PRAGMA wal_checkpoint(TRUNCATE)").all() as { busy: number }[];
          busy = last.some((row) => row.busy !== 0);
        }
      } catch {
        busy = true;
      } finally {
        if (!this.closed) this.db.exec("PRAGMA busy_timeout=5000");
      }
      this.nextScrubDelay = busy ? (this.nextScrubDelay === 0 ? this.scrubInitialDelay : Math.min(this.scrubMaxDelay, this.nextScrubDelay * 2)) : 0;
      if (!busy) this.db.run("DELETE FROM meta WHERE key='scrub_pending'");
      if (busy) this.scheduleErasureScrub();
    }, this.nextScrubDelay);
    this.scrubTimer.unref();
  }

  close(): void {
    this.closed = true;
    if (this.scrubTimer) clearTimeout(this.scrubTimer);
    this.scrubTimer = null;
    this.db.close();
  }

  createOwner(document: string, documentType: "cpf" | "cnpj", name: string): { owner: Owner; token: string } {
    const owner: Owner = { id: id("own"), document, document_type: documentType, name, created_at: now() };
    const secret = token("owner");
    this.db.transaction(() => {
      this.db.run("INSERT INTO owners(id,document,document_type,name,created_at) VALUES (?,?,?,?,?)", [owner.id, document, documentType, name, owner.created_at]);
      this.insertToken(owner.id, "owner", null, "owner", secret);
    })();
    return { owner, token: secret };
  }

  owner(document?: string): Owner | null {
    const row = document
      ? this.db.query("SELECT * FROM owners WHERE document=?").get(document)
      : this.db.query("SELECT * FROM owners ORDER BY created_at LIMIT 1").get();
    return (row as Owner | null) || null;
  }

  ownerById(ownerId: string): Owner {
    const owner = this.db.query("SELECT id,document,document_type,name,created_at FROM owners WHERE id=?").get(ownerId) as Owner | null;
    if (!owner) throw new HttpError(404, "not_found", "Owner not found");
    return owner;
  }

  insertToken(ownerId: string, scope: TokenScope, accountId: string | null, label: string | null, secret = token(scope)): { id: string; token: string; created_at: string } {
    const tokenId = id("tok");
    const createdAt = now();
    this.db.run("INSERT INTO tokens(id,owner_id,account_id,scope,label,token_hash,created_at) VALUES (?,?,?,?,?,?,?)", [tokenId, ownerId, accountId, scope, label, tokenHash(secret), createdAt]);
    return { id: tokenId, token: secret, created_at: createdAt };
  }

  authenticate(secret: string | null, touch = true, expectedScope?: TokenScope): AuthContext {
    if (!secret) throw new HttpError(401, "unauthorized", "A bearer token is required");
    const row = this.db.query(`
      SELECT t.id,t.owner_id,t.account_id,t.scope,a.disconnected_at
      FROM tokens t LEFT JOIN accounts a ON a.id=t.account_id
      WHERE t.token_hash=?
    `).get(tokenHash(secret)) as TokenRow | null;
    if (!row || (expectedScope && row.scope !== expectedScope) || (row.scope === "ingest" && row.disconnected_at)) {
      throw new HttpError(401, "unauthorized", "Invalid or revoked token");
    }
    if (touch) this.db.run("UPDATE tokens SET last_used_at=? WHERE id=?", [now(), row.id]);
    return { owner_id: row.owner_id, scope: row.scope, account_id: row.account_id };
  }

  account(accountId: string): (Account & { owner_id: string }) | null {
    const row = this.db.query(`
      SELECT a.*,(SELECT COUNT(*) FROM pix p WHERE p.account_id=a.id) AS pix_count,
        (SELECT COUNT(*) FROM unconfirmed u WHERE u.account_id=a.id AND u.confirmed_by IS NULL) AS unconfirmed_count
      FROM accounts a WHERE a.id=?
    `).get(accountId) as (Account & { owner_id: string }) | null;
    return row || null;
  }

  accounts(ownerId: string): Account[] {
    return this.db.query(`
      SELECT a.id,a.ispb,a.bank_name,a.branch,a.number,a.label,a.holder_document,a.connector,a.created_at,a.disconnected_at,a.last_ingest_at,
        (SELECT COUNT(*) FROM pix p WHERE p.account_id=a.id) AS pix_count,
        (SELECT COUNT(*) FROM unconfirmed u WHERE u.account_id=a.id AND u.confirmed_by IS NULL) AS unconfirmed_count
      FROM accounts a WHERE a.owner_id=? ORDER BY a.created_at,a.id
    `).all(ownerId) as Account[];
  }

  createAccount(ownerId: string, values: {
    ispb: string; bank_name: string | null; branch: string | null; number: string | null;
    label: string | null; holder_document: string; connector: Connector;
  }): { account: Account; ingest_token: string } {
    const accountId = id("acc");
    const createdAt = now();
    const secret = token("ingest");
    this.db.transaction(() => {
      this.db.run(`INSERT INTO accounts(id,owner_id,ispb,bank_name,branch,number,label,holder_document,connector,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?)`, [accountId, ownerId, values.ispb, values.bank_name, values.branch, values.number, values.label, values.holder_document, values.connector, createdAt]);
      this.insertToken(ownerId, "ingest", accountId, values.label || values.bank_name, secret);
    })();
    const { owner_id: _internal, ...account } = this.account(accountId)!;
    return { account, ingest_token: secret };
  }

  rotateToken(accountId: string): string {
    const secret = token("ingest");
    const changed = this.db.run("UPDATE tokens SET token_hash=?,last_used_at=NULL WHERE account_id=? AND scope='ingest'", [tokenHash(secret), accountId]);
    if (!changed.changes) {
      const account = this.account(accountId);
      if (!account) throw new HttpError(404, "not_found", "Account not found");
      this.insertToken(account.owner_id, "ingest", accountId, account.label || account.bank_name, secret);
    }
    return secret;
  }

  disconnect(accountId: string): void {
    this.db.transaction(() => {
      this.db.run("DELETE FROM tokens WHERE account_id=? AND scope='ingest'", [accountId]);
      this.db.run("UPDATE accounts SET disconnected_at=? WHERE id=?", [now(), accountId]);
    })();
  }

  reconnectAccount(accountId: string, values: {
    label: string | null; holder_document: string; connector: Connector;
  }): { account: Account; ingest_token: string } {
    return this.db.transaction(() => {
      this.db.run("UPDATE accounts SET disconnected_at=NULL,label=COALESCE(?,label),holder_document=?,connector=? WHERE id=?",
        [values.label, values.holder_document, values.connector, accountId]);
      const secret = this.rotateToken(accountId);
      const { owner_id: _internal, ...account } = this.account(accountId)!;
      return { account, ingest_token: secret };
    })();
  }

  private closestHistory(unconfirmed: UnconfirmedRow): string | null {
    const day = dayAround(unconfirmed.occurred_ms);
    return closest(unconfirmed, this.db.query(`SELECT p.e2e_id AS ref,p.occurred_ms,p.counterparty_document FROM pix p
      WHERE p.account_id=? AND p.direction=? AND p.amount_cents=? AND p.occurred_ms>=? AND p.occurred_ms<?
      AND NOT EXISTS (SELECT 1 FROM unconfirmed linked WHERE linked.account_id=p.account_id AND linked.confirmed_by=p.e2e_id)`)
      .all(unconfirmed.account_id, unconfirmed.direction, unconfirmed.amount_cents, day.start, day.end) as MatchRow[]);
  }

  private closestUnconfirmed(pix: PixRow): string | null {
    const day = dayAround(pix.occurred_ms);
    return closest(pix, this.db.query(`SELECT id AS ref,occurred_ms,counterparty_document FROM unconfirmed
      WHERE account_id=? AND direction=? AND amount_cents=? AND occurred_ms>=? AND occurred_ms<? AND confirmed_by IS NULL`)
      .all(pix.account_id, pix.direction, pix.amount_cents, day.start, day.end) as MatchRow[]);
  }

  private linkPair(unconfirmed: UnconfirmedRow, e2eId: string, dryRun = false): void {
    if (dryRun) return;
    const pix = this.db.query("SELECT e2e_id FROM pix WHERE e2e_id=? AND account_id=?").get(e2eId, unconfirmed.account_id);
    if (!pix) throw new HttpError(409, "conflict", "History entry does not exist on this account");
    this.db.run("UPDATE unconfirmed SET confirmed_by=?,confirmed_at=? WHERE id=? AND confirmed_by IS NULL", [e2eId, now(), unconfirmed.id]);
  }

  confirmUnconfirmed(ownerId: string, unconfirmedId: string, e2eId: string): UnconfirmedEntry {
    const unconfirmed = this.db.query(`SELECT u.* FROM unconfirmed u JOIN accounts a ON a.id=u.account_id WHERE u.id=? AND a.owner_id=?`)
      .get(unconfirmedId, ownerId) as UnconfirmedRow | null;
    if (!unconfirmed) throw new HttpError(404, "not_found", "Unconfirmed entry not found");
    if (unconfirmed.confirmed_by) throw new HttpError(409, "conflict", "Unconfirmed entry is already linked");
    const pix = this.db.query("SELECT * FROM pix WHERE e2e_id=? AND account_id=? AND direction=? AND amount_cents=?")
      .get(e2eId, unconfirmed.account_id, unconfirmed.direction, unconfirmed.amount_cents) as PixRow | null;
    if (!pix) throw new HttpError(409, "conflict", "History entry must exist on the same account with the same direction and amount");
    const linked = this.db.query("SELECT id FROM unconfirmed WHERE account_id=? AND confirmed_by=?").get(unconfirmed.account_id, e2eId);
    if (linked) throw new HttpError(409, "conflict", "History entry is already linked to another unconfirmed entry");
    this.db.transaction(() => this.linkPair(unconfirmed, e2eId))();
    return unconfirmedRowToEntry(this.db.query("SELECT * FROM unconfirmed WHERE id=?").get(unconfirmedId) as UnconfirmedRow);
  }

  unlinkConfirmation(ownerId: string, unconfirmedId: string): UnconfirmedEntry {
    const unconfirmed = this.db.query(`SELECT u.* FROM unconfirmed u JOIN accounts a ON a.id=u.account_id WHERE u.id=? AND a.owner_id=?`)
      .get(unconfirmedId, ownerId) as UnconfirmedRow | null;
    if (!unconfirmed) throw new HttpError(404, "not_found", "Unconfirmed entry not found");
    if (!unconfirmed.confirmed_by) throw new HttpError(409, "conflict", "Unconfirmed entry is not linked");
    this.db.run("UPDATE unconfirmed SET confirmed_by=NULL,confirmed_at=NULL WHERE id=?", [unconfirmedId]);
    return unconfirmedRowToEntry(this.db.query("SELECT * FROM unconfirmed WHERE id=?").get(unconfirmedId) as UnconfirmedRow);
  }

  deletePix(ownerId: string, accountId: string, e2eId: string): void {
    const account = this.account(accountId);
    if (!account || account.owner_id !== ownerId) throw new HttpError(404, "not_found", "Account not found");
    const existing = this.db.query("SELECT e2e_id FROM pix WHERE e2e_id=? AND account_id=?").get(e2eId, accountId);
    if (!existing) throw new HttpError(404, "not_found", "Pix entry not found");
    this.db.transaction(() => {
      this.db.run("UPDATE unconfirmed SET confirmed_by=NULL,confirmed_at=NULL WHERE account_id=? AND confirmed_by=?", [accountId, e2eId]);
      this.db.run("DELETE FROM pix WHERE e2e_id=? AND account_id=?", [e2eId, accountId]);
    })();
    // PASSIVE moves zeroed pages to the main file without waiting; TRUNCATE then drops WAL history so
    // the deleted text is not left in the log. busy_timeout=0 keeps both checkpoints non-blocking. No VACUUM.
    this.db.exec("PRAGMA busy_timeout=0; PRAGMA wal_checkpoint(PASSIVE); PRAGMA wal_checkpoint(TRUNCATE); PRAGMA busy_timeout=5000;");
  }

  unconfirmedPage(ownerId: string, filters: { account_id?: string; direction?: "in" | "out"; from_ms?: number; to_ms?: number; state: "open" | "confirmed" | "all" }, limit: number, cursor?: { occurred_ms: number; id: string }): { items: UnconfirmedEntry[]; next_cursor: string | null } {
    const where = ["a.owner_id=?"];
    const parameters: (string | number)[] = [ownerId];
    if (filters.state === "open") where.push("u.confirmed_by IS NULL");
    if (filters.state === "confirmed") where.push("u.confirmed_by IS NOT NULL");
    if (filters.account_id) { where.push("u.account_id=?"); parameters.push(filters.account_id); }
    if (filters.direction) { where.push("u.direction=?"); parameters.push(filters.direction); }
    if (filters.from_ms !== undefined) { where.push("u.occurred_ms>=?"); parameters.push(filters.from_ms); }
    if (filters.to_ms !== undefined) { where.push("u.occurred_ms<?"); parameters.push(filters.to_ms); }
    if (cursor) {
      where.push("(u.occurred_ms<? OR (u.occurred_ms=? AND u.id>?))");
      parameters.push(cursor.occurred_ms, cursor.occurred_ms, cursor.id);
    }
    const rows = this.db.query(`SELECT u.* FROM unconfirmed u JOIN accounts a ON a.id=u.account_id WHERE ${where.join(" AND ")}
      ORDER BY u.occurred_ms DESC,u.id ASC LIMIT ?`).all(...parameters, limit + 1) as UnconfirmedRow[];
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      items: page.map(unconfirmedRowToEntry),
      next_cursor: rows.length > limit && last ? Buffer.from(JSON.stringify({ t: last.occurred_ms, i: last.id })).toString("base64url") : null,
    };
  }

  *iterateUnconfirmedForExport(ownerId: string, filters: ReadFilters): IterableIterator<UnconfirmedEntry> {
    const where = ["a.owner_id=?", "u.confirmed_by IS NULL"];
    const parameters: (string | number)[] = [ownerId];
    if (filters.account_id) { where.push("u.account_id=?"); parameters.push(filters.account_id); }
    if (filters.direction) { where.push("u.direction=?"); parameters.push(filters.direction); }
    if (filters.from_ms !== undefined) { where.push("u.occurred_ms>=?"); parameters.push(filters.from_ms); }
    if (filters.to_ms !== undefined) { where.push("u.occurred_ms<?"); parameters.push(filters.to_ms); }
    let cursor: { occurred_ms: number; id: string } | undefined;
    while (true) {
      const pageWhere = [...where];
      const pageParameters = [...parameters];
      if (cursor) {
        pageWhere.push("(u.occurred_ms<? OR (u.occurred_ms=? AND u.id>?))");
        pageParameters.push(cursor.occurred_ms, cursor.occurred_ms, cursor.id);
      }
      const batch = this.db.query(`SELECT u.* FROM unconfirmed u JOIN accounts a ON a.id=u.account_id WHERE ${pageWhere.join(" AND ")}
        ORDER BY u.occurred_ms DESC,u.id ASC LIMIT 250`).all(...pageParameters) as UnconfirmedRow[];
      if (!batch.length) return;
      for (const row of batch) yield unconfirmedRowToEntry(row);
      if (batch.length < 250) return;
      const last = batch[batch.length - 1]!;
      cursor = { occurred_ms: last.occurred_ms, id: last.id };
    }
  }

  allUnconfirmedForSqlite(ownerId: string): UnconfirmedRow[] {
    return this.db.query(`SELECT u.* FROM unconfirmed u JOIN accounts a ON a.id=u.account_id WHERE a.owner_id=?
      ORDER BY u.account_id,u.external_id`).all(ownerId) as UnconfirmedRow[];
  }

  ingest(accountId: string, source: Source, items: PreparedItem[], options: { dryRun?: boolean; includeEntry?: boolean; requesterScope?: "owner" | "ingest" } = {}): { results: IngestResult[]; created: number; duplicate: number; merged: number; unconfirmed: number; rejected: number } {
    const account = this.account(accountId);
    if (!account) throw new HttpError(404, "not_found", "Account not found");
    if (account.disconnected_at) throw new HttpError(403, "forbidden", "Account is disconnected");
    const owner = this.ownerById(account.owner_id);
    const results: IngestResult[] = [];
    const attachEntry = (result: IngestResult, entry: PixEntry, candidate = entry): IngestResult => {
      if (options.includeEntry) {
        const displayed = options.requesterScope === "ingest" ? candidate : entry;
        if (options.dryRun) {
          const { ingested_at: _notWritten, ...withoutTimestamp } = displayed;
          result.entry = withoutTimestamp;
        } else {
          result.entry = displayed;
        }
      }
      return result;
    };
    const ingestOne = (item: PreparedItem): IngestResult => {
      if (item.unconfirmed) {
        const input = item.unconfirmed;
        const existing = this.db.query("SELECT * FROM unconfirmed WHERE account_id=? AND external_id=?").get(accountId, input.external_id) as UnconfirmedRow | null;
        if (existing) {
          return { id: existing.id, status: "duplicate", ...(existing.confirmed_by ? { confirmed_by: existing.confirmed_by } : {}) };
        }
        const pending: UnconfirmedRow = {
          id: id("unc"), account_id: accountId, external_id: input.external_id, direction: input.direction,
          amount_cents: input.amount_cents, occurred_at: input.occurred_at, occurred_ms: input.occurred_ms,
          counterparty_name: input.counterparty.name, counterparty_document: input.counterparty.document,
          counterparty_ispb: input.counterparty.ispb, counterparty_bank_name: input.counterparty.bank_name,
          counterparty_key: input.counterparty.key, description: input.description, source,
          ingested_at: now(), confirmed_by: null, confirmed_at: null, raw: JSON.stringify(input.raw),
        };
        if (!options.dryRun) {
          this.db.run(`INSERT INTO unconfirmed(id,account_id,external_id,direction,amount_cents,occurred_at,occurred_ms,
            counterparty_name,counterparty_document,counterparty_ispb,counterparty_bank_name,counterparty_key,description,source,ingested_at,confirmed_by,confirmed_at,raw)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [pending.id, pending.account_id, pending.external_id, pending.direction, pending.amount_cents,
            pending.occurred_at, pending.occurred_ms, pending.counterparty_name, pending.counterparty_document, pending.counterparty_ispb,
            pending.counterparty_bank_name, pending.counterparty_key, pending.description, pending.source, pending.ingested_at, null, null, pending.raw]);
        }
        const confirmedBy = this.closestHistory(pending);
        if (confirmedBy) {
          this.linkPair(pending, confirmedBy, options.dryRun);
          return { id: pending.id, e2e_id: confirmedBy, status: "unconfirmed", confirmed_by: confirmedBy };
        }
        return { id: pending.id, status: "unconfirmed" };
      }
      if (!item.input) return { ...(item.e2e_id ? { e2e_id: item.e2e_id } : {}), status: "rejected", reason: item.reason || "invalid_e2e_id", ...(item.message ? { message: item.message } : {}) };
      const input = item.input;
      const candidate: PixEntry = {
        e2e_id: input.e2e_id, short_id: input.e2e_id.slice(-8), account_id: accountId,
        direction: input.direction, kind: input.kind, amount_cents: input.amount_cents,
        occurred_at: input.occurred_at, counterparty: input.counterparty, txid: input.txid,
        description: input.description, refund_of: input.refund_of, source, ingested_at: now(),
      };
      if (input.refund_of) {
        const parent = this.db.query("SELECT direction FROM pix WHERE e2e_id=? AND account_id=?").get(input.refund_of, accountId) as { direction: Direction } | null;
        if (parent?.direction === input.direction) {
          return attachEntry({ e2e_id: input.e2e_id, status: "rejected", reason: "conflict" }, candidate, candidate);
        }
      }
      if (input.holder_document && holderContradicts(owner.document, input.holder_document)) {
        return attachEntry({ e2e_id: input.e2e_id, status: "rejected", reason: "holder_mismatch" }, candidate);
      }
      const existing = this.db.query("SELECT * FROM pix WHERE e2e_id=? AND account_id=?").get(input.e2e_id, accountId) as PixRow | null;
      if (!existing) {
        if (!options.dryRun) {
          this.db.run(`INSERT INTO pix(
            e2e_id,short_id,account_id,direction,kind,amount_cents,occurred_at,occurred_ms,
            counterparty_name,counterparty_document,counterparty_ispb,counterparty_bank_name,counterparty_key,
            txid,description,refund_of,source,ingested_at,raw
          ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [
            input.e2e_id, candidate.short_id, accountId, input.direction, input.kind, input.amount_cents,
            input.occurred_at, input.occurred_ms, input.counterparty.name, input.counterparty.document,
            input.counterparty.ispb, input.counterparty.bank_name, input.counterparty.key, input.txid,
            input.description, input.refund_of, source, candidate.ingested_at, JSON.stringify(input.raw),
          ]);
        }
        const candidateRow: PixRow = {
          ...candidate, occurred_ms: input.occurred_ms,
          counterparty_name: candidate.counterparty.name, counterparty_document: candidate.counterparty.document,
          counterparty_ispb: candidate.counterparty.ispb, counterparty_bank_name: candidate.counterparty.bank_name,
          counterparty_key: candidate.counterparty.key, raw: null,
        };
        const unconfirmedId = this.closestUnconfirmed(candidateRow);
        if (unconfirmedId) {
          const pending = this.db.query("SELECT * FROM unconfirmed WHERE id=?").get(unconfirmedId) as UnconfirmedRow;
          this.linkPair(pending, input.e2e_id, options.dryRun);
        }
        return attachEntry({ e2e_id: input.e2e_id, status: "created", ...(unconfirmedId ? { confirms: unconfirmedId } : {}) }, candidate);
      }
      if (existing.direction !== input.direction || existing.amount_cents !== input.amount_cents) {
        return attachEntry({ e2e_id: input.e2e_id, status: "rejected", reason: "conflict" }, candidate, candidate);
      }
      const mergeColumns = [
        "counterparty_name", "counterparty_document", "counterparty_ispb", "counterparty_bank_name",
        "counterparty_key", "txid", "description", "refund_of",
      ] as const;
      const incoming = [
        input.counterparty.name, input.counterparty.document, input.counterparty.ispb, input.counterparty.bank_name,
        input.counterparty.key, input.txid, input.description, input.refund_of,
      ];
      const updates: string[] = [];
      const parameters: string[] = [];
      const mergedEntry = rowToEntry(existing);
      mergeColumns.forEach((column, index) => {
        const value = incoming[index]!;
        if (existing[column] === null && value !== null) {
          updates.push(`${column}=?`);
          parameters.push(value);
          if (column === "counterparty_name") mergedEntry.counterparty.name = value;
          else if (column === "counterparty_document") mergedEntry.counterparty.document = value;
          else if (column === "counterparty_ispb") mergedEntry.counterparty.ispb = value;
          else if (column === "counterparty_bank_name") mergedEntry.counterparty.bank_name = value;
          else if (column === "counterparty_key") mergedEntry.counterparty.key = value;
          else mergedEntry[column] = value;
        }
      });
      if (!updates.length) return attachEntry({ e2e_id: input.e2e_id, status: "duplicate" }, mergedEntry, candidate);
      if (!options.dryRun) this.db.run(`UPDATE pix SET ${updates.join(",")} WHERE e2e_id=? AND account_id=?`, [...parameters, input.e2e_id, accountId]);
      return attachEntry({ e2e_id: input.e2e_id, status: "merged" }, mergedEntry, candidate);
    };
    const ingestOneTransaction = this.db.transaction(ingestOne);
    for (const item of items) {
      let result: IngestResult;
      try {
        result = options.dryRun ? ingestOne(item) : ingestOneTransaction(item);
      } catch (error) {
        result = {
          ...(item.e2e_id ? { e2e_id: item.e2e_id } : {}),
          status: "rejected",
          reason: "invalid_item",
          message: error instanceof Error ? error.message : String(error),
        };
      }
      if (item.repaired) result.repaired = true;
      if (options.requesterScope === "ingest") {
        delete result.confirms;
        delete result.confirmed_by;
        if (result.status === "unconfirmed") delete result.e2e_id;
      }
      results.push(result);
    }
    if (!options.dryRun) this.db.run("UPDATE accounts SET last_ingest_at=? WHERE id=?", [now(), accountId]);
    return {
      results,
      created: results.filter((r) => r.status === "created").length,
      duplicate: results.filter((r) => r.status === "duplicate").length,
      merged: results.filter((r) => r.status === "merged").length,
      unconfirmed: results.filter((r) => r.status === "unconfirmed").length,
      rejected: results.filter((r) => r.status === "rejected").length,
    };
  }

  private filterSql(ownerId: string, filters: ReadFilters, cursor?: { occurred_ms: number; e2e_id: string; account_id: string }): { where: string; params: (string | number)[] } {
    const where = ["a.owner_id=?"];
    const params: (string | number)[] = [ownerId];
    if (filters.direction) { where.push("p.direction=?"); params.push(filters.direction); }
    if (filters.kind) { where.push("p.kind=?"); params.push(filters.kind); }
    if (filters.account_id) { where.push("p.account_id=?"); params.push(filters.account_id); }
    if (filters.from_ms !== undefined) { where.push("p.occurred_ms>=?"); params.push(filters.from_ms); }
    if (filters.to_ms !== undefined) { where.push("p.occurred_ms<?"); params.push(filters.to_ms); }
    if (filters.min_cents !== undefined) { where.push("p.amount_cents>=?"); params.push(filters.min_cents); }
    if (filters.max_cents !== undefined) { where.push("p.amount_cents<=?"); params.push(filters.max_cents); }
    if (filters.counterparty_document) { where.push("p.counterparty_document=?"); params.push(filters.counterparty_document); }
    if (filters.q) {
      where.push(`(instr(fold(coalesce(p.counterparty_name,'')),fold(?))>0 OR instr(fold(coalesce(p.counterparty_document,'')),fold(?))>0
        OR instr(fold(coalesce(p.counterparty_key,'')),fold(?))>0 OR instr(fold(coalesce(p.description,'')),fold(?))>0
        OR instr(fold(coalesce(p.txid,'')),fold(?))>0 OR instr(fold(p.e2e_id),fold(?))>0)`);
      for (let i = 0; i < 6; i++) params.push(filters.q);
    }
    if (cursor) {
      where.push(`(p.occurred_ms<? OR (p.occurred_ms=? AND (p.e2e_id>? OR (p.e2e_id=? AND p.account_id>?))))`);
      params.push(cursor.occurred_ms, cursor.occurred_ms, cursor.e2e_id, cursor.e2e_id, cursor.account_id);
    }
    return { where: where.join(" AND "), params };
  }

  rowsRead = 0;

  *iterateRows(ownerId: string, filters: ReadFilters, limit?: number, cursor?: { occurred_ms: number; e2e_id: string; account_id: string }): IterableIterator<PixRow> {
    const sql = this.filterSql(ownerId, filters, cursor);
    const pagination = limit === undefined ? "" : " LIMIT ?";
    const params: (string | number)[] = [...sql.params];
    if (limit !== undefined) params.push(limit);
    const iterator = this.db.query(`SELECT p.* FROM pix p JOIN accounts a ON a.id=p.account_id WHERE ${sql.where}
      ORDER BY p.occurred_ms DESC,p.e2e_id ASC,p.account_id ASC${pagination}`).iterate(...params);
    try {
      for (const row of iterator) {
        this.rowsRead++;
        yield row as PixRow;
      }
    } finally {
      iterator.return?.();
    }
  }

  *iterateExportRows(ownerId: string, filters: ReadFilters): IterableIterator<PixRow> {
    let cursor: { occurred_ms: number; e2e_id: string; account_id: string } | undefined;
    while (true) {
      const sql = this.filterSql(ownerId, filters, cursor);
      const batch = this.db.query(`SELECT p.* FROM pix p JOIN accounts a ON a.id=p.account_id WHERE ${sql.where}
        ORDER BY p.occurred_ms DESC,p.e2e_id ASC,p.account_id ASC LIMIT 250`).all(...sql.params) as PixRow[];
      if (!batch.length) return;
      for (const row of batch) {
        this.rowsRead++;
        yield row;
      }
      if (batch.length < 250) return;
      const last = batch[batch.length - 1]!;
      cursor = { occurred_ms: last.occurred_ms, e2e_id: last.e2e_id, account_id: last.account_id };
    }
  }

  rows(ownerId: string, filters: ReadFilters, limit?: number, cursor?: { occurred_ms: number; e2e_id: string; account_id: string }): PixRow[] {
    return [...this.iterateRows(ownerId, filters, limit, cursor)];
  }

  page(ownerId: string, filters: ReadFilters, limit: number, cursor?: { occurred_ms: number; e2e_id: string; account_id: string }): Page {
    const rows = this.rows(ownerId, filters, limit + 1, cursor);
    const hasMore = rows.length > limit;
    const pageRows = rows.slice(0, limit);
    const last = pageRows.at(-1);
    const nextCursor = hasMore && last ? Buffer.from(JSON.stringify({ t: last.occurred_ms, e: last.e2e_id, a: last.account_id })).toString("base64url") : null;
    return { items: pageRows.map(rowToEntry), next_cursor: nextCursor };
  }

  byId(ownerId: string, suffix: string): PixEntry[] {
    let ids: { e2e_id: string }[];
    if (suffix.length === 32) {
      ids = this.db.query("SELECT DISTINCT p.e2e_id FROM pix p JOIN accounts a ON a.id=p.account_id WHERE a.owner_id=? AND p.e2e_id=?").all(ownerId, suffix) as { e2e_id: string }[];
    } else {
      ids = this.db.query(`SELECT DISTINCT p.e2e_id FROM pix p JOIN accounts a ON a.id=p.account_id
        WHERE a.owner_id=? AND substr(p.e2e_id,-length(?))=? ORDER BY p.e2e_id LIMIT 21`).all(ownerId, suffix, suffix) as { e2e_id: string }[];
    }
    if (!ids.length) throw new HttpError(404, "not_found", "Pix id not found");
    if (ids.length > 1) throw new HttpError(409, "ambiguous_id", "Suffix matches more than one endToEndId", { candidates: ids.map((row) => row.e2e_id) });
    const rows = this.db.query(`SELECT p.*,a.id AS account__id,a.ispb AS account__ispb,a.bank_name AS account__bank_name,
      a.branch AS account__branch,a.number AS account__number,a.label AS account__label,a.holder_document AS account__holder_document,
      a.connector AS account__connector,a.created_at AS account__created_at,a.disconnected_at AS account__disconnected_at,
      a.last_ingest_at AS account__last_ingest_at,(SELECT COUNT(*) FROM pix count_pix WHERE count_pix.account_id=a.id) AS account__pix_count,
      (SELECT COUNT(*) FROM unconfirmed count_unc WHERE count_unc.account_id=a.id AND count_unc.confirmed_by IS NULL) AS account__unconfirmed_count
      FROM pix p JOIN accounts a ON a.id=p.account_id WHERE a.owner_id=? AND p.e2e_id=? ORDER BY p.account_id`).all(ownerId, ids[0]!.e2e_id) as Record<string, unknown>[];
    return rows.map((row) => {
      const entry = rowToEntry(row as unknown as PixRow);
      entry.raw = row.raw ? JSON.parse(row.raw as string) : null;
      const linked = this.db.query("SELECT * FROM unconfirmed WHERE account_id=? AND confirmed_by=?")
        .get(entry.account_id, entry.e2e_id) as UnconfirmedRow | null;
      entry.linked_unconfirmed = linked ? unconfirmedRowToEntry(linked) : null;
      entry.account = {
        id: row.account__id as string, ispb: row.account__ispb as string, bank_name: row.account__bank_name as string | null,
        branch: row.account__branch as string | null, number: row.account__number as string | null,
        label: row.account__label as string | null, holder_document: row.account__holder_document as string,
        connector: row.account__connector as Account["connector"], created_at: row.account__created_at as string,
        disconnected_at: row.account__disconnected_at as string | null, last_ingest_at: row.account__last_ingest_at as string | null,
        pix_count: row.account__pix_count as number,
        unconfirmed_count: row.account__unconfirmed_count as number,
      };
      return entry;
    });
  }

  exportDatabase(ownerId: string, filters: ReadFilters, includeRaw: boolean): Uint8Array {
    const output = new Database(":memory:");
    output.exec(`PRAGMA foreign_keys=ON; CREATE TABLE owners (${OWNER_COLUMNS}); CREATE TABLE accounts (${ACCOUNT_COLUMNS}); CREATE TABLE pix (${PIX_COLUMNS}); CREATE TABLE unconfirmed (${UNCONFIRMED_COLUMNS});`);
    const owner = this.ownerById(ownerId);
    output.run("INSERT INTO owners(id,document,document_type,name,created_at) VALUES (?,?,?,?,?)", [owner.id, owner.document, owner.document_type, owner.name, owner.created_at]);
    const insertAccount = output.prepare("INSERT INTO accounts(id,owner_id,ispb,bank_name,branch,number,label,holder_document,connector,created_at,disconnected_at,last_ingest_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)");
    for (const account of this.db.query("SELECT * FROM accounts WHERE owner_id=?").all(ownerId) as AccountRow[]) {
      insertAccount.run(account.id, account.owner_id, account.ispb, account.bank_name, account.branch, account.number, account.label, account.holder_document, account.connector, account.created_at, account.disconnected_at, account.last_ingest_at);
    }
    const insertPix = output.prepare(`INSERT INTO pix(e2e_id,short_id,account_id,direction,kind,amount_cents,occurred_at,occurred_ms,
      counterparty_name,counterparty_document,counterparty_ispb,counterparty_bank_name,counterparty_key,txid,description,refund_of,source,ingested_at,raw)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
    for (const row of this.rows(ownerId, filters)) {
      insertPix.run(row.e2e_id, row.short_id, row.account_id, row.direction, row.kind, row.amount_cents, row.occurred_at, row.occurred_ms,
        row.counterparty_name, row.counterparty_document, row.counterparty_ispb, row.counterparty_bank_name, row.counterparty_key,
        row.txid, row.description, row.refund_of, row.source, row.ingested_at, includeRaw ? row.raw : null);
    }
    const insertUnconfirmed = output.prepare(`INSERT INTO unconfirmed(id,account_id,external_id,direction,amount_cents,occurred_at,occurred_ms,
      counterparty_name,counterparty_document,counterparty_ispb,counterparty_bank_name,counterparty_key,description,source,ingested_at,confirmed_by,confirmed_at,raw)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
    for (const row of this.allUnconfirmedForSqlite(ownerId)) {
      insertUnconfirmed.run(row.id, row.account_id, row.external_id, row.direction, row.amount_cents, row.occurred_at, row.occurred_ms,
        row.counterparty_name, row.counterparty_document, row.counterparty_ispb, row.counterparty_bank_name, row.counterparty_key,
        row.description, row.source, row.ingested_at, row.confirmed_by, row.confirmed_at, includeRaw ? row.raw : null);
    }
    const bytes = output.serialize();
    output.close();
    return bytes;
  }
}

interface MatchRow {
  ref: string;
  occurred_ms: number;
  counterparty_document: string | null;
}

/** The candidate nearest in time whose document does not contradict; null when none or when two are equally near. */
function closest(target: Omit<MatchRow, "ref">, candidates: MatchRow[]): string | null {
  let best: string | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const row of candidates) {
    const distance = Math.abs(row.occurred_ms - target.occurred_ms);
    if (distance > bestDistance || documentsContradict(target.counterparty_document, row.counterparty_document)) continue;
    best = distance === bestDistance ? null : row.ref;
    bestDistance = distance;
  }
  return best;
}

export function unconfirmedRowToEntry(row: UnconfirmedRow): UnconfirmedEntry {
  return {
    id: row.id, account_id: row.account_id, external_id: row.external_id, direction: row.direction,
    amount_cents: row.amount_cents, occurred_at: row.occurred_at,
    counterparty: {
      name: row.counterparty_name, document: row.counterparty_document, ispb: row.counterparty_ispb,
      bank_name: row.counterparty_bank_name, key: row.counterparty_key,
    },
    description: row.description, source: row.source, ingested_at: row.ingested_at,
    confirmed_by: row.confirmed_by, confirmed_at: row.confirmed_at,
  };
}

export function rowToEntry(row: PixRow): PixEntry {
  return {
    e2e_id: row.e2e_id, short_id: row.short_id, account_id: row.account_id, direction: row.direction,
    kind: row.kind, amount_cents: row.amount_cents, occurred_at: row.occurred_at,
    counterparty: {
      name: row.counterparty_name, document: row.counterparty_document, ispb: row.counterparty_ispb,
      bank_name: row.counterparty_bank_name, key: row.counterparty_key,
    },
    txid: row.txid, description: row.description, refund_of: row.refund_of, source: row.source, ingested_at: row.ingested_at,
  };
}

export function decodeUnconfirmedCursor(input: string | null): { occurred_ms: number; id: string } | undefined {
  if (!input) return undefined;
  try {
    const value = JSON.parse(Buffer.from(input, "base64url").toString()) as { t?: unknown; i?: unknown };
    if (typeof value.t !== "number" || typeof value.i !== "string") throw new Error();
    return { occurred_ms: value.t, id: value.i };
  } catch {
    throw new HttpError(400, "invalid_request", "Invalid unconfirmed pagination cursor");
  }
}

export function decodeCursor(input: string | null): { occurred_ms: number; e2e_id: string; account_id: string } | undefined {
  if (!input) return undefined;
  try {
    const value = JSON.parse(Buffer.from(input, "base64url").toString()) as { t?: unknown; e?: unknown; a?: unknown };
    if (typeof value.t !== "number" || typeof value.e !== "string" || typeof value.a !== "string") throw new Error();
    return { occurred_ms: value.t, e2e_id: value.e, account_id: value.a };
  } catch {
    throw new HttpError(400, "invalid_request", "Invalid pagination cursor");
  }
}
