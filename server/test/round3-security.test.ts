import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { existsSync, readFileSync } from "node:fs";
import { validateServerSecurity } from "../src/config.ts";
import type { IngestResult } from "../src/types.ts";
import { createOwner, e2e, ingest, json, receiptText, request, setup, startServer, waitUntil } from "./helpers.ts";

describe("round three security hardening", () => {
  test("A12/E: startup exposure check, admin gating and public webhook URL", async () => {
    expect(() => validateServerSecurity({ host: "127.0.0.1" })).not.toThrow();
    expect(() => validateServerSecurity({ host: "::1" })).not.toThrow();
    expect(() => validateServerSecurity({ host: "0.0.0.0" })).toThrow("DREX_ADMIN_TOKEN is required");
    expect(() => validateServerSecurity({ host: "127.0.0.1", publicUrl: "https://pix.example" })).toThrow("DREX_ADMIN_TOKEN is required");
    expect(() => validateServerSecurity({ host: "0.0.0.0", adminToken: "secret" })).not.toThrow();
    const context = startServer({ publicUrl: "https://pix.example", adminToken: "admin-secret" });
    expect((await json(context, "/v1/owners", { body: { document: "12345678909", name: "NO ADMIN" } })).response.status).toBe(401);
    const created = await createOwner(context);
    const account = await json<{ webhook_url: string }>(context, "/v1/accounts", { token: created.token, body: { ispb: "18236120", holder_document: "12345678909" } });
    expect(account.body.webhook_url.startsWith("https://pix.example/v1/hooks/")).toBe(true);
    expect((await json(context, "/v1/owners", { token: "admin-secret", body: { document: "12345678909", name: "DUP" } })).response.status).toBe(409);
  });

  test("A13: erasure returns quickly under a reader and retries after it closes", async () => {
    const context = await setup();
    await ingest(context, { counterparty: { name: "MARIA DA SILVA" } });
    const reader = new Database(context.dbPath);
    reader.exec("BEGIN");
    reader.query("SELECT * FROM pix").all();
    const started = Date.now();
    const erased = await request(context, "/v1/owner", { token: context.ownerToken, method: "DELETE" });
    const elapsed = Date.now() - started;
    expect(erased.status).toBe(204);
    expect(elapsed).toBeLessThan(1000);
    const files = ["", "-wal", "-shm"].map((suffix) => `${context.dbPath}${suffix}`).filter(existsSync);
    const remaining = Buffer.concat(files.map((path) => readFileSync(path)));
    expect(remaining.includes("12345678909")).toBe(true);
    expect(remaining.includes("MARIA DA SILVA")).toBe(true);
    expect(remaining.includes(e2e())).toBe(true);
    reader.exec("ROLLBACK");
    reader.close();
    await waitUntil(() => ["", "-wal", "-shm"].every((suffix) => {
      const path = `${context.dbPath}${suffix}`;
      if (!existsSync(path)) return true;
      const bytes = readFileSync(path);
      return !bytes.includes("12345678909") && !bytes.includes("MARIA DA SILVA") && !bytes.includes(e2e());
    }));
  });

  test("A15: JSON limit is enforced for chunked bodies without Content-Length", async () => {
    const context = await setup();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("{\"items\":["));
        controller.enqueue(new TextEncoder().encode(" ".repeat(2 * 1024 * 1024 + 100)));
        controller.enqueue(new TextEncoder().encode("]}"));
        controller.close();
      },
    });
    const response = await fetch(`${context.base}/v1/ingest/pix`, {
      method: "POST",
      headers: { Authorization: `Bearer ${context.ingestToken}`, "Content-Type": "application/json" },
      body: stream,
      // Required by fetch for a streamed request body with no Content-Length.
      duplex: "half",
    } as RequestInit);
    expect(response.status).toBe(413);
  });

  test("A18: wrong-kind webhook token does not move its last_used_at", async () => {
    const context = await setup();
    const ownerTokenId = (context.app.store.db.query("SELECT id FROM tokens WHERE scope='owner'").get() as { id: string }).id;
    const before = (context.app.store.db.query("SELECT last_used_at FROM tokens WHERE id=?").get(ownerTokenId) as { last_used_at: string | null }).last_used_at;
    const hookPath = new URL(context.webhookUrl).pathname.replace(context.ingestToken, context.ownerToken);
    expect((await json(context, hookPath, { body: { pix: [] } })).response.status).toBe(401);
    expect((context.app.store.db.query("SELECT last_used_at FROM tokens WHERE id=?").get(ownerTokenId) as { last_used_at: string | null }).last_used_at).toBe(before);
    const ingestTokenId = (context.app.store.db.query("SELECT id FROM tokens WHERE scope='ingest'").get() as { id: string }).id;
    expect((await json(context, new URL(context.webhookUrl).pathname, { body: { pix: [] } })).response.status).toBe(200);
    expect((context.app.store.db.query("SELECT last_used_at FROM tokens WHERE id=?").get(ingestTokenId) as { last_used_at: string | null }).last_used_at).not.toBeNull();
    expect((context.app.store.db.query("SELECT last_used_at FROM tokens WHERE id=?").get(ownerTokenId) as { last_used_at: string | null }).last_used_at).toBe(before);
  });
});
