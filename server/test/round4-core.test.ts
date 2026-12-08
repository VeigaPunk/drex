import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { isLoopbackHost, validateServerSecurity } from "../src/config.ts";
import { parseReceipt } from "../src/receipt.ts";
import type { Account, IngestResult, Owner, PixEntry, UnconfirmedEntry } from "../src/types.ts";
import { canonical, createOwner, e2e, ingest, json, receiptText, request, setup, startServer } from "./helpers.ts";

type IngestBody = { results: IngestResult[]; created: number; rejected: number; unconfirmed: number };
const receiptOwner: Owner = { id: "own", document: "12345678909", document_type: "cpf", name: "FULANO DE TAL", created_at: "2026-12-07T00:00:00Z" };

function ofRow(transactionId: string, values: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    transactionId,
    completedAuthorisedPaymentType: "TRANSACAO_EFETIVADA",
    creditDebitType: "DEBITO",
    transactionName: "PIX ENVIADO",
    type: "PIX",
    transactionAmount: { amount: "150.00", currency: "BRL" },
    transactionDateTime: "2026-12-07T18:12:03.000Z",
    ...values,
  };
}

describe("round four batch document and authorization rules", () => {
  test("1: parent Pix survives malformed settled refund and pending refund is silently skipped", async () => {
    const context = await setup();
    const refundId = e2e("r1b2c3d4e5f", "18236120", "202612071812", "D");
    const response = await json<IngestBody>(context, new URL(context.webhookUrl).pathname, {
      body: { pix: [{ endToEndId: e2e(), valor: "100.00", horario: "2026-12-07T18:12:03Z", devolucoes: [{ id: "broken", rtrId: refundId, valor: "10.00", status: "DEVOLVIDO" }] }] },
    });
    expect(response.response.status).toBe(200);
    expect(response.body.results.map((item) => item.status)).toEqual(["created", "rejected"]);
    expect(response.body.results[1]).toMatchObject({ reason: "invalid_item", e2e_id: refundId });
    expect((await json<{ entries: PixEntry[] }>(context, `/v1/pix/${e2e()}`, { token: context.ownerToken })).body.entries).toHaveLength(1);
    const pending = await json<IngestBody>(context, new URL(context.webhookUrl).pathname, {
      body: { pix: [{ endToEndId: e2e("p1b2c3d4e5f"), valor: "100.00", horario: "2026-12-07T18:12:03Z", devolucoes: [{ status: "EM_PROCESSAMENTO" }] }] },
    });
    expect(pending.body.results.map((item) => item.status)).toEqual(["created"]);
  });

  test("2: deeply nested hostile items are rejected without losing neighbours", async () => {
    const context = await setup();
    const nested = `${"{\"x\":".repeat(100000)}"leaf"${"}".repeat(100000)}`;
    const first = { endToEndId: e2e("a1b2c3d4e5f"), valor: "100.00", horario: "2026-12-07T18:12:03Z" };
    const last = { endToEndId: e2e("b1b2c3d4e5f"), valor: "100.00", horario: "2026-12-07T18:12:03Z" };
    const hostile = `{"endToEndId":"${e2e("c1b2c3d4e5f")}","valor":"100.00","horario":"2026-12-07T18:12:03Z","deep":${nested}}`;
    const webhook = await json<IngestBody>(context, new URL(context.webhookUrl).pathname, {
      body: `{"pix":[${JSON.stringify(first)},${hostile},${JSON.stringify(last)}]}`,
      headers: { "Content-Type": "application/json" },
    });
    expect(webhook.response.status).toBe(200);
    expect(webhook.body.results.map((item) => item.status)).toEqual(["created", "rejected", "created"]);
    expect(webhook.body.results[1]!.reason).toBe("invalid_item");
    const firstOf = ofRow("BEFORE-DEEP");
    const lastOf = ofRow("AFTER-DEEP");
    const deepOf = `{"transactionId":"HOSTILE","completedAuthorisedPaymentType":"TRANSACAO_EFETIVADA","creditDebitType":"DEBITO","transactionName":"PIX","type":"PIX","transactionAmount":{"amount":"150.00","currency":"BRL"},"transactionDateTime":"2026-12-07T18:12:03.000Z","deep":${nested}}`;
    const openFinance = await json<IngestBody>(context, "/v1/ingest/open-finance", {
      token: context.ingestToken,
      body: `{"data":[${JSON.stringify(firstOf)},${deepOf},${JSON.stringify(lastOf)}]}`,
      headers: { "Content-Type": "application/json" },
    });
    expect(openFinance.response.status).toBe(200);
    expect(openFinance.body.results.map((item) => item.status)).toEqual(["unconfirmed", "rejected", "unconfirmed"]);
    const history = await json<{ items: PixEntry[] }>(context, "/v1/pix", { token: context.ownerToken });
    expect(history.body.items.map((entry) => entry.e2e_id).sort()).toEqual([first.endToEndId, last.endToEndId].sort());
    const pending = await json<{ items: UnconfirmedEntry[] }>(context, "/v1/unconfirmed", { token: context.ownerToken });
    expect(pending.body.items.map((entry) => entry.external_id).sort()).toEqual(["AFTER-DEEP", "BEFORE-DEEP"]);
  });

  test("5: unmasked unequal lengths contradict while unequal masked input stays incomparable", async () => {
    const context = await setup();
    const holder = await ingest(context, { holder_document: "12345678000195" });
    expect(holder.body.results[0]).toMatchObject({ status: "rejected", reason: "holder_mismatch" });
    await json<IngestBody>(context, "/v1/ingest/open-finance", { token: context.ingestToken, body: { data: [ofRow("CNPJ-COUNTERPARTY", { partieCnpjCpf: "12345678000195" })] } });
    await json<IngestBody>(context, "/v1/ingest/receipt", { token: context.ingestToken, body: { text: receiptText() } });
    expect((await json<{ items: UnconfirmedEntry[] }>(context, "/v1/unconfirmed", { token: context.ownerToken })).body.items).toHaveLength(1);
    const masked = await json<IngestBody>(context, "/v1/ingest/receipt", { token: context.ingestToken, body: { text: receiptText(e2e("m1b2c3d4e5f"), { payerDocument: "***.305.700-**11" }) } });
    expect(masked.body.results[0]!.status).toBe("created");
  });

  test("6/9: proxy owner creation is forbidden without admin, and 127/8 is loopback", async () => {
    const context = startServer();
    const body = { document: "12345678909", name: "FULANO" };
    expect((await json(context, "/v1/owners", { body, headers: { Host: "pix.example.com" } })).response.status).toBe(403);
    expect((await json(context, "/v1/owners", { body, headers: { "X-Forwarded-For": "203.0.113.1" } })).response.status).toBe(403);
    expect((await json(context, "/v1/owners", { body })).response.status).toBe(201);
    const admin = startServer({ adminToken: "secret" });
    expect((await json(admin, "/v1/owners", { token: "secret", body: { document: "52998224725", name: "ADMIN" }, headers: { Host: "pix.example.com" } })).response.status).toBe(201);
    expect(isLoopbackHost("127.8.9.10")).toBe(true);
    expect(isLoopbackHost("127.0.0.1:8080")).toBe(true);
    expect(isLoopbackHost("192.168.1.1")).toBe(false);
    expect(() => validateServerSecurity({ host: "127.8.9.10" })).not.toThrow();
  });

  test("8: Unicode bidi controls are replaced in medium and oneline logs", async () => {
    const context = await setup();
    await ingest(context, { description: "abc\u202Eevil" });
    const medium = await (await request(context, "/v1/log?format=medium", { token: context.ownerToken })).text();
    const oneline = await (await request(context, "/v1/log?format=oneline", { token: context.ownerToken })).text();
    expect(medium).toContain("abc?evil");
    expect(medium).not.toContain("\u202E");
    expect(oneline).not.toContain("\u202E");
  });

  test("review: free OISB characters never change, tokens exist only as hashes, and scopes are enforced", async () => {
    const id = e2e("OISBoisb123");
    const chars = id.split("");
    chars[10] = "O";
    const repaired = parseReceipt(receiptText(chars.join("")), receiptOwner, "out", undefined, true);
    expect(repaired.input!.e2e_id.slice(-11)).toBe("OISBoisb123");
    const context = await setup();
    const read = await json<{ token: string }>(context, "/v1/tokens", { token: context.ownerToken, body: { scope: "read", label: "reader" } });
    const bytes = Buffer.concat(["", "-wal", "-shm"].filter((suffix) => existsSync(`${context.dbPath}${suffix}`)).map((suffix) => readFileSync(`${context.dbPath}${suffix}`)));
    for (const secret of [context.ownerToken, context.ingestToken, read.body.token]) expect(bytes.includes(secret)).toBe(false);
    const hashes = context.app.store.db.query("SELECT token_hash FROM tokens").all() as { token_hash: string }[];
    expect(hashes.every((row) => /^[0-9a-f]{64}$/.test(row.token_hash))).toBe(true);
    expect((await json(context, "/v1/pix", { token: context.ingestToken })).response.status).toBe(403);
    expect((await json(context, "/v1/ingest/pix", { token: read.body.token, body: canonical({ e2e_id: e2e("n1b2c3d4e5f") }) })).response.status).toBe(403);
    expect((await json(context, "/v1/ingest/open-finance", { token: read.body.token, body: { data: [] } })).response.status).toBe(403);
    expect((await json(context, "/v1/ingest/receipt", { token: read.body.token, body: { text: receiptText() } })).response.status).toBe(403);
    expect((await json(context, new URL(context.webhookUrl).pathname.replace(context.ingestToken, read.body.token), { body: { pix: [] } })).response.status).toBe(401);
    const invalid = await json(context, "/v1/owners", { body: { document: "12345678900", name: "BAD" } });
    expect(invalid.response.status).toBe(422);
    expect(invalid.body).toMatchObject({ error: { code: "invalid_document" } });
  });

  test("review: history-arrival-second tie, state=all cursor pages, and WAL/secure_delete/schema_version", async () => {
    const context = await setup();
    await json<IngestBody>(context, "/v1/ingest/open-finance", { token: context.ingestToken, body: { data: [ofRow("TIE-1"), ofRow("TIE-2"), ofRow("TIE-3", { transactionDateTime: "2026-12-07T19:12:03.000Z" })] } });
    await ingest(context);
    const tieRows = await json<{ items: UnconfirmedEntry[] }>(context, "/v1/unconfirmed", { token: context.ownerToken });
    const thirdId = tieRows.body.items.find((entry) => entry.external_id === "TIE-3")!.id;
    expect((await json(context, `/v1/unconfirmed/${thirdId}/confirm`, { token: context.ownerToken, body: { e2e_id: e2e() } })).response.status).toBe(200);
    const allIds = new Set<string>();
    let cursor = "";
    do {
      const page = await json<{ items: UnconfirmedEntry[]; next_cursor: string | null }>(context, `/v1/unconfirmed?state=all&limit=2${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, { token: context.ownerToken });
      for (const item of page.body.items) allIds.add(item.id);
      cursor = page.body.next_cursor || "";
    } while (cursor);
    expect(allIds.size).toBe(3);
    expect((await json<{ items: UnconfirmedEntry[] }>(context, "/v1/unconfirmed", { token: context.ownerToken })).body.items).toHaveLength(2);
    expect(context.app.store.db.query("PRAGMA journal_mode").get()).toEqual({ journal_mode: "wal" });
    expect(context.app.store.db.query("PRAGMA secure_delete").get()).toEqual({ secure_delete: 1 });
    expect(context.app.store.db.query("SELECT value FROM meta WHERE key='schema_version'").get()).toEqual({ value: "1" });
  });
});
