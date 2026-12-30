const errorResponses = {
  "400": { description: "Invalid request", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
  "401": { description: "Unauthorized", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
  "403": { description: "Forbidden", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
  "404": { description: "Not found", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
  "409": { description: "Conflict or ambiguous_id", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
  "413": { description: "payload_too_large", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
  "422": { description: "holder_mismatch, invalid_document or unparseable_receipt", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
  "500": { description: "internal", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
  "415": { description: "unsupported_media_type — receipts are accepted only as text/plain or application/json", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
};

const filterParameters = [
  { name: "direction", in: "query", schema: { type: "string", enum: ["in", "out"] } },
  { name: "kind", in: "query", schema: { type: "string", enum: ["pix", "refund"] } },
  { name: "account_id", in: "query", schema: { type: "string" } },
  { name: "from", in: "query", description: "Inclusive RFC 3339 timestamp or America/Sao_Paulo civil day", schema: { type: "string" } },
  { name: "to", in: "query", description: "Exclusive timestamp, or inclusive civil day", schema: { type: "string" } },
  { name: "min_cents", in: "query", schema: { type: "integer", minimum: 0 } },
  { name: "max_cents", in: "query", schema: { type: "integer", minimum: 0 } },
  { name: "counterparty_document", in: "query", schema: { type: "string" } },
  { name: "q", in: "query", description: "Case/accent-insensitive substring", schema: { type: "string" } },
];
const pageParameters = [
  { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 500, default: 50 } },
  { name: "cursor", in: "query", schema: { type: "string" } },
];
const jsonBody = (schema: object) => ({ required: true, content: { "application/json": { schema } } });
const jsonResponse = (schema: object, description = "Success") => ({ "200": { description, content: { "application/json": { schema } } }, ...errorResponses });
const secured = [{ bearerAuth: [] }];
const bcbWebhookOperation = {
  summary: "Banco Central API Pix webhook and documented PSP variants",
  description: "Register the URL without /pix; callbacks are accepted both here and with one /pix suffix. Query strings are ignored. An empty body returns 200 with zero results. JSON envelopes: {pix:[...]}, a root array, one information string containing an envelope (never recursively parsed), one flat Pix object, {devolucoes:[...]}, or {info:[...]} for a 200 empty result. valor is a string with exactly two decimals after a dot or comma; ids accept endToEndId/endToendId/e2edId and txid accepts txid/txId. Only REALIZADO sent Pix become out entries; sent-Pix markers without tipo and all their refunds are rejected. The 1000 cap counts Pix plus nested devolucoes before preparation. A rejected parent rejects every nested refund, and a refund flows opposite its parent (a same-direction existing parent causes conflict). Refund raw omits sibling devolucoes. Payer identity is mapped when supplied and valid; direct and contaBanco.codigoBanco values supply counterparty.ispb only when exactly one distinct eight-digit value is present. Nested refunds never receive a counterparty. Root devolucoes items are rejected invalid_item because their direction is unknown without the original Pix.",
  parameters: [{ name: "ingest_token", in: "path", required: true, schema: { type: "string" } }],
  requestBody: { required: false, content: { "application/json": { schema: { oneOf: [{ type: "object" }, { type: "array", items: { type: "object" } }] } } } },
  responses: jsonResponse({ $ref: "#/components/schemas/IngestResponse" }),
};

export const openApiDocument = {
  openapi: "3.1.0",
  info: { title: "DREX API", version: "1.0.0", description: "Append-only Pix history across one owner's bank accounts." },
  components: {
    securitySchemes: { bearerAuth: { type: "http", scheme: "bearer", description: "drx_owner_, drx_read_ or drx_ingest_ token" } },
    schemas: {
      Error: { type: "object", required: ["error"], properties: { error: { type: "object", required: ["code", "message", "details"], properties: { code: { type: "string" }, message: { type: "string" }, details: { type: "object" } } } } },
      Owner: { type: "object", required: ["id", "document", "document_type", "name", "created_at"], properties: { id: { type: "string" }, document: { type: "string" }, document_type: { type: "string", enum: ["cpf", "cnpj"] }, name: { type: "string" }, created_at: { type: "string", format: "date-time" } } },
      Account: { type: "object", properties: { id: { type: "string" }, ispb: { type: "string", pattern: "^\\d{8}$" }, bank_name: { type: ["string", "null"] }, branch: { type: ["string", "null"] }, number: { type: ["string", "null"] }, label: { type: ["string", "null"] }, holder_document: { type: "string" }, connector: { type: "string", enum: ["api", "bcb_pix_webhook", "open_finance", "receipt"] }, created_at: { type: "string" }, disconnected_at: { type: ["string", "null"] }, last_ingest_at: { type: ["string", "null"] }, pix_count: { type: "integer" }, unconfirmed_count: { type: "integer" } } },
      PixEntry: { type: "object", required: ["e2e_id", "short_id", "account_id", "direction", "kind", "amount_cents", "occurred_at", "counterparty", "source", "ingested_at"], properties: { e2e_id: { type: "string", pattern: "^[ED][0-9A-Z]{8}[0-9]{12}[A-Za-z0-9]{11}$" }, short_id: { type: "string" }, account_id: { type: "string" }, direction: { type: "string", enum: ["in", "out"] }, kind: { type: "string", enum: ["pix", "refund"] }, amount_cents: { type: "integer", exclusiveMinimum: 0 }, occurred_at: { type: "string", format: "date-time" }, counterparty: { type: "object", properties: { name: { type: ["string", "null"] }, document: { type: ["string", "null"] }, ispb: { type: ["string", "null"] }, bank_name: { type: ["string", "null"] }, key: { type: ["string", "null"] } } }, txid: { type: ["string", "null"] }, description: { type: ["string", "null"] }, refund_of: { type: ["string", "null"] }, source: { type: "string", enum: ["api", "bcb_pix_webhook", "open_finance", "receipt", "receipt_ocr"] }, ingested_at: { type: "string" }, raw: {}, linked_unconfirmed: { oneOf: [{ $ref: "#/components/schemas/UnconfirmedEntry" }, { type: "null" }] } } },
      UnconfirmedEntry: { type: "object", required: ["id", "account_id", "external_id", "direction", "amount_cents", "occurred_at", "counterparty", "description", "source", "ingested_at", "confirmed_by", "confirmed_at"], properties: { id: { type: "string" }, account_id: { type: "string" }, external_id: { type: "string" }, direction: { type: "string", enum: ["in", "out"] }, amount_cents: { type: "integer" }, occurred_at: { type: "string", format: "date-time" }, counterparty: { type: "object" }, description: { type: ["string", "null"] }, source: { type: "string" }, ingested_at: { type: "string" }, confirmed_by: { type: ["string", "null"] }, confirmed_at: { type: ["string", "null"] } } },
      IngestResponse: { type: "object", properties: { results: { type: "array", items: { type: "object", properties: { e2e_id: { type: "string" }, id: { type: "string" }, confirmed_by: { type: "string" }, confirms: { type: "string", description: "Unconfirmed id automatically linked by this created history entry" }, repaired: { type: "boolean", description: "True only when receipt OCR repair changed the e2e_id" }, status: { type: "string", enum: ["created", "duplicate", "merged", "unconfirmed", "rejected"] }, reason: { type: "string", enum: ["invalid_item", "invalid_e2e_id", "invalid_amount", "invalid_timestamp", "conflict", "holder_mismatch", "not_pix", "not_settled", "unsupported_currency"] }, message: { type: "string" }, entry: { type: "object", description: "Normalized PixEntry for receipt ingest; dry runs omit ingested_at" } } } }, created: { type: "integer" }, duplicate: { type: "integer" }, merged: { type: "integer" }, unconfirmed: { type: "integer" }, rejected: { type: "integer" } } },
    },
  },
  paths: {
    "/healthz": { get: { summary: "Health check", responses: jsonResponse({ type: "object" }) } },
    "/openapi.json": { get: { summary: "This OpenAPI document", responses: jsonResponse({ type: "object" }) } },
    "/v1/agent": { get: { summary: "AI agent orientation manifest", responses: jsonResponse({ type: "object" }) } },
    "/v1/banks": { get: { summary: "Search 837 BCB Pix participants (2026-12-07); exact ISPB/short-name matches rank first and at most 50 items are returned", parameters: [{ name: "q", in: "query", schema: { type: "string" } }], responses: jsonResponse({ type: "object" }) } },
    "/v1/owners": { post: { summary: "Create an owner and show its owner token once; without admin, proxied or non-loopback requests receive 403", requestBody: jsonBody({ type: "object", required: ["document", "name"], properties: { document: { type: "string" }, name: { type: "string" } }, additionalProperties: false }), responses: { "201": { description: "Created" }, ...errorResponses } } },
    "/v1/owner": {
      get: { summary: "Get current owner", security: secured, responses: jsonResponse({ $ref: "#/components/schemas/Owner" }) },
      delete: { summary: "Erase owner, accounts, tokens and entries", security: secured, responses: { "204": { description: "Deleted" }, ...errorResponses } },
    },
    "/v1/tokens": {
      post: { summary: "Create a read token", security: secured, requestBody: jsonBody({ type: "object", required: ["scope", "label"], properties: { scope: { type: "string", enum: ["read"] }, label: { type: "string" } }, additionalProperties: false }), responses: { "201": { description: "Created" }, ...errorResponses } },
      get: { summary: "List token metadata without secrets", security: secured, responses: jsonResponse({ type: "object" }) },
    },
    "/v1/tokens/{id}": { delete: { summary: "Revoke a token", security: secured, parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "204": { description: "Deleted" }, ...errorResponses } } },
    "/v1/accounts": {
      post: { summary: "Attach an owner bank account", description: "Re-posting the identity of a disconnected account reconnects it with its history kept and a new ingest token; an already connected duplicate gets 409 conflict.", security: secured, requestBody: jsonBody({ type: "object", required: ["ispb", "holder_document"], properties: { ispb: { type: "string" }, branch: { type: "string" }, number: { type: "string" }, label: { type: "string" }, holder_document: { type: "string" }, connector: { type: "string", enum: ["api", "bcb_pix_webhook", "open_finance", "receipt"] } }, additionalProperties: false }), responses: { "201": { description: "Created or reconnected" }, ...errorResponses } },
      get: { summary: "List owner accounts", security: secured, responses: jsonResponse({ type: "object" }) },
    },
    "/v1/accounts/{id}/rotate-token": { post: { summary: "Rotate the account ingest token", security: secured, parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: jsonResponse({ type: "object" }) } },
    "/v1/accounts/{id}": { delete: { summary: "Disconnect an account, or physically purge it and its history with purge=1", security: secured, parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }, { name: "purge", in: "query", schema: { type: "string", enum: ["0", "1"], default: "0" } }], responses: { "204": { description: "Disconnected or purged" }, ...errorResponses } } },
    "/v1/ingest/pix": { post: { summary: "Ingest one canonical Pix item or a batch of at most 1000", security: secured, parameters: [{ name: "account_id", in: "query", schema: { type: "string" } }], requestBody: jsonBody({ type: "object" }), responses: jsonResponse({ $ref: "#/components/schemas/IngestResponse" }) } },
    "/v1/hooks/{ingest_token}": { post: bcbWebhookOperation },
    "/v1/hooks/{ingest_token}/pix": { post: bcbWebhookOperation },
    "/v1/ingest/open-finance": { post: { summary: "Ingest Open Finance Brasil Accounts API 2.5.1 transactions; non-E2E transactionIds become unconfirmed entries", security: secured, parameters: [{ name: "account_id", in: "query", schema: { type: "string" } }], requestBody: jsonBody({ type: "object", required: ["data"] }), responses: jsonResponse({ $ref: "#/components/schemas/IngestResponse" }) } },
    "/v1/ingest/receipt": { post: { summary: "Ingest receipt text only (text/plain or application/json); the server parses no PDF and performs no OCR; other media types receive 415", security: secured, parameters: [{ name: "account_id", in: "query", schema: { type: "string" } }, { name: "direction", in: "query", schema: { type: "string", enum: ["in", "out"] } }, { name: "dry_run", in: "query", description: "Owner token only: parse and return the would-be entry without storing anything; ingest tokens receive 403", schema: { type: "string", enum: ["0", "1"], default: "0" } }], requestBody: { required: true, content: { "text/plain": { schema: { type: "string" } }, "application/json": { schema: { type: "object", required: ["text"], properties: { text: { type: "string" }, direction: { type: "string", enum: ["in", "out"] }, ocr: { type: "boolean", description: "True when the client recognized this text from an image; the server never performs OCR" } } } } } }, responses: jsonResponse({ $ref: "#/components/schemas/IngestResponse" }) } },
    "/v1/pix": { get: { summary: "List Pix entries newest first", security: secured, parameters: [...filterParameters, ...pageParameters], responses: jsonResponse({ type: "object" }) } },
    "/v1/pix/{id}": {
      get: { summary: "Read all entries for a full E2E id or unambiguous suffix (minimum 6 characters), including raw, account and linked_unconfirmed", security: secured, parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", minLength: 6 } }], responses: jsonResponse({ type: "object" }) },
      delete: { summary: "Delete one full-id entry on an account so a faulty entry can be replaced", security: secured, parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", minLength: 32, maxLength: 32 } }, { name: "account_id", in: "query", required: true, schema: { type: "string" } }], responses: { "204": { description: "Deleted; any linked unconfirmed entry is open again" }, ...errorResponses } },
    },
    "/v1/log": { get: { summary: "Git-log-style text history", security: secured, parameters: [...filterParameters, ...pageParameters, { name: "format", in: "query", schema: { type: "string", enum: ["medium", "oneline"], default: "medium" } }], responses: { "200": { description: "Text log; X-Next-Cursor may be present", content: { "text/plain": { schema: { type: "string" } } } }, ...errorResponses } } },
    "/v1/summary": { get: { summary: "Aggregate filtered history", security: secured, parameters: [...filterParameters, { name: "group_by", in: "query", schema: { type: "string", enum: ["month", "day", "account", "counterparty", "direction"], default: "month" } }], responses: jsonResponse({ type: "object" }) } },
    "/v1/unconfirmed": { get: { summary: "List unconfirmed entries newest first", security: secured, parameters: [{ name: "account_id", in: "query", schema: { type: "string" } }, { name: "direction", in: "query", schema: { type: "string", enum: ["in", "out"] } }, { name: "from", in: "query", schema: { type: "string" } }, { name: "to", in: "query", schema: { type: "string" } }, { name: "state", in: "query", schema: { type: "string", enum: ["open", "confirmed", "all"], default: "open" } }, ...pageParameters], responses: jsonResponse({ type: "object" }) } },
    "/v1/unconfirmed/{id}/confirm": {
      post: { summary: "Manually link an open unconfirmed entry to an existing compatible history entry", security: secured, parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], requestBody: jsonBody({ type: "object", required: ["e2e_id"], properties: { e2e_id: { type: "string" } }, additionalProperties: false }), responses: jsonResponse({ $ref: "#/components/schemas/UnconfirmedEntry" }) },
      delete: { summary: "Unlink an unconfirmed entry without changing history", security: secured, parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: jsonResponse({ $ref: "#/components/schemas/UnconfirmedEntry" }) },
    },
    "/v1/export": { get: { summary: "Download the whole filtered history", security: secured, parameters: [...filterParameters, { name: "format", in: "query", schema: { type: "string", enum: ["jsonl", "csv", "json", "sqlite"], default: "jsonl" } }, { name: "include_raw", in: "query", schema: { type: "string", enum: ["0", "1"], default: "0" } }], responses: { "200": { description: "Export download", content: { "application/x-ndjson": {}, "text/csv": {}, "application/json": {}, "application/vnd.sqlite3": {} } }, ...errorResponses } } },
  },
} as const;
