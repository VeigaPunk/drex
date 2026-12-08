import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Account, IngestResult, Owner, PixEntry, UnconfirmedEntry } from "../src/types.ts";
import { canonical, e2e, ingest, json, receiptText, request, setup } from "./helpers.ts";

type IngestBody = { results: IngestResult[]; created: number; duplicate: number; merged: number; unconfirmed: number; rejected: number };
type UnconfirmedPage = { items: UnconfirmedEntry[]; next_cursor: string | null };

function row(values: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    transactionId: "BANK-PIX-0001",
    completedAuthorisedPaymentType: "TRANSACAO_EFETIVADA",
    creditDebitType: "DEBITO",
    transactionName: "PIX ENVIADO",
    type: "PIX",
    transactionAmount: { amount: "150.00", currency: "BRL" },
    transactionDateTime: "2026-12-07T18:12:03.000Z",
    codeISPB: "60701190",
    ...values,
  };
}

describe("Open Finance Accounts 2.5.1 and unconfirmed entries", () => {
  test("spec fixture maps every status and unconfirmed stays out of history", async () => {
    const context = await setup();
    const fixture = await Bun.file("test/fixtures/open-finance-accounts-2.5.1.json").json();
    const first = await json<IngestBody>(context, "/v1/ingest/open-finance", { token: context.ingestToken, body: fixture });
    expect(first.body.results.map((result) => result.status)).toEqual(["unconfirmed", "created", "rejected", "rejected", "rejected", "rejected"]);
    expect(first.body.results.map((result) => result.reason)).toEqual([undefined, undefined, "not_pix", "not_settled", "invalid_amount", "unsupported_currency"]);
    expect(first.body).toMatchObject({ created: 1, unconfirmed: 1, rejected: 4 });
    expect(first.body.results[0]!.id).toStartWith("unc_");
    expect(first.body.results[0]!.status).toBe("unconfirmed");
    expect(first.body.results[0]!.e2e_id).toBeUndefined();
    expect(first.body.results[0]!.entry).toBeUndefined();
    const history = await json<{ items: PixEntry[] }>(context, "/v1/pix", { token: context.ownerToken });
    expect(history.body.items).toHaveLength(1);
    expect(history.body.items[0]!.txid).toBeNull();
    expect(history.body.items[0]!.counterparty.ispb).toBe("60746948");
    const pending = await json<UnconfirmedPage>(context, "/v1/unconfirmed", { token: context.ownerToken });
    expect(pending.body.items).toHaveLength(1);
    expect(pending.body.items[0]).toMatchObject({ external_id: "BANK-PIX-0001", confirmed_by: null });
    expect(pending.body.items[0]!.counterparty).toMatchObject({ ispb: "60701190", bank_name: "ITAÚ UNIBANCO S.A." });
    const log = await (await request(context, "/v1/log", { token: context.ownerToken })).text();
    expect(log).not.toContain("BANK-PIX-0001");
    const summary = await json<{ total: { count: number } }>(context, "/v1/summary", { token: context.ownerToken });
    expect(summary.body.total.count).toBe(1);
    const accounts = await json<{ items: Account[] }>(context, "/v1/accounts", { token: context.ownerToken });
    expect(accounts.body.items[0]!.unconfirmed_count).toBe(1);
    const jsonExport = await json<{ unconfirmed: UnconfirmedEntry[] }>(context, "/v1/export?format=json", { token: context.ownerToken });
    expect(jsonExport.body.unconfirmed).toHaveLength(1);
    const sqliteExport = await request(context, "/v1/export?format=sqlite", { token: context.ownerToken });
    const exportPath = join(context.directory, "export.db");
    writeFileSync(exportPath, new Uint8Array(await sqliteExport.arrayBuffer()));
    const database = new Database(exportPath);
    expect(database.query("SELECT COUNT(*) AS count FROM unconfirmed").get()!).toEqual({ count: 1 });
    expect(database.query("SELECT external_id FROM unconfirmed").get()!).toEqual({ external_id: "BANK-PIX-0001" });
    database.close();
    const duplicate = await json<IngestBody>(context, "/v1/ingest/open-finance", { token: context.ingestToken, body: fixture });
    expect(duplicate.body.results[0]!.status).toBe("duplicate");
    expect(duplicate.body.results[0]!.id).toBe(first.body.results[0]!.id!);
    expect(duplicate.body.results[1]!.status).toBe("duplicate");
  });

  test("owner dry run reports confirms without writes, then real call links unconfirmed metadata", async () => {
    const context = await setup();
    const pending = await json<IngestBody>(context, "/v1/ingest/open-finance", {
      token: context.ingestToken,
      body: { data: [row({ transactionDateTime: "2026-12-08T02:30:00.000Z", partieCnpjCpf: undefined })] },
    });
    const id = pending.body.results[0]!.id!;
    const before = (await json<{ items: Account[] }>(context, "/v1/accounts", { token: context.ownerToken })).body.items[0]!.last_ingest_at;
    const dry = await json<IngestBody>(context, `/v1/ingest/receipt?dry_run=1&account_id=${context.account.id}`, { token: context.ownerToken, body: { text: receiptText() } });
    expect(dry.body.results[0]).toMatchObject({ status: "created", confirms: id });
    expect(dry.body.results[0]!.entry).toMatchObject({ counterparty: { ispb: null } });
    expect(dry.body.results[0]!.entry!.ingested_at).toBeUndefined();
    expect((await json<{ items: Account[] }>(context, "/v1/accounts", { token: context.ownerToken })).body.items[0]!.last_ingest_at).toBe(before);
    expect((await json<UnconfirmedPage>(context, "/v1/unconfirmed", { token: context.ownerToken })).body.items[0]!.confirmed_by).toBeNull();
    expect((await json<{ items: PixEntry[] }>(context, "/v1/pix", { token: context.ownerToken })).body.items).toHaveLength(0);
    const real = await json<IngestBody>(context, `/v1/ingest/receipt?account_id=${context.account.id}`, { token: context.ownerToken, body: { text: receiptText() } });
    expect(real.body.results[0]).toMatchObject({ status: "created", confirms: id });
    expect(real.body.results[0]!.entry!.ingested_at).toBeString();
    expect(real.body.results[0]!.entry!.counterparty.ispb).toBeNull();
    const linked = await json<{ entries: PixEntry[] }>(context, `/v1/pix/${e2e()}`, { token: context.ownerToken });
    expect(linked.body.entries[0]!.linked_unconfirmed).toMatchObject({ id, counterparty: { ispb: "60701190" } });
    const confirmed = await json<UnconfirmedPage>(context, "/v1/unconfirmed?state=confirmed", { token: context.ownerToken });
    expect(confirmed.body.items[0]).toMatchObject({ id, confirmed_by: e2e() });
    expect(confirmed.body.items[0]!.confirmed_at).not.toBeNull();
    const duplicateDry = await json<IngestBody>(context, `/v1/ingest/receipt?dry_run=1&account_id=${context.account.id}`, { token: context.ownerToken, body: { text: receiptText() } });
    expect(duplicateDry.body.results[0]!.status).toBe("duplicate");
  });

  test("contradicting counterparty document blocks automatic confirmation", async () => {
    const context = await setup();
    const pending = await json<IngestBody>(context, "/v1/ingest/open-finance", {
      token: context.ingestToken,
      body: { data: [row({ partieCnpjCpf: "12345678909" })] },
    });
    const receipt = await json<IngestBody>(context, "/v1/ingest/receipt", { token: context.ingestToken, body: { text: receiptText() } });
    expect(receipt.body.results[0]!.status).toBe("created");
    expect(receipt.body.results[0]!.confirms).toBeUndefined();
    expect((await json<UnconfirmedPage>(context, "/v1/unconfirmed", { token: context.ownerToken })).body.items[0]!.id).toBe(pending.body.results[0]!.id!);
  });

  test("equally close history candidates leave Open Finance row unconfirmed", async () => {
    const context = await setup();
    await ingest(context, { e2e_id: e2e("a1b2c3d4e5f", "18236120", "202612071800"), occurred_at: "2026-12-07T18:00:00Z" });
    await ingest(context, { e2e_id: e2e("b1b2c3d4e5f", "18236120", "202612071824"), occurred_at: "2026-12-07T18:24:00Z" });
    const pending = await json<IngestBody>(context, "/v1/ingest/open-finance", { token: context.ingestToken, body: { data: [row({ transactionDateTime: "2026-12-07T18:12:00.000Z" })] } });
    expect(pending.body.results[0]!.status).toBe("unconfirmed");
    expect(pending.body.results[0]!.confirmed_by).toBeUndefined();
    expect((await json<UnconfirmedPage>(context, "/v1/unconfirmed", { token: context.ownerToken })).body.items).toHaveLength(1);
  });

  test("manual confirmation works and rejects repeat, re-linked and incompatible ids", async () => {
    const context = await setup();
    await ingest(context, { occurred_at: "2026-12-06T18:12:03Z" });
    const pending = await json<IngestBody>(context, "/v1/ingest/open-finance", { token: context.ingestToken, body: { data: [row()] } });
    const firstId = pending.body.results[0]!.id!;
    expect(pending.body.results[0]!.confirmed_by).toBeUndefined();
    const confirmed = await json<UnconfirmedEntry>(context, `/v1/unconfirmed/${firstId}/confirm`, { token: context.ownerToken, body: { e2e_id: e2e() } });
    expect(confirmed.response.status).toBe(200);
    expect(confirmed.body.confirmed_by).toBe(e2e());
    expect((await json(context, `/v1/unconfirmed/${firstId}/confirm`, { token: context.ownerToken, body: { e2e_id: e2e() } })).response.status).toBe(409);
    const second = await json<IngestBody>(context, "/v1/ingest/open-finance", { token: context.ingestToken, body: { data: [row({ transactionId: "BANK-PIX-0002" })] } });
    expect((await json(context, `/v1/unconfirmed/${second.body.results[0]!.id}/confirm`, { token: context.ownerToken, body: { e2e_id: e2e() } })).response.status).toBe(409);
    const third = await json<IngestBody>(context, "/v1/ingest/open-finance", { token: context.ingestToken, body: { data: [row({ transactionId: "BANK-PIX-0003", transactionAmount: { amount: "99.00", currency: "BRL" } })] } });
    expect((await json(context, `/v1/unconfirmed/${third.body.results[0]!.id}/confirm`, { token: context.ownerToken, body: { e2e_id: e2e() } })).response.status).toBe(409);
  });
});
