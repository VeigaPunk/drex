import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { documentsContradict, holderMatches } from "../src/documents.ts";
import { parseReceipt } from "../src/receipt.ts";
import type { IngestResult, Owner, PixEntry, UnconfirmedEntry } from "../src/types.ts";
import { canonical, createAccount, createOwner, e2e, ingest, json, receiptText, request, setup, startServer } from "./helpers.ts";

type IngestBody = { results: IngestResult[]; created: number; duplicate: number; merged: number; unconfirmed: number; rejected: number };
const owner: Owner = { id: "own_test", document: "12345678909", document_type: "cpf", name: "FULANO DE TAL", created_at: "2026-12-07T00:00:00Z" };

function ofRow(values: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    transactionId: "BANK-ROUND3",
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

function ownerIngest(context: Awaited<ReturnType<typeof setup>>, path: string, body: unknown): Promise<{ response: Response; body: IngestBody }> {
  return json<IngestBody>(context, `${path}${path.includes("?") ? "&" : "?"}account_id=${context.account.id}`, { token: context.ownerToken, body });
}

describe("round three ingest semantics", () => {
  test("A1: millisecond webhook then second and minute receipts merge without time conflicts", async () => {
    const context = await setup();
    const first = await json<IngestBody>(context, new URL(context.webhookUrl).pathname, {
      body: { pix: [{ endToEndId: e2e(), valor: "100.00", horario: "2026-12-07T18:12:03.358Z", infoPagador: "mensagem original", futureField: { retained: true } }] },
    });
    expect(first.body.results[0]!.status).toBe("created");
    const seconds = await json<IngestBody>(context, "/v1/ingest/receipt", { token: context.ingestToken, body: { text: receiptText(e2e(), { amount: "R$ 100,00", direction: "in" }), direction: "in" } });
    expect(seconds.body.results[0]!.status).toBe("merged");
    const minutes = await json<IngestBody>(context, "/v1/ingest/receipt", { token: context.ingestToken, body: { text: receiptText(e2e(), { amount: "R$ 100,00", date: "07/12/2026 15:12", direction: "in" }), direction: "in" } });
    expect(minutes.body.results[0]!.status).toBe("duplicate");
    const detail = await json<{ entries: PixEntry[] }>(context, `/v1/pix/${e2e()}`, { token: context.ownerToken });
    expect(detail.body.entries[0]).toMatchObject({ occurred_at: "2026-12-07T18:12:03.358Z", description: "mensagem original" });
    expect(detail.body.entries[0]!.counterparty.name).toBe("MARIA DA SILVA");
    expect(JSON.stringify(detail.body.entries[0]!.raw)).toContain("futureField");
  });

  test("A2/A4: repair map is exact and CPF mask wildcards include X/x and punctuation", () => {
    const valid = "E0000000020250601215143815376268";
    const lowercase = valid.split("");
    lowercase[10] = "o";
    expect(() => parseReceipt(receiptText(lowercase.join("")), owner, "out")).toThrow();
    const misread = valid.split("");
    misread[1] = "O";
    const withoutOcr = parseReceipt(receiptText(misread.join("")), owner, "out", undefined, false);
    expect(withoutOcr.input!.e2e_id).toBe(misread.join(""));
    expect(withoutOcr.repaired).toBeUndefined();
    const repaired = parseReceipt(receiptText(misread.join("")), owner, "out", undefined, true);
    expect(repaired.input!.e2e_id).toBe(valid);
    expect(repaired.input!.e2e_id.slice(-11)).toBe(valid.slice(-11));
    expect(repaired.repaired).toBe(true);
    const unknown = valid.split("");
    unknown[1] = "O";
    unknown[2] = "9";
    unknown[3] = "9";
    unknown[4] = "9";
    unknown[5] = "9";
    unknown[6] = "9";
    unknown[7] = "9";
    unknown[8] = "9";
    const unknownAgent = parseReceipt(receiptText(unknown.join("")), owner, "out", undefined, true);
    expect(unknownAgent.input!.e2e_id).toBe(unknown.join(""));
    expect(unknownAgent.repaired).toBeUndefined();
    for (const mask of ["XXX.456.789-XX", "xxx.456.789-xx", "***.456.789-**", "•••.456.789-••"]) {
      expect(holderMatches("12345678909", mask), mask).toBe(true);
      expect(documentsContradict(mask, "12345678909"), mask).toBe(false);
    }
    expect(holderMatches("ABCD2970000110", "**.**2.970/0001-**")).toBe(true);
    expect(documentsContradict("**.**2.970/0001-**", "ABCD2970000110")).toBe(false);
    expect(holderMatches("12345678909", "***.305.700-**11")).toBe(false);
    expect(documentsContradict("***.305.700-**11", "12345678909")).toBe(false);
  });

  test("Addendum: thirteen-position Itaú mask is not comparable and is not a holder mismatch", async () => {
    const context = await setup();
    const result = await json<IngestBody>(context, "/v1/ingest/receipt", { token: context.ingestToken, body: { text: receiptText(e2e(), { payerDocument: "***.305.700-**11" }) } });
    expect(result.body.results[0]!.status).toBe("created");
  });

  test("A3/A7: confirmation is only a link, unlink works, and SQLite exports open and confirmed rows", async () => {
    const context = await setup();
    const pending = await ownerIngest(context, "/v1/ingest/open-finance", { data: [ofRow(), ofRow({ transactionId: "OPEN-SECOND", transactionDateTime: "2026-12-07T19:12:03.000Z" })] });
    expect(pending.body.results).toHaveLength(2);
    const id = pending.body.results[0]!.id!;
    await ownerIngest(context, "/v1/ingest/pix", canonical());
    const linked = await json<{ entries: PixEntry[] }>(context, `/v1/pix/${e2e()}`, { token: context.ownerToken });
    expect(linked.body.entries[0]!.linked_unconfirmed).toMatchObject({ id, confirmed_by: e2e() });
    const opened = await json<UnconfirmedEntry>(context, `/v1/unconfirmed/${id}/confirm`, { token: context.ownerToken, method: "DELETE" });
    expect(opened.body).toMatchObject({ id, confirmed_by: null, confirmed_at: null });
    expect((await json(context, `/v1/unconfirmed/${id}/confirm`, { token: context.ownerToken, method: "DELETE" })).response.status).toBe(409);
    expect((await json<UnconfirmedEntry>(context, `/v1/unconfirmed/${id}/confirm`, { token: context.ownerToken, body: { e2e_id: e2e() } })).body.confirmed_by).toBe(e2e());
    const jsonExport = await json<{ unconfirmed: UnconfirmedEntry[] }>(context, "/v1/export?format=json", { token: context.ownerToken });
    expect(jsonExport.body.unconfirmed.map((entry) => entry.external_id)).toEqual(["OPEN-SECOND"]);
    const exported = await request(context, "/v1/export?format=sqlite&include_raw=1", { token: context.ownerToken });
    const path = join(context.directory, "linked-export.db");
    writeFileSync(path, new Uint8Array(await exported.arrayBuffer()));
    const database = new Database(path);
    expect(database.query("SELECT COUNT(*) AS count FROM unconfirmed").get()!).toEqual({ count: 2 });
    expect(database.query("SELECT external_id,confirmed_by FROM unconfirmed WHERE id=?").get(id)!).toEqual({ external_id: "BANK-ROUND3", confirmed_by: e2e() });
    database.close();
  });

  test("A8: owner can delete and replace one entry; linked unconfirmed opens and other scopes get 403", async () => {
    const context = await setup();
    const pending = await ownerIngest(context, "/v1/ingest/open-finance", { data: [ofRow()] });
    const id = pending.body.results[0]!.id!;
    await ownerIngest(context, "/v1/ingest/pix", canonical());
    const read = await json<{ token: string }>(context, "/v1/tokens", { token: context.ownerToken, body: { scope: "read", label: "reader" } });
    expect((await request(context, `/v1/pix/${e2e()}?account_id=${context.account.id}`, { token: read.body.token, method: "DELETE" })).status).toBe(403);
    expect((await request(context, `/v1/pix/${e2e()}?account_id=${context.account.id}`, { token: context.ingestToken, method: "DELETE" })).status).toBe(403);
    expect((await request(context, `/v1/pix/${e2e()}?account_id=${context.account.id}`, { token: context.ownerToken, method: "DELETE" })).status).toBe(204);
    expect((await json<{ items: UnconfirmedEntry[] }>(context, "/v1/unconfirmed", { token: context.ownerToken })).body).toMatchObject({ items: [{ id, confirmed_by: null }] });
    expect((await ingest(context, { amount_cents: 20000 })).body.results[0]!.status).toBe("created");
    expect((await request(context, `/v1/pix/${e2e()}?account_id=${context.account.id}`, { token: context.ownerToken, method: "DELETE" })).status).toBe(204);
    expect((await request(context, `/v1/pix/${e2e()}?account_id=${context.account.id}`, { token: context.ownerToken, method: "DELETE" })).status).toBe(404);
  });

  test("A9: ingest responses never leak stored fields or links and dry_run is forbidden", async () => {
    const context = await setup();
    await ownerIngest(context, "/v1/ingest/pix", canonical({ counterparty: { name: "SECRET_STORED_NAME" }, description: "SECRET_DESCRIPTION" }));
    const duplicate = await json<IngestBody>(context, "/v1/ingest/receipt", { token: context.ingestToken, body: { text: receiptText() } });
    expect(duplicate.body.results[0]!.status).toBe("merged");
    expect(duplicate.body.results[0]!.entry).toMatchObject({ description: null, counterparty: { name: "MARIA DA SILVA" } });
    expect(JSON.stringify(duplicate.body)).not.toContain("SECRET_STORED_NAME");
    expect(JSON.stringify(duplicate.body)).not.toContain("SECRET_DESCRIPTION");
    const conflict = await json<IngestBody>(context, "/v1/ingest/receipt", { token: context.ingestToken, body: { text: receiptText(e2e(), { amount: "R$ 200,00" }) } });
    expect(conflict.body.results[0]).toMatchObject({ status: "rejected", reason: "conflict" });
    expect(conflict.body.results[0]!.entry).toMatchObject({ amount_cents: 20000, description: null });
    expect(JSON.stringify(conflict.body)).not.toContain("SECRET_STORED_NAME");
    expect((await json(context, "/v1/ingest/receipt?dry_run=1", { token: context.ingestToken, body: { text: receiptText() } })).response.status).toBe(403);
    const forged = await json<IngestBody>(context, "/v1/ingest/open-finance", { token: context.ingestToken, body: { data: [ofRow()] } });
    expect(forged.body.results[0]!.status).toBe("unconfirmed");
    expect(forged.body.results[0]!.e2e_id).toBeUndefined();
    expect(forged.body.results[0]!.confirmed_by).toBeUndefined();
    expect(forged.body.results[0]!.confirms).toBeUndefined();
  });

  test("A10/E: malformed items are isolated and canonical value errors keep specific reasons", async () => {
    const context = await setup();
    const response = await ownerIngest(context, "/v1/ingest/pix", {
      items: [
        canonical(), { e2e_id: e2e("a1b2c3d4e5f"), surprise: true },
        { e2e_id: e2e("b1b2c3d4e5f"), amount_cents: 100, occurred_at: "2026-12-07T18:12:03Z" },
        canonical({ e2e_id: e2e("c1b2c3d4e5f"), kind: "other" }),
        canonical({ e2e_id: e2e("d1b2c3d4e5f"), amount_cents: "15000" }),
        canonical({ e2e_id: e2e("e1b2c3d4e5f"), occurred_at: null }),
      ],
    });
    expect(response.response.status).toBe(200);
    expect(response.body.results[0]!.status).toBe("created");
    expect(response.body.results.slice(1).every((item) => item.reason === "invalid_item" && item.message)).toBe(true);
    for (const amount of [0, -1, 150.5]) {
      expect((await ingest(context, { e2e_id: e2e(`f${String(amount).replace(/\D/g, "0").padStart(10, "0")}`), amount_cents: amount })).body.results[0]!.reason).toBe("invalid_amount");
    }
    expect((await ingest(context, { e2e_id: e2e("g1b2c3d4e5f"), occurred_at: "not-a-date" })).body.results[0]!.reason).toBe("invalid_timestamp");
    expect((await ingest(context, { e2e_id: e2e("h1b2c3d4e5f", "18236120", "202612071812", "D"), kind: "pix" })).body.results[0]!.reason).toBe("invalid_e2e_id");
    expect((await ingest(context, { e2e_id: e2e("i1b2c3d4e5f", "18236120", "202612071812", "D"), refund_of: e2e("j1b2c3d4e5f", "18236120", "202612071812", "D") })).body.results[0]!.reason).toBe("invalid_e2e_id");
    const malformedOf = await json<IngestBody>(context, "/v1/ingest/open-finance", { token: context.ingestToken, body: { data: [{ transactionId: "MISSING-DIRECTION", type: "PIX", completedAuthorisedPaymentType: "TRANSACAO_EFETIVADA" }] } });
    expect(malformedOf.body.results[0]).toMatchObject({ reason: "invalid_item", message: expect.any(String) });
    const extended = await json<IngestBody>(context, "/v1/ingest/open-finance", { token: context.ingestToken, body: { data: [ofRow({ transactionId: "EXT-1", futureField: 42 })] } });
    expect(extended.body.results[0]!.status).toBe("unconfirmed");
    const extendedRaw = context.app.store.db.query("SELECT raw FROM unconfirmed WHERE external_id='EXT-1'").get() as { raw: string };
    expect(extendedRaw.raw).toContain("futureField");
  });

  test("A10: all adapters cap at 1000 and refund falls back to solicitation time", async () => {
    const context = await setup();
    const items = Array.from({ length: 1000 }, (_, index) => canonical({ e2e_id: e2e(`n${String(index).padStart(10, "0")}`) }));
    const accepted = await json<IngestBody>(context, "/v1/ingest/pix", { token: context.ingestToken, body: { items } });
    expect(accepted.body.created).toBe(1000);
    const tooMany = await json(context, "/v1/ingest/pix", { token: context.ingestToken, body: { items: [...items, canonical({ e2e_id: e2e("z1b2c3d4e5f") })] } });
    expect(tooMany.response.status).toBe(400);
    expect((await json(context, "/v1/ingest/open-finance", { token: context.ingestToken, body: { data: Array.from({ length: 1001 }, () => ofRow()) } })).response.status).toBe(400);
    expect((await json(context, new URL(context.webhookUrl).pathname, { body: { pix: Array.from({ length: 1001 }, () => ({})) } })).response.status).toBe(400);
    const refundId = e2e("r1b2c3d4e5f", "18236120", "202612071812", "D");
    const refund = await json<IngestBody>(context, new URL(context.webhookUrl).pathname, {
      body: { pix: [{ endToEndId: e2e("s1b2c3d4e5f"), valor: "100.00", horario: "2026-12-07T18:12:03Z", devolucoes: [{ id: "r", rtrId: refundId, valor: "10.00", status: "DEVOLVIDO", horario: { solicitacao: "2026-12-07T18:20:00Z" } }] }] },
    });
    expect(refund.body.results[1]!.status).toBe("created");
    const detail = await json<{ entries: PixEntry[] }>(context, `/v1/pix/${refundId}`, { token: context.ownerToken });
    expect(detail.body.entries[0]!.occurred_at).toBe("2026-12-07T18:20:00Z");
  });

  test("A11/E: read-token administration, missing-row rotation, ISPB and account rules", async () => {
    const context = await setup();
    const read = await json<{ id: string; token: string }>(context, "/v1/tokens", { token: context.ownerToken, body: { scope: "read", label: "reader" } });
    const tokens = await json<{ items: Record<string, unknown>[]; token?: string }>(context, "/v1/tokens", { token: context.ownerToken });
    expect(tokens.body.items.map((item) => item.scope)).toEqual(["read"]);
    expect(JSON.stringify(tokens.body)).not.toContain("drx_owner_");
    expect(JSON.stringify(tokens.body)).not.toContain("drx_ingest_");
    expect(JSON.stringify(tokens.body)).not.toContain("drx_read_");
    const ownerTokenId = (context.app.store.db.query("SELECT id FROM tokens WHERE scope='owner'").get() as { id: string }).id;
    const ingestTokenId = (context.app.store.db.query("SELECT id FROM tokens WHERE scope='ingest'").get() as { id: string }).id;
    expect((await request(context, `/v1/tokens/${ownerTokenId}`, { token: context.ownerToken, method: "DELETE" })).status).toBe(404);
    expect((await request(context, `/v1/tokens/${ingestTokenId}`, { token: context.ownerToken, method: "DELETE" })).status).toBe(404);
    context.app.store.db.run("DELETE FROM tokens WHERE scope='ingest'");
    const rotated = await json<{ ingest_token: string }>(context, `/v1/accounts/${context.account.id}/rotate-token`, { token: context.ownerToken, body: {} });
    expect(rotated.response.status).toBe(200);
    context.ingestToken = rotated.body.ingest_token;
    expect((await ingest(context)).response.status).toBe(200);
    expect((await json(context, "/v1/accounts", { token: context.ownerToken, body: { ispb: "123", holder_document: "12345678909" } })).response.status).toBe(400);
    expect((await json(context, "/v1/accounts", { token: context.ownerToken, body: { ispb: "18236120", branch: "0001", number: "1234567-8", holder_document: "12345678909" } })).response.status).toBe(409);
    expect((await json(context, "/v1/owners", { body: { document: "12345678900", name: "BAD" } })).response.status).toBe(422);
    expect((await json(context, "/v1/owners", { body: { document: "12345678909", name: "DUP" } })).response.status).toBe(409);
    const company = await createOwner(context, "12345678000195", "EMPRESA");
    const branch = await createAccount(context, company.token, { holder_document: "12345678000276" });
    expect(branch.account.holder_document).toBe("12345678000276");
    expect((await json(context, "/v1/accounts", { token: company.token, body: { ispb: "60701190", holder_document: "11222333000181" } })).response.status).toBe(422);
  });

  test("E: receipt owner-side mismatch is rejected with the parsed candidate", async () => {
    const context = await setup();
    const result = await json<IngestBody>(context, "/v1/ingest/receipt", { token: context.ingestToken, body: { text: receiptText(e2e(), { payerDocument: "***.111.111-**" }) } });
    expect(result.body.results[0]).toMatchObject({ status: "rejected", reason: "holder_mismatch" });
    expect(result.body.results[0]!.entry!.e2e_id).toBe(e2e());
  });
});
