# Asaas — reconnaissance for DREX

Scope: one institution, Asaas. Read-only desk research; no credentials were used and no
production API was called. All URLs were fetched on 2026-12-08 unless a different date is
stated. Portuguese field names are quoted verbatim.

**Bottom line.** Asaas is a payment institution (ISPB `19540550`) that serves PF, MEI and PJ.
It does **not** expose the Banco Central API Pix: its Pix surface is the proprietary `/v3`
API, authenticated with an `access_token` API key (no OAuth scopes, no client certificate).
Its webhook is **its own envelope**, not the BCB `{"pix":[...]}` body: it posts
`{id, event, dateCreated, payment|transfer|...}` to an arbitrary URL registered through
`POST /v3/webhooks`, authenticated by the `asaas-access-token` header (plus an optional source-IP
allowlist), with no HMAC and no mTLS. The best DREX source is
`GET /v3/pix/transactions`, which carries `endToEndIdentifier`; its schema also has
`externalAccount` (counterparty) for both directions, though the CREDIT-side semantics are
unverified. Outgoing Pix additionally has `/v3/transfers` and the
`TRANSFER_*` webhook. The statement API has no `endToEndIdentifier` and no structured
counterparty. Open Finance is not a data path: Asaas participates as an account-holding
institution and says it is not obliged to share customer data at this time.

## 1. Identity

| Item | Value | Source |
|---|---|---|
| BCB participant name | `ASAAS IP S.A.` (short name `Asaas`) | `server/data/participants.json` in the DREX repo; BCB participant list page <https://www.bcb.gov.br/estabilidadefinanceira/participantes> |
| ISPB | `19540550` | `server/data/participants.json` (the same 8 digits are the CNPJ root below) |
| Legal name on asaas.com footer (2026-12-08) | `ASAAS Gestão Financeira Instituição de Pagamento S.A.` | <https://www.asaas.com/> (footer) |
| CNPJ on asaas.com footer | `19.540.550/0001-21` | <https://www.asaas.com/> (footer) |
| Institution type | Payment institution (IP), not a bank; account is a payment account ("conta digital") | <https://www.asaas.com/>; <https://docs.asaas.com/docs/pix> |

The BCB participant snapshot and the site footer disagree on the legal name but agree on the
CNPJ root `19540550`, which is also the ISPB. Treat them as the same Pix participant; the
current registered legal name is listed under Unverified. No second Asaas ISPB appears in
`server/data/participants.json`. A press report of an Asaas authorization as a
Sociedade de Crédito Direto (SCD) does not establish a separate Pix participant or ISPB
(<https://www.latamfintech.co/articles/asaas-plataforma-de-gestion-de-finanzas-empresariales-recibe-autorizacion-como-sociedad-de-credito-directo-en-brasil>);
that is an unverified point below.

**Segments: both personal and company.** Asaas accepts PF, MEI and PJ accounts:

- Pix key limits are **5 keys for pessoa física** and **20 for pessoa jurídica**
  (<https://docs.asaas.com/docs/pix>).
- The fee help center distinguishes **Pessoa Física (PF) and MEI** from **Pessoa Jurídica (PJ)**
  (<https://central.ajuda.asaas.com/hc/pt-br/articles/32059618254875-Como-funcionam-as-taxas-e-a-gratuidade-para-transfer%C3%AAncias-Pix-no-Asaas>).
- The Pix receipt article explicitly covers both PF and PJ accounts
  (<https://central.ajuda.asaas.com/hc/pt-br/articles/56250406477083-Consigo-alterar-o-nome-que-aparece-no-comprovante-do-Pix>).
- The pricing page has a "Pessoa física" row for Pix payments/transfers and a "Pessoa jurídica"
  row (<https://asaas.com.br/precos-e-taxas>).

The product is business-oriented (the site headline is "Conta digital PJ"), but the account and
API are not documented as CNPJ-only; the docs describe PF key limits and PF fees. See
Unverified for whether a PF account can enable the API in practice.

## 2. Banco Central API Pix (receiving side)

### 2.1 Is it offered?

**No.** Asaas's public Pix reference lists only proprietary operations: Pix keys of the
account, static QR codes, external key lookup, payment by QR code, Pix transactions, Pix
Automático and Pix Recorrente. It does not contain the BCB API Pix endpoints `/cob`, `/cobv`
or `/webhook/{chave}`, and the reference index has no "API Pix" product
(<https://docs.asaas.com/reference/pix-1>; full index <https://docs.asaas.com/reference/llms.txt>).
Receiving is done through Asaas's own charges (`/v3/payments`), keys
(`POST /v3/pix/addressKeys`) and static QR codes
(<https://docs.asaas.com/docs/pix>).

Consequences: there are **no BCB OAuth scopes**, no BCB client certificate, no BCB
`PUT /webhook/{chave}` registration, and no BCB sandbox. Asaas uses one API key in the
`access_token` header and its own sandbox. This is the account-holder API; Asaas's
BaaS/white-label PSP product was not surveyed (see Unverified).

### 2.2 Who can get credentials, and how

- **Who:** PF, MEI and PJ account holders. Pix keys can be created only after the account is
  **100% approved and the liveness check (prova de vida) is done**
  (<https://docs.asaas.com/docs/pix>).
- **How:** create an Asaas account, complete approval and commercial data, then generate an
  API key in the web interface at **Integrações > Chaves API**. The key cannot be generated in
  the mobile app; only an **administrator** user can create it; the registration must be fully
  approved; commercial activity and revenue/turnover must be filled in; and the generation
  must be confirmed with **Token App or SMS**
  (<https://central.ajuda.asaas.com/hc/pt-br/articles/58752320789019-Quais-s%C3%A3o-os-requisitos-para-gerar-uma-chave-de-API-no-Asaas>;
  <https://docs.asaas.com/docs/chaves-de-api>).
- **Contract:** no separate developer contract is documented; the API key belongs to the
  account. There is no OAuth consent screen and no scope selection.
- **Certificate:** none for API calls. The API accepts TLS 1.2 and 1.3
  (<https://docs.asaas.com/docs/autentica%C3%A7%C3%A3o-1>).

### 2.3 Authentication of API calls

Every call sends:

```http
access_token: <API key>
User-Agent: <application name>
Content-Type: application/json
```

The `access_token` header is mandatory. `User-Agent` is mandatory for new root accounts created
from 2024-06-13. Sandbox and production keys differ. There are no OAuth scopes
(<https://docs.asaas.com/docs/autentica%C3%A7%C3%A3o-1>). Up to 10 API keys per account; a key
unused for 3 months is disabled, and after 6 months it expires permanently
(<https://docs.asaas.com/docs/chaves-de-api>).

### 2.4 Webhook registration

Asaas webhooks are registered per account, not per Pix key:

- Web interface, or programmatically `POST /v3/webhooks`; up to **10 webhooks per account**
  (<https://docs.asaas.com/docs/criar-novo-webhook-pela-api>).
- Request fields include `name`, `url`, `email`, `enabled`, `interrupted`, `apiVersion`,
  `authToken`, `sendType` and `events`
  (<https://docs.asaas.com/docs/criar-novo-webhook-pela-api>).
- `authToken` is 32–255 characters, no whitespace, must not be a simple sequence and must not be
  an Asaas API key. If omitted, Asaas generates one and returns it only in the creation
  response (<https://docs.asaas.com/reference/criar-novo-webhook>).
- `sendType` is `SEQUENTIALLY` (preserves order) or `NON_SEQUENTIALLY` (parallel, no order
  guarantee) (<https://docs.asaas.com/docs/criar-novo-webhook-pela-api>).
- The callback URL is an arbitrary public URL chosen by the customer. There is no fixed
  `/pix` path suffix and no per-key URL.

### 2.5 Callback authentication

The only documented application-level authentication is a header:

```http
asaas-access-token: <the authToken configured on the webhook>
```

Asaas sends that value on every notification; the receiver must validate it
(<https://docs.asaas.com/docs/sobre-os-webhooks>). Asaas also publishes four production source
IPs for optional firewall allowlisting: `52.67.12.206`, `18.230.8.159`, `54.94.136.112`,
`54.94.183.101` (<https://docs.asaas.com/docs/ips-oficiais-do-asaas>). Sandbox may use other
IPs.

**No HMAC signature and no mutual TLS are documented.** The header token is the authentication;
the IP allowlist is an optional network restriction, not a cryptographic proof. This is a
deviation from banks that sign webhooks or require mTLS.

### 2.6 Retry behaviour

- Delivery is **at least once**; the same event may arrive more than once
  (<https://docs.asaas.com/docs/sobre-os-webhooks>).
- Retries use progressive intervals. **Only HTTP 200** counts as success; `201`, `204`, `3xx`,
  `4xx` and `5xx` are failures, and redirects are not followed
  (<https://docs.asaas.com/docs/fila-pausada>).
- After **15 consecutive failures** the queue for that webhook configuration is interrupted;
  new events are still generated but not delivered. Stored events are deleted after **14 days**
  (<https://docs.asaas.com/docs/fila-pausada>;
  <https://docs.asaas.com/docs/sobre-os-webhooks>).
- The queue can be reactivated through the panel or API
  (<https://docs.asaas.com/docs/fila-pausada>).

### 2.7 Deviation from the standard BCB callback body

The Asaas webhook is **not** the BCB format. Its envelope is:

```json
{
  "id": "evt_05b708f961d739ea7eba7e4db318f621&368604920",
  "event": "TRANSFER_CREATED",
  "dateCreated": "2024-06-12 16:45:03",
  "account": {"id": "47ed0d25-f9fb-4b35-b23a-d8895caf92b7", "ownerId": null},
  "transfer": {
    "object": "transfer",
    "id": "777eb7c8-b1a2-4356-8fd8-a1b0644b5282",
    "status": "PENDING",
    "effectiveDate": null,
    "endToEndIdentifier": null,
    "type": "BANK_ACCOUNT",
    "value": 1000,
    "netValue": 1000,
    "transferFee": 0,
    "operationType": "PIX",
    "description": "Transferência efetuada via Pix manual",
    "transactionReceiptUrl": null,
    "bankAccount": {
      "bank": {"ispb": "00000000", "code": "001", "name": "Banco do Brasil"},
      "ownerName": "FULANO DE TAL",
      "cpfCnpj": "***.000.000-**",
      "agency": "0000",
      "account": "00000",
      "pixAddressKey": null
    }
  }
}
```

Source: <https://docs.asaas.com/docs/webhook-para-transferencias>.

Documented differences from `{"pix":[{endToEndId, valor, horario, txid?, chave?, infoPagador?, devolucoes?}]}`:

| BCB-style element | Asaas webhook |
|---|---|
| Top-level `pix` array | No `pix` array. Top level is `{id, event, dateCreated, account?, payment|transfer|...}`. |
| Uniform Pix item | The resource object name depends on the event: `payment`, `transfer`, `subscription`, etc. |
| `endToEndId` | Outgoing: `transfer.endToEndIdentifier`. Incoming: the payment object has only `payment.pixTransaction` (a nullable **string Asaas transaction id**, not the E2E); a lookup is required when it is populated. |
| `valor` | `value`, a JSON **number in BRL** (e.g. `1000`), not integer centavos. Also `netValue`, `transferFee`. |
| `horario` | `dateCreated` is `"YYYY-MM-DD HH:MM:SS"` with **no timezone**; transfer `effectiveDate` is a **date only** (`"2019-05-02"`); `payment` has date-only `paymentDate`/`confirmedDate`. |
| `txid` | Not present. `conciliationIdentifier` is the QR-code conciliation id, not necessarily the Pix `txid`; `externalReference` is a free field. |
| `chave` | Not at top level. `bankAccount.pixAddressKey` for a transfer destination; `payment.pixQrCodeId`/`payment.addressKey` on some payment objects. |
| `infoPagador` | Not present. For QR-code credits, `qrCode.payer` has `name` and `cpfCnpj`; for key-based credits the payer identity may be absent. |
| `devolucoes[]` | No `devolucoes` array. Refunds appear as `PAYMENT_REFUNDED`/`PAYMENT_PARTIALLY_REFUNDED` events and as `CREDIT_REFUND`/`DEBIT_REFUND` rows in `/v3/pix/transactions`. |
| Auth | `asaas-access-token` header, optionally source-IP allowlist; no HMAC, no mTLS documented. |
| Path | Posts to the URL configured in `POST /v3/webhooks`; no fixed `/pix` suffix. |

The incoming-Pix case is the most important: the only Pix reference in a payment event is
`payment.pixTransaction` (a nullable string) plus `payment.transactionReceiptUrl`, and there is
no `endToEndIdentifier`. The docs example below is a card payment, so the field is `null`; for a
Pix charge it is expected to carry the Asaas transaction id, but that specific example was not
published:

```json
{
  "id": "evt_05b708f961d739ea7eba7e4db318f621&368604920",
  "event": "PAYMENT_RECEIVED",
  "dateCreated": "2024-06-12 16:45:03",
  "payment": {
    "object": "payment",
    "id": "pay_080225913252",
    "billingType": "CREDIT_CARD",
    "status": "RECEIVED",
    "pixTransaction": null,
    "value": 100,
    "netValue": 94.51,
    "paymentDate": "2021-01-01",
    "transactionReceiptUrl": "https://www.asaas.com/comprovantes/4937311816045162"
  }
}
```

Source: <https://docs.asaas.com/docs/webhook-para-cobrancas>. The schema for
`payment.pixTransaction` says "Unique identifier of the Pix transaction to which the payment
belongs", type `string`
(<https://docs.asaas.com/reference/retrieve-a-single-payment>). To reach the E2E from a payment,
call `GET /v3/pix/transactions/{id}` with that id; the response contains
`endToEndIdentifier` (<https://docs.asaas.com/reference/recuperar-uma-unica-transacao>).

The event list confirms there is no `PIX_TRANSACTION_*` received-event family: the Pix-specific
events are only `PIX_AUTOMATIC_RECURRING_*`. Incoming Pix is notified through the payment
events (`PAYMENT_RECEIVED`, `PAYMENT_CONFIRMED`, etc.)
(<https://docs.asaas.com/reference/criar-novo-webhook>).

### 2.8 Is there a list endpoint for received Pix?

**Yes:** `GET /v3/pix/transactions` lists the account's Pix transactions with pagination. The
documented query parameters are:

- `offset` (integer, default 0)
- `limit` (integer, max **100**)
- `status` (e.g. `DONE`, `REFUSED`, `CANCELLED`)
- `type` (`DEBIT`, `CREDIT`, `CREDIT_REFUND`, `DEBIT_REFUND`, `DEBIT_REFUND_CANCELLATION`)
- `endToEndIdentifier` (filter by the Banco Central id)

Source and full schema: <https://docs.asaas.com/reference/listar-transacoes>.

There is **no documented date-range filter** (`startDate`/`finishDate`/`dateCreated[ge]` are
absent from this endpoint's OpenAPI), so a puller must page with `offset` until `hasMore` is
false, or query one id at a time. The response is
`{object, hasMore, totalCount, limit, offset, data: [PixTransactionGetResponseDTO]}`.

Retention / maximum lookback is **not documented** (see Unverified). The 14-day retention that
Asaas documents is for undelivered **webhook events**, not for the transaction list
(<https://docs.asaas.com/docs/sobre-os-webhooks>).

## 3. Pix sent by the account holder

### 3.1 API

Yes. Asaas has a transfer API:

- `POST /v3/transfers` — send to another institution; destination is `pixAddressKey` (Pix) or
  `bankAccount` (TED). The docs explicitly say this is not Open Finance payment initiation.
  <https://docs.asaas.com/docs/transferencia-para-contas-de-outra-instituicao-pix-ted>
- `GET /v3/transfers` — list transfers with filters `dateCreated[ge]`, `dateCreated[le]`,
  `transferDate[ge]`, `transferDate[le]` and `type`.
  <https://docs.asaas.com/reference/listar-transferencias>
- `GET /v3/transfers/{id}` — retrieve one transfer.
  <https://docs.asaas.com/reference/recuperar-uma-unica-transferencia>

The transfer object includes `endToEndIdentifier` ("Unique identifier of the Pix transaction at
the Central Bank"), `value`, `netValue`, `transferFee`, `status` (`PENDING`,
`BANK_PROCESSING`, `DONE`, `CANCELLED`, `FAILED`), `effectiveDate` (format `date`),
`dateCreated` (format `date` in the retrieved schema), `operationType`, `description`,
`transactionReceiptUrl`, and `bankAccount` (`bank.ispb`, `bank.code`, `bank.name`, `ownerName`,
`cpfCnpj`, `agency`, `account`, `pixAddressKey`).
<https://docs.asaas.com/reference/recuperar-uma-unica-transferencia>

The same `endToEndIdentifier` is nullable on creation. The transfer webhook example shows
`"endToEndIdentifier": null` for `TRANSFER_CREATED`; the docs say the transfer events report the
current state and `TRANSFER_DONE` confirms completion
(<https://docs.asaas.com/docs/webhook-para-transferencias>). The retrieve schema also allows
`null`, so ingest only rows where the value is non-null; the example does not prove that only
settled transfers ever carry it.

### 3.2 Webhook

Yes: `TRANSFER_CREATED`, `TRANSFER_PENDING`, `TRANSFER_IN_BANK_PROCESSING`, `TRANSFER_BLOCKED`,
`TRANSFER_DONE`, `TRANSFER_FAILED`, `TRANSFER_CANCELLED`. The payload is the same
`{id, event, dateCreated, account, transfer}` envelope described in 2.7, with
`transfer.endToEndIdentifier`, `transfer.value`, `transfer.effectiveDate`,
`transfer.status`, `transfer.operationType`, `transfer.failReason`,
`transfer.transactionReceiptUrl` and `transfer.bankAccount`
(<https://docs.asaas.com/docs/webhook-para-transferencias>).

### 3.3 Can it list historical outgoing Pix?

Yes, within the documented filters: `GET /v3/transfers` accepts `dateCreated[ge]`,
`dateCreated[le]`, `transferDate[ge]` and `transferDate[le]`. The docs call it "a paginated list
of all transfers for the specified filter", although the OpenAPI lists no `offset`/`limit`
parameters for this endpoint (see Unverified)
(<https://docs.asaas.com/reference/listar-transferencias>).

A second, often better path is `GET /v3/pix/transactions?type=DEBIT`: it returns outgoing Pix
rows with `endToEndIdentifier`, `transferId`, `value`, `effectiveDate`, `description` and
`externalAccount`. It has offset/limit pagination but no date filter
(<https://docs.asaas.com/reference/listar-transacoes>). The Pix-transaction schema also has
`transferId`, so a row can be joined to `/v3/transfers/{id}`
(<https://docs.asaas.com/reference/recuperar-uma-unica-transacao>).

### 3.4 Who

Both PF/MEI and PJ accounts. The transfer documentation does not restrict by document type; the
fee help center explicitly defines PF/MEI and PJ transfer allowances
(<https://docs.asaas.com/docs/transferencia-para-contas-de-outra-instituicao-pix-ted>;
<https://central.ajuda.asaas.com/hc/pt-br/articles/32059618254875-Como-funcionam-as-taxas-e-a-gratuidade-para-transfer%C3%AAncias-Pix-no-Asaas>).

## 4. Statement (extrato) API

**Yes, an account statement API exists:** `GET /v3/financialTransactions`
(<https://docs.asaas.com/reference/recuperar-extrato>). It is a ledger view, not a Pix-keyed
view.

Parameters: `offset`, `limit` (max 100), `startDate`, `finishDate`, `order` (`asc`/`desc`).
Response: `{object, hasMore, totalCount, limit, offset, data[]}`.

Each item (`FinancialTransactionGetResponseDTO`) has:

| Field | Meaning |
|---|---|
| `object` | `financialTransaction` |
| `id` | Asaas financial transaction id (`ftn_...`) |
| `value` | Signed JSON number in BRL (e.g. `-5.99`) |
| `balance` | Account balance at the time |
| `type` | Ledger type, e.g. `PIX_TRANSACTION_CREDIT`, `TRANSFER`, `TRANSFER_FEE`, `PAYMENT_RECEIVED` |
| `date` | **Date only** (`format: date`, e.g. `2017-06-10`) |
| `description` | Free-text description |
| `paymentId`, `splitId`, `transferId`, `anticipationId`, `billId`, `invoiceId`, `paymentDunningId`, `creditBureauReportId` | Optional references to the originating resource |

Source: <https://docs.asaas.com/reference/recuperar-extrato>.

The schema contains **no `endToEndIdentifier`** and **no structured counterparty** name,
document or ISPB. Pix debits are normalised: the endpoint returns `TRANSFER` for Pix debit
transfers and `TRANSFER_FEE` for their fees, and explicitly says `PIX_TRANSACTION_DEBIT`,
`PIX_TRANSACTION_DEBIT_FEE` and `RECEIVABLE_ANTICIPATION_PARTNER_SETTLEMENT` are **not**
returned as `type` values. Pix credits appear as `PIX_TRANSACTION_CREDIT`; refunds as
`PIX_TRANSACTION_CREDIT_REFUND`/`PIX_TRANSACTION_DEBIT_REFUND`
(<https://docs.asaas.com/reference/recuperar-extrato>).

History depth is not documented. The web UI can export PDF, XLSX, CSV, OFX and CNAB 240; if the
selected statement has more than 2,000 lines, Asaas e-mails a download link
(<https://central.ajuda.asaas.com/hc/pt-br/articles/32058137017371-Quais-os-formatos-de-extrato-dispon%C3%ADveis>;
<https://central.ajuda.asaas.com/hc/pt-br/articles/32057657040027-Como-consultar-e-baixar-o-extrato-da-conta-Asaas>).
Those are UI exports, not the API.

**Who:** account holders (PF/MEI/PJ) with an API key. The docs do not restrict the statement
API by document type.

**DREX relevance:** statement rows cannot create confirmed Pix entries by themselves. Some rows
can be enriched: `transferId` → `GET /v3/transfers/{id}` → `endToEndIdentifier`;
`paymentId` → payment → `pixTransaction` → `GET /v3/pix/transactions/{id}` → `endToEndIdentifier`.
That is a reconciliation path, not a primary feed.

## 5. Receipts

- **API pointer:** the Pix transaction object has `transactionReceiptUrl`, described as
  "Comprovante de transação, estará disponível após a transação ser confirmada"
  (<https://docs.asaas.com/reference/listar-transacoes>). The transfer object has the same
  field, available after the transfer is confirmed
  (<https://docs.asaas.com/reference/recuperar-uma-unica-transferencia>).
- **App / web:** for a Pix transfer, the user opens **Pix > Transferências**, clicks the
  transfer and sees its details and the receipt
  (<https://central.ajuda.asaas.com/hc/pt-br/articles/32014544073755-Como-ver-o-comprovante-de-uma-transfer%C3%AAncia-Pix>).
  For a charge (including a refunded Pix charge), the user opens the charge, **Mais ações >
  Visualizar fatura > Visualizar comprovante**, and can **Baixar PDF**
  (<https://central.ajuda.asaas.com/hc/pt-br/articles/42386264755483-Como-emitir-o-comprovante-de-uma-cobran%C3%A7a-estornada>).
- **Format:** a PDF download is documented for the charge receipt. The Pix-transfer receipt is
  shown in the app; its file format and whether that PDF has a text layer are not documented.
  The help article gives the same lateral-menu path and does not distinguish the app from
  internet banking; no separate "share" action (image, plain text, WhatsApp link) is documented.
- **E2E label:** unknown. No Asaas receipt sample was found in the help center or API docs, and
  the only public-looking receipt URL in the docs
  (`https://www.asaas.com/comprovantes/4937311816045162`) returned **HTTP 500** without a
  session on 2026-12-08. No label such as "EndToEndId" or "ID da transação" could be verified.
- **E-mail:** no Asaas article found saying it e-mails Pix receipts to the account holder.
  Unknown.
- **Sample layout published:** no. The help center explains how to view/download but publishes
  no sample PDF or image; the API docs only give the URL field. The charge receipt article
  confirms the receipt shows the account holder's name according to BCB/Receita rules
  (<https://central.ajuda.asaas.com/hc/pt-br/articles/56250406477083-Consigo-alterar-o-nome-que-aparece-no-comprovante-do-Pix>).

For DREX, the receipt path is therefore a **secondary enrichment**, not a primary source: the
`transactionReceiptUrl` may be session-protected, the text layer is unverified, and the E2E
label is unknown. Do not add an Asaas receipt label to the parser until a real PDF is obtained
and the label is read from it.

## 6. Open Finance

**Asaas is a participant, but not a data transmitter for accounts.** The official help article
(updated 2026-11-29) states: "Atualmente o Asaas participa do Open Finance como instituição detentora de conta, e por
isso não tem obrigatoriedade de compartilhar os dados dos clientes nesse primeiro momento."
It supports three Open Finance operations — single payments, recurring payments and smart
transfers — all using the Asaas balance when the transaction is initiated at another
institution. It does not offer account-data sharing to third parties in that role
(<https://central.ajuda.asaas.com/hc/pt-br/articles/32091241503771-Como-ser%C3%A1-a-participa%C3%A7%C3%A3o-do-Asaas-no-Open-Finance>).

Asaas appears in the Open Finance Brasil participant list
(<https://openfinancebrasil.org.br/quem-participa/>), but that list does not publish a per-role
column in the page text; the role statement above comes from Asaas's own help center.

**Aggregator coverage checked (2026-12-08):**

| Aggregator | Lists Asaas as an accounts data source? | Evidence |
|---|---|---|
| Pluggy | No. Asaas is absent from the institution coverage table. | <https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage> |
| Belvo | No. Asaas is absent from the available-institutions list. | <https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions> |
| Klavi | No. Asaas is absent from the participant institutions table. | <https://docs.klavi.ai/connect/participant-institutions> |
| Celcoin | Not documented per institution; the article points to the official Open Finance list. | <https://suporte.celcoin.com.br/hc/pt-br/articles/8014476762651> |
| Openi | Lists Asaas only as **"Adquirente"** (acquirer), not as an account-data connector. | <https://openi.com.br/integracoes?categoria=bancos>; <https://openi.com.br/integracoes/asaas> |

Absence from a public coverage table is evidence, not proof: an aggregator can have a private or
custom connector. No such private Asaas accounts connector was found. For DREX, Open Finance is
**not** a usable path for Asaas today.

## 7. Cost and friction

### 7.1 Published fees

Source for the price table: <https://asaas.com.br/precos-e-taxas> (accessed 2026-12-08). The page
says the displayed rates are standard and the contract in the account may differ.

| Item | Published price |
|---|---|
| Account opening, maintenance, statements, reports | Free |
| Pix received | **R$ 1.08 per transaction received** (R$ 2.15 shown struck through); "por transação recebida" |
| First Pix receipts | Up to **100 free per month** when received by Pix key or static QR code; from the 101st, a fee may apply (<https://central.ajuda.asaas.com/hc/pt-br/articles/32040230167067-Quais-s%C3%A3o-as-taxas-para-receber-via-Pix>) |
| Pix sent — PF and MEI | **Free and unlimited** (<https://central.ajuda.asaas.com/hc/pt-br/articles/32059618254875-Como-funcionam-as-taxas-e-a-gratuidade-para-transfer%C3%AAncias-Pix-no-Asaas>) |
| Pix sent — PJ | **30 free per month**, then **R$ 2.00 per transaction** (same help article; the price page also shows "até 30 transferências grátis por mês e após R$ 2,00 por transação") |
| TED | R$ 5.00 |
| Withdrawal with Asaas card | R$ 8.60 |
| National withdrawal | R$ 10.00 + 3.5% IOF |

No monthly fee and no adesão: the pricing FAQ says "No Asaas, não há mensalidade ou taxa de
adesão. Você só paga pelos serviços que utilizar, quando utilizar."
(<https://asaas.com.br/precos-e-taxas>).

### 7.2 Friction to get production credentials

1. Open an Asaas account and complete registration approval.
2. Fill commercial activity and revenue/turnover in **Menu do usuário > Minha conta >
   Informações > Dados comerciais**.
3. Be an **administrator** user, use the **web** interface (not the app), and confirm with
   **Token App or SMS** to generate the API key
   (<https://central.ajuda.asaas.com/hc/pt-br/articles/58752320789019-Quais-s%C3%A3o-os-requisitos-para-gerar-uma-chave-de-API-no-Asaas>).
4. To create Pix keys, the account must be **100% approved** and the **liveness check** done
   (<https://docs.asaas.com/docs/pix>). The liveness check can be a selfie at signup, a selfie
   when enabling Token App, or the first TED to an external account of the same holder; Pix
   transfers do not count
   (<https://central.ajuda.asaas.com/hc/pt-br/articles/32092414376987-O-que-%C3%A9-e-como-funciona-a-prova-de-vida-no-Asaas>).
5. API keys are shown once; up to 10 per account; unused for 3 months → disabled; 6 months →
   permanently expired
   (<https://docs.asaas.com/docs/chaves-de-api>).

**Sandbox:** free, separate account and key, base `https://api-sandbox.asaas.com/v3`; sandbox
accounts are approved automatically when the required commercial data is valid
(<https://docs.asaas.com/docs/sandbox>;
<https://docs.asaas.com/docs/aprova%C3%A7%C3%A3o-de-contas>).

**Minimum contract / time to production:** no minimum contract or monthly fee is published.
Asaas does not publish a time to production credential approval. See Unverified.

## 8. What DREX would need for this institution

### 8.1 Best available path today

**Personal account (PF/MEI):** use the direct Asaas `/v3` API with an `access_token` API key.
Poll `GET /v3/pix/transactions` (`limit=100`, `offset`, optionally `type=CREDIT`/`DEBIT` and
`status=DONE`), map `endToEndIdentifier` and `externalAccount` into DREX's canonical ingest.
Add the `TRANSFER_*` webhook only for outgoing Pix (ingest only when
`transfer.endToEndIdentifier` is non-null). Do not expect a BCB API Pix or an Open Finance
consent. PF/MEI Pix sends are free and unlimited; key/static-QR receipts have 100 free/month
then R$1.08 each.

**Company account (PJ):** the same path. CNPJ account, same API key flow; 30 free Pix sends per
month then R$2.00 each; key/static-QR receipts R$1.08 each after the free allowance. The API key still
requires an administrator and the approved-registration/commercial-data checks.

There is no better path: no BCB API Pix, no Open Finance data transmitter role, and no
aggregator accounts connector found.

### 8.2 Concrete work items

1. **Add an Asaas puller** for `GET /v3/pix/transactions` with `access_token` and `User-Agent`
   headers; page `limit=100`/`offset` until `hasMore=false`; persist a local high-water mark
   because the endpoint has no documented date filter.
2. **Map fields:** `endToEndIdentifier` → `e2e_id` (validate the DREX `^[ED]…` pattern and reject
   `null`); `type` `CREDIT`→`in`, `DEBIT`→`out`; `value` (BRL JSON number) → integer
   `amount_cents`; `effectiveDate` (`"YYYY-MM-DD HH:MM:SS"`, no timezone; Asaas does not state the zone, so test whether it is `America/Sao_Paulo`) → RFC 3339 UTC
   `occurred_at`; `description` → `description`.
3. **Map counterparty:** `externalAccount.ispb`, `ispbName`, `name`, `cpfCnpj`, `addressKey` and
   `qrCode.payer.name`/`cpfCnpj` → DREX `counterparty`. Verify in sandbox whether
   `externalAccount` is the payer or the receiver on `CREDIT` rows; for key-based credits the
   payer may be absent.
4. **Handle refunds:** rows with `type` `CREDIT_REFUND`/`DEBIT_REFUND` are refunds;
   `originalTransaction.endToEndIdentifier` is the original `E…`. Confirm whether the refund
   row's own `endToEndIdentifier` is the `D…` `rtrId`; if it is not, DREX cannot key the refund
   entry (the contract requires the `D…` id) and the row must be skipped until the id is available.
5. **Skip non-final rows:** only ingest `status=DONE`; ignore `SCHEDULED`, `REQUESTED`,
   `REFUSED`, `CANCELLED`, and `DEBIT_REFUND_CANCELLATION` until its semantics are verified.
6. **Optional Asaas webhook adapter (new envelope, not BCB):** accept
   `{id,event,dateCreated,account,payment|transfer}`, validate `asaas-access-token`, optionally
   allowlist the four production IPs, respond **200** for success, and deduplicate on `id`.
   - `TRANSFER_DONE`: map `transfer.endToEndIdentifier`, `transfer.value`,
     `transfer.effectiveDate` (date-only; decide a DREX time policy or prefer the datetime in
     `/v3/pix/transactions`), `transfer.bankAccount` and `transfer.description`.
   - `PAYMENT_RECEIVED`/`PAYMENT_CONFIRMED` with `payment.billingType=PIX`: use
     `payment.pixTransaction` to call `GET /v3/pix/transactions/{id}` and ingest the resulting
     E2E. If `pixTransaction` is null, fall back to a bounded list lookup by time/amount; do not
     ingest the payment object as a Pix entry, because it has no E2E.
7. **Receipt path:** download `transactionReceiptUrl` only after confirming it is accessible
   without a user session; test whether the PDF has a text layer. Add an Asaas receipt label to
   the parser only after a real sample is read. Until then, receipts are not a DREX source for
   Asaas.
8. **Statement reconciliation (optional):** pull `GET /v3/financialTransactions` with
   `startDate`/`finishDate` and `limit=100`; join `transferId` → `/v3/transfers/{id}` and
   `paymentId` → payment → `pixTransaction` → `/v3/pix/transactions/{id}` to recover E2E. Never
   ingest a statement row as a confirmed Pix entry: it has no E2E and no structured
   counterparty.
9. **Open Finance:** do not build an Asaas consent flow; Asaas is an account-holding
   participant, not a data transmitter, and no checked aggregator lists it.
10. **Sandbox validation:** test PF/MEI and PJ accounts separately; key-based and static-QR
    credits; outgoing Pix; a refund; and the `effectiveDate` timezone. Record how far back
    `/v3/pix/transactions` returns data and whether the undocumented `/v3/transfers`
    pagination works (the date filters are documented).

## Unverified

- Whether Asaas's `endToEndIdentifier` on `CREDIT_REFUND`/`DEBIT_REFUND` rows is the `D…`
  `rtrId` (the contract needs it) or something else.
- Maximum lookback / retention of `GET /v3/pix/transactions`; no date filter or retention is
  documented.
- Timezone of Asaas `effectiveDate`/`dateCreated` values: they have no offset, and Asaas does
  not state whether they are `America/Sao_Paulo`.
- Whether `externalAccount` on a `CREDIT` row is the payer; whether payer name/document is
  available for key-based (non-QR) credits.
- Receipt: PDF text layer; the Pix-transfer receipt file format; the exact E2E label; whether
  Asaas e-mails receipts to the account holder.
- Whether the public `https://www.asaas.com/comprovantes/{id}` URL requires an authenticated
  session (the docs' sample id returned HTTP 500).
- Current legal name: BCB snapshot says `ASAAS IP S.A.`, asaas.com footer says `ASAAS Gestão
  Financeira Instituição de Pagamento S.A.` for CNPJ `19.540.550/0001-21`. Whether the SCD
  authorization created a separate entity with its own ISPB.
- Production approval time and whether a PF account can enable the `/v3` API in practice
  (the docs do not restrict it, but the product is PJ-oriented).
- Whether `/v3/transfers` accepts undocumented `offset`/`limit` parameters (the OpenAPI lists
  none, but the response has `hasMore`/`totalCount`).
- Whether `/v3/pix/transactions` accepts undocumented date filters.
- History depth of `GET /v3/financialTransactions`.
- Whether `payment.pixTransaction` is always populated for Pix charges in production.
- Whether any aggregator has a private/custom Asaas accounts connector (public tables show
  none).
- Whether Asaas's BaaS/white-label PSP product exposes a BCB API Pix to partner institutions
  (out of scope for an account holder).
