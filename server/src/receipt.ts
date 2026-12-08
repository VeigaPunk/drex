import participants from "../data/participants.json";
import { E2E_PATTERN, prepareItem, validE2e } from "./adapters.ts";
import type { PreparedItem } from "./db.ts";
import { cleanDocument, holderMatches, validCnpj, validCpf } from "./documents.ts";
import { decimalToCents } from "./money.ts";
import { civilToUtc } from "./time.ts";
import type { Counterparty, Direction, Owner } from "./types.ts";
import { fold, HttpError } from "./util.ts";

// Accent-folded before matching. Add new labels here when a bank changes layout.
const LABELS = {
  e2e: ["id da transacao de devolucao", "id de devolucao pix", "id da transacao pix", "id de transacao pix", "e2e id da transacao", "id da transacao", "id/transacao", "id transacao", "id da devolucao", "rtrid", "codigo da transacao pix", "codigo da transacao", "numero de controle", "numero da transacao do mercado pago", "n.° transacao do mercado pago", "identificacao", "end to end id", "endtoendid", "e2e id", "id pix", "eeid", "nsu", "id", "e2e"],
  amount: ["valor original", "valor do pix", "valor da transferencia", "valor da transacao", "valor pago", "valor recebido", "valor liquido", "total pago", "valor total", "valor do documento", "valor cobrado", "valor", "total"],
  adjustment: ["valor da tarifa", "tarifa do pagador", "tarifa", "juros", "multa", "desconto", "encargos", "abatimento", "iof"],
  date: ["data e hora da transacao", "data e hora", "data/hora", "data da transferencia", "data da transacao", "data do pagamento", "data da operacao", "data do debito", "realizado em", "realizada em", "efetuada em", "aceito em", "pago em", "quando", "data"],
  payer: ["dados de quem esta pagando", "dados de quem pagou", "informacoes do pagador", "dados da conta origem", "dados do pagador", "nome do depositante", "origem / pagador", "pago por", "origem", "pagador", "quem pagou", "de"],
  receiver: ["dados de quem esta recebendo", "dados de quem recebeu", "informacoes do destinatario", "dados de destino do pix", "dados do recebedor", "nome do favorecido", "destino / recebedor", "recebido por", "pago para", "destino", "destinatario", "recebedor", "favorecido", "quem recebeu", "para"],
  description: ["mensagem ao recebedor", "identificacao no comprovante", "descricao", "mensagem", "historico", "finalidade", "detalhes"],
  txid: ["txid", "id da cobranca", "identificador"],
  refundOf: ["id da transacao original", "transacao original", "pix original", "id original", "devolucao de", "end to end original"],
} as const;

const MONTHS = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const LOOSE_E2E = /(?<![A-Za-z0-9])[ED][A-Za-z0-9]{31}(?![A-Za-z0-9])/g;
const GLUED_EEID = /EEID([ED][A-Za-z0-9]{31})(?![A-Za-z0-9])/g;
const KNOWN_ISPB = new Set(participants.map((bank) => bank.ispb));

interface Line {
  raw: string;
  folded: string;
  separated?: boolean;
}

interface Party extends Counterparty {
  ownerMatch: boolean;
  holderDocument: string | null;
}

interface RepairedId {
  id: string;
  repaired: boolean;
}

const PARTY_FIELDS = ["nome do titular", "nome", "razao social", "solicitante", "cpf/cnpj", "cpf ou cnpj", "cpf / cnpj", "cpf", "cnpj", "documento", "instituicao financeira", "instituicao", "banco", "psp recebedor", "psp pagador", "psp", "chave pix", "chave", "agencia e conta", "agencia/conta", "agencia", "conta origem", "conta de origem", "conta", "tipo de conta", "canal de atendimento", "ispb"];
const ALL_LABELS = [...new Set([...Object.values(LABELS).flat(), ...PARTY_FIELDS])];
const SECTION_HEADINGS: Record<string, true> = {
  "dados da transacao": true,
  "dados do pagamento": true,
  "detalhes do pagamento": true,
  "dados da transferencia": true,
  "informacoes da transferencia": true,
  "dados gerais do pagamento": true,
  "informacoes adicionais": true,
  "historico de devolucoes": true,
};
const INSTITUTION = /\bBCO\b|\bBANCO\b|PAGAMENTOS?|SICOOB|SICREDI|STONE|PICPAY|ITA[UÚ]|BRADESCO|CAIXA|MERCADO PAGO|\bINTER\b|BTG|NU PAGAMENTOS|PAGBANK|CELCOIN/i;
const INSTITUTION_BRAND = /^(?:\d{3,8}\s*-?\s*)?(picpay|mercado pago|nu pagamentos|nubank|caixa economica federal|caixa|sicoob|sicredi|stone|pagbank|pagseguro|celcoin|btg pactual|btg|banco inter|inter|itau unibanco|itau|bradesco|santander|cloudwalk|recargapay|efi|iugu)\b(.*)$/;

// A whole line that is an institution, not a name that merely contains a bank word.
function institutionLine(raw: string): boolean {
  const value = foldRaw(raw).trim();
  if (/^(?:\d{3,8}\s*-?\s*)?(?:[a-z]{2,5}\s+-\s+)?(?:banco|bco)\b/.test(value)) return true;
  const brand = INSTITUTION_BRAND.exec(value);
  if (!brand) return false;
  return brand[2]!.trim() === "" || /(?:\bs\.?\s?\/?\s?a\.?|\bip|\bltda\.?|instituicao de pagamento)\)?$/.test(value);
}

function foldRaw(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR");
}

// These two evidenced text layers use one space after a small, fixed field set.
// Normalize only those complete layouts; all other labels require a separator.
function normalizeKnownInlineLabels(text: string): string {
  const foldedLines = text.split("\n").map((line) => fold(line));
  const sicoobLegacy = foldedLines.includes("comprovante de efetivacao de pagamento pix");
  const interOcr = foldedLines.includes("sobre a transacao") && foldedLines.includes("quem recebeu") && foldedLines.includes("quem pagou");
  if (!sicoobLegacy && !interOcr) return text;
  const labels = sicoobLegacy
    ? ["data do pagamento", "instituicao", "cpf/cnpj", "nome", "valor"]
    : ["data do pagamento", "instituicao", "cpf/cnpj", "nome"];
  return text.split("\n").map((line) => {
    const leading = /^\s*/.exec(line)![0];
    const raw = line.slice(leading.length);
    const comparable = foldRaw(raw);
    for (const label of labels) {
      if (comparable.startsWith(`${label} `) && comparable[label.length + 1] !== " ") {
        return `${leading}${raw.slice(0, label.length)}:${raw.slice(label.length)}`;
      }
    }
    return line;
  }).join("\n");
}

function expandPartyColumns(text: string): string[] {
  const output: string[] = [];
  let split = -1;
  let rightHeader = "";
  let rightLines: string[] = [];
  const flushRight = (): void => {
    if (rightHeader) output.push(rightHeader, ...rightLines);
    rightHeader = "";
    rightLines = [];
  };
  for (const raw of text.split("\n")) {
    if (split < 0) {
      const header = /dados da conta origem\s{2,}dados de destino do pix/.exec(foldRaw(raw));
      if (!header) {
        output.push(raw);
        continue;
      }
      const relative = header[0].lastIndexOf("dados de destino do pix");
      split = header.index + relative;
      output.push(raw.slice(0, split).trim());
      rightHeader = raw.slice(split).trim();
      continue;
    }
    const boundaries = [...raw.matchAll(/ {2,}/g)].filter((match) => raw.slice(match.index! + match[0].length).trim());
    if (boundaries.length > 0) {
      const boundary = boundaries.reduce((nearest, match) =>
        Math.abs(match.index! - split) < Math.abs(nearest.index! - split) ? match : nearest);
      const left = raw.slice(0, boundary.index!).trim();
      const right = raw.slice(boundary.index! + boundary[0].length).trim();
      if (left) output.push(left);
      rightLines.push(right);
      continue;
    }
    flushRight();
    split = -1;
    output.push(raw);
  }
  flushRight();
  return output;
}

function linesOf(text: string, ocr = false): Line[] {
  const normalized = normalizeKnownInlineLabels(text.normalize("NFC").replace(/\r/g, "").replace(/\u00a0/g, " "));
  const lines: Line[] = [];
  let separated = false;
  for (const physical of expandPartyColumns(normalized)) {
    const original = physical.trim();
    if (!original) {
      separated = true;
      continue;
    }
    let raw = original;
    const originalLine = { raw: original, folded: fold(original) };
    if (ocr && !labelValue(originalLine, ALL_LABELS).matched) {
      for (let noise = 1; noise <= 3; noise++) {
        const candidate = original.slice(noise).trimStart();
        if (candidate && labelValue({ raw: candidate, folded: fold(candidate) }, ALL_LABELS).matched) {
          raw = candidate;
          break;
        }
      }
    }
    lines.push({ raw, folded: fold(raw), separated });
    separated = false;
  }
  return lines;
}

function labelValue(line: Line, labels: readonly string[]): { matched: boolean; value: string } {
  const comparable = foldRaw(line.raw).trim();
  for (const label of [...labels].sort((a, b) => b.length - a.length)) {
    if (comparable === label || comparable === `${label}:`) return { matched: true, value: "" };
    if (!comparable.startsWith(label)) continue;
    const separator = /^(?::|\t| {2,})/.exec(comparable.slice(label.length));
    if (separator) return { matched: true, value: line.raw.slice(label.length + separator[0].length).trim() };
  }
  return { matched: false, value: "" };
}

function valueAfter(lines: Line[], labels: readonly string[]): string | null {
  for (let i = 0; i < lines.length; i++) {
    const found = labelValue(lines[i]!, labels);
    if (!found.matched) continue;
    if (found.value) return found.value;
    for (let j = i + 1; j < Math.min(lines.length, i + 4); j++) {
      if (Object.values(LABELS).some((table) => labelValue(lines[j]!, table).matched)) break;
      return lines[j]!.raw;
    }
  }
  return null;
}

function joined(parts: string[]): string {
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

function continuationBoundary(line: Line, institutionStops: boolean, nameContinuation = false, singleSpaceLabel = false, documentStops = true): boolean {
  const trimmed = line.raw.trim();
  const contactOrAccount = /[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/.test(trimmed)
    || /^(?:\+?\d[\d\s().-]{7,}\d|\(\d{2}\)\s*\d{4,5}[-\s]?\d{4}|\d{10,11})$/.test(trimmed)
    || /^\s*(?:\d{1,6}\s*\/\s*[\d-]+|\d{4,}\s*-\s*\d+)$/.test(trimmed);
  return labelValue(line, ALL_LABELS).matched
    || SECTION_HEADINGS[line.folded.replace(/:$/, "")]
    || (documentStops && Boolean(documentValue(line.raw, true)))
    || (documentStops && /^.{0,3}(?:cpf|cnpj)\b/i.test(line.raw))
    || (institutionStops && institutionLine(line.raw))
    || (nameContinuation && contactOrAccount)
    || (singleSpaceLabel && /^(?:ag[eê]ncia|conta|chave|tipo|cpf|cnpj|documento)\s+\S/i.test(trimmed));
}

function fieldInBlock(block: Line[], labels: readonly string[], partyBlock = true): string | null {
  const institutionField = labels.some((label) => label === "banco" || label.startsWith("instituicao") || label.startsWith("psp"));
  const nameField = labels.some((label) => label === "nome" || label.startsWith("nome ") || label === "razao social" || label === "solicitante");
  const keyField = labels.some((label) => label === "chave" || label.startsWith("chave "));
  for (let i = 0; i < block.length; i++) {
    const found = labelValue(block[i]!, labels);
    if (!found.matched) continue;
    const parts: string[] = [];
    let usedPrevious = false;
    if (found.value) parts.push(found.value);
    if (partyBlock && i > 0) {
      const previous = block[i - 1]!;
      const priorLabel = i > 1 ? labelValue(block[i - 2]!, ALL_LABELS) : { matched: false, value: "" };
      const previousBelongsToField = priorLabel.matched && !priorLabel.value;
      const boundary = block[i]!.separated
        || labelValue(previous, ALL_LABELS).matched
        || SECTION_HEADINGS[previous.folded.replace(/:$/, "")]
        || Boolean(documentValue(previous.raw, true))
        || (!institutionField && institutionLine(previous.raw));
      const institutionValue = institutionField && INSTITUTION.test(previous.raw);
      if (!boundary && !previousBelongsToField) {
        if (!found.value && (i > 1 || institutionValue)) {
          parts.push(previous.raw);
          usedPrevious = true;
        } else if (found.value && i > 1 && (institutionValue || (nameField && !institutionLine(previous.raw)))) {
          parts.unshift(previous.raw);
          usedPrevious = true;
        }
      }
    }
    if (partyBlock) {
      for (let j = i + 1; j < Math.min(block.length, i + 4); j++) {
        const candidate = block[j]!;
        if (parts.length > 0 && candidate.separated) break;
        if (continuationBoundary(candidate, !institutionField && (parts.length > 0 || usedPrevious), nameField, nameField && (parts.length > 0 || usedPrevious), !keyField)) break;
        if (j + 1 < block.length) {
          const next = labelValue(block[j + 1]!, ALL_LABELS);
          const ownedByCurrentLabel = j === i + 1 && (!found.value || usedPrevious);
          if (next.matched && !ownedByCurrentLabel
            && (usedPrevious || (institutionField && !INSTITUTION.test(candidate.raw)))) break;
        }
        parts.push(candidate.raw);
      }
    } else if (!found.value && i + 1 < block.length && !continuationBoundary(block[i + 1]!, !institutionField)) {
      parts.push(block[i + 1]!.raw);
    }
    if (parts.length) return joined(parts);
  }
  return null;
}

function documentValue(value: string, labeled: boolean): string | null {
  const input = value.trim();
  if (!input || (!labeled && !/^[\d*•Xx]/.test(input))) return null;
  const match = /^[\d*•Xx][\d*•Xx.\/\-\s]*[\d*•Xx]/.exec(input);
  if (!match) return null;
  const candidate = match[0].trim();
  return looksLikeDocument(candidate, labeled) ? candidate : null;
}

function looksLikeDocument(value: string, labeled: boolean): boolean {
  if (/[A-Za-z]{2,}/.test(value.replace(/[EDXx]/g, ""))) return false;
  const cleaned = cleanDocument(value);
  const digits = cleaned.replace(/\D/g, "");
  const digitRun = /^\d{11}(?:\d{3})?$/.test(value);
  const unmasked = /^\d{11}(?:\d{3})?$/.test(cleaned)
    && (!digitRun || labeled || (cleaned.length === 11 ? validCpf(cleaned) : validCnpj(cleaned)));
  const masked = /[*•Xx]/.test(value) && (digits.length >= 6 || (digits.length === 0 && !/[Xx]/.test(value)));
  return cleaned.length >= 9 && cleaned.length <= 16 && (unmasked || masked);
}

function institutionCandidate(line: Line): string | null {
  if (/(?:transacao|autenticacao|identificador|\bnsu\b)/.test(line.folded)) return null;
  let value = line.raw.trim();
  const glued = /^.{0,3}(?:cpf|cnpj)\s*:?\s*[\d*•Xx][\d*•Xx.\/\-]*[\d*•Xx]\s*(\S.*)$/i.exec(value)
    || /^[\d*•][\d*•.\/\-]*[\d*•]\s*([A-Za-zÀ-ú].*)$/.exec(value);
  if (glued) value = glued[1]!.trim();
  if (!institutionLine(value)) return null;
  if (/^banco\s+banco\s+/i.test(value)) value = value.replace(/^banco\s+/i, "");
  return value;
}

function directNameIn(block: Line[], ownLabels: readonly string[]): string | null {
  const institutionAfter = (index: number): boolean => block.slice(index + 1).some((line) =>
    institutionLine(line.raw) || labelValue(line, ["instituicao", "banco", "psp"]).matched);
  const institutionStop = (index: number): boolean => institutionLine(block[index]!.raw) && !institutionAfter(index);
  for (let i = 0; i < block.length; i++) {
    const line = block[i]!;
    const nested = labelValue(line, ownLabels);
    if (nested.matched) {
      if (nested.value) return nested.value;
      continue;
    }
    if (continuationBoundary(line, false, true) || institutionStop(i)) return null;
    const parts = [line.raw];
    for (let j = i + 1; j < Math.min(block.length, i + 4); j++) {
      if (block[j]!.separated || continuationBoundary(block[j]!, false, true, true) || institutionStop(j)) break;
      parts.push(block[j]!.raw);
    }
    return joined(parts);
  }
  return null;
}

function partyFrom(lines: Line[], side: "payer" | "receiver", owner: Owner): Party {
  const sisbb = lines.some((line) => line.folded.includes("sistema de informacoes banco do brasil"));
  const payerLabels: readonly string[] = sisbb ? [...LABELS.payer, "cliente"] : LABELS.payer;
  const ownLabels = side === "payer" ? payerLabels : LABELS.receiver;
  const otherLabels = side === "payer" ? LABELS.receiver : payerLabels;
  const start = lines.findIndex((line) => labelValue(line, ownLabels).matched);
  let block: Line[] = [];
  let directName: string | null = null;
  if (start >= 0) {
    const headerValue = labelValue(lines[start]!, ownLabels).value;
    if (headerValue) directName = headerValue;
    const collected: Line[] = [];
    let accountSeen = false;
    for (let i = start + 1; i < Math.min(lines.length, start + 18); i++) {
      const line = lines[i]!;
      if (labelValue(line, otherLabels).matched) break;
      if (collected.length > 0 && SECTION_HEADINGS[line.folded.replace(/:$/, "")]) break;
      if (collected.length > 0 && labelValue(line, [...LABELS.e2e, ...LABELS.amount, ...LABELS.date]).matched) break;
      const institutionValue = i > start + 1 && labelValue(lines[i - 1]!, ["instituicao", "banco"]).matched;
      if (accountSeen && INSTITUTION.test(line.raw) && !institutionValue && !labelValue(line, ["instituicao", "banco"]).matched) break;
      accountSeen ||= labelValue(line, ["conta", "agencia e conta"]).matched;
      collected.push(line);
    }
    block = collected;
    if (!directName) directName = directNameIn(block, ownLabels);
  }
  const sideName = side === "payer" ? "pagador" : "recebedor";
  const alternateName = side === "payer" ? "depositante" : "destinatario";
  const specificNames = side === "payer" ? ["nome do pagador", "nome do depositante"] : ["nome do recebedor", "nome do destinatario", "nome do favorecido"];
  const name = fieldInBlock(block, [...specificNames, `nome do ${sideName}`, `nome do ${alternateName}`, "nome do titular", "nome", "razao social", ...(side === "payer" ? ["solicitante"] : [])])
    || directName || fieldInBlock(lines, specificNames, false);
  const documentLabels = side === "payer"
    ? ["cpf / cnpj do pagador", "cpf/cnpj do pagador", "cpf ou cnpj do pagador", "cpf do pagador", "cnpj do pagador", "documento do pagador"]
    : ["cpf / cnpj do recebedor", "cpf/cnpj do recebedor", "cpf/cnpj do destinatario", "cpf do recebedor", "cnpj do recebedor", "cnpj do destinatario", "documento do recebedor", "cpf/cnpj do favorecido"];
  let document = documentValue(fieldInBlock(block, [...documentLabels, "cpf/cnpj", "cpf ou cnpj", "cpf / cnpj", "cpf", "cnpj", "documento"]) || "", true)
    || documentValue(fieldInBlock(lines, documentLabels, false) || "", true);
  if (!document) {
    const keyOrAccountLabels = ["chave pix do recebedor", "chave pix", "chave", "conta origem", "conta de origem", "conta", "agencia e conta", "agencia"];
    for (let i = 0; i < block.length; i++) {
      if (i > 0 && labelValue(block[i - 1]!, keyOrAccountLabels).matched) continue;
      document = documentValue(block[i]!.raw, false);
      if (document) break;
    }
  }
  const institutionLabels = [...(side === "payer" ? ["instituicao do pagador", "instituicao origem", "psp pagador"] : ["instituicao do recebedor", "instituicao do destinatario", "instituicao destino", "psp recebedor"]), "instituicao financeira", "instituicao", "banco", "psp"];
  let institution = fieldInBlock(block, institutionLabels) || fieldInBlock(lines, institutionLabels.slice(0, -4), false);
  if (!institution) {
    for (const line of block) institution = institutionCandidate(line) || institution;
  }
  const key = fieldInBlock(block, ["chave pix do recebedor", "chave pix", "chave"]);
  const ispbText = fieldInBlock(block, ["ispb"]);
  const holderDocument = document && /\d/.test(document) ? document : null;
  return {
    name,
    document,
    bank_name: institution,
    key,
    ispb: ispbText && /[0-9A-Z]{8}/.test(ispbText) ? /[0-9A-Z]{8}/.exec(ispbText)![0] : null,
    holderDocument,
    ownerMatch: Boolean((holderDocument && holderMatches(owner.document, holderDocument)) || (name && fold(name) === fold(owner.name))),
  };
}

function repairId(raw: string, ocr: boolean): RepairedId | null {
  if (raw.length !== 32 || !/^[ED][A-Za-z0-9]{31}$/.test(raw)) return null;
  const chars = raw.split("");
  let repaired = false;
  const replacements: Record<string, string> = { O: "0", I: "1", l: "1", S: "5", B: "8" };
  for (let position = 9; position < 21; position++) {
    const replacement = replacements[chars[position]!];
    if (replacement) {
      chars[position] = replacement;
      repaired = true;
    }
  }
  if (ocr) {
    const agent = raw.slice(1, 9);
    const repairedAgent = agent.replace(/[OIlSB]/g, (char) => replacements[char]!);
    if (repairedAgent !== agent && KNOWN_ISPB.has(repairedAgent)) {
      for (let position = 1; position <= 8; position++) chars[position] = repairedAgent[position - 1]!;
      repaired = true;
    }
  }
  const id = chars.join("");
  return validE2e(id) ? { id, repaired } : null;
}

function idCandidates(lines: Line[], ocr: boolean): RepairedId[] {
  const rawCandidates = new Set<string>();
  const addCompact = (compact: string): void => {
    if (!compact) return;
    for (const match of compact.matchAll(LOOSE_E2E)) rawCandidates.add(match[0]);
    for (const match of compact.matchAll(GLUED_EEID)) rawCandidates.add(match[1]!);
  };
  for (let i = 0; i < lines.length; i++) {
    for (const match of lines[i]!.raw.matchAll(LOOSE_E2E)) rawCandidates.add(match[0]);
    for (const match of lines[i]!.raw.matchAll(GLUED_EEID)) rawCandidates.add(match[1]!);
    const fragments: string[] = [];
    for (let j = i; j < Math.min(lines.length, i + 3); j++) {
      const line = lines[j]!;
      const anyLabel = labelValue(line, ALL_LABELS);
      const idLabel = labelValue(line, LABELS.e2e);
      if (anyLabel.matched && !idLabel.matched) break;
      const compact = (idLabel.matched ? idLabel.value : line.raw).replace(/[\s.]/g, "");
      if (!/^[A-Za-z0-9]+$/.test(compact)) {
        if (idLabel.matched && !idLabel.value && j === i) continue;
        break;
      }
      fragments.push(compact);
      addCompact(fragments.join(""));
    }
  }
  const output: RepairedId[] = [];
  const seen = new Set<string>();
  for (const raw of rawCandidates) {
    const candidate = repairId(raw, ocr);
    if (candidate && !seen.has(candidate.id)) {
      seen.add(candidate.id);
      output.push(candidate);
    }
  }
  return output;
}

interface DateCandidate {
  ms: number;
  hasTime: boolean;
  joinedTime: boolean;
  key: string;
  index: number;
}

function dateCandidates(text: string): DateCandidate[] {
  const output: DateCandidate[] = [];
  const build = (day: string, monthValue: string, year: string, suffix: string, numericMonth: boolean, index: number): void => {
    const month = numericMonth ? Number(monthValue) : MONTHS.findIndex((name) => name.startsWith(fold(monthValue).slice(0, 3))) + 1;
    if (month < 1) return;
    const timePattern = /(?:^|\D)(\d{2})(?::|h|\s)(\d{2})(?:(?::|\s)(\d{2}))?/i;
    const [sameLine = "", nextLine] = suffix.split("\n");
    let time = timePattern.exec(sameLine);
    let joinedTime = false;
    if (!time && nextLine && /^(?:hora|horario|hora do pagamento|hora da transacao)\s*:?\s*\d{2}(?::|h)\d{2}/.test(fold(nextLine))) {
      time = timePattern.exec(nextLine);
      joinedTime = Boolean(time);
    }
    if (time && /\bas\b/.test(fold(sameLine))) joinedTime = true;
    try {
      let ms = civilToUtc(Number(year), month, Number(day), Number(time?.[1] || 0), Number(time?.[2] || 0), Number(time?.[3] || 0));
      const zone = time && /\d{2}:\d{2}(?::\d{2})?\s*(Z|[+-]\d{2}:\d{2})\b/i.exec(sameLine);
      if (time && zone) {
        const timestamp = `${year}-${String(month).padStart(2, "0")}-${String(Number(day)).padStart(2, "0")}T${time[1]}:${time[2]}:${time[3] || "00"}${zone[1]!.toUpperCase()}`;
        const zoned = Date.parse(timestamp);
        if (!Number.isNaN(zoned)) ms = zoned;
      }
      output.push({ ms, hasTime: Boolean(time), joinedTime, key: `${year}-${month}-${Number(day)}`, index });
    } catch {
      // An impossible printed date is not a usable receipt date.
    }
  };
  const numericOrAbbreviated = /(?<!\d)(\d{1,2})(?:[\/-]|\s+)(?:(\d{2})|([A-Za-zÀ-ú]+)\.?)(?:[\/-]|\s+)(\d{4})([^\n]*(?:\n[^\n]*)?)/giu;
  for (const match of text.matchAll(numericOrAbbreviated)) build(match[1]!, match[2] || match[3]!, match[4]!, match[5] || "", Boolean(match[2]), match.index);
  const longForm = /(\d{1,2})\s+de\s+([A-Za-zÀ-ú]+)\s+de\s+(\d{4})([^\n]*(?:\n[^\n]*)?)/giu;
  for (const match of text.matchAll(longForm)) build(match[1]!, match[2]!, match[3]!, match[4] || "", false, match.index);
  const iso = /(?<!\d)(\d{4})-(\d{2})-(\d{2})([^\n]*)/g;
  for (const match of text.matchAll(iso)) build(match[3]!, match[2]!, match[1]!, match[4] || "", true, match.index);
  return output.sort((left, right) => left.index - right.index);
}

function receiptDate(lines: Line[], fullText: string): string | null {
  const labeled = valueAfter(lines, LABELS.date);
  const labeledCandidates = labeled ? dateCandidates(labeled) : [];
  const allCandidates = dateCandidates(fullText);
  const firstLabeled = labeledCandidates[0];
  const selected = labeledCandidates.find((candidate) => candidate.hasTime)
    || (firstLabeled ? allCandidates.find((candidate) => candidate.joinedTime && candidate.key === firstLabeled.key) : undefined)
    || firstLabeled || allCandidates.find((candidate) => candidate.hasTime) || allCandidates[0];
  return selected ? new Date(selected.ms).toISOString().replace(".000Z", "Z") : null;
}

// One printed amount starting exactly at `R$` (or a bare value without `R$`).
function printedAmount(value: string): number | null {
  const start = value.search(/R\$/i);
  if (start < 0) return /,\d{1,2}/.test(value) ? decimalToCents(value) : null;
  const printed = value.slice(start);
  const cents = /^R\$\s*((?:\d{1,3}(?:\.\d{3})+|\d+),\d{1,2})(?![\d.,A-Za-z])/i.exec(printed);
  if (cents) return decimalToCents(cents[1]!);
  const whole = /^R\$\s*((?:\d{1,3}(?:\.\d{3})+|\d+))(?=\s|$)/i.exec(printed);
  if (!whole) return null;
  const tail = printed.slice(whole[0].length);
  if (/^\s*,\d{1,2}/.test(tail) || /^[ \t]+\d/.test(tail)) return null;
  return decimalToCents(whole[1]!.replaceAll(".", ""));
}

const PAID_AMOUNT_LABELS = ["valor pago", "valor do pix", "valor da transacao", "valor da transferencia", "total pago"];
const GENERIC_AMOUNT_LABELS = ["valor", "total", "valor total", "valor do documento", "valor cobrado"];
// A net amount may be after a fee; it is used only when every other amount agrees.
const NET_AMOUNT_LABELS = ["valor recebido", "valor liquido"];

interface LabelledAmount {
  label: string;
  cents: number | null;
}

function labelledAmounts(lines: Line[]): LabelledAmount[] {
  const output: LabelledAmount[] = [];
  const labels = [...LABELS.amount, ...LABELS.adjustment].sort((left, right) => right.length - left.length);
  for (let i = 0; i < lines.length; i++) {
    for (const label of labels) {
      const found = labelValue(lines[i]!, [label]);
      if (!found.matched) continue;
      let value = found.value;
      let valueLine = i;
      if (!value) {
        for (let j = i + 1; j < Math.min(lines.length, i + 4); j++) {
          if (Object.values(LABELS).some((table) => labelValue(lines[j]!, table).matched)) break;
          value = lines[j]!.raw;
          valueLine = j;
          break;
        }
      }
      if (value && valueLine + 1 < lines.length && /^\s*,\d{1,2}/.test(lines[valueLine + 1]!.raw)) {
        value += `\n${lines[valueLine + 1]!.raw}`;
      }
      if (value) output.push({ label, cents: printedAmount(value) });
      break;
    }
  }
  return output;
}

// Paid labels win; generic labels must agree; original and fee labels never decide.
// Without either, every `R$` amount in the region must agree.
function receiptAmount(lines: Line[], fullText: string): { cents: number | null; onlyOriginal: boolean } {
  const labelled = labelledAmounts(lines);
  const onlyOriginal = labelled.some((candidate) => candidate.label === "valor original")
    && labelled.every((candidate) => candidate.label === "valor original" || LABELS.adjustment.includes(candidate.label as never));
  if (labelled.some((candidate) => NET_AMOUNT_LABELS.includes(candidate.label))) {
    const values = new Set(labelled
      .filter((candidate) => !LABELS.adjustment.includes(candidate.label as never))
      .map((candidate) => candidate.cents));
    for (let i = 0; i < lines.length; i++) {
      const fee = labelValue(lines[i]!, LABELS.adjustment);
      const previousFee = i > 0 ? labelValue(lines[i - 1]!, LABELS.adjustment) : { matched: false, value: "" };
      if (fee.matched || (previousFee.matched && !previousFee.value)) continue;
      for (const match of lines[i]!.raw.matchAll(/R\$/gi)) values.add(printedAmount(lines[i]!.raw.slice(match.index)));
    }
    return { cents: values.size === 1 ? [...values][0]! : null, onlyOriginal };
  }
  for (const labels of [PAID_AMOUNT_LABELS, GENERIC_AMOUNT_LABELS]) {
    const selected = labelled.filter((candidate) => labels.includes(candidate.label));
    if (selected.length === 0) continue;
    const amounts = new Set(selected.map((candidate) => candidate.cents));
    return { cents: amounts.size === 1 ? selected[0]!.cents : null, onlyOriginal };
  }
  const printed = [...fullText.matchAll(/R\$/gi)].map((match) => printedAmount(fullText.slice(match.index)));
  if (printed.length > 0) {
    const amounts = new Set(printed);
    return { cents: amounts.size === 1 ? printed[0]! : null, onlyOriginal };
  }
  const bare = [...fullText.matchAll(/(?<![\d.,])(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}(?![\d.,A-Za-z])/g)].map((match) => decimalToCents(match[0]));
  return { cents: bare.length > 0 && new Set(bare).size === 1 ? bare[0]! : null, onlyOriginal };
}

export function parseReceipt(text: string, owner: Owner, directionOverride?: Direction, raw: unknown = { text }, ocr = false): PreparedItem {
  if (!text.trim()) throw new HttpError(422, "unparseable_receipt", "Receipt has no text layer");
  text = text.normalize("NFC");
  const allLines = linesOf(text, ocr);
  let lines = allLines;
  let extractionText = text;
  let candidates = idCandidates(lines, ocr);
  let originalWithHistory = false;
  const historyIndex = allLines.findIndex((line) => line.folded.replace(/:$/, "") === "historico de devolucoes");
  if (historyIndex >= 0) {
    const before = allLines.slice(0, historyIndex);
    const beforeIds = idCandidates(before, ocr);
    if (beforeIds.some((candidate) => candidate.id.startsWith("E"))
      && !beforeIds.some((candidate) => candidate.id.startsWith("D"))) {
      lines = before;
      extractionText = before.map((line) => line.raw).join("\n");
      candidates = beforeIds;
      originalWithHistory = true;
    }
  }

  const distinctOriginalIds = candidates.filter((candidate) => candidate.id.startsWith("E"));
  if (distinctOriginalIds.length > 1) {
    throw new HttpError(422, "unparseable_receipt", "Could not determine which Pix id the amount and date describe", {
      reason: "ambiguous_ids",
      candidates: candidates.map((candidate) => candidate.id),
    });
  }

  let selected = candidates[0];
  let refundOf: string | null = null;
  let refundReceipt = false;
  if (!originalWithHistory && candidates.some((candidate) => candidate.id.startsWith("D"))) {
    const refundLabel = valueAfter(lines, LABELS.refundOf);
    const labelledOriginal = refundLabel
      ? idCandidates(linesOf(refundLabel, ocr), ocr).find((candidate) => candidate.id.startsWith("E"))?.id || null
      : null;
    const refundIds = candidates.filter((candidate) => candidate.id.startsWith("D"));
    const originalIds = candidates.filter((candidate) => candidate.id.startsWith("E"));
    if (refundIds.length === 1 && ((originalIds.length === 0 && candidates.length === 1) || (originalIds.length === 1 && labelledOriginal))) {
      selected = refundIds[0];
      refundOf = labelledOriginal;
      refundReceipt = true;
    } else {
      throw new HttpError(422, "unparseable_receipt", "Could not determine which Pix id the amount and date describe", {
        reason: "ambiguous_ids",
        candidates: candidates.map((candidate) => candidate.id),
      });
    }
  }

  const { cents: amount, onlyOriginal } = receiptAmount(lines, extractionText);
  const occurredAt = receiptDate(lines, extractionText);
  if (refundReceipt && candidates.length === 1 && onlyOriginal) {
    throw new HttpError(422, "unparseable_receipt", "A refund receipt does not print its own amount", {
      found: { e2e_id: true, amount: false, occurred_at: Boolean(occurredAt) },
    });
  }
  if (!selected || !amount || !occurredAt) {
    throw new HttpError(422, "unparseable_receipt", "Could not find a valid Pix id, amount and date on the receipt", {
      found: { e2e_id: Boolean(selected), amount: Boolean(amount), occurred_at: Boolean(occurredAt) },
    });
  }
  const payer = partyFrom(lines, "payer", owner);
  const receiver = partyFrom(lines, "receiver", owner);
  let direction = directionOverride;
  if (!direction) {
    if (refundReceipt) {
      throw new HttpError(422, "unparseable_receipt", "A refund receipt needs an explicit direction", {
        reason: "direction_unknown",
        found: { e2e_id: true, amount: true, occurred_at: true },
      });
    }
    if (payer.ownerMatch && !receiver.ownerMatch) direction = "out";
    else if (receiver.ownerMatch && !payer.ownerMatch) direction = "in";
    else throw new HttpError(422, "unparseable_receipt", "The receipt does not show which side is the owner; send direction in or out", {
      reason: "direction_unknown",
      found: { e2e_id: true, amount: true, occurred_at: true },
    });
  }

  let ownerSide: Party | null;
  let counterparty: Party | null;
  if (refundReceipt) {
    ownerSide = payer.ownerMatch !== receiver.ownerMatch ? (payer.ownerMatch ? payer : receiver) : null;
    counterparty = ownerSide === payer ? receiver : ownerSide === receiver ? payer : null;
  } else {
    ownerSide = direction === "out" ? payer : receiver;
    counterparty = ownerSide === payer ? receiver : payer;
  }
  const printedDescription = valueAfter(lines, LABELS.description);
  const description = printedDescription && !/^[-—]$/.test(printedDescription) ? printedDescription : null;
  const prepared = prepareItem({
    e2e_id: selected.id,
    direction,
    kind: selected.id.startsWith("D") ? "refund" : "pix",
    amount_cents: amount,
    occurred_at: occurredAt,
    counterparty: {
      name: counterparty?.name || null,
      document: counterparty?.document || null,
      ispb: counterparty?.ispb || null,
      bank_name: counterparty?.bank_name || null,
      key: counterparty?.key || null,
    },
    txid: valueAfter(lines, LABELS.txid),
    description,
    refund_of: refundOf,
    holder_document: ownerSide?.holderDocument || null,
  }, raw);
  if (selected.repaired) prepared.repaired = true;
  return prepared;
}

