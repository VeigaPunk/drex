export type Direction = "in" | "out";
export type Kind = "pix" | "refund";
export type Source = "api" | "bcb_pix_webhook" | "open_finance" | "receipt" | "receipt_ocr";
export type Connector = "api" | "bcb_pix_webhook" | "open_finance" | "receipt";
export type TokenScope = "owner" | "read" | "ingest";

export interface Owner {
  id: string;
  document: string;
  document_type: "cpf" | "cnpj";
  name: string;
  created_at: string;
}

export interface Account {
  id: string;
  ispb: string;
  bank_name: string | null;
  branch: string | null;
  number: string | null;
  label: string | null;
  holder_document: string;
  connector: Connector;
  created_at: string;
  disconnected_at: string | null;
  last_ingest_at: string | null;
  pix_count: number;
  unconfirmed_count: number;
}

export interface Counterparty {
  name?: string | null;
  document?: string | null;
  ispb?: string | null;
  bank_name?: string | null;
  key?: string | null;
}

export interface CanonicalPixInput {
  e2e_id: string;
  direction: Direction;
  amount_cents: number;
  occurred_at: string;
  kind?: Kind;
  counterparty?: Counterparty | null;
  txid?: string | null;
  description?: string | null;
  refund_of?: string | null;
  holder_document?: string | null;
}

export interface NormalizedPixInput {
  e2e_id: string;
  direction: Direction;
  kind: Kind;
  amount_cents: number;
  occurred_at: string;
  occurred_ms: number;
  counterparty: Required<Counterparty>;
  txid: string | null;
  description: string | null;
  refund_of: string | null;
  holder_document?: string | null;
  raw: unknown;
}

export interface PixEntry {
  e2e_id: string;
  short_id: string;
  account_id: string;
  direction: Direction;
  kind: Kind;
  amount_cents: number;
  occurred_at: string;
  counterparty: Required<Counterparty>;
  txid: string | null;
  description: string | null;
  refund_of: string | null;
  source: Source;
  ingested_at: string;
  raw?: unknown;
  account?: Account;
  linked_unconfirmed?: UnconfirmedEntry | null;
}

export interface UnconfirmedEntry {
  id: string;
  account_id: string;
  external_id: string;
  direction: Direction;
  amount_cents: number;
  occurred_at: string;
  counterparty: Required<Counterparty>;
  description: string | null;
  source: Source;
  ingested_at: string;
  confirmed_by: string | null;
  confirmed_at: string | null;
}

export interface UnconfirmedInput {
  external_id: string;
  direction: Direction;
  amount_cents: number;
  occurred_at: string;
  occurred_ms: number;
  counterparty: Required<Counterparty>;
  description: string | null;
  raw: unknown;
}

export interface UnconfirmedRow {
  id: string;
  account_id: string;
  external_id: string;
  direction: Direction;
  amount_cents: number;
  occurred_at: string;
  occurred_ms: number;
  counterparty_name: string | null;
  counterparty_document: string | null;
  counterparty_ispb: string | null;
  counterparty_bank_name: string | null;
  counterparty_key: string | null;
  description: string | null;
  source: Source;
  ingested_at: string;
  confirmed_by: string | null;
  confirmed_at: string | null;
  raw: string | null;
}

export interface OwnerRow extends Owner {}
export interface AccountRow extends Omit<Account, "pix_count" | "unconfirmed_count"> {
  owner_id: string;
}

export interface PixRow {
  e2e_id: string;
  short_id: string;
  account_id: string;
  direction: Direction;
  kind: Kind;
  amount_cents: number;
  occurred_at: string;
  occurred_ms: number;
  counterparty_name: string | null;
  counterparty_document: string | null;
  counterparty_ispb: string | null;
  counterparty_bank_name: string | null;
  counterparty_key: string | null;
  txid: string | null;
  description: string | null;
  refund_of: string | null;
  source: Source;
  ingested_at: string;
  raw: string | null;
}

export interface ReadFilters {
  direction?: Direction;
  kind?: Kind;
  account_id?: string;
  from_ms?: number;
  to_ms?: number;
  min_cents?: number;
  max_cents?: number;
  counterparty_document?: string;
  q?: string;
}

export interface Page {
  items: PixEntry[];
  next_cursor: string | null;
}

export interface IngestResult {
  e2e_id?: string;
  id?: string;
  status: "created" | "duplicate" | "merged" | "unconfirmed" | "rejected";
  reason?: "invalid_item" | "invalid_e2e_id" | "invalid_amount" | "invalid_timestamp" | "conflict" | "holder_mismatch" | "not_pix" | "not_settled" | "unsupported_currency";
  confirmed_by?: string;
  confirms?: string;
  repaired?: boolean;
  message?: string;
  entry?: Omit<PixEntry, "ingested_at"> & { ingested_at?: string };
}

export interface AuthContext {
  owner_id: string;
  scope: TokenScope;
  account_id: string | null;
}
