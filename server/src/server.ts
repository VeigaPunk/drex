import participants from "../data/participants.json";
import { adaptBcbWebhook, adaptCanonical, adaptOpenFinance, validE2e } from "./adapters.ts";
import { agentManifest } from "./agent.ts";
import { isLoopbackHost, validateServerSecurity } from "./config.ts";
import { Store, decodeCursor, decodeUnconfirmedCursor, rowToEntry } from "./db.ts";
import { holderMatches, validateOwnerDocument } from "./documents.ts";
import { renderLog } from "./format.ts";
import { decimalReais } from "./money.ts";
import { openApiDocument } from "./openapi.ts";
import { parseReceipt } from "./receipt.ts";
import { civilKey, filterInstant } from "./time.ts";
import type { Account, AuthContext, Connector, Direction, Owner, PixRow, ReadFilters } from "./types.ts";
import {
  HttpError, bearer, errorResponse, fold, jsonBody, knownFields, noContent, now,
  object, optionalString, parsePositiveInt, publicBase, readBodyLimited, requiredString, tokenHash,
} from "./util.ts";

const VERSION = "1.0.0";
const FILTER_FIELDS = ["direction", "kind", "account_id", "from", "to", "min_cents", "max_cents", "counterparty_document", "q"] as const;
const CONNECTORS = ["api", "bcb_pix_webhook", "open_finance", "receipt"] as const;

export interface AppOptions {
  dbPath?: string;
  adminToken?: string;
  publicUrl?: string;
  host?: string;
  scrubInitialDelayMs?: number;
  scrubMaxDelayMs?: number;
}

export function createApp(options: AppOptions = {}) {
  const adminToken = options.adminToken ?? process.env.DREX_ADMIN_TOKEN;
  const configuredPublicUrl = options.publicUrl ?? process.env.DREX_PUBLIC_URL;
  validateServerSecurity({ host: options.host ?? process.env.DREX_HOST, publicUrl: configuredPublicUrl, adminToken });
  const store = new Store(options.dbPath || process.env.DREX_DB || "./drex.db", { scrubInitialDelayMs: options.scrubInitialDelayMs, scrubMaxDelayMs: options.scrubMaxDelayMs });
  const adminTokenHash = adminToken ? tokenHash(adminToken) : null;

  function auth(request: Request, scopes: ("owner" | "read" | "ingest")[], touch = true): AuthContext {
    const context = store.authenticate(bearer(request), touch);
    if (!scopes.includes(context.scope)) throw new HttpError(403, "forbidden", "This token does not have the required scope");
    return context;
  }

  function queryFields(url: URL, allowed: readonly string[]): void {
    const unknown = [...new Set(url.searchParams.keys())].filter((key) => !allowed.includes(key));
    if (unknown.length) throw new HttpError(400, "invalid_request", `Unknown query field${unknown.length === 1 ? "" : "s"}: ${unknown.join(", ")}`, { fields: unknown });
  }

  function readFilters(url: URL, extra: readonly string[] = []): ReadFilters {
    queryFields(url, [...FILTER_FIELDS, ...extra]);
    const filters: ReadFilters = {};
    const direction = url.searchParams.get("direction");
    const kind = url.searchParams.get("kind");
    if (direction) {
      if (direction !== "in" && direction !== "out") throw new HttpError(400, "invalid_request", "Invalid direction filter");
      filters.direction = direction;
    }
    if (kind) {
      if (kind !== "pix" && kind !== "refund") throw new HttpError(400, "invalid_request", "Invalid kind filter");
      filters.kind = kind;
    }
    for (const key of ["account_id", "counterparty_document", "q"] as const) {
      const value = url.searchParams.get(key);
      if (value) filters[key] = value;
    }
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    if (from) filters.from_ms = filterInstant(from, false).start;
    if (to) filters.to_ms = filterInstant(to, true).end;
    const minCents = parsePositiveInt(url.searchParams.get("min_cents"), "min_cents");
    const maxCents = parsePositiveInt(url.searchParams.get("max_cents"), "max_cents");
    if (minCents !== undefined) filters.min_cents = minCents;
    if (maxCents !== undefined) filters.max_cents = maxCents;
    if (filters.min_cents !== undefined && filters.max_cents !== undefined && filters.min_cents > filters.max_cents) {
      throw new HttpError(400, "invalid_request", "min_cents cannot exceed max_cents");
    }
    return filters;
  }

  function pageLimit(url: URL): number {
    const limit = parsePositiveInt(url.searchParams.get("limit"), "limit", 50)!;
    if (limit < 1 || limit > 500) throw new HttpError(400, "invalid_request", "limit must be between 1 and 500");
    return limit;
  }

  function ingestAccount(request: Request, url: URL, touch = true): { accountId: string; scope: "owner" | "ingest" } {
    const context = auth(request, ["owner", "ingest"], touch);
    const requested = url.searchParams.get("account_id");
    if (context.scope === "ingest") {
      if (requested && requested !== context.account_id) throw new HttpError(403, "forbidden", "An ingest token cannot write to another account");
      return { accountId: context.account_id!, scope: "ingest" };
    }
    if (!requested) throw new HttpError(400, "invalid_request", "account_id is required with an owner token");
    const account = store.account(requested);
    if (!account || account.owner_id !== context.owner_id) throw new HttpError(404, "not_found", "Account not found");
    return { accountId: requested, scope: "owner" };
  }

  function ownedAccount(context: AuthContext, accountId: string): Account {
    const account = store.account(accountId);
    if (!account || account.owner_id !== context.owner_id) throw new HttpError(404, "not_found", "Account not found");
    return account;
  }

  async function handle(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    if (method === "GET" && path === "/healthz") return Response.json({ ok: true, version: VERSION });
    if (method === "GET" && path === "/openapi.json") return Response.json(openApiDocument);
    if (method === "GET" && path === "/v1/agent") return Response.json(agentManifest);
    if (method === "GET" && path === "/v1/banks") {
      queryFields(url, ["q"]);
      const query = fold(url.searchParams.get("q") || "");
      const matches = participants.flatMap((bank) => {
        if (!query) return [{ bank, rank: 0 }];
        const shortName = bank.short_name ? fold(bank.short_name) : "";
        const name = fold(bank.name);
        const rank = bank.ispb === query || shortName === query ? 0
          : name === query ? 1
            : bank.ispb.startsWith(query) ? 2
              : shortName.includes(query) ? 3
                : name.includes(query) ? 4 : -1;
        return rank < 0 ? [] : [{ bank, rank }];
      });
      matches.sort((a, b) => a.rank - b.rank || a.bank.ispb.localeCompare(b.bank.ispb));
      return Response.json({ items: matches.slice(0, 50).map(({ bank }) => bank) });
    }

    if (method === "POST" && path === "/v1/owners") {
      queryFields(url, []);
      let forwarded = request.headers.has("forwarded");
      request.headers.forEach((_value, name) => {
        if (name.startsWith("x-forwarded-")) forwarded = true;
      });
      if (!adminTokenHash && (forwarded || !isLoopbackHost(request.headers.get("host") || ""))) {
        throw new HttpError(403, "forbidden", "Open owner creation is available only on loopback");
      }
      if (adminTokenHash && tokenHash(bearer(request) || "") !== adminTokenHash) throw new HttpError(401, "unauthorized", "A valid admin token is required");
      const body = object(await jsonBody(request));
      knownFields(body, ["document", "name"]);
      const validated = validateOwnerDocument(requiredString(body.document, "document"));
      const name = requiredString(body.name, "name");
      if (store.owner(validated.document)) throw new HttpError(409, "conflict", "An owner with this document already exists");
      return Response.json(store.createOwner(validated.document, validated.document_type, name), { status: 201 });
    }

    if (path === "/v1/owner") {
      queryFields(url, []);
      if (method === "GET") {
        const context = auth(request, ["owner", "read"]);
        return Response.json(store.ownerById(context.owner_id));
      }
      if (method === "DELETE") {
        const context = auth(request, ["owner"]);
        store.eraseOwner(context.owner_id);
        return noContent();
      }
    }

    if (path === "/v1/tokens") {
      queryFields(url, []);
      const context = auth(request, ["owner"]);
      if (method === "POST") {
        const body = object(await jsonBody(request));
        knownFields(body, ["scope", "label"]);
        if (body.scope !== "read") throw new HttpError(400, "invalid_request", "Only scope=read can be created here");
        const label = requiredString(body.label, "label");
        const created = store.insertToken(context.owner_id, "read", null, label);
        return Response.json({ id: created.id, scope: "read", label, token: created.token, created_at: created.created_at }, { status: 201 });
      }
      if (method === "GET") {
        const items = store.db.query("SELECT id,scope,label,created_at,last_used_at FROM tokens WHERE owner_id=? AND scope='read' ORDER BY created_at,id").all(context.owner_id);
        return Response.json({ items });
      }
    }

    const tokenMatch = /^\/v1\/tokens\/([^/]+)$/.exec(path);
    if (tokenMatch && method === "DELETE") {
      queryFields(url, []);
      const context = auth(request, ["owner"]);
      const changed = store.db.run("DELETE FROM tokens WHERE id=? AND owner_id=? AND scope='read'", [tokenMatch[1]!, context.owner_id]);
      if (!changed.changes) throw new HttpError(404, "not_found", "Token not found");
      return noContent();
    }

    if (path === "/v1/accounts") {
      queryFields(url, []);
      if (method === "GET") {
        const context = auth(request, ["owner", "read"]);
        return Response.json({ items: store.accounts(context.owner_id) });
      }
      if (method === "POST") {
        const context = auth(request, ["owner"]);
        const body = object(await jsonBody(request));
        knownFields(body, ["ispb", "branch", "number", "label", "holder_document", "connector"]);
        const ispb = requiredString(body.ispb, "ispb");
        if (!/^\d{8}$/.test(ispb)) throw new HttpError(400, "invalid_request", "ispb must contain exactly 8 digits");
        const holder = validateOwnerDocument(requiredString(body.holder_document, "holder_document"));
        const owner = store.ownerById(context.owner_id);
        if (!holderMatches(owner.document, holder.document)) throw new HttpError(422, "holder_mismatch", "Account holder does not match the owner CPF/CNPJ root");
        const connector = body.connector === undefined ? "api" : body.connector;
        if (!(CONNECTORS as readonly string[]).includes(String(connector))) throw new HttpError(400, "invalid_request", "Invalid connector");
        const branch = optionalString(body.branch, "branch");
        const number = optionalString(body.number, "number");
        const duplicate = store.db.query("SELECT id FROM accounts WHERE owner_id=? AND ispb=? AND ifnull(branch,'')=ifnull(?,'') AND ifnull(number,'')=ifnull(?,'')").get(context.owner_id, ispb, branch, number);
        if (duplicate) throw new HttpError(409, "conflict", "This bank account is already attached");
        const bank = participants.find((item) => item.ispb === ispb);
        const created = store.createAccount(context.owner_id, {
          ispb,
          bank_name: bank?.name || null,
          branch,
          number,
          label: optionalString(body.label, "label"),
          holder_document: holder.document,
          connector: connector as Connector,
        });
        return Response.json({ ...created, webhook_url: `${publicBase(request, configuredPublicUrl)}/v1/hooks/${created.ingest_token}` }, { status: 201 });
      }
    }

    const rotateMatch = /^\/v1\/accounts\/([^/]+)\/rotate-token$/.exec(path);
    if (rotateMatch && method === "POST") {
      queryFields(url, []);
      const context = auth(request, ["owner"]);
      const account = ownedAccount(context, rotateMatch[1]!);
      if (account.disconnected_at) throw new HttpError(403, "forbidden", "Account is disconnected");
      const ingestToken = store.rotateToken(account.id);
      return Response.json({ ingest_token: ingestToken, webhook_url: `${publicBase(request, configuredPublicUrl)}/v1/hooks/${ingestToken}` });
    }

    const accountMatch = /^\/v1\/accounts\/([^/]+)$/.exec(path);
    if (accountMatch && method === "DELETE") {
      queryFields(url, ["purge"]);
      const purge = url.searchParams.get("purge") || "0";
      if (purge !== "0" && purge !== "1") throw new HttpError(400, "invalid_request", "purge must be 0 or 1");
      const context = auth(request, ["owner"]);
      ownedAccount(context, accountMatch[1]!);
      if (purge === "1") {
        // Confirmations are per account, so the cascade cannot strand links on other accounts.
        store.purgeAccount(accountMatch[1]!);
      } else {
        store.disconnect(accountMatch[1]!);
      }
      return noContent();
    }

    const hookMatch = /^\/v1\/hooks\/([^/]+)(?:\/pix)?$/.exec(path);
    if (hookMatch && method === "POST") {
      const context = store.authenticate(hookMatch[1]!, true, "ingest");
      if (!context.account_id) throw new HttpError(401, "unauthorized", "Invalid or revoked token");
      const bytes = await readBodyLimited(request, 2 * 1024 * 1024);
      let body: unknown;
      if (bytes.byteLength > 0) {
        try {
          body = JSON.parse(new TextDecoder().decode(bytes));
        } catch {
          throw new HttpError(400, "invalid_request", "Request body is not valid JSON");
        }
      }
      const items = bytes.byteLength === 0 ? [] : adaptBcbWebhook(body);
      return Response.json(store.ingest(context.account_id, "bcb_pix_webhook", items, { requesterScope: "ingest" }));
    }

    if (path === "/v1/ingest/pix" && method === "POST") {
      queryFields(url, ["account_id"]);
      const target = ingestAccount(request, url);
      return Response.json(store.ingest(target.accountId, "api", adaptCanonical(await jsonBody(request)), { requesterScope: target.scope }));
    }

    if (path === "/v1/ingest/open-finance" && method === "POST") {
      queryFields(url, ["account_id"]);
      const target = ingestAccount(request, url);
      return Response.json(store.ingest(target.accountId, "open_finance", adaptOpenFinance(await jsonBody(request)), { requesterScope: target.scope }));
    }

    if (path === "/v1/ingest/receipt" && method === "POST") {
      queryFields(url, ["account_id", "direction", "dry_run"]);
      const dryRunValue = url.searchParams.get("dry_run") || "0";
      if (dryRunValue !== "0" && dryRunValue !== "1") throw new HttpError(400, "invalid_request", "dry_run must be 0 or 1");
      const dryRun = dryRunValue === "1";
      const target = ingestAccount(request, url, !dryRun);
      if (dryRun && target.scope === "ingest") throw new HttpError(403, "forbidden", "dry_run is available only to an owner token");
      const directionParam = url.searchParams.get("direction");
      if (directionParam && directionParam !== "in" && directionParam !== "out") throw new HttpError(400, "invalid_request", "Invalid direction override");
      const contentType = (request.headers.get("content-type") || "").split(";")[0]!.trim().toLowerCase();
      let text: string;
      let bodyDirection: Direction | undefined;
      let ocr = false;
      if (contentType !== "application/json" && contentType !== "text/plain") {
        throw new HttpError(415, "unsupported_media_type", "Receipts must be sent as text/plain or application/json; the server parses no PDF");
      }
      if (contentType === "application/json") {
        const body = object(await jsonBody(request));
        knownFields(body, ["text", "direction", "ocr"]);
        text = requiredString(body.text, "text");
        if (body.direction !== undefined && body.direction !== "in" && body.direction !== "out") throw new HttpError(400, "invalid_request", "Invalid receipt direction");
        if (body.ocr !== undefined && typeof body.ocr !== "boolean") throw new HttpError(400, "invalid_request", "ocr must be a boolean");
        bodyDirection = body.direction as Direction | undefined;
        ocr = body.ocr === true;
      } else {
        const bytes = await readBodyLimited(request, 2 * 1024 * 1024);
        text = new TextDecoder().decode(bytes);
      }
      if (new TextEncoder().encode(text).byteLength > 64 * 1024) throw new HttpError(413, "payload_too_large", "Receipt text exceeds 64 KB");
      const account = store.account(target.accountId)!;
      const owner: Owner = store.ownerById(account.owner_id);
      const direction = (directionParam as Direction | null) || bodyDirection;
      const item = parseReceipt(text, owner, direction, { text, content_type: contentType, ocr }, ocr);
      return Response.json(store.ingest(target.accountId, ocr ? "receipt_ocr" : "receipt", [item], { dryRun, includeEntry: true, requesterScope: target.scope }));
    }

    if (path === "/v1/pix" && method === "GET") {
      const context = auth(request, ["owner", "read"]);
      const filters = readFilters(url, ["limit", "cursor"]);
      return Response.json(store.page(context.owner_id, filters, pageLimit(url), decodeCursor(url.searchParams.get("cursor"))));
    }

    const pixIdMatch = /^\/v1\/pix\/([^/]+)$/.exec(path);
    if (pixIdMatch && (method === "GET" || method === "DELETE")) {
      let suffix: string;
      try {
        suffix = decodeURIComponent(pixIdMatch[1]!);
      } catch {
        throw new HttpError(400, "invalid_request", "Malformed percent escape in Pix id");
      }
      if (method === "DELETE") {
        queryFields(url, ["account_id"]);
        const context = auth(request, ["owner"]);
        const accountId = url.searchParams.get("account_id");
        if (!accountId) throw new HttpError(400, "invalid_request", "account_id is required");
        if (suffix.length !== 32 || !validE2e(suffix)) throw new HttpError(400, "invalid_request", "A full valid e2e_id is required");
        store.deletePix(context.owner_id, accountId, suffix);
        return noContent();
      }
      queryFields(url, []);
      const context = auth(request, ["owner", "read"]);
      if (suffix.length < 6) throw new HttpError(400, "invalid_request", "An id suffix must have at least 6 characters");
      return Response.json({ entries: store.byId(context.owner_id, suffix) });
    }

    if (path === "/v1/log" && method === "GET") {
      const context = auth(request, ["owner", "read"]);
      const filters = readFilters(url, ["limit", "cursor", "format"]);
      const format = url.searchParams.get("format") || "medium";
      if (format !== "medium" && format !== "oneline") throw new HttpError(400, "invalid_request", "format must be medium or oneline");
      const page = store.page(context.owner_id, filters, pageLimit(url), decodeCursor(url.searchParams.get("cursor")));
      const headers: Record<string, string> = { "Content-Type": "text/plain; charset=utf-8" };
      if (page.next_cursor) headers["X-Next-Cursor"] = page.next_cursor;
      return new Response(renderLog(page.items, store.accounts(context.owner_id), format), { headers });
    }

    if (path === "/v1/summary" && method === "GET") {
      const context = auth(request, ["owner", "read"]);
      const filters = readFilters(url, ["group_by"]);
      const groupBy = url.searchParams.get("group_by") || "month";
      if (!["month", "day", "account", "counterparty", "direction"].includes(groupBy)) throw new HttpError(400, "invalid_request", "Invalid group_by");
      const groups = new Map<string, { key: string; in_cents: number; out_cents: number; count: number }>();
      const total = { in_cents: 0, out_cents: 0, count: 0 };
      for (const row of store.rows(context.owner_id, filters)) {
        const key = groupBy === "month" || groupBy === "day" ? civilKey(row.occurred_ms, groupBy)
          : groupBy === "account" ? row.account_id
            : groupBy === "direction" ? row.direction
              : row.counterparty_document || row.counterparty_name || "-";
        const group = groups.get(key) || { key, in_cents: 0, out_cents: 0, count: 0 };
        group[`${row.direction}_cents`] += row.amount_cents;
        group.count++;
        total[`${row.direction}_cents`] += row.amount_cents;
        total.count++;
        groups.set(key, group);
      }
      return Response.json({ groups: [...groups.values()].sort((a, b) => b.key.localeCompare(a.key)), total });
    }

    if (path === "/v1/unconfirmed" && method === "GET") {
      const context = auth(request, ["owner", "read"]);
      queryFields(url, ["account_id", "direction", "from", "to", "state", "limit", "cursor"]);
      const state = url.searchParams.get("state") || "open";
      if (state !== "open" && state !== "confirmed" && state !== "all") throw new HttpError(400, "invalid_request", "state must be open, confirmed or all");
      const direction = url.searchParams.get("direction");
      if (direction && direction !== "in" && direction !== "out") throw new HttpError(400, "invalid_request", "Invalid direction filter");
      const filters: { account_id?: string; direction?: "in" | "out"; from_ms?: number; to_ms?: number; state: "open" | "confirmed" | "all" } = { state };
      const accountId = url.searchParams.get("account_id");
      if (accountId) filters.account_id = accountId;
      if (direction) filters.direction = direction as "in" | "out";
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");
      if (from) filters.from_ms = filterInstant(from, false).start;
      if (to) filters.to_ms = filterInstant(to, true).end;
      return Response.json(store.unconfirmedPage(context.owner_id, filters, pageLimit(url), decodeUnconfirmedCursor(url.searchParams.get("cursor"))));
    }

    const confirmMatch = /^\/v1\/unconfirmed\/([^/]+)\/confirm$/.exec(path);
    if (confirmMatch && method === "DELETE") {
      queryFields(url, []);
      const context = auth(request, ["owner"]);
      return Response.json(store.unlinkConfirmation(context.owner_id, confirmMatch[1]!));
    }

    if (confirmMatch && method === "POST") {
      queryFields(url, []);
      const context = auth(request, ["owner"]);
      const body = object(await jsonBody(request));
      knownFields(body, ["e2e_id"]);
      const e2eId = requiredString(body.e2e_id, "e2e_id");
      if (!e2eId.startsWith("E") || !validE2e(e2eId)) throw new HttpError(400, "invalid_request", "e2e_id must be a valid E… Pix id");
      return Response.json(store.confirmUnconfirmed(context.owner_id, confirmMatch[1]!, e2eId));
    }

    if (path === "/v1/export" && method === "GET") {
      const context = auth(request, ["owner", "read"]);
      const filters = readFilters(url, ["format", "include_raw"]);
      const format = url.searchParams.get("format") || "jsonl";
      if (!["jsonl", "csv", "json", "sqlite"].includes(format)) throw new HttpError(400, "invalid_request", "Invalid export format");
      const includeRawValue = url.searchParams.get("include_raw") || "0";
      if (includeRawValue !== "0" && includeRawValue !== "1") throw new HttpError(400, "invalid_request", "include_raw must be 0 or 1");
      const includeRaw = includeRawValue === "1";
      const headers = { "Content-Disposition": `attachment; filename="drex.${format === "jsonl" ? "jsonl" : format === "sqlite" ? "db" : format}"` };
      if (format === "sqlite") {
        const bytes = store.exportDatabase(context.owner_id, filters, includeRaw);
        return new Response(bytes as unknown as BodyInit, { headers: { ...headers, "Content-Type": "application/vnd.sqlite3" } });
      }
      if (format === "jsonl") {
        const accounts = new Map(store.accounts(context.owner_id).map((account) => [account.id, account]));
        const encoder = new TextEncoder();
        let rows: IterableIterator<PixRow>;
        const stream = new ReadableStream<Uint8Array>({
          start() {
            rows = store.iterateExportRows(context.owner_id, filters);
          },
          pull(controller) {
            const next = rows.next();
            if (next.done) {
              controller.close();
              return;
            }
            const row = next.value;
            const account = accounts.get(row.account_id)!;
            const output: Record<string, unknown> = {
              ...rowToEntry(row),
              account: { id: account.id, ispb: account.ispb, bank_name: account.bank_name, branch: account.branch, number: account.number, label: account.label },
            };
            if (includeRaw) output.raw = row.raw ? JSON.parse(row.raw) : null;
            controller.enqueue(encoder.encode(`${JSON.stringify(output)}\n`));
          },
          cancel() {
            rows.return?.();
          },
        });
        return new Response(stream, { headers: { ...headers, "Content-Type": "application/x-ndjson; charset=utf-8" } });
      }
      if (format === "json") {
        const owner = store.ownerById(context.owner_id);
        const accounts = store.accounts(context.owner_id);
        const encoder = new TextEncoder();
        let rows: IterableIterator<PixRow>;
        let unconfirmed: ReturnType<Store["iterateUnconfirmedForExport"]>;
        let stage = 0;
        let count = 0;
        const stream = new ReadableStream<Uint8Array>({
          start() {
            rows = store.iterateExportRows(context.owner_id, filters);
            unconfirmed = store.iterateUnconfirmedForExport(context.owner_id, filters);
          },
          pull(controller) {
            if (stage === 0) {
              controller.enqueue(encoder.encode(`{"owner":${JSON.stringify(owner)},"accounts":${JSON.stringify(accounts)},"pix":[`));
              stage = 1;
              return;
            }
            if (stage === 1) {
              const next = rows.next();
              if (!next.done) {
                const entry: Record<string, unknown> = { ...rowToEntry(next.value) };
                if (includeRaw) entry.raw = next.value.raw ? JSON.parse(next.value.raw) : null;
                controller.enqueue(encoder.encode(`${count++ ? "," : ""}${JSON.stringify(entry)}`));
                return;
              }
              controller.enqueue(encoder.encode(`],"unconfirmed":[`));
              stage = 2;
              count = 0;
              return;
            }
            if (stage === 2) {
              const next = unconfirmed.next();
              if (!next.done) {
                controller.enqueue(encoder.encode(`${count++ ? "," : ""}${JSON.stringify(next.value)}`));
                return;
              }
              controller.enqueue(encoder.encode(`],"exported_at":${JSON.stringify(now())}}`));
              controller.close();
              stage = 3;
            }
          },
          cancel() {
            rows.return?.();
            unconfirmed.return?.();
          },
        });
        return new Response(stream, { headers: { ...headers, "Content-Type": "application/json; charset=utf-8" } });
      }
      const columns = ["e2e_id", "short_id", "occurred_at", "direction", "kind", "amount_cents", "amount", "account_id", "account_label", "account_ispb", "account_bank_name", "counterparty_name", "counterparty_document", "counterparty_ispb", "counterparty_bank_name", "counterparty_key", "txid", "description", "refund_of", "source"] as const;
      const accounts = new Map(store.accounts(context.owner_id).map((account) => [account.id, account]));
      const escape = (value: unknown): string => {
        let text = value === null || value === undefined ? "" : String(value);
        if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
        return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
      };
      const encoder = new TextEncoder();
      let rows: IterableIterator<PixRow>;
      let headerPending = true;
      const stream = new ReadableStream<Uint8Array>({
        start() {
          rows = store.iterateExportRows(context.owner_id, filters);
        },
        pull(controller) {
          if (headerPending) {
            headerPending = false;
            controller.enqueue(encoder.encode(`${columns.join(",")}\r\n`));
            return;
          }
          const next = rows.next();
          if (next.done) {
            controller.close();
            return;
          }
          const row = next.value;
          const account = accounts.get(row.account_id)!;
          const values = [row.e2e_id, row.short_id, row.occurred_at, row.direction, row.kind, row.amount_cents, decimalReais(row.amount_cents), row.account_id, account.label, account.ispb, account.bank_name, row.counterparty_name, row.counterparty_document, row.counterparty_ispb, row.counterparty_bank_name, row.counterparty_key, row.txid, row.description, row.refund_of, row.source];
          controller.enqueue(encoder.encode(`${values.map(escape).join(",")}\r\n`));
        },
        cancel() {
          rows.return?.();
        },
      });
      return new Response(stream, { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" } });
    }

    throw new HttpError(404, "not_found", "Route not found");
  }

  return {
    store,
    fetch: async (request: Request): Promise<Response> => {
      let response: Response;
      try {
        response = await handle(request);
      } catch (error) {
        response = errorResponse(error);
      }
      response.headers.set("Cache-Control", "no-store");
      response.headers.set("X-Content-Type-Options", "nosniff");
      return response;
    },
  };
}
