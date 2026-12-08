import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { parseReceipt } from "../src/receipt.ts";
import type { Account, IngestResult, Owner, PixEntry } from "../src/types.ts";
import { e2e, json, receiptText, setup } from "./helpers.ts";

const owner: Owner = { id: "own_test", document: "12345678909", document_type: "cpf", name: "FULANO DE TAL", created_at: "2026-12-07T00:00:00Z" };
type IngestBody = { results: IngestResult[]; created: number; duplicate: number; merged: number; unconfirmed: number; rejected: number };

describe("receipt layouts, OCR and text media handling", () => {
  test("all complete researched layouts parse; the truncated Santander fragment is explicitly rejected", async () => {
    const files = readdirSync("test/fixtures/receipts").filter((file) => /^\d\d-.*\.txt$/.test(file)).sort();
    expect(files).toHaveLength(26);
    const successful: string[] = [];
    for (const file of files) {
      const text = await Bun.file(`test/fixtures/receipts/${file}`).text();
      if (file.startsWith("16-santander-antigo-incompleto")) {
        expect(() => parseReceipt(text, owner, "out")).toThrow("Could not find a valid Pix id, amount and date");
        continue;
      }
      const item = parseReceipt(text, owner, "out");
      expect(item.input, file).toBeDefined();
      expect(item.input!.e2e_id).toHaveLength(32);
      expect(item.input!.amount_cents).toBeGreaterThan(0);
      expect(item.input!.occurred_at).toEndWith("Z");
      successful.push(file);
    }
    expect(successful).toHaveLength(25);
    const inter = parseReceipt(await Bun.file("test/fixtures/receipts/17-inter.txt").text(), owner, "out");
    expect(inter.input!.occurred_at).toBe("2025-06-03T22:51:00Z");
    const picpay = parseReceipt(await Bun.file("test/fixtures/receipts/20-picpay.txt").text(), owner, "out");
    expect(picpay.input!.e2e_id).toBe("E2289643120241114225532063784849");
    const itau = parseReceipt(await Bun.file("test/fixtures/receipts/03-itau-empresas.txt").text(), owner, "out");
    expect(itau.input!.occurred_at).toBe("2025-07-04T15:12:31Z");
  });

  test("Nubank Identificador is txid and refund receipts require explicit direction", async () => {
    const nubank = parseReceipt(await Bun.file("test/fixtures/receipts/01-nubank.txt").text(), owner);
    expect(nubank.input).toMatchObject({ direction: "out", txid: "IdentificadorPixAqui", e2e_id: "E18236120202108092005z8y5x1w7v0u" });
    const refundText = await Bun.file("test/fixtures/receipts/26-refund.txt").text();
    const refundOwner = { ...owner, document: "85170926430" };
    expect(() => parseReceipt(refundText, refundOwner)).toThrow("needs an explicit direction");
    const refund = parseReceipt(refundText, refundOwner, "out");
    expect(refund.input).toMatchObject({ direction: "out", kind: "refund", e2e_id: e2e("i8y5x1w7v0u", "18236120", "202612071812", "D"), refund_of: e2e("h3z8y5x1w7v"), holder_document: "***.709.264-**" });

    const refundWithoutOriginal = refundText.split("\n").filter((line) => !line.startsWith("ID da transação original")).join("\n");
    expect(() => parseReceipt(refundWithoutOriginal, refundOwner)).toThrow("needs an explicit direction");
    const directedRefund = parseReceipt(refundWithoutOriginal, refundOwner, "out");
    expect(directedRefund.input).toMatchObject({ direction: "out", kind: "refund", refund_of: null });

    const ambiguous = `${receiptText()}ID da devolução: ${e2e("r1b2c3d4e5f", "18236120", "202612071812", "D")}\n`;
    expect(() => parseReceipt(ambiguous, owner, "out")).toThrow("which Pix id the amount and date describe");
  });

  test("integer BRL amounts keep thousands, bare decimals are not reais, and EEID may be glued", () => {
    const amount = parseReceipt(receiptText(e2e(), { amount: "R$ 1.200" }), owner);
    expect(amount.input!.amount_cents).toBe(120000);
    expect(() => parseReceipt(receiptText(e2e(), { amount: "1.200" }), owner)).toThrow("Could not find a valid Pix id, amount and date");
    const glued = receiptText().replace(`ID da transação: ${e2e()}`, `EEID${e2e()}`);
    expect(parseReceipt(glued, owner).input!.e2e_id).toBe(e2e());
  });

  test("stray characters before a label are stripped only in OCR mode", () => {
    const text = receiptText().replace("Nome: FULANO DE TAL", "Nome: OUTRO TITULAR").replace("CPF: ***.456.789-**", "AS CPF:***.456.789-**");
    expect(() => parseReceipt(text, owner)).toThrow("does not show which side is the owner");
    expect(parseReceipt(text, owner, undefined, { text }, true).input).toMatchObject({ direction: "out", holder_document: "***.456.789-**" });
  });

  test("dry run returns an entry without side effects, real call creates, next dry run duplicates", async () => {
    const context = await setup();
    const dry = await json<IngestBody>(context, `/v1/ingest/receipt?dry_run=1&account_id=${context.account.id}`, { token: context.ownerToken, body: { text: receiptText() } });
    expect(dry.body.results[0]).toMatchObject({ status: "created", e2e_id: e2e() });
    expect(dry.body.results[0]!.entry).toBeDefined();
    expect(dry.body.results[0]!.entry!.ingested_at).toBeUndefined();
    expect((await json<{ items: PixEntry[] }>(context, "/v1/pix", { token: context.ownerToken })).body.items).toHaveLength(0);
    expect((await json<{ items: Account[] }>(context, "/v1/accounts", { token: context.ownerToken })).body.items[0]!.last_ingest_at).toBeNull();
    const real = await json<IngestBody>(context, `/v1/ingest/receipt?account_id=${context.account.id}`, { token: context.ownerToken, body: { text: receiptText() } });
    expect(real.body.results[0]).toMatchObject({ status: "created", entry: { source: "receipt", e2e_id: e2e() } });
    expect(real.body.results[0]!.entry!.ingested_at).toBeString();
    expect((await json<{ items: Account[] }>(context, "/v1/accounts", { token: context.ownerToken })).body.items[0]!.last_ingest_at).not.toBeNull();
    const duplicate = await json<IngestBody>(context, `/v1/ingest/receipt?dry_run=1&account_id=${context.account.id}`, { token: context.ownerToken, body: { text: receiptText() } });
    expect(duplicate.body.results[0]!.status).toBe("duplicate");
    expect(duplicate.body.results[0]!.entry!.ingested_at).toBeUndefined();
  });

  test("OCR repair is narrow, marked, and stores receipt_ocr", async () => {
    const context = await setup(undefined, "12385346192");
    const valid = "E0000000020250601215171680129596";
    const chars = valid.split("");
    chars[1] = "O";
    chars[10] = "O";
    const misread = chars.join("");
    const text = (await Bun.file("test/fixtures/receipts/11-bb-app.txt").text()).replace(valid, misread);
    const result = await json<IngestBody>(context, "/v1/ingest/receipt", { token: context.ingestToken, body: { text, direction: "out", ocr: true } });
    expect(result.body.results[0]).toMatchObject({ status: "created", repaired: true, entry: { e2e_id: valid, source: "receipt_ocr" } });
    const detail = await json<{ entries: PixEntry[] }>(context, `/v1/pix/${valid}`, { token: context.ownerToken });
    expect(detail.body.entries[0]!.source).toBe("receipt_ocr");
  });

  test("PDF is 415, text/plain and JSON work, and receipt text over 64 KB is 413", async () => {
    const context = await setup();
    const pdf = await json(context, "/v1/ingest/receipt", { token: context.ingestToken, body: new Uint8Array([37, 80, 68, 70]), headers: { "Content-Type": "application/pdf" } });
    expect(pdf.response.status).toBe(415);
    expect(pdf.body).toMatchObject({ error: { code: "unsupported_media_type" } });
    const plain = await json<IngestBody>(context, "/v1/ingest/receipt", { token: context.ingestToken, body: receiptText(), headers: { "Content-Type": "text/plain" } });
    expect(plain.body.results[0]).toMatchObject({ status: "created", entry: { source: "receipt" } });
    const jsonReceipt = await json<IngestBody>(context, "/v1/ingest/receipt", { token: context.ingestToken, body: { text: receiptText(e2e("j1b2c3d4e5f")) } });
    expect(jsonReceipt.body.results[0]).toMatchObject({ status: "created", entry: { source: "receipt" } });
    const oversized = await json(context, "/v1/ingest/receipt", { token: context.ingestToken, body: "x".repeat(64 * 1024 + 1), headers: { "Content-Type": "text/plain" } });
    expect(oversized.response.status).toBe(413);
  });
});
