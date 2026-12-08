import { HttpError } from "./util.ts";

export function cleanDocument(value: string): string {
  return value.trim().toUpperCase().replace(/[.\/\-\s]/g, "");
}

function checkDigit(base: string, weights: readonly number[]): number {
  let sum = 0;
  for (let i = 0; i < weights.length; i++) sum += (base.charCodeAt(i)! - 48) * weights[i]!;
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}

// Receita Federal / Serpro: ASCII - 48 (A=17), modulo 11 and weights 2..9.
// https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/documentos-tecnicos/cnpj
const CNPJ_FIRST_WEIGHTS = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const;
const CNPJ_SECOND_WEIGHTS = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const;

export function validCnpj(document: string): boolean {
  if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(document) || /^([0-9A-Z])\1{13}$/.test(document)) return false;
  const first = checkDigit(document.slice(0, 12), CNPJ_FIRST_WEIGHTS);
  const second = checkDigit(document.slice(0, 12) + first, CNPJ_SECOND_WEIGHTS);
  return document.endsWith(`${first}${second}`);
}

export function validCpf(document: string): boolean {
  if (!/^\d{11}$/.test(document) || /^(\d)\1{10}$/.test(document)) return false;
  const digit = (length: number): number => {
    let sum = 0;
    for (let i = 0; i < length; i++) sum += Number(document[i]) * (length + 1 - i);
    const result = (sum * 10) % 11;
    return result === 10 ? 0 : result;
  };
  return digit(9) === Number(document[9]) && digit(10) === Number(document[10]);
}

export function validateOwnerDocument(input: string): { document: string; document_type: "cpf" | "cnpj" } {
  const document = cleanDocument(input);
  if (document.length === 11 && validCpf(document)) return { document, document_type: "cpf" };
  if (document.length === 14 && validCnpj(document)) return { document, document_type: "cnpj" };
  throw new HttpError(422, "invalid_document", "Invalid CPF or CNPJ check digits");
}

function maskedCharacter(char: string, documentLength: number): boolean {
  return !/[0-9A-Z]/.test(char) || (documentLength === 11 && char === "X");
}

function hasMask(document: string): boolean {
  return [...document].some((char) => maskedCharacter(char, document.length));
}

export function validWebhookPayerDocument(input: unknown): input is string {
  if (typeof input !== "string") return false;
  const document = cleanDocument(input);
  if (document.length === 11) {
    if (validCpf(document)) return true;
    return hasMask(document) && [...document].every((char) => /[0-9]/.test(char) || maskedCharacter(char, 11));
  }
  if (document.length === 14) {
    if (validCnpj(document)) return true;
    return hasMask(document) && [...document].every((char, index) => {
      if (maskedCharacter(char, 14)) return true;
      return index < 12 ? /[0-9A-Z]/.test(char) : /[0-9]/.test(char);
    });
  }
  return false;
}

export function holderMatches(ownerDocument: string, candidateInput: string): boolean {
  const candidate = cleanDocument(candidateInput);
  if (hasMask(candidate)) {
    if (candidate.length === ownerDocument.length) {
      const length = ownerDocument.length === 14 ? 8 : ownerDocument.length;
      for (let i = 0; i < length; i++) {
        const char = candidate[i]!;
        if (!maskedCharacter(char, candidate.length) && char !== ownerDocument[i]) return false;
      }
      return true;
    }
    return false;
  }
  if (ownerDocument.length === 11) return candidate === ownerDocument && validCpf(candidate);
  return candidate.length === 14 && validCnpj(candidate) && candidate.slice(0, 8) === ownerDocument.slice(0, 8);
}

export function documentsContradict(leftInput: string | null, rightInput: string | null): boolean {
  if (!leftInput || !rightInput) return false;
  const left = cleanDocument(leftInput);
  const right = cleanDocument(rightInput);
  if (left.length !== right.length) return !hasMask(left) && !hasMask(right);
  for (let i = 0; i < left.length; i++) {
    const a = left[i]!;
    const b = right[i]!;
    if (!maskedCharacter(a, left.length) && !maskedCharacter(b, right.length) && a !== b) return true;
  }
  return false;
}

export function holderContradicts(ownerDocument: string, candidateInput: string): boolean {
  const candidate = cleanDocument(candidateInput);
  if (candidate.length !== ownerDocument.length) return documentsContradict(ownerDocument, candidateInput);
  if (ownerDocument.length === 14) return documentsContradict(ownerDocument.slice(0, 8), candidate.slice(0, 8));
  return documentsContradict(ownerDocument, candidateInput);
}
