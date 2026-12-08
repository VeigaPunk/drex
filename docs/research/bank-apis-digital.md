# Bank APIs for Pix history — digital banks, cooperatives and PSPs

Research date: 2026-12-07. Scope: Banco Inter, Nubank, C6 Bank, BTG Pactual, Mercado Pago,
PagBank, PicPay, Efí (Gerencianet), Stone, Sicoob, Sicredi, Asaas, Cora, Banco Original, Safra.
Read-only survey of official developer documentation; no credentials were used and no production
API was called.

## 0. The distinction that drives every row

The Banco Central **API Pix** is a *receiving-side* standard. Inter's own API Pix reference states it
plainly: "A API Pix padroniza serviços oferecidos pelo PSP **recebedor** no contexto do arranjo Pix,
como criação de cobrança, verificação de Pix **recebidos**, devolução e consultas"
(https://developers.inter.co/references/pix). The standardised webhook (`PUT /webhook/{chave}`)
notifies **received** Pix, not sent Pix. Refunds inside that webhook are `devolucoes[]` elements with
`rtrId` (`D…`), which is exactly the id pixhist uses for a `kind: refund` entry
(https://developers.inter.co/references/pix).

Consequences for this survey:

- "Supports BCB API Pix + webhook" means the institution can feed pixhist's **inbound** connector
  (`bcb_pix_webhook`). It says nothing about outflows.
- **Sent Pix with `endToEndId`** is only available through a bank-specific payment API/webhook, a
  statement that happens to expose the id, or Open Finance payment initiation. The BCB API Pix
  standard itself defines no payer-side sent-Pix report.
- The BCB manual itself is referenced by the banks as "Manual de Padrões para Iniciação do Pix"
  (Sicredi, https://developers.sicredi.com.br/public/docs/getting-started-pix).

Throughout, "public API" means *publicly documented, credential-gated API for the institution's own
account holders* — not an open/anonymous API.

## 1. Matrix (one row per institution)

Legend: ✅ yes / documented; ⚠️ partial or gated; ❌ no; ❓ not publicly confirmable.
"BCB API Pix" = standard `/cob`, `/cobv`, `/pix`, `/webhook/{chave}` surface.
The matrix is a summary; every row is expanded with its primary source URLs in §2.

| Institution | Public account-holder API | BCB API Pix + webhook | Sent Pix with e2e | Statement: e2e / counterparty | PF vs PJ | Auth | Cost | Sandbox |
|---|---|---|---|---|---|---|---|---|
| **Banco Inter** | ✅ API Banking + API Pix, for Inter Empresas | ✅ `/pix/v2/cob`, `/pix/v2/cobv`, `PUT/GET/DELETE /pix/v2/webhook/{chave}` | ✅ `POST /banking/v2/pix`; webhook `pix-pagamento` carries `endToEnd`; `GET /banking/v2/pix/{codigoSolicitacao}` | ✅ `endToEndId`, `txId`, payer/payee name + CPF/CNPJ + key in `/banking/v2/extrato/completo` | PJ | OAuth2 `client_credentials` + mTLS | No per-call fee published; requires Inter Empresas account | ✅ |
| **Nubank** | ❌ No developer portal or account API | ❌ | ❌ | ❌ | PF and PJ accounts, but no API | — | — | — |
| **C6 Bank** | ✅ Pix, statement, auth, webhook — C6 Empresas | ✅ `/v2/pix/cob`, `/cobv`, `/pix`, `/webhook/{chave}` | ❌ No send-Pix API; sent Pix appears only in the statement | ⚠️ `end_to_end_id` yes (optional); counterparty no — only `title`/`description` | PJ only (statement page: "exclusivo … Pessoa Jurídica") | OAuth2 + mTLS (token 10 min inactivity) | No API fee published | ✅ |
| **BTG Pactual** | ⚠️ Portal exists, docs behind login; product "PIX Merchant Client: send and receive Pix" | ❓ | ⚠️ Product claim; e2e not publicly documented | ⚠️ "Account, Balance and Reconciliation" product; fields not public | PJ / merchant | Login-gated; sandbox signup | Commercial contract | ✅ (`sandbox.developer.btgpactual.com`) |
| **Mercado Pago** | ⚠️ Payments API + settlement reports; no account statement API | ❌ Proprietary Pix payments only | ❌ Reports expose `PAYOUT` but no e2e | ❌ No statement API; "Dinheiro em conta" report has no e2e and no counterparty fields | PF and PJ sellers | OAuth2 Bearer access token | No API fee; transaction fees | ✅ test accounts |
| **PagBank** | ⚠️ Merchant APIs (Orders, Connect, EDI statement) | ❌ Proprietary Orders API | ❌ | ⚠️ EDI JSON movement API; `endToEndId` not documented | PF/PJ sellers | OAuth2/Connect access token; EDI token | No API fee published; merchant fees | ✅ (new accounts start in sandbox) |
| **PicPay** | ⚠️ Merchant checkout API only | ❌ | ❌ | ❌ | PJ merchants | Merchant token (reference pages 403 from our network) | Merchant fees | ❓ |
| **Efí (Gerencianet)** | ✅ API Pix + API Extratos | ✅ `/v2/cob`, `/v2/cobv`, `PUT /v2/webhook/:chave` | ✅ `PUT /v3/gn/pix/:idEnvio`; status webhook; `GET /v2/gn/pix/enviados/:e2eId` | ⚠️ CNAB 240 file only (`/v1/extrato-cnab/...`); no JSON rows, no e2e documented | PF (Efí Pro) and PJ (Efí Empresas) | OAuth2 + mTLS client certificate (P12) | 1.19% per Pix received via API; Pix send free | ✅ functional homologation |
| **Stone** | ✅ Conta Stone · Extrato | ❌ No public BCB API Pix found | ❌ No send API; statement types `outbound_pix`/`pix_payment`, no e2e | ⚠️ Counterparty yes (`counterparty_agent`); e2e no | PJ | HTTP Basic with API key | Account/merchant plan; no per-call fee published | ✅ (`sdx.api.stone.com.br`) |
| **Sicoob** | ✅ Conta Corrente, Pix Pagamentos, Pix Recebimentos | ✅ `/pix/api/v2/cob`, `/cobv`, `/webhook/{chave}` | ✅ `GET /pix-pagamentos/v2/pagamentos/{id}` "através do endToEndId"; `POST /pagamentos`; webhook | ⚠️ `cpfCnpj` yes; no e2e (`transactionId` is Sicoob's id) | PF and PJ (e-CPF or e-CNPJ A1 cert) | OAuth2 + mTLS; token 300 s | For cooperados; no price published | ✅ |
| **Sicredi** | ✅ API Pix, API Multipag, API Extrato | ✅ `/api/v2/cob`, `/cobv`, `/webhook/{chave}` | ✅ Multipag `POST /v1/pagamentos/pix/chave` and `/dados-bancarios`; `GET /v1/pagamentos/pix/{idTransacao}` returns `endToEnd`; webhook same contract | ⚠️ No e2e; no counterparty (`descricao`, `complemento`, `documento`) | PJ (API Pix page: "associados PJ") | mTLS + OAuth2 `client_credentials` | For cooperados; no price published | ✅ after access |
| **Asaas** | ✅ Transfers, Pix transactions, statement | ❌ Proprietary `/v3` API, not BCB `/cob` | ✅ `POST /v3/transfers` with `pixAddressKey`; `TRANSFER_*` webhook with `endToEndIdentifier`; `/v3/pix/transactions` | ✅ e2e + `externalAccount` (name, CPF/CNPJ, ISPB, key) | PF/MEI and PJ | API key in `access_token` header | Sandbox free; production per plan (pricing page gated) | ✅ `api-sandbox.asaas.com` |
| **Cora** | ✅ PJ APIs (statement, QR, payments) | ❌ Proprietary QR Code Pix API | ❌ No Pix send; payments are boleto/DARF, transfers are TED | ⚠️ `counterParty.name` + `counterParty.identity`; no e2e | PJ | OAuth2 client credentials + mTLS | For Cora account holders; no price published | ✅ Stage (`matls-clients.api.stage.cora.com.br`) |
| **Banco Original** | ❌ No public API; corporate internet banking only | ❌ | ❌ | ❌ | PJ (corporate/agro); BaaS is partner-only | — | — | — |
| **Safra** | ❌ No public account API; Safrapay merchant docs require login | ❌ | ❌ | ❌ | PF and PJ accounts; no public API | — | — | — |

## 2. Institution details and evidence

### 2.1 Banco Inter

Products: **API Banking** (balance, statement, boleto payment, Pix payment) and **API Pix**
(BCB-standard receiving), plus API Pix Automático and Boleto com Pix.
Portal: https://developers.inter.co/ — explicitly "Inter Empresas" / "Conta Digital PJ"
(https://developers.inter.co/docs/introducao/sobre-este-portal).

API Banking (https://developers.inter.co/references/banking):

- `GET /banking/v2/extrato` and `GET /banking/v2/extrato/exportar` (PDF), period ≤ 90 days,
  `extrato.read`, 10 req/min.
- `GET /banking/v2/extrato/completo` — enriched statement with pagination (traditional up to 10,000
  transactions, or scroll pagination). This is the relevant endpoint for pixhist.
- The enriched statement's Pix object contains `endToEndId` and `txId` (renamed from `idPix` by the
  2022-11-21 changelog: https://developers.inter.co/changelog/21/11/2022), plus
  `cpfCnpjPagador`/`cpfCnpjRecebedor`
  (https://developers.inter.co/changelog/07/11/2022), `nomePagador`/`nomeRecebedor`,
  `chavePixRecebedor`, a document number
  (https://developers.inter.co/changelog/06/02/2025) and `devolucoes[]`
  (https://developers.inter.co/changelog/16/02/2023). So both e2e and counterparty are present for
  Pix rows.
- `POST /banking/v2/pix` — send Pix by bank data, key or copy-and-paste code; requires
  `pagamento-pix.write` and an `x-id-idempotente` UUID; may return `tipoRetorno: "APROVACAO"` with
  `codigoSolicitacao` when manual approval is configured.
- `GET /banking/v2/pix/{codigoSolicitacao}` — returns `transacaoPix` with `endToEnd`, `recebedor`,
  `valor`, `status`, `dataHoraMovimento`, `chave`, `codigoSolicitacao`.
- Webhook: `PUT /banking/v2/webhooks/{tipoWebhook}` with `tipoWebhook` enum `pix-pagamento` |
  `boleto-pagamento`; the `pix-pagamento` callback body includes `endToEnd`,
  `recebedor.cpfCnpj`, `recebedor.nome`, `instituicaoDestinatario`, `valor`, `status`,
  `dataHoraMovimento`, `tipoMovimentacao`, `descricaoPagamento`.
  https://developers.inter.co/references/banking#tag/Pix-Pagamento

API Pix (https://developers.inter.co/references/pix):

- `PUT/PATCH/GET /pix/v2/cob/{txid}`, `/pix/v2/cobv/{txid}`, `/pix/v2/lotecobv/{id}`, `/pix/v2/loc`,
  `GET /pix/v2/pix/{e2eId}`, `GET /pix/v2/pix`.
- Webhook: `PUT /webhook/{chave}` (field `webhookUrl`), `GET`/`DELETE /webhook/{chave}`.
- There is a **Sandbox-only** "Pagar Pix de cobrança imediata" (`POST /pix/v2/cob/pagar/{txid}`,
  returns `{"e2e": "..."}`) and a QR-code sandbox payment; production Pix sending is through API
  Banking, not this sandbox extension.

Auth: OAuth2 `client_credentials` with mTLS; token 60 min; production host
`cdpj.partners.bancointer.com.br`, sandbox `cdpj-sandbox.partners.uatinter.co`.
Sandbox: https://developers.inter.co/sandbox.
Cost: no per-call price is published; API access is tied to an Inter Empresas (PJ) account, which
Inter markets as free (https://developers.inter.co/docs/introducao/sobre-este-portal).

### 2.2 Nubank

No public API for account holders was found. Evidence:

- The official site (https://nubank.com.br/) has no developer/API link; only "Para seu negócio"
  and "Login Empresas" (https://nubank.com.br/empresas).
- `developers.nubank.com.br` does not resolve (observed 2026-12-07); no developer portal exists at
  that name.
- `https://nubank.com.br/nupay` returns 404.
- Nubank's engineering blog discusses internal APIs and Open Finance implementation
  (https://building.nu.com/pt-br/tag/api-pt-br/), not a customer API.

Nubank does participate in Open Finance (consent-based account sharing and payment initiation via
other institutions), but that is a regulated Open Finance rail, not a Nubank developer API
(https://blog.nubank.com.br/protocolo-de-integracao-open-finance/). Pix is
free for the account holder ("Zero tarifa para envio ou recebimento via Pix",
https://nubank.com.br/empresas), but there is no programmatic statement or sent-Pix feed.
For pixhist, Nubank is a **receipt/Open Finance** source only.

### 2.3 C6 Bank

Portal: https://developers.c6bank.com.br/ — APIs: Autenticação, Pix, Saldo & Extrato, Boleto,
C6 Pay statements, Webhooks (sitemap).

- **Pix** (https://developers.c6bank.com.br/apis/pix, OpenAPI `v3.0.1`, OAS 3.0.3):
  `PUT/PATCH/GET /cob/{txid}`, `POST /cob`, `GET /cob`, `PUT/PATCH/GET /cobv/{txid}`, `GET /cobv`,
  `PUT/PATCH/GET /lotecobv/{id}`, `POST/GET/DELETE /loc`, `GET /pix/{e2eid}`, `GET /pix`,
  `PUT/GET /pix/{e2eid}/devolucao/{id}`, `PUT/GET/DELETE /webhook/{chave}`, `GET /webhook`.
  Hosts: sandbox `https://baas-api-sandbox.c6bank.info/v2/pix`, production
  `https://baas-api.c6bank.info/v2/pix`.
  This is **receiving only** (cobranças, received Pix, refunds). There is no send-Pix operation.
- **Statement** (https://developers.c6bank.com.br/apis/statement, `v2.0.1`):
  `GET /v1/statement/` with `start_date`, `end_date` (max 30-day window), `GET /v1/statement/balance`.
  Response `entries[]` fields: `local_reference`, `created_at`, `entry_date`, `amount`, `title`,
  `description`, `reference`, `operation_type` (`INCOMING`/`OUTGOING`), `transaction_type`
  (includes `DEBIT_PIX_PAYMENT_REALIZED`, `CREDIT_PIX_PAYMENT_RECEIVED`,
  `DEBIT_PIX_DEVOLUTION_SENT`, `CREDIT_PIX_DEVOLUTION_RECEIVED`, etc.) and
  **`end_to_end_id` (optional)**. There is **no counterparty object**; only `title`/`description`.
  The spec says: "O uso desta API é exclusivo para clientes do segmento Pessoa Jurídica (PJ)."
  OpenAPI: https://developers.c6bank.com.br/yamls/statement-api.yaml
- **Webhook** (https://developers.c6bank.com.br/apis/webhook): Pix notifications with received-Pix
  bodies; `PUT /webhook/{chave}` registers `webhookUrl`.
- **Auth** (https://developers.c6bank.com.br/apis/auth): OAuth2 + mTLS client certificate; token
  expires after 10 minutes of inactivity; sandbox runs weekdays 07:00–22:00.
- **Segment/cost**: PJ only for statement; credentials are generated in the C6 web-banking.
  The product page (https://www.c6bank.com.br/apis-integracao/) markets Pix, boleto, payments and
  acquiring to companies but publishes no per-call price.
- Sandbox: yes (`baas-api-sandbox.c6bank.info`).

### 2.4 BTG Pactual

Portal: https://developer.btgpactual.com/. Product list includes:

- "PIX Merchant Client — Send and receive Pix transactions as a BTG Pactual merchant client through
  API."
- "Account, Balance and Reconciliation — Have online information about your wallet."
- "Payment Slip (Boleto)", "Money Transfers".
- Sandbox: https://sandbox.developer.btgpactual.com/login (free signup advertised).

The documentation hub (https://developer.btgpactual.com/dochub) is **login-gated**: "The
documentation page has been moved to a secure area that requires authentication." No public
endpoint paths, payloads, e2e fields, or auth scheme are visible without an account. Therefore the
matrix marks endpoint-level details as unverified, while the send/receive Pix product claim is
public on the landing page.

### 2.5 Mercado Pago

Portal: https://www.mercadopago.com.br/developers/pt/docs. It is a payments/seller platform, not a
bank-account API:

- Pix acceptance is via the Payments/Orders API (`payment_method_id: pix`, QR data in
  `point_of_interaction`), with `payment` webhooks. This reports **received** payments.
- There is no account statement API. The only account-money surface is the **"Dinheiro em conta"
  report** (https://www.mercadopago.com.br/developers/pt/docs/reports/account-money/introduction),
  generated via API (report configuration endpoints under `settlements-report`:
  create configuration, create report, query task, download;
  https://www.mercadopago.com.br/developers/en/reference/settlements-report/create-report/post).
- Report fields (https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/resources/reports/account-money/report-fields)
  include `SOURCE_ID`, `TRANSACTION_TYPE` (`PAYOUT` = "saque em dinheiro ou transferência por PIX
  de saldo disponível"), `TRANSACTION_AMOUNT`, `TRANSACTION_DATE`, `DESCRIPTION`. There is **no
  `endToEndId`** column and no structured counterparty document; reports are CSV/columnar
  settlement exports, not Pix entries.
- Auth: OAuth2 access token (`Authorization: Bearer`), test accounts in sandbox.
- Cost: report generation is part of the account; transaction fees apply.

### 2.6 PagBank

Portal: https://developer.pagbank.com.br/. Products are merchant-oriented: Payment/Orders,
Checkout, Recurring, Connect, Registration, EDI, Notifications, Chargeback
(https://developer.pagbank.com.br/docs/apis-pagbank).

- **Pix** is a payment method inside the Orders API (`POST /orders` with
  `charges[].payment_method.type = "PIX"`; QR code in `charges[].qr_code`), documented at
  https://developer.pagbank.com.br/reference/criar-pedido-com-qr-code-pix-v2. No BCB `/cob` API.
- **Connect** (https://developer.pagbank.com.br/docs/connect) lets a registered application act on
  behalf of a PagBank seller via OAuth-like authorization code/SMS, with access/refresh tokens.
  The documented operations are payments/consultations; no statement scope is documented.
- **EDI statement** (https://developer.pagbank.com.br/docs/api-do-extrato-edi):
  `GET https://edi.api.pagbank.com.br/movement/{ediVersion}/{tipoMovimento}/{AAAA-MM-DD}?pageNumber=&pageSize=`
  with `ediVersion=v3.00`, `tipoMovimento` ∈ `transactional`, `financial`, `cashouts`, `balances`.
  JSON, one date per call, D+1 availability, `VALIDADO` header. It is an EDI layout in JSON; the page
  does not document an `endToEndId` field.
- Sandbox: every new PagBank account starts in Sandbox; production requires homologation
  (https://developer.pagbank.com.br/docs/requisitos-de-uso).
- Cost: no API fee is published; merchant transaction fees apply.

### 2.7 PicPay

Merchant developer portal: https://developers-business.picpay.com/ (root reachable; the specific
API-reference pages returned HTTP 403 from our network). Its public product list is:

- Gateway PicPay (cards, PicPay, Pix, transparent/standard/lightbox checkout)
- Carteira PicPay
- **Pix** — "Integração para quem quer aceitar PIX como forma de pagamento na loja virtual."
- Link de pagamento
- Emissão de boletos

That is an acceptance/checkout API for merchants, not an account-holder API. No statement API, no
sent-Pix API, no Pix e2e reporting are documented. `https://developers.picpay.com/` failed TLS
handshake from our client (SSLV3_ALERT_HANDSHAKE_FAILURE); the business host is the reachable
official surface. PicPay's consumer wallet has no public API.

### 2.8 Efí (Gerencianet)

Portal: https://dev.efipay.com.br/. This is the most complete Pix API among the digital PSPs.

- **API Pix receiving**: `PUT/PATCH/GET /v2/cob/{txid}`, `POST /v2/cob`, `GET /v2/cob`,
  `/v2/cobv`, `/v2/lotecobv`, `/v2/loc`, `GET /v2/pix/{e2eId}`, `GET /v2/pix`,
  `PUT /v2/pix/{e2eId}/devolucao/{id}`. Webhook: `PUT /v2/webhook/:chave` with `webhookUrl`; the
  callback body is the BCB `pix[]` array with `endToEndId`, `txid`, `valor`, `horario`,
  `infoPagador`, `devolucoes[]`.
  https://dev.efipay.com.br/docs/api-pix/cobrancas-imediatas and
  https://dev.efipay.com.br/docs/api-pix/webhooks
- **Pix sending**: `PUT /v3/gn/pix/:idEnvio` (idempotent), body with `valor`, `pagador.chave`,
  `favorecido.chave`/bank data, `infoPagador`; scopes `pix.send` / `gn.pix.sameownership.send`.
  The response includes `e2eId`; lookup by e2e is `GET /v2/gn/pix/enviados/:e2eId`, by idEnvio is
  `GET /v2/gn/pix/enviados/id-envio/:idEnvio`. A status webhook notifies the result; the docs say
  "Aguarde o retorno do webhook de notificação de status do Pix enviado."
  https://dev.efipay.com.br/docs/api-pix/envio-pagamento-pix
- **Statement**: only **CNAB 240** files, not JSON rows: `GET /v1/extrato-cnab/arquivos`,
  `GET /v1/extrato-cnab/download/:nome_arquivo`, `GET /v1/extrato-cnab/agendamentos`,
  `POST /v1/extrato-cnab/agendar`, `PATCH /v1/extrato-cnab/agendar/:identificador`,
  `POST /v1/extrato-cnab/gerar-chaves`; scope `gn.cnab-statement.statement.read`.
  No `endToEndId` field is documented; CNAB is a bank statement file, not Pix-keyed.
  https://dev.efipay.com.br/docs/api-extratos/extratos
- **Auth**: OAuth2 + mTLS client certificate (P12 generated in the Efí account); scopes are enabled
  per application in production and homologation. https://dev.efipay.com.br/docs/api-pix/credenciais
- **Webhook security**: Efí calls your HTTPS endpoint requiring mTLS with Efí's public certificate
  chain (`certificados.efipay.com.br/webhooks/certificate-chain-prod.crt`).
  https://dev.efipay.com.br/docs/api-pix/webhooks
- **PF/PJ**: both — Efí Pro (individual) and Efí Empresas (company); the send-Pix page distinguishes
  both for daily limits.
- **Cost** (https://sejaefi.com.br/tarifas): receiving by API / dynamic QR / Pix Cobrança = **1.19%**;
  Pix Automático = R$ 3.50 per settled Pix; **Pix transfers (sending) = free**; account opening and
  maintenance free; financial statements free. 30 free Pix/month in the app are not valid for
  API/webhook-key receipts.
- **Sandbox**: functional homologation with deterministic Pix send outcomes by amount.
  https://dev.efipay.com.br/docs/api-pix/envio-pagamento-pix

### 2.9 Stone

Portal: https://devcenter.stone.com.br/. The relevant public API is **Conta Stone: Extrato**
(https://devcenter.stone.com.br/banking-statement):

- `GET /v1/accounts/statement`; hosts `https://api.stone.com.br` (production) and
  `https://sdx.api.stone.com.br` (sandbox).
- Cursor pagination (`after`, `before`, `limit` ≤ 100), filters `start_datetime`, `end_datetime`,
  `created_at_start`, `created_at_end`, `type` (`inbound_pix`, `outbound_pix`, `pix_payment`,
  `pix_payment_pos`, `internal`, `investment`, `generic`), `operation` (`debit`/`credit`).
- Response fields: `id`, `account_id`, `amount`, `fee_amount`, `operation_amount`, `created_at`,
  `created_at_ts`, `operation_id`, `operation`, `type`, `balance_after`, `balance_before`, `title`,
  `subtitle`, `counterparty_agent` with `account`, `entity.name`, `entity.document_type`,
  `entity.document`, `institution.ispb/compe/name`.
- **No `end_to_end_id` field appears in the OpenAPI example or schema.** `operation_id` is Stone's
  own operation id. So Stone reports sent Pix (`outbound_pix` / `pix_payment`) with counterparty,
  but not the Pix e2e.
- Auth: HTTP Basic with the account API key (`basicAuth`).
- Sandbox: yes (`sdx.api.stone.com.br`). Stone's account product is business-oriented; no PF
  account API was found.
- No BCB-standard API Pix (`/cob`, `/webhook`) is listed in the public catalog
  (https://devcenter.stone.com.br/catalog); the catalog covers Extrato, Chargeback, Catalog, Tax,
  Pagar.me v5 legacy, Stone Online legacy.

### 2.10 Sicoob

Portal: https://developers.sicoob.com.br/portal/apis (catalog) and
https://developers.sicoob.com.br/portal/documentacao.

- **Conta Corrente** (`https://api.sicoob.com.br/conta-corrente/v4`):
  `GET /extrato/{mes}/{ano}` (month/year, grouped by type), `GET /saldo`,
  `POST /transferencias`.
  Movement fields: `transactionId`, `tipo`, `valor`, `data`, `dataLote`, `descricao`,
  `numeroDocumento`, `cpfCnpj`, `descInfComplementar`. There is a counterparty **document**
  (`cpfCnpj`) but **no `endToEndId`**; `transactionId` is the only transaction identifier and is
  not documented as the e2e.
- **Pix Pagamentos** (`https://api.sicoob.com.br/pix-pagamentos/v2`):
  `GET /pagamentos/{id}` — explicitly "Consultar pagamento pix através do endToEndId";
  `POST /pagamentos` (by DICT key), `POST /pagamentos/qrcode`,
  `POST /pagamentos/confirmacao`, `PUT/GET/DELETE /pagamentos/webhook`.
  This is a bank-specific sent-Pix API with e2e lookup and webhook.
- **Pix Recebimentos** (`https://api.sicoob.com.br/pix/api/v2`): BCB-standard
  `PUT/PATCH/GET /cob/{txid}`, `/cobv/{txid}`, `/lotecobv/{id}`, `/loc`,
  `GET /pix/{e2eid}/devolucao/{id}`, `PUT/GET/DELETE /webhook/{chave}`, `GET /webhook`.
  Docs: "Seguindo os padrões definidos pelo Bacen ... autenticação com TLS mútuo."
- **Auth**: OAuth2 + mTLS with an ICP-Brasil **A1 e-CPF or e-CNPJ** certificate; token 300 s, no
  refresh token; no IP allowlist. FAQ (Documentação → FAQ):
  https://developers.sicoob.com.br/portal/documentacao
- **PF/PJ**: both; certificate must be issued for the cooperado's CPF (PF) or CNPJ (PJ).
- **Cost**: APIs are "para uso e benefício dos nossos cooperados"; no price is published.
- **Sandbox**: yes (Documentação → Sandbox).

### 2.11 Sicredi

Portal: https://developers.sicredi.com.br/public/docs/general-information.

- **API Pix** (https://developers.sicredi.com.br/public/docs/getting-started-pix):
  BCB-standard `PUT/GET /api/v2/cob/{txid}`, `/cobv`, `GET /api/v2/pix/{e2eId}`,
  `PUT/GET/DELETE /api/v2/webhook/{chave}`; production `https://api-pix.sicredi.com.br`,
  homologation URL provided after access (not public). OAuth2 `client_credentials` over mTLS.
  Scopes `cob.write/read`, `cobv.*`, `cobr.*`, `pix.read`, `webhook.*`.
- **Multipag Pagamentos** (https://developers.sicredi.com.br/public/docs/guia-de-pagamentos-pix):
  `POST /v1/pagamentos/pix/chave` and `POST /v1/pagamentos/pix/dados-bancarios`
  (scope `multipag.pix.pagar`), `GET /v1/pagamentos/pix/{idTransacao}` — "o response inclui
  `nomeInstituicaoDestino` e o `endToEnd` (identificador da transação Pix no SPI)",
  `GET /v1/pagamentos/pix/{idTransacao}/comprovantes` (PDF), `PATCH /v1/pagamentos/pix/cancelamentos`.
  Status at https://developers.sicredi.com.br/public/docs/situação-de-pagamento;
  webhook at https://developers.sicredi.com.br/public/docs/webhook — "O contrato enviado é o mesmo
  dos endpoints de consulta (tributos, boletos e Pix)", so the callback carries `endToEnd`.
  Webhook maintenance endpoints exist only in production under `/multipag-cadastro`.
- **Extrato** (https://developers.sicredi.com.br/public/docs/getting-started-current-account):
  `GET https://mtls-api-parceiro.sicredi.com.br/contacorrente/v1/extratos?dataInicio=&dataFim=&page=&size=`
  (sandbox `/sb/contacorrente/v1/extratos`). Response `saldoAnterior`, `dtlMovimentos[]` with
  `data`, `descricao`, `complemento`, `documento`, `valor`, `saldo`, `codigoLancamento`,
  `idMovimento`; no `endToEndId`, no counterparty name/document. Legacy-core accounts may post D-1.
- **Auth**: mTLS + OAuth2 `client_credentials` for API Pix/Multipag/Extrato; token 60 min; the
  Cobrança API separately documents a password flow
  (https://developers.sicredi.com.br/public/docs/autenticação-em-detalhe).
- **PF/PJ**: API Pix page says "associados PJ"; access via the cooperative and developer portal.
- **Cost/sandbox**: no price published; sandbox URL supplied on access.

### 2.12 Asaas

Portal: https://docs.asaas.com/. Every page has a `.md` twin and an `llms.txt` index, so the
OpenAPI fragments below are authoritative.

- **Transfers** (https://docs.asaas.com/docs/transferencia-para-contas-de-outra-instituicao-pix-ted):
  `POST /v3/transfers`; destination determined by `bankAccount` (TED) or `pixAddressKey` (Pix).
  `GET /v3/transfers`, `GET /v3/transfers/{id}`. The transfer object includes
  **`endToEndIdentifier`** (https://docs.asaas.com/reference/recuperar-uma-unica-transferencia).
  Note the docs explicitly say this is **not** Open Finance payment initiation.
- **Transfer webhooks** (https://docs.asaas.com/docs/webhook-para-transferencias): events
  `TRANSFER_CREATED`, `TRANSFER_PENDING`, `TRANSFER_IN_BANK_PROCESSING`, `TRANSFER_BLOCKED`,
  `TRANSFER_DONE`, `TRANSFER_FAILED`, `TRANSFER_CANCELLED`; payload `transfer` includes
  `endToEndIdentifier` (initially `null`, filled when settled), `value`, `status`, `bankAccount`,
  `pixAddressKey`, `description`, `transactionReceiptUrl`.
- **Pix transactions** (https://docs.asaas.com/reference/listar-transacoes):
  `GET /v3/pix/transactions` with filters including **`endToEndIdentifier`**, `type` ∈ `DEBIT`,
  `CREDIT`, `CREDIT_REFUND`, `DEBIT_REFUND`, `DEBIT_REFUND_CANCELLATION`, `status`; response object
  has `endToEndIdentifier`, `value`, `effectiveDate`, `status`, `type`, `description`,
  `transactionReceiptUrl`, and **`externalAccount`** with `ispb`, `ispbName`, `name`, `cpfCnpj`,
  `addressKey`, `addressKeyType` — i.e. e2e **and** counterparty in one object. This is the closest
  match to pixhist's Pix entry schema.
- **Statement** (https://docs.asaas.com/reference/recuperar-extrato):
  `GET /v3/financialTransactions` — paginated financial movements; each item is a ledger line with
  `type` (e.g. `PIX_TRANSACTION_CREDIT`, `TRANSFER`, `TRANSFER_FEE`, `PAYMENT_RECEIVED`), `value`,
  `date`, `description`, and references such as `paymentId`, `transferId`, `anticipationId`,
  `billId`. Pix debit transfers are normalised to `TRANSFER` / `TRANSFER_FEE`; the endpoint is a
  ledger view, not a Pix-keyed one, so use `/v3/pix/transactions` when e2e matters.
- **Auth** (https://docs.asaas.com/docs/autenticação-1): API key in the **`access_token`** header;
  `User-Agent` required for root accounts created after 2024-06-13; sandbox and production keys
  differ.
- **PF/PJ**: Asaas is business-oriented (CNPJ) but accepts CPF/MEI accounts; the API does not
  restrict by document type.
- **Cost**: sandbox is free; production pricing is plan/contract-based. The public price page
  (`https://www.asaas.com/precos`) redirected to login on 2026-12-07, so exact fees are unverified.
- **Sandbox**: `https://api-sandbox.asaas.com`; separate sandbox account and key
  (https://docs.asaas.com/docs/sandbox).

### 2.13 Cora

Portal: https://developers.cora.com.br/. PJ-only business account (the product page addresses
"sua empresa", ERPs, BPOs, accounting firms).

- **Statement** (https://developers.cora.com.br/reference/consulta-de-extrato): `GET /statement`
  (server `https://partners.stage.cora.com.br/bank-statement` in the published spec) with
  `start`, `end`, `type` (`CREDIT`/`DEBIT`), `transaction_type`; scope `account`.
  Response `balance`, `transactions[]`; `Transaction` fields: `id`, `type`, `description`,
  **`counterParty` {`name`, `identity`}**, `amount` (centavos), `createdAt`.
  The page documents **no `endToEndId`** field; `id` is the payment/transfer identifier.
- **Pix receiving**: "QR Code Pix V2" (`POST` emission; https://developers.cora.com.br/reference/qr-code-pix)
  and "Cobrança" with boleto+Pix. This is a proprietary API, not BCB `/cob`.
- **Payments**: "Iniciação de pagamento" is **boleto** (https://developers.cora.com.br/reference/inicia%C3%A7%C3%A3o-de-pagamento),
  plus DARF/GPS; transfers are TED. No Pix send endpoint and no Pix send webhook were found in the
  endpoint list (https://developers.cora.com.br/reference/lista-de-endpoints).
- **Auth** (https://developers.cora.com.br/docs/instrucoes-iniciais): OAuth2 client credentials +
  mTLS (`https://matls-clients.api.cora.com.br/`, stage
  `https://matls-clients.api.stage.cora.com.br/`); partner mode uses `partners.cora.com.br` from
  2026-12-04 with IP allowlisting. Sandbox: Stage with test certificate/key.
- **Cost**: no API price published; requires a Cora account.

### 2.14 Banco Original

No public developer portal or account-holder API was found:

- `https://www.original.com.br/` is a corporate/agro bank site; its links are internet-banking
  logins (`https://ibpj.original.app.br/ibpj/login.html`), products (Antecipação de recebíveis,
  Corporate, Agronegócio, Middle), and no API/developer link (observed 2026-12-07).
- `developers.original.com.br` and `openbanking.original.com.br` do not resolve.
- `https://www.original.com.br/api` returns 403.
- Original does BaaS for partners; Sensedia's case study describes Original using Sensedia for
  BaaS/Open Banking (https://www.sensedia.com.br/customer-story/banco-original-usa-o-baas-para-assumir-lideranca-na-corrida-do-open-banking)
  — partner-only, not a public account API. Secondary source, marked as such.

For pixhist, Original is a receipt/Open Finance source only.

### 2.15 Safra

No public account-holder API was found:

- `https://www.safra.com.br/` has Pix (`/servicos/pix.htm`) and Open Finance
  (`/sobre/open-finance.htm`) pages, but no developer/API portal; `developers.safra.com.br` does not
  resolve; `/api` returns 404 (observed 2026-12-07).
- Safrapay, the Safra merchant-acquiring arm, has a developer site
  (https://developers.safrapay.com.br/docs) but it redirects to **login**
  ("Faça o login para acessar a sua conta"); no public API reference, no statement API, no Pix e2e
  documentation is visible.
- Safra is an Open Finance participant; that is consent-based data sharing, not a Safra developer
  API.

For pixhist, Safra is a receipt/Open Finance source only.

## 3. Cross-institution synthesis

### 3.1 Who can feed pixhist's existing `bcb_pix_webhook` connector

Confirmed BCB-standard receiving APIs + webhook:

- Banco Inter: `/pix/v2/cob`, `/pix/v2/cobv`, `/pix/v2/webhook/{chave}`.
- C6 Bank: `/v2/pix/cob`, `/v2/pix/cobv`, `/v2/pix/webhook/{chave}`.
- Sicoob: `/pix/api/v2/cob`, `/cobv`, `/webhook/{chave}`.
- Sicredi: `/api/v2/cob`, `/cobv`, `/webhook/{chave}`.
- Efí: `/v2/cob`, `/v2/cobv`, `/v2/webhook/:chave`.
- BTG: claimed "PIX Merchant Client" but docs gated; cannot be confirmed.

Not BCB-standard (proprietary Pix acceptance): Mercado Pago, PagBank, PicPay, Stone, Asaas, Cora.
Nubank, Original, Safra: no public API.

### 3.2 Who can report **sent** Pix with `endToEndId`

| Institution | Mechanism | e2e field | Webhook? |
|---|---|---|---|
| Banco Inter | `POST /banking/v2/pix` + `GET /banking/v2/pix/{codigoSolicitacao}` | `endToEnd` | Yes, `pix-pagamento` |
| Efí | `PUT /v3/gn/pix/:idEnvio` + `GET /v2/gn/pix/enviados/:e2eId` | `e2eId` | Yes (status webhook) |
| Sicoob | `POST /pix-pagamentos/v2/pagamentos`, `GET /pagamentos/{id}` by e2e | `endToEndId` | Yes |
| Sicredi | Multipag `POST /v1/pagamentos/pix/*`, `GET /v1/pagamentos/pix/{idTransacao}` | `endToEnd` | Yes (same contract) |
| Asaas | `POST /v3/transfers`, `GET /v3/pix/transactions` | `endToEndIdentifier` | Yes (`TRANSFER_*`) |
| C6 | No send API; outgoing Pix visible in statement | `end_to_end_id` (optional) | No |
| Stone | No send API; `outbound_pix` in statement | none | No |
| Cora | No Pix send (boleto/TED only) | none | No |
| PagBank / PicPay / Mercado Pago | No account-holder Pix send API | none | No |
| BTG | Product claim only; docs gated | unverified | unverified |

### 3.3 Statement capability

| Institution | Endpoint | e2e on rows | Counterparty on rows |
|---|---|---|---|
| Banco Inter | `GET /banking/v2/extrato/completo` | Yes (`endToEndId`) | Yes (name + CPF/CNPJ + key) |
| C6 | `GET /v1/statement/` | Yes (`end_to_end_id`, optional) | No (title/description only) |
| Stone | `GET /v1/accounts/statement` | **No** (only `operation_id`) | Yes (`counterparty_agent`) |
| Sicoob | `GET /conta-corrente/v4/extrato/{mes}/{ano}` | **No** (`transactionId` only) | Partial (`cpfCnpj` only) |
| Sicredi | `GET /contacorrente/v1/extratos` | **No** | No (description/document only) |
| Cora | `GET` statement | **No** | Yes (`counterParty.name/identity`) |
| Asaas | `GET /v3/financialTransactions` / `GET /v3/pix/transactions` | Yes on `/v3/pix/transactions` | Yes (`externalAccount`) |
| Efí | CNAB 240 files only | **No** | CNAB fields only |
| PagBank | EDI JSON movement | Not documented | Not documented |
| Mercado Pago | Account-money report | **No** | **No** structured counterparty |
| BTG | "Account, Balance and Reconciliation" | Unverified | Unverified |

## 4. What could not be confirmed from a primary source

1. **BTG Pactual**: endpoint paths, payloads, auth scheme, e2e fields, statement fields, pricing.
   All behind `developer.btgpactual.com/login`; the public landing page only claims "send and receive
   Pix" and "Account, Balance and Reconciliation".
2. **C6 pricing** and whether the Pix API (not just the statement) is restricted to PJ. The statement
   spec is explicit ("exclusivo … Pessoa Jurídica"); the Pix spec does not state the segment, and
   the access flow is C6 Empresas. No per-call price found.
3. **Banco Inter API pricing** and whether a PF can hold an "Inter Empresas" API-enabled account.
   Portal is branded Inter Empresas; no price page found.
4. **Efí sent-Pix webhook payload shape**: the docs state a status webhook exists and provide
   `GET /v2/gn/pix/enviados/:e2eId` with `e2eId`, but we did not capture a full callback example for
   sent Pix (the documented webhook page focuses on received Pix and mTLS setup).
5. **PagBank EDI movement fields**, including whether any field carries the Pix e2e. The page
   documents the endpoint and D+1/`VALIDADO` behaviour, not the JSON schema.
6. **PagBank Connect scopes**: whether an application can read account statements on behalf of a
   seller. The Connect docs describe authorization/token flows and "ações em nome do usuário" but no
   statement scope page.
7. **PicPay**: API reference pages returned HTTP 403 from our network; `developers.picpay.com`
   failed TLS. The root business portal's product list (Pix acceptance) is the verified surface.
   Sandbox availability and auth details are unverified.
8. **Safra**: whether a private PJ cash-management API exists. No public portal; Safrapay docs are
   login-gated.
9. **Banco Original**: whether a partner-only BaaS/Open Finance API exists beyond the Sensedia case
   study (secondary).
10. **Nubank**: absence of a public API is established by absence of a portal/DNS and by the site's
    product surface, but a private partner API cannot be disproven from outside.
11. **Asaas production pricing**: `asaas.com/precos` redirected to login. Sandbox is free; per-plan
    production fees are unverified.
12. **Sicoob `transactionId`**: not documented whether a Pix row's `transactionId` equals the e2e;
    the docs expose `cpfCnpj` and description only, so we treat it as Sicoob's own id.
13. **Sicredi PF availability**: API Pix page says "associados PJ"; the statement page says
    "associado" without segment. We classify the API as PJ.
14. **Costs** for Inter, C6, Sicoob, Sicredi, Stone, Cora, PagBank, Mercado Pago, BTG: no per-call
    API price was found. "No per-call fee published" is not proof of zero cost; account/merchant
    plan fees apply.
15. **Mercado Pago statement absence**: the official reference index lists only report endpoints
    under "Reports" / "Account money"; a private partner balance/statement API cannot be disproven
    from outside. The claim is limited to the publicly documented surface.

## 5. Implications for pixhist

1. **Do not model "API Pix" as a full Pix history source.** It is inbound-only. pixhist's
   `bcb_pix_webhook` connector is correct for Inter, C6, Sicoob, Sicredi and Efí inflows, but every
   outflow must come from a different connector.
2. **Keep the e2e identity rule, and refuse statement rows that lack it.** Stone, Cora, Sicoob and
   Sicredi statements have counterparty data but no `endToEndId`. Ingesting them as Pix entries
   would require minting an id, which the contract forbids. Either (a) do not offer a statement
   connector for those banks, or (b) use the statement only to enrich an entry already keyed by e2e
   from a receipt/webhook. C6 is the exception: its statement has `end_to_end_id`, so a C6 statement
   connector is viable, with `counterparty` left null.
3. **Prioritise bank-specific outflow adapters for Inter, Efí, Sicoob, Sicredi and Asaas.** They are
   the only surveyed institutions that return the sent-Pix e2e directly. Their webhook/query
   shapes differ; each needs its own adapter and fixtures.
   - Inter: `pix-pagamento` webhook (`endToEnd`, `recebedor.cpfCnpj`, `recebedor.nome`,
     `instituicaoDestinatario`, `valor`, `status`).
   - Efí: send response/`GET /v2/gn/pix/enviados/:e2eId` (`e2eId`, `valor`, `horario`).
   - Sicoob: `GET /pix-pagamentos/v2/pagamentos/{id}` by e2e.
   - Sicredi: `GET /v1/pagamentos/pix/{idTransacao}` (`endToEnd`, `nomeInstituicaoDestino`).
   - Asaas: `/v3/pix/transactions` (`endToEndIdentifier`, `externalAccount.name/cpfCnpj/ispb/addressKey`).
4. **Asaas is the reference shape for a "Pix API" connector.** Its `PixTransactionGetResponseDTO`
   carries e2e, value, effective date, status, type, description, receipt URL and a full
   `externalAccount`; map it almost 1:1 to the pixhist `PixEntry`.
5. **Receipts are the only viable path for Nubank, Original, Safra, PicPay, PagBank personal and
   Mercado Pago personal.** None exposes an account statement API; the comprovante (which carries
   the e2e) is the product's fallback. This validates the `receipt` connector and the phone
   share-sheet design.
6. **Document mTLS as an outbound requirement.** Inter, C6, Efí, Sicoob, Sicredi and Cora require a
   client certificate for API calls, not just for the inbound webhook. pixhist's current contract
   only mentions mTLS terminating at the reverse proxy for BCB webhooks. A connector that polls
   these APIs needs per-account certificate material (A1 e-CPF/e-CNPJ for Sicoob, P12 for Efí,
   etc.). That is a product/secret-storage requirement, not a contract change.
7. **Backfill windows constrain the history promise.** Inter statements max 90 days per query; C6
   max 30 days; Sicredi legacy core may post D-1; PagBank EDI is D+1 and one date per call. "All Pix
   history" cannot be reconstructed from these APIs alone for a new account; the product must state
   the retention/backfill limits per connector.
8. **The API surface is mostly PJ.** C6 statement is explicitly PJ; Inter is Inter Empresas; Cora,
   Stone, Sicredi, BTG and PagBank are business/merchant oriented. A CPF owner is largely limited to
   receipts and Open Finance. The Android app should not promise "connect your bank" for PF at
   Nubank/Original/Safra/Mercado Pago/PicPay/PagBank.
9. **Cost is not the differentiator; coverage is.** Efí's 1.19% per received Pix is the only
   published per-transaction API price found; the others publish no per-call fee but require an
   account/merchant plan. The product should cost-model per connector, not per API call.
10. **Add per-connector documentation of what is nullable.** C6 statement rows have e2e but no
    counterparty; Stone/Cora have counterparty but no e2e; Asaas has both; Sicredi/Sicoob statements
    have neither in a Pix-keyed form. This determines whether a connector can create a `pix` row or
    only a `merged` enrichment.

## 6. Source index (primary unless marked)

- Banco Inter: https://developers.inter.co/ ;
  https://developers.inter.co/references/banking ;
  https://developers.inter.co/references/pix ;
  https://developers.inter.co/docs/introducao/sobre-este-portal ;
  https://developers.inter.co/sandbox ;
  https://developers.inter.co/changelog/21/11/2022 ;
  https://developers.inter.co/changelog/07/11/2022 ;
  https://developers.inter.co/changelog/06/02/2025 ;
  https://developers.inter.co/changelog/16/02/2023
- Nubank: https://nubank.com.br/ ; https://nubank.com.br/empresas ;
  https://building.nu.com/pt-br/tag/api-pt-br/ (engineering blog) ;
  https://blog.nubank.com.br/protocolo-de-integracao-open-finance/ (Open Finance)
- C6 Bank: https://developers.c6bank.com.br/ ;
  https://developers.c6bank.com.br/apis/pix ;
  https://developers.c6bank.com.br/apis/statement ;
  https://developers.c6bank.com.br/apis/auth ;
  https://developers.c6bank.com.br/apis/webhook ;
  https://developers.c6bank.com.br/yamls/statement-api.yaml ;
  https://developers.c6bank.com.br/yamls/pix-api.yaml ;
  https://www.c6bank.com.br/apis-integracao/
- BTG Pactual: https://developer.btgpactual.com/ ;
  https://developer.btgpactual.com/dochub (login) ;
  https://sandbox.developer.btgpactual.com/login
- Mercado Pago: https://www.mercadopago.com.br/developers/pt/docs/reports/account-money/introduction ;
  https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/resources/reports/account-money/report-fields ;
  https://www.mercadopago.com.br/developers/en/reference/settlements-report/create-report/post ;
  https://www.mercadopago.com.br/developers/pt/reference/llms.txt
- PagBank: https://developer.pagbank.com.br/docs/apis-pagbank ;
  https://developer.pagbank.com.br/docs/connect ;
  https://developer.pagbank.com.br/docs/api-do-extrato-edi ;
  https://developer.pagbank.com.br/reference/criar-pedido-com-qr-code-pix-v2 ;
  https://developer.pagbank.com.br/docs/requisitos-de-uso
- PicPay: https://developers-business.picpay.com/ ;
  https://developers-business.picpay.com/wallet/checkout/resources/api-reference (403 from our
  network) ; https://developers.picpay.com/ (TLS failure from our network)
- Efí: https://dev.efipay.com.br/docs/api-pix/envio-pagamento-pix ;
  https://dev.efipay.com.br/docs/api-pix/webhooks ;
  https://dev.efipay.com.br/docs/api-pix/credenciais ;
  https://dev.efipay.com.br/docs/api-pix/cobrancas-imediatas ;
  https://dev.efipay.com.br/docs/api-extratos/extratos ;
  https://sejaefi.com.br/tarifas
- Stone: https://devcenter.stone.com.br/banking-statement ;
  https://devcenter.stone.com.br/apis/banking-statement/versions/6cf07218-05b9-47de-a54e-a2fcbd87ce72/operations/getAccountStatement ;
  https://devcenter.stone.com.br/catalog
- Sicoob: https://developers.sicoob.com.br/portal/apis ;
  https://developers.sicoob.com.br/portal/documentacao ;
  https://developers.sicoob.com.br/portal/apis (Pix Pagamentos, Pix Recebimentos, Conta Corrente)
- Sicredi: https://developers.sicredi.com.br/public/docs/getting-started-pix ;
  https://developers.sicredi.com.br/public/docs/guia-de-pagamentos-pix ;
  https://developers.sicredi.com.br/public/docs/situação-de-pagamento ;
  https://developers.sicredi.com.br/public/docs/webhook ;
  https://developers.sicredi.com.br/public/docs/getting-started-current-account ;
  https://developers.sicredi.com.br/public/docs/comprovantes ;
  https://developers.sicredi.com.br/public/docs/autenticação-em-detalhe
- Asaas: https://docs.asaas.com/reference/recuperar-extrato ;
  https://docs.asaas.com/reference/listar-transacoes ;
  https://docs.asaas.com/reference/recuperar-uma-unica-transferencia ;
  https://docs.asaas.com/docs/transferencia-para-contas-de-outra-instituicao-pix-ted ;
  https://docs.asaas.com/docs/webhook-para-transferencias ;
  https://docs.asaas.com/docs/autenticação-1 ;
  https://docs.asaas.com/docs/sandbox
- Cora: https://developers.cora.com.br/docs/instrucoes-iniciais ;
  https://developers.cora.com.br/reference/consulta-de-extrato ;
  https://developers.cora.com.br/reference/qr-code-pix ;
  https://developers.cora.com.br/reference/inicia%C3%A7%C3%A3o-de-pagamento ;
  https://developers.cora.com.br/reference/lista-de-endpoints
- Banco Original: https://www.original.com.br/ ;
  https://www.sensedia.com.br/customer-story/banco-original-usa-o-baas-para-assumir-lideranca-na-corrida-do-open-banking
  (secondary)
- Safra: https://www.safra.com.br/servicos/pix.htm ;
  https://www.safra.com.br/sobre/open-finance.htm ;
  https://developers.safrapay.com.br/docs (login)
- BCB reference for the Pix arrangement: https://www.bcb.gov.br/estabilidadefinanceira/pix

## 7. Method notes

- Portals were fetched with `curl` and rendered with a headless WebKit browser when they were
  JavaScript SPAs (Inter, C6, BTG, Sicoob, PicPay, C6 product pages).
- For pages protected by a WAF (C6 initially 403, PicPay 403, Efipay 404 on a guessed price URL),
  the browser or the site's own sitemap/OpenAPI/Markdown endpoints were used instead.
- "No API" claims are based on: no developer/API link on the official site, NXDOMAIN for the
  candidate developer host, and no account API in the product surface. They are observations as of
  2026-12-07, not proof that a private partner API does not exist.
- Cost claims only use published price pages. "No per-call fee published" is explicitly not a claim
  of zero cost.
