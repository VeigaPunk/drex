# DREX contract (v1)

The single source of truth shared by the server (`server/`) and the Android app
(`android/`). Change it here first; both sides follow.

## What it is

A self-hostable API service that aggregates one person's or one company's Pix
history across every bank account they hold into a single SQLite file.

- **Owner**: one CPF or CNPJ. Everything hangs off it.
- **Account**: a bank account held by that same CPF/CNPJ, "plugged in" through a
  connector. Each account gets its own ingest token.
- **Pix entry**: one Pix movement seen from one account. Its identity is the
  `endToEndId` the Pix arrangement itself assigns (32 chars, `E…`), or the
  `rtrId` (`D…`) for a refund (devolução). That id plays the role a commit sha
  plays in git: it is not minted by DREX, it is the id the payment system
  already gave the transaction.
- History is **append-only**: entries are never edited. What a source wrote
  stays as written. The owner can take things away, never rewrite them:
  remove one entry (so that a wrong one from a faulty source can be replaced
  by the right one), purge one account with everything it holds (needed when
  the consent or purpose behind a connection ends), or erase the whole owner.

```
bank / PSP / aggregator / phone share-sheet
        │  (ingest token, per account)
        ▼
  ┌────────────────── DREX server ───────────────────┐
  │ adapters: canonical · BCB Pix webhook ·          │
  │           Open Finance transactions · receipt    │
  │                    │ normalize + dedupe on e2e   │
  │                    ▼                             │
  │              drex.db (SQLite)                    │
  │                    │                             │
  │ read: /v1/pix · /v1/log · /v1/summary · /v1/export│
  └──────────────────────────────────────────────────┘
        ▲ owner token            ▲ read-only token
   Android app                agent / scripts
```

## Conventions

- JSON, UTF-8, `snake_case`. Unknown fields in DREX's own request bodies and query strings are rejected (`400 invalid_request`). Payloads defined by someone else's specification (the API Pix webhook callback and Open Finance rows) tolerate unknown fields, which survive in `raw`.
- Money: integer **centavos** in `amount_cents` (always > 0; `direction` carries the sign). Currency is always BRL.
- Time: RFC 3339 in UTC (`2026-12-07T18:12:03Z`). Date-only filter values (`2026-12-07`) mean that civil day in `America/Sao_Paulo`.
- Documents: stored digits/characters only, no punctuation. CPF = 11 digits. CNPJ = 14 chars: 12 alphanumeric `[0-9A-Z]` + 2 numeric check digits (the alphanumeric CNPJ is live since July 2026). Check digits are validated for owner and account-holder documents.
- A **counterparty** document may be masked, as banks print it (`***.123.456-**`). It is stored exactly as received and never validated. To compare two documents: remove the punctuation `.`, `/`, `-` and spaces from both. If the lengths then differ, two unmasked documents contradict each other (a CPF is not a CNPJ), while a pair with a masked one is not comparable and does not contradict. With equal lengths compare position by position, where a mask character is a wildcard. Mask characters are every remaining character that is not `[0-9A-Za-z]` (`*`, `•`, …), and also `X`/`x` when the document has 11 positions (a CPF cannot contain a letter). Letters compare case-insensitively.
- Auth: `Authorization: Bearer <token>`. Tokens are shown once and stored as SHA-256 hashes.

| prefix        | scope  | can                                                        |
|---------------|--------|------------------------------------------------------------|
| `drx_owner_`  | owner  | everything for that owner                                  |
| `drx_read_`   | read   | every `GET` under the owner (agent export); nothing else   |
| `drx_ingest_` | ingest | push entries into exactly one account                      |

- Errors: `{"error":{"code":"snake_case_code","message":"human text","details":{}}}`.
  Codes: `invalid_request` 400, `unauthorized` 401, `forbidden` 403, `not_found` 404,
  `conflict` 409, `ambiguous_id` 409, `holder_mismatch` 422, `invalid_document` 422,
  `unparseable_receipt` 422, `payload_too_large` 413, `unsupported_media_type` 415,
  `internal` 500.
- Every response carries `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.
- Request bodies are at most 2 MB. The limit is enforced while reading, whatever `Content-Length` says.

## Objects

### Owner
```json
{"id":"own_…","document":"12345678909","document_type":"cpf","name":"Fulano de Tal","created_at":"…"}
```

### Account
```json
{
  "id":"acc_…","ispb":"18236120","bank_name":"NU PAGAMENTOS - IP",
  "branch":"0001","number":"1234567-8","label":"Nubank pessoal",
  "holder_document":"12345678909","connector":"receipt",
  "created_at":"…","disconnected_at":null,"last_ingest_at":null,"pix_count":0,"unconfirmed_count":0
}
```
`connector` ∈ `api | bcb_pix_webhook | open_finance | receipt`: how the owner
intends to feed this account. Informational; every ingest endpoint works for
every account.

### Pix entry
```json
{
  "e2e_id":"E18236120202612071812s0a1b2c3d4e",
  "short_id":"1b2c3d4e",
  "account_id":"acc_…",
  "direction":"out",
  "kind":"pix",
  "amount_cents":15000,
  "occurred_at":"2026-12-07T18:12:03Z",
  "counterparty":{"name":"MARIA DA SILVA","document":"***.123.456-**","ispb":"60701190","bank_name":"ITAÚ UNIBANCO S.A.","key":null},
  "txid":null,
  "description":"almoço",
  "refund_of":null,
  "source":"receipt",
  "ingested_at":"…"
}
```
- `e2e_id`: `^[ED][0-9A-Z]{8}[0-9]{12}[A-Za-z0-9]{11}$` (the pattern of the SPI message catalog, `pacs.008`/`pacs.004`): prefix, the 8-char **agent** that generated the id, `yyyyMMddHHmm` (UTC), 11 free chars. The agent is the ISPB of the payer's PSP, or, for a Pix initiated through Open Finance, the first 8 characters of the payment initiator's CNPJ (which may contain letters). It is therefore not always a bank and must never be required to match the account's ISPB. Stored verbatim, case-sensitive. The 12 timestamp digits must form a real date and time.
- `short_id`: the last 8 characters of `e2e_id`.
- `direction`: `in` (money arrived at the account) or `out`.
- `kind`: `pix` or `refund`. A refund is its own entry whose `e2e_id` is the `D…` return id and whose `refund_of` is the original `E…` id. Prefix and kind must agree: `E…` is `pix`, `D…` is `refund`; a mismatch is `rejected: invalid_e2e_id`. When `kind` is omitted on ingest it is derived from the prefix.
- `counterparty.*`, `txid`, `description`, `refund_of` are nullable. `refund_of` may only be set on a `refund` entry and must itself be an `E…` id.
- `source` ∈ `api | bcb_pix_webhook | open_finance | receipt | receipt_ocr`: how the entry was created. `receipt_ocr` marks a receipt whose text came from optical recognition of an image, so its `e2e_id` may contain a misread character.
- Identity is `(e2e_id, account_id)`: a transfer between two of the owner's own accounts is two entries sharing one `e2e_id`, one `out` and one `in`.
- The original payload is kept as `raw` and returned only by `GET /v1/pix/{id}` and by exports called with `include_raw=1`.

### Unconfirmed entry
A Pix movement reported by a source that cannot supply its `endToEndId`. The
Open Finance Brasil Accounts API is such a source: it marks a row as Pix but
carries only the bank's own `transactionId`. An unconfirmed entry is **not**
part of the history and never appears in `/v1/pix`, `/v1/log` or `/v1/summary`.
It is a to-do: this movement exists, its id is not known yet. DREX never
mints an id for it.
```json
{
  "id":"unc_…","account_id":"acc_…","external_id":"<the source's transaction id>",
  "direction":"out","amount_cents":15000,"occurred_at":"2026-12-07T18:12:03Z",
  "counterparty":{"name":null,"document":"12345678000195","ispb":"60701190","bank_name":"ITAÚ UNIBANCO S.A.","key":null},
  "description":"PIX ENVIADO","source":"open_finance","ingested_at":"…",
  "confirmed_by":null,"confirmed_at":null
}
```
- Identity is `(account_id, external_id)`; ingesting it again is a `duplicate`.
- `confirmed_by` is the `e2e_id` of the history entry that confirmed it. Confirmation is only this link: it changes nothing in the history entry. What the unconfirmed entry knows (for Open Finance: the counterparty's full document and bank) is read through the link, as `linked_unconfirmed` on `GET /v1/pix/{id}`.
- **Automatic confirmation** runs when an unconfirmed entry arrives and whenever a history entry is created. A history entry and an open unconfirmed entry match when they have the same account, direction and `amount_cents`, fall on the same `America/Sao_Paulo` civil day, and their counterparty documents do not contradict each other (masked characters are wildcards; a missing document on either side does not block). Each side links at most once. Among several candidates the one closest in time wins; a tie leaves the entry unconfirmed. Links are made as entries arrive and are never re-evaluated, so the outcome can depend on arrival order; a link the owner disagrees with is corrected through the manual endpoints.
- **Manual confirmation**: `POST /v1/unconfirmed/{id}/confirm`; **unlinking**, automatic or manual: `DELETE /v1/unconfirmed/{id}/confirm`.

## Ingest semantics

Every ingest endpoint returns `200`:
```json
{"results":[{"e2e_id":"E…","status":"created"}],"created":1,"duplicate":0,"merged":0,"unconfirmed":0,"rejected":0}
```
Per-item `status`:
- `created`: new entry.
- `duplicate`: `(e2e_id, account_id)` exists and nothing new was learned.
- `merged`: it exists; fields that were `null` were filled from this payload. `direction`, `amount_cents`, `occurred_at` and `kind` are never overwritten. A different `occurred_at` is **not** a conflict: sources report the time at different precision (a webhook to the millisecond, some receipts to the minute), so the stored value simply stays.
- `unconfirmed` with `id`: the source gave no `endToEndId`; an Unconfirmed entry was stored instead (see above). When automatic confirmation linked it at once, `confirmed_by` is present (owner token only, see below).
- `rejected` with `reason`: `invalid_item` (the item is not a well-formed item: a missing or mistyped field, an unknown value, or, in DREX's own canonical format, an unknown field; `message` says which), `invalid_e2e_id`, `invalid_amount` (zero, negative, or not a whole number of centavos), `invalid_timestamp`, `conflict` (same id, different amount or direction), `holder_mismatch`, `not_pix`, `not_settled`, `unsupported_currency`.

Optional fields on a result item, absent when they do not apply:
- `confirms`: `"unc_…"`, on a `created` item of any ingest endpoint whose new history entry automatically confirmed that unconfirmed entry.
- `repaired`: `true`, on a `/v1/ingest/receipt` item when the parser corrected a misread character in the `e2e_id` (only digits the pattern guarantees; see the receipt endpoint). The client should ask the user to check the id.
- `entry`: on `/v1/ingest/receipt` items (see that endpoint).

An ingest token is write-only, so a response to one never reveals stored data:
`confirms` and `confirmed_by` are omitted, `entry` holds only what was parsed
from that request (never the stored row), and `dry_run` is refused with `403`.
Those are for the owner token. A `duplicate` or `conflict` answer is all an
ingest source learns about an id it already had to know.

A batch is not atomic across items; each item is, and one bad item never fails
its neighbours. Only a request whose envelope is unusable (not JSON, `items` or
`pix` or `data` not an array, more than 1000 items, too large) is a `4xx` error.

Same-owner rule ("same attached sender"):
- `POST /v1/accounts` requires `holder_document`. A CPF must equal the owner's CPF. A CNPJ must share the owner's 8-char root (matriz and filiais count as the same owner). Otherwise `422 holder_mismatch`.
- Any ingest item may carry `holder_document` (possibly masked). If its visible characters contradict the owner document the item is `rejected: holder_mismatch`.
- The receipt parser applies the same test to the owner-side party printed on the receipt.

## Endpoints

### Meta (no auth)
- `GET /healthz` → `{"ok":true,"version":"…"}`
- `GET /openapi.json` → OpenAPI 3.1 for everything below.
- `GET /v1/agent` → agent manifest: what this service is, the Pix entry schema with field meanings, the read endpoints and filters, export formats, and example requests. Static JSON an agent can read first to orient itself.
- `GET /v1/banks?q=` → `{"items":[{"ispb":"18236120","name":"NU PAGAMENTOS - IP","short_name":"Nubank"}]}` from the bundled BCB participant list (`server/data/participants.json`, array of `{ispb,name,short_name}`; `short_name` nullable). `q` matches name, short name or ISPB, case- and accent-insensitive.

### Owner and tokens
- `POST /v1/owners` `{"document","name"}` → `201 {"owner":Owner,"token":"drx_owner_…"}`. If env `DREX_ADMIN_TOKEN` is set it must be sent as the bearer token; if unset the endpoint is open (single-user self-host on loopback; see "Server process" for when the token is mandatory). `409 conflict` when the document already exists.
- `GET /v1/owner` → Owner *(owner, read)*
- `DELETE /v1/owner` → `204`; erases the owner, accounts, tokens and all entries *(owner)*
- `POST /v1/tokens` `{"scope":"read","label":"my agent"}` → `201 {"id":"tok_…","scope":"read","label":"…","token":"drx_read_…","created_at":"…"}` *(owner)*
- `GET /v1/tokens` → `{"items":[{id,scope,label,created_at,last_used_at}]}` *(owner)*; lists the `read` tokens only and never returns secrets. Ingest tokens belong to their account and are managed there (rotate, disconnect).
- `DELETE /v1/tokens/{id}` → `204` *(owner)*; `404` for anything that is not one of the owner's `read` tokens.

### Accounts
- `POST /v1/accounts` `{"ispb","branch"?,"number"?,"label"?,"holder_document","connector"?}` → `201 {"account":Account,"ingest_token":"drx_ingest_…","webhook_url":"<public_url>/v1/hooks/<ingest_token>"}` *(owner)*. `ispb` must be 8 digits. `bank_name` is resolved from the participant list (an ISPB not in the list is allowed; `bank_name` is then `null`). `409 conflict` on a repeated `(ispb, branch, number)` that is still connected. If that account was disconnected with history kept, posting the same identity reconnects it instead: same `id` and entries, `disconnected_at` cleared, `label` (when given), `holder_document` and `connector` updated, and a fresh `ingest_token` (the old ingest token stays invalid).
- `GET /v1/accounts` → `{"items":[Account]}` *(owner, read)*
- `POST /v1/accounts/{id}/rotate-token` → `{"ingest_token","webhook_url"}` *(owner)*
- `DELETE /v1/accounts/{id}` → `204`. Disconnects: revokes the ingest token and sets `disconnected_at`. History stays. With `?purge=1` the account itself, its history entries and its unconfirmed entries are erased instead, physically, as for owner erasure. *(owner)*

### Ingest
All accept an ingest token. They also accept an owner token plus `?account_id=acc_…`.

- `POST /v1/ingest/pix`: canonical. One item or `{"items":[…]}` (max 1000).
  ```json
  {"e2e_id":"E…","direction":"out","amount_cents":15000,"occurred_at":"2026-12-07T18:12:03Z",
   "kind":"pix","counterparty":{"name":"…","document":"…","ispb":"…","key":"…"},
   "txid":null,"description":"…","refund_of":null,"holder_document":"…"}
  ```
  Required: `e2e_id`, `direction`, `amount_cents`, `occurred_at`. `source` = `api`.
- `POST /v1/hooks/{ingest_token}` and `POST /v1/hooks/{ingest_token}/pix`: the callback of the Banco Central **API Pix** webhook (specification 2.10.0) and the documented PSP variations below. `webhook_url` is always the first form, `<public_url>/v1/hooks/<ingest_token>`, with no `/pix`; register exactly that URL. A PSP that appends `/pix` reaches the second form. No other callback path is accepted: in particular, `/pix/pix` is `404`. Query strings on either form are ignored and are never logged or stored. An empty body answers `200` with zero results (Efí's registration test); a non-empty body that is not JSON is `400`. No bearer header is used (the token is the path secret; mTLS terminates at the reverse proxy). `source` = `bcb_pix_webhook`.
  - Accepted JSON envelopes, normalised before the 1000-item cap is applied to every Pix plus every nested `devolucoes` element, counted before any item is prepared: `{"pix":[…]}`; a top-level array; an object whose `information` is a JSON string containing an accepted envelope (C6, parsed once and never recursively unwrapped; the inner `horario`, never the outer `date_time`, supplies the time); one flat Pix object with an id field and `valor`; and a root `{"devolucoes":[…]}`. A root `{"info":[…]}` (Efí non-payment events) answers `200` with zero results. Any other envelope is `400`.
  - The id spelling is the first present of `endToEndId`, `endToendId`, `e2edId`; `txid` comes from `txid` or `txId`. Every `valor`, on a Pix or a refund, must be a string matching `^\d{1,10}\.\d{2}$` or `^\d{1,10},\d{2}$`. A JSON number, an integer string, thousands separators, or any other number of decimals is `rejected: invalid_amount`; no scale is guessed. A `horario` without an explicit offset is still `rejected: invalid_timestamp`.
  - An ordinary Pix is an `in` entry with `description` = `infoPagador`. Efí's `tipo: "SOLICITACAO"` is an `out` entry only when `status` is `REALIZADO`, with its counterparty taken from `gnExtras.favorecido`; every other sent-Pix status is skipped without a result. An item carrying `gnExtras.idEnvio` or `gnExtras.favorecido` without `tipo` is `rejected: invalid_item` (`sent-Pix fields without tipo; direction unknown`), and all of its refunds are rejected with it rather than guessed into a direction.
  - Incoming payer identity is retained when supplied as `pagador{nome, cpf|cnpj|cpfCnpj}` (including Efí's `gnExtras.pagador`), or Cielo's `detalhesPagador{nomePagador, documentoPagador, bancoPagador}`. It maps to `counterparty.name`, `.document` and, for Cielo, `.bank_name`. For a payer or `gnExtras.favorecido`, DREX collects the eight-digit values of both `codigoBanco` and `contaBanco.codigoBanco`; exactly one distinct value maps to `counterparty.ispb`, while differing values are ambiguous and produce `null`. Values that are not eight digits are ignored. A document must be a valid full or structurally valid masked CPF/CNPJ; an invalid document is dropped while the name is kept. Refunds always have a null counterparty.
  - `devolucoes` may be an array or one object, treated as a one-element list. Each `DEVOLVIDO` element is a `refund` keyed by `rtrId`, with `occurred_at` = `horario.liquidacao`, else `horario.solicitacao`. Its direction is `out` under a received (`in`) Pix and `in` under a sent (`out`) Pix: money always flows opposite to its parent. `EM_PROCESSAMENTO` and `NAO_REALIZADO` are skipped whatever else they lack. A malformed `devolucoes` value or element rejects only that refund while the parent is accepted.
  - If the parent is rejected by the adapter for any reason (a field type check, bad id, amount or timestamp), every nested refund is separately `rejected: invalid_item` (`parent Pix was rejected`) and none is stored. Independently, when a refund is ingested and its `refund_of` row already exists in the same account with the same direction, the refund is `rejected: conflict` and is not stored. A root refund-only notification is acknowledged with `200`, but every element is `rejected: invalid_item` with a direction-unknown message and nothing is stored: without the original Pix, a refund may be sent or received, so its direction cannot be inferred.
  - Unknown fields in the callback are tolerated and kept in `raw`. A refund's `raw` is `{pix: <parent without its devolucoes>, devolucao: <that refund>}`, so sibling refunds are not duplicated into every refund row. Delivery is not guaranteed by the specification and a PSP may resend, which the `duplicate` status absorbs. The webhook is registered per Pix key (`PUT /webhook/{chave}` at the PSP with `webhookUrl` = the account's `webhook_url`) and the standard API notifies only received Pix associated with a `txid`.
  - The secret in this URL also lives in the PSP's configuration and in any proxy access log outside DREX's control. It is a second factor; the PSP's mutual TLS at the proxy is the first. Rotate it with `rotate-token` if it leaks and register the new base URL.
- `POST /v1/ingest/open-finance`: body is an Open Finance Brasil *Accounts API* transactions response (`{"data":[…]}`, version 2.5.x) as that specification defines it. `source` = `open_finance`. Per row:
  - `type` other than `PIX` → `rejected: not_pix`.
  - `completedAuthorisedPaymentType` other than `TRANSACAO_EFETIVADA` → `rejected: not_settled` (pending and future rows can change id, date and amount).
  - Mapping: `creditDebitType` `CREDITO`/`DEBITO` → `in`/`out`; `transactionAmount.amount` (decimal string, never a float) → `amount_cents`, with `transactionAmount.currency` required to be `BRL`; `transactionDateTime` → `occurred_at`; `partieCnpjCpf` → `counterparty.document`; `codeISPB` → `counterparty.ispb` (never `partieCompeCode`); `transactionName` → `description`. The specification has no counterparty name, Pix key, `txid` or refund marker; those stay `null` and `kind` is `pix`.
  - The specification carries no `endToEndId`. If `transactionId` itself matches the `e2e_id` pattern (some institutions send it that way) the row becomes a normal history entry. Otherwise it becomes an Unconfirmed entry with `external_id` = `transactionId`.
- `POST /v1/ingest/receipt`: the **text** of a Pix receipt (comprovante). `text/plain`, or JSON `{"text":"…","direction":"in|out"?,"ocr":true|false?}`; any other content type is `415 unsupported_media_type`. The server reads no file formats: it parses no PDF and does no OCR. Whoever holds the receipt turns it into text first. The Android app does that on the phone, for a PDF's text layer and for an image alike, and sends `"ocr":true` when the text came from optical recognition. Optional `?direction=` override. `?dry_run=1` parses and validates without storing anything, so a client can show the parsed entry for confirmation first. Each result carries `entry`, the PixEntry written (or, on a dry run, the one that would be written, without `ingested_at`), next to its `status`. The parser must find at least the `e2e_id`, the amount and the date or it answers `422 unparseable_receipt`. `source` = `receipt`, or `receipt_ocr` when `ocr` is true. The text is at most 64 KB, else `413 payload_too_large`.
  - Id repair is narrow and deterministic: within the 12 timestamp characters, which the pattern guarantees are digits, `O`→`0`, `I`/`l`→`1`, `S`→`5`, `B`→`8`. Within the 8-character agent segment the same map applies only when `ocr` is true and the repaired value is an ISPB in the bank directory. The 11 free characters are never altered. A repaired item carries `repaired: true`.
  - The id is located by its shape under any label or none, not by the label's wording. Lines are joined only when every piece consists solely of id characters after any label, and the result is exactly 32 characters; a short run is never completed from another field or from `R$` text. An `EEID` prefix may be glued to the id. A 33-character OCR run is not shortened. Repeated copies of one id, including a dotted copy, are deduplicated; more than one distinct `E…` id is `422 unparseable_receipt` with `details.reason` = `ambiguous_ids`.
  - Receipt text is normalised to Unicode NFC first. A field label is a whole line, or is followed by `:`, a tab, or at least two spaces; a bare word prefix is not a label. `CLIENTE:` marks the payer only in the Banco do Brasil SISBB layout. Inside a party block, a name or institution continues over at most three following lines, and stops at another field, a label word followed by one space, a document (including `X` masks), an e-mail, a phone, or an agency/account shape. An unlabelled line ends a name as its institution only when the whole line is an institution (it starts with `Banco`/`BCO`, or is a known brand alone or followed by a company suffix such as `S.A.`, `IP` or `LTDA`) and no later institution line exists in the block; bank words inside a name, such as `INTERATIVA` or `PAGAMENTOS DIGITAIS`, stay part of the name. In a right-aligned text layer, the line above a label belongs to that label unless it sits directly under a value-less label or is separated by a blank line; an optional field whose ownership stays ambiguous is `null`. Side-by-side origin/destination columns are split at the run of two or more spaces nearest the column boundary. Only with `ocr:true`, one to three stray characters may precede a known label, and only on a line that is not already a label. A document with no visible digit is not owner evidence and is not stored as `holder_document`; an unformatted 11- or 14-digit run without a label is a counterparty document only when its CPF/CNPJ check digits are valid and it is not a key or account value. Owner fields come only from the owner's party data, never from a receipt footer; a description of `-` or `—` is `null`, and a section heading is not a description.
  - Dates may be `dd/mm/yyyy`, `dd-mm-yyyy`, a day with a month name, or ISO `yyyy-mm-dd`, with an optional printed time; candidates are considered in document order regardless of format. Receipt times are civil time in `America/Sao_Paulo`, except that an ISO time with `Z` or an explicit `±hh:mm` offset is honoured as written. A date printed without a time is local midnight. It takes the time from the next line only when that line's label is exactly `Hora`, `Horário`, `Hora do pagamento` or `Hora da transação` (accent- and case-insensitive); any other time, such as an emission or print time, is never borrowed.
  - Amounts use pt-BR punctuation. With an explicit `R$` prefix, centavos may be absent only when the number is followed by whitespace or the end of the line: `R$ 350` is 35000 cents and `R$ 1.200` is 120000 cents. `R$ 5O,00`, `R$ 1 592,99`, `R$ 1.592 ,99`, and `R$ 1.200` followed by `,50` on the next line are refused. An unprefixed number without centavos is not an amount. Labelled amounts fall into classes. Paid labels (`Valor pago`, `Valor do Pix`, `Valor da transação`, `Valor da transferência`, `Total pago`) win outright. Without a paid label, generic labels (`Valor`, `Total`, `Valor total`, `Valor do documento`, `Valor cobrado`) are used. `Valor original` and fee or adjustment labels (`Tarifa`, `Juros`, `Multa`, `Desconto`, `Encargos`, `Abatimento`, `IOF`) are never candidates. Within the chosen class, more than one distinct value is refused. Net-amount labels (`Valor recebido`, `Valor líquido`) may be after a fee, so one is used only when every other amount in the parsed region, labelled or not (including `Valor original` and any paid or generic label), carries the same value; only amounts on fee or adjustment label lines are excluded. Otherwise the receipt is refused. When none of these classes is printed, every `R$` amount in the parsed region is collected in document order and used only if all agree; otherwise the receipt is refused.
  - Direction normally comes from the side whose name or document matches the owner. When an `E…` id precedes a `Histórico de devoluções` heading (matched accent- and case-insensitively), the receipt is for that **original** Pix whether or not a readable `D…` id follows: the entry uses the `E…` id, `kind:pix`, and only the amount, time and parties before the heading. The refund is not stored because this history prints no refund amount or time of its own (`Valor original` still describes the original). Everything from the heading onward is ignored by field extraction.
  - A refund receipt has a `D…` id as its only id, or has an adjacent `E…` id whose label contains `original` or `devolução de`; it becomes `kind:refund`, with `refund_of` set to that labelled `E…` id or `null`. Its direction is never inferred from printed parties: without an explicit `direction`, the answer is `422 unparseable_receipt` with `details.reason` = `direction_unknown`. With an explicit direction, the counterparty is the printed party not matching the owner. A receipt whose only id is a `D…` id and whose only labelled amount is `Valor original` is refused even with an explicit direction, because the refund amount is not printed. If both an `E…` and a `D…` id are present in any other arrangement, the answer is `422 unparseable_receipt` with `details.reason` = `ambiguous_ids`, since choosing either transaction would guess what its amount and date describe.
  - When the owner side cannot be established and no `direction` was sent, the answer is `422 unparseable_receipt` with `details.reason` = `direction_unknown`, so a client can ask the user and send it again with `direction`.
  - Why no PDF on the server: a PDF parser turns a few hundred kilobytes of hostile input into gigabytes of memory, and a service holding everyone's history is the wrong place to take that risk for a convenience the client can provide.

### Read *(owner, read)*
Shared filters: `direction`, `kind`, `account_id`, `from`, `to` (inclusive start, exclusive end for timestamps; inclusive civil days for dates), `min_cents`, `max_cents`, `counterparty_document`, `q` (case/accent-insensitive substring over counterparty name, document, key, description, txid, e2e_id).

- `GET /v1/pix` + filters, `limit` (1–500, default 50), `cursor` → `{"items":[PixEntry],"next_cursor":"…"|null}`. Newest first (`occurred_at` desc, then `e2e_id`, `account_id`).
- `GET /v1/pix/{id}` → `{"entries":[PixEntry + raw + account + linked_unconfirmed]}`. `{id}` is a full `e2e_id` or a suffix of at least 6 chars. One `e2e_id` can yield two entries (own-account transfer). `linked_unconfirmed` is the UnconfirmedEntry that entry confirmed, or `null`. A suffix matching more than one distinct `e2e_id` → `409 ambiguous_id` with `details.candidates`.
- `DELETE /v1/pix/{e2e_id}?account_id=acc_…` *(owner only)* → `204`. Removes that one entry; needs the full id and the account. An unconfirmed entry linked to it becomes open again.
- `GET /v1/log` + filters, `limit`, `cursor`, `format=medium|oneline` → `text/plain`, git-log style, amounts and times rendered pt-BR in `America/Sao_Paulo`:
  ```
  pix E18236120202612071812s0a1b2c3d4e (out)
  Account: Nubank pessoal · NU PAGAMENTOS - IP 0001/1234567-8
  To:      MARIA DA SILVA <***.123.456-**> · ITAÚ UNIBANCO S.A.
  Date:    2026-12-07 15:12:03 -03:00

      R$ 150,00  almoço
  ```
  A refund, here an incoming one, adds one line after `Account:`:
  ```
  refund D60701190202612081530r9Xk2LmQ7pZ (in)
  Account: Nubank pessoal · NU PAGAMENTOS - IP 0001/1234567-8
  Refund-of: E18236120202612071812s0a1b2c3d4e
  From:    MARIA DA SILVA <***.123.456-**> · ITAÚ UNIBANCO S.A.
  Date:    2026-12-08 12:30:10 -03:00

      R$ 150,00
  ```
  Rules for the parts that can be missing: the account line is `<label> · <bank name> <branch>/<number>`, without `<label> · ` when there is no label, with the ISPB in place of an unknown bank name, and without ` <branch>/<number>` when both are absent; the party line is `<name or ->`, then ` <document>` in angle brackets when there is one, then ` · <bank name>` when there is one; the last line is the amount, then two spaces and the description when there is one. Blocks are separated by one blank line. Oneline:
  ```
  1b2c3d4e 2026-12-07 15:12 - R$ 150,00 MARIA DA SILVA [Nubank pessoal]
  ```
  with `+` for `in`, `-` for `out`, and the first column the `short_id`; the party is the counterparty name, else its document, else `-`; the bracket holds the account label, else its bank name, else its ISPB. The next cursor, if any, is in the `X-Next-Cursor` response header. Control characters and Unicode bidirectional controls in any printed field are replaced with `?`, since the text is meant for a terminal and the fields come from third parties.
- `GET /v1/summary` + filters, `group_by=month|day|account|counterparty|direction` (default `month`) → `{"groups":[{"key":"2026-12","in_cents":0,"out_cents":15000,"count":1}],"total":{"in_cents":0,"out_cents":15000,"count":1}}`. `month`/`day` keys are `America/Sao_Paulo` civil periods.
- `GET /v1/unconfirmed` + `account_id`, `direction`, `from`, `to`, `state=open|confirmed|all` (default `open`), `limit`, `cursor` → `{"items":[UnconfirmedEntry],"next_cursor":"…"|null}`, newest first.
- `POST /v1/unconfirmed/{id}/confirm` `{"e2e_id":"E…"}` *(owner only)* → the UnconfirmedEntry, now linked. The history entry must exist on the same account with the same direction and `amount_cents` and not be linked already, else `409 conflict`.
- `DELETE /v1/unconfirmed/{id}/confirm` *(owner only)* → the UnconfirmedEntry, open again. `409 conflict` when it is not linked.
- `GET /v1/export` + filters, `format=jsonl|csv|json|sqlite`, `include_raw=0|1` → the whole filtered history as a download (no pagination):
  - `jsonl`: one PixEntry per line, with the nested `account` (`id,ispb,bank_name,branch,number,label`) inlined so each line stands alone.
  - `json`: `{"owner":Owner,"accounts":[…],"pix":[…],"unconfirmed":[…],"exported_at":"…"}` (`accounts` is always every account of the owner, so an entry's `account_id` resolves whatever the filters; `unconfirmed` holds the open ones matching the account, direction and date filters).
  - `csv`: flat columns `e2e_id,short_id,occurred_at,direction,kind,amount_cents,amount,account_id,account_label,account_ispb,account_bank_name,counterparty_name,counterparty_document,counterparty_ispb,counterparty_bank_name,counterparty_key,txid,description,refund_of,source` (`amount` is decimal reais, `150.00`). A text cell that starts with `=`, `+`, `-`, `@`, tab or carriage return is prefixed with `'`, so a spreadsheet does not run a payer's message as a formula. There is no `raw` column; `include_raw` does not apply.
  - `sqlite`: a standalone SQLite file with that owner's `owners`, `accounts`, `pix` and `unconfirmed` rows only (no tokens). Filters narrow `pix` alone: `accounts` and `unconfirmed` are complete, open and confirmed rows with their links, so a link can point at an entry the filters left out.
  - `jsonl` and `csv` hold history entries only.

## Database file

One SQLite file (`DREX_DB`, default `./drex.db`), WAL mode. Tables:
`owners`, `accounts`, `pix`, `unconfirmed`, `tokens`, `meta(schema_version)`. The `pix` table
is the product: flat columns mirroring the Pix entry fields
(`counterparty_name`, `counterparty_document`, …), `raw` as JSON text, primary
key `(e2e_id, account_id)`, so `sqlite3 drex.db "select * from pix"` is a
usable interface on its own.

## Server process

`drex serve` (env: `DREX_DB`, `DREX_HOST` default `127.0.0.1`, `PORT`
default `8080`, `DREX_ADMIN_TOKEN`, `DREX_PUBLIC_URL` used to build
`webhook_url`). It listens on loopback by default because it is meant to sit
behind a reverse proxy that terminates TLS and, for the webhook path, the
PSP's mutual TLS. `drex log [--oneline] [--owner <document>] [filters…]`
prints the same text as `GET /v1/log` straight from the database file, and
`drex log --json` the same document as `GET /v1/pix`. An invalid command line
exits with 2, any other failure with 1.

`DREX_ADMIN_TOKEN` is mandatory, and the server refuses to start without
it, whenever `DREX_HOST` is not a loopback address or `DREX_PUBLIC_URL`
is set: an instance others can reach must not let strangers create owners.
When no admin token is set, `POST /v1/owners` additionally answers `403` to
any request that arrived through a proxy (a `Forwarded` or `X-Forwarded-*`
header) or names a non-loopback `Host`, which covers a loopback instance put
behind a proxy without the rest of the configuration. Without
`DREX_PUBLIC_URL`, `webhook_url` is built from the request's host, which
is only right for local use.

Erasure (owner, account purge) removes the rows at once and then scrubs the
SQLite file: the database runs with `secure_delete` on, and the server
checkpoints the WAL and runs `VACUUM`. If another connection is reading the
file at that moment the scrub cannot finish; the server answers `204` without
waiting and retries in the background with growing pauses, never blocking
requests while it waits, and again at startup when a scrub was left pending,
until it does. Removing a single entry relies on `secure_delete` and a
checkpoint that never waits, and triggers no `VACUUM`. An export never keeps a read
transaction open while a slow client reads, so it cannot hold a scrub back.
This covers the SQLite file only. Copies in backups, filesystem snapshots and
copy-on-write or flash storage are the deployer's to handle.

The server writes no request log. If one is added, it must never contain a
bearer token or the token segment of a webhook path. A token's `last_used_at`
moves only on a request that token actually authenticated.
