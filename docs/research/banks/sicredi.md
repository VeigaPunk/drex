# Sicredi — DREX compatibility reconnaissance

- Date: 2026-12-07
- Scope: one institution (Sicredi), eight questions from the wave brief.
- Method: official Sicredi developer portal (HTML and `.md` twins), Sicredi's technical guide v2.1 (PDF, 15/05/2026), the API Pix OpenAPI 2.9.0 copy served by Sicredi, the Banco Central API Pix 2.10.0
  OpenAPI and Manual de Padrões, the BCB Pix participant list, the Open Finance Brasil directory,
  and the institution lists of four aggregators. Receipt findings were verified by downloading
  public PDFs and running `pdftotext -layout` / `pdffonts`.
- Read-only on the DREX repository. Machine-readable summary: `sicredi.json`.

---

## 1. Identity

### 1.1 Brand, bank and cooperatives

Sicredi is a cooperative financial system, not a single bank. Three layers matter for identity:

| Layer | Official name | Identifier | Source |
|---|---|---|---|
| Central bank / SPI participant | **BANCO COOPERATIVO SICREDI S.A.** | ISPB **01181521**; CNPJ **01.181.521/0001-55** | `server/data/participants.json`; contract preamble at <https://www.sicredi.com.br/media/produtos/filer_public/2026/10/27/contrato_api_pix-a53ac.pdf> |
| Account-holding cooperatives | 95 rows whose official name contains `SICREDI`, each its own Pix participant | each has its own ISPB | `server/data/participants.json`; BCB list <https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix_pdf/lista-participantes-instituicoes-em-adesao-pix-20261207.pdf> |
| Open Finance organisation | **CONFEDERACAO DAS COOPERATIVAS DO SICREDI - CONFEDERACAO SICREDI** | CNPJ 03.795.072/0001-60 (site footer); Open Finance `OrganisationId` `0da3f6e5-a748-55d1-b39f-1653df146729` | <https://www.sicredi.com.br/site/quem-somos/>; <https://data.directory.openbankingbrasil.org.br/participants> |

`server/data/participants.json` has **96** rows whose `name` contains `SICREDI`: the central bank
plus **95 cooperatives**. All 96 ISPBs are in `sicredi.json`'s `ispb` array. Examples:

| ISPB | Official name | Evidence it is the account's institution |
|---|---|---|
| `26408161` | COOP SICREDI CENTRO-SUL MS/BA | GERPED receipt `E26408161202510022103xxxxxxxxxxx` |
| `81466286` | COOP SICREDI CAMPOS GERAIS E GRANDE CURITIBA PR/SP | public PDF receipt `E81466286202508191403xxxxxxxxxxx` |
| `89990501` | COOP SICREDI IBIRAIARAS RS/MG | public PDF receipt `E89990501202309131140xxxxxxxxxxx` |

The nuance that matters for DREX: in the samples, a Sicredi receipt prints
`Instituição do pagador: BANCO COOPERATIVO SICREDI S.A.`, but the `endToEndId` agent segment is the
**cooperative's** ISPB, not `01181521`. In the GERPED sample, `E26408161…` is
`COOP SICREDI CENTRO-SUL MS/BA`, while the institution line says
`BANCO COOPERATIVO SICREDI S.A.` ([receipt text](https://github.com/ericoneto1405/GERPED-PLUS/blob/main/data/comprovantes_dataset.jsonl)).
Do not derive the account's ISPB from the receipt's institution line, and do not force all Sicredi
accounts to `01181521`.

Counter-example in the same direction: the PF receipt at
third-party upload (URL withheld) carries
`E33022690202511251428xxxxxxxxxxx`, whose agent segment `33022690` is **not** in the BCB Pix
participant list nor in `participants.json`, while the receipt's own lines say
`Instituição do pagador: BANCO COOPERATIVO SICREDI S.A.` and `Instituição do destinatário: COOP
SICREDI UNIÃO MS/TO`. The sample came through a third-party text extraction, so the digits may be
misread; either way it shows that the agent segment cannot be used as the account's ISPB (§9).

### 1.2 Segments

Sicredi serves **personal and company** accounts, plus agribusiness. The institutional page says it
offers products "para você, para a sua empresa e para o seu agronegócio", and the site has separate
`Pessoa Física` / `Pessoa Jurídica` entries (<https://www.sicredi.com.br/site/quem-somos/>).
The PF path is independently confirmed by a real PF receipt with `CPF do pagador: ***.000.000-**`
(§5). The company path is confirmed by the PJ-only API Pix product and the PJ receipts.

MEI is a company segment (`Pix PJ` appears in the site menu), but Sicredi's API pages never say
"MEI" explicitly; treat MEI eligibility as unverified (§9).

---

## 2. Banco Central API Pix (receiving side)

### 2.1 Offering and who can use it

**Offered: yes. Who: company (PJ) only.** Three independent statements:

- The quick start says the API "permite que **associados PJ** automatizem o recebimento"
  (<https://developers.sicredi.com.br/public/docs/getting-started-pix>; the `.md` twin is
  <https://developers.sicredi.com.br/public/docs/getting-started-pix.md>).
- The v2.1 technical guide (15/05/2026) opens its audience section with "**Associados PJ** que buscam
  realizar integração da API Pix junto ao Sicredi"
  (<https://www.sicredi.com.br/media/produtos/filer_public/2026/09/01/guia_tecnico_integracao_apipix_sicredi_v21_1.pdf>, p. 3).
- The public product page is under `Pix PJ` and says the offer is for "sua empresa", "pessoa
  jurídica", and "independente do porte da sua empresa"
  (<https://www.sicredi.com.br/site/pixpj/api-pix/>).

No personal-account API Pix is documented. A CPF holder's best path is therefore Open Finance +
receipts (§6, §8). A company can integrate in-house (CSR path) or through one of Sicredi's
homologated providers; the provider path does not require a CSR in the developer portal and generates
the credential in internet banking (same quick start; provider list
<https://www.sicredi.com.br/media/produtos/filer_public/2026/01/13/provedores_parceiros.pdf>).

### 2.2 Access journey (as published)

The individual-integration path is a manual, cooperative-led onboarding
(<https://developers.sicredi.com.br/public/docs/getting-started-pix>):

1. Adhesion to the API Pix with the cooperative, signing a term. The cooperative sends an
   **ID de Adesão** by e-mail.
2. Create an account in the developer portal (<https://sicredi.sensedia-devportal.com/pt/>) with the
   e-mail used in the adhesion.
3. Open a ticket **"Acesso à API Pix"** with the ID de Adesão.
4. Sicredi analyses and releases the "APIs de Recebimento" catalogue.
5. Register a **CSR** in *Certificados e Credenciais*. Sicredi's information security validates it.
6. Download the signed certificate, the private key (`APLICACAO.KEY`) and the **full Sicredi chain**.
7. Generate **Client ID / Client Secret** over the validated certificate.

Homologation credentials are not generated by the normal portal flow. They are requested via a
ticket (`Suporte Técnico API Pix`, reason `Cadastro Ambiente Homologação API PIX`, with the CNPJ) or
generated in internet banking (`Outros Serviços > Acesso à API Pix > Gerar Credenciais`, environment
`Homologação`). The homologation host is **not public**; Sicredi supplies it on release, with the same
route pattern as production (same quick start).

### 2.3 Authentication, scopes, certificate, token

| Item | Value | Source |
|---|---|---|
| Transport | **mTLS** on every call, plus OAuth2 | quick start; guide §9 |
| Token | `POST https://api-pix.sicredi.com.br/oauth/token`, `grant_type=client_credentials`, `Authorization: Basic base64(client_id:client_secret)` | quick start |
| Token lifetime | **300 s** by default; read `expires_in` and reuse | guide p. 19; quick start |
| Production base | `https://api-pix.sicredi.com.br/api/v2` | quick start |
| Certificate | Sicredi-issued certificate from a CSR, plus the private key and the **full Sicredi chain**; no ICP-Brasil e-CNPJ requirement is documented | guide §9; quick start |
| Common certificate error | HTTP 403 when the certificate/key do not match, when DER is used without converting to PEM, or when the thumbprint does not match | quick start |
| Scope set | `cob.write/read`, `cobv.write/read`, `lotecobv.write/read`, `cobr.write/read`, `rec.write/read`, `solicrec.write/read`, **`pix.read`** (and `pix.write` in the OpenAPI scheme), `webhook.write/read` | quick start; OpenAPI in <https://developers.sicredi.com.br/public/reference/put_webhook-chave> |
| Scope failure | A scope not enabled for the credential returns **400** | quick start |

Certificate requirement detail from the guide: the client presents `.CER` + `APLICACAO.KEY` + the
full chain; the chain is downloaded from the portal; an expired certificate stops mTLS. There is no
documented IP allowlist for API calls. The Multipag/Extrato host `mtls-api-parceiro.sicredi.com.br` fails at TLS without a client
certificate (`tlsv13 alert certificate required`), and the API Pix host returns 403 without
mTLS/token; both are consistent with the documented mTLS.

Domain quirk: the current quick start and the token examples use **`api-pix.sicredi.com.br`**
(verified to resolve; unauthenticated requests return 403). The v2.1 guide has two examples with
the non-resolving `api-pix-sicredi.com.br` (pp. 21 and 23); those are typos. Use
`api-pix.sicredi.com.br`.

Version quirk: the quick start documents `/api/v2/cob`, while the v2.1 guide's examples use
`/api/v3/cob` (pp. 19 and 23). For DREX's receive path, both the quick start and the guide use
`/api/v2/pix`, so the poller is unaffected.

### 2.4 Received-Pix list endpoint (`GET /pix`)

**Yes, there is a list endpoint.** `GET https://api-pix.sicredi.com.br/api/v2/pix` with scope
`pix.read` (<https://developers.sicredi.com.br/public/reference/get_pix>; quick start step 6;
guide §11.1).

Query parameters (as documented by Sicredi's OpenAPI 2.9.0 copy):

| Parameter | Required | Meaning |
|---|---|---|
| `inicio` | yes | RFC 3339 start of the creation-time filter |
| `fim` | yes | RFC 3339 end of the creation-time filter |
| `cpf` **or** `cnpj` | no | payer document; the two cannot be sent together |
| `txid` | no | filter by the charge's `txid` (present in the OpenAPI, not in the prose list) |
| `txIdPresente` | no | only Pix that have a `txid` |
| `devolucaoPresente` | no | only Pix that have a refund |
| `paginacao.paginaAtual` | no | page number, minimum 0 |
| `paginacao.itensPorPagina` | no | page size, minimum 1; example uses 100 |

Response envelope: `{"pix": [ ... ], "paginacao": {"paginaAtual", "itensPorPagina",
"quantidadeDePaginas", "quantidadeTotalDeItens"}}`. Each `pix` item is the standard BCB `Pix`:
`endToEndId`, `txid`, `valor`, `horario`, `chave`, `infoPagador`, `devolucoes[]`
(<https://developers.sicredi.com.br/public/reference/get_pix>).

**Maximum window: unknown.** Sicredi does not publish a maximum. The guide only says "evite
períodos muito extensos" and recommends **daily** queries for performance
(guide §11.3, p. 24). Do not assume 24 h is a hard limit; do not assume a year is allowed either.

**Retention: unknown.** No Sicredi document states how far back `GET /pix` can read. The guide
recommends storing webhook notifications because they are the online confirmation
(guide §11.3), which implies the API is not a permanent archive. Treat retention as unverified.

**Individual lookup:** `GET /api/v2/pix/{e2eid}` with scope `pix.read`
(<https://developers.sicredi.com.br/public/reference/get_pix-e2eid>).

**Refunds:** `PUT /api/v2/pix/{e2eid}/devolucao/{id}`; Sicredi repeats the BCB 90-day limit
(quick start; guide §11.2). A refund's `rtrId` (prefix `D`) and the original `E…` are both in the
`devolucoes` object.

### 2.5 Webhook registration, authentication, retries

**Registration.** `PUT /api/v2/webhook/{chave}` with body
`{"webhookUrl": "https://your-host/base"}` and scope `webhook.write`; `GET` and `DELETE` manage the
same resource; `GET /webhook` lists them
(<https://developers.sicredi.com.br/public/reference/put_webhook-chave>;
<https://developers.sicredi.com.br/public/reference/get_webhook>). The key must be the Pix key used
by the charges.

**Callback path.** The OpenAPI callback is `{$request.body#/webhookUrl}/pix`
(<https://developers.sicredi.com.br/public/reference/put_webhook-chave>). In practice: register
`https://drex.example/v1/hooks/<token>` and Sicredi posts to
`https://drex.example/v1/hooks/<token>/pix`. Do not register the final `/pix` path yourself unless
you also strip it in the router.

**Callback body.** Standard BCB envelope:
`{"pix": [{ "endToEndId", "txid"?, "valor", "horario", "chave"?, "infoPagador"?, "devolucoes"?: [...] }]}`
(OpenAPI `WebhookPixBody`, <https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml>;
Sicredi's copy in <https://developers.sicredi.com.br/public/reference/put_webhook-chave>).
The callback fires for Pix associated with a `txid`, and for refunds reaching `DEVOLVIDO` or
`NAO_REALIZADO`. **Pix without a `txid` does not trigger the webhook**; those are only visible via
`GET /pix` (Sicredi's `PUT /webhook/{chave}` description: "Somente Pix associados a um txid serão
notificados"; BCB Manual de Padrões §6.5.4,
<https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf>).

**Authentication: mTLS.** The BCB Manual says webhook notifications "trafegarão utilizando um canal
mTLS" and recommends the same certificates as the API Pix (§3.1 item 9 of the 2.10.0 Manual).
Sicredi's guide makes the receiver-side requirements concrete:

- TLS on **port 443**, with a certificate signed by a **public CA** (examples: Digicert, Entrust,
  GlobalSign); CN should equal the domain; the URL must be `https://`.
- Install Sicredi's **full certificate chain** as trusted; it is downloaded from the developer
  portal.
- Optionally validate Sicredi's webhook client certificate **`webhook-sicredi.CER`**, also available
  in the portal; the guide calls this an extra security layer.

(Guide §10 "Autenticação TLS", p. 20,
<https://www.sicredi.com.br/media/produtos/filer_public/2026/09/01/guia_tecnico_integracao_apipix_sicredi_v21_1.pdf>.)

**Not documented:** an IP allowlist, a static header token, or an HMAC for the API Pix callback.
The guide's receiver checklist contains none of those; unlike Multipag, API Pix has no
`authorizationCallback`. Validation is mTLS plus, optionally, the `webhook-sicredi.CER` client
certificate. `webhook_auth` in the JSON is therefore `mtls`.

**Retry behaviour: unknown.** Neither Sicredi's guide nor the BCB OpenAPI documents a retry count,
backoff, or timeout. The BCB OpenAPI says the callback SLA is defined by each receiving PSP and that
the callback should be an online notice; the only documented response is HTTP 200
(<https://developers.sicredi.com.br/public/reference/put_webhook-chave>). Plan for at-least-once
delivery and idempotency on `endToEndId`, but do not claim a retry schedule.

### 2.6 Documented payload deviations / quirks

1. **Callback path suffix `/pix`** (see above). This is part of the BCB OpenAPI, not a Sicredi
   invention, but it is the most common integration mistake.
2. **Optional extra payer fields.** A cooperative can enable "conciliação avançada" so that
   `GET /pix` and the webhook return extra payer data beyond the BCB schema: **name, document and
   bank-account information**. The exact JSON field names are **not published** (the guide shows
   only a screenshot). DREX must preserve unknown fields and not reject the item
   (guide §11.1, p. 22; quick start "Conciliação avançada").
3. **`devolucoes` shape inconsistency.** The `Pix` schema says `devolucoes` is an **array**, but the
   published callback example shows a **single object**. Accept both in the parser
   (<https://developers.sicredi.com.br/public/reference/put_webhook-chave>).
4. **`infoPagador` is free text**, not the payer's name/document; the structured payer identity only
   appears with the cooperative-enabled extra fields. Do not map `infoPagador` to
   `counterparty.name`.
5. **Only `txid`-associated Pix are notified.** For a company receiving by key without a charge,
   the webhook is silent; the poller is mandatory for completeness.

---

## 3. Pix sent by the account holder

### 3.1 The API

**Offered: yes, through Multipag.** Multipag is Sicredi's payments API (boleto, tributos, Pix). The
Pix endpoints are:

| Method | Endpoint | Purpose | Scope |
|---|---|---|---|
| POST | `/v1/pagamentos/pix/chave` | create a Pix by key | `multipag.pix.pagar` |
| POST | `/v1/pagamentos/pix/dados-bancarios` | create a Pix by bank data | `multipag.pix.pagar` |
| PATCH | `/v1/pagamentos/pix/cancelamentos` | cancel a scheduled Pix | `multipag.pix.pagar` |
| **GET** | **`/v1/pagamentos/pix/{idTransacao}`** | **look up a Pix** | **`multipag.pix.consultar`** |
| GET | `/v1/pagamentos/pix/{idTransacao}/comprovantes` | receipt PDF, status `SUCESSO` only | `multipag.pix.consultar` |

Source: <https://developers.sicredi.com.br/public/docs/guia-de-pagamentos-pix>;
<https://developers.sicredi.com.br/public/docs/getting-started-multipag>.

The lookup response includes `endToEnd` and `nomeInstituicaoDestino`
(<https://developers.sicredi.com.br/public/reference/get_v1-pagamentos-pix-idtransacao>). Exact
fields:

`idPagamentoPix`, `agenciaBeneficiario`, `ispbBeneficiario`, `nomeInstituicaoDestino`,
`contaBeneficiario`, `tipoContaBeneficiario`, `nomeBeneficiario`, `documentoBeneficiario`,
`mensagemPix`, `dataPagamento`, `identificadorPagamentoAssociado`, `valorPagamento`,
`idTransacao`, `chavePix`, `status`, **`endToEnd`**.

### 3.2 Can it list historical outgoing Pix?

**No.** The endpoint table has no list route: only create, cancel, get by `idTransacao`, and get the
receipt. The company must already hold the `idTransacao` it generated (or received from its ERP) to
look up the Pix. There is no date-range/filter list endpoint for outgoing Pix, so DREX cannot
enumerate a company's sent-Pix history from Multipag alone.

`idTransacao` is the key the client sends on creation (`idTransacao` in the create body, max 100
chars). It is not the `endToEnd`; the `endToEnd` only comes back on the lookup/webhook.

### 3.3 Webhook

Multipag has a status webhook, configured per associate (not per transaction):

- `PATCH https://mtls-api-parceiro.sicredi.com.br/multipag-cadastro/v1/associado/webhook`
  with `{"urlCallback": "https://...", "authorizationCallback": "SEU_TOKEN"}`; both fields are
  mandatory, and an empty string clears a value.
- The callback is `POST` to `urlCallback` with the configured **`authorizationCallback` in the
  `Authorization` header**; the guide explicitly says to validate it to prove the message came from
  Sicredi (<https://developers.sicredi.com.br/public/docs/webhook>).
- The body is "o mesmo contrato dos endpoints de consulta" — i.e. the same single-object
  `PixResponse` above, not a `{"pix":[...]}` envelope. Therefore the callback can carry
  `endToEnd` and `status`.
- Statuses: `RECEBIDO`, `AGENDADO`, `SUCESSO`, `CANCELADO`, `ERRO`. The receipt exists only for
  `SUCESSO`.
- Webhook maintenance exists **only in production**; there is no sandbox for the maintenance
  endpoints (`/multipag-cadastro`), although the payment sandbox is public.

### 3.4 Who can use it, and the timestamp gap

**Who: company.** Multipag onboarding requires a signed term by the **Usuário Master**, a business
analysis by the cooperative, and the portal ticket must carry the **CNPJ do associado**
(<https://developers.sicredi.com.br/public/docs/getting-started-multipag>, steps 3 and 6). The API
body field `documento` is described as "CPF/CNPJ do associado", but the commercial onboarding is
CNPJ-based; no PF Multipag product is documented. Treat PF availability as unverified.

**Timestamp gap.** The lookup/webhook object has `dataPagamento` (`format: date`, e.g.
`2026-08-14`) but **no time-of-day field**. For DREX's `occurred_at`, the adapter must either use the
webhook arrival time, the receipt PDF's date/time, or a documented approximation (e.g. the payment
date at a fixed time). Do not fabricate a precise time from `dataPagamento`.

**`endToEnd` on create?** Sicredi's own OpenAPI has an editorial note on the `endToEnd` property:
"ATENCAO (confirmar com Sicredi): nos exemplos do guia o endToEnd aparece nas respostas de CONSULTA
(GET). Validar se ele já é retornado na resposta de CRIAÇÃO (POST)…". The GET response and the
webhook contract contain it; whether POST already returns it is unverified
(<https://developers.sicredi.com.br/public/reference/get_v1-pagamentos-pix-idtransacao>).

**Auth for Multipag:** OAuth2 `client_credentials` over mTLS at
`https://mtls-api-parceiro.sicredi.com.br/thirdparty/auth/token`, token **60 min**, scopes
`multipag.pix.pagar` / `multipag.pix.consultar`; headers `x-conta`, `x-cooperativa`,
`x-documento` on the Pix endpoints. Sandbox:
`https://mtls-api-parceiro.sicredi.com.br/sb/multipag-pagamento-sandbox`, with a **published static**
`multipag-sandbox-client` / secret in the quick start. The same certificate can be reused from API
Pix (<https://developers.sicredi.com.br/public/docs/getting-started-multipag>).

---

## 4. Statement (extrato) API

### 4.1 Offering

**Offered: yes.** `GET https://mtls-api-parceiro.sicredi.com.br/contacorrente/v1/extratos` with
query `dataInicio` (yyyy-mm-dd, required), `dataFim` (required), `page`, `size`; scope
`contacorrente.extratos.consultar`; OAuth2 `client_credentials` over mTLS, token 60 min
(<https://developers.sicredi.com.br/public/docs/getting-started-current-account>;
<https://developers.sicredi.com.br/public/reference/consultarextrato>).

Sandbox: `https://mtls-api-parceiro.sicredi.com.br/sb/contacorrente/v1/extratos`, static data.
Production credentials are released only after sandbox tests; the same certificate/credentials as
Multipag can be reused by adding the scope.

### 4.2 Fields

Response:
`saldoAnterior`, `dtlMovimentos[]`, `quantidade`, `totalElements`, `totalPages`, `pageNumber`,
`pageSize`. Each movement:

`data` (date), `descricao`, `complemento` (nullable), `documento` (nullable),
`valor` (number; negative = debit), `saldo`, `codigoLancamento`, `idMovimento`.

**No `endToEndId`.** **No structured counterparty** (no `nomePagador`, `cpfCnpjPagador`, `ispb`);
`descricao`/`complemento` are free text, and `documento` is only "documento associado ao lançamento"
— its content for Pix rows is not documented. Do not mint an id from this API.

### 4.3 Who and history depth

**Who: both.** The onboarding step says to send "cooperativa, conta corrente, **CPF ou CNPJ**", and
the credential is tied to the account consulted
(<https://developers.sicredi.com.br/public/docs/getting-started-current-account>). Unlike API Pix,
this is not a PJ-only page.

**History depth: unknown.** No maximum window is published; `dataInicio`/`dataFim` are required and
the API paginates. Legacy-core accounts may show movements at **D-1** (same page). Treat the
available depth as unverified.

---

## 5. Receipts

### 5.1 Form and text layer

The Sicredi app receipt is a **PDF with a real text layer**. This corrects the earlier note in
`docs/research/receipt-layouts.md`, which graded the sample as OCR because the dataset had run OCR,
not because the PDF lacked text.

Verification (2026-12-07): two public Sicredi PDFs were downloaded and read with
`pdftotext -layout`; both yielded the labels and the full `endToEndId` without OCR. `pdffonts` shows
embedded Helvetica/Arial subsets. Two further samples were read through a text-extraction proxy;
they use the same layout and are listed below for the PF variant.

- third-party upload (URL withheld)
  → `ID da transação: E81466286202508191403xxxxxxxxxxx`,
  `Autenticação Eletrônica: E814.6628.6202.5081.9140.3xxx.xxxx.xxxx`; second sample
  `E89990501202309131140xxxxxxxxxxx` / `E899.9050.1202.3091.3114.0xxx.xxxx.xxxx`.
- third-party upload (URL withheld)
  → `E89990501202309131140xxxxxxxxxxx` and the dotted form above.
- GERPED dataset (OCR'd, but the same layout):
  <https://github.com/ericoneto1405/GERPED-PLUS/blob/main/data/comprovantes_dataset.jsonl>
  → `sicredi_1759439052.pdf`, `E26408161202510022103xxxxxxxxxxx`.
- PF sample (text extracted through a reader proxy):
  third-party upload (URL withheld)
  → `ID da transação: E81466286202606161342xxxxxxxxxxx`,
  `Autenticação Eletrônica: E814.6628.6202.6061.6134.2xxx.xxxx.xxxx`,
  `CPF do pagador: ***.000.000-**`, `Instituição do destinatário: SICREDI CAMPOS GERAIS E GRANDE
  CURITIBA PR/SP`, `Instituição do pagador: BANCO COOPERATIVO SICREDI S.A.`.
  This is a Sicredi-to-Sicredi Pix: the `Instituição do destinatário` line names the cooperative,
  while the payer line names the central bank, and the E2E agent `81466286` is that cooperative's
  ISPB. It is the clearest demonstration that the printed institution line and the E2E prefix are
  different layers.

So `receipt.share_formats` is **`["pdf_text"]`**. No image or plain-text receipt format is
documented.

### 5.2 Labels and traps

| What | Printed form | Notes |
|---|---|---|
| E2E | **`ID da transação:`** | label and value on one line in the text layer |
| Same E2E, dotted | `Autenticação Eletrônica:` | e.g. `E814.6628.6202.5081.9140.3xxx.xxxx.xxxx`; **not** a separate hash |
| Control number | `Número de Controle:` | 11 digits; **not** an E2E |
| `txid` (Pix Cobrança variant) | `Identificador:` | e.g. `e8f78fdf8b594b6ab06f7aa4638fada8` |
| Amount | `Valor:` or `Valor original:` | `R$ 8.600,00`; Pix Cobrança also has `Vencimento` |
| Date/time | `Realizado em:` / `Emitido em:` | `02/10/2025 - 18:04:03` |
| Payer (PF) | `Nome do pagador`, `CPF do pagador` | masked, e.g. `***.000.000-**` |
| Payer (PJ) | `Nome do pagador`, `CNPJ do pagador` | the GERPED company sample prints the CNPJ in full |
| Payee | `Nome do destinatário`, `CNPJ do destinatário` / `CPF do destinatário`, `Instituição do destinatário`, `Agência e conta do destinatário` | |
| Cooperative/account | `Solicitante`, `Cooperativa e conta origem` | `0000/00000-0` |
| Pix Cobrança extras | `Dados gerais`, `Nome do devedor`, `CNPJ do devedor`, `Valor original`, `Vencimento` | separate layout variant |

The label `ID da transação:` is the primary key to parse. `Autenticação Eletrônica:` is the same 32
characters split by dots: as a fallback, remove dots and compare; never treat it as a second id.
`Número de Controle:` is 11 digits and can look like a short numeric code; never use it as the E2E.
`Identificador:` is the `txid`, not the E2E.

### 5.3 App vs internet banking and e-mail

The public samples' footer says **"A transação acima foi realizada no nosso Aplicativo Sicredi"**,
so the app layout is confirmed. No internet-banking-specific Sicredi receipt sample was found; IB
may use the same layout, but that is **unverified**. No official page documents automatic e-mail
delivery of Pix receipts; the user can share/save the PDF, and the OS share sheet may offer e-mail,
but the institution's automatic e-mail behaviour is **unknown**. `receipt.emails_receipt` is
therefore `unknown`.

A PF sample is published on Scribd:
third-party upload (URL withheld) (text extraction via the reader proxy;
the underlying artifact is a Sicredi PDF and shows `CPF do pagador: ***.000.000-**`).

---

## 6. Open Finance

### 6.1 Sicredi is a data transmitter

**Yes.** The Open Finance Brasil directory lists the organisation
**CONFEDERACAO DAS COOPERATIVAS DO SICREDI - CONFEDERACAO SICREDI** (`OrganisationId`
`0da3f6e5-a748-55d1-b39f-1653df146729`, status `Active`) with authorisation servers whose
`ApiResources` include:

`accounts`, `consents`, `customers-personal`, `customers-business`, `credit-cards-accounts`,
`loans`, `financings`, `funds`, `variable-incomes`, `payments-pix`, `payments-pix-recurring-payments`,
`payments-consents`, `payments-recurring-consents`, `payments-recurring-consents-automatic`,
`enrollments`, and the corresponding Open Data families.

Source: <https://data.directory.openbankingbrasil.org.br/participants> (queried 2026-12-07).
`accounts` + `consents` establish the transmitter role for account data; `payments-pix` also exposes
Sicredi's payment-initiation API family in the directory. The same organisation appears on the official
participants page (<https://openfinancebrasil.org.br/quem-participa/>) and in the official
transactional-data transmitter ranking (<https://dashboard.openfinancebrasil.org.br/transactional-data/ranking/transmitters>).

The Open Finance organisation is the **Confederação**, not the central bank and not each
cooperative. Aggregators present it as one brand, "Sicredi".

### 6.2 Aggregators that list Sicredi

| Aggregator | Evidence | Segments |
|---|---|---|
| **Pluggy** | Open Finance coverage table row for `Sicredi` with segment `Pessoal, Empresarial` and all product columns green: <https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage> | personal + company |
| **Belvo** | Two Open Finance connectors: `ofsicredi_br_retail` and `ofsicredi_br_business`, with `Contas`, `Transações`, `Rendas`, `Proprietários`, `Despesas Recorrentes`, `Insights de Risco`: <https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions> | personal + company |
| **Klavi** | Participant table row: code `748`, name `Sicredi`, `BOTH`: <https://docs.klavi.ai/connect/participant-institutions> | both |
| **Openi** | Dedicated page: "Sicredi tem contas PJ e PF entre as instituições disponíveis para conexão. Saldos e extratos chegam com o consentimento do titular": <https://openi.com.br/integracoes/sicredi> | personal + company |
| **Celcoin** | **unknown**: no explicit Sicredi row found; Celcoin's help article tells customers to consult the official Open Finance participant list: <https://suporte.celcoin.com.br/hc/pt-br/articles/8014476762651-Quais-institui%C3%A7%C3%B5es-participam-do-Open-Finance> | unknown |

Caution: Pluggy also has a **direct** "Sicredi Empresas" connector that asks for CNPJ, username and
password (screen-scraping credentials), separate from its Open Finance connector
(<https://docs.pluggy.ai/pt/docs/developer-tools/tutorials/sicredi>). DREX should prefer the Open
Finance connector; credential scraping is outside the Open Finance perimeter and is not what the
`open_finance` ingest is meant to use.

What Open Finance gives DREX: account and transaction data, but the official Accounts API
transaction resource has **no `endToEndId`** (see the repository's
`docs/research/aggregators.md` and `docs/research/open-finance-accounts-api.md`). Aggregators may
enrich with a reference number, but none of the four above documents a guaranteed E2E. Use Open
Finance for reconciliation and counterparty hints, not as the E2E identity source.

---

## 7. Cost and friction

### 7.1 Published cost

- The API Pix integration itself is **free**: "A integração é gratuita e o recebimento de Pix no
  Sicredi tem baixo custo (consulte valores com a sua cooperativa)"
  (<https://www.sicredi.com.br/site/pixpj/api-pix/>).
- Receiving Pix can be **"baixo custo ou isenção"**, again "consulte sua cooperativa" (same page).
- The contract allows Sicredi to charge **tariffs per transaction**, described in the
  **Tabela de Tarifas** or the product's **Proposta de contratação**
  (clause 3.1, <https://www.sicredi.com.br/media/produtos/filer_public/2026/10/27/contrato_api_pix-a53ac.pdf>).
- **No per-call price, setup fee, minimum volume or published table value** was found. The contract
  says tariffs are in the site/agency/Proposta, but the public page does not publish the numbers.
- Multipag and Extrato: no public price found; commercial terms are with the cooperative.

`cost_notes` in the JSON: integration free; per-Pix receiving tariff varies by cooperative and is
not published; contract permits tariffs.

### 7.2 Friction and time

Manual, cooperative-led, with no published SLA:

1. Commercial adhesion with the cooperative; signed term; **ID de Adesão** by e-mail.
2. Developer portal account with the adhesion e-mail.
3. Ticket "Acesso à API Pix" with the ID; Sicredi analyses and releases the catalogue.
4. CSR registration; **Sicredi information security validates** the CSR.
5. Download certificate + key + chain; generate Client ID/Secret.
6. Sandbox: for API Pix, credentials via a ticket or internet banking, host supplied by Sicredi;
   for Multipag, a public sandbox with static credentials.
7. Production credentials only after the sandbox tests, requested by replying to the welcome e-mail
   (Multipag) or via the portal flow.

A company using a **homologated provider** skips the CSR and the developer-portal certificate path:
the credential is generated in internet banking by selecting the provider (quick start; provider
list PDF). This is the shortest published route, but it delegates the integration to the provider.

No document states how many days production credentials take. Treat "time to production" as
unknown; the only certainty is that it is manual and gated by the cooperative and by CSR analysis.

---

## 8. What DREX would need for this institution

### 8.1 Best available path today

**Personal account (CPF):**

1. **Open Finance** through Pluggy, Belvo, Klavi or Openi: gives account/transaction data with
   consent; use it for the statement and counterparty hints.
2. **PDF receipts** shared by the user (or extracted by a script): the only reliable source of the
   `endToEndId` for a personal account. The PDF has a text layer, so `pdftotext -layout` works.
3. There is **no personal API Pix** and no E2E in the statement API. Do not promise a personal
   "connect your bank and get all Pix automatically" experience for Sicredi.

**Company account (CNPJ):**

1. **API Pix** for inflows: webhook + `GET /api/v2/pix` poller. This is the only official source
   with the received Pix E2E and the full `pix[]` object.
2. **Multipag** for outflows: only Pix sent through Multipag, and only if the company still holds
   the `idTransacao`; lookup returns `endToEnd`. The status webhook carries the same object.
3. **Receipts** for outflows not sent through Multipag, and for any inflow without a `txid` (the
   webhook will not fire).
4. **Open Finance** for reconciliation and counterparty enrichment, not for E2E.

### 8.2 Concrete work items

1. **Receipt parser.** Add `ID da transação:` as the primary label; treat `Autenticação Eletrônica:`
   (same id, dotted) and `Número de Controle:` (11 digits) as traps; also parse `Identificador:`
   (txid), and the Pix Cobrança variant (`Nome do devedor`, `CNPJ do devedor`, `Valor original`,
   `Vencimento`). Accept both PF masked CPF and PJ full CNPJ.
2. **Receipt input.** Accept text extracted from the PDF's text layer (`pdftotext -layout`); handle
   a possible space or line break inside the 32-character E2E, and use the dotted
   `Autenticação Eletrônica` only as a fallback after removing dots.
3. **API Pix webhook receiver.** Serve `POST {webhookBase}/pix`; parse the standard
   `{"pix":[...]}` envelope; register `{"webhookUrl": "https://.../v1/hooks/<token>"}` with
   `PUT /api/v2/webhook/{chave}` (scope `webhook.write`).
4. **API Pix webhook TLS.** Terminate on 443 with a public-CA certificate (CN = host), trust
   Sicredi's full chain, optionally validate `webhook-sicredi.CER`; no IP allowlist, static header
   or HMAC to implement.
5. **API Pix poller.** `GET https://api-pix.sicredi.com.br/api/v2/pix?inicio=<RFC3339>&fim=<RFC3339>&paginacao.paginaAtual=<n>&paginacao.itensPorPagina=<n>`
   (scope `pix.read`); run daily windows per Sicredi's guidance; make the window/retention limits
   configurable because Sicredi publishes neither.
6. **API Pix auth.** OAuth2 `client_credentials` over mTLS with the Sicredi-issued `.CER` +
   `APLICACAO.KEY` + full chain; cache the token for its `expires_in` (300 s default); do not mint a
   token per call.
7. **API Pix mapping.** `pix[].endToEndId` → `e2e_id` (case-sensitive), `valor` → `amount_cents`,
   `horario` → `occurred_at`, `txid`, `chave`, `infoPagador`, `devolucoes[]` (`rtrId`, `valor`,
   `horario`, `status`); preserve unknown fields for the optional "conciliação avançada" extras.
8. **Multipag outflow adapter.** `GET /v1/pagamentos/pix/{idTransacao}` with `x-conta`,
   `x-cooperativa`, `x-documento` and scope `multipag.pix.consultar`; map `endToEnd`,
   `valorPagamento`, `nomeBeneficiario`, `documentoBeneficiario`, `ispbBeneficiario`,
   `nomeInstituicaoDestino` (a name, not an ISPB), `status`, `dataPagamento`.
9. **Multipag timestamp.** The response has only `dataPagamento` (date), no time. Use the webhook
   arrival time or the receipt PDF's date/time for `occurred_at`; document the approximation.
10. **Multipag webhook.** `PATCH https://mtls-api-parceiro.sicredi.com.br/multipag-cadastro/v1/associado/webhook`
    with `urlCallback` + `authorizationCallback`; validate the `Authorization` header; production
    only; the body is the same single-object `PixResponse`.
11. **Multipag id source.** There is no list endpoint; DREX needs the company's ERP/payment log to
    supply `idTransacao`. Document that historical outgoing Pix cannot be enumerated from Multipag.
12. **Statement adapter (reconciliation only).** `GET https://mtls-api-parceiro.sicredi.com.br/contacorrente/v1/extratos?dataInicio=&dataFim=&page=&size=`
    (scope `contacorrente.extratos.consultar`); fields `data`, `descricao`, `complemento`,
    `documento`, `valor`, `saldo`, `codigoLancamento`, `idMovimento`; no E2E/counterparty, so never
    mint an id.
13. **Account identity.** Store the cooperative's ISPB separately from the brand `Sicredi` and the
    central `01181521`; do not infer the account's ISPB from the E2E prefix. The Open Finance
    organisation is the Confederação, a third identity layer.
14. **Open Finance.** Document that aggregator transactions do not guarantee `endToEndId`; use Open
    Finance only for reconciliation/counterparty hints, and receipts/API Pix for identity.
15. **Sandbox and fixtures.** Multipag has a public static sandbox (`/sb/...`); API Pix sandbox
    credentials are requested via the portal ticket or internet banking and the host is supplied by
    Sicredi. Build de-identified fixtures from the public PDF receipts.

---

## 9. Unverified

1. **`GET /api/v2/pix` maximum query window and retention period.** Not published by Sicredi; the
   guide only recommends daily windows. Do not assume 24 h or 5 years.
2. **API Pix webhook retry policy** (count, backoff, maximum response time). Not documented; the
   BCB leaves the callback SLA to each PSP, and Sicredi documents only the HTTP 200 response.
3. **Exact names and JSON shape of the extra payer fields** enabled by "conciliação avançada".
4. **MEI eligibility for API Pix.** The docs say "associados PJ"; MEI is a CNPJ holder but is not
   named.
5. **PF eligibility for Multipag.** Onboarding requires CNPJ and a Master user; no explicit
   prohibition of PF was found.
6. **Whether the Multipag POST create response already carries `endToEnd`.** Sicredi's own schema
   has an editorial note asking to confirm this; the GET and webhook contract do carry it.
7. **Multipag time of day.** The lookup/webhook object has only `dataPagamento` (date).
8. **Internet-banking Pix receipt layout.** The public samples say they were generated in the app.
9. **Whether Sicredi sends Pix receipts automatically by e-mail.** No official documentation found.
10. **Celcoin's explicit support for Sicredi** as an Open Finance connector. Its help article
    defers to the official participant list; no Sicredi row was found in its docs.
11. **The exact CA/chain name behind Sicredi's client certificate** (`webhook-sicredi.CER`). The
    portal provides the full chain but does not name the CA.
12. **Whether `Autenticação Eletrônica` can validate a receipt independently.** It is the same E2E
    with dots, not a separate hash.
13. **Whether the statement `documento` field ever carries the counterparty CPF/CNPJ** for Pix rows.
    The docs describe it only as "documento associado ao lançamento".
14. **Maximum `itensPorPagina`** for `GET /pix`, and whether very large date windows are rejected.

---

## 10. Source index (primary unless marked)

- Sicredi API Pix quick start: <https://developers.sicredi.com.br/public/docs/getting-started-pix>
- Sicredi API Pix quick start, Markdown twin: <https://developers.sicredi.com.br/public/docs/getting-started-pix.md>
- Sicredi technical guide v2.1 (15/05/2026): <https://www.sicredi.com.br/media/produtos/filer_public/2026/09/01/guia_tecnico_integracao_apipix_sicredi_v21_1.pdf>
- API Pix `GET /pix`: <https://developers.sicredi.com.br/public/reference/get_pix>
- API Pix `GET /pix/{e2eid}`: <https://developers.sicredi.com.br/public/reference/get_pix-e2eid>
- API Pix webhook: <https://developers.sicredi.com.br/public/reference/put_webhook-chave>
- API Pix webhook list: <https://developers.sicredi.com.br/public/reference/get_webhook>
- API Pix contract: <https://www.sicredi.com.br/media/produtos/filer_public/2026/10/27/contrato_api_pix-a53ac.pdf>
- API Pix product page: <https://www.sicredi.com.br/site/pixpj/api-pix/>
- Multipag quick start: <https://developers.sicredi.com.br/public/docs/getting-started-multipag>
- Multipag Pix guide: <https://developers.sicredi.com.br/public/docs/guia-de-pagamentos-pix>
- Multipag lookup: <https://developers.sicredi.com.br/public/reference/get_v1-pagamentos-pix-idtransacao>
- Multipag webhook: <https://developers.sicredi.com.br/public/docs/webhook>
- Multipag webhook update: <https://developers.sicredi.com.br/public/reference/patch_v1-associado-webhook>
- Multipag receipts: <https://developers.sicredi.com.br/public/docs/comprovantes>
- Extrato quick start: <https://developers.sicredi.com.br/public/docs/getting-started-current-account>
- Extrato reference: <https://developers.sicredi.com.br/public/reference/consultarextrato>
- General information (auth/webhooks per API): <https://developers.sicredi.com.br/public/docs/general-information>
- Sicredi "Quem somos": <https://www.sicredi.com.br/site/quem-somos/>
- Sicredi Open Finance page: <https://www.sicredi.com.br/site/open-finance/>
- BCB API Pix 2.10.0 OpenAPI: <https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml>
- BCB Manual de Padrões para Iniciação do Pix: <https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf>
- BCB Pix participants PDF (2026-12-07): <https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix_pdf/lista-participantes-instituicoes-em-adesao-pix-20261207.pdf>
- Open Finance directory: <https://data.directory.openbankingbrasil.org.br/participants>
- Open Finance participants page: <https://openfinancebrasil.org.br/quem-participa/>
- Open Finance transmitter ranking: <https://dashboard.openfinancebrasil.org.br/transactional-data/ranking/transmitters>
- Pluggy coverage: <https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage>
- Belvo institutions: <https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions>
- Klavi participants: <https://docs.klavi.ai/connect/participant-institutions>
- Openi Sicredi: <https://openi.com.br/integracoes/sicredi>
- Celcoin Open Finance help: <https://suporte.celcoin.com.br/hc/pt-br/articles/8014476762651-Quais-institui%C3%A7%C3%B5es-participam-do-Open-Finance>
- Text-layer receipts: third-party upload (URL withheld), third-party upload (URL withheld)
- PF receipt sample (secondary hosting): third-party upload (URL withheld)
- GERPED receipt dataset: <https://github.com/ericoneto1405/GERPED-PLUS/blob/main/data/comprovantes_dataset.jsonl>
