import { parseArgs, UsageError } from "../src/args.ts";
import type { Account, IngestResult, Owner, UnconfirmedEntry } from "../src/types.ts";

interface OwnerResponse { owner: Owner; token: string }
interface AccountResponse { account: Account; ingest_token: string; webhook_url: string }
interface IngestResponse { results: IngestResult[]; created: number; duplicate: number; merged: number; unconfirmed: number; rejected: number }

const DOCUMENT = "12345678909";
const USAGE = `Usage: bun run demo [--url http://localhost:8080] [--admin-token TOKEN] [--json]

Create a sample owner (CPF ${DOCUMENT}) with three accounts and a history on a
running server, and print the owner token. If that owner already exists, nothing
is changed. If seeding fails part way, the owner created by this run is erased.

Exit codes: 0 = created or already there; 1 = server error; 2 = invalid command line.
`;

let base = "";
let adminToken: string | undefined;

class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function api<T>(path: string, options: { method?: string; token?: string; body?: unknown; contentType?: string } = {}): Promise<T> {
  const headers = new Headers({ "Content-Type": options.contentType || "application/json" });
  if (options.token) headers.set("Authorization", `Bearer ${options.token}`);
  const body = options.body === undefined ? null : typeof options.body === "string" ? options.body : JSON.stringify(options.body);
  const method = options.method || (body === null ? "GET" : "POST");
  const response = await fetch(`${base}${path}`, { method, headers, body });
  const text = await response.text();
  if (!response.ok) throw new ApiError(response.status, `${method} ${path}: ${response.status} ${text}`);
  return (text ? JSON.parse(text) : null) as T;
}

const accountInputs = [
  { ispb: "18236120", branch: "0001", number: "1234567-8", label: "Nubank pessoal", connector: "receipt" },
  { ispb: "60701190", branch: "0002", number: "7654321-0", label: "Itaú empresa", connector: "api" },
  { ispb: "00000000", branch: "0003", number: "1122334-5", label: "Banco do Brasil", connector: "bcb_pix_webhook" },
];

let randomState = 0x50495848;
const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
function freeId(): string {
  let value = "";
  for (let index = 0; index < 11; index++) {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    value += alphabet[randomState % alphabet.length];
  }
  return value;
}

function id(prefix: "E" | "D", agent: string, occurred: Date): string {
  const timestamp = occurred.toISOString().slice(0, 16).replace(/[-:T]/g, "");
  return `${prefix}${agent}${timestamp}${freeId()}`;
}

function localReceiptDate(occurred: Date): string {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(occurred).map((part) => [part.type, part.value]));
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}:${parts.second}`;
}

function receipt(idValue: string, amount: string, occurred: Date, direction: "in" | "out", description: string, account: Account): string {
  const ownerBlock = `Nome: FULANO DE TAL\nCPF: ***.456.789-**\nInstituição: ${account.bank_name || account.ispb}`;
  const otherBlock = `Nome: MARIA DA SILVA\nCPF: 529.982.247-25\nInstituição: ITAÚ UNIBANCO S.A.`;
  return `Comprovante de Pix\nValor: ${amount}\nData da transação: ${localReceiptDate(occurred)}\n\nPagador\n${direction === "in" ? otherBlock : ownerBlock}\n\nRecebedor\n${direction === "in" ? ownerBlock : otherBlock}\n\nDescrição: ${description}\nID da transação: ${idValue}\n`;
}

function past(date: Date): Date {
  return new Date(Math.min(date.getTime(), Date.now() - 1000));
}
const names = ["MARIA DA SILVA", "JOSÉ SANTOS", "MERCADO BAIRRO LTDA", "ANA SOUZA", "PADARIA CENTRAL"];
const descriptions = ["almoço", "frete", "venda", "mensalidade", "reembolso", "transferência"];

async function seed(owner: OwnerResponse, log: (line: string) => void): Promise<{ accounts: number; entries: number; unconfirmed: number }> {
  const accounts: AccountResponse[] = [];
  for (const input of accountInputs) {
    accounts.push(await api<AccountResponse>("/v1/accounts", { token: owner.token, body: { ...input, holder_document: DOCUMENT } }));
  }

  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0);
  const batches = new Map<string, { token: string; items: Record<string, unknown>[] }>();
  for (const account of accounts) batches.set(account.account.id, { token: account.ingest_token, items: [] });
  for (let index = 0; index < 36; index++) {
    const account = accounts[index % 3]!;
    const counterparty = accounts[(index + 1) % 3]!;
    const direction = index % 3 === 0 ? "in" : "out";
    const occurred = past(new Date(today - Math.floor((35 - index) * 89 / 35) * 86400000 + (index % 7) * 3600000 + (index % 5) * 60000));
    batches.get(account.account.id)!.items.push({
      e2e_id: id("E", direction === "out" ? account.account.ispb : counterparty.account.ispb, occurred),
      direction,
      amount_cents: [2500, 4999, 15000, 125000, 750, 8990][index % 6]! + (index % 3) * 100,
      occurred_at: occurred.toISOString().replace(".000Z", "Z"),
      counterparty: {
        name: names[index % names.length],
        document: index % 2 ? "***.123.456-**" : "12345678000195",
        ispb: counterparty.account.ispb,
        bank_name: counterparty.account.bank_name,
        key: index % 4 === 0 ? "pix@example.com" : null,
      },
      description: descriptions[index % descriptions.length],
    });
  }
  for (const [accountId, batch] of batches) {
    const response = await api<IngestResponse>("/v1/ingest/pix", { token: batch.token, body: { items: batch.items } });
    log(`canonical ${accountId}: ${response.created} created`);
  }

  const transferDate = past(new Date(today - 6 * 86400000));
  const transferId = id("E", accounts[0]!.account.ispb, transferDate);
  const transfer = { e2e_id: transferId, amount_cents: 43210, occurred_at: transferDate.toISOString().replace(".000Z", "Z"), description: "entre contas próprias" };
  await api<IngestResponse>("/v1/ingest/pix", { token: accounts[0]!.ingest_token, body: { ...transfer, direction: "out", counterparty: { name: "FULANO DE TAL", document: DOCUMENT, ispb: accounts[1]!.account.ispb, bank_name: accounts[1]!.account.bank_name } } });
  await api<IngestResponse>("/v1/ingest/pix", { token: accounts[1]!.ingest_token, body: { ...transfer, direction: "in", counterparty: { name: "FULANO DE TAL", document: DOCUMENT, ispb: accounts[0]!.account.ispb, bank_name: accounts[0]!.account.bank_name } } });

  const bcbDate = past(new Date(today - 5 * 86400000 + 358));
  const refundDate = past(new Date(bcbDate.getTime() + 600000));
  const originalId = id("E", accounts[1]!.account.ispb, bcbDate);
  const refundId = id("D", accounts[2]!.account.ispb, refundDate);
  await api<IngestResponse>(new URL(accounts[2]!.webhook_url).pathname, {
    body: {
      pix: [{
        endToEndId: originalId,
        txid: "demoCharge0001",
        valor: "100.00",
        horario: bcbDate.toISOString(),
        infoPagador: "venda com devolução parcial",
        devolucoes: [{ id: "demo-refund", rtrId: refundId, valor: "25.00", horario: { solicitacao: new Date(bcbDate.getTime() + 300000).toISOString(), liquidacao: refundDate.toISOString() }, status: "DEVOLVIDO", descricao: "devolução parcial" }],
      }],
    },
  });
  await api<IngestResponse>("/v1/ingest/receipt", { token: accounts[2]!.ingest_token, body: { text: receipt(originalId, "R$ 100,00", bcbDate, "in", "comprovante que completa o webhook", accounts[2]!.account), direction: "in" } });

  const openFinanceDate = past(new Date(today - 4 * 86400000));
  const openRows = [
    { transactionId: "DEMO-OF-CONFIRM", transactionName: "PIX ENVIADO MERCADO", amount: "78.90", offset: 0 },
    { transactionId: "DEMO-OF-OPEN-1", transactionName: "PIX ENVIADO FARMÁCIA", amount: "45.60", offset: 3600000 },
    { transactionId: "DEMO-OF-OPEN-2", transactionName: "PIX RECEBIDO LANCHONETE", amount: "19.90", offset: 7200000 },
  ].map((row) => ({
    transactionId: row.transactionId,
    completedAuthorisedPaymentType: "TRANSACAO_EFETIVADA",
    creditDebitType: row.transactionName.includes("RECEBIDO") ? "CREDITO" : "DEBITO",
    transactionName: row.transactionName,
    type: "PIX",
    transactionAmount: { amount: row.amount, currency: "BRL" },
    transactionDateTime: new Date(openFinanceDate.getTime() + row.offset).toISOString(),
    partieCnpjCpf: row.transactionId === "DEMO-OF-CONFIRM" ? "52998224725" : "12345678000195",
    codeISPB: "60701190",
  }));
  await api<IngestResponse>("/v1/ingest/open-finance", { token: accounts[0]!.ingest_token, body: { data: openRows, links: { self: "https://bank.example/transactions" }, meta: { requestDateTime: now.toISOString() } } });
  const confirmedId = id("E", accounts[0]!.account.ispb, openFinanceDate);
  await api<IngestResponse>("/v1/ingest/receipt", { token: accounts[0]!.ingest_token, body: { text: receipt(confirmedId, "R$ 78,90", openFinanceDate, "out", "confirma a linha Open Finance", accounts[0]!.account), direction: "out" } });

  const ocrDate = past(new Date(today - 2 * 86400000));
  const ocrId = id("E", "I8236120", ocrDate);
  await api<IngestResponse>("/v1/ingest/receipt", { token: accounts[0]!.ingest_token, body: { text: receipt(ocrId, "R$ 66,50", ocrDate, "out", "lido por OCR no telefone", accounts[0]!.account), direction: "out", ocr: true } });

  const summary = await api<{ total: { count: number } }>("/v1/summary", { token: owner.token });
  const unconfirmed = await api<{ items: UnconfirmedEntry[] }>("/v1/unconfirmed", { token: owner.token });
  return { accounts: accounts.length, entries: summary.total.count, unconfirmed: unconfirmed.items.length };
}

async function createOwner(): Promise<OwnerResponse | null> {
  try {
    return await api<OwnerResponse>("/v1/owners", { body: { document: DOCUMENT, name: "FULANO DE TAL" }, ...(adminToken ? { token: adminToken } : {}) });
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) return null;
    throw error;
  }
}

async function main(): Promise<void> {
  const { values, switches } = parseArgs(Bun.argv.slice(2), ["--url", "--admin-token"], ["--json", "--help", "-h"]);
  if (switches.has("--help") || switches.has("-h")) {
    process.stdout.write(USAGE);
    return;
  }
  base = (values.get("--url") ?? "http://localhost:8080").replace(/\/$/, "");
  if (!/^https?:$/.test(URL.parse(base)?.protocol ?? "")) throw new UsageError("--url must be an http:// or https:// URL");
  adminToken = values.get("--admin-token");
  const json = switches.has("--json");

  const owner = await createOwner();
  if (!owner) {
    if (json) console.log(JSON.stringify({ created: false, owner_document: DOCUMENT }));
    else console.log(`Owner ${DOCUMENT} already exists; nothing changed. Its token was printed when it was created. To start over, use a new DREX_DB or DELETE /v1/owner with that token.`);
    return;
  }
  let seeded;
  try {
    seeded = await seed(owner, json ? () => {} : console.log);
  } catch (error) {
    // A half-seeded owner would look finished to the next run.
    await api("/v1/owner", { method: "DELETE", token: owner.token }).catch((failure: Error) => {
      console.error(`demo: could not erase the partly seeded owner: ${failure.message}`);
    });
    throw error;
  }
  if (json) {
    console.log(JSON.stringify({ created: true, owner_document: owner.owner.document, owner_token: owner.token, ...seeded }));
    return;
  }
  console.log(`Created ${seeded.entries} history entries across ${seeded.accounts} accounts; ${seeded.unconfirmed} unconfirmed rows remain open.`);
  console.log(`Owner document: ${owner.owner.document}`);
  console.log(`Owner token: ${owner.token}`);
}

try {
  await main();
} catch (error) {
  console.error(`demo: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(error instanceof UsageError ? 2 : 1);
}
