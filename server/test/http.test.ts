import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Account, IngestResult, Owner, PixEntry, UnconfirmedEntry } from "../src/types.ts";
import { canonical, createAccount, createOwner, e2e, ingest, json, receiptText, request, setup, startServer } from "./helpers.ts";

type IngestBody = { results: IngestResult[]; created: number; duplicate: number; merged: number; unconfirmed: number; rejected: number };
type PixPage = { items: PixEntry[]; next_cursor: string | null };
type AccountWithToken = { account: Account; ingest_token: string; webhook_url: string };

describe("HTTP ingest and reads", () => {
  test("own-account transfer is two entries sharing one id", async () => {
    const context = await setup();
    const other = await createAccount(context, context.ownerToken, { ispb: "60701190", label: "Itaú pessoal", number: "999999-9" });
    const first = await ingest(context, { direction: "out" });
    const second = await json<IngestBody>(context, "/v1/ingest/pix", { token: other.ingest_token, body: canonical({ direction: "in" }) });
    expect(first.body.results[0]!.status).toBe("created");
    expect(second.body.results[0]!.status).toBe("created");
    const { response, body } = await json<{ entries: PixEntry[] }>(context, `/v1/pix/${e2e()}`, { token: context.ownerToken });
    expect(response.status).toBe(200);
    expect(body.entries).toHaveLength(2);
    expect(new Set(body.entries.map((entry) => entry.direction))).toEqual(new Set(["in", "out"]));
    expect(new Set(body.entries.map((entry) => entry.account_id))).toEqual(new Set([context.account.id, other.account.id]));
  });

  test("duplicate, merged and conflict preserve immutable fields", async () => {
    const context = await setup();
    expect((await ingest(context)).body.results[0]!.status).toBe("created");
    expect((await ingest(context)).body.results[0]!.status).toBe("duplicate");
    const merged = await ingest(context, { description: "almoço", counterparty: { name: "MARIA DA SILVA" } });
    expect(merged.body.results[0]!.status).toBe("merged");
    const conflict = await ingest(context, { amount_cents: 15001 });
    expect(conflict.body.results[0]).toMatchObject({ status: "rejected", reason: "conflict" });
    const { body } = await json<{ entries: PixEntry[] }>(context, `/v1/pix/${e2e()}`, { token: context.ownerToken });
    expect(body.entries[0]).toMatchObject({ amount_cents: 15000, description: "almoço" });
    expect(body.entries[0]!.counterparty.name).toBe("MARIA DA SILVA");
  });

  test("holder mismatch covers CPF, CNPJ root and masked documents; alphanumeric CNPJ works", async () => {
    const context = await setup();
    const cpf = await json(context, "/v1/accounts", { token: context.ownerToken, body: { ispb: "60701190", holder_document: "52998224725" } });
    expect(cpf.response.status).toBe(422);
    expect(cpf.body).toMatchObject({ error: { code: "holder_mismatch" } });
    const company = await createOwner(context, "12345678000195", "EMPRESA LTDA");
    const cnpj = await json(context, "/v1/accounts", { token: company.token, body: { ispb: "60701190", holder_document: "11222333000181" } });
    expect(cnpj.response.status).toBe(422);
    expect(cnpj.body).toMatchObject({ error: { code: "holder_mismatch" } });
    const masked = await ingest(context, { holder_document: "***.111.111-**" });
    expect(masked.body.results[0]).toMatchObject({ status: "rejected", reason: "holder_mismatch" });
    const alphanumeric = await json<{ owner: Owner; token: string }>(context, "/v1/owners", { body: { document: "12ABC34501DE35", name: "ALFA CNPJ" } });
    expect(alphanumeric.response.status).toBe(201);
    expect(alphanumeric.body.owner).toMatchObject({ document: "12ABC34501DE35", document_type: "cnpj" });
  });

  test("E2E agent letters, embedded dates, kind and refund_of are validated", async () => {
    const context = await setup();
    const alphaAgent = e2e("a1b2c3d4e5f", "12ABC345");
    expect((await ingest(context, { e2e_id: alphaAgent })).body.results[0]!.status).toBe("created");
    const badMonth = e2e("b1b2c3d4e5f", "18236120", "202613071812");
    expect((await ingest(context, { e2e_id: badMonth })).body.results[0]).toMatchObject({ status: "rejected", reason: "invalid_e2e_id" });
    expect((await ingest(context, { e2e_id: e2e("c1b2c3d4e5f"), kind: "refund" })).body.results[0]).toMatchObject({ status: "rejected", reason: "invalid_e2e_id" });
    const refundId = e2e("r1b2c3d4e5f", "18236120", "202612071812", "D");
    const refund = await ingest(context, { e2e_id: refundId, refund_of: e2e("s1b2c3d4e5f") });
    expect(refund.body.results[0]!.status).toBe("created");
    const { body } = await json<{ entries: PixEntry[] }>(context, `/v1/pix/${refundId}`, { token: context.ownerToken });
    expect(body.entries[0]).toMatchObject({ kind: "refund", e2e_id: refundId });
    expect((await ingest(context, { e2e_id: e2e("d1b2c3d4e5f"), refund_of: e2e("s2b2c3d4e5f") })).body.results[0]).toMatchObject({ status: "rejected", reason: "invalid_e2e_id" });
  });

  test("BCB callback skips unsettled refunds, is idempotent, and a receipt merges counterparty", async () => {
    const context = await setup();
    const payload = await Bun.file("test/fixtures/bcb-webhook-2.10.0.json").json();
    const hookPath = new URL(context.webhookUrl).pathname;
    const first = await json<IngestBody>(context, hookPath, { body: payload });
    expect(first.body.results.map((result) => result.status)).toEqual(["created", "created"]);
    expect(first.body.results[1]).toMatchObject({ e2e_id: e2e("r1b2c3d4e5f", "18236120", "202612071812", "D"), status: "created" });
    const second = await json<IngestBody>(context, hookPath, { body: payload });
    expect(second.body.results.map((result) => result.status)).toEqual(["duplicate", "duplicate"]);
    let detail = await json<{ entries: PixEntry[] }>(context, `/v1/pix/${e2e()}`, { token: context.ownerToken });
    expect(detail.body.entries[0]!.counterparty).toEqual({ name: null, document: null, ispb: null, bank_name: null, key: null });
    const receipt = await json<IngestBody>(context, "/v1/ingest/receipt", {
      token: context.ingestToken,
      body: { text: receiptText(e2e(), { amount: "R$ 100,00", direction: "in" }), direction: "in" },
    });
    expect(receipt.body.results[0]!.status).toBe("merged");
    detail = await json<{ entries: PixEntry[] }>(context, `/v1/pix/${e2e()}`, { token: context.ownerToken });
    expect(detail.body.entries[0]!.counterparty.name).toBe("MARIA DA SILVA");
  });

  test("read and ingest scopes, cross-account isolation, rotation and disconnection", async () => {
    const context = await setup();
    const read = await json<{ token: string }>(context, "/v1/tokens", { token: context.ownerToken, body: { scope: "read", label: "agent" } });
    expect((await json(context, "/v1/pix", { token: read.body.token })).response.status).toBe(200);
    expect((await json(context, "/v1/accounts", { token: read.body.token, body: { ispb: "60701190", holder_document: "12345678909" } })).response.status).toBe(403);
    const other = await createAccount(context, context.ownerToken, { ispb: "60701190", number: "999999-9" });
    expect((await json(context, `/v1/ingest/pix?account_id=${other.account.id}`, { token: context.ingestToken, body: canonical() })).response.status).toBe(403);
    const rotated = await json<{ ingest_token: string }>(context, `/v1/accounts/${context.account.id}/rotate-token`, { token: context.ownerToken, method: "POST", body: {} });
    expect((await ingest(context)).response.status).toBe(401);
    context.ingestToken = rotated.body.ingest_token;
    expect((await ingest(context)).response.status).toBe(200);
    expect((await request(context, `/v1/accounts/${context.account.id}`, { token: context.ownerToken, method: "DELETE" })).status).toBe(204);
    expect((await ingest(context)).response.status).toBe(401);
    const history = await json<PixPage>(context, "/v1/pix", { token: context.ownerToken });
    expect(history.body.items).toHaveLength(1);
  });

  test("re-posting a disconnected account reconnects it with history and a fresh token", async () => {
    const context = await setup();
    expect((await ingest(context)).response.status).toBe(200);
    const oldToken = context.ingestToken;
    const body = { ispb: "18236120", branch: "0001", number: "1234567-8", holder_document: "12345678909" };

    // Still connected: the duplicate is refused.
    expect((await json(context, "/v1/accounts", { token: context.ownerToken, body })).response.status).toBe(409);
    expect((await request(context, `/v1/accounts/${context.account.id}`, { token: context.ownerToken, method: "DELETE" })).status).toBe(204);
    expect((await ingest(context)).response.status).toBe(401);

    const { response, body: reconnected } = await json<AccountWithToken>(context, "/v1/accounts", {
      token: context.ownerToken,
      body: { ...body, label: "Reconnected", connector: "receipt" },
    });
    expect(response.status).toBe(201);
    expect(reconnected.account.id).toBe(context.account.id);
    expect(reconnected.account.disconnected_at).toBeNull();
    expect(reconnected.account.label).toBe("Reconnected");
    expect(reconnected.account.connector).toBe("receipt");
    expect(reconnected.ingest_token).not.toBe(oldToken);
    expect(reconnected.webhook_url).toContain(reconnected.ingest_token);

    expect((await ingest(context)).response.status).toBe(401);
    context.ingestToken = reconnected.ingest_token;
    expect((await ingest(context, { e2e_id: e2e("z1b2c3d4e5f") })).response.status).toBe(200);
    const history = await json<PixPage>(context, "/v1/pix", { token: context.ownerToken });
    expect(history.body.items).toHaveLength(2);
    const accounts = await json<{ items: Account[] }>(context, "/v1/accounts", { token: context.ownerToken });
    expect(accounts.body.items).toHaveLength(1);

    expect((await json(context, "/v1/accounts", { token: context.ownerToken, body })).response.status).toBe(409);

    // After an erasing disconnect, the identity attaches as a new account with no old history.
    expect((await request(context, `/v1/accounts/${context.account.id}?purge=1`, { token: context.ownerToken, method: "DELETE" })).status).toBe(204);
    const fresh = await json<AccountWithToken>(context, "/v1/accounts", { token: context.ownerToken, body });
    expect(fresh.response.status).toBe(201);
    expect(fresh.body.account.id).not.toBe(context.account.id);
    const empty = await json<PixPage>(context, "/v1/pix", { token: context.ownerToken });
    expect(empty.body.items).toHaveLength(0);
  });

  test("suffix lookup reports ambiguity and cursor pages every equal-time row once", async () => {
    const context = await setup();
    const one = e2e("abcdeXYZ123");
    const two = e2e("fghijXYZ123");
    await ingest(context, { e2e_id: one });
    await ingest(context, { e2e_id: two });
    const ambiguous = await json(context, "/v1/pix/XYZ123", { token: context.ownerToken });
    expect(ambiguous.response.status).toBe(409);
    expect(ambiguous.body).toMatchObject({ error: { code: "ambiguous_id", details: { candidates: [one, two] } } });
    for (let index = 0; index < 7; index++) {
      await ingest(context, { e2e_id: e2e(`p${String(index).padStart(10, "0")}`), occurred_at: "2026-12-08T02:30:00Z" });
    }
    const seen = new Set<string>();
    let cursor = "";
    do {
      const page = await json<PixPage>(context, `/v1/pix?limit=2${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, { token: context.ownerToken });
      expect(page.response.status).toBe(200);
      for (const entry of page.body.items) {
        expect(seen.has(entry.e2e_id)).toBe(false);
        seen.add(entry.e2e_id);
      }
      cursor = page.body.next_cursor || "";
    } while (cursor);
    expect(seen.size).toBe(9);
    const civil = await json<PixPage>(context, "/v1/pix?from=2026-12-07&to=2026-12-07", { token: context.ownerToken });
    expect(civil.body.items).toHaveLength(9);
    const nextDay = await json<PixPage>(context, "/v1/pix?from=2026-12-08&to=2026-12-08", { token: context.ownerToken });
    expect(nextDay.body.items).toHaveLength(0);
  });

  test("unknown fields are rejected and sqlite export is isolated with no tokens or temp files", async () => {
    const context = await setup();
    await ingest(context, { counterparty: { name: "MARIA DA SILVA" } });
    const unknownItem = await ingest(context, { surprise: true });
    expect(unknownItem.response.status).toBe(200);
    expect(unknownItem.body.results[0]).toMatchObject({ status: "rejected", reason: "invalid_item" });
    expect((await json(context, "/v1/pix?surprise=1", { token: context.ownerToken })).response.status).toBe(400);
    const otherOwner = await createOwner(context, "52998224725", "OUTRA PESSOA");
    const otherAccount: AccountWithToken = await createAccount(context, otherOwner.token, { holder_document: "52998224725", number: "888888-8" });
    await json(context, "/v1/ingest/pix", { token: otherAccount.ingest_token, body: canonical({ e2e_id: e2e("z1b2c3d4e5f") }) });
    const exported = await request(context, "/v1/export?format=sqlite", { token: context.ownerToken });
    expect(exported.status).toBe(200);
    const exportPath = join(context.directory, "export.db");
    writeFileSync(exportPath, new Uint8Array(await exported.arrayBuffer()));
    const database = new Database(exportPath);
    expect(database.query("SELECT COUNT(*) AS count FROM owners").get()!).toEqual({ count: 1 });
    expect(database.query("SELECT document FROM owners").get()!).toEqual({ document: "12345678909" });
    expect(database.query("SELECT COUNT(*) AS count FROM pix").get()!).toEqual({ count: 1 });
    expect(database.query("SELECT name FROM sqlite_master WHERE type='table' AND name='tokens'").get()).toBeNull();
    expect(database.query("SELECT name FROM sqlite_master WHERE type='table' AND name='unconfirmed'").get()).not.toBeNull();
    database.close();
    expect(readdirSync(context.directory).some((name) => name.startsWith(".drex-export-"))).toBe(false);
  });

  test("medium and oneline logs match contract examples byte for byte", async () => {
    const context = await setup();
    await ingest(context, {
      counterparty: { name: "MARIA DA SILVA", document: "***.123.456-**", ispb: "60701190", bank_name: "ITAÚ UNIBANCO S.A.", key: null },
      description: "almoço",
    });
    const medium = await (await request(context, "/v1/log?format=medium", { token: context.ownerToken })).text();
    expect(medium).toBe(`pix E18236120202612071812s0a1b2c3d4e (out)\nAccount: Nubank pessoal · NU PAGAMENTOS - IP 0001/1234567-8\nTo:      MARIA DA SILVA <***.123.456-**> · ITAÚ UNIBANCO S.A.\nDate:    2026-12-07 15:12:03 -03:00\n\n    R$ 150,00  almoço\n`);
    const oneline = await (await request(context, "/v1/log?format=oneline", { token: context.ownerToken })).text();
    expect(oneline).toBe("1b2c3d4e 2026-12-07 15:12 - R$ 150,00 MARIA DA SILVA [Nubank pessoal]\n");
    const search = await json<PixPage>(context, "/v1/pix?q=ALMOCO", { token: context.ownerToken });
    expect(search.body.items.map((entry) => entry.e2e_id)).toEqual([e2e()]);
  });
});
