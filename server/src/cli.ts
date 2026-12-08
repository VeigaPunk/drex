#!/usr/bin/env bun
import { Store } from "./db.ts";
import { cleanDocument } from "./documents.ts";
import { renderLog } from "./format.ts";
import { createApp } from "./server.ts";
import { filterInstant } from "./time.ts";
import type { Direction, Kind, ReadFilters } from "./types.ts";

const [command, ...args] = Bun.argv.slice(2);

// Bad options and refused configurations are the operator's to read: one line, no stack.
const reportAndExit = (error: unknown): never => {
  console.error(`drex: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
};
process.on("uncaughtException", reportAndExit);

if (command === "serve") {
  if (args.length) throw new Error("drex serve takes no arguments");
  const app = createApp();
  const port = Number(process.env.PORT || 8080);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error("PORT must be a valid TCP port");
  const server = Bun.serve({ hostname: process.env.DREX_HOST || "127.0.0.1", port, maxRequestBodySize: 2 * 1024 * 1024, fetch: app.fetch });
  console.log(`drex ${server.url}`);
  process.off("uncaughtException", reportAndExit);
} else if (command === "log") {
  const filters: ReadFilters = {};
  let oneline = false;
  let ownerDocument: string | undefined;
  let limit = 50;
  for (let i = 0; i < args.length; i++) {
    const argument = args[i]!;
    if (argument === "--oneline") {
      oneline = true;
      continue;
    }
    const value = args[++i];
    if (value === undefined) throw new Error(`${argument} requires a value`);
    switch (argument) {
      case "--owner": ownerDocument = cleanDocument(value); break;
      case "--direction":
        if (value !== "in" && value !== "out") throw new Error("Invalid direction");
        filters.direction = value as Direction;
        break;
      case "--kind":
        if (value !== "pix" && value !== "refund") throw new Error("Invalid kind");
        filters.kind = value as Kind;
        break;
      case "--account-id": filters.account_id = value; break;
      case "--from": filters.from_ms = filterInstant(value, false).start; break;
      case "--to": filters.to_ms = filterInstant(value, true).end; break;
      case "--min-cents": filters.min_cents = Number(value); break;
      case "--max-cents": filters.max_cents = Number(value); break;
      case "--counterparty-document": filters.counterparty_document = value; break;
      case "--q": filters.q = value; break;
      case "--limit": limit = Number(value); break;
      default: throw new Error(`Unknown option: ${argument}`);
    }
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) throw new Error("limit must be between 1 and 500");
  const store = new Store(process.env.DREX_DB || "./drex.db");
  try {
    const owner = store.owner(ownerDocument);
    if (!owner) throw new Error(ownerDocument ? "Owner not found" : "No owner in database");
    const ownerCount = store.db.query("SELECT COUNT(*) AS count FROM owners").get() as { count: number };
    if (!ownerDocument && ownerCount.count > 1) {
      throw new Error("--owner is required when the database has multiple owners");
    }
    const page = store.page(owner.id, filters, limit);
    process.stdout.write(renderLog(page.items, store.accounts(owner.id), oneline ? "oneline" : "medium"));
  } finally {
    store.close();
  }
} else {
  console.error("Usage: drex serve | drex log [--oneline] [--owner <document>] [filters…]");
  process.exitCode = 1;
}
