import participants from "../data/participants.json";
import { validWebhookPayerDocument } from "./documents.ts";
import { decimalToCents, webhookDecimalToCents } from "./money.ts";
import { parseTimestamp } from "./time.ts";
import type { ParsedTimestamp } from "./time.ts";
import type { Counterparty, Direction, Kind, NormalizedPixInput } from "./types.ts";
import { HttpError, knownFields, object } from "./util.ts";
import type { PreparedItem } from "./db.ts";

export const E2E_PATTERN = /^[ED][0-9A-Z]{8}[0-9]{12}[A-Za-z0-9]{11}$/;

export function validE2e(value: string): boolean {
  if (!E2E_PATTERN.test(value)) return false;
  const year = Number(value.slice(9, 13));
  const month = Number(value.slice(13, 15));
  const day = Number(value.slice(15, 17));
  const hour = Number(value.slice(17, 19));
  const minute = Number(value.slice(19, 21));
  if (year < 1 || month < 1 || month > 12 || hour > 23 || minute > 59) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day >= 1 && day <= days[month - 1]!;
}

interface ItemValues {
  e2e_id: unknown;
  direction: Direction;
  amount_cents: number | null;
  occurred_at: unknown;
  kind?: Kind | undefined;
  counterparty?: Partial<Counterparty> | null | undefined;
  txid?: string | null | undefined;
  description?: string | null | undefined;
  refund_of?: string | null | undefined;
  holder_document?: string | null | undefined;
}

export function prepareItem(values: ItemValues, raw: unknown): PreparedItem {
  const displayedId = typeof values.e2e_id === "string" ? values.e2e_id : "";
  if (typeof values.e2e_id !== "string" || !validE2e(values.e2e_id)) return { e2e_id: displayedId, reason: "invalid_e2e_id" };
  const kind = values.kind ?? (values.e2e_id.startsWith("D") ? "refund" : "pix");
  if ((values.e2e_id.startsWith("E") && kind !== "pix") || (values.e2e_id.startsWith("D") && kind !== "refund")) {
    return { e2e_id: values.e2e_id, reason: "invalid_e2e_id" };
  }
  if (values.refund_of !== undefined && values.refund_of !== null
    && (kind !== "refund" || !values.refund_of.startsWith("E") || !validE2e(values.refund_of))) {
    return { e2e_id: values.e2e_id, reason: "invalid_e2e_id" };
  }
  if (!Number.isSafeInteger(values.amount_cents) || values.amount_cents === null || values.amount_cents <= 0) {
    return { e2e_id: values.e2e_id, reason: "invalid_amount" };
  }
  let timestamp: ParsedTimestamp;
  try {
    timestamp = parseTimestamp(values.occurred_at);
  } catch {
    return { e2e_id: values.e2e_id, reason: "invalid_timestamp" };
  }
  const party = values.counterparty || {};
  return {
    e2e_id: values.e2e_id,
    input: {
      e2e_id: values.e2e_id,
      direction: values.direction,
      kind,
      amount_cents: values.amount_cents,
      occurred_at: timestamp.occurred_at,
      occurred_ms: timestamp.occurred_ms,
      counterparty: {
        name: party.name ?? null,
        document: party.document ?? null,
        ispb: party.ispb ?? null,
        bank_name: party.bank_name ?? null,
        key: party.key ?? null,
      },
      txid: values.txid ?? null,
      description: values.description ?? null,
      refund_of: values.refund_of ?? null,
      ...(values.holder_document !== undefined ? { holder_document: values.holder_document } : {}),
      raw,
    },
  };
}

function invalidItem(id: unknown, error: unknown): PreparedItem {
  return {
    ...(typeof id === "string" && id ? { e2e_id: id } : {}),
    reason: "invalid_item",
    message: error instanceof Error ? error.message : String(error),
  };
}

function malformed(message: string): never {
  throw new HttpError(400, "invalid_request", message);
}

function assertReasonableDepth(value: unknown): void {
  const stack: { value: unknown; depth: number }[] = [{ value, depth: 0 }];
  while (stack.length) {
    const current = stack.pop()!;
    if (current.depth > 100) malformed("JSON nesting exceeds 100 levels");
    if (!current.value || typeof current.value !== "object") continue;
    for (const child of Object.values(current.value)) stack.push({ value: child, depth: current.depth + 1 });
  }
}

const CANONICAL_FIELDS = ["e2e_id", "direction", "amount_cents", "occurred_at", "kind", "counterparty", "txid", "description", "refund_of", "holder_document"] as const;
const PARTY_FIELDS = ["name", "document", "ispb", "bank_name", "key"] as const;

function canonicalItem(value: unknown): PreparedItem {
  let displayedId: unknown = "";
  try {
    const item = object(value, "Pix item");
    displayedId = item.e2e_id;
    assertReasonableDepth(item);
    knownFields(item, CANONICAL_FIELDS, "Pix item");
    if (typeof item.e2e_id !== "string" || !item.e2e_id) malformed("e2e_id must be a non-empty string");
    if (item.direction !== "in" && item.direction !== "out") malformed("direction must be 'in' or 'out'");
    if (item.kind !== undefined && item.kind !== "pix" && item.kind !== "refund") malformed("kind must be 'pix' or 'refund'");
    if (typeof item.amount_cents !== "number") malformed("amount_cents must be a number");
    if (typeof item.occurred_at !== "string" || !item.occurred_at) malformed("occurred_at must be a non-empty string");
    let party: Counterparty | null = null;
    if (item.counterparty !== undefined && item.counterparty !== null) {
      const rawParty = object(item.counterparty, "counterparty");
      knownFields(rawParty, PARTY_FIELDS, "counterparty");
      party = {};
      for (const field of PARTY_FIELDS) {
        const fieldValue = rawParty[field];
        if (fieldValue !== undefined && fieldValue !== null && typeof fieldValue !== "string") malformed(`counterparty.${field} must be a string or null`);
        party[field] = (fieldValue ?? null) as string | null;
      }
    }
    for (const field of ["txid", "description", "refund_of", "holder_document"] as const) {
      const fieldValue = item[field];
      if (fieldValue !== undefined && fieldValue !== null && typeof fieldValue !== "string") malformed(`${field} must be a string or null`);
    }
    return prepareItem({
      e2e_id: item.e2e_id,
      direction: item.direction,
      amount_cents: item.amount_cents,
      occurred_at: item.occurred_at,
      kind: item.kind as Kind | undefined,
      counterparty: party,
      txid: item.txid as string | null | undefined,
      description: item.description as string | null | undefined,
      refund_of: item.refund_of as string | null | undefined,
      holder_document: item.holder_document as string | null | undefined,
    }, item);
  } catch (error) {
    return invalidItem(displayedId, error);
  }
}

export function adaptCanonical(body: unknown): PreparedItem[] {
  const root = object(body);
  if ("items" in root) {
    knownFields(root, ["items"]);
    if (!Array.isArray(root.items) || root.items.length === 0 || root.items.length > 1000) {
      throw new HttpError(400, "invalid_request", "items must contain between 1 and 1000 entries");
    }
    return root.items.map(canonicalItem);
  }
  return [canonicalItem(root)];
}

// Banco Central API Pix 2.10.0 plus documented PSP envelope variations.
// Unknown callback fields are tolerated and kept in raw.
// https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml
interface WebhookEnvelope {
  items: unknown[];
  refundsOnly: boolean;
}

function webhookEnvelope(body: unknown, information = false): WebhookEnvelope {
  if (Array.isArray(body)) return { items: body, refundsOnly: false };
  const root = object(body);
  if ("pix" in root) {
    if (!Array.isArray(root.pix)) malformed("pix must be an array");
    return { items: root.pix, refundsOnly: false };
  }
  const hasId = "endToEndId" in root || "endToendId" in root || "e2edId" in root;
  if (hasId && "valor" in root) return { items: [root], refundsOnly: false };
  if ("information" in root) {
    if (information || typeof root.information !== "string") malformed("information must contain one JSON webhook envelope");
    let decoded: unknown;
    try {
      decoded = JSON.parse(root.information);
    } catch {
      malformed("information must contain valid JSON");
    }
    return webhookEnvelope(decoded, true);
  }
  if ("devolucoes" in root) {
    return { items: Array.isArray(root.devolucoes) ? root.devolucoes : [root.devolucoes], refundsOnly: true };
  }
  if ("info" in root) {
    if (!Array.isArray(root.info)) malformed("info must be an array");
    return { items: [], refundsOnly: false };
  }
  malformed("request body is not a supported webhook envelope");
}

function webhookPartyIspb(party: Record<string, unknown>): string | null {
  const account = party.contaBanco;
  const nested = account && typeof account === "object" && !Array.isArray(account)
    ? (account as Record<string, unknown>).codigoBanco
    : undefined;
  let selected: string | null = null;
  for (const value of [party.codigoBanco, nested]) {
    if (typeof value !== "string" || !/^\d{8}$/.test(value)) continue;
    if (selected !== null && selected !== value) return null;
    selected = value;
  }
  return selected;
}

function webhookParty(value: unknown): Partial<Counterparty> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const party = value as Record<string, unknown>;
  const document = party.cpf ?? party.cnpj ?? party.cpfCnpj;
  return {
    name: typeof party.nome === "string" ? party.nome : null,
    document: validWebhookPayerDocument(document) ? document : null,
    ispb: webhookPartyIspb(party),
  };
}

function webhookPayer(pix: Record<string, unknown>): Partial<Counterparty> {
  const details = pix.detalhesPagador;
  if (details && typeof details === "object" && !Array.isArray(details)) {
    const payer = details as Record<string, unknown>;
    return {
      name: typeof payer.nomePagador === "string" ? payer.nomePagador : null,
      document: validWebhookPayerDocument(payer.documentoPagador) ? payer.documentoPagador : null,
      ispb: webhookPartyIspb(payer),
      bank_name: typeof payer.bancoPagador === "string" ? payer.bancoPagador : null,
    };
  }
  if (pix.pagador) return webhookParty(pix.pagador);
  const extras = pix.gnExtras;
  if (extras && typeof extras === "object" && !Array.isArray(extras)) {
    return webhookParty((extras as Record<string, unknown>).pagador);
  }
  return {};
}

function webhookSentCounterparty(pix: Record<string, unknown>): Partial<Counterparty> {
  const extras = pix.gnExtras;
  if (!extras || typeof extras !== "object" || Array.isArray(extras)) return {};
  return webhookParty((extras as Record<string, unknown>).favorecido);
}

interface WebhookParent {
  raw: Record<string, unknown>;
  id: string;
  txid: string | null;
  direction: Direction;
}

function webhookRefunds(pix: Record<string, unknown>): unknown[] {
  const refunds = pix.devolucoes;
  return refunds === undefined ? [] : Array.isArray(refunds) ? refunds : [refunds];
}

function webhookRefundId(rawRefund: unknown): unknown {
  return rawRefund && typeof rawRefund === "object" && !Array.isArray(rawRefund)
    ? (rawRefund as Record<string, unknown>).rtrId
    : "";
}

function webhookRefund(rawRefund: unknown, parent: WebhookParent): PreparedItem | null {
  let refundId: unknown = "";
  try {
    const refund = object(rawRefund, "devolucao");
    refundId = refund.rtrId;
    if (refund.status === "EM_PROCESSAMENTO" || refund.status === "NAO_REALIZADO") return null;
    if (refund.status !== "DEVOLVIDO") malformed("devolucao.status must be DEVOLVIDO, EM_PROCESSAMENTO or NAO_REALIZADO");
    if (typeof refund.id !== "string" || typeof refund.rtrId !== "string") malformed("devolucao id and rtrId must be strings");
    const schedule = object(refund.horario, "devolucao.horario");
    if (schedule.liquidacao !== undefined && typeof schedule.liquidacao !== "string") malformed("devolucao.horario.liquidacao must be a string");
    if (schedule.solicitacao !== undefined && typeof schedule.solicitacao !== "string") malformed("devolucao.horario.solicitacao must be a string");
    return prepareItem({
      e2e_id: refund.rtrId,
      direction: parent.direction === "out" ? "in" : "out",
      kind: "refund",
      amount_cents: webhookDecimalToCents(refund.valor),
      occurred_at: schedule.liquidacao ?? schedule.solicitacao,
      counterparty: null,
      txid: parent.txid,
      description: typeof refund.descricao === "string" ? refund.descricao : null,
      refund_of: parent.id,
    }, { pix: parent.raw, devolucao: rawRefund });
  } catch (error) {
    return invalidItem(refundId, error);
  }
}

export function adaptBcbWebhook(body: unknown): PreparedItem[] {
  const envelope = webhookEnvelope(body);
  let itemCount = envelope.items.length;
  if (!envelope.refundsOnly) {
    for (const raw of envelope.items) {
      if (raw && typeof raw === "object" && !Array.isArray(raw)) itemCount += webhookRefunds(raw as Record<string, unknown>).length;
    }
  }
  if (itemCount > 1000) malformed("webhook Pix and devolucoes must contain at most 1000 items");
  const output: PreparedItem[] = [];
  if (envelope.refundsOnly) {
    for (const rawRefund of envelope.items) {
      output.push(invalidItem(webhookRefundId(rawRefund), "refund notification without its original Pix; direction unknown"));
    }
    return output;
  }
  for (const raw of envelope.items) {
    let displayedId: unknown = "";
    let parent: WebhookParent | undefined;
    let refunds: unknown[] = [];
    let parentAccepted = false;
    try {
      const pix = object(raw, "webhook Pix item");
      const id = pix.endToEndId ?? pix.endToendId ?? pix.e2edId;
      displayedId = id;
      refunds = webhookRefunds(pix);
      assertReasonableDepth(pix);
      if (pix.tipo === "SOLICITACAO" && pix.status !== "REALIZADO") continue;
      const extras = pix.gnExtras;
      if (pix.tipo === undefined && extras && typeof extras === "object" && !Array.isArray(extras)
        && ("idEnvio" in extras || "favorecido" in extras)) {
        malformed("sent-Pix fields without tipo; direction unknown");
      }
      if (typeof id !== "string" || !id) malformed("endToEndId must be a non-empty string");
      if (typeof pix.horario !== "string") malformed("horario must be a timestamp string");
      for (const field of ["txid", "txId", "chave", "infoPagador"] as const) {
        if (pix[field] !== undefined && typeof pix[field] !== "string") malformed(`${field} must be a string`);
      }
      const sent = pix.tipo === "SOLICITACAO";
      const txidValue = pix.txid ?? pix.txId;
      const txid = typeof txidValue === "string" ? txidValue : null;
      const { devolucoes: _devolucoes, ...parentRaw } = pix;
      parent = { raw: parentRaw, id, txid, direction: sent ? "out" : "in" };
      const prepared = prepareItem({
        e2e_id: id,
        direction: parent.direction,
        amount_cents: webhookDecimalToCents(pix.valor),
        occurred_at: pix.horario,
        counterparty: sent ? webhookSentCounterparty(pix) : webhookPayer(pix),
        txid,
        description: typeof pix.infoPagador === "string" ? pix.infoPagador : null,
      }, raw);
      output.push(prepared);
      parentAccepted = prepared.input !== undefined;
    } catch (error) {
      output.push(invalidItem(displayedId, error));
    }
    if (!parent || !parentAccepted) {
      for (const rawRefund of refunds) output.push(invalidItem(webhookRefundId(rawRefund), "parent Pix was rejected"));
      continue;
    }
    for (const rawRefund of refunds) {
      const refund = webhookRefund(rawRefund, parent);
      if (refund) output.push(refund);
    }
  }
  return output;
}

// Open Finance Brasil Accounts API 2.5.1. Unknown row fields are tolerated.
// https://github.com/OpenBanking-Brasil/all-services-repo/blob/main/api_accounts_-_open_finance_brasil/2.5.1.yaml
const BANK_NAMES = new Map(participants.map((bank) => [bank.ispb, bank.name]));

export function adaptOpenFinance(body: unknown): PreparedItem[] {
  const root = object(body);
  if (!Array.isArray(root.data) || root.data.length > 1000) throw new HttpError(400, "invalid_request", "data must be an array with at most 1000 entries");
  return root.data.map((raw) => {
    let displayedId: unknown = "";
    try {
      const row = object(raw, "Open Finance transaction");
      displayedId = row.transactionId;
      assertReasonableDepth(row);
      if (typeof row.transactionId !== "string" || !row.transactionId) malformed("transactionId must be a non-empty string");
      if (typeof row.type !== "string") malformed("type must be a string");
      if (row.type !== "PIX") return { e2e_id: row.transactionId, reason: "not_pix" };
      if (typeof row.completedAuthorisedPaymentType !== "string") malformed("completedAuthorisedPaymentType must be a string");
      if (row.completedAuthorisedPaymentType !== "TRANSACAO_EFETIVADA") return { e2e_id: row.transactionId, reason: "not_settled" };
      if (row.creditDebitType !== "CREDITO" && row.creditDebitType !== "DEBITO") malformed("creditDebitType must be CREDITO or DEBITO");
      if (typeof row.transactionName !== "string") malformed("transactionName must be a string");
      if (row.partieCnpjCpf !== undefined && typeof row.partieCnpjCpf !== "string") malformed("partieCnpjCpf must be a string");
      if (row.codeISPB !== undefined && typeof row.codeISPB !== "string") malformed("codeISPB must be a string");
      const money = object(row.transactionAmount, "transactionAmount");
      if (typeof money.currency !== "string") malformed("transactionAmount.currency must be a string");
      if (money.currency !== "BRL") return { e2e_id: row.transactionId, reason: "unsupported_currency" };
      if (typeof money.amount !== "string") malformed("transactionAmount.amount must be a decimal string");
      if (typeof row.transactionDateTime !== "string") malformed("transactionDateTime must be a timestamp string");
      const amount = decimalToCents(money.amount);
      if (amount === null) return { e2e_id: row.transactionId, reason: "invalid_amount" };
      const direction = row.creditDebitType === "CREDITO" ? "in" : "out";
      const ispb = typeof row.codeISPB === "string" ? row.codeISPB : null;
      const counterparty = {
        name: null,
        document: typeof row.partieCnpjCpf === "string" ? row.partieCnpjCpf : null,
        ispb,
        bank_name: ispb ? BANK_NAMES.get(ispb) || null : null,
        key: null,
      };
      const description = row.transactionName;
      if (validE2e(row.transactionId)) {
        return prepareItem({ e2e_id: row.transactionId, direction, kind: "pix", amount_cents: amount, occurred_at: row.transactionDateTime, counterparty, txid: null, description }, raw);
      }
      let timestamp: ParsedTimestamp;
      try {
        timestamp = parseTimestamp(row.transactionDateTime);
      } catch {
        return { e2e_id: row.transactionId, reason: "invalid_timestamp" };
      }
      return {
        e2e_id: row.transactionId,
        unconfirmed: {
          external_id: row.transactionId,
          direction,
          amount_cents: amount,
          occurred_at: timestamp.occurred_at,
          occurred_ms: timestamp.occurred_ms,
          counterparty,
          description,
          raw,
        },
      };
    } catch (error) {
      return invalidItem(displayedId, error);
    }
  });
}
