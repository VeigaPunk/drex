import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { Store } from "../src/db.ts";
import type { IngestResult, PixEntry, UnconfirmedEntry } from "../src/types.ts";
import { createOwner, e2e, firstHttpChunk, ingest, json, request, setup, startServer, waitUntil } from "./helpers.ts";

type IngestBody = { results: IngestResult[] };

describe("round five snapshots metadata and text-only boundaries", () => {
  test("2: a stalled export cannot pin owner rows or block erasure scrub", async () => {
    const context = startServer({ scrubInitialDelayMs: 1, scrubMaxDelayMs: 4 });
    const owner = await (await fetch(`${context.base}/v1/owners`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ document: "12345678909", name: "FULANO" }) })).json() as { token: string };
    const account = await (await fetch(`${context.base}/v1/accounts`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${owner.token}` }, body: JSON.stringify({ ispb: "18236120", holder_document: "12345678909" }) })).json() as { account: { id: string }; ingest_token: string };
    const read = await (await fetch(`${context.base}/v1/tokens`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${owner.token}` }, body: JSON.stringify({ scope: "read", label: "slow export" }) })).json() as { token: string };
    const insert = context.app.store.db.prepare(`INSERT INTO pix(e2e_id,short_id,account_id,direction,kind,amount_cents,occurred_at,occurred_ms,counterparty_name,source,ingested_at,raw) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
    context.app.store.db.transaction(() => {
      for (let index = 0; index < 20000; index++) {
        const id = e2e(String(index).padStart(11, "0"));
        insert.run(id, id.slice(-8), account.account.id, "out", "pix", 100, "2026-12-07T18:12:03Z", 1796667123000, "MARIA DA SILVA", "api", "2026-12-07T18:12:03Z", null);
      }
    })();
    const response = await firstHttpChunk(`${context.base}/v1/export?format=jsonl`, read.token);
    expect(response.statusCode).toBe(200);
    expect((await request(context, "/v1/owner", { token: owner.token, method: "DELETE" })).status).toBe(204);
    await waitUntil(() => ["", "-wal", "-shm"].every((suffix) => !existsSync(`${context.dbPath}${suffix}`) || !readFileSync(`${context.dbPath}${suffix}`).includes("MARIA DA SILVA")));
    const completed = await new Promise<boolean>((resolve) => {
      response.once("end", () => resolve(true));
      response.once("error", () => resolve(true));
      response.resume();
    });
    expect(completed).toBe(true);
    expect((await request(context, "/healthz")).status).toBe(200);
  }, 20000);

  test("3: single-entry removal passively checkpoints zeroed bytes without VACUUM", async () => {
    const context = await setup();
    await ingest(context, { counterparty: { name: "MARIA DA SILVA" } });
    context.app.store.scrubAttempts = 0;
    expect((await request(context, `/v1/pix/${e2e()}?account_id=${context.account.id}`, { token: context.ownerToken, method: "DELETE" })).status).toBe(204);
    for (const suffix of ["", "-wal"]) {
      const path = `${context.dbPath}${suffix}`;
      if (existsSync(path)) expect(readFileSync(path).includes("MARIA DA SILVA"), path).toBe(false);
    }
    expect(context.app.store.scrubAttempts).toBe(0);
  });

  test("4: owner deletion commits the pending marker before the delayed scrub starts", async () => {
    const context = startServer({ scrubInitialDelayMs: 1000, scrubMaxDelayMs: 1000 });
    const created = await createOwner(context);
    expect((await request(context, "/v1/owner", { token: created.token, method: "DELETE" })).status).toBe(204);
    expect(context.app.store.db.query("SELECT value FROM meta WHERE key='scrub_pending'").get()).toEqual({ value: "1" });
    expect(context.app.store.scrubAttempts).toBe(0);
  });

  test("5: startup scrub runs only when meta marks it pending and clears the flag", async () => {
    const context = startServer();
    // One platform-timer turn verifies that a fresh database does not run a startup VACUUM.
    await Bun.sleep(20);
    expect(context.app.store.scrubAttempts).toBe(0);
    context.app.store.db.run("INSERT OR REPLACE INTO meta(key,value) VALUES ('scrub_pending','1')");
    const reopened = new Store(context.dbPath, { scrubInitialDelayMs: 1, scrubMaxDelayMs: 4 });
    await waitUntil(() => reopened.scrubAttempts > 0 && !reopened.db.query("SELECT value FROM meta WHERE key='scrub_pending'").get());
    reopened.close();
    context.app.store.scheduleErasureScrub();
    expect(context.app.store.db.query("SELECT value FROM meta WHERE key='scrub_pending'").get()).toEqual({ value: "1" });
    await waitUntil(() => !context.app.store.db.query("SELECT value FROM meta WHERE key='scrub_pending'").get());
  });

  test("6: invalid_item preserves a usable id and omits a missing one", async () => {
    const context = await setup();
    const nested = `${"{\"x\":".repeat(101)}"leaf"${"}".repeat(101)}`;
    const response = await json<IngestBody>(context, new URL(context.webhookUrl).pathname, {
      body: `{"pix":[{"endToEndId":"${e2e()}","valor":"100.00","horario":"2026-12-07T18:12:03Z","deep":${nested}},{"valor":"100.00","horario":"2026-12-07T18:12:03Z"}]}`,
      headers: { "Content-Type": "application/json" },
    });
    expect(response.body.results[0]).toMatchObject({ reason: "invalid_item", e2e_id: e2e() });
    expect("e2e_id" in response.body.results[1]!).toBe(false);
    expect(response.body.results[2]).toBeUndefined();
    expect(response.body.results[0]!.message).toContain("100 levels");
  });
});
