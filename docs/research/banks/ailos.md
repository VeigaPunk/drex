# Ailos (Sistema Ailos, including Viacredi) — DREX compatibility reconnaissance

- Date: 2026-12-07
- Scope: one cooperative system, the eight questions from the wave brief.
- Method: official Ailos/Viacredi/Credifoz/Unilos pages; the official **API Pix Cobrança v3.6 (Feb 2025)** PDF; the Banco Central active-Pix participant list of 2026-12-07; the Open Finance Brasil participants directory; the Open Finance payment-initiation OpenAPI 5.0.0; the public Android app `br.coop.cecred.cecredmobile` v2.68.1 (APK strings/smali, only for receipt-share evidence); a third-party open-source Ailos statement parser (for statement layout); and the aggregator coverage table built by the wave. No repository file was edited; the machine-readable summary is `ailos.json`.
- Every claim below carries a URL. Items that could not be confirmed are in §9 and repeated in the JSON `unverified` array.

---

## 1. Identity

### 1.1 The system, the central and the 13 cooperatives

Ailos is a cooperative financial system, not a single bank. Three layers matter:

| Layer | Official name | Identifier | Source |
|---|---|---|---|
| Central / direct SPI participant | **COOPERATIVA CENTRAL DE CRÉDITO - AILOS** (short name `COOPCENTRAL AILOS`; brand "Central Ailos") | ISPB **05463212**, CNPJ **05.463.212/0001-29** | `server/data/participants.json`; BCB active-Pix list row 591 <https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix_pdf/lista-participantes-instituicoes-em-adesao-pix-20261207.pdf>; Open Finance directory `OrganisationId f7817b3c-c319-575f-8896-727c1b12cfda` <https://data.directory.openbankingbrasil.org.br/participants>; site footer <https://www.ailos.coop.br/sistema-ailos/sobre> |
| Account-holding cooperatives ("singulares") | 13 cooperatives, each with its own CNPJ and ISPB | table below | `server/data/participants.json`; BCB list rows cited below; the cooperative list at <https://www.ailos.coop.br/sistema-ailos/sobre#cooperativas> |
| App / brand | **Ailos** (`App Ailos`, `Ailos+`, `Ailos Cartões`, `Ailos Lojista`) | package `br.coop.cecred.cecredmobile`; the same app serves all 13 cooperatives | <https://www.ailos.coop.br/aplicativos>; Google Play listing <https://play.google.com/store/apps/details?id=br.coop.cecred.cecredmobile&hl=pt-BR> |

The site says "Somos a união de 13 Cooperativas" and lists them by brand
(<https://www.ailos.coop.br/sistema-ailos/sobre>). The same page records two 2026 changes: **Credisan** joined the system, and **Acredicoop was incorporated into Viacredi**. Acredicoop is therefore not a separate account-holding entity in the 2026 structure, even though the Play Store description still names it.

| # | Brand on the Ailos site | Official name in the BCB active-Pix list | ISPB | CNPJ | BCB list row |
|---|---|---|---|---|---|
| 1 | Ailos Acentra | `CCLA DO SUL CATARINENSE` | **03427097** | 03.427.097/0001-01 | row 283 |
| 2 | Ailos Civia | `CIVIA COOP CRED` | **10218474** | 10.218.474/0001-68 | row 388 |
| 3 | Ailos Credelesc | `CECM EMPR CENT ELÉTRICAS/SC` | **08850613** | 08.850.613/0001-20 | row 369 |
| 4 | Ailos Credicomin | `COOP CREDICOMIN` | **09590601** | 09.590.601/0001-76 | row 403 |
| 5 | Ailos Credifoz | `CC DA FOZ DO RIO ITAJAÍ AÇU` | **09512539** | 09.512.539/0001-02 | row 174 |
| 6 | Ailos Crevisc | `CREVISC` | **10143743** | 10.143.743/0001-74 | row 620 |
| 7 | Ailos Evolua | `COOP EVOLUA` | **10311218** | 10.311.218/0001-10 | row 462 |
| 8 | Ailos Únilos | `COOP ÚNILOS` | **02405189** | 02.405.189/0001-28 | row 583 |
| 9 | CredCrea | `CREDCREA` | **05979692** | 05.979.692/0001-85 | row 602 |
| 10 | Credisan | `CREDISAN CC` | **62109566** | 62.109.566/0001-03 | row 605 |
| 11 | Transpocred | `COOP TRANSPOCRED` | **08075352** | 08.075.352/0001-18 | row 581 |
| 12 | Viacredi | `COOP VIACREDI` | **82639451** | 82.639.451/0001-38 | row 589 |
| 13 | Viacredi Alto Vale | `COOP V. ALTO VALE` | **16779741** | 16.779.741/0001-52 | row 588 |

All 14 entities (central + 13 singulares) appear in the BCB **active** Pix list. The central is the only **direct** SPI participant; every singular is an **indirect** participant with "Participação no Pix: Facultativa" and no payment-initiation facilitator role. The source is the same BCB PDF, rows cited above; `server/data/participants.json` independently contains all 14 ISPBs. The app's own Google Play description lists the cooperatives served, which is consistent:
<https://play.google.com/store/apps/details?id=br.coop.cecred.cecredmobile&hl=pt-BR>.

The official names for Acentra, Credelesc and Credifoz were resolved from each cooperative's own footer CNPJ, then matched to the BCB row:

- Acentra: `CNPJ 03.427.097/0001-01` at <https://www.acentra.coop.br/> → BCB row 283.
- Credelesc: `CNPJ 08.850.613/0001-20` at <https://www.credelesc.coop.br/> → BCB row 369 (`CECM EMPR CENT ELÉTRICAS/SC`).
- Credifoz: `CNPJ 09.512.539/0001-02` at <https://www.credifoz.coop.br/> → BCB row 174 (`CC DA FOZ DO RIO ITAJAÍ AÇU`).

Viacredi's own site confirms it is "cooperativa de crédito do Sistema Ailos" (<https://www.viacredi.coop.br/>). Its CNPJ 82.639.451/0001-38 matches ISPB 82639451 in the BCB list.

**Why the distinction matters for DREX.** The receipt/statement header is expected to name the singular cooperative or the Ailos brand, while the `endToEndId` agent segment is the ISPB of whichever participant generated the id. BCB's Open Finance specification allows the agent segment to be the **direct or the indirect** participant's ISPB
(<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_payment_initiation_-_open_finance_brasil/5.0.0.yaml>, `EndToEndIdWithoutRestriction`). So a Viacredi account can legitimately produce an `E82639451…` id even though the central is the direct SPI participant. Do not collapse all Ailos accounts to `05463212`, and do not derive the account's ISPB from the receipt's institution line. A public Ailos receipt sample that would settle which ISPB appears was not found (§5, §9).

### 1.2 Segments

Ailos serves **personal and company** accounts:

- The site has separate `Para Você` (PF) and `Para o Seu Negócio` (PJ) menus with Conta Corrente, Pix, Cartões, Crédito, etc. (<https://www.ailos.coop.br/>; <https://www.ailos.coop.br/para-voce/pix>; <https://www.ailos.coop.br/para-seu-negocio/pix>).
- The PJ Pix FAQ defines the company segment explicitly: "pessoas jurídicas (**MEI, empresas, autônomos e produtores rurais**)" (<https://www.ailos.coop.br/para-seu-negocio/pix>).
- The Open Finance directory registers the central as `Size: COOP`, flagged `Cooperativas de Crédito Singulares, Centrais e Confederações` (<https://data.directory.openbankingbrasil.org.br/participants>).

MEI is therefore inside the published company segment. The API documentation does not repeat "MEI", but the product page does.

---

## 2. Banco Central API Pix (receiving side)

### 2.1 Offering and who can use it

Ailos offers **API Pix Cobrança** ("Pix Varejo"), aimed at receiving Pix with QR Code. The product page places it under "Para o Seu Negócio" and says: "Gere cobranças com QR Code usando a API Pix" and "Cadastre sua chave CNPJ nas Cooperativas Ailos"
(<https://www.ailos.coop.br/para-seu-negocio/pix>). The technical manual is public:
**`Api Pix Cobrança — Ailos Foundation, Versão 3.6 — Fevereiro 2025`**,
<https://www.ailos.coop.br/wp-content/uploads/2025/06/Documentacao-API-de-Pix-Cobranca-Desenvolvedor-.pdf>
(113 pages; sha256 `3f970faa24ac3aab08c9a5f99ef1eb6b77d003da3cb66953fbae138df4ac07f9`).
An older v3.4 (Aug 2023) is still hosted by Viacredi:
<https://www.viacredi.coop.br/wp-content/uploads/2023/08/Documentacao-API-de-Pix-Cobranca-Desenvolvedor-3.4-V.Site_.pdf>.
The same v3.6 PDF is mirrored by Credifoz and Únilos (identical sha256):
<https://www.credifoz.coop.br/wp-content/uploads/2025/06/Documentacao-API-de-Pix-Cobranca-Desenvolvedor-.pdf>,
<https://www.unilos.coop.br/wp-content/uploads/2025/06/Documentacao-API-de-Pix-Cobranca-Desenvolvedor-.pdf>.

**Who:** the published product is **company** (PJ). The manual speaks of "todo cooperado" but the onboarding artifacts are a supplier ("fornecedor") and the PJ product page requires a CNPJ key. No personal (CPF) API product is published; personal customers use the app/internet banking. MEI is inside the published PJ segment, but the API manual does not repeat that; see §9.

### 2.2 Credentials, OAuth scopes and certificates

The manual's "Jornada de Adesão" (v3.6 §3) is the authoritative process
(<https://www.ailos.coop.br/wp-content/uploads/2025/06/Documentacao-API-de-Pix-Cobranca-Desenvolvedor-.pdf>):

1. **Supplier registration.** Every cooperado using API Pix Cobrança must first be linked to a **fornecedor** registered at Ailos. The fornecedor is "Proprietário da aplicação que vai executar a integração do sistema do cooperado com o sistema da Ailos" (§3.1). One client certificate per environment (homologação and produção).
2. **Credentials.** The cooperado contacts the cooperative and sends the supplier's data (name, CNPJ/CPF, contact) plus the application's purpose and endpoints. The cooperative returns `Client_Id` and `Client_Secret` (§3.2). There is no self-service portal.
3. **mTLS certificate.** The client certificate must be valid and issued by one of: **AC Certisign, AC Soluti, AC Serasa, AC Valid, AC Safeweb, AC CNDL, AC OAB, AC Online, Serpro, Fenacon, AC LINK RFB** (§3.3). A certificate from another AC requires a ticket: "Portal de serviços AILOS -> TI -> Segurança cibernética -> WAF -> Criar regra".
4. **Fingerprint registration.** For homologação and produção, send screenshots of the fingerprint, issuance date and validity dates to **`homologacaocobranca@ailos.coop.br`**. Any certificate change must be sent at least **5 business days** in advance. The 2025 Ailos e-mail quoted on the ACBr forum adds that the **software house's** fingerprint must be registered and that the **client company's** certificate must be sent on every call
   (<https://www.projetoacbr.com.br/forum/topic/82898-pix-ailos-ajustes-conforme-nova-documenta%C3%A7%C3%A3o-t%C3%A9cnica-022025/>).

**Token endpoint** (§6.1.1):

```
POST https://pixcobranca-h.ailos.coop.br/qa/ailos/pix-cobranca/api/v1/client/connect/token
Content-Type: application/x-www-form-urlencoded

Client_Id=...&Client_Secret=...&scope=cob.read cob.write pix.read pix.write
```

Response: `access_token` (JWT), `expires_in` (seconds; example 3600), `token_type` (`Bearer`), `scope` (example `api-ailos-pix-cobranca`). The certificate, key and root must be presented on **every** request, not only the token call (§3.3). `Authorization: Bearer <token>` on all service calls.

**Scopes** (§3.3 and each endpoint):
`cob.write`, `cob.read`, `pix.write`, `pix.read`, `qrcode.write`, `qrcode.read`.
The webhook endpoints use the same bearer token; the manual enumerates only the six scopes above and does not assign a separate `webhook.read`/`webhook.write` scope (the BCB reference API has those scopes). This is an OAuth-scope deviation; it is not a callback-payload deviation, so it is not listed in the JSON `payload_deviations`.

### 2.3 Base URLs and sandbox

- **Homologação (sandbox):** `https://pixcobranca-h.ailos.coop.br/qa/ailos/pix-cobranca/api/v1/...` — every example in v3.6 uses this host and the `/qa/` prefix.
- **Produção:** `https://pixcobranca.ailos.coop.br/ailos/pix-cobranca/api/v1/...`. The v3.6 PDF still prints only the homolog host; the production host comes from the Ailos change e-mail quoted on the ACBr forum (April 2025) and from the v3.5 changelog entry "atualização da url base" (v3.6 §2, p. 4). Treat the production host as **confirmed by the institution's migration notice, not by the PDF examples**; verify it in the onboarding ticket.

The host `pixcobranca.ailos.coop.br` resolves and answers with a TLS "certificate required" alert when called without a client certificate, consistent with mTLS
(`curl -sS https://pixcobranca.ailos.coop.br/` → `OpenSSL SSL_read: ... tlsv13 alert certificate required`). The same is true of `pixcobranca-h.ailos.coop.br`. There is no public unauthenticated sandbox or self-service signup.

### 2.4 Received-Pix list endpoint (`GET /pix`)

The manual has a **list endpoint for received Pix** (§6.6.1, p. 91):

```
GET https://pixcobranca-h.ailos.coop.br/qa/ailos/pix-cobranca/api/v1/pix
  ?inicio=2021-10-15&fim=2022-10-15
  &txId=&txIdPresente=&devolucaoPresente=&cpf=&cnpj=
  &paginacao.paginaAtual=0&paginacao.itensPorPagina=100
Authorization: Bearer <token>
```

- `inicio`, `fim` are **required**, typed `Date` and shown as `YYYY-MM-DD` (not RFC 3339 datetime).
- Optional filters: `txId`, `txIdPresente` (Boolean), `devolucaoPresente` (Boolean), `cpf`, `cnpj` (debtor), `paginacao.paginaAtual`, `paginacao.itensPorPagina`.
- Response envelope: `{"parametros": {...}, "pix": [...]}`. The Pix object fields are:
  `endToEndId`, `txId`, `valor`, `componentesValor` (`original`, `saque`, `troco`), `chave`, `horario`, `infoPagador`, `devolucoes[]`.
  Each `devolucoes[]` item: `id`, `rtrId`, `valor`, `horario{solicitacao,liquidacao}`, `status`.
- There is **no payer name, payer document or payer bank** in the response. This mirrors the BCB `Pix` schema and means the list cannot supply DREX's `counterparty` fields.
- **Maximum window and retention are not published.** The manual gives no limit, no retention statement and no pagination maximum; the example uses a one-year window (`2021-10-15` to `2022-10-15`) and `itensPorPagina: 100`. The response pagination object includes `quantidadeDePaginas` and `quantidadeTotalDeItens` (some examples typo it as `quantideDePaginas`). See §9.

### 2.5 Webhook registration and callback

**Registration** (§6.8):

| Operation | Endpoint | Body / params |
|---|---|---|
| Configure/replace | `PUT /webhook/{chave}` | `{"webHookUrl": "https://pix.example.com/api/webhook/"}` |
| Retrieve | `GET /webhook/{chave}` | returns `webhookUrl`, `chave`, `criacao` |
| Cancel | `DELETE /webhook/{chave}` | — |
| List | `GET /webhook?inicio=&fim=&paginacao.paginaAtual=&paginacao.itensPorPagina=` | returns `parametros` + `webHooks[]` |

Note the **capital H** in `webHookUrl` in the request schema and in the list response (`webhooks.webHookUrl`); the GET example prints `webhookUrl` lowercase. The BCB reference schema uses lowercase `webhookUrl`. This is a real registration-body deviation to code for if DREX ever configures the webhook. Registration is **per Pix key**, as in the BCB model. The key must be a DICT key belonging to the receiver; the manual does not restate the error codes.

**Callback:** the v3.6 manual documents **only the registration endpoints**. It does **not** document:

- the callback path (BCB standard is `{webhookUrl}/pix`);
- the callback body/envelope (BCB standard is `{"pix":[...]}`);
- callback authentication (BCB standard says mTLS; the manual does not mention a client certificate, IP allowlist, header token or HMAC for the callback);
- retry count, backoff, timeout, ordering or the expected response code;
- whether only Pix with a `txid` trigger it, or whether refunds re-trigger it.

This is the single largest unknown for a DREX receiver. The BCB reference behavior is known and is documented in the repository (`docs/research/bcb-pix-api.md` §3–§4), but Ailos does not confirm it. Plan to capture one real callback and record the path, headers and body before enabling ingestion. See §9.

**Documented payload deviations / documentation defects** (all from the v3.6 PDF):

1. `webHookUrl` (capital H) in `PUT /webhook/{chave}` and in the list response, versus BCB `webhookUrl`.
2. `txId` (capital I) in the `GET /pix` response and filters, versus BCB `txid`.
3. `GET /pix` example returns `endToEndId` as `0CF87FCBA1254EB990A987675176290D` — 32 hex characters, **no leading `E`**. The field description says "Id fim a fim"; this is likely a fictitious sample, but a parser must not require the `E` prefix from Ailos examples.
4. `pix.valor` is typed `String` and the example is `20,5` (comma decimal), while the BCB schema uses a dot decimal string (`20.50`). Treat the value as a locale-formatted string and normalize both `,` and `.`.
5. `parametros.paginacao` is described as `String` in the output table but is an object in the examples; `quantideDePaginas` is misspelled in some examples (`quantidadeDePaginas` elsewhere).
6. `pix.devolucoes[].horario` is an object with `solicitacao` and `liquidacao`, not a single timestamp.
7. The callback envelope is not documented, so a different envelope cannot be excluded.

No extra payer fields, no renamed `endToEndId`, and no different callback path suffix are documented.

---

## 3. Pix sent by the account holder

No proprietary sent-Pix API is published by Ailos. The API Pix Cobrança manual covers only **receiving**: cobranças, received-Pix list, refunds and webhooks (§6 "Serviços"). The Ailos "Pagamentos e Recebimentos" page describes outgoing Pix/TED as operations in **Conta Online** or by **Transferência por Arquivo**, not as an API
(<https://www.ailos.coop.br/para-seu-negocio/pagamentos-e-recebimentos>). The only published integration products are "API Cobrança Bancária" (boletos/BolePix) and "Pix" (receiving), and the page says to contact the cooperative for integration details.

The one API that does report outgoing Pix with an `endToEndId` is **Open Finance payment initiation**:

- The Open Finance directory lists the central with role **`PAGTO` Active** and API families `payments-consents`, `payments-pix`, `payments-pix-recurring-payments`, `payments-pix-recurring-payments-automatic`, `payments-recurring-consents`, `payments-recurring-consents-automatic`, all **5.0.0 / 2.2.1** (<https://data.directory.openbankingbrasil.org.br/participants>).
- Endpoints published in the directory: `POST/GET https://mtls-auth.openfinance.ailos.coop.br/open-banking/payments/v5/consents`, `.../consents/{consentId}`, `.../consents/{consentId}/pix/payments`, and `.../payments/v5/pix/payments`, `.../pix/payments/{paymentId}` (same directory entry).
- The Open Finance payment object carries `endToEndId` (required, 32 chars, `^E[0-9A-Z]{8}[0-9]{12}[a-zA-Z0-9]{11}$`) in the payment request/response
  (<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_payment_initiation_-_open_finance_brasil/5.0.0.yaml>, schema `EndToEndId`; the directory's `payments-pix` resource). The `paymentId` is explicitly different from the `endToEndId` (same spec).
- This API is for **licensed payment initiators**, not for the account holder or an unlicensed aggregator. Ailos is the **detentora** (debtor PSP) in this flow. There is **no list/history endpoint**: the initiator looks up one payment by `consentId`/`paymentId` that it already holds. The 5.0.0 spec defines **no callbacks/webhooks** for payment status (grep for `callbacks`/`webhook` in the spec returns none), so status is polled.
- The directory exposes no `accounts` API family for Ailos (§6), so this is payment-only.

**For DREX:** there is no practical proprietary path to enumerate historical outgoing Pix. Outgoing Pix must come from receipts (image) or the PDF statement, neither of which is guaranteed to carry the `endToEndId` (§4, §5). Open Finance payment initiation is not usable without becoming a licensed initiator and only covers payments initiated through that consent, not the customer's ordinary app payments.

---

## 4. Statement (extrato) API

No statement API is published. The Ailos API catalogue visible in public material contains **API Pix Cobrança** and **API Cobrança Bancária** (boletos/BolePix); there is no "Extrato", "Conta Corrente" or "Saldo" API in the Pix manual or the payments/receiving product page
(<https://www.ailos.coop.br/para-seu-negocio/pagamentos-e-recebimentos>; <https://www.ailos.coop.br/para-seu-negocio/pix>).
The app and internet banking do provide statements: the app description lists "Consulte saldo, extrato e lançamentos futuros" and "Extrato e comprovantes"
(<https://play.google.com/store/apps/details?id=br.coop.cecred.cecredmobile&hl=pt-BR>; <https://www.ailos.coop.br/aplicativos>).

**What the PDF statement contains.** The public open-source converter `jeanvieir4/conversor-pdf-para-ofx` implements a dedicated `parse_ailos` for Ailos/Viacredi and a separate `parse_civia` for Civia, with notes saying the cooperative name appears in the header and that Civia uses a different report layout generated by "Schema"
(<https://github.com/jeanvieir4/conversor-pdf-para-ofx>, `bancos.py` `parse_ailos` and `parse_civia`; `CONTEXTO_PROJETO.md` lines about Ailos/ViaCredi and Civia). The Ailos/Viacredi row pattern is:

```
DD/MM/AAAA  <histórico>  <documento>  <valor>  <saldo>
```

with `SALDO ANTERIOR` and `TOTAL` excluded. The `documento` column is a short document number (or the word `Pix`), **not** a 32-character `endToEndId`. The description is free text such as `PIX RECEB.OUTRA IF` / `PIX ENVIADO ...`. Civia's layout is `DD/MM/AAAA Histórico Documento D/C Valor [Saldo]` (and a second "EXTRATO ESPECIAL" variant with a 2-digit year).

**Fields and E2E:** the statement row has date, free-text description, document number, amount and balance. As parsed from real samples, it does **not** carry the `endToEndId` and does not carry structured counterparty name/document/bank; a counterparty name may appear inside the free-text description. This is evidence from a third-party parser built on real samples, not an official schema, so the JSON records both fields as `unknown` rather than asserting a negative. The app's internal transaction models do have `EndToEnd`/`EndToEndId` fields for Pix operations (APK v2.68.1 strings/smali), but that is the app's API, not a published statement API.

**Who may use it:** statements exist for PF and PJ accounts. There is no public statement API and no documented history depth. See §9.

---

## 5. Receipts

### 5.1 How the app shares a receipt

The Ailos app has a "Comprovantes" area with "Ver comprovante", "Salvar comprovante" and "Compartilhar comprovante"; the app strings say "Comprovante salvo na sua galeria" and "Selecione um ou mais comprovantes para compartilhar"
(APK v2.68.1 `res/values/strings.xml`, package `br.coop.cecred.cecredmobile`; APK obtained from <https://d.apkpure.com/b/APK/br.coop.cecred.cecredmobile?version=latest>, version `2.68.1`, versionCode `22396`, per `manifest.json`).

The share implementation is an **image**, not a PDF:

- `ReceiptUtils$Companion.e(String)` builds the filename `"Ailos Comprovante - " + protocol + " - " + nanoTime + ".png"` (smali `.../presentation/transactions/helper/ReceiptUtils$Companion.smali`).
- `FileUtil.convertBitmapToFile` compresses a `Bitmap` as **JPEG** (`Bitmap.CompressFormat.JPEG`) and the share utility uses `ShareFileType.IMAGE` (`.../infrastructure/util/FileUtil.smali`, `.../infrastructure/util/ShareUtil.smali`, `PixPaymentQRCodeDialog.smali`).
- `ReceiptDTO` carries `protocol`, `transactionType`, `transactionDate`, `description`, `value`, `details: List<KeyValueDTO>`, `docNumber`, `pixReceipt`, `pixReceiptType` (`PixReceiptTypeEnum`: `GENERAL`, `PURCHASE`, `PAYBACK`) — i.e. the receipt content is a set of key/value rows plus a protocol, rendered to a bitmap.

So the practical share form for DREX is **`image`** with no text layer: the filename is `.png`, the receipt screen downloads a binary `ResponseBody` and shares it as `ShareFileType.IMAGE`, and the app also has a bitmap-to-JPEG conversion path. The downloaded receipt's exact MIME (PNG or JPEG) was not confirmed, so the JSON records only `image`.

### 5.2 Labels and the endToEndId

The app's internal model names the field `EndToEnd` / `EndToEndId` (`PixReportRequestDTO(endToEnd=...)`, `getEndToEndId`, `setEndToEndId`; APK strings). The **UI label printed on the receipt image** was not recovered: the receipt layout uses generic sections ("Identificação do comprovante") and the key/value rows are dynamic (`ReceiptDTO.details`). No public receipt image or PDF was found in the Ailos/Viacredi help pages, press material or app screenshots (the Play Store screenshots are marketing screens, OCR shows no receipt). Therefore the exact label (`EndToEndId`, `ID da transação`, `Autenticação`, etc.) is **unknown** and must be captured from a real receipt before writing the parser.

The app's receipt is fetched from the backend by `GetReceiptRequest(type, transactionType, protocol, docNumber, pixReceipt)`; `pixReceipt` is a Boolean and `pixReceiptType` is 0/1/2. This suggests the receipt is generated from transaction metadata, not from a bank-signed PDF.

### 5.3 E-mail receipts and published samples

No official page says Ailos e-mails Pix receipts. The app is the documented channel ("Acesse o comprovante no App Ailos ou confira o extrato da sua conta corrente", string in the APK). No real sample layout is published by Ailos/Viacredi; searches of the official sites, blog and app screenshots found none. See §9.

`docs/research/receipt-layouts.md` does not contain Ailos/Viacredi; nothing to verify or extend there beyond this section.

---

## 6. Open Finance

**Is Ailos a data transmitter for accounts?** The Open Finance Brasil directory entry for `CENTRAL AILOS` (`OrganisationId f7817b3c-c319-575f-8896-727c1b12cfda`, `RegistrationId 05463212`, status Active) lists:

- Roles: **`CONTA` Active** (`RegistrationId 05463212-OBB-DADOS`), **`PAGTO` Active** (`05463212-OBB`), **`DADOS` Inactive**.
- API families on its single authorisation server (`https://auth.openfinance.ailos.coop.br/of-auth/realms/ailos/.well-known/openid-configuration`): `enrollments` 2.3.0, `payments-consents` 5.0.0, `payments-pix` 5.0.0, `payments-pix-recurring-payments` 2.2.1, `payments-pix-recurring-payments-automatic` 2.2.1, `payments-recurring-consents` 2.2.1, `payments-recurring-consents-automatic` 2.2.1.
- **No `accounts`, `credit-cards`, `loans` or other data-sharing API family.**

Source: <https://data.directory.openbankingbrasil.org.br/participants> (entry above). The authorisation server's OpenID discovery document is public.

Interpretation: Ailos participates in Open Finance primarily as a **payment initiator/detentora for payments** and as a consumer of other institutions' data in its own app ("integrar contas de outras instituições ao App Ailos", "Trazer dinheiro")
(<https://www.ailos.coop.br/open-finance>). The directory's `CONTA` role is active, but the absence of an `accounts` API family means third parties cannot read Ailos account/transaction data through the published Open Finance APIs. `DADOS` is inactive. For DREX's purpose there is no usable account-data transmitter path, but because the `CONTA` role is Active the JSON records `data_transmitter` as `unknown`, not `no`.

**Aggregators.** The wave's aggregator coverage table (built 2026-12-07 from each vendor's published institution list) contains **no Ailos or Viacredi row** in any of the eight aggregators with developer APIs:

| Aggregator | Published institutions | Ailos/Viacredi? | Source |
|---|---|---|---|
| Pluggy | 142 OF institutions/contexts | no row | <https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage> |
| Belvo | 29 OF | no row | <https://developers.belvo.com/products/aggregation_brazil/aggregation-brazil-institutions> |
| Klavi | 70 OF | no row | <https://docs.klavi.ai/connect/participant-institutions> |
| Celcoin | 0 parsed | no row | <https://developers.celcoin.com.br/docs/listar-marcas-no-open-finance> |
| Openi4Devs (Openi/GARGO) | 0 parsed | no row | <https://developer.openi.com.br/docs/openfinance/connectors/list-connectors> |
| Lina (Data Link) | 0 parsed | no row | <https://lina-itp.readme.io/reference/listinstitutions> |
| Iniciador | 0 parsed | no row | <https://iniciador.com.br/produtos/dados-bancarios> |
| Tecnospeed PlugBank | 136 OF | no row | <https://atendimento.tecnospeed.com.br/hc/pt-br/articles/35369165374871-Bancos-Dispon%C3%ADveis-para-Extratos-Open-Finance> |

Pluggy's page mentions an "Ailos participant page" only as a generic example of the official directory, not as a supported connector; its 142-row coverage table has no Ailos connector. The same is true of the other lists. This is consistent with the missing `accounts` API. Absence from a vendor list is not proof that no private/custom connector exists; see §9.

---

## 7. Cost and friction

Published facts:

- **Pix PF is free**: "O Pix é gratuito para Pessoa Física, não há tarifa para realizar transferências" (<https://www.ailos.coop.br/para-voce/pix>).
- **Pix PJ is charged**: "Diferente das transações Pix pessoa física, as transações Pix para empresas são cobradas, mas com um custo bem mais baixo... confira na tabela de tarifas da sua cooperativa" (<https://www.ailos.coop.br/para-seu-negocio/pix>). The same page markets "Pix Ilimitado — todas as transações via Pix que seu negócio precisar são ilimitadas". Read together, the number of transactions is unlimited but each PJ transaction is tariffed per the cooperative's table; the table itself is not published on the site.
- **No API price, setup fee, minimum volume or SLA is published** for API Pix Cobrança. The manual describes only the technical onboarding; commercial terms are with the cooperative.
- **Friction is high and manual**: supplier registration at Ailos, cooperative-issued `Client_Id`/`Client_Secret`, a client certificate from a short list of ACs (or a WAF ticket for another AC), fingerprint + validity dates sent to `homologacaocobranca@ailos.coop.br`, a new submission at least **5 business days** before any certificate change, and a separate homologação/produção certificate. There is no self-service portal.
- **Sandbox**: yes, but only after the supplier/cooperative onboarding; host `pixcobranca-h.ailos.coop.br/qa/...`. No public test credentials.
- **Production**: host `pixcobranca.ailos.coop.br/ailos/...`; the migration notice quoted on the ACBr forum says calls without the registered certificate/fingerprint are blocked. No published time-to-production SLA.
- **Cobrança Bancária (boleto/BolePix)** is a separate API portfolio with webhooks; the public page only says "API Cobrança Bancária" and directs the customer to the cooperative, so its sandbox and pricing were not confirmed: <https://www.ailos.coop.br/para-seu-negocio/pagamentos-e-recebimentos>.

**Bottom line:** there is no published per-call price; the real cost is the cooperative relationship, the supplier registration and the certificate lifecycle.

---

## 8. What DREX would need for this institution

### 8.1 Best available path today

**Personal account (PF):** no API. Use the app's **image receipts** (share sheet / gallery) for individual Pix, plus the **PDF statement** (app/internet banking) for the month. Neither is guaranteed to carry the `endToEndId`; the third-party statement parser shows no E2E field (the JSON therefore records it as `unknown`), and the receipt label is unverified. Open Finance cannot read Ailos accounts (no `accounts` API; no aggregator lists it). DREX's share-sheet/OCR path is the only current route, and the E2E identity will often be missing.

**Company account (PJ):** contract **API Pix Cobrança** through the cooperative for **received** Pix. Use `GET /pix` as the source of truth (it includes Pix without `txid`), with the webhook as a low-latency hint once its callback contract is confirmed. The API gives `endToEndId`, `valor`, `horario`, `txId`, `chave`, `infoPagador` and `devolucoes[]`, but **no counterparty**. Outgoing Pix has no proprietary API; use receipts and the PDF statement for reconciliation. Open Finance payment initiation is not a DREX path (licensed initiators only).

### 8.2 Concrete work items

1. **Receipt parser / OCR:** accept **image** receipts (PNG/JPEG), not PDF text. The app filenames are `Ailos Comprovante - <protocol> - <nanoTime>.png`; run on-device/server OCR. Parse the dynamic key/value rows (`ReceiptDTO.details`), `protocol`, `transactionType`, date, value, `docNumber`, `pixReceipt`/`pixReceiptType`. Add the E2E label only after capturing a real receipt; do not assume `ID da transação`.
2. **Webhook receiver (blocked on evidence):** serve the callback path Ailos actually calls (BCB default `{webhookUrl}/pix` is unconfirmed). Accept the standard `{"pix":[...]}` envelope tentatively, preserve unknown fields in `raw`, and log path/headers/body for one real callback. Authentication is undocumented: do not assume HMAC or a static header; be ready for mTLS and/or an IP allowlist.
3. **Poller against `GET /pix`:** `GET https://pixcobranca.ailos.coop.br/ailos/pix-cobranca/api/v1/pix?inicio=YYYY-MM-DD&fim=YYYY-MM-DD&paginacao.paginaAtual=0&paginacao.itensPorPagina=100`, mTLS + Bearer. Map `pix[].endToEndId → e2e_id`, `valor` (normalize comma/dot decimal) `→ amount_cents`, `horario → occurred_at`, `txId`, `chave`, `infoPagador`, `devolucoes[]` (`id`, `rtrId`, `valor`, `horario.solicitacao/liquidacao`, `status`). Leave `counterparty` empty. Make the window and retention configurable; neither is published.
4. **OAuth client:** `POST /client/connect/token` with form fields `Client_Id`, `Client_Secret`, `scope`; scopes `cob.read/write`, `pix.read/write`, `qrcode.read/write`; cache the token for `expires_in` (example 3600 s); send the client certificate/key/root on every request.
5. **Webhook registration (if DREX configures it):** `PUT /webhook/{chave}` with body key **`webHookUrl`** (capital H), `GET`/`DELETE /webhook/{chave}`, `GET /webhook` list; one registration per Pix key.
6. **Sent Pix:** do not build a proprietary adapter; none exists. If an Open Finance payment-initiation integration is ever considered, it requires being a licensed initiator, uses the directory's `payments-*` APIs, carries `endToEndId`, and has no list/history endpoint. Otherwise rely on receipts/statement and mark the entry `unconfirmed`.
7. **Statement adapter (reconciliation only):** parse the Ailos/Viacredi PDF rows `DD/MM/AAAA <histórico> <documento> <valor> <saldo>` and the separate Civia layout; do **not** mint an `e2e_id` from a row. Use it for amounts, dates and counterparty hints only.
8. **Identity:** store the **singular cooperative's ISPB** (the 13 values in §1.1; the JSON `ispb` array also carries the central `05463212` because it is the direct Pix participant and the Open Finance organisation), and keep the central as a separate entity. Do not derive the account ISPB from the receipt header, and do not assume the E2E agent segment until a real receipt settles it.
9. **Onboarding runbook:** for each company account, register the software supplier with the cooperative, obtain `Client_Id`/`Client_Secret`, issue a certificate from an accepted AC, send fingerprint + validity dates to `homologacaocobranca@ailos.coop.br` (5 business days for changes), test on `pixcobranca-h.../qa/...`, then request production. Record the cooperative's tariff table for PJ Pix.

---

## 9. Unverified

- **Webhook callback body, envelope, path suffix, authentication and retry policy.** The v3.6 manual documents only `PUT/GET/DELETE /webhook/{chave}` and `GET /webhook`; no callback payload or auth. BCB standard is `POST {webhookUrl}/pix`, `{"pix":[...]}`, mTLS, no HMAC, SLA per PSP, but Ailos does not confirm it.
- **Maximum `GET /pix` window and retention period.** Not published; the manual only shows examples (including a one-year window) and pagination.
- **Maximum `paginacao.itensPorPagina`** and whether large windows are rejected.
- **Whether a personal (CPF) account can contract API Pix Cobrança.** The product page is PJ-only; the manual says "cooperado" without a segment restriction.
- **Whether MEI is explicitly eligible for the API** (the PJ FAQ includes MEI, the API manual does not repeat it).
- **The exact UI label of the `endToEndId` on the receipt image.** The app model uses `EndToEnd`/`EndToEndId`; the rendered label was not recovered.
- **Whether Ailos e-mails Pix receipts.** No official statement found; the app is the documented channel.
- **A public Ailos/Viacredi receipt sample.** None found in official pages, blog, press or app screenshots, so the JSON records `sample_published` as `unknown` rather than `no`.
- **Whether a statement API exists internally.** No public API found; only app/internet-banking PDF statements. The PDF layout evidence comes from a third-party parser, not an official schema.
- **Whether the E2E agent segment is the singular cooperative's ISPB or the central's `05463212`.** No public receipt sample found; BCB allows either direct or indirect participant.
- **Official production base URL.** v3.6 prints only the homolog host; `pixcobranca.ailos.coop.br` comes from the Ailos migration e-mail quoted on the ACBr forum and the v3.5 changelog.
- **Open Finance data-transmitter status.** The directory has `CONTA` Active but no `accounts` API family and `DADOS` Inactive; there is no usable account-data path for DREX, but because `CONTA` is Active the role semantics are not fully reconcilable from the public entry, so the JSON keeps `data_transmitter` as `unknown`.
- **Whether Open Finance payment initiation covers both personal and company Ailos accounts.** The directory lists the `payments-*` APIs but does not state the customer segments in the entry.
- **Whether Ailos exposes an Open Finance payment-status webhook.** The payment-initiation 5.0.0 spec defines no callbacks, but a separate webhook API family for the institution was not checked.
- **Aggregator support.** None of the eight published lists has Ailos/Viacredi; a private/custom connector cannot be excluded.
- **Acredicoop.** Incorporated into Viacredi in 2026; no separate ISPB row remains. Its former customers' ids/accounts are expected to be Viacredi's, but this was not tested.
- **App reverse-engineering evidence** is version-specific (v2.68.1). A later app build may change labels or share format.

---

## 10. Source index

Primary:

1. Ailos — API Pix Cobrança v3.6 (Feb 2025), official PDF: <https://www.ailos.coop.br/wp-content/uploads/2025/06/Documentacao-API-de-Pix-Cobranca-Desenvolvedor-.pdf>
2. Ailos — Pix PJ page (segments, API, costs): <https://www.ailos.coop.br/para-seu-negocio/pix>
3. Ailos — Pix PF page (free PF, app/internet banking): <https://www.ailos.coop.br/para-voce/pix>
4. Ailos — payments/receiving page (no sent-Pix API; Cobrança Bancária): <https://www.ailos.coop.br/para-seu-negocio/pagamentos-e-recebimentos>
5. Ailos — system/cooperatives page: <https://www.ailos.coop.br/sistema-ailos/sobre#cooperativas>
6. Ailos — Open Finance page: <https://www.ailos.coop.br/open-finance>
7. Ailos — apps page: <https://www.ailos.coop.br/aplicativos>
8. BCB — active Pix participants, 2026-12-07: <https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix_pdf/lista-participantes-instituicoes-em-adesao-pix-20261207.pdf>
9. Open Finance Brasil — participants directory: <https://data.directory.openbankingbrasil.org.br/participants>
10. Open Finance Brasil — payment initiation 5.0.0: <https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_payment_initiation_-_open_finance_brasil/5.0.0.yaml>
11. Ailos/Viacredi — cooperative footers for CNPJ: <https://www.acentra.coop.br/>, <https://www.credelesc.coop.br/>, <https://www.credifoz.coop.br/>, <https://www.viacredi.coop.br/>
12. ACBr forum — Ailos production URL/fingerprint notice (April 2025): <https://www.projetoacbr.com.br/forum/topic/82898-pix-ailos-ajustes-conforme-nova-documenta%C3%A7%C3%A3o-t%C3%A9cnica-022025/>
13. Google Play — Ailos app description/version: <https://play.google.com/store/apps/details?id=br.coop.cecred.cecredmobile&hl=pt-BR>
14. APK — `br.coop.cecred.cecredmobile` v2.68.1 (versionCode 22396), downloaded from <https://d.apkpure.com/b/APK/br.coop.cecred.cecredmobile?version=latest>; strings/smali cited inline.
15. Third-party statement parser — `jeanvieir4/conversor-pdf-para-ofx`: <https://github.com/jeanvieir4/conversor-pdf-para-ofx> (`bancos.py`, `ofx_export.py`, `CONTEXTO_PROJETO.md`).
16. Aggregator coverage table — `/fast/scratch/drex/banks/_aggregator-coverage.json`; per-vendor URLs in §6.

Repository context (read-only):

- `server/data/participants.json` (14 Ailos ISPBs).
- `docs/research/bcb-pix-api.md` (BCB callback standard, `GET /pix` semantics).
- `docs/research/open-finance-participation.md` (OF roles).
