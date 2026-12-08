# dLocal — bank reconnaissance for DREX

Research date: **2026-12-07**. Read-only on the repository; no dLocal credentials were used and no
account was opened. Every factual claim below carries the URL it came from; anything not confirmed
is in [Unverified](#unverified). This lane extends the repository research: `docs/research/receipt-layouts.md`
has **no dLocal entry** (checked by text search on 2026-12-07), and `docs/research/aggregators.md`
does not mention dLocal, so nothing was copied.

At a glance:

| Question | Answer |
|---|---|
| Institution | `DLOCAL BRASIL IP S.A.` / `Dlocal Brasil Instituição de Pagamento S.A.`, CNPJ 25.021.356/0001-32, ISPB **25021356**, bank code **803** |
| Segments | **Both, but company-first.** dLocal is a payment processor “intermediando para empresas”; its merchant account is the core product. Personal use exists only as the `dLocal Brasil` consumer Pix wallet (published by DLocal LLP) and as a BaaS-fronted `Conta dLocal` with a Pix key; there is no self-service personal bank account with an API |
| BCB API Pix (receiving) | **Not offered.** No `/cob`, `/cobv`, `/pix` or `/webhook/{chave}`. dLocal sells its own Payins API (merchant checkout), not the BCB Pix API |
| Webhook | **Yes, proprietary.** Payins notification = flat payment object, HMAC-SHA256 in `Authorization`, retries 6×hourly + 12-hourly for 4 days (max 12). No mTLS, no IP allowlist on Payins. A separate Brazil Core Services Pix API adds OAuth2/HMAC and an `endtoend_id` field |
| Received-Pix list | **No** `GET /pix`. Payins has only `GET /payments/{id}` and `/status`, 12-month retention. dLocal Go has a merchant sales list (`GET /v1/payments`), not a Pix statement |
| Sent Pix | **Yes, Payouts v3** (`POST /payouts/v3`, `payment_method_id=INSTANT_PAYMENT`, `beneficiary.instant_payment.id` = Pix key). No documented e2e field; lookup only by `payout_id`/`external_id`, no list endpoint |
| Statement API | **No bank-account statement.** dLocal Go exports merchant sales (CSV/XLSX) and lists payments; that is a sales ledger, not an account statement, and has no e2e |
| Receipt | dLocal **does not issue receipts** for consumer purchases (“A dLocal não emite faturas ou comprovantes de nenhum tipo”). The dLocal Brasil app shows Pix receipts in-app; no public sample or e2e label found |
| Open Finance | **PISP (payment initiator), not a data transmitter.** Absent from the official Open Finance directory (0 matches for dLocal / 25021356); no aggregator lists it |
| Best DREX path | Company: dLocal Payouts (sent Pix status) + Payins (received sales), both without e2e; personal: none direct, only a BaaS-fronted `Conta dLocal` with app receipts |

## 1. Identity

- The Banco Central **“Lista de participantes ativos do Pix”** published 2026-12-07 has one dLocal
  row (CSV row 626):
  `DLOCAL BRASIL IP S.A.;25021356;25.021.356/0001-32;Instituição de Pagamento;Sim;Direta;Facultativa;Provedor de Conta Transacional;Sim;Não`
  (<https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv>,
  mirrored in the repository as `server/data/participants.json`: ISPB `25021356`, name
  `DLOCAL BRASIL IP S.A.`). The row means: BCB-authorised, **direct SPI participant**, optional Pix
  participation, **transactional account provider**, **payment initiation = Sim**, withdrawal/troco
  = Não.
- The same list states Pix direct participation from **10/07/2025** in the STR/Pix participant file
  (`spi_list.pdf`: `25021356 25021356000132 DLOCAL BRASIL INSTITUIÇÃO DE PAGAMENTO S.A. … Direto 10/07/2025`).
- Legal name and CNPJ are confirmed by dLocal's own BaaS terms: “**DLOCAL BRASIL INSTITUIÇÃO DE
  PAGAMENTO S.A.**, inscrita no CNPJ sob o nº **25.021.356/0001-32**, com sede na Avenida Paulista,
  nº 1912, Sala 102, Bela Vista, São Paulo/SP … é instituição de pagamento autorizada a funcionar
  pelo Banco Central do Brasil”
  (<https://dlocal.com/legal/termos-de-uso-dos-servicos-de-conta-de-pagamento-e-pagamentos-baas/>).
  The older account terms use “DLOCAL BRASIL PAGAMENTOS LTDA.” with the same CNPJ
  (<https://dlocal.com/wp-content/uploads/2022/10/Termos-e-condicoes-para-credenciamento-ao-sistema-dLocal.pdf>),
  and the payment-arrangement regulation also uses that old name
  (<https://dlocal.com/wp-content/uploads/2022/10/Regulamento-do-Arranjo-de-Pagamento-dLocal.pdf>).
  Treat `DLOCAL BRASIL IP S.A.` (BCB), `Dlocal Brasil Instituição de Pagamento S.A.` (current
  contracts) and `DLOCAL BRASIL PAGAMENTOS LTDA.` (pre-2026 contracts) as the same CNPJ.
- Bank code **803** and the short name `Dlocal Brasil IP S.A.` come from third-party bank-code
  directories that copy the BCB lists (Bipa: “Código do banco 803 … ISPB 25021356 … Pix:
  participante direto desde 10/07/2025”, <https://bipa.app/bancos/803>). The BCB CSV itself does
  not publish COMPE codes; 803 is therefore secondary but consistent with the CNPJ/ISPB.
- **Segments.** dLocal's support page states the model in one sentence: “dLocal Brasil Instituição
  de Pagamento S.A., prestadora dos serviços de pagamento nas modalidades de emissor de moeda
  eletrônica e iniciador de transação de pagamento, **atua como processadora de pagamentos,
  intermediando para empresas**”
  (<https://support.dlocal.com/pt-BR/>). The FAQ repeats that dLocal works with **companies**
  (“Atendemos principalmente empresas com volumes atuais ou de curto prazo significativos”,
  <https://www.dlocal.com/pt/faqs/>). Its products are Payins, Payouts and dLocal for Platforms —
  merchant-side, not a retail bank account.
- A consumer **payment account** does exist, but not as a direct retail product: the “Termos de Uso
  dos Serviços de Conta de Pagamento e Pagamentos – BaaS” regulate a `Conta de Pagamento` opened by
  dLocal **for the user of a `Tomador BaaS`** (a company that contracts dLocal's BaaS and exposes it
  to its own customers), including Pix keys and DICT registration
  (<https://dlocal.com/legal/termos-de-uso-dos-servicos-de-conta-de-pagamento-e-pagamentos-baas/>,
  clauses 1.1, 2.1, 4.6). The published list of BaaS tenants contains a single name, OKX
  (`https://d13wxjfb6x6swr.cloudfront.net/files/2026/lista_de_tomadores_baas.pdf`), i.e. this is a
  B2B2C channel, not a direct dLocal account for the general public.
- There is also a direct **consumer app**, `dLocal Brasil` (Android `com.dlocal.pix`, iOS id
  6748471305), whose store description says “Envie e receba dinheiro instantaneamente via Chave
  Pix, QR Code ou Pix Copia e Cola. Acesse Pix Automático, Pix Saque e muito mais”
  (<https://play.google.com/store/apps/details?id=com.dlocal.pix>,
  <https://apps.apple.com/br/app/dlocal-brasil/id6748471305>). The screenshots show a personal Pix
  wallet with `Saldo`, `Chave Pix`, `Agência e Conta`, `Pix com Chave`, `Receber Pix` and
  `Extrato` (screenshot 1), a key-registration flow (screenshot 2) and a send-Pix flow
  (screenshot 3). The app is published by **DLocal LLP** (UK), not by the Brazilian IP, which
  matters for who holds the account. The repository's own key-stock ranking already shows both
  sides: **#19 for companies with 453,773 keys (0.8562% of PJ keys)** and #71 for individuals with
  98,375 keys (`banks/_ranking.md`, §PJ table; source series at
  <https://www.bcb.gov.br/estabilidadefinanceira/pix-em-numeros-estatisticas>). Most of the PJ
  stock is explained by dLocal's PSP/merchant keys, not by company accounts in the retail sense.
- **Conclusion on identity/segments:** the entity is a BCB-authorised payment institution and direct
  Pix participant; its commercial account product is for **companies** (merchants/platforms). The
  `Conta dLocal` with a Pix key is real, but it is opened inside a BaaS tenant's platform for that
  tenant's users (PF or PJ), and the direct app is a consumer Pix wallet operated by DLocal LLP.
  There is no published direct “open a dLocal company account” or “open a dLocal personal account”
  flow.
  For the machine-readable summary, **`segments.personal = true` and `segments.company = true`**: a
  personal Pix wallet (app) and BaaS `Conta dLocal` for PF/PJ users exist, and the company merchant
  account is the core product. “Personal” does **not** mean a self-service personal bank account
  with an API; it means the app/BaaS wallet channel. There is no published direct account-opening
  flow for either segment.
- **MEI.** No MEI-specific account or API is published. The enterprise product is sold to companies
  with volume; dLocal Go's KYC article distinguishes only “pessoa singular” and “coletiva” and asks
  the company for its tax registration and shareholder documents, with no MEI tier
  (<https://helpcenter.dlocalgo.com/pt-BR/articles/9567053-que-documentos-tenho-de-apresentar-para-criar-a-minha-conta>).
  A MEI that wants dLocal Go would sign up as a company (CNPJ) and be processed as PJ, not as a
  special segment.

## 2. Banco Central API Pix (receiving side)

**Not offered.** dLocal is a Pix participant and a PSP, but it does not expose the BCB Pix API
(`/cob`, `/cobv`, `/pix`, `/pix/{e2eid}`, `/webhook/{chave}`) to its customers. What it sells is its
own Payins API, where dLocal is the receiver and the merchant gets a payment status.

Evidence:

- The public API reference has no Pix receiving endpoints; the Payins section lists only
  `POST /payments`, `GET /payments/{payment_id}`, `GET /payments/{payment_id}/status`, refunds,
  chargebacks and enrollments, with base URL `https://api.dlocal.com`
  (<https://docs.dlocal.com/reference/api>,
  <https://docs.dlocal.com/reference/create-payment>,
  <https://docs.dlocal.com/reference/retrieve-a-payment>,
  <https://docs.dlocal.com/reference/retrieve-a-payment-status>). The full documentation index
  (`https://docs.dlocal.com/llms.txt`) contains no `/cob`, `/cobv`, `/pix` or `/webhook/{chave}`
  entry.
- The Pix guide describes only two merchant flows, `REDIRECT` and `DIRECT`, using
  `payment_method_id: "PQ"`, and returns either a `redirect_url` or a Pix `ticket.number` /
  `ticket.barcode` for the merchant's checkout
  (<https://docs.dlocal.com/docs/pix-payments>). The payer pays **dLocal**, not a merchant-owned
  Pix key, and the merchant is credited by settlement.
- The separate **Brazil Core Services** API is the closest thing to a Pix API, but it is a merchant
  API for Pix **infractions** and QR decoding, not for receiving Pix: base
  `https://api.dlocal.com/dlocalbank/pix`, one documented path
  `/dlocalbank-merchantpixapi/infraction/{id}` plus infraction and decode-QR notifications
  (<https://docs.dlocal.com/reference/get-infraction-by-id>,
  <https://docs.dlocal.com/reference/infractions-notifications>,
  <https://docs.dlocal.com/reference/decode-qr-code-notifications>). The OpenAPI description calls it
  “dLocal Bank Pix API for merchant Pix operations”, and the notification docs say the callback URL
  is the one “sent in the account creation request” — an account-creation endpoint that is **not**
  in the public reference (see Unverified).

### Who can get credentials, and how

- **Companies only, contract-first.** The credentials are merchant credentials issued after
  commercial onboarding: “Production access is available once your commercial onboarding is
  complete … Your agreement with dLocal is signed; Your KYC and onboarding requirements are
  approved; Your integration has been successfully tested in Sandbox”
  (<https://docs.dlocal.com/docs/enable-live-mode>). For Payouts/Brazil Core Services the
  `client_id`/`client_secret` are “provided by your assigned Technical Account Manager” or by
  e-mail to `integrations@dlocal.com`
  (<https://docs.dlocal.com/reference/security-payouts-v3>,
  <https://docs.dlocal.com/reference/security>).
- **No self-service for the core API.** The dLocal Go product is self-service (sandbox signup at
  `https://dashboard-sbx.dlocalgo.com/signup`, live at `https://dashboard.dlocalgo.com/signup`,
  keys under Connections → API, `Authorization: Bearer <API_KEY>:<SECRET_KEY>`)
  (<https://docs.dlocalgo.com/integration-api/get-started/environments-and-api-keys>), but it is a
  merchant collections/payouts product, not a Pix account API.

### OAuth scopes, certificates, sandbox

- **Payins:** HMAC-SHA256, no OAuth. Headers `X-Date`, `X-Login`, `X-Trans-Key`, `X-Version: 2.1`,
  `User-Agent`, `Authorization: V2-HMAC-SHA256, Signature: <hmac(secretKey, X-Login+X-Date+rawBody)>`
  (<https://docs.dlocal.com/reference/payins-security>).
- **Payouts v3 / Brazil Core Services:** OAuth2 **client credentials** at
  `POST https://api.dlocal.com/oauth/token` with `grant_type=client_credentials`, `client_id`,
  `client_secret`; response has `access_token`, `scope` (example `"payouts"`), `expires_in: 180`,
  `token_type: "Bearer"`; subsequent calls use `Authorization: Bearer <token>` plus `X-Date` and
  `X-Version: 3.0` (<https://docs.dlocal.com/reference/security-payouts-v3>). No per-endpoint Pix
  scope list is published; the only scope value shown is `payouts`
  (<https://docs.dlocal.com/reference/security-payouts-v3>,
  <https://docs.dlocal.com/reference/security>).
- **Certificates:** Payins uses **IP whitelisting**, not mTLS, by default; if static IPs are
  impossible there is a **mutual-TLS alternative subdomain** `https://sandbox-cert.dlocal.com`
  (and the production equivalent), where the merchant purchases a client certificate from a
  trusted CA and sends the certificate plus issuer/subCA/root chain to dLocal for approval
  (<https://docs.dlocal.com/docs/initial-settings>). This is dLocal's own mTLS, **not** the BCB Pix
  certificate programme (ICP-Brasil / Open Finance mTLS).
- **Payouts v3 requires IP whitelisting in both Sandbox and Live**: “IP whitelisting is required
  for Payouts API v3 credentials in both Sandbox and Live (Production). Requests from unregistered
  IP addresses are rejected” (<https://docs.dlocal.com/reference/security-payouts-v3>), with error
  `4002 Unregistered IP address` (<https://docs.dlocal.com/reference/get-payout-v3>).
- **Sandbox:** `https://sandbox.dlocal.com` for the core API (Payins/Payouts/Brazil Core Services),
  with simulated statuses; Payouts lets the merchant force a status via the `description` field
  (`DELIVERED:PAID`, `DELIVERED:3000`) (<https://docs.dlocal.com/reference/environments-payouts-v3>,
  <https://docs.dlocal.com/reference/environment>). dLocal Go uses `https://api-sbx.dlocalgo.com`
  (<https://docs.dlocalgo.com/integration-api/get-started/environments-and-api-keys>).

### Webhook: registration, authentication, retries, body

**Payins (the Pix payin notification):**

- Registration: the `notification_url` is sent in each `POST /payments` request, or configured as
  the “Payins notification URL” in the Merchant Dashboard (Settings → Integration → Endpoint URLs);
  the per-payment field overrides the dashboard value
  (<https://docs.dlocal.com/docs/receive-notifications>,
  <https://docs.dlocal.com/docs/initial-settings>).
- Transport: HTTPS only, TLS 1.2, standard port 443
  (<https://docs.dlocal.com/docs/receive-notifications>). No mTLS and no IP allowlist is documented
  for the Payins callback.
- Authentication: HMAC-SHA256 over `X-Login + X-Date + raw body` with the merchant's secret key,
  sent as `Authorization: V2-HMAC-SHA256, Signature: …`; the same scheme as API requests
  (<https://docs.dlocal.com/docs/receive-notifications>,
  <https://docs.dlocal.com/reference/payins-security>).
- Retries: “hourly retries: every 1 hour for 6 hours (up to 6 attempts)”, then “bi-daily retries:
  every 12 hours for 4 days”, maximum **12 attempts**, until any `2xx`
  (<https://docs.dlocal.com/docs/receive-notifications>).
- Body: **the payment object itself**, not a `{"pix":[...]}` envelope. Example fields:
  `id`, `amount`, `status` (`PAID`), `status_detail`, `status_code`, `currency`, `country`,
  `payment_method_id` (`PQ`), `payment_method_type`, `payment_method_flow`, `payer` (name, email,
  user_reference), `order_id`, `notification_url`, `created_date`
  (<https://docs.dlocal.com/docs/receive-notifications>). There is **no `endToEndId`**, no
  `valor`/`horario`/`txid`/`chave`/`infoPagador`/`devolucoes`; `amount` is a JSON number in major
  units, `created_date` is ISO-8601 with offset.
- Deviations from the BCB callback, explicitly:
  1. different envelope: flat payment object, no `pix` array;
  2. different path: the merchant's arbitrary `notification_url`, no `/pix` suffix;
  3. no `endToEndId` field at all (the closest generic field is
     `result_info.external_reference_number`, described only as “Reference number assigned by the
     payment method or processor, used for reconciliation”, not as an e2e)
     (<https://docs.dlocal.com/reference/retrieve-a-payment>);
  4. authentication is HMAC-SHA256 over merchant credentials, not BCB mTLS;
  5. status is dLocal's `PAID`/`PENDING`/`REJECTED`/`CANCELLED` model, not the BCB Pix
     `EM_PROCESSAMENTO`/`CONCLUIDA`/`DEVOLVIDA` model.
- **Payouts v3 notification:** same `notification_url` mechanism, but the body is the **full payout
  object** (same schema as `GET /payouts/v3`), sent on every status change; registration via
  Merchant Dashboard → Settings → Developers → Integration → Payouts Notification URL
  (<https://docs.dlocal.com/reference/notification-parameters-payouts-v3>). Retry is queue-based
  with progressive backoff and a dead-letter queue, no fixed schedule published
  (<https://docs.dlocal.com/reference/notification-parameters-payouts-v3>).
- **Brazil Core Services infraction/QR notifications:** delivered to the `notification_url` sent in
  the account-creation request; retried **once an hour for 7 days**; HMAC-SHA256 in a plain
  `Signature` header without the `V2-HMAC-SHA256, Signature:` prefix
  (<https://docs.dlocal.com/reference/infractions-notifications>,
  <https://docs.dlocal.com/reference/decode-qr-code-notifications>). The decode-QR body is the only
  place where a dLocal Pix payload documents an e2e field, and it is spelled **`endtoend_id`**
  (not `endToEndId`), e.g. `{"payment_id":"pay-001","endtoend_id":"E00000000202607150000000000000001",…}`
  (<https://docs.dlocal.com/reference/decode-qr-code-notifications>).
- **Contradiction to record:** the Brazil Core Services `Security` page says “Authentication: OAuth2
  Bearer Token” (<https://docs.dlocal.com/reference/security>), while the `get-infraction` OpenAPI
  and code sample use `X-Login`/`X-Trans-Key` and `Authorization: V2-HMAC-SHA256, Signature: …`
  (<https://docs.dlocal.com/reference/get-infraction-by-id>). The notification docs use HMAC. Do not
  assume one scheme without a test account.

### Received-Pix list endpoint and retention

- **No list endpoint.** Payins exposes only `GET /payments/{payment_id}` and
  `GET /payments/{payment_id}/status`; both are limited to **12 months** (“Payments can only be
  retrieved within 12 months of their creation date. Requests for payments older than 12 months
  will return 404 Not Found”)
  (<https://docs.dlocal.com/reference/retrieve-a-payment>,
  <https://docs.dlocal.com/reference/retrieve-a-payment-status>). There is no `GET /pix`, no
  date-range query and no cursor.
- The only listing APIs in the dLocal surface are **dLocal Go** `GET /v1/payments` (merchant sales;
  `start_date`, `end_date`, `country`, `client_email`, `page`, `size` max 20;
  <https://docs.dlocalgo.com/integration-api/api-reference/payments/list-payments>) and its
  CSV/XLSX export in the dashboard
  (<https://helpcenter.dlocalgo.com/pt-BR/articles/8038154-posso-baixar-um-relatorio-com-todas-as-minhas-transacoes>).
  Neither is a Pix statement and neither returns e2e.
- dLocal does not publish a retention period for dashboard/report data; only the 12-month API
  lookup limit is documented. Treat 12 months as the maximum programmable window.

## 3. Pix sent by the account holder

**Yes, through Payouts v3**, but “account holder” here means a merchant paying third parties from
its dLocal balance, not a retail customer sending a Pix from a dLocal account.

- Endpoint: `POST https://api.dlocal.com/payouts/v3` (sandbox
  `https://sandbox.dlocal.com/payouts/v3`), `X-Version: 3.0`, `Authorization: Bearer <OAuth token>`,
  IP-whitelisted (<https://docs.dlocal.com/reference/requesting-payout-v3>,
  <https://docs.dlocal.com/reference/security-payouts-v3>).
- Pix fields: `payment_method_id: "INSTANT_PAYMENT"`, `country: "BR"`, `currency: "BRL"`,
  `flow_type: B2C|B2B|P2P`, `purpose` (mandatory), `beneficiary.instant_payment.id` = the Pix key
  (email, phone with country code, CPF/CNPJ, or random EVP), `beneficiary.document.id`,
  `beneficiary.first_name`/`last_name` or `business_name`, `amount`, `external_id` (max 100),
  optional `notification_url`, `description`, `on_hold`
  (<https://docs.dlocal.com/docs/brazil-payouts-v3>,
  <https://docs.dlocal.com/reference/requesting-payout-v3>). The Pix key type is inferred from the
  value; an optional `beneficiary.instant_payment.type` (`PIX_email`, etc.) appears in the code
  sample but is not in the mandatory table
  (<https://docs.dlocal.com/reference/requesting-payout-v3>).
- Status: `GET https://api.dlocal.com/payouts/v3?payout_id=…` or `?external_id=…`; response includes
  `id` (`PO-<MID>-UUID`), `external_id`, `status`, `status_code`, `status_detail`, `created_date`,
  `last_updated`, `payment_method_id`, `amount`, `amount_details`, `beneficiary`, and (only in the
  example, not in the schema) `network_reference_id` (<https://docs.dlocal.com/reference/get-payout-v3>).
  The status webhook is the same object
  (<https://docs.dlocal.com/reference/notification-parameters-payouts-v3>). Pix statuses follow the
  generic payout model `PENDING`/`PROCESSING`/`ON_HOLD`/`DELIVERED`/`COMPLETED`/`CANCELLED`/`REJECTED`/`FAILED`
  (<https://docs.dlocalgo.com/integration-api/get-started/notifications>).
- **`endToEndId`: not documented.** The payout schema and notification examples contain no
  `endToEndId`, `end_to_end_id` or `endtoend_id`. The only candidate, `network_reference_id`, is
  shown as `"589989644"` — nine digits, not the 32-character Pix e2e format — and is absent from the
  schema properties, so it cannot be treated as the e2e
  (<https://docs.dlocal.com/reference/get-payout-v3>). This is a **negative finding**, not proof
  that the production payload omits it (see Unverified).
- **Historical listing: no.** The API can fetch a payout only by `payout_id` or `external_id` you
  already hold; there is no list endpoint, no date filter and no pagination
  (<https://docs.dlocal.com/reference/get-payout-v3>). The dLocal Go variant likewise exposes only
  create/retrieve/cancel for payouts, plus a separate merchant `GET /v1/payments` for sales, not
  payouts (<https://docs.dlocalgo.com/integration-api/api-reference/payouts-v1>).
- **Who:** company/merchant (B2B, B2C and P2P flows are all merchant-initiated payouts; the
  `flow_type` describes the beneficiary, not the account holder). There is no personal
  “send a Pix” API for a dLocal account holder; the consumer app is UI-only.
## 4. Statement (extrato) API

**There is no bank-account statement API for dLocal account holders.** The data dLocal exposes is
merchant-centric and does not model a transactional account statement.

*JSON semantics:* `statement_api.offered = "no"` because no account statement exists; `carries_e2e`
and `carries_counterparty` are also `"no"` because there is no statement row to carry them. The
dLocal Go sales list does return payer first/last name, e-mail and document, but that is a merchant
sales record, not an account statement, and it still has no bank name or ISPB.

- The consumer app shows `Saldo`, `Extrato` and a movement history; the BaaS terms say the user
  “terá acesso ao saldo disponível, ao histórico de movimentações e às transações realizadas ou
  pendentes de pagamento” and that this constitutes the account statement
  (<https://dlocal.com/legal/termos-de-uso-dos-servicos-de-conta-de-pagamento-e-pagamentos-baas/>,
  clause 4.3; app screenshots at
  <https://play.google.com/store/apps/details?id=com.dlocal.pix>). No endpoint is published for
  this history.
- The only documented transaction-listing API is **dLocal Go** `GET /v1/payments`
  (`start_date`, `end_date` YYYY-MM-DD, `country`, `client_email`, `page` from 0, `size` max 20),
  returning **sales**: `id`, `amount`, `balance_amount`, `balance_fee`, `currency`,
  `payment_method_type`, `country`, `created_date`, `approved_date`, `status`, `order_id`, `payer`
  (`first_name`, `last_name`, `email`, `document_type`, `document`), card/bin data
  (<https://docs.dlocalgo.com/integration-api/api-reference/payments/list-payments>). There is no
  `endToEndId`, no Pix key, no counterparty bank name and no ISPB; `payer.document` is the only
  document field, and it is optional.
- The merchant dashboard has a report download (CSV/XLSX) with all transactions and optional
  status/country filters (<https://helpcenter.dlocalgo.com/pt-BR/articles/8038154-posso-baixar-um-relatorio-com-todas-as-minhas-transacoes>),
  but it is the same sales ledger, not a Pix statement.
- dLocal's main (enterprise) API has **no** list endpoint at all; the payment object is retrievable
  only by `payment_id` and only for 12 months
  (<https://docs.dlocal.com/reference/retrieve-a-payment>).
- **History depth:** 12 months for API lookup; dashboard/report retention is not published.
- **Who may use it:** companies with a dLocal Go merchant account (self-service, PF or PJ) or a
  dLocal enterprise merchant account. Not a personal banking statement API.

## 5. Receipts

- **dLocal does not issue a receipt for the consumer's purchase.** Its own help center: “A dLocal
  não emite faturas ou comprovantes de nenhum tipo já que não somos os responsáveis pela venda do
  produto/serviço. Para obter essa informação, por favor, entre em contato diretamente com o site
  onde realizou a compra ou na instituição financeira onde você realizou o pagamento”
  (<https://support.dlocal.com/pt-BR/articles/10871343-preciso-de-um-comprovante-da-minha-compra>).
  Two further article IDs carry the same text
  (<https://support.dlocal.com/pt-BR/articles/10872837-preciso-de-um-comprovante-da-minha-compra>,
  <https://support.dlocal.com/pt-BR/articles/10872896-preciso-de-um-comprovante-da-minha-compra>).
- **What exists instead:** the dLocal Brasil app shows and shares Pix receipts. The store listing
  says “Consulte e compartilhe comprovantes de pagamentos e transferências sempre que precisar” in
  the app description (App Store metadata returned by the iTunes lookup API for id 6748471305;
  the same description is rendered at <https://apps.apple.com/br/app/dlocal-brasil/id6748471305>).
  The Android listing only advertises “Sua experiência Pix completa e segura”
  (<https://play.google.com/store/apps/details?id=com.dlocal.pix>). The iOS/Android screenshots
  inspected on 2026-12-07 show a Pix wallet with `Saldo`, `Chave Pix`, `Agência e Conta`,
  `Pix com Chave`, `Receber Pix` and `Extrato`, a `Minhas Chaves` key-registration flow and a
  `Pix com Chaves` send flow; none of the published screenshots shows a receipt layout. The
  screenshots were not archived in this lane.
- **Formats:** not documented. The app's share sheet is the only stated path (“compartilhe
  comprovantes”); whether it exports PDF with a text layer, an image, or text is unknown. No help
  article, press kit or developer doc publishes a sample.
- **e2e label on the receipt:** unknown. The only dLocal field documented with an e2e is the
  **Brazil Core Services decode-QR notification**, where it is `endtoend_id`
  (<https://docs.dlocal.com/reference/decode-qr-code-notifications>), not a receipt label. The Pix
  payin, payout, payment object and dLocal Go payment object have no e2e field at all.
- **E-mail receipts:** unknown. The terms say e-mail/phone are valid communication channels and
  that communications “disponibilizadas diretamente em sua Conta de Pagamento” count as received
  (<https://dlocal.com/legal/termos-de-uso-dos-servicos-de-conta-de-pagamento-e-pagamentos-baas/>,
  clause 12.1), but no receipt e-mail is promised. The help center has no “receipt by e-mail”
  article. The Payouts API does send a payout confirmation to `beneficiary_email` if supplied
  (<https://docs.dlocalgo.com/integration-api/api-reference/payouts-v1/create-a-payout>), which is a
  payout notice, not a Pix receipt.
- **Sample layout published?** **No.** No PDF/JPG/HTML sample was found on dlocal.com, support
  .dlocal.com, docs.dlocal.com or the app stores. This is the largest receipt gap for DREX: without
  a real sample the parser cannot be written for dLocal.

## 6. Open Finance

- **dLocal is a certified Pix payment initiator (PISP), not a data transmitter.** Its press release
  says it became “a certified Payment Initiation Service Provider (PISP) in Brazil, authorized by
  the Central Bank. This certification enables dLocal to facilitate Pix payments directly within
  the Open Finance ecosystem”
  (<https://www.dlocal.com/press-releases/dlocal-becomes-certified-payment-initiation-service-provider-for-pix-streamlining-payments-for-global-companies-in-brazils-open-finance-ecosystem/>).
  The 2023 licence release adds: the licence “allows dLocal to accept deposits from the public,
  manage e-wallets, and participate directly in Brazil’s payments systems including Pix.
  Additionally, dLocal became a payment initiator, enabling it to access Brazil’s new Open Banking
  initiative as well as initiating third-party Pix payments”
  (<https://www.dlocal.com/press-releases/dlocal-licensed-by-central-bank-of-brazil-as-payments-institution/>).
  The BaaS/Conta dLocal terms describe dLocal “como iniciadora de transação de pagamento no Open
  Finance” requesting a Pix transfer from the user's bank to the `Conta dLocal`
  (<https://dlocal.com/legal/termos-de-uso-dos-servicos-de-conta-de-pagamento-e-pagamentos-baas/>;
  the “Transferências Inteligentes” terms at
  <https://d13wxjfb6x6swr.cloudfront.net/files/2025/03/dlocal_-_tc_transfere%CC%82ncias_inteligentes.docx_1.pdf>
  define the same PISP role, clause 1.1).
- **Not in the official Open Finance directory.** The BCB/Open Finance Brasil participant directory
  snapshot of 2026-12-07 (`https://data.directory.openbankingbrasil.org.br/participants`, 105 active
  organisations) contains **zero** matches for `dlocal`, `DLOCAL BRASIL`, `25021356` or
  `25.021.356/0001-32`; the repository's own cross-check agrees (`.official_directory_snapshot` in
  `banks/_aggregator-coverage.json`; `accounts_brands` and `active_organisations` lists). So as of
  this date dLocal has no Open Finance authorisation server, no `CONTA`/`DADOS`/`PAGTO` role in the
  directory, and is not a data transmitter. The PISP certification is a BCB authorisation, but it is
  not represented as an Open Finance participant entry.
- **Aggregators:** none of the eight aggregators with developer APIs reviewed in
  `banks/_aggregator-coverage.json` lists dLocal: Pluggy 142 institutions, Belvo 29, Klavi 70,
  Tecnospeed 136 — no dLocal name; Celcoin/Openi/Lina/Iniciador resolve the official directory at
  runtime, which has no dLocal. The repository's `_aggregator-coverage.md` §1 table and
  `_aggregator-coverage.json` `.aggregators[].institutions` are the evidence; a raw grep for
  “dlocal” over the file returns nothing.
- **Consequence:** Open Finance is **not** a data path for reading dLocal Pix history. It is only a
  payment-initiation path (and only where a merchant integrates dLocal's PISP flow, not where a DREX
  user wants a statement).

## 7. Cost and friction

- **Enterprise dLocal: no published price.** “The commercial terms are customized for each company.
  Contact our team to discuss your target markets, payment flows and requirements”; pricing is
  “personalized proposals” and the FAQ describes transaction fees for collections plus optional
  payout/compliance capabilities
  (<https://www.dlocal.com/pt/faqs/>, sections “Como os preços são estruturados” and “As propostas
  comerciais são personalizadas”). There is no public rate card, minimum contract or onboarding SLA.
- **Volume threshold / manual approval.** dLocal targets companies “with significant current or
  short-term volumes”; smaller companies are routed to partners or fewer markets
  (<https://www.dlocal.com/pt/faqs/). Sandbox access is explicitly **not** production approval:
  “O acesso ao sandbox destina-se à avaliação técnica e não constitui aprovação para uso em
  produção … Antes de entrar em produção, as empresas concluem os processos aplicáveis de
  integração, due diligence e configuração de conta”
  (<https://www.dlocal.com/pt/faqs/>). Production activation requires a signed agreement, approved
  KYC/onboarding and a tested sandbox integration
  (<https://docs.dlocal.com/docs/enable-live-mode>). No published time-to-production.
- **Credentials:** sandbox credentials are available in the Merchant Dashboard immediately after
  account creation, but live credentials require the onboarding above; for Payouts/Brazil Core
  Services the OAuth client id/secret come from a Technical Account Manager
  (<https://docs.dlocal.com/docs/get-api-credentials>,
  <https://docs.dlocal.com/reference/security-payouts-v3>). IP whitelisting is mandatory for
  Payouts in both environments, which adds a network change to any integration
  (<https://docs.dlocal.com/reference/security-payouts-v3>).
- **dLocal Go (SMB/self-service): no fixed fee, per-transaction only.** “Não existe nenhum tipo de
  custo fixo para usar a plataforma da dLocal Go, nem mesmo de manutenção. Somente cobramos uma
  tarifa por transação aceita”; the rate depends on payment method and payer country, and the site
  is the only rate reference
  (<https://helpcenter.dlocalgo.com/pt-BR/articles/7229153-quais-custos-tenho-com-dlocal-go>,
  <https://helpcenter.dlocalgo.com/pt-BR/articles/7239993-quais-sao-os-custos-de-vender-com-a-dlocal-go>).
  The public coverage page advertises “Pague por transação … só cobramos tarifa por transação,
  reembolso ou saque de menos de USD 10”, but does **not** publish the Pix percentage
  (<https://dlocalgo.com/pt/cobertura>). Minimum sale is USD 1 or local equivalent
  (<https://helpcenter.dlocalgo.com/pt-BR/articles/7240013-qual-e-o-valor-minimo-que-posso-vender>).
- **Settlement timing (dLocal Go):** card 7 days, bank transfer/Pix/cash 3 days to the dLocal Go
  balance, then up to 48 business hours to the bank; withdrawals are **bank transfer, not Pix**
  (“Ainda não realizamos transferências via PIX, apenas transferências bancárias tradicionais”)
  (<https://dlocalgo.com/pt/cobertura>,
  <https://helpcenter.dlocalgo.com/pt-BR/articles/7846653-posso-retirar-o-meu-dinheiro-via-pix>).
  The main Payouts API does support Pix out, so the two products differ.
- **Account/contract friction:** dLocal Go signup is self-service with KYC documents (bank statement,
  ID, proof of address, tax status; company documents and shareholders if PJ), no published approval
  SLA (<https://helpcenter.dlocalgo.com/pt-BR/articles/9567053-que-documentos-tenho-de-apresentar-para-criar-a-minha-conta>).
  dLocal Go live account is a separate signup, and sandbox keys do not carry over
  (<https://docs.dlocalgo.com/integration-api/get-started/go-live>).
- **Published Pix economics in Brazil (context only):** dLocal's own blog states Pix merchant fees
  “estão em torno de 0,22%” versus ~2.2% for credit cards, but that is a market statement, not a
  dLocal price (<https://dlocal.com/pt/blog/mercados-e-consumidores/pix-um-guia-do-sistema-de-pagamento-instantaneo-do-brasil/>).
## 8. What DREX would need for this institution

**Best available path today.**

- **Company account:** the only programmable path is a **dLocal enterprise merchant integration**
  (contract + KYC + TAM-issued OAuth credentials). Use **Payins** to observe incoming Pix payments
  and **Payouts v3** to observe outgoing Pix, both keyed by dLocal's own ids, both without an e2e.
  If the company only sells through dLocal and has no enterprise contract, **dLocal Go** is the
  self-service alternative (`GET /v1/payments` + dashboard CSV/XLSX), but it still has no e2e and no
  Pix payout in the UI.
- **Personal account:** **no direct path.** A dLocal-branded personal Pix wallet exists in the
  `dLocal Brasil` app (DLocal LLP), and a `Conta dLocal` with a Pix key can exist inside a BaaS
  tenant (currently OKX), but neither publishes an API, a statement feed, an e2e field or a receipt
  sample. For DREX, treat personal dLocal as **manual receipt capture only** until a real account
  and sample are available.

**Concrete work items.**

1. **Do not build a BCB Pix connector for dLocal.** There is no `/cob`, `/cobv`, `/pix`,
   `/pix/{e2eid}` or `/webhook/{chave}`; no OAuth Pix scopes, no ICP-Brasil mTLS, no BCB callback.
2. **Payins webhook adapter (company).** Accept the flat payment object at the merchant's
   `notification_url`; verify `Authorization: V2-HMAC-SHA256, Signature: hmac_sha256(secretKey,
   X-Login + X-Date + rawBody)`; map `id`, `amount` (major units → centavos), `currency`,
   `country`, `status` (`PAID` → received), `created_date`, `approved_date`, `order_id`,
   `payer.name`/`email`/`document`, `payment_method_id` (`PQ`). Do **not** look for `pix[]`,
   `endToEndId`, `valor`, `horario`, `txid`, `chave`, `infoPagador` or `devolucoes`. Store the raw
   body. Implement idempotency by `id` + `status`; tolerate the same notification more than once
   and the 12-attempt retry schedule (6×hourly, then 12-hourly for 4 days).
3. **Payins backfill.** `GET /payments/{id}` and `/status` only, 12-month window; no list, so a
   backfill requires the merchant's own order ids. Add a reconciliation job that pulls by known
   `order_id`/payment id from the merchant's database, not a date range.
4. **Payouts v3 puller (company, outgoing Pix).** OAuth2 client credentials (`POST /oauth/token`,
   `scope: payouts`, 180 s token), `Authorization: Bearer`, `X-Date`, `X-Version: 3.0`,
   IP-whitelisted. `POST /payouts/v3` with `payment_method_id=INSTANT_PAYMENT`,
   `beneficiary.instant_payment.id = <Pix key>`, `flow_type`, `purpose`, `amount`, `external_id`.
   Map `id`, `external_id`, `status`, `status_code`, `created_date`, `last_updated`,
   `payment_method_id`, `amount`, `beneficiary.document.id` to the canonical sent-Pix item. Treat
   `network_reference_id` as **not** an e2e unless a production sample proves otherwise.
5. **Payouts history limitation.** There is no list endpoint; index every `POST /payouts/v3`
   response and every webhook locally, keyed by `external_id`, and use `GET /payouts/v3?
   external_id=…` only for status refresh. Do not promise a historical pull.
6. **Brazil Core Services (optional, only if the company disputes Pix).** If a merchant needs
   infraction data, add the `dlocalbank/pix` API: `GET
   /dlocalbank-merchantpixapi/infraction/{id}`, `transaction.end_to_end_id`, payer/receiver
   name/tax_id/PSP ISPB/account, and the `Signature` HMAC notification (hourly for 7 days). Resolve
   the OAuth-vs-HMAC contradiction against a test account before coding. This is **not** a
   statement feed; it only returns transactions tied to an infraction.
7. **dLocal Go fallback (company, sales ledger).** `GET https://api.dlocalgo.com/v1/payments` with
   `Authorization: Bearer <API_KEY>:<SECRET_KEY>`, `start_date`/`end_date`/`country`/`client_email`,
   `page`/`size` max 20. Map `id`, `amount`, `balance_amount`, `balance_fee`, `currency`,
   `payment_method_type`, `country`, `created_date`, `approved_date`, `status`, `order_id`,
   `payer.first_name`/`last_name`/`email`/`document_type`/`document`. No e2e, no bank/ISPB. Use the
   dashboard CSV/XLSX export for bulk history.
8. **Receipt pipeline (personal/BaaS).** Since dLocal publishes no receipt sample and no e2e label,
   the parser must be built from a **real** `dLocal Brasil` app receipt obtained from a test
   account: capture the share output (PDF/image/text), extract the e2e, and only then add a
   `dlocal` receipt profile. Do not guess `endToEndId`, `E2E ID`, `ID fim a fim` or
   `endtoend_id` as the label. The only documented spelling anywhere is `endtoend_id` in the
   decode-QR notification, which is not a receipt.
9. **Open Finance: do not register dLocal as a data source.** It is absent from the official
   directory (0 of 105 active organisations) and from all eight aggregator lists. If a dLocal
   payment-initiation use case appears, model it as `PISP`/`PAGTO`, not as `DADOS`/`CONTA`.
10. **Segments and UI.** Mark dLocal as **company-first**; expose the dLocal Go sales connector for
    companies, and a “manual receipt” path for the personal app. Do not offer “connect dLocal
    account” as an Open Finance connection.
11. **Retention and consent.** Enforce the 12-month Payins lookup limit, store webhook bodies
    indefinitely (subject to LGPD), and handle `4002 Unregistered IP` for Payouts by failing with a
    clear configuration error rather than retrying.
12. **Test matrix.** Payins: `REDIRECT` and `DIRECT`, `PQ`, `PAID`/`PENDING`/`REJECTED`, duplicate
    notifications, 12-attempt retry. Payouts: `INSTANT_PAYMENT` B2C/B2B/P2P, `ON_HOLD` →
    `RELEASE`, `CANCELLED`, `REJECTED`, `DELIVERED`, missing e2e. dLocal Go: pagination max 20,
    date filters, CSV export. Brazil Core Services: infraction and decode-QR notifications,
    `endtoend_id`, HMAC `Signature` header.

### JSON decision log

Every `"yes"`/`"no"` in `dlocal.json` maps to the section above and to these primary URLs.

| JSON key | Value | Primary source |
|---|---|---|
| `api_pix.offered` | `no` | <https://docs.dlocal.com/reference/api> (no `/cob`, `/cobv`, `/pix`, `/pix/{e2eid}`, `/webhook/{chave}`); <https://docs.dlocal.com/llms.txt> |
| `api_pix.who` | `unknown` | `api_pix.offered = no`, so there is no API audience; the merchant product itself is company-only (<https://support.dlocal.com/pt-BR/>, <https://docs.dlocal.com/docs/enable-live-mode>) |
| `api_pix.webhook` | `yes` | <https://docs.dlocal.com/docs/receive-notifications> |
| `api_pix.webhook_auth` | `hmac` | <https://docs.dlocal.com/docs/receive-notifications>; <https://docs.dlocal.com/reference/payins-security> |
| `api_pix.received_list` | `no` | <https://docs.dlocal.com/reference/retrieve-a-payment>; <https://docs.dlocal.com/reference/retrieve-a-payment-status> |
| `api_pix.sandbox` | `yes` | <https://docs.dlocal.com/reference/environment>; <https://docs.dlocal.com/reference/environments-payouts-v3> |
| `sent_pix.api` | `yes` | <https://docs.dlocal.com/reference/requesting-payout-v3>; <https://docs.dlocal.com/docs/brazil-payouts-v3> |
| `sent_pix.carries_e2e` | `no` | <https://docs.dlocal.com/reference/get-payout-v3> (no e2e field; `network_reference_id` is not documented as e2e) |
| `sent_pix.can_list_history` | `no` | <https://docs.dlocal.com/reference/get-payout-v3> (only `payout_id`/`external_id`) |
| `sent_pix.webhook` | `yes` | <https://docs.dlocal.com/reference/notification-parameters-payouts-v3> |
| `sent_pix.who` | `company` | <https://docs.dlocal.com/docs/enable-live-mode>; <https://docs.dlocal.com/reference/security-payouts-v3> (merchant onboarding/TAM credentials) |
| `statement_api.offered` | `no` | <https://docs.dlocal.com/reference/api> (no statement endpoint); BaaS terms clause 4.3 say the history is in the app/platform only: <https://dlocal.com/legal/termos-de-uso-dos-servicos-de-conta-de-pagamento-e-pagamentos-baas/> |
| `statement_api.carries_e2e` | `no` | <https://docs.dlocalgo.com/integration-api/api-reference/payments/list-payments> (no e2e field in the only list API) |
| `statement_api.carries_counterparty` | `no` | same list API has `payer.first_name`/`last_name`/`email`/`document` but no bank/ISPB and is a sales ledger, not a statement; no account statement row exists |
| `statement_api.who` | `unknown` | `statement_api.offered = no`, so there is no statement audience; the closest sales list is a company merchant product (<https://docs.dlocalgo.com/integration-api/api-reference/payments/list-payments>) |
| `receipt.sample_published` | `no` | <https://support.dlocal.com/pt-BR/articles/10871343-preciso-de-um-comprovante-da-minha-compra> (no receipt issued); no sample on <https://apps.apple.com/br/app/dlocal-brasil/id6748471305> or <https://play.google.com/store/apps/details?id=com.dlocal.pix> |
| `open_finance.data_transmitter` | `no` | <https://data.directory.openbankingbrasil.org.br/participants> (0 matches for dLocal/25021356/CNPJ on 2026-12-07) |

## Unverified

- **Whether the Brazil Core Services “account creation” endpoint exists publicly.** Both infraction
  and decode-QR docs say notifications go to “the `notification_url` sent in the account creation
  request”, and `get-infraction` says “infraction ID received from infraction notifications or
  listing endpoints”, implying create-account and list-infraction endpoints. Neither is in
  `https://docs.dlocal.com/llms.txt` or the public reference; a trial/partner account is needed.
  <https://docs.dlocal.com/reference/infractions-notifications>,
  <https://docs.dlocal.com/reference/get-infraction-by-id>.
- **Whether the Brazil Core Services API uses OAuth2 or HMAC.** The Security page says OAuth2
  client credentials, while the OpenAPI and code sample use `X-Login`/`X-Trans-Key`/HMAC.
  <https://docs.dlocal.com/reference/security>,
  <https://docs.dlocal.com/reference/get-infraction-by-id>.
- **Whether the production Pix payout response or webhook carries an e2e** in a field not in the
  docs (for example `network_reference_id` or an undocumented `end_to_end_id`). No test account was
  used. <https://docs.dlocal.com/reference/get-payout-v3>.
- **Whether the production Pix payin payment object carries an e2e** in
  `result_info.external_reference_number` or another field. The docs describe it only as a
  reconciliation reference. <https://docs.dlocal.com/reference/retrieve-a-payment>.
- **Receipt formats and the e2e label** on the `dLocal Brasil` app receipt: no sample, help article
  or press kit. <https://apps.apple.com/br/app/dlocal-brasil/id6748471305>,
  <https://support.dlocal.com/pt-BR/articles/10871343-preciso-de-um-comprovante-da-minha-compra>.
- **Whether dLocal e-mails a receipt** for app/BaaS Pix: no article or term promises it; the BaaS
  terms only say e-mail is a valid communication channel.
  <https://dlocal.com/legal/termos-de-uso-dos-servicos-de-conta-de-pagamento-e-pagamentos-baas/>.
- **Who operates the `Conta dLocal` for a given BaaS tenant.** dLocal opens and maintains the
  account, but the tenant is the primary support channel; the BaaS tenant list currently has only
  OKX. <https://d13wxjfb6x6swr.cloudfront.net/files/2026/lista_de_tomadores_baas.pdf>.
- **Whether the `dLocal Brasil` app account is a `Conta dLocal` under the Brazilian IP or a DLocal
  LLP e-wallet.** The app seller is DLocal LLP; the Brazilian entity is the Pix participant. The
  exact contractual counterparty for the app was not found in the app metadata.
  <https://apps.apple.com/br/app/dlocal-brasil/id6748471305>.
- **Bank code 803** is from third-party directories (Bipa, Qual o Banco), not from the BCB CSV;
  the BCB CSV/PDF gives ISPB and CNPJ only. <https://bipa.app/bancos/803>.
- **Whether dLocal's PISP certification is live in the Open Finance directory under another legal
  name.** Zero matches on 2026-12-07 for dLocal/25021356/CNPJ, but the directory’s `OmitFromEcosystem`
  flag and authorisation-server status were not inspected per entry; the absence is a snapshot.
  <https://data.directory.openbankingbrasil.org.br/participants>.
- **dLocal Go’s exact Pix rate.** The site says “tarifa por transação” and points to the coverage
  page, which does not publish a percentage. <https://dlocalgo.com/pt/cobertura>.
- **dLocal enterprise minimum volume, contract length, onboarding SLA and production credential
  lead time.** Only “significant volumes” and a manual process are published.
  <https://www.dlocal.com/pt/faqs/>, <https://docs.dlocal.com/docs/enable-live-mode>.
- **Whether the dLocal Go `GET /v1/payments` list includes Pix at all** (the example is a card
  payment, and the schema has no `payment_method_id` / Pix-specific fields). The docs say it
  returns payments across methods, but no Pix example was found.
  <https://docs.dlocalgo.com/integration-api/api-reference/payments/list-payments>.
- **Whether Payins supports a list/export for enterprise merchants outside dLocal Go.** The public
  reference has no list endpoint; an enterprise dashboard export may exist but is not documented.
  <https://docs.dlocal.com/reference/api>.
- **Whether dLocal offers a private BCB-standard Pix API to selected PSPs/partners.** The finding
  “not offered” is absence of evidence in the public reference and llms.txt, not a formal dLocal
  statement; a partner agreement could expose an undocumented API.
  <https://docs.dlocal.com/reference/api>, <https://docs.dlocal.com/llms.txt>.
- **Whether the Payouts v3 status webhook is signed.** The notification page documents the body and
  retry queue but no `Authorization`/`Signature` verification, unlike Payins; the receiving-side
  `webhook_auth = hmac` in the JSON refers to the Payins notification only.
  <https://docs.dlocal.com/reference/notification-parameters-payouts-v3>.
