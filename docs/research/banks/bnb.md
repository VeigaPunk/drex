# Banco do Nordeste (BNB) — DREX compatibility reconnaissance

- Research date: 2026-12-07 (UTC 2026-12-08)
- Target: the four DREX ingest paths in `docs/CONTRACT.md`
- Repository docs read first: `docs/CONNECTORS.md` §§2, 3, 4, 6, 8; `docs/research/bank-apis-incumbents.md`; `docs/research/bank-apis-digital.md`; `docs/research/receipt-layouts.md`; `docs/research/aggregators.md`; `docs/research/bcb-pix-api.md`; `docs/research/open-finance-accounts-api.md`; `server/data/participants.json`.
- Read-only on the repository. No repository file was changed.
- **Access note that colours everything below:** on 2026-12-07 the BNB developer portal `portal.dev.bnb.gov.br` answered HTTP `503 Service Unavailable` ("Application is not available") on every path tried, and its TLS certificate is issued for `*.apps.integration.dmz.bnb` by an internal BNB CA, so `curl` fails hostname verification. The endpoint list attributed to the portal is from its indexed product page as retrieved on 2026-12-07; it could not be re-read live. BNB-specific items that could not be read from a live page are `unknown` and are repeated in [Unverified](#unverified).

## 1. Identity and segments

### 1.1 Official identity

| Item | Value | Source |
|---|---|---|
| Name in DREX's participant list | `BCO DO NORDESTE DO BRASIL S.A.` | `server/data/participants.json` (repo) |
| Legal name in the Open Finance directory | `BANCO DO NORDESTE DO BRASIL S.A.` | [Open Finance Brasil participant directory](https://data.directory.openbankingbrasil.org.br/participants), OrganisationId `a60b7fb5-f7f3-5536-a41f-1bff137f47d1` |
| ISPB | `07237373` | `server/data/participants.json`; directory `RegistrationId` `07237373` |
| CNPJ | `07.237.373/0001-20` | directory `RegistrationNumber` `07237373000120` |
| Brand/customer name | `Banco do Nordeste do Brasil S.A.` | directory `AuthorisationServers[0].CustomerFriendlyName` |
| Company size / Pix availability flag | `S1/S2`; `Obrigatório no arranjo Pix`; `Homologada no Pix Tester` | directory `Size` and `Flags` |

No second retail bank, payment institution or ISPB under the BNB brand was found in the participant list or the Open Finance directory. Account holders bank with the single legal entity above. BNB's site lists `Crediamigo` and `Agroamigo` as its own microcredit segments ([BNB Pix](https://www.bnb.gov.br/pix)); no separate deposit-taking ISPB for them was found.

### 1.2 Customer segments

Both personal and company accounts are served.

- BNB's Pix page lists `Você` (personal), `Poder Público`, `Entidade Representativa`, `Microempresa`, `Empresarial`, `Corporate`, `Agronegócio`, `Miniprodutor Rural`, `Crediamigo`, `Agroamigo`, `Pequena Empresa` and `Microempreendedor Individual` ([BNB Pix](https://www.bnb.gov.br/pix)).
- BNB's company Pix page targets `Empresa`, `Microempresa`, `Empresarial`, `Corporate` and `Pequena Empresa` ([BNB Pix para Empresas](https://www.bnb.gov.br/pix/empresas)).
- Pluggy's Open Finance coverage lists the institution for `Pessoal, Empresarial` ([Pluggy Open Finance institutions coverage](https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage)); Pluggy also has a separate `Banco do Nordeste do Brasil Empresas` direct connector ([Pluggy connectors coverage](https://docs.pluggy.ai/pt/docs/connections/connectors-coverage)).
- Belvo lists two connectors, `ofnordeste_br_retail` (`Varejo`) and `ofnordeste_br_business` (`Negócios`) ([Belvo available institutions](https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions)).
- The Open Finance directory publishes both `customers-personal` and `customers-business` API families for BNB ([directory](https://data.directory.openbankingbrasil.org.br/participants)).

## 2. Banco Central API Pix (receiving side)

### 2.1 Offer and eligibility

**Offered: yes.** BNB publishes an "API Pix do BNB" for companies that run their own sales/automation system. The official page says it covers "geração de cobranças, recebimentos, conciliações e devoluções" and specifically: immediate charges, charges with a due date (with discount/interest/fine), and charge batches ([BNB Pix para Empresas](https://www.bnb.gov.br/pix/empresas)).

**Who: company accounts only (CNPJ).** The API card sits on the `Pix para Empresas` page, whose audience is `Empresa`, `Microempresa`, `Empresarial`, `Corporate` and `Pequena Empresa`; the page requires an `e-CNPJ` certificate and a company homologation. No personal-account (`CPF`) API Pix offer was found. MEI is not explicitly listed in the API card, although MEI is a CNPJ holder and appears in BNB's general Pix segments; treat MEI eligibility as unverified.

**How a customer gets credentials (as published):**

1. The company must already bank with BNB and have a Pix key.
2. It contacts BNB at `suporteapipix@bnb.gov.br` to request access and support. BNB publishes no self-service credential portal.
3. It goes through a prior homologation process with BNB ("processo homologatório para validação prévia junto ao BNB").
4. It must hold a digital `e-CNPJ` certificate and provide its public key (`.cer`) to BNB; the certificate must be issued by a certification authority such as ICP-Brasil.

Exact wording: "Para ter acesso a nossa API PIX ou solicitar suporte entre em contato conosco: suporteapipix@bnb.gov.br"; "A empresa passará ser por processo homologatório para validação prévia junto ao BNB e deverá possuir um certificado digital do tipo e-CNPJ (chave pública (.cer)) emitido por uma autoridade certificadora a exemplo do ICP Brasil" ([BNB Pix para Empresas](https://www.bnb.gov.br/pix/empresas)).

The same page also says, in the adjacent Shipay integration paragraph, "O cliente obtém as credenciais através do internet banking do Banco do Nordeste". It is not clear whether that sentence describes the API Pix credentials or only the Shipay module credentials; the API card's own path is e-mail + homologation. The internet-banking step is therefore plausible but unverified.

**No published price** for the API itself was found on the page. The Pix transaction tariffs are separate (see §7).

### 2.2 Authentication, scopes and sandbox

BNB's product is described as the standard BCB API Pix, so the expected authentication model is the one the BCB specification mandates. BNB does not publish its own authentication page; the following is the standard's requirement and the BNB-specific parts are marked `unknown`.

- **OAuth 2.0 `client_credentials` over mutual TLS**, with certificate-bound access tokens (RFC 8705); self-signed client certificates are not accepted ([BCB Manual de Padrões v2.10.0, Anexo II §3.1, items 1–2](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf); [API Pix 2.10.0 OAS](https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml)).
- **Scopes** in the standard product are `cob.write`, `cob.read`, `cobv.write`, `cobv.read`, `lotecobv.write`, `lotecobv.read`, `pix.read`, `pix.write`, `webhook.write` and `webhook.read` ([OAS scopes](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2871-L2907)). BNB does not publish which subset it grants or the exact token URL; that must come from the homologation/support contact. This is `unknown` in the machine summary.
- **Certificate:** BNB explicitly requires `e-CNPJ` and asks for the `.cer` public key ([BNB Pix para Empresas](https://www.bnb.gov.br/pix/empresas)). This matches the standard's requirement for a non-self-signed client certificate.
- **Webhook authentication:** the BCB specification defines `POST {webhookUrl}/pix` with `security: []` and names mutual TLS as the only authentication; it defines no signature, HMAC, IP allowlist or header token ([OAS callback](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2057-L2068)). BNB publishes no callback trust chain, CA bundle or allowlist. DREX must terminate mTLS at its proxy and verify BNB's client certificate; the CA/chain must be obtained from `suporteapipix@bnb.gov.br`. `webhook_auth = mtls` is therefore the standard-supported answer, while the BNB-specific chain is unverified.
- **Sandbox:** no public sandbox URL, test credentials or self-service environment was found. The published homologation process implies a test stage, but BNB does not publish its address or how credentials are issued. `sandbox = unknown`.

### 2.3 Endpoints and webhook registration

The portal product is named `api-pix-cobranca`, version `1.0.0`, described with the standard BCB sentence ("A API Pix padroniza serviços oferecidos pelo PSP recebedor no contexto do arranjo Pix, como criação de cobrança, verificação de Pix recebidos, devolução e consultas") ([portal product page](https://portal.dev.bnb.gov.br/product/api-pix-cobranca); indexed content, live page 503 on 2026-12-07).

Operations listed on that product page (indexed content; relative paths):

| Group | Operations |
|---|---|
| Immediate charge (`cob`) | `POST /cob`, `PUT /cob/{txid}`, `GET /cob/{txid}`, `PATCH /cob/{txid}`, `DELETE /cob/{txid}`, `GET /cob` |
| Due-date charge (`cobv`) | `PUT /cobv/{txid}`, `GET /cobv/{txid}`, `PATCH /cobv/{txid}`, `DELETE /cobv/{txid}`, `GET /cobv` |
| Received Pix | `GET /pix`, `GET /pix/{e2eid}` |
| Refunds of a received Pix | `PUT /pix/{e2eid}/devolucao/{id}`, `GET /pix/{e2eid}/devolucao/{id}` |
| Webhook | `PUT /webhook/{chave}`, `GET /webhook/{chave}`, `DELETE /webhook/{chave}`, `GET /webhook` |
| Public charge payload | `GET /CobPayLoad/{pixUrlAccessToken}`, `GET /CobPayLoad/cobv/{pixUrlAccessToken}` |

BNB's own page also advertises batch charges ("Lotes de cobrança") for companies with a large number of charges ([BNB Pix para Empresas](https://www.bnb.gov.br/pix/empresas)); the indexed portal operation list did not enumerate the `lotecobv` paths, so their exact paths are unverified. This matters only if DREX ever creates charges, not for inbound history.

Two BNB-specific observations:

1. **Rate limit:** the portal's Default Plan is **100 calls per hour**, shown for the API and for each operation; no higher plan was visible. This is much lower than the limits other PSPs publish and is a hard constraint for a `GET /pix` poller ([portal product page](https://portal.dev.bnb.gov.br/product/api-pix-cobranca), indexed content). Whether production can be raised is `unknown`.
2. **Path deviation:** the public charge-payload endpoints are exposed as `/CobPayLoad/...` with a capital `C`/`P` prefix, whereas the BCB specification uses `/{pixUrlAccessToken}` and `/cobv/{pixUrlAccessToken}`. This is a path-level deviation, not a callback-payload deviation. It does not affect DREX's webhook or `GET /pix` paths, but a client that builds charge payload URLs must use BNB's prefix.

**Webhook registration** follows the standard: `PUT /webhook/{chave}` with body `{"webhookUrl":"https://..."}`; the PSP then posts to `{webhookUrl}/pix` ([BCB OAS L2017–L2059](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2017-L2059)). The key must be a valid DICT key belonging to the receiver; BNB's portal lists the endpoint but does not publish a separate registration UI. One webhook per key is the endpoint shape; registering DREX replaces any existing webhook on that key. The API has no endpoint to list the receiver's keys, so the owner must supply them.

### 2.4 Callback payload and deviations

The standard callback body is:

```json
{"pix":[{"endToEndId":"E…","valor":"150.00","horario":"…","txid":"…",
  "chave":"…","infoPagador":"…","devolucoes":[{"rtrId":"D…","valor":"10.00",
  "horario":{"liquidacao":"…"},"status":"DEVOLVIDO"}]}]}
```

Fields and requirements: `endToEndId` (32 alphanumeric), `valor` (decimal string), `horario` (PSP processing time), optional `txid`, `infoPagador`, `chave`, `componentesValor`, and `devolucoes[]` with `rtrId`/`status` ([API Pix Pix schema](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8153-L8359); `docs/CONNECTORS.md` §4.3).

**Documented deviations for BNB: none found.** BNB's product is the BCB API Pix 1.0.0 shape; no BNB-specific extra fields, renamed fields, different envelope or different callback path suffix were documented. The only deviation found is the `/CobPayLoad/` path prefix for the public charge payload (§2.3), which is unrelated to the callback. Because the portal could not be read live, "no deviation" here means "none documented in the indexed product page or BNB's public pages", not "verified against BNB's live schema". DREX should still keep unknown fields in `raw`, as it already does.

**Retry behaviour:** the BCB specification defines no retries, backoff, ordering, timeout or event id, and says nothing about what happens when the receiver answers other than `200` ([OAS L2066–L2076](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2066-L2076)). BNB publishes nothing additional. Treat the callback as a hint and reconcile with `GET /pix`; the retry policy is `unknown`.

**Refunds:** each `devolucoes[]` element with `status = DEVOLVIDO` is a separate outflow keyed by `rtrId` (`D…`), with `refund_of` = the original `endToEndId`; `EM_PROCESSAMENTO` and `NAO_REALIZADO` are skipped. This is the standard behaviour DREX's webhook adapter already implements (`docs/CONNECTORS.md` §4.3).

### 2.5 Received-Pix list and retention

`GET /pix` is listed by BNB's product page and is the standard "Consultar Pix recebidos" endpoint ([portal product page](https://portal.dev.bnb.gov.br/product/api-pix-cobranca); [OAS L1680–L1710](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L1680-L1710)). The standard rules:

- `inicio` and `fim` are required RFC 3339 filters; the specification sets **no maximum window**.
- Paging starts at `paginacao.paginaAtual=0`; `paginacao.itensPorPagina` is 1–1000, default 100; the response reports `quantidadeDePaginas` ([OAS L9067–L9090](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L9067-L9090)).
- The list includes Pix without a `txid` (there is a `txIdPresente` filter), which is exactly what the webhook misses.
- The response has no account id, and `chave` is optional, so a credential covering several accounts can return rows that cannot be attributed to one DREX account.

**BNB-specific maximum window and retention: unknown.** Neither BNB's public page nor the indexed portal content states how far back `GET /pix` goes or how long BNB keeps received-Pix history. A poller must use an overlapping window and be prepared for `403 AcessoNegado` if the feature is outside the contract ([OAS L67–L71](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L67-L71)).

### 2.6 Portal availability finding

On 2026-12-07:

- `https://portal.dev.bnb.gov.br/product/api-pix-cobranca` → HTTP `503 Service Unavailable`, body "Application is not available"; both A records (`198.17.120.78`, `198.17.121.78`) behaved the same.
- `https://portal.dev.bnb.gov.br/product` (API products list) and `/node/17` (documentation) → same `503`.
- TLS certificate: subject `CN=*.apps.integration.dmz.bnb`, issuer `DC=BNB, DC=DMZ, CN=Banco do Nordeste do Brasil Autoridade Certificadora Emissora`; `curl` fails hostname verification (exit 60), and a browser would show a certificate error before the 503.
- The main BNB site (`www.bnb.gov.br`) is up; only the developer portal is affected.

This is a real friction item: a company cannot self-serve the API reference, and the only public endpoint list is a search-index copy. It also means BNB-specific auth/scopes/sandbox details must be requested by e-mail.

## 3. Pix sent by the account holder

**No BNB account-holder API or webhook reports outgoing Pix with its `endToEndId`.**

- The only BNB API product found is `api-pix-cobranca` (receiving side). Its operation list has charge creation, received-Pix queries, refunds and webhooks, but no payment initiation, no transfer endpoint and no sent-Pix list ([portal product page](https://portal.dev.bnb.gov.br/product/api-pix-cobranca); [portal products](https://portal.dev.bnb.gov.br/product); [BNB Pix para Empresas](https://www.bnb.gov.br/pix/empresas)).
- The BCB API Pix itself has no endpoint for sending or listing sent Pix; the only outflow it knows is a refund of a received Pix ([OAS paths](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L911-L2830); `docs/CONNECTORS.md` §4.4).
- BNB's internet banking and app do send Pix, but that is a UI, not a documented API.

**Open Finance payment initiation is not a substitute for DREX.** BNB's directory entry publishes the payment-initiation APIs a regulated initiator calls: `payments-consents` 5.0.0, `payments-pix` 5.0.0 and the recurring-payment families under `https://mtls-api.openfinance.bnb.gov.br/open-banking/payments/v5/...` ([directory](https://data.directory.openbankingbrasil.org.br/participants)). BNB is the account-holding institution (detentor) for those calls, not a reporting API for the account holder. The payment-initiation response schema includes `endToEndId` ([Open Finance Payment Initiation 5.0.0](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_payment_initiation_-_open_finance_brasil/5.0.0.yaml), `ResponsePaymentsGetConsentsConsentIdPayments` and `ResponsePatchPixPaymentData`). But:

- it is available only to a regulated payment initiator with the account holder's consent, not to the account holder or an arbitrary script;
- it reports only payments initiated through that consent; it is not a list of all historical outgoing Pix;
- DREX does not initiate payments, so this path is out of scope.

Therefore `sent_pix.api = no`, `carries_e2e = no`, `can_list_history = no`, `webhook = no`, `who = unknown`.

## 4. Statement (extrato) API

**No BNB statement API for account holders was found.** The developer portal lists the `api-pix-cobranca` product and no statement product was found ([portal products](https://portal.dev.bnb.gov.br/product)); BNB's internet banking offers "Consulta de saldos e extratos" but as a web/app feature, not an API ([BNB Nordeste Eletrônico](https://www.bnb.gov.br/nordeste-eletronico); [BNB app page](https://www.bnb.gov.br/aplicativos/banco-do-nordeste-mobile)). BNB's own statement data is available programmatically only through regulated Open Finance.

**Open Finance Accounts is the only programmatic statement surface.** BNB's directory entry publishes the standard Accounts 2.5.1 endpoints:

- `GET https://mtls-api.openfinance.bnb.gov.br/open-banking/accounts/v2/accounts`
- `GET .../accounts/{accountId}`
- `GET .../accounts/{accountId}/balances`
- `GET .../accounts/{accountId}/transactions`
- `GET .../accounts/{accountId}/transactions-current`
- `GET .../accounts/{accountId}/overdraft-limits`

([directory](https://data.directory.openbankingbrasil.org.br/participants); [Accounts 2.5.1 spec](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml)).

Field reality for Pix rows:

| Question | Accounts 2.5.1 reality | Exact field |
|---|---|---|
| Is there an `endToEndId`? | **No.** Accounts API has never had an `endToEndId` field; the only id is the institution's own transaction id. | `transactionId` |
| Counterparty name? | **No.** There is no name field. | — |
| Counterparty document? | Yes, conditionally mandatory for payment transactions. | `partieCnpjCpf` |
| Counterparty bank? | Yes, ISPB when counterparty information exists (2.5.0+); COMPE also possible. | `codeISPB`, `partieCompeCode` |
| Direction? | Yes. | `creditDebitType` (`CREDITO`/`DEBITO`) |
| Pix marker? | Yes. | `type = PIX` |
| Amount/time? | Yes. | `transactionAmount.amount`, `transactionDateTime` |
| History window | `/transactions`: up to 12 months back + 12 months forward; `/transactions-current`: 7 days back + 12 months forward. | spec description |
| Who may use it | A consent holder/regulated receiver (an aggregator or licensed TPP), not the account holder directly. | consent + mTLS/FAPI |

Sources: [Accounts 2.5.1 spec](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml); `docs/research/open-finance-accounts-api.md` (which reaches the same conclusion: no E2E in any published Accounts version).

Consequence for DREX: Open Finance rows arrive **without an E2E**, so they become unconfirmed entries and must be linked to an E2E delivered by a receipt or the API Pix webhook/poller. They can contribute the counterparty document and ISPB, but not the name; the name must come from a receipt or from an aggregator that enriches it (Pluggy/Openi/Tecnospeed; see §6).

`statement_api.offered = no`; the Open Finance fields are documented under §6, not as a BNB statement API.

## 5. Receipts

### 5.1 How BNB shares a Pix receipt

- The BNB app's feature list includes "Comprovantes, agendamentos e transações pendentes" ([BNB app page](https://www.bnb.gov.br/aplicativos/banco-do-nordeste-mobile)).
- BNB's Pix FAQ describes the receipt flow: after a Pix the system shows the receipt; to retrieve an older one, open the Pix menu and choose "Comprovante" or "Extrato", select the transaction; a refund or a contestation also produces its own receipt ([BNB Pix FAQ](https://www.bnb.gov.br/pix/perguntas-frequentes)).

**Format: image (PNG), not a text-layer PDF.** I verified this against the official app binary:

- Package `br.gov.bnb.nelmobile`, version `3.11.13`, signed by `CN=Banco do Nordeste, O=BNB, L=Fortaleza, ST=Ceará`; the APK used here is 136,772,048 bytes, SHA-256 `ae3085dedc2e50add02fd69fa617f2c34cacbf1c60dbbc449b3f0ec144dda460` ([APKMirror release page](https://www.apkmirror.com/apk/banco-do-nordeste-do-brasil/banco-do-nordeste-mobile/banco-do-nordeste-mobile-3-11-13-release/); [Google Play listing](https://play.google.com/store/apps/details?id=br.gov.bnb.nelmobile)).
- The JavaScript bridge method `compartilharComprovantePix(String dataUri)` decodes the `data:` URI, saves it as `Comprovante<timestamp>.<extension>` in `ComprovantesPixBNB` (Android 10) or the Downloads folder, and shares it with `Intent` type **`image/png`** (`BNBActivity.compartilharComprovantePix` and `BNBActivity$8.compartilhar` in the decoded APK).
- The same app has a separate `saveBase64PDFToAppStorage`/`sharePdfFile` path and a "Compartilhar PDF" label for other documents, but the Pix-receipt bridge is the image/PNG path.
- Caveat: the bridge derives the saved file extension from the `data:` URI but hard-codes the share MIME as `image/png`. If BNB's web page supplied a PDF data URI, the file would be saved as `.pdf` but shared as `image/png`; a real receipt sample is still needed to prove the URI is PNG. The image conclusion is the best reading of the code, not a live receipt observation.
- Internet banking: the app's receipt menu opens the same `cpv_trn_...` internet-banking pages (login-protected), so the app and Nordeste Eletrônico share the receipt flow; whether internet banking offers a PDF/text receipt in addition to the app's image was not verified. The PNG conclusion is for the app share path.

Therefore `receipt.share_formats = ["image"]` is the best reading. DREX should treat the BNB Pix receipt as a raster image and OCR it (the app's on-device OCR path already exists for images). No PDF text-layer path for the Pix receipt was found; if a real sample proves otherwise, adjust the parser.

### 5.2 `endToEndId` label on the receipt

**Unknown.** BNB's public pages do not reproduce a receipt layout, and no official sample was found. The BCB minimum requires the receipt to show "Valor e ID da transação", where the ID is the `endToEndID` of the `pacs.008` ([Requisitos Mínimos v7.3, p. 16, item 13](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=16)). BNB's own label (whether it prints "ID da transação", "EndToEndId", "Identificador" or a bank control code) is not published. The DREX receipt parser should accept the common variants and be extended once a real BNB image is captured. `docs/research/receipt-layouts.md` does not cover BNB (it covers 14 other banks), so this is new ground, not a contradiction.

### 5.3 E-mail receipts and published samples

- **E-mail:** no BNB page or app flow says BNB automatically e-mails Pix receipts. The app shares through the Android share sheet (WhatsApp, e-mail, etc.), which is user-initiated forwarding, not an institution e-mail. `emails_receipt = unknown` (not documented either way).
- **Published sample:** no official sample layout (help-center image, press asset or PDF) was found. The BNB app page and the Pix FAQ are the only official receipt surfaces found, and neither publishes a sample; the app generates the receipt at runtime. `sample_published = no`.

## 6. Open Finance

### 6.1 Is BNB a data transmitter?

**Yes.** BNB is an active participant in the Open Finance Brasil directory and publishes an active `accounts` API family, which is the transmitter role for account data:

- Organisation `BCO DO NORDESTE DO BRASIL S.A.`, status `Active`, size `S1/S2`.
- Authorisation server `6370a748-6bda-4a37-9e88-5e68cc4cf100`, issuer `https://auth.openfinance.bnb.gov.br/of-auth/realms/bnb`.
- API families include `accounts` 2.5.1, `consents` 3.3.1, `customers-personal`, `customers-business`, `credit-cards-accounts`, `loans`, `funds`, `bank-fixed-incomes`, and the payment-initiation families `payments-consents` 5.0.0 and `payments-pix` 5.0.0.

Sources: [Open Finance Brasil participant directory](https://data.directory.openbankingbrasil.org.br/participants) (snapshot 2026-12-07); [BNB Open Finance page](https://www.bnb.gov.br/open-finance) (the bank markets the receiving side: "Traga seus dados", "compartilhe os seus dados aqui"). The directory is authoritative for the transmitter endpoints; the marketing page only describes the consent-receiving experience.

The same directory snapshot lists BNB among the brands with an active `accounts` API; the family is present under its authorisation server.

### 6.2 Aggregators that list BNB

| Aggregator | BNB coverage evidence | Pix fields / limits relevant to DREX |
|---|---|---|
| **Pluggy** | OF coverage row `Banco do Nordeste do Brasil` under `Pessoal, Empresarial`; separate direct connector `Banco do Nordeste do Brasil Empresas` ([OF institutions](https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage); [connectors](https://docs.pluggy.ai/pt/docs/connections/connectors-coverage)). Payment-data table: connector 671, PIX credit 🟢 (>90% counterparty CPF/CNPJ), PIX debit 🟠 (<90%) ([payment data](https://docs.pluggy.ai/en/docs/open-finance/payment-data)). | `paymentData.payer/receiver` can carry `name`, `documentNumber`, `routingNumberISPB`; no `endToEndId` in account transactions. |
| **Belvo** | Two connectors: `ofnordeste_br_retail` (`Varejo`) and `ofnordeste_br_business` (`Negócios`), both with Contas and Transações; BNB is marked **BETA** with the warning that data may be incomplete/reduced quality ([available institutions](https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions)). | `TransactionOpenFinanceBrazil`: `internal_identification` (institution id), `counterparty.document_number`, `clearing_code` (COMPE), **no name**, **no ISPB**, **no E2E** ([schema](https://developers.belvo.com/_bundle/@l10n/pt-BR/apis/BelvoOpenApiSpec.json?download)). |
| **Klavi** | Participant list row 15 `Banco do Nordeste do Brasil S.A.` ([participant institutions](https://docs.klavi.ai/connect/participant-institutions)). | Report-based (`POST /data/v1/personal/institution-data`); `transactionId`, `partieCompeCode`, `partieCnpjCpf` only in V1 (Plain CPF); V1.1 deletes `partieCnpjCpf`; no name, no `codeISPB`, no E2E ([V1.1](https://docs.klavi.ai/connect/YnXR-v11); [API Only](https://docs.klavi.ai/connect/api-only)). |
| **Openi / Openi4Devs** | The Openi integration page says BNB has `contas PJ` and `contas PF`, with saldos and extratos ([Openi BNB](https://openi.com.br/integracoes/nordeste)). Openi4Devs' connector list is dynamic (`GET /v1/connectors`) and does not publish a static BNB row ([list connectors](https://developer.openi.com.br/docs/openfinance/connectors/list-connectors)). | `payer`/`receiver` with `name`, `document`, `routingNumberIspb` when the institution provides them; `institutionTransactionId` is not guaranteed stable; no E2E ([transactions](https://developer.openi.com.br/docs/openfinance/bank-account/list-transactions)). |
| **Tecnospeed PlugBank** | The 136-institution list includes `Banco do Nordeste do Brasil` ([banks available](https://atendimento.tecnospeed.com.br/hc/pt-br/articles/35369165374871-Bancos-Dispon%C3%ADveis-para-Extratos-Open-Finance)). | Product-level OF statement API; per-institution field fill is not published. No E2E documented. |

**Celcoin** is also an Open Finance provider, but it publishes no static institution list; it resolves the participant directory dynamically (`GET /baas/v1/open/itp/participants/brands`) ([docs](https://developers.celcoin.com.br/docs/marcas-no-open-finance)). BNB is in that directory, so Celcoin can likely reach it, but Celcoin-specific BNB coverage was not confirmed; it is not counted as confirmed in the JSON. **Datanomik** markets a BNB integration reading balances/transactions by "conexão proprietária ou Open Finance" ([Datanomik](https://datanomik.com/integracoes/banco-do-nordeste)), but it is a treasury SaaS, not one of the developer-API aggregators reviewed here.

### 6.3 What Open Finance can and cannot give DREX for BNB

- **Can:** statement rows (`type = PIX`, direction, amount, timestamp), counterparty document and ISPB, 12 months of history (`/transactions`), 7 days for `/transactions-current`; consented, aggregator-managed.
- **Cannot:** the Pix `endToEndId`; a counterparty name (unless the aggregator enriches it: Pluggy/Openi/Tecnospeed; Belvo/Klavi do not); a direct BNB credential for an individual.
- **Consequence:** every OF row for BNB is an unconfirmed entry in DREX until a receipt/webhook/poller supplies the E2E. The OF row can confirm the counterparty document/ISPB once linked.

## 7. Cost and friction

### 7.1 API Pix access

- **Price:** not published. The BNB page describes the API and the contact channel but no monthly fee, per-call fee or contract minimum ([BNB Pix para Empresas](https://www.bnb.gov.br/pix/empresas)).
- **Manual approval:** yes — prior homologation with BNB; access via `suporteapipix@bnb.gov.br`.
- **Certificate:** `e-CNPJ`, public key `.cer`, CA such as ICP-Brasil; certificate lifecycle is the company's responsibility.
- **Sandbox:** not public; no URL/credentials published.
- **Rate limit:** Default Plan 100 calls/hour, no higher tier visible on the portal product page.
- **Time to production:** not published. The combination of e-mail request, homologation and certificate exchange means it is not self-service; no SLA was found.
- **Portal:** 503 + internal TLS certificate on 2026-12-07; documentation must currently be requested by e-mail.

### 7.2 Published Pix tariffs

From BNB's own tariff tables:

| Service | Tariff | Source |
|---|---|---|
| PJ sends Pix ("Transferência para Pagamento PIX") | 0.99% of the amount, min R$ 1.00, max R$ 10.00 | [Tabela X – Tarifas – Pessoa Jurídica, vigência 09/11/2026](https://www.bnb.gov.br/documents/45827/306445/TABELA+X+.pdf/e4b26e59-5b4c-3548-c82f-8f5203d02554?version=2.0&t=1791552901287&download=true) |
| PJ receives via QR Code Pix | 0.99% of the amount, max R$ 140.00 (Tabela IX wording: "Cobrada do exportador brasileiro"; Tabela XIV package 3 lists the same 0.99%/R$ 140 as a general PJ QR receipt tariff) | [Tabela IX – Tarifas Cobrança, vigência 20/09/2021 for Pix](https://www.bnb.gov.br/documents/45827/306445/TABELA+IX+-+Nova.pdf/94ffdfb4-f44f-45cf-8ffa-d8d97c88ee40?version=1.0&t=1692292770509&download=true); [Tabela XIV – Pacote de Serviços 3, vigência 16/12/2022](https://www.bnb.gov.br/documents/45827/306445/Tabela+XIV+-+Tabela+de+Pacote+de+Servi%C3%A7os+3.pdf/9d2c8096-3b45-2d96-848b-9508bc7c5fa2?version=2.0&t=1689271826143&download=true) |
| Pix Saque | R$ 2.00 per withdrawal | [Tabela X](https://www.bnb.gov.br/documents/45827/306445/TABELA+X+.pdf/e4b26e59-5b4c-3548-c82f-8f5203d02554?version=2.0&t=1791552901287&download=true) |
| Pix Troco | R$ 2.00 per transaction | [Tabela X](https://www.bnb.gov.br/documents/45827/306445/TABELA+X+.pdf/e4b26e59-5b4c-3548-c82f-8f5203d02554?version=2.0&t=1791552901287&download=true) |
| PJ statement via internet banking | R$ 3.50 per statement | [Tabela X](https://www.bnb.gov.br/documents/45827/306445/TABELA+X+.pdf/e4b26e59-5b4c-3548-c82f-8f5203d02554?version=2.0&t=1791552901287&download=true) |
| PF regular Pix | No line for regular Pix sending/receiving in the PF tariff tables (Tabela I–V). Tabela III lists PIX Saque/Troco at R$ 2.00, charged from the 9th monthly transaction for PF/individual entrepreneur; BNB's FAQ states the same 8-free rule and says PJ can be charged from the first transaction | [Pacotes de Tarifas](https://www.bnb.gov.br/pacotes-de-tarifas); [Tabela III – Serviços Especiais PF](https://www.bnb.gov.br/documents/45827/306445/Tabela+III+-+Tabela+de+Servi%C3%A7os+Especiais+-+PF.pdf/218c0a11-2f7b-c44c-3261-41b951cb78de?version=1.0&t=1786105514162&download=true); [Pix FAQ](https://www.bnb.gov.br/pix/perguntas-frequentes) |

The PF statement "regular Pix is free" is an inference from the absence of a regular-Pix line in Tabela I–V; Tabela III does contain the PIX Saque/Troco line above. It is not an explicit BNB sentence that regular PF Pix is free; treat it as unverified. The PJ QR receipt tariff wording in Tabela IX is export-specific; the general PJ package table (Tabela XIV) repeats the 0.99%/R$ 140 figure, but the current 2026 Tabela X does not list a QR receipt line. Confirm the current receiving price with the bank before relying on it.

### 7.3 Open Finance cost

BNB's customer-facing page calls Open Finance "uma forma fácil e gratuita" for the customer ([BNB Open Finance](https://www.bnb.gov.br/open-finance)). The aggregator's own fee is separate (Pluggy, Belvo, Klavi, Openi, Tecnospeed pricing varies; see §6 and the aggregator coverage notes).

## 8. What DREX would need for this institution

### 8.1 Best available path today

- **Personal account (PF):** receipts (BNB app shares the Pix receipt as a PNG image → on-device OCR / receipt ingest) + **Open Finance via a personal-eligible aggregator** for statement rows. Pluggy's `Meu Pluggy` is the only self-service free personal option found, though BNB-specific availability and field fill are not separately documented; Belvo's published pricing explicitly excludes personal use; Klavi, Tecnospeed and Openi are sales-led and their personal eligibility is unverified. There is no personal API Pix, no personal statement API and no personal sent-Pix API. The OF rows are unconfirmed (no E2E); receipts are the only PF source that carries the E2E. Pluggy's BNB connector has PIX credit counterparty data >90% and debit <90%; Meu Pluggy's BNB paymentData fill rate is not published.
- **Company account (PJ):** **API Pix receiving** — register the webhook per key and run a `GET /pix` poller with the company's e-CNPJ and BNB-homologated credentials — for inflows and refunds; **receipts** for outflows and to fill counterparty data; **Open Finance** for the statement/unconfirmed rows. There is still no sent-Pix API, so outgoing Pix must come from receipts (and OF rows as unconfirmed). The 100 calls/hour default cap makes the webhook the primary trigger and the poller a narrow, overlapping backstop.

### 8.2 Concrete DREX work items

1. **BNB API Pix puller (PJ):** OAuth2 `client_credentials` over mTLS with the account's e-CNPJ; call `GET /pix?inicio=…&fim=…` with `paginacao.itensPorPagina` (≤1000) and page until `quantidadeDePaginas`; map `endToEndId` → `e2e_id`, `valor` → `amount_cents`, `horario` → `occurred_at`, `txid`, `infoPagador` → `description`, `direction: "in"`; `POST /v1/ingest/pix` with the account's ingest token. Deduplicate by `e2e_id`; the webhook and the poller will both deliver the same Pix.
2. **Webhook receiver:** register `PUT /webhook/{chave}` with `{"webhookUrl":"<DREX_PUBLIC_URL>/v1/hooks/<ingest_token>"}` and scope `webhook.write`; expose `/v1/hooks/<ingest_token>/pix`; require mTLS at the reverse proxy and verify BNB's client certificate. Obtain BNB's callback CA/chain from `suporteapipix@bnb.gov.br`; no IP allowlist, header token or HMAC is documented. Accept the standard `{"pix":[…]}` envelope unchanged and keep unknown fields in `raw`.
3. **Refund handling:** map each `devolucoes[]` element with `status = DEVOLVIDO` to a separate `out` / `kind: "refund"` item keyed by `rtrId`, with `refund_of` = `endToEndId`; skip `EM_PROCESSAMENTO`/`NAO_REALIZADO`. This is already the contract's webhook behaviour; add BNB fixtures.
4. **Receipt parser:** add BNB's receipt image to the OCR corpus; the app shares `image/png`, so do not expect a text-layer PDF. Capture a real BNB receipt and add its E2E label (currently unknown) plus the counterparty layout to the parser. The app's share method is `compartilharComprovantePix`; the saved file is `Comprovante<timestamp>.<ext>` in `ComprovantesPixBNB`/Downloads.
5. **Open Finance mapper (aggregator-dependent):** for Pluggy, map `paymentData` (`payer`/`receiver` name, document, `routingNumberISPB`) and the transaction id; for Openi, map `payer`/`receiver` and `institutionTransactionId`; for Belvo, expect document + COMPE but no name/ISPB/E2E; for Klavi V1.1, expect no document/name/ISPB/E2E (V1 Plain CPF adds document but still no name/ISPB/E2E); for Tecnospeed, expect the OF statement schema. All rows without an E2E become unconfirmed entries; link them to the webhook/poller/receipt E2E. Do not key on `providerId`/`transactionId` alone across reconnections (Openi explicitly warns `institutionTransactionId` may change).
6. **Poller window/retention policy:** use overlapping windows (e.g., re-poll the last N days) and handle `403 AcessoNegado`; BNB's maximum window and retention are unknown. Respect the 100 calls/hour default cap: one initial backfill in small pages, then incremental windows; do not poll per account in parallel.
7. **Sent-Pix coverage:** do not build a BNB transfer API path. Outgoing Pix comes from receipts (and OF rows as unconfirmed). If DREX ever needs payment initiation, BNB's Open Finance `payments-pix` 5.0.0 exists but requires a regulated initiator and consent; it is not a reporting endpoint.
8. **Credential handling:** the puller holds the company's `client_id`/`client_secret` + e-CNPJ private key + certificate; DREX stores none. Plan certificate rotation and a re-homologation path; the portal is not a reliable self-service surface (503 on 2026-12-07).
9. **Charge creation (only if DREX ever emits charges):** BNB's public charge-payload path is `/CobPayLoad/{token}` (capitalised) rather than the BCB `/{token}`; build the BNB-specific URL if that feature is added. This is irrelevant to the inbound history paths.
10. **Documentation/fixtures:** add BNB to the connector coverage matrix and parser fixtures; capture one real receipt PNG and one real `pix` webhook body (or portal sample) for regression tests; record the portal outage and the email-only access path in the connector docs.

## Unverified

1. BNB's exact OAuth token URL, granted scopes and whether `webhook.write`/`pix.read` are enabled by default; whether credentials are issued in internet banking (the page's Shipay paragraph says so) or only by the homologation team.
2. BNB's production and homologation base URLs; whether a sandbox exists and how test credentials are issued.
3. BNB's webhook client-certificate CA/chain, whether it uses the API Pix certificate or a separate one, and whether it enforces any IP allowlist, header token or HMAC (none documented).
4. BNB's webhook retry/backoff/timeout behaviour and delivery SLA.
5. `GET /pix` maximum window and BNB's retention period for received Pix, plus live re-confirmation that the portal still lists `GET /pix` (the endpoint list is from indexed content).
6. Whether BNB's live callback schema has any BNB-specific extra/renamed fields; the indexed product page shows the standard shape only.
7. Whether BNB's API Pix is available to MEI (CNPJ) and whether a personal account can obtain any API Pix credential.
8. Any BNB sent-Pix API/webhook not listed on the developer portal; none found.
9. Any BNB statement API not listed on the developer portal; none found. BNB-specific conformance of its Open Finance Accounts responses (field fill, `codeISPB` presence) is not published.
10. The BNB receipt's `endToEndId` label and full layout; no official sample was found. The internet-banking receipt format (PDF/text vs the app's image) is also unverified.
11. Whether BNB e-mails receipts.
12. The API Pix contract price, minimum volume and production lead time.
13. Klavi/Celcoin BNB-specific field fill (both list BNB or resolve the directory dynamically, but neither publishes a BNB field table); Datanomik is not a developer-API aggregator in the sense used here.
14. The current PJ QR receipt price: Tabela IX (2021) and Tabela XIV (2022) say 0.99%/max R$ 140, but the 2026 Tabela X no longer lists a QR receipt line.

## Source index

- BNB identity: `server/data/participants.json`; <https://data.directory.openbankingbrasil.org.br/participants>
- BNB Pix pages: <https://www.bnb.gov.br/pix>; <https://www.bnb.gov.br/pix/empresas>; <https://www.bnb.gov.br/pix/perguntas-frequentes>; <https://www.bnb.gov.br/open-finance>; <https://www.bnb.gov.br/nordeste-eletronico>; <https://www.bnb.gov.br/aplicativos/banco-do-nordeste-mobile>
- BNB developer portal (503 on 2026-12-07): <https://portal.dev.bnb.gov.br/product/api-pix-cobranca>; <https://portal.dev.bnb.gov.br/product/12/api/8>; <https://portal.dev.bnb.gov.br/product>
- BCB API Pix 2.10.0: <https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml>; webhook auth/callback: <https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2057-L2068>; Pix schema: <https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8153-L8359>; `GET /pix`: <https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L1680-L1710>; pagination: <https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L9067-L9090>
- BCB Manual de Padrões: <https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf>
- BCB Requisitos Mínimos: <https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf>
- Open Finance Accounts 2.5.1: <https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml>
- Open Finance Payment Initiation 5.0.0: <https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_payment_initiation_-_open_finance_brasil/5.0.0.yaml>
- Aggregators: Pluggy <https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage>, <https://docs.pluggy.ai/en/docs/open-finance/payment-data>, <https://docs.pluggy.ai/pt/docs/connections/connectors-coverage>; Belvo <https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions>; Klavi <https://docs.klavi.ai/connect/participant-institutions>; Openi <https://openi.com.br/integracoes/nordeste>, <https://developer.openi.com.br/docs/openfinance/bank-account/list-transactions>; Tecnospeed <https://atendimento.tecnospeed.com.br/hc/pt-br/articles/35369165374871-Bancos-Dispon%C3%ADveis-para-Extratos-Open-Finance>
- Tariffs: <https://www.bnb.gov.br/pacotes-de-tarifas>; Tabela X <https://www.bnb.gov.br/documents/45827/306445/TABELA+X+.pdf/e4b26e59-5b4c-3548-c82f-8f5203d02554?version=2.0&t=1791552901287&download=true>; Tabela IX <https://www.bnb.gov.br/documents/45827/306445/TABELA+IX+-+Nova.pdf/94ffdfb4-f44f-45cf-8ffa-d8d97c88ee40?version=1.0&t=1692292770509&download=true>; Tabela XIV <https://www.bnb.gov.br/documents/45827/306445/Tabela+XIV+-+Tabela+de+Pacote+de+Servi%C3%A7os+3.pdf/9d2c8096-3b45-2d96-848b-9508bc7c5fa2?version=2.0&t=1689271826143&download=true>
- App binary: <https://www.apkmirror.com/apk/banco-do-nordeste-do-brasil/banco-do-nordeste-mobile/banco-do-nordeste-mobile-3-11-13-release/>; <https://play.google.com/store/apps/details?id=br.gov.bnb.nelmobile>
