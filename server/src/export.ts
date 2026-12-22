import { rowToEntry } from "./db.ts";
import { decimalReais } from "./money.ts";
import type { Account, Owner, PixRow, UnconfirmedEntry } from "./types.ts";
import { now } from "./util.ts";

const CHUNK_CHARACTERS = 64 * 1024;

/**
 * Bun calls pull again in the same turn of the event loop, so a synchronous source would be read to the end before
 * the first byte is sent. Each pull sends one chunk and then waits a turn, for the socket and for other requests.
 */
export function textStream(parts: Iterator<string>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      let chunk = "";
      let done: boolean | undefined;
      while (!done && chunk.length < CHUNK_CHARACTERS) {
        const next = parts.next();
        done = next.done;
        if (!done) chunk += next.value;
      }
      if (chunk) controller.enqueue(encoder.encode(chunk));
      if (done) controller.close();
      else await new Promise((resolve) => setImmediate(resolve));
    },
    cancel() {
      parts.return?.();
    },
  });
}

function exportedEntry(row: PixRow, includeRaw: boolean, extra: object = {}): string {
  return JSON.stringify({ ...rowToEntry(row), ...extra, ...(includeRaw ? { raw: row.raw ? JSON.parse(row.raw) : null } : {}) });
}

export function* jsonlExport(accounts: Map<string, Account>, rows: Iterable<PixRow>, includeRaw: boolean): Generator<string> {
  for (const row of rows) {
    const { id, ispb, bank_name, branch, number, label } = accounts.get(row.account_id)!;
    yield `${exportedEntry(row, includeRaw, { account: { id, ispb, bank_name, branch, number, label } })}\n`;
  }
}

export function* jsonExport(owner: Owner, accounts: Account[], rows: Iterable<PixRow>, unconfirmed: Iterable<UnconfirmedEntry>, includeRaw: boolean): Generator<string> {
  yield `{"owner":${JSON.stringify(owner)},"accounts":${JSON.stringify(accounts)},"pix":[`;
  let separator = "";
  for (const row of rows) {
    yield separator + exportedEntry(row, includeRaw);
    separator = ",";
  }
  yield `],"unconfirmed":[`;
  separator = "";
  for (const entry of unconfirmed) {
    yield separator + JSON.stringify(entry);
    separator = ",";
  }
  yield `],"exported_at":${JSON.stringify(now())}}`;
}

const CSV_COLUMNS = ["e2e_id", "short_id", "occurred_at", "direction", "kind", "amount_cents", "amount", "account_id", "account_label", "account_ispb", "account_bank_name", "counterparty_name", "counterparty_document", "counterparty_ispb", "counterparty_bank_name", "counterparty_key", "txid", "description", "refund_of", "source"];

function csvCell(value: string | number | null): string {
  let text = value === null ? "" : String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function* csvExport(accounts: Map<string, Account>, rows: Iterable<PixRow>): Generator<string> {
  yield `${CSV_COLUMNS.join(",")}\r\n`;
  for (const row of rows) {
    const account = accounts.get(row.account_id)!;
    yield `${[
      row.e2e_id, row.short_id, row.occurred_at, row.direction, row.kind, row.amount_cents, decimalReais(row.amount_cents),
      row.account_id, account.label, account.ispb, account.bank_name,
      row.counterparty_name, row.counterparty_document, row.counterparty_ispb, row.counterparty_bank_name, row.counterparty_key,
      row.txid, row.description, row.refund_of, row.source,
    ].map(csvCell).join(",")}\r\n`;
  }
}
