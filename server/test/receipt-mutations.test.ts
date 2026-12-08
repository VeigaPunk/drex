import { describe, expect, test } from "bun:test";
import { parseReceipt } from "../src/receipt.ts";
import type { Direction, Owner } from "../src/types.ts";
import { HttpError } from "../src/util.ts";
import { e2e, receiptText } from "./helpers.ts";

const baseOwner: Owner = { id: "own_mutation", document: "12345678909", document_type: "cpf", name: "FULANO DE TAL", created_at: "2026-01-01T00:00:00Z" };

interface Fixture {
  owner: { name: string; document: string };
  direction: Direction | null;
  ocr: boolean;
  expect: {
    e2e_id: string;
    occurred_at: string;
    txid: string | null;
    counterparty: { name: string; document: string | null; bank_name: string | null };
  };
}

async function fixture(name: string): Promise<Fixture & { text: string; owner: Owner }> {
  const value = await Bun.file(`test/fixtures/receipts/${name}.json`).json() as Fixture;
  return {
    ...value,
    text: await Bun.file(`test/fixtures/receipts/${name}.txt`).text(),
    owner: { id: "own_fixture", name: value.owner.name, document: value.owner.document, document_type: value.owner.document.length === 14 ? "cnpj" : "cpf", created_at: "2026-01-01T00:00:00Z" },
  };
}

function parsed(text: string, owner: Owner, direction?: Direction, ocr = false) {
  const prepared = parseReceipt(text, owner, direction, { text }, ocr);
  if (!prepared.input) throw new Error(`Expected parsed receipt, got ${prepared.reason}`);
  return prepared.input;
}

function rejected(text: string, owner: Owner, direction?: Direction, ocr = false): HttpError {
  try {
    parseReceipt(text, owner, direction, { text }, ocr);
  } catch (error) {
    if (error instanceof HttpError) return error;
    throw error;
  }
  throw new Error("Expected unparseable_receipt");
}

function changed(text: string, before: string, after: string): string {
  const output = text.replace(before, after);
  if (output === text) throw new Error(`Mutation did not change ${before}`);
  return output;
}

describe("independent receipt parser mutations", () => {
  test("01 refuses to complete a short id from another line", async () => {
    const f = await fixture("itau-app-pf");
    const short = f.expect.e2e_id.slice(0, -1);
    const text = changed(f.text, f.expect.e2e_id, `${short}\nR$ 2,00`);
    expect(rejected(text, f.owner).details.found).toMatchObject({ e2e_id: false });
    const withPartyWord = changed(f.text, f.expect.e2e_id, `${f.expect.e2e_id.slice(0, -2)}\nDe`);
    expect(rejected(withPartyWord, f.owner).details.found).toMatchObject({ e2e_id: false });
  });

  test("02 refuses an amount whose digits continue into an OCR letter", async () => {
    const santander = await fixture("santander-app");
    expect(rejected(changed(santander.text, "R$ 5,00", "R$ 5O,00"), santander.owner, undefined, true).details.found).toMatchObject({ amount: false });
    const itau = await fixture("itau-app-pf");
    expect(rejected(changed(itau.text, "R$ 2,00", "R$ 2O,00"), itau.owner, undefined, true).details.found).toMatchObject({ amount: false });
  });

  test("03 cuts original Pix fields at refund history without a readable D id", async () => {
    const f = await fixture("mercado-pago-refund-2026");
    const removed = f.text.split("\n").filter((line) => !line.trim().startsWith("D10573521")).join("\n");
    expect(parsed(removed, f.owner)).toMatchObject({ e2e_id: f.expect.e2e_id, occurred_at: f.expect.occurred_at, kind: "pix" });
    expect(parsed(changed(f.text, "D10573521", "D10573521X"), f.owner)).toMatchObject({ e2e_id: f.expect.e2e_id, occurred_at: f.expect.occurred_at, kind: "pix" });
  });

  test("04 scopes CLIENTE to SISBB rather than treating it as a generic payer", () => {
    const text = `Comprovante de Pix recebido\nCLIENTE: FULANO DE TAL\nAGENCIA: 8149-X CONTA: 52.409-3\nID: E0000000020260116155474665612210\nVALOR: R$4.610,20\nDATA: 16/01/2026 - 12:54:48\nPAGADOR: CICLANO DE TAL\nCPF: ***.784.435-**`;
    expect(rejected(text, baseOwner).details.reason).toBe("direction_unknown");
    expect(rejected(text.replace("PAGADOR: CICLANO DE TAL", "RECEBIDO DE: CICLANO DE TAL"), baseOwner).details.reason).toBe("direction_unknown");
  });

  test("05 ignores a fully masked document for owner and holder evidence", () => {
    const text = `Valor: R$ 100,00\nData: 07/12/2026 15:12:03\nDe\nFULANO DE TAL\nPara\nMARIA DA SILVA\nCPF: ***.***.***-**\nID da transação: E18236120202612071812h3z8y5x1w7v`;
    const owner = { ...baseOwner, name: "FULANO DE TAL SOUZA" };
    expect(rejected(text, owner).details.reason).toBe("direction_unknown");
    expect(parsed(text, owner, "in").holder_document).toBeNull();
  });

  test("06 evaluates ISO and numeric dates in document order", () => {
    const base = receiptText().split("\n").filter((line) => !line.startsWith("Data da transação")).join("\n");
    const text = `2026-08-07 08:45:39\n${base}\nComprovante emitido em 10/08/2026 09:12`;
    expect(parsed(text, baseOwner).occurred_at).toBe("2026-08-07T11:45:39Z");
  });

  test("07 strips OCR noise only from lines that are not labels already", async () => {
    const text = `Nome do pagador: JOAO SILVA\nCPF do pagador: ***.123.456-**\nPSP Pagador: BANCO X S.A.\nNome do recebedor: FULANO DE TAL\nCPF do recebedor: ***.456.789-**\nPSP Recebedor: NU PAGAMENTOS S.A.\nValor: R$ 100,00\nData: 08/05/2026 13:00\nID: E18236120202608051300h3z8y5x1w7v\nTXID: abc123def456`;
    expect(parsed(text, baseOwner, undefined, true)).toMatchObject({ counterparty: { name: "JOAO SILVA", bank_name: "BANCO X S.A." }, txid: "abc123def456" });
    const c6 = await fixture("c6-reconstructed");
    expect(parsed(c6.text, c6.owner, "out", true).txid).toBe(c6.expect.txid);
    const brb = await fixture("brb-app-out");
    expect(parsed(brb.text, brb.owner, "out", true).counterparty.bank_name).toBe(brb.expect.counterparty.bank_name);
  });

  test("08 stops party names at labels, contacts, accounts and X masks", async () => {
    const f = await fixture("itau-app-pf");
    const name = f.expect.counterparty.name;
    for (const injected of ["Agência 0001 Conta 12345-6", "maria@gmail.com", "+55 11 98765-4321", "Conta corrente"]) {
      expect(parsed(changed(f.text, name, `${name}\n${injected}`), f.owner, "out").counterparty.name).toBe(name);
    }
    const xMasked = changed(f.text, f.expect.counterparty.document!, "XXX.130.233-XX");
    expect(parsed(xMasked, f.owner, "out").counterparty).toMatchObject({ name, document: "XXX.130.233-XX" });
  });

  test("09 does not take an owned or blank-separated line as a previous value", () => {
    const text = `Valor: R$ 100,00\nData: 07/12/2026 15:12:03\nPagador\nNome: FULANO DE TAL\nCPF: ***.456.789-**\nPara\nHvmzxzixvziz\nInstituição\nCAIXA ECONOMICA FEDERAL\nCNPJ\n31.***.***/3338-3*\nChave\nhvmz@exemplo.com\nID da transação: E18236120202612071812h3z8y5x1w7v`;
    expect(parsed(text, baseOwner, "out").counterparty).toMatchObject({ bank_name: "CAIXA ECONOMICA FEDERAL", key: "hvmz@exemplo.com" });
    const separated = text.replace("Instituição\nCAIXA ECONOMICA FEDERAL\nCNPJ\n31.***.***/3338-3*\nChave", "Chave");
    expect(parsed(separated, baseOwner, "out").counterparty.key).toBe("hvmz@exemplo.com");
  });

  test("10 keeps right-aligned values with their owning labels", async () => {
    const f = await fixture("sicoob-sisbr-in");
    const inline = changed(f.text, "Instituição:\n                                                                         MAIS\n", "Instituição:   SICOOB CREDIP\n");
    expect(parsed(inline, f.owner).counterparty).toMatchObject({ name: f.expect.counterparty.name, bank_name: "SICOOB CREDIP" });
    const threeLines = changed(inline, "XZNZIZ WV WRIRTVMGVH OLQRHGZH WV\nNome:\n                                                                     RGZQFYZ", "XZNZIZ WV WRIRTVMGVH\nNome:   OLQRHGZH WV\n                                                                     RGZQFYZ");
    expect(parsed(threeLines, f.owner).counterparty).toMatchObject({ name: "XZNZIZ WV WRIRTVMGVH OLQRHGZH WV RGZQFYZ", bank_name: "SICOOB CREDIP" });
  });

  test("11 validates bare documents and excludes key or account values", async () => {
    const f = await fixture("santander-app");
    const key = f.text.replace(/CNPJ\n[^\n]+\n\nChave\n[^\n]+/, "Chave\n52998224725");
    expect(parsed(key, f.owner, "out").counterparty).toMatchObject({ name: f.expect.counterparty.name, document: null, key: "52998224725" });
    const account = f.text.replace(/CNPJ\n[^\n]+\n\nChave\n[^\n]+/, "Conta\n00012345678");
    expect(parsed(account, f.owner, "out").counterparty.document).toBeNull();
  });

  test("12 normalises decomposed labels to NFC before slicing values", async () => {
    const f = await fixture("itau-app-pf");
    expect(parsed(f.text.normalize("NFD"), f.owner).counterparty).toMatchObject({ name: f.expect.counterparty.name, bank_name: f.expect.counterparty.bank_name });
  });

  test("13 splits side-by-side columns at the nearest space run", async () => {
    const f = await fixture("brb-app-out");
    const text = changed(f.text, "Nome do Titular: UFOZML WV GZO", "Nome do Titular: MARIA APARECIDA DOS SANTOS");
    const owner = { ...baseOwner, name: f.expect.counterparty.name };
    expect(parsed(text, owner)).toMatchObject({ direction: "in", counterparty: { name: "MARIA APARECIDA DOS SANTOS", key: null } });
    expect(parsed(text, f.owner, "out").counterparty.key).toBe("98444444444");
  });

  test("14 paid amounts beat original and disagreeing paid amounts refuse", () => {
    const text = changed(receiptText(), "Valor: R$ 150,00", "Valor original: R$ 25,00\nDesconto: R$ 5,00\nValor pago: R$ 20,00");
    expect(parsed(text, baseOwner).amount_cents).toBe(2000);
    const conflict = changed(receiptText(), "Valor: R$ 150,00", "Valor pago: R$ 20,00\nValor do Pix: R$ 21,00");
    expect(rejected(conflict, baseOwner).details.found).toMatchObject({ amount: false });
  });

  test("15 refuses spaced thousands and detached centavos", () => {
    for (const amount of ["R$ 1 592,99", "R$ 1.592 ,99", "R$ 1.200\n,50"]) {
      const text = changed(receiptText(), "R$ 150,00", amount);
      expect(rejected(text, baseOwner).details.found).toMatchObject({ amount: false });
    }
  });

  test("16 refuses a D-only receipt whose only amount is Valor original", async () => {
    const f = await fixture("pan-pix-devolucao-ocr-directed");
    for (const direction of [undefined, "in", "out"] as const) {
      expect(rejected(f.text, f.owner, direction, true).details.found).toMatchObject({ e2e_id: true, amount: false });
    }
  });

  test("17 honours Z and explicit ISO offsets", async () => {
    const f = await fixture("itau-app-pf");
    expect(parsed(changed(f.text, "07/08/2026 às 08:45:39", "2026-08-07T11:45:39Z"), f.owner).occurred_at).toBe("2026-08-07T11:45:39Z");
    expect(parsed(changed(f.text, "07/08/2026 às 08:45:39", "2026-08-07T08:45:39-03:00"), f.owner).occurred_at).toBe("2026-08-07T11:45:39Z");
  });

  test("18 reads X-masked owner documents", () => {
    const text = receiptText().replace("Nome: FULANO DE TAL", "Nome: OUTRO TITULAR").replace("CPF: ***.456.789-**", "CPF: XXX.196.428-XX");
    const owner = { ...baseOwner, document: "12319642862" };
    expect(parsed(text, owner)).toMatchObject({ direction: "out", holder_document: "XXX.196.428-XX" });
  });

  test("19 rejects distinct E ids but deduplicates the same id", () => {
    const first = receiptText();
    expect(rejected(`${first}ID da transação: ${e2e("j1b2c3d4e5f")}\n`, baseOwner, "out").details.reason).toBe("ambiguous_ids");
    const dotted = e2e().split("").join(".");
    expect(parsed(`${first}ID da transação: ${dotted}\n`, baseOwner, "out").e2e_id).toBe(e2e());
  });

  test("20 accepts Devolução de as the original-id label", async () => {
    const text = changed(await Bun.file("test/fixtures/receipts/26-refund.txt").text(), "ID da transação original", "Devolução de");
    const owner = { ...baseOwner, document: "85170926430" };
    expect(parsed(text, owner, "out")).toMatchObject({ kind: "refund", refund_of: e2e("h3z8y5x1w7v") });
  });

  test("21 never borrows a print time for a date without a time", async () => {
    const text = changed(await Bun.file("test/fixtures/receipts/22-sicoob-sisbr.txt").text(), "01/11/2024 17:41:55", "01/11/2024");
    expect(parsed(text, baseOwner, "out").occurred_at).toBe("2024-11-01T03:00:00Z");
  });

  test("22 refuses unlabelled R$ amounts that disagree", async () => {
    const f = await fixture("mercado-pago-pix-2026");
    expect(parsed(f.text, f.owner).amount_cents).toBe(35000);
    const message = changed(f.text, "Para\n", "Mensagem: ref. parcela de R$ 1.200,00\nPara\n");
    expect(rejected(message, f.owner).details.found).toMatchObject({ amount: false });
    const footer = `${f.text}\nO Mercado Pago cobra R$ 0,99 por saque.\n`;
    expect(rejected(footer, f.owner).details.found).toMatchObject({ amount: false });
  });

  test("23 generic amount labels must agree and fees never decide", () => {
    const document = changed(receiptText(), "Valor: R$ 150,00", "Valor do documento: R$ 25,00\nJuros: R$ 1,00\nValor total: R$ 26,00");
    expect(rejected(document, baseOwner).details.found).toMatchObject({ amount: false });
    const total = changed(receiptText(), "Valor: R$ 150,00", "Valor: R$ 25,00\nJuros: R$ 1,00\nTotal: R$ 26,00");
    expect(rejected(total, baseOwner).details.found).toMatchObject({ amount: false });
    const paid = changed(receiptText(), "Valor: R$ 150,00", "Valor original: R$ 25,00\nDesconto: R$ 5,00\nValor pago: R$ 20,00");
    expect(parsed(paid, baseOwner).amount_cents).toBe(2000);
    const net = changed(receiptText(), "Valor: R$ 150,00", "Valor recebido: R$ 24,50\nTarifa: R$ 0,50\nValor original: R$ 25,00");
    expect(rejected(net, baseOwner).details.found).toMatchObject({ amount: false });
    const received = changed(receiptText(), "Valor: R$ 150,00", "Valor recebido: R$ 25,00");
    expect(parsed(received, baseOwner).amount_cents).toBe(2500);
    const unlabelled = changed(receiptText(), "Valor: R$ 150,00", "R$ 25,00\nValor recebido: R$ 24,50\nTarifa: R$ 0,50");
    expect(rejected(unlabelled, baseOwner).details.found).toMatchObject({ amount: false });
  });

  test("24 merges a next-line time only under an exact time label", async () => {
    const f = await fixture("itau-app-pf");
    const text = changed(f.text, "Realizado em 07/08/2026 às 08:45:39", "Realizado em: 07/08/2026\nHorário de emissão: 10:15:00");
    expect(parsed(text, f.owner).occurred_at).toBe("2026-08-07T03:00:00Z");
    const exact = changed(f.text, "Realizado em 07/08/2026 às 08:45:39", "Realizado em: 07/08/2026\nHorário: 08:45:39");
    expect(parsed(exact, f.owner).occurred_at).toBe("2026-08-07T11:45:39Z");
  });

  test("25 keeps bank words inside names and the printed bank", async () => {
    const picpay = await fixture("picpay-2025");
    const printedName = "IVHVMWV UZYIRXZ V\nIVKIVHVMGZXLVH\nXLNVIXRZH OGWZ";
    const school = changed(picpay.text, printedName, "ESCOLA INTERATIVA\nDE IDIOMAS LTDA");
    expect(parsed(school, picpay.owner).counterparty).toMatchObject({ name: "ESCOLA INTERATIVA DE IDIOMAS LTDA", bank_name: picpay.expect.counterparty.bank_name });
    const machines = changed(picpay.text, printedName, "MAQUINAS E\nPAGAMENTOS DIGITAIS\nCOMERCIO LTDA");
    expect(parsed(machines, picpay.owner).counterparty).toMatchObject({ name: "MAQUINAS E PAGAMENTOS DIGITAIS COMERCIO LTDA", bank_name: picpay.expect.counterparty.bank_name });
    const itau = await fixture("itau-app-pf");
    const bakery = changed(itau.text, itau.expect.counterparty.name, "PADARIA INTERNACIONAL LTDA");
    expect(parsed(bakery, itau.owner).counterparty).toMatchObject({ name: "PADARIA INTERNACIONAL LTDA", bank_name: itau.expect.counterparty.bank_name });
  });
});
