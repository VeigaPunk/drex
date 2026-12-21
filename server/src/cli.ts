#!/usr/bin/env bun
import { existsSync } from "node:fs";
import { parseArgs, UsageError } from "./args.ts";
import { Store } from "./db.ts";
import { cleanDocument } from "./documents.ts";
import { renderLog } from "./format.ts";
import { createApp } from "./server.ts";
import { filterInstant } from "./time.ts";
import type { ReadFilters } from "./types.ts";
import { HttpError, parsePositiveInt } from "./util.ts";

const USAGE = `Usage: drex serve
       drex log [--oneline | --json] [filters]

serve   Run the API. Environment: DREX_DB, DREX_HOST, PORT, DREX_PUBLIC_URL,
        DREX_ADMIN_TOKEN
log     Print the history straight from the file in DREX_DB (default ./drex.db)

Output of log:
  --oneline                    One line per entry
  --json                       One JSON document, the same as GET /v1/pix

Filters of log:
  --owner DOCUMENT             CPF or CNPJ; required when the file has several owners
  --direction in|out
  --kind pix|refund
  --account-id ID
  --from DATE, --to DATE       YYYY-MM-DD (São Paulo days, both included) or RFC 3339
  --min-cents N, --max-cents N
  --counterparty-document DOCUMENT
  --q TEXT                     Search names, documents, keys, descriptions and ids
  --limit N                    1..500 (default: 50)

Exit codes: 0 = done; 1 = configuration or data error; 2 = invalid command line.
`;

const LOG_FLAGS = ["--owner", "--direction", "--kind", "--account-id", "--from", "--to", "--min-cents", "--max-cents", "--counterparty-document", "--q", "--limit"];

interface LogOptions {
  filters: ReadFilters;
  owner: string | undefined;
  limit: number;
  format: "medium" | "oneline" | "json";
}

function logOptions(values: Map<string, string>, switches: Set<string>): LogOptions {
  if (switches.has("--oneline") && switches.has("--json")) throw new UsageError("--oneline and --json cannot be combined");
  const filters: ReadFilters = {};
  const direction = values.get("--direction");
  if (direction !== undefined) {
    if (direction !== "in" && direction !== "out") throw new UsageError("--direction must be in or out");
    filters.direction = direction;
  }
  const kind = values.get("--kind");
  if (kind !== undefined) {
    if (kind !== "pix" && kind !== "refund") throw new UsageError("--kind must be pix or refund");
    filters.kind = kind;
  }
  const accountId = values.get("--account-id");
  if (accountId !== undefined) filters.account_id = accountId;
  const counterpartyDocument = values.get("--counterparty-document");
  if (counterpartyDocument !== undefined) filters.counterparty_document = counterpartyDocument;
  const q = values.get("--q");
  if (q !== undefined) filters.q = q;

  // The API's own parsers, so the command line and GET /v1/pix accept the same values.
  const parsed = <T>(flag: string, parse: (value: string) => T): T | undefined => {
    const value = values.get(flag);
    if (value === undefined) return undefined;
    try {
      return parse(value);
    } catch (error) {
      if (error instanceof HttpError) throw new UsageError(`${flag}: ${error.message}`);
      throw error;
    }
  };
  const integer = (flag: string) => parsed(flag, (value) => parsePositiveInt(value, "value")!);
  const from = parsed("--from", (value) => filterInstant(value, false).start);
  if (from !== undefined) filters.from_ms = from;
  const to = parsed("--to", (value) => filterInstant(value, true).end);
  if (to !== undefined) filters.to_ms = to;
  const minCents = integer("--min-cents");
  if (minCents !== undefined) filters.min_cents = minCents;
  const maxCents = integer("--max-cents");
  if (maxCents !== undefined) filters.max_cents = maxCents;
  if (minCents !== undefined && maxCents !== undefined && minCents > maxCents) throw new UsageError("--min-cents cannot exceed --max-cents");
  const limit = integer("--limit") ?? 50;
  if (limit < 1 || limit > 500) throw new UsageError("--limit must be between 1 and 500");

  const owner = values.get("--owner");
  return {
    filters,
    owner: owner === undefined ? undefined : cleanDocument(owner),
    limit,
    format: switches.has("--json") ? "json" : switches.has("--oneline") ? "oneline" : "medium",
  };
}

function log({ filters, owner: ownerDocument, limit, format }: LogOptions): void {
  const path = process.env.DREX_DB || "./drex.db";
  // Opening would create an empty database; a read must not.
  if (!existsSync(path)) throw new Error(`No database at ${path}; set DREX_DB`);
  const store = new Store(path);
  try {
    const owner = store.owner(ownerDocument);
    if (!owner) throw new Error(ownerDocument ? "Owner not found" : "No owner in database");
    const ownerCount = store.db.query("SELECT COUNT(*) AS count FROM owners").get() as { count: number };
    if (!ownerDocument && ownerCount.count > 1) {
      throw new Error("--owner is required when the database has multiple owners");
    }
    const page = store.page(owner.id, filters, limit);
    process.stdout.write(format === "json" ? `${JSON.stringify(page)}\n` : renderLog(page.items, store.accounts(owner.id), format));
  } finally {
    store.close();
  }
}

function serve(): void {
  const port = Number(process.env.PORT || 8080);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error("PORT must be a valid TCP port");
  const app = createApp();
  const server = Bun.serve({ hostname: process.env.DREX_HOST || "127.0.0.1", port, maxRequestBodySize: 2 * 1024 * 1024, fetch: app.fetch });
  console.log(`drex ${server.url}`);
}

function main([command, ...argv]: string[]): void {
  if (command === "--help" || command === "-h") {
    parseArgs(argv, [], []);
    process.stdout.write(USAGE);
    return;
  }
  if (command === undefined) throw new UsageError("a command is required: serve or log");
  if (command !== "serve" && command !== "log") throw new UsageError(`Unknown command: ${command}`);
  const { values, switches } = command === "log"
    ? parseArgs(argv, LOG_FLAGS, ["--oneline", "--json", "--help", "-h"])
    : parseArgs(argv, [], ["--help", "-h"]);
  if (switches.has("--help") || switches.has("-h")) process.stdout.write(USAGE);
  else if (command === "log") log(logOptions(values, switches));
  else serve();
}

// Bad options and refused configurations are the operator's to read: one line, no stack.
try {
  main(Bun.argv.slice(2));
} catch (error) {
  console.error(`drex: ${error instanceof Error ? error.message : String(error)}`);
  if (error instanceof UsageError) console.error("Run drex --help for usage.");
  process.exit(error instanceof UsageError ? 2 : 1);
}
