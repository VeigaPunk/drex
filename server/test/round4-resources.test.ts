import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { existsSync, readFileSync } from "node:fs";
import type { Account, Owner } from "../src/types.ts";
import { e2e, firstHttpChunk, ingest, request, setup, startServer, waitUntil } from "./helpers.ts";

async function postJson<T>(base: string, path: string, body: unknown, token?: string): Promise<T> {
  const response = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${response.status}: ${await response.text()}`);
  return response.json() as Promise<T>;
}

describe("round four resource isolation", () => {
  test("4: erasure uses zero-wait checks and backoff without stalling the event loop", async () => {
    const context = startServer({ scrubInitialDelayMs: 1, scrubMaxDelayMs: 4 });
    const owner = await postJson<{ owner: Owner; token: string }>(context.base, "/v1/owners", { document: "12345678909", name: "FULANO" });
    const account = await postJson<{ account: Account; ingest_token: string }>(context.base, "/v1/accounts", { ispb: "18236120", holder_document: "12345678909" }, owner.token);
    await postJson(context.base, "/v1/ingest/pix", { e2e_id: e2e(), direction: "out", amount_cents: 15000, occurred_at: "2026-12-07T18:12:03Z" }, account.ingest_token);
    const reader = new Database(context.dbPath);
    reader.exec("BEGIN");
    reader.query("SELECT * FROM pix").all();
    expect((await request(context, "/v1/owner", { token: owner.token, method: "DELETE" })).status).toBe(204);
    let maxLag = 0;
    // This integration test deliberately measures real event-loop timer lag; fake timers cannot exercise it.
    for (let index = 0; index < 40; index++) {
      const started = Date.now();
      await Bun.sleep(50);
      maxLag = Math.max(maxLag, Date.now() - started - 50);
    }
    console.log(`ERASURE_MAX_TIMER_LAG_MS=${maxLag}`);
    expect(maxLag).toBeLessThan(25);
    reader.exec("ROLLBACK");
    reader.close();
    await waitUntil(() => ["", "-wal", "-shm"].every((suffix) => !existsSync(`${context.dbPath}${suffix}`) || !readFileSync(`${context.dbPath}${suffix}`).includes(e2e())));
  });

  test("7: jsonl, csv and json stream first bytes before all 20,000 rows and abort cleanly", async () => {
    const context = await setup();
    const insert = context.app.store.db.prepare(`INSERT INTO pix(
      e2e_id,short_id,account_id,direction,kind,amount_cents,occurred_at,occurred_ms,
      counterparty_name,counterparty_document,counterparty_ispb,counterparty_bank_name,counterparty_key,
      txid,description,refund_of,source,ingested_at,raw
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
    context.app.store.db.transaction(() => {
      for (let index = 0; index < 20000; index++) {
        const id = e2e(String(index).padStart(11, "0"));
        insert.run(id, id.slice(-8), context.account.id, "out", "pix", 100 + index % 100, "2026-12-07T18:12:03Z", 1796667123000,
          null, null, null, null, null, null, `row-${index}`, null, "api", "2026-12-07T18:12:03Z", null);
      }
    })();
    for (const format of ["jsonl", "csv", "json"]) {
      context.app.store.rowsRead = 0;
      const response = await firstHttpChunk(`${context.base}/v1/export?format=${format}`, context.ownerToken);
      expect(response.statusCode).toBe(200);
      expect(context.app.store.rowsRead).toBeLessThan(20000);
      response.destroy();
      expect((await request(context, "/healthz")).status).toBe(200);
    }
  }, 20000);

  test("4b: single-entry removal does not schedule a scrub", async () => {
    const context = await setup();
    await ingest(context);
    context.app.store.scrubAttempts = 0;
    expect((await request(context, `/v1/pix/${e2e()}?account_id=${context.account.id}`, { token: context.ownerToken, method: "DELETE" })).status).toBe(204);
    // A short platform-timer turn is necessary to prove no scrub was scheduled after deletion.
    await Bun.sleep(30);
    expect(context.app.store.scrubAttempts).toBe(0);
  });
});
