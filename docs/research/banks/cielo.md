# Cielo — DREX compatibility reconnaissance

**Date:** 2026-12-08
**Target:** Cielo (acquirer / payment institution). BCB participant name `CIELO IP S.A.`; the Pix account contract is signed with `Cielo S.A. – Instituição de Pagamento`.
**Scope:** one institution, read-only on the DREX repository. No Cielo customer credentials were used and no account was opened. Evidence: Cielo's own developer portal (`docs.cielo.com.br`), the Swagger artifact Cielo publishes for the Pix API, Cielo's contract/terms PDFs, the BCB active Pix participants list, the Open Finance directory, and the aggregators' published institution lists. Raw copies of everything cited are under `/fast/scratch/drex/tmp/`.

## Five-line summary

1. **Identity:** one Pix participant, `CIELO IP S.A.`, ISPB `01027058`, CNPJ `01.027.058/0001-91`, type "Instituição de Pagamento", direct participant, account provider. The customer-facing contract is with `Cielo S.A. – Instituição de Pagamento` (same CNPJ/ISPB root). Pix accounts exist for **companies only**; PF is explicitly ineligible.
2. **Receiving API Pix:** yes, a BCB-standard API Pix (cob/cobv-style `cob`, `pix`, `webhook`, plus Pix Automático), for PJ merchants that already have Pix enabled at Cielo; OAuth2 client-credentials + mTLS in production, no scopes published; sandbox exists and does not require mTLS.
3. **Webhook:** per-key `PUT /webhook/{chave}`; Cielo's embedded OpenAPI says the callback is protected by mTLS; retry/backoff is left to the PSP and not documented. Two documented quirks: `GET /pix` adds a `detalhesPagador` object (payer name, document, bank) that the BCB spec does not have, and the webhook schema says `pagador` is required while defining no such property.
4. **Sent Pix / statement:** no endpoint sends or enumerates outgoing Pix; the Conta Pix app does Pix transfers but exposes them only in the app. The only bulk report carrying an `EndToEnd` field is the Split product's "Extrato Eletrônico" (fixed-width Forecast/Settlement files behind `GET /schedule-api/v2/electronic-statement`). The e-commerce API does return `Payment.EndToEndId` for a paid Pix sale, but only when you already hold the `PaymentId`.
5. **Best path today:** company → Cielo Pix API (`GET /pix` poller + webhook) for received Pix, plus the e-commerce Cielo2 sales query for the checkout flow, plus Extrato Eletrônico for bulk history; personal → not possible at Cielo (no PF Pix account, no PF API), so PF data must come from receipts/Open Finance at another institution.

---

## 1. Identity and customer segments

| Item | Value | Source |
|---|---|---|
| BCB participant name | `CIELO IP S.A.` | BCB "Lista de participantes ativos do Pix" (publication 07/12/2026), row 389: <https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix_pdf/lista-participantes-instituicoes-em-adesao-pix-20261207.pdf>; machine copy `server/data/participants.json` (ISPB `01027058`) |
| ISPB | `01027058` | Same BCB row; `server/data/participants.json` |
| CNPJ | `01.027.058/0001-91` | Same BCB row; BCB `SedesSociedades` OData: <https://olinda.bcb.gov.br/olinda/servico/Instituicoes_em_funcionamento/versao/v1/odata/SedesSociedades?$filter=contains(NOME_INSTITUICAO,'CIELO')> returns `CIELO S.A. - INSTITUIÇÃO DE PAGAMENTO`, segment "Instituição de Pagamento" |
| Contracting entity | `Cielo S.A. – Instituição de Pagamento`, Alameda Xingu 512, Barueri/SP, CNPJ 01.027.058/0001-91 | Cielo Pix Account Terms (PT): <https://www.cielo.com.br/pix/termo-de-uso/> |
| Pix participation | Direct, "Facultativa", account provider ("Provedor de Conta Transacional"), authorized by BCB in SPI | BCB participant row, same PDF |
| Product role | "prestadora de serviços de pagamento, provedora de conta transacional e participante direto do Pix" | <https://docs.cielo.com.br/pix-can-cbk/docs/conheca-api-pix> |
| Open Finance organisation | `Cielo S.A.`, `RegistrationId: 01027058`, `RegistrationNumber: 01027058000191`, developer portal `https://desenvolvedores.cielo.com.br` | <https://data.directory.openbankingbrasil.org.br/participants> |
| Account nature | "Conta Pix na Cielo: conta de pagamento pré-paga" used to receive Pix sales | <https://www.cielo.com.br/pix/termo-de-uso/>; English version: <https://www.cielo.com.br/docs/contrato-de-credenciamento/pix-account-terms-and-conditions-of-use-20250131.pdf> |

### Segments

- **Company: confirmed.** The API Pix documentation states the solution is "disponível exclusivamente para clientes Pessoa Jurídica (PJ), independentemente do porte ou faixa de faturamento. Clientes Pessoa Física (PF) não são elegíveis" (<https://docs.cielo.com.br/pix-can-cbk/docs/conheca-api-pix>). The Conta Pix terms list only CNPJ, phone, e-mail and random key as key types — no CPF (<https://www.cielo.com.br/pix/termo-de-uso/>).
- **Personal: not as a Pix account holder.** Cielo does sell card acquiring to PF merchants ("As taxas podem variar de acordo com o faturamento e a natureza do negócio (PF ou PJ)", <https://www.cielo.com.br/planos/>), but there is no personal Pix account, no personal API Pix and no CPF key. The JSON therefore says `personal: false`, `company: true`; this is about the Pix/account side, not about card acquiring.
- MEI is a PJ (CNPJ) and is covered by the "PJ, any size" wording; the docs do not name MEI separately (see Unverified).

---

## 2. Banco Central API Pix — receiving side

### 2.1 What is offered

Cielo publishes a full BCB-style API Pix under `pix-can-cbk`. Its own Swagger (version `1.0.4`, dated 2025-11-04) lists these paths
(<https://github.com/DeveloperCielo/TapOnPhone/raw/main/api-pix-cielo-swagger.zip>, unzipped as
`api-pix-cielo-1.0.4-20251104-083521 (1).json`):

| Path | Methods | Purpose |
|---|---|---|
| `/oauth/access-token` | POST | token (Basic auth, `client_credentials`) |
| `/cob` | POST, GET | create / list immediate charges |
| `/cob/{txid}` | PUT, PATCH, GET | create/review/read a charge |
| `/pix/{e2eid}` | GET | look up one received Pix by end-to-end id |
| `/pix` | GET | **list received Pix** |
| `/pix/{e2eid}/devolucao/{id}` | PUT, GET | request / read a refund |
| `/webhook/{chave}` | PUT, GET, DELETE | register / read / cancel the per-key webhook |
| `/rec/{recUrlAccessToken}`, `/rec/{idRec}`, `/rec`, `/solicrec`, `/solicrec/{idSolicRec}`, `/locrec`, `/locrec/{id}`, `/locrec/{id}/idRec`, `/webhookrec`, `/webhookcobr`, `/cobr/{txid}`, `/cobr`, `/cobr/{txid}/retentativa/{data}` | — | Pix Automático (recurring) family |

Servers: sandbox `https://api2.cielo.com.br/sandbox/cielo-pix/v1`, production `https://api-mtls.cielo.com.br/cielo-pix/v1`
(<https://docs.cielo.com.br/pix-can-cbk/reference/ambientes-sandbox-e-producao-pix>; also `servers` in the Swagger). The `-mtls` host name and the
docs' security page confirm mutual TLS is required in production and not in sandbox.

The endpoint list agrees with the docs' "Funcionalidades e endpoints" page, which lists `PUT/POST/GET /cob`, `GET /cob/{txid}`,
`GET /cob`, `PUT /pix/{e2eid}/devolucao/{id}`, `GET /pix/{e2eid}/devolucao/{id}`
(<https://docs.cielo.com.br/pix-can-cbk/reference/funcionalidades-e-endpoints>).

### 2.2 Who can use it, and how credentials are obtained

- **Who:** "São elegíveis para utilizar a solução de API Pix da Cielo os clientes que já possuam o Pix habilitado na Cielo. A solução está
  disponível exclusivamente para clientes Pessoa Jurídica (PJ) … Clientes Pessoa Física (PF) não são elegíveis"
  (<https://docs.cielo.com.br/pix-can-cbk/docs/conheca-api-pix>). The Pix account must be enabled first in the Cielo site/app:
  `Autorizações → Pix → Iniciar habilitação → Pix Cielo → aceitar o Termo de Adesão`; the activation applies to all ECs of the same CNPJ
  (<https://docs.cielo.com.br/pix-can-cbk/docs/habilitando-o-pix>).
- **Sandbox credentials:** by e-mail to `apipix.suporte@cielo.com.br`; Cielo issues `Client ID`, `Client Secret` and a transactional Pix key
  (random type). Sandbox does not require mTLS (<https://docs.cielo.com.br/pix-can-cbk/reference/credenciais-e-autenticacao>).
- **Production credentials:** created self-service in the Cielo site under `Pix → Configurações do Pix → Credenciais do Pix → Criar credencial`,
  choosing the "Plataforma parceira"; the secret must be copied within 3 minutes. Each establishment (EC) needs its own credentials
  (<https://docs.cielo.com.br/pix-can-cbk/reference/credenciais-e-autenticacao>).
- **mTLS certificate:** the client generates a `.csr` with `openssl req -new -newkey rsa:2048 …` and sends it to the same e-mail address; Cielo
  signs it (Cielo acts as CA). Required subject: `CN=api-<partner>-mtls`, `OU=PIX`, `O=CIELO S.A.`, `L=Barueri`, `ST=SP`, `C=BR`
  (<https://docs.cielo.com.br/pix-can-cbk/reference/geracao-de-certificado-mtls>).
- **Certificate policy:** client certificates may come from external CAs or from Cielo itself; self-signed certificates are refused. TLS ≥ 1.2
  with forward secrecy; tokens are certificate-bound (RFC 8705 §3) and the client-credentials flow is used
  (<https://docs.cielo.com.br/pix-can-cbk/docs/requisitos-de-seguranca>).
- **Token call:** `POST /oauth/access-token` on `https://api2.cielo.com.br/v2` (production) or `.../sandbox/v2`, HTTP Basic with Client ID/Secret,
  body `{"grant_type":"client_credentials"}`; response `access_token`, `token_type`, `expires_in` (example/default 3600 s)
  (<https://docs.cielo.com.br/pix-can-cbk/reference/criar-access-token>).
- **OAuth scopes:** none are published. Cielo's glossary only says "Cada Client_ID possui acesso a um ou mais escopos"
  (<https://docs.cielo.com.br/pix-can-cbk/docs/glossario-1>); the Swagger defines only `bearerAuth`/`basicAuth` and no scope names. Unlike the
  BCB spec (`cob.read`, `pix.read`, `webhook.write`, …), Cielo does not document per-scope names or which credential carries which permission.
  This is a real integration risk: you may have to ask support which scopes a given Client ID has.

### 2.3 Received-Pix list (`GET /pix`)

`GET /pix` exists and is the polling backstop for the webhook. Extracted from Cielo's own OpenAPI
(`/pix` path in the Swagger; also <https://docs.cielo.com.br/pix-can-cbk/reference/consultar-pix-recebidos>):

| Parameter | Required | Type / limits |
|---|---|---|
| `inicio` | yes | RFC 3339 date-time; records with creation date ≥ `inicio` |
| `fim` | yes | RFC 3339 date-time; records with creation date ≤ `fim` |
| `txid` | no | `[a-zA-Z0-9]{26,35}` |
| `txIdPresente` | no | boolean |
| `devolucaoPresente` | no | boolean |
| `cpf` | no | payer CPF, 11 digits; mutually exclusive with `cnpj` |
| `cnpj` | no | payer CNPJ, 14 digits; mutually exclusive with `cpf` |
| `paginacao.paginaAtual` | no | integer, default 0, min 0 |
| `paginacao.itensPorPagina` | no | integer, default 100, min 1, **max 1000** |

Response envelope `PixConsultados`: `parametros{inicio,fim,paginacao{paginaAtual,itensPorPagina,quantidadeDePaginas,quantidadeTotalDeItens}}`
plus `pix[]`. Each item has `endToEndId`, `txid`, `valor`, `componentesValor`, `chave`, `horario`, `infoPagador`, **`detalhesPagador`**,
`devolucoes[]` — see §2.4. There is no account id in the response and `chave` is optional, so a credential that spans several accounts cannot
attribute rows to one DREX account without the key.

**Window / retention:** Cielo publishes **no maximum `inicio`–`fim` window and no retention period** for `GET /pix`. The BCB spec also sets
neither. The only published horizon found is in the merchant UI FAQ: "As vendas realizadas nos últimos 90 dias e transacionadas na modalidade
Pix na Cielo ficarão disponíveis para consulta no site" (<https://docs.cielo.com.br/pix-can-cbk/docs/perguntas-frequentes-pix>), which is about
the site's Pix tab, not the API. Treat API retention as unknown; poll with an overlapping window and keep what DREX already stored.

`GET /pix/{e2eid}` (single) exists but returns the plain `Pix` schema **without** `detalhesPagador`
(<https://docs.cielo.com.br/pix-can-cbk/reference/consultar-pix>). So only the list endpoint carries payer identity.

### 2.4 Webhook: registration, authentication, retries

**Registration.** `PUT /webhook/{chave}` with body `{"webhookUrl": "<url>"}`; `GET /webhook/{chave}` returns
`{webhookUrl, chave, criacao}`; `DELETE /webhook/{chave}` cancels. The path parameter is the DICT key (max 77 chars)
(<https://docs.cielo.com.br/pix-can-cbk/reference/configurar-webhook-pix>,
<https://docs.cielo.com.br/pix-can-cbk/reference/exibir-infos-webhook>,
<https://docs.cielo.com.br/pix-can-cbk/reference/cancelar-webhook-pix>). Cielo's description repeats the BCB rule: "Somente Pix associados a um
txid serão notificados" — a Pix paid straight to a key without `txid` triggers nothing.

**Callback path.** The OpenAPI `callbacks` entry is keyed `{$request.body#/webhookUrl}/pix`, i.e. Cielo posts to `<webhookUrl>/pix` — the BCB
convention. Therefore a DREX `webhook_url` = `<DREX_PUBLIC_URL>/v1/hooks/<ingest_token>` matches the existing `bcb_pix_webhook` route
(`POST /v1/hooks/{ingest_token}/pix`) with no change.

**Callback authentication.** Cielo's Swagger callback description ends with: "Este serviço está protegido por uma camada de autenticação mTLS.
Para maiores detalhes, verificar o Manual de padrões para iniciação do Pix." The security page adds: "Recomenda-se utilizar, no canal TLS do
webhook, os mesmos certificados empregados na API Pix para autenticação mútua. Entretanto, não há impedimento para o uso de certificados
diferentes, desde que haja acordo prévio entre o PSP e o usuário recebedor."
(<https://docs.cielo.com.br/pix-can-cbk/docs/requisitos-de-seguranca>; callback text in the Swagger `callbacks.listaPix`). There is **no**
documented IP allowlist, no header token, no HMAC and no published CA bundle for the callback. The Swagger's `security: [{bearerAuth: []}]` on
the callback is inherited boilerplate: no Cielo page tells the receiver to validate a bearer token, and the security page names mTLS as the
mechanism. Practical reading: terminate mTLS at the reverse proxy, as DREX's contract already prescribes for the BCB webhook; treat the path
secret as the second factor.

**Retries.** Not documented by Cielo. The Swagger callback description copies the BCB language: the SLA "fica a cargo de cada PSP recebedor",
with a recommendation of a "limite razoável", and allows grouping several Pix of the same key into one call; the only expected response is
`200`. So: no retry count, backoff, timeout, ordering or event id is published. Treat the webhook as a hint and poll `GET /pix`.

### 2.5 Documented deviations from the standard callback body

DREX's canonical expectation: `{"pix":[{endToEndId, valor, horario, txid?, chave?, infoPagador?, devolucoes?}]}`. What Cielo's own OpenAPI
says (Swagger schemas, and the per-endpoint reference pages that embed the same spec):

| Deviation | Detail | Where |
|---|---|---|
| **Extra field `detalhesPagador`** (list only) | `GET /pix` items carry `detalhesPagador{nomePagador, documentoPagador, bancoPagador}` — payer name, CPF/CNPJ and bank from the `pacs.008`. This field does **not** exist in BCB API Pix 2.10.0 (checked against `openapi.yaml`: zero occurrences). It is optional in the schema. | `PixConsultados.pix[]` in <https://docs.cielo.com.br/pix-can-cbk/reference/consultar-pix-recebidos> |
| **Same `detalhesPagador` inside charges** | Also present in `GET /cob` (`CobsConsultadas.cobs[].pix[]`) and `GET /cob/{txid}` (`CobGeradaGet_txid.pix[]`), so a charge-centric poller gets payer identity too. | Swagger schemas `CobsConsultadas`, `CobGeradaGet_txid` |
| **Webhook schema declares `pagador` required but defines no `pagador` property** | `Pix.required = ["endToEndId","valor","horario","pagador"]` while `Pix.properties` = `endToEndId, txid, valor, componentesValor, chave, horario, infoPagador, devolucoes`. So either Cielo sends a `pagador` object it never documented, or (more likely) the `required` list is stale. The published webhook examples (`pixWebhook1`, `pixWebhook2`) contain **no** `pagador` and no `detalhesPagador`. Because the samples omit it, DREX must keep accepting a payload without any payer object. | `components.schemas.Pix` and `components.examples.pixWebhook*` in <https://docs.cielo.com.br/pix-can-cbk/reference/configurar-webhook-pix> |
| **`txid` pattern differs** | Cielo's `TxId` is `[a-zA-Z0-9]{26,35}` (same as BCB's 2.x rule for charges) — but BCB 2.10.0's `Pix.txid` allows `[a-zA-Z0-9]{1,35}` because static-QR `txid`s can be shorter. A webhook from a static QR with a short `txid` would not match Cielo's declared schema. | `components.schemas.TxId` in the Swagger vs `Pix.txid` in <https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml> |
| **`devolucoes` shown as an object in examples** | Cielo's `pixWebhook1` example writes `devolucoes` as a single object (with `id`, `rtrId`, `valor`, `horario`, `status`), while the schema says array. This is the same inconsistency the BCB spec had in older versions; DREX must accept both. | `components.examples.pixWebhook1` |
| **`componentesValor` typed as `anyOf` of the seven value sub-schemas** | The schema says `anyOf` instead of an object with named optional properties. Wire format is the same as BCB's (`original`, `saque`, `troco`, `juros`, `multa`, `abatimento`, `desconto`), so this is a spec-quality issue, not a payload change. | `components.schemas.Pix.componentesValor` |
| **No `tributo` / `valorLiquido`** | BCB 2.11.0-rc1 adds those to `Pix`; Cielo's spec (1.0.4) has neither. Unknown-field tolerance handles it either way. | Swagger vs BCB 2.11.0-rc1 changelog |
| **`GET /pix` envelope names** | `PixConsultados` with `parametros` + `pix[]` (the BCB 2.x name), not the older `PixConsultados.required` bug that named `cobs`. Cielo's version is clean here. | `PixConsultados` |

There is **no** renamed id field: Cielo uses `endToEndId` everywhere (`endToEndId` in `Pix`, `e2eid` only in the path `/pix/{e2eid}`), and no
different envelope or different path suffix. The only genuinely useful deviation for DREX is the **added payer object**, which is exactly the
gap the standard webhook leaves.

### 2.6 Sandbox

Sandbox exists: base `https://api2.cielo.com.br/sandbox/cielo-pix/v1`, credentials by e-mail, no mTLS required. It is "ambiente real, porém não
produtivo": to test a payment you generate the copy-and-paste code, e-mail it to `apipix.suporte@cielo.com.br`, and Cielo pays it. The API
returns only the `pix copia e cola` string, never a QR image; the integrator renders the QR.
(<https://docs.cielo.com.br/pix-can-cbk/reference/ambientes-sandbox-e-producao-pix>,
<https://docs.cielo.com.br/pix-can-cbk/reference/credenciais-e-autenticacao>)

---

## 3. Pix sent by the account holder

### 3.1 API Pix has no send path

The Cielo API Pix Swagger contains no transfer/payment-initiation path. The full path list is in §2.1; there is no `POST /pix` (sending) and no
`/transfer`/`/pagamento`. That matches the BCB design. So "send Pix through the API Pix" does not exist at Cielo.

The **Conta Pix** itself can send: the terms say the account "may receive and execute payment TRANSACTIONS", and when the automatic-transfer
mode is revoked "your Cielo Pix Account will have the Pix-initiated transfer and payment functionalities, as well as key and limit management",
executed through the Cielo Gestão app
(<https://www.cielo.com.br/docs/contrato-de-credenciamento/pix-account-terms-and-conditions-of-use-20250131.pdf>, §§4.2–4.5). No documented API
exposes those transfers.

### 3.2 The only machine-readable outgoing record: Split "Extrato Eletrônico"

The Split product's fixed-width statement files carry an explicit `EndToEnd` field and a "Transferência Pix" record:

| Record | Field | Meaning |
|---|---|---|
| Registro 2 (transaction events), position 34 | `EndToEnd` | "Código de ponta a ponta pix", string 36, example `S3187249520241212151562W9Qb1L1us` |
| Registro 6 | Transferência Pix | `Id da transferência` (GUID 36), plus status via Tabela XI (`1 Criada`, `2 Processamento`, `3 Finalizada - Paga`, `4 Erro`) |

Sources: <https://docs.cielo.com.br/split/docs/layout-do-arquivo-de-previs%C3%A3o> (Registro 2, position 34),
<https://docs.cielo.com.br/split/docs/layout-do-arquivo-de-liquida%C3%A7%C3%A3o> (Registro 6),
<https://docs.cielo.com.br/split/docs/tabela-xi-status-da-transfer%C3%AAncia-pix>.

Access is `GET https://split.braspag.com.br/schedule-api/v2/electronic-statement` with query parameters `DocumentNumber` (CPF/CNPJ),
`Date`, `ReconciliationType` (`Forecast` | `Settlement` | `SellerForecast` | `SellerSettlement`, the seller statement "não está disponível para
consumo") and `MerchantId`, plus `Authorization: Bearer {access_token}`
(<https://docs.cielo.com.br/split/reference/extrato-eletronico-api>). Files are generated daily from D-1
(<https://docs.cielo.com.br/split/docs/tipos-de-arquivos>). This is a **settlement/split** report: it covers sales processed by Cielo Split and
the Pix transfers Cielo makes to sellers — not Pix the merchant sends from its own bank account, and not Pix sent from the Conta Pix app.

Important limit for DREX: the `EndToEnd` field is on the **sale event** (i.e. the Pix received from the buyer). The "Transferência Pix" record
(the payout to the seller) carries only a Cielo GUID, not the bank-side `endToEndId` of that payout. So this file gives received-Pix E2Es at
scale, not outgoing-Pix E2Es.

### 3.3 E-commerce API: `Payment.EndToEndId` for a paid sale (needs the PaymentId)

For online checkout, Cielo's E-commerce API creates a Pix charge (`POST /1/sales` with `Payment.Type="Pix"`, `Payment.Provider="Cielo2"` from
01/09/2025) and returns `Payment.PaymentId`, `Payment.SentOrderId` (= `txid`) and the QR/copy-paste strings; the paid transaction is then read
with `GET /1/sales/{PaymentId}`, whose response includes `Payment.EndToEndId`
(<https://docs.cielo.com.br/ecommerce-cielo/reference/cielo2-gerar-qr-code-pix>,
<https://docs.cielo.com.br/ecommerce-cielo/reference/consulta-cielo2>). Cielo's field-mapping page states plainly: "`EndToEndId`: é o
identificador do Pix pago, retorna como `EndToEndId` na consulta de uma transação de Pix paga e como `AuthorizationCode` na devolução"
(<https://docs.cielo.com.br/ecommerce-cielo/reference/de-para-pix>).

- **Enumerate history? No.** The E-commerce API only reads by `PaymentId`, `Tid` or `MerchantOrderId`; there is no list-all-sales endpoint
  (<https://docs.cielo.com.br/ecommerce-cielo/reference/consulta-paymentid-api>,
  <https://docs.cielo.com.br/ecommerce-cielo/reference/consulta-tid-api>,
  <https://docs.cielo.com.br/ecommerce-cielo/reference/consulta-merchantorderid-api>). You must already hold the ids — normally from your own
  order database.
- **Webhook:** the "Post de Notificação" sends only `{RecurrentPaymentId?, PaymentId, ChangeType}` with configurable static headers (up to
  three, set in Site Cielo); it never carries the E2E. You must call `GET /1/sales/{PaymentId}` afterwards
  (<https://docs.cielo.com.br/ecommerce-cielo/docs/webhook>).
- **Direction:** this is an **incoming** Pix for the merchant (the buyer pays the store). It is not a Pix the account holder sent.

### 3.4 Outgoing Pix: conclusion

No Cielo API reports outgoing Pix with its `endToEndId`; no endpoint sends Pix programmatically; no status webhook for outgoing Pix exists. The
records that do carry E2Es (API Pix `GET /pix`, e-commerce `GET /1/sales/{id}`, Extrato Eletrônico Registro 2) are all **received** Pix. Outgoing
Pix from the Conta Pix app is visible only in the app/site statement (§4) and has to be captured there.

---

## 4. Statement (extrato) API

### 4.1 What exists

There are three different things called "extrato" at Cielo, and only one carries the E2E:

| Product | What it is | Carries `endToEndId`? | Carries counterparty? | Access |
|---|---|---|---|---|
| **API Pix** `GET /pix` | list of received Pix (see §2.3) | **yes** (`endToEndId`) | **yes**, in `detalhesPagador.nomePagador` / `documentoPagador` / `bancoPagador` (extra field) | PJ with API Pix, OAuth+mTLS |
| **Extrato Pix** (site/app) | "movimentações da sua conta Pix na Cielo, incluindo recebimentos, devoluções, tarifas, bloqueios e transferências" with "Mais detalhes" and "baixar seu comprovante" | not documented as a downloadable data field | not documented | UI only (Cielo site / Cielo Gestão app) |
| **Extrato Eletrônico** (Split) | fixed-width Forecast/Settlement files, daily D-1, `GET /schedule-api/v2/electronic-statement` | **yes**, field `EndToEnd` (Registro 2, pos. 34) | no payer name/document; the file is settlement-oriented | Split clients, `Bearer` token |

Sources: `Extrato Pix` <https://docs.cielo.com.br/ecommerce-cielo/docs/extrato-pix> and the identical page
<https://docs.cielo.com.br/link/docs/extrato-pix>; Extrato Eletrônico
<https://docs.cielo.com.br/split/reference/extrato-eletronico-api>,
<https://docs.cielo.com.br/split/docs/layout-do-arquivo-de-previs%C3%A3o>.

### 4.2 Is there an account-statement API for the Pix account?

**No bank-account statement API.** There is no documented `GET /extrato` or `GET /statement` for the Conta Pix that returns individual Pix rows
with a running balance. The two statement-like products are the API Pix `GET /pix` (a JSON **received-Pix list**, §2.3) and the Split
**Extrato Eletrônico** (fixed-width settlement files). The app's "Extrato Pix" is a UI only. `cielo.json` records
`statement_api.offered: "yes"` on the strength of `GET /pix` — the only per-row API — and its `carries_e2e` / `carries_counterparty` values
describe `GET /pix`, not a balance statement.

### 4.3 Fields, depth, who may use it

- `GET /pix` fields (list): `endToEndId`, `txid`, `valor`, `componentesValor`, `chave`, `horario`, `infoPagador`, `detalhesPagador.{nomePagador,
  documentoPagador, bancoPagador}`, `devolucoes[]`. History depth: undocumented (§2.3); pagination max 1000/page.
- Extrato Eletrônico: `Date` selects the file; if omitted, "a resposta retornará o último arquivo gerado"; files are D-1. Record 2 fields
  include `Identificador da Transação` (GUID), `NSU/DOC`, `Data de Autorização`, `Valor da Transação`, `EndToEnd`. Record 6 is the Pix transfer
  with `Id da transferência` (GUID) and status. No counterparty name/document. Access: Split clients with a Bearer token; `SellerSettlement`
  is explicitly not available for consumption.

So, for DREX: the statement API question is answered **yes only in the sense of `GET /pix`**, and that endpoint is a received-Pix list, not a
balance-bearing statement. It does carry the counterparty (via the extra `detalhesPagador`), which is better than most Brazilian banks' APIs.

---

## 5. Receipts (comprovante)

### 5.1 How the receipt is shared

- **In the app/site:** each Pix sale has "Detalhes da transação" with a **"Baixar comprovante"** button and a **"Solicitar devolução Pix"**
  button; the same details screen is reachable from the Extrato Pix
  (<https://docs.cielo.com.br/ecommerce-cielo/docs/extrato-pix>). The screen shown in Cielo's own docs is a *receipt/detail* page, not a PDF:
  the published screenshot is a PNG of the "Detalhes da transação" view with the Cielo logo, "PIX RECEBIDO", "Recebida via QR Code - Pix",
  date/time, Valor, Valor da compra, Valor do Pix Troco, Canal utilizado, Estabelecimento, Identificador (TxID), **ID Pix**, Destino do valor,
  Origem do valor, and the footer "Esse comprovante não possui valor fiscal / Cielo S.A. / CNPJ 01.027.058/0001-91"
  (<https://files.readme.io/4e67548c13b70a27f21366559ccd62882b42a4ab0f8d4b4c34985485617fcae7-detalhes_pix.png>, embedded in the Extrato Pix page).
- **On the terminal:** the sale receipt is printed on the maquininha ("o comprovante da venda é impresso na hora",
  <https://www.cielo.com.br/pix/>), and a second copy can be reprinted or **e-mailed** from the terminal: LIO "Minhas vendas → Comprovantes →
  Segunda via → Imprimir o comprovante / Enviar por e-mail"; Smart has the same "Comprovantes" flow
  (<https://docs.cielo.com.br/atendimento/docs/como-gerar-2a-via-de-comprovante-de-venda>). So **Cielo does e-mail receipts**, from the terminal
  flow, to the merchant — not (as far as documented) automatically to DREX.

### 5.2 How the endToEndId is labelled

On the published "Detalhes da transação" screen the e2e is labelled **`ID Pix`**, and it sits next to **`Identificador (TxID)`**, which is the
`txid`. Example values visible in the screenshot: `Identificador (TxID)` = `…03120000000000000000150541`;
`ID Pix` = `…120202603120340s1012906867` (32 characters, starts with the truncated `E`). This is a **useful trap**: the label is neither "ID da
transação" (the common BCB wording) nor "EndToEndId"; a receipt parser keyed on "ID da transação" would miss it.

**Grade: app-model** — this is Cielo's own documentation screenshot of the merchant back-office, not a `pdftotext` of a real PDF, and it is a
PNG. Whether the downloaded "comprovante" is a text-layer PDF, an image or plain text is not published. The printed terminal receipt's layout is
not published either. No real Cielo Pix PDF was found in public (help center, press material, government procurement sites) during this research.

### 5.3 What DREX needs

Receipt ingestion from Cielo has to accept text produced from the "Detalhes da transação" screen: the e2e under the label **`ID Pix`**, the
`Identificador (TxID)` separately as `txid`, amount under `Valor`, timestamp under `Realizado em DD/MM/YYYY às HH:MM:SS`, and no payer name in
the fields visible (Destino/Origem blocks are present but empty in the sample). If the downloaded comprovante is an image, the Android OCR path
applies; if it is a PDF with a text layer, `pdftotext` works. Until a real sample is obtained, treat the share format as unverified.

---

## 6. Open Finance

### 6.1 Is Cielo a data transmitter?

**Yes — for the Conta Cielo, and also an initiator.** The Open Finance Brasil directory lists `CIELO S.A.`, `RegistrationId 01027058`,
`RegistrationNumber 01027058000191`, status `Active`, with one authorisation server (`CustomerFriendlyName: CIELO`,
`Issuer: https://api-open-finance.cielo.com.br`,
`OpenIDDiscoveryDocument: https://api-open-finance.cielo.com.br/.well-known/openid-configuration`) and these API families:

| Family | Version | Family complete | Discovery endpoint (production) |
|---|---|---|---|
| `accounts` | 2.5.1 | **false** | `https://mtls-api-open-finance.cielo.com.br/open-banking/accounts/v2/accounts`, `…/{accountId}`, `…/balances`, `…/transactions`, `…/transactions-current`, `…/overdraft-limits` |
| `consents` | 3.3.1 | true | — |
| `payments-pix` | 5.0.0 | true | `https://mtls-api-open-finance.cielo.com.br/open-banking/payments/v5/pix/payments`, `…/{paymentId}` |
| `payments-consents` | 5.0.0 | true | — |
| `payments-pix-recurring-payments` | 2.2.1 | true | `…/automatic-payments/v2/pix/recurring-payments` |
| `payments-recurring-consents` | 2.2.1 | true | — |
| `enrollments` | 2.3.0 | true | — |
| `customers-business` | 2.3.0 | true | — |
| `opendata-accounts_business-accounts` | 1.1.0 | true | — |
| `opendata-acquiring-services_{businesses,personals}` | 1.1.0 | true | — |
| `channels_electronic-channels`, `channels_phone-channels` | 2.1.0 | true | — |
| `admin`, `resources`, `discovery_*` | — | true | — |

Source: <https://data.directory.openbankingbrasil.org.br/participants> (filter `RegistrationId == "01027058"`). The `accounts` family with
`Self-Certified` certification and active status is what makes Cielo a **data transmitter** for its own payment account; the
`payments-pix` family makes it a Pix **initiator** inside Open Finance. `FamilyComplete: false` on `accounts` means not every Accounts API
resource is certified, so a receiver must check which endpoints actually answer for a given consent.

Corroboration from Cielo's own side: the Link/Checkout product documents "ITP - Pix via Open Finance" — the shopper picks a bank, is redirected,
and pays inside the bank's environment (<https://docs.cielo.com.br/link/docs/pix-open-finance>). That is Cielo acting as payment initiator, not
as a data aggregator.

### 6.2 Aggregators that list Cielo

Cross-checked against the aggregators' own published institution lists (raw copies in `/fast/scratch/drex/tmp/`, and the consolidated
`/fast/scratch/drex/banks/_aggregator-coverage.json`):

| Aggregator | Lists Cielo? | Context | Products | Source |
|---|---|---|---|---|
| **Pluggy** | **yes** | `Cielo` row, `Business` (Empresarial) | Accounts 🟢, Transactions 🟢, Credit cards 🔴, Investments 🔴 | <https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage> (table row 47) |
| **Klavi** | **yes** | institution `362 CIELO`, type `LEGAL` | participant-institutions list | <https://docs.klavi.ai/connect/participant-institutions> |
| **Tecnospeed PlugBank** | **yes** | listed in the Open Finance institution set | — | consolidated coverage file `_aggregator-coverage.json` (PlugBank list) |
| **Belvo** | **no** | not in the available-institutions list | — | <https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions> (zero matches for "Cielo") |
| **Celcoin** | **no** | not in the Open Finance institution list | — | <https://developers.celcoin.com.br/docs/accounts> (zero matches) |
| **Lina** | **no** | not in the institution list | — | consolidated coverage file `_aggregator-coverage.json` (Lina list) |
| **Openi4Devs** | **no as an account source** | Openi markets "Cielo Adquirente" as an **acquirer reconciliation** integration (sales/fees/receivables), not as a bank-account Open Finance connector | acquiring only | <https://openi.com.br/integracoes/cielo>, <https://openi.com.br/integracoes?categoria=bancos> |
| **Iniciador** | **no** | not listed | — | `_aggregator-coverage.json` |

So the Open Finance path for a Cielo Conta is real but narrow: **Pluggy (Business) and Klavi (LEGAL)** are the two developer-documented
aggregators that expose it today. Even then, as everywhere in Open Finance, the transactions endpoint returns `transactionId`, not
`endToEndId` (see `docs/research/aggregators.md`), so rows become DREX *unconfirmed entries* unless `transactionId` happens to be the E2E.

---

## 7. Cost and friction

### 7.1 Published prices

| Item | Published price | Source |
|---|---|---|
| Pix on the maquininha (Pix ZERO plan) | **0% for the first 30 days, then 0.99%**; "Negociável" on the custom plan | <https://www.cielo.com.br/planos/> (footnote: "Pix com taxa 0% por 30 dias; depois, 0,99%.") |
| Plan subscription | Cielo Flash: free above R$ 15k/month revenue, else R$ 99.90/month; other plans R$ 19.90×12 or negotiable | <https://www.cielo.com.br/planos/> |
| Conta Pix | "todo cliente tem uma conta de pagamento gratuita" (free payment account) | <https://docs.cielo.com.br/pix-can-cbk/docs/recebimentos-pix> |
| API Pix access | no price published; transaction rate follows the Pix rate contracted for the CNPJ | <https://docs.cielo.com.br/pix-can-cbk/docs/perguntas-frequentes-pix> ("As taxas seguirão as mesmas taxas que o cliente já tem cadastrado para o Pix Convencional") |
| Extrato Eletrônico | no price published; commercial contact `edi@cielo.com.br` / (11) 4002-5270 | <https://docs.cielo.com.br/extrato-webview/docs/conheca-o-extrato-eletronico> |
| API E-commerce / Post de Notificação | no separate price published | <https://docs.cielo.com.br/ecommerce-cielo/docs/webhook> |

The 0.99% is the **maquininha** rate on the entry plan. The API Pix docs never state a rate; the FAQ says API/Pix Automático follow the
customer's contracted Pix rate. So the true API cost is contract-specific and not published.

### 7.2 Friction to get production access

1. Be a Cielo PJ client (merchant accreditation) and have Pix enabled — the site flow requires accepting the Termo de Adesão; the modality
   applies to all ECs of the CNPJ (<https://docs.cielo.com.br/pix-can-cbk/docs/habilitando-o-pix>).
2. For the API: request sandbox credentials by e-mail (no self-service), and if not yet a partner, "solicite o cadastro via e-mail
   apipix.suporte@cielo.com.br" (<https://docs.cielo.com.br/pix-can-cbk/docs/primeiros-passos>).
3. Go through a **homologation** step with Cielo support ("Suporte na execução de testes e validações juntamente com apontamento de correções e
   melhorias") — a manual gate (<https://docs.cielo.com.br/pix-can-cbk/docs/primeiros-passos>).
4. Generate mTLS CSR and wait for Cielo to sign it by e-mail; production credentials are then created self-service in the site (secret must be
   copied within 3 minutes) (<https://docs.cielo.com.br/pix-can-cbk/reference/geracao-de-certificado-mtls>,
   <https://docs.cielo.com.br/pix-can-cbk/reference/credenciais-e-autenticacao>).

No published SLA or median time to production credentials was found. There is no published minimum contract for the API itself, but a Cielo
merchant relationship and Pix activation are prerequisites. The e-commerce API is lighter: MerchantId + MerchantKey from the Cielo site, no
mTLS, no homologation described (<https://docs.cielo.com.br/ecommerce-cielo/reference/gerenciamento-de-credenciais>).

---

## 8. What DREX would need for Cielo

### 8.1 Best available path today

**Company account (PJ merchant with Pix enabled at Cielo):**

1. **Received Pix, real time:** the existing `bcb_pix_webhook` connector, pointing the per-key webhook at
   `<DREX_PUBLIC_URL>/v1/hooks/<ingest_token>`; the envelope and path already match. Add the `detalhesPagador` enrichment from the poller
   because the callback does not carry it.
2. **Received Pix, backfill/poll:** a puller on `GET /pix` (OAuth + mTLS), mapping `endToEndId`, `valor`, `horario`, `txid`, `infoPagador`,
   `devolucoes[]`, and `detalhesPagador` → counterparty. This is the only Cielo source that gives payer name + document + bank in JSON.
3. **E-commerce checkout:** the Post de Notificação → `GET /1/sales/{PaymentId}` path, when the merchant's order database holds `PaymentId`s;
   `Payment.EndToEndId` is the payment id.
4. **Bulk/settlement:** Split Extrato Eletrônico for daily files with the `EndToEnd` column, if the merchant is a Split client.

**Personal account:** **not possible at Cielo.** Cielo has no PF Pix account, no PF API Pix, and CPF is not an accepted key type in the Conta
Pix terms. A personal Pix history at Cielo cannot exist; the personal path for DREX remains receipts/Open Finance at the person's actual bank.

### 8.2 Concrete work items

| # | Work item | Why | Where |
|---|---|---|---|
| 1 | Keep `POST /v1/hooks/{ingest_token}/pix` as is; verify it accepts `devolucoes` as **object or array** | Cielo's own example writes a single object | §2.5 |
| 2 | Accept (and ignore) a possible `pagador` object in the callback; if present, map `nomePagador`/`documentoPagador`/`bancoPagador` or `pagador.{nome,cpf,cnpj}` to `counterparty` | Cielo's schema declares `pagador` required but does not define it; examples omit it | §2.5 |
| 3 | Do not reject callbacks whose `txid` is shorter than 26 chars | Cielo's `TxId` is `{26,35}`, BCB's `Pix.txid` is `{1,35}`; static-QR txs can be short | §2.5 |
| 4 | Write a `GET /pix` puller: OAuth `POST /oauth/access-token` (Basic), `inicio`/`fim` with overlap, `paginacao.itensPorPagina<=1000`, follow `quantidadeDePaginas`; map to `POST /v1/ingest/pix` (`direction:"in"`) and refunds from `devolucoes[].status=="DEVOLVIDO"` keyed by `rtrId` | The webhook only fires for Pix with `txid`; no full inflow without a poller | §2.3, §2.4 |
| 5 | In the poller, map `detalhesPagador.nomePagador`→`counterparty.name`, `.documentoPagador`→`counterparty.document`, `.bancoPagador`→lookup `counterparty.ispb` by bank name (payload has no ISPB) | Cielo's extra field is the only structured payer identity | §2.5 |
| 6 | Register the webhook per Pix key (`PUT /webhook/{chave}`); obtain the key list from the Cielo site (no API lists keys; Cielo uses random/EVP keys for `cob`) | Registration is per key and replaces any existing webhook | §2.4 |
| 7 | Terminate mTLS for the callback at the reverse proxy; if Cielo's callback cert is not published, keep the path secret as the second factor and log the presented cert | Cielo says the callback is mTLS-protected but publishes no CA bundle | §2.4 |
| 8 | Receipt parser: recognize label **`ID Pix`** as the e2e and **`Identificador (TxID)`** as `txid`; accept the "Detalhes da transação" layout (Cielo logo, "PIX RECEBIDO", footer CNPJ 01.027.058/0001-91) | The e2e label is neither "ID da transação" nor "EndToEndId" | §5.2 |
| 9 | Optional e-commerce connector: subscribe to Post de Notificação (custom headers, `PaymentId`), then `GET /1/sales/{PaymentId}` and read `Payment.EndToEndId` | Gives E2E for online Pix sales, but only with ids you already hold | §3.3 |
| 10 | Optional Split Extrato Eletrônico puller: `GET https://split.braspag.com.br/schedule-api/v2/electronic-statement?DocumentNumber=…&Date=…&ReconciliationType=Forecast` with Bearer; parse Registro 2 pos. 34 `EndToEnd` and Registro 6 transfers; dedupe against webhook rows | Bulk history/backfill for Split clients; D-1 files | §3.2, §4.3 |
| 11 | Account for scope opacity: ask Cielo support which OAuth scopes the Client ID carries; if `GET /pix` returns `403 AcessoNegado`, the feature is outside the contract | No scopes published | §2.2 |
| 12 | If Open Finance is used instead: contract Pluggy (Business) or Klavi (LEGAL), consent at Cielo, map the Accounts 2.5.1 transactions as unconfirmed entries (no E2E) | Second source for counterparty/backfill; never the E2E key | §6.2 |

### 8.3 What would still be missing after all of the above

- Outgoing Pix with `endToEndId`: no source at Cielo. Only receipts from the app, or the person's other bank.
- Full account statement (balance + all Pix movements) as an API: no.
- Payer identity in the **webhook**: no (only in `GET /pix`/`cob` via `detalhesPagador`).
- Documented webhook retry policy, CA bundle and OAuth scopes: no.
- API retention window: no.

---

## Unverified

1. **Retention / maximum window of `GET /pix`.** Cielo publishes neither. The 90-day figure in the FAQ refers to the site's Pix tab.
   Test with a real credential before relying on deep backfill.
2. **Whether Cielo really enforces mTLS on the webhook callback**, and which CA signs the callback client certificate. The OpenAPI text says it
   is mTLS-protected; the security page only "recommends" reusing the API Pix certificates. No CA bundle URL, IP range or header token is
   published.
3. **Whether the callback ever contains `pagador`.** The schema lists it as required but defines no property, and both published examples omit
   it. Could not observe a live callback.
4. **Whether the downloaded "comprovante" (from "Baixar comprovante") is a text-layer PDF, an image or plain text**, and the exact label used on
   the printed terminal receipt. Only the back-office "Detalhes da transação" PNG is published.
5. **OAuth scope names per credential.** Cielo documents that scopes exist but publishes no list; the Swagger has no scope definitions.
6. **Whether MEI is accepted** as "PJ": the docs say PJ of any size and the terms accept CNPJ keys, but MEI is not named; the Split docs mention
   MEI only as a titularity exception.
7. **Time to production credentials / homologation duration**, and whether a paid Cielo plan is required beyond Pix being enabled.
8. **Split Extrato Eletrônico applicability to a non-Split merchant**, and whether its `EndToEnd` field is populated for every Pix product
   (only the layout is documented; no sample file was available).
9. **Whether "Cielo S.A." and "CIELO IP S.A." are the same legal entity or a renamed/subsidiary entity.** BCB's Pix list and the Open Finance
   directory use `CIELO IP S.A.` / `CIELO S.A.` with the same `01027058` / `01027058000191`; Receita (via BrasilAPI) reports
   `CIELO S.A - INSTITUICAO DE PAGAMENTO`. Same CNPJ, so operationally the same participant; the corporate-name discrepancy is not explained by
   any source read.
10. **Whether Cielo's Conta Pix `GET /pix` reflects `devolucoes` for refunds the merchant initiated from the app**, and whether `horario` is
    settlement or submission time (the schema says "Horário em que o Pix foi processado no PSP").
11. **Aggregator coverage can change**: Pluggy/Klavi/PlugBank lists were read on 2026-12-08; Belvo/Celcoin/Lina/Openi absence was checked
    against their public lists only, not their authenticated connector APIs.

## Source index (primary)

- Cielo API Pix docs: <https://docs.cielo.com.br/pix-can-cbk/> (index <https://docs.cielo.com.br/llms.txt>)
- Cielo Pix API Swagger (official download): <https://github.com/DeveloperCielo/TapOnPhone/raw/main/api-pix-cielo-swagger.zip>
- Cielo E-commerce docs: <https://docs.cielo.com.br/ecommerce-cielo/>
- Cielo Split docs (Extrato Eletrônico): <https://docs.cielo.com.br/split/>
- Cielo Pix account terms: <https://www.cielo.com.br/pix/termo-de-uso/> and
  <https://www.cielo.com.br/docs/contrato-de-credenciamento/pix-account-terms-and-conditions-of-use-20250131.pdf>
- Cielo prices: <https://www.cielo.com.br/planos/>; Pix product page: <https://www.cielo.com.br/pix/>
- BCB active Pix participants: <https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix_pdf/lista-participantes-instituicoes-em-adesao-pix-20261207.pdf>
- BCB API Pix spec 2.10.0: <https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml>
- Open Finance directory: <https://data.directory.openbankingbrasil.org.br/participants>
- Open Finance participants page: <https://openfinancebrasil.org.br/quem-participa/>
- Pluggy coverage: <https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage>
- Klavi institutions: <https://docs.klavi.ai/connect/participant-institutions>
- Openi Cielo integration: <https://openi.com.br/integracoes/cielo>
