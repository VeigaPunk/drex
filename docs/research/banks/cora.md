# Cora — bank reconnaissance for DREX

Research date: **2026-12-07**. Read-only on the repository; no Cora credentials were used.
Primary sources: Cora's developer portal (`developers.cora.com.br`, a ReadMe site whose pages
serve clean Markdown), Cora's help center (`cora.com.br/ajuda`), Cora's regulatory pages, the
official Open Finance Brasil participant directory, and public receipt samples. Every claim
below carries the URL it came from; anything not confirmed is in [Unverified](#unverified).

At a glance:

| Question | Answer |
|---|---|
| Institution | `CORA SCFI S.A.` — Cora Sociedade de Crédito, Financiamento e Investimento S.A., CNPJ 37.880.206/0001-63, ISPB **37880206**, COMPE **403** |
| Segments | **Company only** (active CNPJ: MEI, ME, EPP, LTDA, SA). No personal accounts |
| BCB API Pix (receiving) | **Not offered.** QR Pix is a proprietary invoice API, not `/cob`/`/cobv`/`/pix` |
| Webhook | Proprietary notifications: **empty-body POST**, all data in headers, no documented signature |
| Received-Pix list | **No** `GET /pix`; the statement lists PIX credits but without `endToEndId` |
| Sent Pix | **No Pix send API**; transfers are TED. No `endToEndId` anywhere in the API |
| Statement API | Yes — `GET /bank-statement/statement`; counterparty name + CPF/CNPJ; **no `endToEndId`**, no ISPB |
| Receipt | App/Web share a PDF; e2e label is `ID da transação`; `Autenticação Cora` is a separate UUID |
| Open Finance | Active participant; **no data-sharing API family** (no `accounts`), so no account-data transmitter role; its payment-initiation role claim is `Inactive` |
| Best DREX path today | Company: the shared Pix receipt. Personal: not applicable |

## 1. Identity

- The Banco Central Pix participant table in the repository maps the brand to **`CORA SCFI`**,
  ISPB **`37880206`** (`server/data/participants.json`, one row only).
- Cora's own pages give the legal name **Cora Sociedade de Crédito, Financiamento e Investimento
  S.A.** and CNPJ **37.880.206/0001-63** (footer of the fee table,
  <https://cms.cora.com.br/wp-content/uploads/2026/07/Tabela-de-valores-Cora-1.pdf>; help page
  <https://www.cora.com.br/ajuda/abrindo-sua-conta/quem-pode-abrir-conta-na-cora>).
- The Open Finance Brasil directory confirms the same registration: `OrganisationName`
  `CORA SCFI S.A.`, `LegalEntityName` `CORA SOCIEDADE DE CREDITO, FINANCIAMENTO E INVESTIMENTO
  S.A.`, `RegistrationNumber` `37880206000163`, `RegistrationId` **`37880206`**, status
  `Active` (<https://data.directory.openbankingbrasil.org.br/participants>; browsable at
  <https://web.directory.openbankingbrasil.org.br/participants>).
- **Bank code (COMPE) 403**: Cora received it when authorised as an SCD
  (<https://www.cora.com.br/blog/codigo-bancario-403/>). The account-data API returns
  `"bankCode": "403"` and `"bankName": "Cora SCD"` — the `SCD` string is legacy; the entity is
  now an SCFI (<https://developers.cora.com.br/reference/dados-de-conta>).
- Only one Cora entity appears as a Pix participant and as an Open Finance organisation. The API
  contract, however, is signed with **CORA TECNOLOGIA LTDA., CNPJ 34.052.649/0001-78** (API Terms,
  <https://www.cora.com.br/termos-e-condicoes-de-apis/>). Cora Tecnologia is the API/technology
  company, not a second bank: account holders bank with Cora SCFI. No second ISPB exists for the
  brand in `participants.json`.
- **Segments: company only.** The help center is explicit: "nossa conta é exclusiva para Pessoas
  Jurídicas", available to "qualquer empresa com CNPJ ativo"
  (<https://www.cora.com.br/ajuda/abrindo-sua-conta/quem-pode-abrir-conta-na-cora>). A second
  article answers "A Cora é só para MEI? Não, a Cora atende todos os tipos de empresa: MEI, ME,
  EPP, LTDA e outras"
  (<https://www.cora.com.br/ajuda/autenticacao/onde-ficam-os-dados-da-minha-credencial-de-ambiente-de-teste-de-integracao-direta/>).
  There is no personal-account product: the site's call to action is "Abrir Conta PJ"
  (<https://www.cora.com.br/conta-pj/>).
- Deposits are FGC-covered up to R$ 250 thousand per the help center FAQ (same "quem pode abrir
  conta" page).

## 2. Banco Central API Pix (receiving side)

### 2.1 Not offered

Cora does **not** expose the Banco Central API Pix (`/cob`, `/cobv`, `/pix`, `/pix/{e2eid}`,
`/webhook/{chave}`). The complete published endpoint list contains only: boletos v2, QR Code Pix
v2, account data, balance, statement, barcode payments, DARF/GPS, transfers, pre-registration,
notification endpoints, and NFS-e
(<https://developers.cora.com.br/reference/lista-de-endpoints>). The API Terms enumerate the same
APIs — token, refresh, statement, boleto, boleto with QR Pix, boleto detail/list/cancel,
collection notifications, **Iniciação de Transferência (TED)**, transfer list, **Iniciação de
Pagamentos** (boleto), payment list, pre-registration, endpoint registration/list/delete, bank
list — and no BCB API Pix receiving or sending endpoints
(<https://www.cora.com.br/termos-e-condicoes-de-apis/>).

What Cora calls "QR Code Pix V2" is a **proprietary invoice endpoint**, `POST /v2/invoices/`,
with `payment_forms: ["PIX"]`
(<https://developers.cora.com.br/reference/qr-code-pix-v2>). The response's `pix` object carries
only the EMV copy-and-paste string (`emv`); the `payments[]` items carry `id`, `status`,
`created_at`, `finalized_at`, `total_paid`, `method`, `order`, `interest`, `fine` — no
`endToEndId`, no `txid`
(<https://developers.cora.com.br/reference/consultar-detalhes-de-um-boleto-v2>). A QR code
requires at least one registered Pix key, and the minimum charge is R$ 5.00
(<https://developers.cora.com.br/reference/qr-code-pix-v2>).

The same page states the limitation in Cora's own words: "Essa API não permite a realização de
transferência Pix, estamos analisando a possibilidade de disponibilizar APIs de transferência
Pix, porém ainda não podemos fornecer um prazo exato para sua implementação"
(<https://developers.cora.com.br/reference/qr-code-pix-v2>).

Because there is no API Pix, there are no API-Pix OAuth scopes or certificates to describe. The
credentials below belong to the APIs Cora does offer.

### 2.2 Credentials, scopes, certificates, sandbox (for the APIs that exist)

Cora has two integration modalities
(<https://developers.cora.com.br/docs/instrucoes-iniciais>):

| | **Integração Direta** | **Parceria Cora** |
|---|---|---|
| Who | A company integrating Cora APIs into its own management system | ERPs, CRMs, BPOs, accounting firms serving Cora clients |
| Auth | OAuth2 `client_credentials` **plus mTLS on every call** | OAuth2 `authorization_code` (user consent) + `client_credentials` for app-level calls |
| Credential | `client-id` + a **certificate and private key issued by Cora** | `client-id` + `client-secret`, redirect URIs, source-IP allowlist |
| Production base | `https://matls-clients.api.cora.com.br` | `https://partners.cora.com.br` |
| Stage base | `https://matls-clients.api.stage.cora.com.br` | `https://partners.stage.cora.com.br` |
| Token endpoint | `POST https://matls-clients.api.cora.com.br/token` (production host inferred from the documented base URL; the docs show the stage `/token` explicitly) | `POST https://partners.cora.com.br/oauth/token` |
| Scope model | Token belongs to the account itself | Scopes requested in the consent link |

Sources: environments and base URLs
(<https://developers.cora.com.br/docs/instrucoes-iniciais>); direct `client_credentials` with
`certificate.pem` + `private-key.key` and `POST /token`
(<https://developers.cora.com.br/docs/client-credentials-int-direta>); mTLS required on every
request (<https://developers.cora.com.br/docs/utilização-das-apis>); authorization-code flow,
`/oauth/authorize` and `/oauth/token`
(<https://developers.cora.com.br/docs/fluxos-de-autorizacao-e-autenticacao>).

Exact details worth keeping:

- **The client certificate appears to be Cora-issued, not a customer's ICP-Brasil e-CNPJ.** The
  help center says the credential "é composta por um certificado e nossa Private Key", used on all
  HTTPS calls; the app can only view status/revoke, while generation is done in Cora Web or by
  e-mail
  (<https://www.cora.com.br/ajuda/autenticacao/onde-ficam-os-dados-da-minha-credencial-de-ambiente-de-teste-de-integracao-direta/>).
- **Credential validity is 1 year**, after which it is automatically deactivated; a new one must
  be generated in Cora Web
  (<https://www.cora.com.br/ajuda/autenticacao/entenda-os-status-da-sua-credencial-de-integracao-direta/>).
- **Where to get it:** Cora Web → menu **Conta > Integrações via APIs > Integração Direta >
  Ambiente de teste > Dados da sua credencial e client-id**; same menu path for production
  (<https://developers.cora.com.br/docs/instrucoes-iniciais>;
  <https://www.cora.com.br/ajuda/autenticacao/onde-ficam-os-dados-da-minha-credencial-de-ambiente-de-teste-de-integracao-direta/>).
- **Scopes** (partner mode): `account` = statement and account data; `payment` = payment
  initiation; `transfer` = transfer initiation; `invoice` = boleto/QR
  (<https://developers.cora.com.br/docs/fluxos-de-autorizacao-e-autenticacao>). The authorize
  query parameter is **`scopes`** (plural), space-separated, e.g.
  `scopes=invoice%20account%20payment`; `response_type=code`; `redirect_uri` must be registered.
  The docs allow up to 3 redirect URIs
  (<https://www.cora.com.br/ajuda/integracoes-parceiras/como-solicitar-a-integracao-de-parceria-cora-e-ter-as-minhas-credenciais/>).
- **Token lifetime:** access token 24 h (`expires_in: 86400`); refresh token "não expira", rotates
  on every refresh, previous token tolerated for up to 3 uses; the end client's session expires
  after 60 days of inactivity
  (<https://developers.cora.com.br/docs/fluxos-de-autorizacao-e-autenticacao>).
- **Partner source-IP allowlist:** from **2026-12-04** partner calls must come from registered
  IPv4 addresses; up to 5 per account, single address or CIDR up to `/24`, first address of the
  range, at least one must remain registered. It applies to API calls and `/oauth/token`, not to
  `/oauth/authorize`. The old `api.cora.com.br` host stops accepting partner calls after that date
  (<https://developers.cora.com.br/docs/instrucoes-iniciais>).
- **Sandbox: yes.** "Stage" is the test environment, with its own certificate/key and
  `client-secret`; the help center confirms an homologation environment
  (<https://developers.cora.com.br/docs/instrucoes-iniciais>;
  <https://www.cora.com.br/ajuda/autenticacao/entenda-os-status-da-sua-credencial-de-integracao-direta/>).
- Direct integration does **not** require the partner IP allowlist; the instructions say
  "A Integração Direta não muda"
  (<https://developers.cora.com.br/docs/instrucoes-iniciais>).

### 2.3 Webhook (proprietary notifications, not a BCB Pix callback)

Cora's notification API is registered with `POST /endpoints` and managed with `GET /endpoints`,
`DELETE /endpoints/{id}`. Required header: `Idempotency-Key` (UUID). Body: `url` (mandatory),
optional `resource`, `trigger`, `active`, `connectionTimeout`, `readTimeout`. Defaults:
`connectionTimeout` 1000 ms, `readTimeout` 2000 ms, `active` true. Limit: **10 active endpoints
per company**; duplicate key is `empresa + url + resource + trigger`. The URL must be public:
loopback, private ranges, link-local, CGNAT, internal IPv6, non-canonical IPs, internal names and
Cora domains are rejected with `400`
(<https://developers.cora.com.br/reference/criação-de-endpoints>).

Callback delivery
(<https://developers.cora.com.br/reference/exemplo-de-post-da-notificação>):

- It is a **POST with no body** (`content-length: 0`). "Tudo o que você precisa vem nos headers."
- Headers: `user-agent: Cora-Webhook` (fixed), `webhook-event-id` (`evt_...`, use it to discard
  duplicates), `webhook-event-type` (`resource.TRIGGER`, trigger uppercase, e.g. `invoice.PAID`),
  `webhook-resource-id` (`inv_...`, `trn_...`, etc.).
- The notification carries **no resource data**. You must call the API with
  `webhook-resource-id` to read the current state.
- **Authentication: none documented.** There is no signature, HMAC, shared secret, Basic/Bearer
  credential or source-IP allowlist for deliveries; the only origin signal is the fixed
  `user-agent`. (The endpoint registration only restricts the *destination* URL, not the sender.)
- Retry: `2xx` = delivered (body ignored); `404`/`410` = permanent failure, **no retry**; any
  other error or timeout is retried, **up to 3 attempts**, after which the event is set aside.
  Slow responses count as failures; timeouts are the endpoint's configured values.
- If the same URL is registered in more than one endpoint, the notification is sent **once**, to
  the most recent registration.
- Resources: `invoice`, `transfer`, `payment`, `register`, `service_receipt`; triggers are
  `invoice.drafted/created/paid/canceled/overdue/payment_started`,
  `transfer.refunded/canceled/completed`,
  `payment.initiated/created/completed/error/reproved/approved`, `register.completed`, and
  `service_receipt.issued/canceled/cancel_error/error`. **There is no `pix` resource and no
  "Pix received" event**
  (<https://developers.cora.com.br/reference/criação-de-endpoints>).

### 2.4 Deviations from the standard callback body

The standard body `{"pix":[{endToEndId, valor, horario, txid?, chave?, infoPagador?, devolucoes?}]}`
does not exist at Cora. The concrete deviations are:

1. **No JSON body at all.** The callback is `POST` with `content-length: 0`.
2. **No `pix[]` envelope, no `endToEndId`, no `valor`, no `horario`, no `txid`, no `chave`, no
   `infoPagador`, no `devolucoes`.** The only identifiers are the event id and the resource id.
3. **Resource-oriented, not Pix-oriented.** `webhook-event-type` is `resource.TRIGGER`
   (`invoice.PAID`), and the receiver must dereference `webhook-resource-id` via the API.
4. **Case mismatch between registration and delivery:** `trigger` is registered lowercase, but
   delivered uppercase in `webhook-event-type`.
5. **No authentication of the callback** (no mTLS, HMAC, token or IP allowlist documented).
6. **No "received Pix" event.** A Pix paid against a Cora QR/invoice appears as `invoice.PAID`;
   a Pix sent by the account holder has no event at all.

### 2.5 Is there a `GET /pix` list endpoint?

**No.** There is no API-Pix list endpoint, no `GET /pix`, no `GET /pix/{e2eid}`, and no
maximum-window/retention rule to quote. The closest surface is the statement (section 4), which
can filter `type=CREDIT` and `transaction_type=PIX` but returns no `endToEndId`. The app/Web
statement shows **5 years** of movements; older extracts are requested from support
(<https://www.cora.com.br/ajuda/extrato-e-comprovantes/como-exportar-o-extrato-da-conta-cora/>).
The API's own maximum `start`/`end` window is not documented (see Unverified).

## 3. Pix sent by the account holder

**There is no Pix send API and no sent-Pix webhook.** Cora's outgoing API is a **TED** transfer
API, and the QR Pix page says a Pix transfer API is only under study
(<https://developers.cora.com.br/reference/qr-code-pix-v2>). The API Terms list
"Iniciação de Transferência (TED)" and "Consulta da lista de transferências (TED)", never a Pix
send (<https://www.cora.com.br/termos-e-condicoes-de-apis/>).

Exact transfer fields (<https://developers.cora.com.br/reference/iniciação-de-transferência>,
<https://developers.cora.com.br/reference/lista-de-transferência>):

- `POST {base}/transfers/initiate`; body `destination` (`bank_code`, `branch_number`,
  `account_number`, `account_number_digit`, `holder.name`, `holder.document.identity`,
  `holder.document.type`, `account_type`), `amount` (centavos), `description`, `code`,
  `category`, `scheduled`.
- Response/list item: `id` (`trn_...`), `status` (`INITIATED`, `COMPLETED`, …), `created_at`,
  `destination`, `amount`, `description`, `code`, `category`.
- API-initiated transfers require **approval in the Cora app** before execution.
- There is **no `endToEndId`** in the request or response; nothing to key a Pix entry on.

The statement does list outgoing Pix historically (`type=DEBIT`, `transaction.type=PIX`), with
`transaction.id` = `trx_...` (Cora's own id), counterparty name and document, but **no
`endToEndId`** and no ISPB (section 4). So Cora can neither report a sent Pix with its id nor
look one up by `endToEndId`; only the receipt carries the id. In the JSON summary,
`sent_pix.can_list_history` is `"no"` because there is **no sent-Pix API**; the statement is a
separate surface that lists outgoing Pix without the id, and is represented under
`statement_api`.

## 4. Statement (extrato) API

Available to Cora account holders (company only). Endpoint and fields, from the current reference
page last updated 2026-12-03
(<https://developers.cora.com.br/reference/consulta-de-extrato>):

- `GET {base}/bank-statement/statement`
  - Parceria production: `https://partners.cora.com.br/bank-statement/statement`
  - Direta production: `https://matls-clients.api.cora.com.br/bank-statement/statement`
  - Stage equivalents on `partners.stage.cora.com.br` / `matls-clients.api.stage.cora.com.br`
  - Scope: **`account`**.
  - The statement page's OpenAPI block lists only the stage Parceria server
    (`https://partners.stage.cora.com.br/bank-statement`); the production and direct URLs above
    are composed from the base URLs documented in "Instruções iniciais".
- Query: `start`, `end` (`YYYY-MM-DD`), `type` (`CREDIT`/`DEBIT`), `transaction_type`
  (`TRANSFER`, `PAYMENT`, `PIX`, `FEE`, `JUD_BLOCKER`, `BANK_DOMICILE`, `CARD`,
  `LIMIT_RESERVATION`; open enum), `page`, `perPage` (default 50, **max 500**), `aggr`
  (default true).
- Response:
  - `start { date, balance }`, `end { date, balance }` — balance in centavos.
  - `entries[] { id (ent_...), type (CREDIT/DEBIT/UNBLOCK/BLOCK), amount (centavos),
    createdAt, transaction { id (trx_...), type, description, counterParty { name, identity } } }`.
  - `aggregations { creditTotal, debitTotal }` (whole period, not the page).
  - `header { businessName, businessDocument }` — the account holder.
- **`endToEndId`: absent.** `transaction.id` is Cora's payment/transfer identifier (`trx_...`),
  explicitly "Identificador do pagamento ou transferência". The examples show `trx_...`, not the
  32-character `E…` id.
- **Counterparty: name and document only** (`counterParty.name`, `counterParty.identity`, digits
  only). There is **no bank name, no ISPB, no COMPE code** on the row.
- **Direction:** `type` CREDIT/DEBIT; **Pix** rows are identified by `transaction.type = PIX`
  (open enum; unknown values must not be dropped).
- **History depth:** the API docs publish no maximum window. The app/Web keeps **5 years** and
  older periods go through support
  (<https://www.cora.com.br/ajuda/extrato-e-comprovantes/como-exportar-o-extrato-da-conta-cora/>).
- Known operational limits: `perPage` above 500 can produce `504`/`503`; `start`/`end` must be
  valid dates; errors `401`, `400`, `500`, `503`, `504`.
- Account metadata endpoints, same scope: `GET /third-party/account` returns
  `{agency, accountNumber, accountDigit, bankCode: "403", bankName: "Cora SCD"}` and
  `GET /third-party/account/balance`
  (<https://developers.cora.com.br/reference/dados-de-conta>,
  <https://developers.cora.com.br/reference/saldo-de-conta>).

Correction to the repository research: `docs/research/bank-apis-digital.md` §2.13 describes the
response as `balance` + `transactions[]`. The page as of 2026-12-03 specifies `start`/`entries`/
`end`/`aggregations`/`header`, with the transaction nested under `transaction`. The conclusion
(no `endToEndId`, counterparty present) is unchanged.

## 5. Receipts

### 5.1 How the receipt is shared

The app's statement timeline opens each transaction; the "compartilhar" button shares the
receipt, and the help page says the receipt can be shared by WhatsApp/e-mail or downloaded as a
PDF ("Compartilhe comprovantes de pagamento da Cora por WhatsApp, e-mail ou baixe o PDF")
(<https://www.cora.com.br/ajuda/extrato-e-comprovantes/como-compartilhar-um-comprovante-de-pagamento>).
Statement exports (not receipts) are e-mailed in CSV/PDF/OFX, manually or on a recurring schedule
(<https://www.cora.com.br/ajuda/extrato-e-comprovantes/como-exportar-o-extrato-da-conta-cora/>).

### 5.2 Pix receipt layout (from a real public sample)

A Cora-issued Pix receipt is public on Scribd; the extracted text preserves the block order
(third-party upload (URL withheld)).
The upload's title says "Banco Inter", but the content is Cora-issued: the footer is
`Cora SCFI - CNPJ: 37.880.206/0001-63`, the control field is `Autenticação Cora`, and the e2e
prefix `E37880206` is Cora's ISPB (the recipient is the Inter account, hence the misleading
title):

```
# Comprovante de Pix

Valor
R$ 30,00

Transferência realizada
29/05/2025 10:17:53

De
FULANO DE TAL
00000000000
CNPJ: 00000000000000
Ag 0000 - Cc 0000000-0

Para
CICLANO DE TAL
Chave: +5500000000000
Banco Banco Inter

ID da transação
E37880206202505291317xxxxxxxxxxx

Autenticação Cora
00000000-0000-0000-0000-000000000000

Cora SCFI - CNPJ: 37.880.206/0001-63
Ouvidoria: 0800 591 2431
```

What matters for DREX:

- **The `endToEndId` is labelled `ID da transação`.** The value is a full 32-character `E…` id.
  The sample cross-checks against the id anatomy: `E37880206 202505291317 xxxxxxxxxxx` embeds
  2025-05-29 13:17 UTC, which is 10:17:53 in Brasília (UTC-3), exactly the time printed on the
  receipt. The receipt prints local time; the id embeds UTC.
- **`Autenticação Cora` is not a Pix id.** It is a UUID (here
  `00000000-...`) and must never be stored as `e2e_id`; it is Cora's own authentication/control
  code. The same field appears on non-Pix receipts (below).
- Amount format `R$ 1.234,56` (dot thousands, comma decimals); date/time
  `dd/mm/yyyy HH:MM:SS`; the counterparty line may include `Chave:` and `Banco <name>`, but no
  ISPB.
- The payer block is `De`; for a received Pix the counterparty would be in `De` and the e2e prefix
  would be the payer's ISPB, not necessarily Cora's (the sample's `E37880206…` is Cora because
  Cora was the payer). **Only a Cora-as-payer sample was available**, so whether the `De`/`Para`
  blocks swap on a received Pix is unverified; the parser should key on the labels, not on the
  block position.

A second real Cora receipt — a **boleto** payment, not Pix — is a PDF with a text layer
(`pdftotext -layout` reproduced it exactly), which shows the shared template family: title
`Comprovante de pagamento`, `Valor`, `Pagamento realizado`, `De`, `Favorecido`,
`Código do boleto`, `Autenticação Cora`, and the same `Cora SCFI - CNPJ: 37.880.206/0001-63`
footer (third-party upload (URL withheld)).
That file has no `ID da transação` because it is not a Pix.

### 5.3 E-mail, samples, text layer

- **E-mailing receipts:** not documented. Only statement exports are e-mailed. Whether Cora
  e-mails a receipt automatically is unknown (see Unverified).
- **Published sample:** yes, but by a customer, not by Cora: the Scribd upload above. The
  help-center pages reviewed publish screenshots of the statement flow, not a sample Pix receipt.
- **Text layer:** confirmed for the boleto PDF; for the Pix PDF the evidence is the clean text
  extraction on Scribd, but the original file was not downloaded and tested with `pdftotext`
  (Unverified). Treat the Pix PDF as text-bearing with an OCR fallback.

## 6. Open Finance

Cora is an **active Open Finance participant**, but it does **not** share account data. The
official directory entry has one authorisation server, `Cora`
(`6e3b6f08-23c5-4284-ae5e-e6428e317a86`), whose `ApiResources` are:

| API family | Version |
|---|---|
| `enrollments` | 2.3.0 |
| `payments-pix` | 5.0.0 |
| `payments-consents` | 5.0.0 |
| `payments-recurring-consents` | 2.2.1 |
| `payments-recurring-consents-automatic` | 2.2.1 |
| `payments-pix-recurring-payments` | 2.2.1 |
| `payments-pix-recurring-payments-automatic` | 2.2.1 |
| `discovery_status` | 2.0.1 |
| `discovery_outages` | 2.0.1 |
| `admin` | 2.0.1 |

There is **no `accounts` (or `customers-*`, `credit-cards-accounts`, `loans`, `financings`) API
family**, so Cora exposes no account data to other participants through Open Finance. Source:
<https://data.directory.openbankingbrasil.org.br/participants> (filter
`OrganisationName == "CORA SCFI S.A."`). For comparison, the same file lists 48 organisations
with an `accounts` family — Banco do Brasil, Bradesco, Caixa, Santander, Nubank, Inter and PicPay
among them — and Cora is not one.

The same entry carries role claims under the `Open Banking` authorisation domain:

| Role | Status | Registration id |
|---|---|---|
| `CONTA` | **Active** | `37880206-OBB-CONTA` |
| `DADOS` | **Inactive** | `37880206-OBB-DADOS` |
| `PAGTO` | **Inactive** | `37880206-OBB-PAGTO` |

Source: the same directory file, `OrgDomainRoleClaims[]`. The role labels are not defined on any
page reachable without the Open Finance Brasil wiki, so the mapping between `DADOS`/`CONTA` and
"data transmitter"/"account holder" is **not asserted here**; what is asserted is the raw claim
set above plus the absence of every data-sharing API family.

Note the inconsistency worth flagging: the authorisation server publishes the `payments-pix` and
`payments-consents` families (versions 5.0.0), yet the `PAGTO` role claim is `Inactive`. Whether
payment initiation through Cora is live is therefore **unknown** — do not rely on it. The
directory also flags the organisation as "Obrigatório no arranjo Pix", "Homologada no Pix
Tester", availability index `C`.

Cora's own Open Finance terms describe the opposite direction: the Cora app receives data from
other institutions ("Trazer dados", "consultar informações financeiras de outras instituições"),
and the consent history lists data "recebidos ou transmitidos"
(<https://www.cora.com.br/termos-e-condicoes-do-open-finance>). That is Cora as a data
**receiver**, not as a transmitter of Cora account data.

Aggregators with developer APIs:

| Aggregator | Cora supported? | Evidence |
|---|---|---|
| **Pluggy** | Yes — **direct connector** (not Open Finance) | "Cora" row under Empresarial: Identidade 🔴, Contas 🟢, Cartões 🔴, Transações 🟢, **Dados de Pagamento 🔴**, Investimentos 🔴, Empréstimos 🔴, MFA 🟢, Atualizações automáticas 🔴 (<https://docs.pluggy.ai/pt/docs/connections/connectors-coverage>). The table is explicitly "Conectores diretos apenas". Cora is absent from Pluggy's Open Finance coverage (<https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage>). |
| **Openi** | Listed | Cora appears in Openi's institution filter/catalog (bank category) on <https://openi.com.br/integracoes?categoria=bancos>. Whether the self-service Openi4Devs API exposes the Cora connector was not confirmed. |
| Klavi | Not confirmed | The public participant table on <https://docs.klavi.ai/connect/participant-institutions> serves a long institution list; no Cora row was visible in the served portion, and the table is lazy-loaded. Do not count it as supported. |
| Belvo | Not confirmed | The institutions page is dynamic and the institutions API requires auth; no Cora evidence was found (<https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions>). |
| Celcoin | Not confirmed | The brands endpoint requires a token; no Cora evidence in the public docs (<https://developers.celcoin.com.br/reference/get_open-keys-itp-api-v2-participants-brands>). |

Important for DREX: **none of the aggregator documentation reviewed documents an `endToEndId`
for Cora transactions.** Pluggy's Cora connector marks "Dados de Pagamento" unavailable, and
Pluggy's transaction docs describe `paymentData` as the place where payment ids appear
(<https://docs.pluggy.ai/en/docs/products/transactions>). So the Open Finance/aggregator route
can at best produce unconfirmed entries, not Pix-keyed ones.

## 7. Cost and friction

Published prices, from Cora's **Tabela de Valores** (PDF, 2026-07) and the API Terms
(<https://cms.cora.com.br/wp-content/uploads/2026/07/Tabela-de-valores-Cora-1.pdf>,
<https://www.cora.com.br/termos-e-condicoes-de-apis/>):

| Item | Price |
|---|---|
| Account opening / maintenance | R$ 0.00 |
| Maintenance for an account with no transactions for 360 days | R$ 12.99/month |
| Pix (transfers or receipts), app/Web | **R$ 0.00** |
| TED, app/Web | R$ 0.00 |
| Boleto (non-API), after the 101st paid (non-MEI) / 11th (MEI) | R$ 1.90 per boleto |
| **Boleto issued via API** | **R$ 1.70 per paid boleto** |
| **QR Code Pix via API** | **1% of the charge, capped at R$ 0.50 per paid charge** (R$ 0.50 for charges ≥ R$ 50.00) |
| Cancel a boleto/QR issued via API | R$ 0.30 (not charged for boleto/QR generated in the app or Cora Web) |
| **TED via API** | **R$ 2.00 per TED** |
| Cora Pro plan | **R$ 44.90/month** |

Friction, as published:

- **You must have a Cora PJ account** with an active CNPJ; account opening is done in the app and
  approval can take **up to 3 business days**
  (<https://www.cora.com.br/ajuda/abrindo-sua-conta/quem-pode-abrir-conta-na-cora>;
  <https://www.cora.com.br/integracoes>).
- **Direct integration credentials are self-service** in Cora Web (Conta > Integrações via APIs >
  Integração Direta), valid for **1 year**, then must be regenerated; the app only shows status
  and allows revocation
  (<https://www.cora.com.br/ajuda/autenticacao/onde-ficam-os-dados-da-minha-credencial-de-ambiente-de-teste-de-integracao-direta/>;
  <https://www.cora.com.br/ajuda/autenticacao/entenda-os-status-da-sua-credencial-de-integracao-direta/>).
- **Partner integration requires approval**, requested in the app/Web under Conta > Integrações >
  Parceria Cora; up to 3 redirect URIs, company and responsible-party data, terms acceptance;
  Cora answers within **3 business days** and may ask for documents, including a cybersecurity
  policy
  (<https://www.cora.com.br/ajuda/integracoes-parceiras/como-solicitar-a-integracao-de-parceria-cora-e-ter-as-minhas-credenciais/>;
  <https://www.cora.com.br/termos-e-condicoes-de-apis/>).
- **API approval is discretionary and valid for 12 months**, tacitly renewable
  (<https://www.cora.com.br/termos-e-condicoes-de-apis/> §5.8).
- **Sandbox is available** (Stage); whether Stage charges the per-use fees is not stated. The fee
  table is written for production operations.
- **Conflicting statements on API access cost:** the integrations page says direct integration
  requires the **Cora Pro** plan at **R$ 44.90/month**
  (<https://www.cora.com.br/integracoes>); the help-center FAQ says "O uso da API está incluso na
  sua conta Cora. Você paga apenas pelos serviços utilizados (como boletos), não pela integração
  em si"
  (<https://www.cora.com.br/ajuda/autenticacao/entenda-os-status-da-sua-credencial-de-integracao-direta/>).
  The API Terms list only per-use fees and do not mention Cora Pro. Treat the R$ 44.90 as
  probable but not settled (Unverified).

Time to production credentials: no exact SLA published for direct integration. The only published
approval SLA is 3 business days for the partner modality; direct credentials are generated in Cora
Web, so the delay is account opening plus credential generation (both unpriced/unpublished in
duration).

## 8. What DREX would need for this institution

### Best available path today

- **Personal account: not applicable.** Cora does not open accounts for individuals (no CPF
  account), so there is no personal path at all. A DREX deployment that only serves personal
  accounts cannot cover Cora.
- **Company account: the shared Pix receipt.** It is the only documented Cora surface that carries
  the `endToEndId` (`ID da transação`). The statement API is useful as an **enricher** (amount,
  timestamp, counterparty name/document, direction) but cannot create a Pix entry, because its
  rows have no `endToEndId` and no ISPB.
- The proprietary notification webhook cannot create Pix entries either: it has no body, no Pix
  id and no resource data, and there is no "received Pix" event.

Mapping tables (the canonical item is `POST /v1/ingest/pix`; the statement row is
`entries[]` from `GET /bank-statement/statement`):

| DREX canonical field | Cora statement source | Notes |
|---|---|---|
| `e2e_id` | — | **absent**; never derive it from `transaction.id` |
| `direction` | `entries[].type`: `CREDIT` → `in`, `DEBIT` → `out` | `UNBLOCK`/`BLOCK` are not Pix |
| `amount_cents` | `entries[].amount` | already integer centavos |
| `occurred_at` | `entries[].createdAt` | example `2023-04-06T09:00:00+00`; normalize the offset |
| `counterparty.name` | `entries[].transaction.counterParty.name` | |
| `counterparty.document` | `entries[].transaction.counterParty.identity` | digits only |
| `description` | `entries[].transaction.description` | |
| `txid` | — | absent |
| bank reference | `entries[].transaction.id` (`trx_...`) | Cora's own id; store as a local reference, not as `e2e_id` |
| `counterparty.ispb` | — | no ISPB/bank field on the row |

| Receipt field (Pix layout) | DREX canonical field | Notes |
|---|---|---|
| `ID da transação` | `e2e_id` | 32 chars, `E…`/`D…` |
| `Valor` (`R$ 30,00`) | `amount_cents` | convert comma decimals and thousands dots |
| `Transferência realizada` (`29/05/2025 10:17:53`) | `occurred_at` | local time (UTC-3); the id embeds UTC |
| `De` / `Para` name | `counterparty.name` | the counterparty is the side that is not the account holder |
| `CPF:` / `CNPJ:` under `De`/`Para` | `counterparty.document` | digits only |
| `Chave:` | `counterparty.key` | optional |
| `Banco <name>` | — | no ISPB; keep as text if needed |
| `Autenticação Cora` | — | UUID control code, **not** an id |

### Concrete work items

1. **Receipt parser for the Cora layout.**
   - Detect `Comprovante de Pix` / `Transferência realizada`.
   - Parse `ID da transação` as `e2e_id` (32 chars, `E…`/`D…`); never confuse it with
     `Autenticação Cora`, which is a UUID and must be discarded for identity purposes.
   - Parse amount `R$ 1.234,56`, timestamp `dd/mm/yyyy HH:MM:SS` (Brasília time, no offset printed),
     `De`/`Para` blocks, `Chave:`, `Banco <name>`, and the agency/account line
     (`Ag 0000 - Cc 0000000-0`). Key on the labels, not on block position: the only public sample
     is Cora-as-payer, and a received-Pix layout may swap or relabel the blocks.
   - Treat a missing/blank `ID da transação` as `invalid_item` rather than minting an id.
   - Keep the boleto variant (`Comprovante de pagamento`, `Código do boleto`) out of the Pix path;
     it has no e2e and would otherwise produce a false Pix entry.
2. **Optional statement puller** against
   `GET {base}/bank-statement/statement` (Parceria or Direta base):
   - Auth: OAuth2; direct mode needs the Cora-issued client certificate + private key on every
     call, token from `POST /token`; partner mode needs `account` scope and the source-IP
     allowlist.
   - Map `entries[].transaction.id` (`trx_...`) to a local bank reference, **not** to `e2e_id`.
   - Filter Pix rows with `type=CREDIT|DEBIT` and `transaction_type=PIX`; normalize
     `createdAt` (`2023-04-06T09:00:00+00` offset without minutes) and centavos.
   - Use it only to enrich an existing entry by amount + timestamp + counterparty
     (`counterParty.name`, `counterParty.identity`), never to create one. There is no ISPB/bank
     field to map.
   - Page with `perPage <= 500`; avoid large single pages (documented 503/504). Choose
     conservative windows because the maximum `start`/`end` window is undocumented; the app keeps
     5 years.
3. **Optional notification receiver** for `POST` callbacks:
   - Accept an **empty body** and read `webhook-event-id`, `webhook-event-type`,
     `webhook-resource-id`, `user-agent`.
   - There is no signature to verify; do not treat the callback as authenticated. Verify the
     `user-agent` only as a weak hint, deduplicate by `webhook-event-id`, and dereference the
     resource with an authenticated API call.
   - `invoice.PAID` is the closest event to "Pix received", but the invoice detail has no e2e;
     the event can only trigger a receipt request or a statement sync, not an ingest.
4. **Do not build** (nothing to connect to): BCB API Pix webhook, `GET /pix`, `GET /pix/{e2eid}`,
   sent-Pix API/webhook, Open Finance accounts connector. Cora has none of these.
5. **Credential handling.** The puller, not DREX, must hold the Cora client certificate/private
   key (direct mode, 1-year validity) or the partner `client-secret` + consent tokens; rotate
   before the certificate expires. DREX stores none of this (same rule as the other banks in
   `docs/CONNECTORS.md` §6).
6. **Revisit trigger.** Cora's QR page says a Pix transfer API is under study; if it ships, add a
   sent-Pix adapter and check whether it returns `endToEndId`. Until then, outflows exist only in
   the statement (no id) and in receipts.

Relation to the existing notes: this confirms `docs/CONNECTORS.md` §8's Cora row (company only;
receipts; statement has counterparty but no id) and closes its Open Finance gap — Cora is **not**
an accounts data transmitter. It also corrects the statement response shape in
`docs/research/bank-apis-digital.md` §2.13 (`entries[]`/nested `transaction`, not
`balance`/`transactions[]`). `docs/research/receipt-layouts.md` has no Cora row; the layout above
is new.

## Unverified

- **`who` and `webhook_auth` in the JSON are `"unknown"`** because Cora has no API Pix and no Pix
  send API at all: there is no audience or callback-authentication scheme to describe. No source
  states them, so they are not guessed.
- **Pix receipt PDF text layer.** The public Pix sample is a Scribd text extraction; the original
  PDF was not downloaded and tested with `pdftotext`. The boleto PDF is confirmed text-layer.
- **The layout of a received-Pix receipt.** Only a Cora-as-payer sample was available; whether
  `De`/`Para` swap or gain a different bank line on a received Pix was not verified.
- **Whether Cora e-mails Pix receipts.** Only statement exports by e-mail are documented; no
  receipt e-mail article was found.
- **Maximum `start`/`end` window and API retention for the statement.** The reference page gives
  no limit; the app/Web keeps 5 years.
- **Whether the invoice `payments[]` items ever carry a Pix id.** The item schema documents
  `id`, `status`, `created_at`, `finalized_at`, `total_paid`, `method`, `order`, `interest`,
  `fine`; no `endToEndId`/`txid`. Whether production returns extra undocumented fields was not
  tested (no credentials).
- **Whether the proprietary notification has any authentication not in the docs** (signature,
  IP allowlist). None is documented; the only sender signal is `user-agent: Cora-Webhook`.
- **Whether Cora Pro (R$ 44.90/month) is actually required for direct integration.** The
  integrations page says yes; the help-center FAQ says API use is included in the account.
- **Belvo and Celcoin support for Cora.** Their institution lists require authentication or are
  dynamic; no Cora evidence was found.
- **Whether the Openi4Devs self-service API (as opposed to Openi's integration catalog) exposes
  Cora.** The catalog lists Cora; the developer product was not tested.
- **Exact production approval time for direct-integration credentials.** Only the partner
  modality publishes "up to 3 business days"; direct credentials are generated in Cora Web.
- **Klavi coverage.** The public participant table is lazily loaded and no Cora row was visible;
  absence was not proven.
- **Whether the Open Finance directory entry is current.** It lists only payment APIs (no
  `accounts`); the directory is the authoritative public source, but a stale entry cannot be ruled
  out.
- **Whether Cora's Open Finance payment initiation is live.** The directory publishes
  `payments-pix` 5.0.0 on Cora's authorisation server, but its `PAGTO` role claim is `Inactive`;
  the role-name semantics are not documented on a page reachable without the OFB wiki.
- **Whether any other Cora group entity is a Pix participant.** `participants.json` and the
  Open Finance directory show only `CORA SCFI` (ISPB 37880206); `CORA TECNOLOGIA` is the API
  contracting party but not a bank.
- **The MIME type the Cora app emits when sharing a receipt.** The help page says WhatsApp/e-mail
  or PDF download; the actual Android share intent was not captured.

## Source index (primary unless marked)

- Cora developer portal: <https://developers.cora.com.br/> (index at
  <https://developers.cora.com.br/llms.txt>)
- Endpoint list: <https://developers.cora.com.br/reference/lista-de-endpoints>
- Initial instructions / environments / IP allowlist:
  <https://developers.cora.com.br/docs/instrucoes-iniciais>
- Auth flows and scopes: <https://developers.cora.com.br/docs/fluxos-de-autorizacao-e-autenticacao>
- Direct integration: <https://developers.cora.com.br/docs/integracao-direta>;
  <https://developers.cora.com.br/docs/client-credentials-int-direta>;
  <https://developers.cora.com.br/docs/utilização-das-apis>
- Statement: <https://developers.cora.com.br/reference/consulta-de-extrato>
- Account data: <https://developers.cora.com.br/reference/dados-de-conta>; balance:
  <https://developers.cora.com.br/reference/saldo-de-conta>
- QR Code Pix V2: <https://developers.cora.com.br/reference/qr-code-pix-v2>
- Invoice detail: <https://developers.cora.com.br/reference/consultar-detalhes-de-um-boleto-v2>
- Transfers: <https://developers.cora.com.br/reference/iniciação-de-transferência>;
  <https://developers.cora.com.br/reference/lista-de-transferência>
- Notifications: <https://developers.cora.com.br/reference/criação-de-endpoints>;
  <https://developers.cora.com.br/reference/exemplo-de-post-da-notificação>
- API Terms: <https://www.cora.com.br/termos-e-condicoes-de-apis/>
- Fee table: <https://cms.cora.com.br/wp-content/uploads/2026/07/Tabela-de-valores-Cora-1.pdf>
- Integrations page: <https://www.cora.com.br/integracoes>
- Help center: <https://www.cora.com.br/ajuda/abrindo-sua-conta/quem-pode-abrir-conta-na-cora>;
  <https://www.cora.com.br/ajuda/extrato-e-comprovantes/como-compartilhar-um-comprovante-de-pagamento>;
  <https://www.cora.com.br/ajuda/extrato-e-comprovantes/como-exportar-o-extrato-da-conta-cora/>;
  <https://www.cora.com.br/ajuda/pix/como-posso-receber-dinheiro-via-pix/>;
  <https://www.cora.com.br/ajuda/pix/como-posso-enviar-dinheiro-via-pix/>;
  <https://www.cora.com.br/ajuda/transferencias/como-posso-ver-as-transferencias-que-ja-realizei/>
- Credentials help:
  <https://www.cora.com.br/ajuda/autenticacao/onde-ficam-os-dados-da-minha-credencial-de-ambiente-de-teste-de-integracao-direta/>;
  <https://www.cora.com.br/ajuda/autenticacao/entenda-os-status-da-sua-credencial-de-integracao-direta/>;
  <https://www.cora.com.br/ajuda/integracoes-parceiras/como-solicitar-a-integracao-de-parceria-cora-e-ter-as-minhas-credenciais/>
- Open Finance terms: <https://www.cora.com.br/termos-e-condicoes-do-open-finance>
- Regulatory index: <https://www.cora.com.br/regulatorio/>
- Open Finance Brasil directory: <https://data.directory.openbankingbrasil.org.br/participants>;
  explorer <https://web.directory.openbankingbrasil.org.br/participants>
- Pluggy: <https://docs.pluggy.ai/pt/docs/connections/connectors-coverage>;
  <https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage>;
  <https://docs.pluggy.ai/en/docs/products/transactions>
- Openi: <https://openi.com.br/integracoes?categoria=bancos>
- Klavi: <https://docs.klavi.ai/connect/participant-institutions>
- Belvo: <https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions>
- Celcoin: <https://developers.celcoin.com.br/reference/get_open-keys-itp-api-v2-participants-brands>
- Receipt samples: third-party upload (URL withheld)
  (Cora-issued Pix); third-party upload (URL withheld)
  (Cora-issued boleto, text-layer PDF)
