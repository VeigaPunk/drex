# Agibank — DREX compatibility reconnaissance

**Date:** 2026-12-08  
**Target:** Banco Agibank S.A. (brand: Agibank / Agi; app package `br.com.agipag.app`)  
**Scope:** one institution, read-only on the DREX repository. All checks below were performed against public endpoints and public documents. No Agibank customer credentials were used.

## Summary (five lines)

1. **Identity:** one relevant legal entity, **BANCO AGIBANK S.A. / BCO AGIBANK S.A.**, ISPB **10664513**, CNPJ **10.664.513/0001-50**, COMPE **121**. The “Agi” brand resolves to the same organisation in the Open Finance directory.
2. **BCB API Pix:** no public documentation, onboarding page, scopes or developer portal. A dedicated Pix host pair exists (`pix.agibank.com.br`, `pix-h.agibank.com.br`) with an EV certificate for Banco Agibank, but every tested path returns a CloudFront 403; this is evidence of a restricted Pix API, not proof of a customer-facing API Pix.
3. **Sent Pix:** the only documented machine API is Open Finance payment initiation: it returns `endToEndId` for payments created through the API, but has **no list/history endpoint** and no webhook. It does not report Pix sent from the Agibank app.
4. **Statement:** Agibank is an active Open Finance **accounts transmitter**; `GET /accounts/{accountId}/transactions` covers 12 months and returns counterparty document/bank/account, but **no `endToEndId`** and no structured counterparty name. There is no proprietary statement API. The app statement is limited to 90 days per query.
5. **Best available path today:** an accredited Open Finance receiver/aggregator using Agibank’s accounts API, plus manual app statement/receipt import as fallback. API Pix access must be negotiated with the bank; nothing public allows DREX to consume received or sent Pix with E2E today.

---

## 1. Identity and customer segments

| Item | Value | Source |
|---|---|---|
| Legal entity | **BANCO AGIBANK S.A.** (BCB spelling: **BCO AGIBANK S.A.**) | Open Finance directory entry `OrganisationName: BCO AGIBANK S.A.`, `LegalEntityName: BANCO AGIBANK S.A.`, `RegistrationId: 10664513` — <https://data.directory.openbankingbrasil.org.br/participants> |
| ISPB | **10664513** | Same directory entry; also `server/data/participants.json` line 1654 (`BCO AGIBANK S.A.`, ISPB `10664513`) and the BCB active Pix participants list, line 153: <https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix_pdf/lista-participantes-instituicoes-em-adesao-pix-20261204.pdf> |
| CNPJ | **10.664.513/0001-50** | Directory `RegistrationNumber: 10664513000150`; BCB active Pix list; PJ account conditions PDF: <https://static.agibank.com.br/web_public/site/CONDI%C3%87%C3%95ES+GERAIS+APLIC%C3%81VEIS+%C3%80+PROPOSTA+DE+ABERTURA%2C+MOVIMENTA%C3%87%C3%83O+E+MANUTEN%C3%87%C3%83O+DE+CONTA+DE+DEP%C3%93SITO+(CONTA+CORRENTE)+PESSOA+JUR%C3%8DDICA.PDF> |
| COMPE code | **121** | Agibank Pix receipt shown in the 2025 tutorial (“Agibank - 121”): <https://www.youtube.com/watch?v=an6yRORikUE&t=270s>; secondary confirmation: <https://multibanco.com.br/bancos/agibank/> |
| Brand / app | Agibank / Agi; Android package `br.com.agipag.app` | Google Play listing: <https://play.google.com/store/apps/details?id=br.com.agipag.app&hl=pt_BR&gl=BR>; the Open Finance public brand list shows both “Agi” and “Agibank”: <https://openfinancebrasil.org.br/quem-participa/> |
| Pix participation | Direct participant, **obrigatória**, account provider (“Provedor de Conta Transacional”), institution type “Banco Comercial” | BCB active Pix participants list, line 153: <https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix_pdf/lista-participantes-instituicoes-em-adesao-pix-20261204.pdf> |
| Open Finance organisation | `OrganisationId: b6e68e03-c85d-54e8-8649-6e9bf9bb5dd8`; one authorisation server branded “Agibank” | Directory entry and `AuthorisationServers[0].CustomerFriendlyName: Agibank` — <https://data.directory.openbankingbrasil.org.br/participants> |
| Open Finance auth server | Production issuer: `https://auth-sensedia.agibank.com.br/of-auth/realms/agibank`; API base host: `mtls-auth-sensedia.agibank.com.br` | Directory `AuthorisationServers[0].Issuer` and `ApiDiscoveryEndpoints` — same URL |

### Personal vs company

- **Personal: confirmed.** The current consumer site markets a free digital account, Pix, cards, payroll loans and FGTS loans: <https://agibank.com.br/conta-corrente>, <https://agibank.com.br/pix>, <https://agibank.com.br/emprestimo>.
- **Company: yes, but legacy/limited.** Agibank still publishes general conditions for a **pessoa jurídica current account** (PDF metadata creation date 2023-10-25): <https://static.agibank.com.br/web_public/site/CONDI%C3%87%C3%95ES+GERAIS+APLIC%C3%81VEIS+%C3%80+PROPOSTA+DE+ABERTURA%2C+MOVIMENTA%C3%87%C3%83O+E+MANUTEN%C3%87%C3%83O+DE+CONTA+DE+DEP%C3%93SITO+(CONTA+CORRENTE)+PESSOA+JUR%C3%8DDICA.PDF>. The 2022 FAQ also describes a PJ account (30 boletos/month, first four free): <https://static.agibank.com.br/web_public/site/faq.pdf>. Woovi’s November 2026 documentation explicitly says the Agibank current account used with its platform must be a **conta empresas / conta PJ**: <https://developers.woovi.com/docs/supported-banks/integration-supported-banks-banco-agibank>.
- **Caveat:** the current agibank.com.br sitemap contains no PJ/MEI/empresa page (`https://agibank.com.br/sitemap.xml`), and a 2018 Estadão report says Agibank suspended new PJ account openings: <https://www.estadao.com.br/economia/coluna-da-broad/agibank-suspende-por-tempo-indeterminado-aberturas-de-contas-pj/>. No current PJ acquisition page or PJ tariff table was found. Treat “company” as **existing/legacy PJ accounts**, not a confirmed self-service onboarding flow.

---

## 2. Banco Central API Pix — receiving side

### 2.1 What Agibank actually publishes

Agibank does **not** publish an API Pix developer portal, OpenAPI file, OAuth scope list, onboarding guide, sandbox registration page or webhook contract. The consumer site only describes Pix in the app: <https://agibank.com.br/pix>. The Open Finance directory entry has `DeveloperPortalUri: null` and `TermsOfServiceUri: null` for the Agibank authorisation server (which is the Open Finance server, not necessarily the Pix API): <https://data.directory.openbankingbrasil.org.br/participants>.

The only public trace of a Pix API is a dedicated host pair. Public DNS probes on 2026-12-08 also found no developer portal: `developers.agibank.com.br`, `dev.agibank.com.br`, `api.agibank.com.br` and `openbanking.agibank.com.br` do not resolve from this host; `api-gw.agibank.com.br` answers `404 {"statusCode":404,"message":"Resource not found"}` (an AWS API Gateway with no public route documented).

| Host | Observed behaviour (2026-12-08) | Evidence |
|---|---|---|
| `pix.agibank.com.br` | TLS certificate subject `CN=pix.agibank.com.br, O=BANCO AGIBANK S.A, serialNumber=10.664.513/0001-50`; issuer `GlobalSign GCC R3 EV TLS CA 2025`; validity 2025-12-17 to 2027-01-18. Every tested path returns `HTTP/2 403`, `server: CloudFront`, body “Request blocked”, `x-cache: Error from cloudfront`; no `WWW-Authenticate`; no client certificate requested. | `openssl s_client -connect pix.agibank.com.br:443`; `curl -D - https://pix.agibank.com.br/pix`; tested paths `/`, `/pix`, `/pix/v1/pix`, `/pix/v2/pix`, `/api/pix`, `/oauth/token`, `/.well-known/openid-configuration`. |
| `pix-h.agibank.com.br` | Same EV certificate pattern, CN `pix-h.agibank.com.br`; validity 2026-07-06 to 2027-01-21. Root and `/pix` also return CloudFront 403. | `openssl s_client -connect pix-h.agibank.com.br:443`; `curl -D - https://pix-h.agibank.com.br/`. |

**Interpretation:** the hosts and certificates are real and bank-owned, and the `-h` host looks like a homologation environment. The 403 looks like an edge/WAF block, not a normal API response; the TLS handshake at the edge did not request a client certificate, so this is not the BCB mTLS handshake being exercised. It is consistent with an IP allowlist, signed-URL/header gate, or internal-only distribution. It does **not** prove that Agibank offers the BCB API Pix to its customers, nor which customer segments can use it.

### 2.2 BCB standard baseline (for comparison only)

The BCB API Pix stable spec (2.10.0) defines the receiving-side API; Agibank-specific deviations cannot be verified, so the following is the standard, not an Agibank claim.

| Topic | Standard behaviour | Source |
|---|---|---|
| Webhook registration | `PUT /webhook/{chave}` with body `{"webhookUrl": "https://..."}`; `chave` must be a DICT key belonging to the recebedor; scope `webhook.write`. Only Pix associated with a `txid` are notified. | BCB OpenAPI 2.10.0, `/webhook/{chave}` and `WebhookSolicitado`: <https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml> |
| Callback URL | `POST {webhookUrl}/pix`; the OAS callback key is literally `{$request.body#/webhookUrl}/pix`. | Same spec, lines around 2057. |
| Callback auth | mTLS; the callback has `security: []` (no OAuth). No HMAC, signature header, IP allowlist, nonce or timestamp is defined. | Same spec, callback description: “Este serviço está protegido por uma camada de autenticação mTLS.” |
| Callback body | `{"pix": [ {endToEndId, txid?, valor, horario, componentesValor?, chave?, infoPagador?, devolucoes?}, ... ]}`. Required fields: `endToEndId`, `valor`, `horario`. | Same spec, `WebhookPixBody` and `Pix` schema. |
| Retry/SLA | No retry count, backoff, ordering, deduplication key or delivery guarantee is defined; the OAS says the callback SLA is defined by each PSP recebedor. | Same spec, callback description. |
| Received Pix list | `GET /pix` with **required** `inicio` and `fim`; filters `txid`, `txIdPresente`, `devolucaoPresente`, `finalidadeMED`, `cpf`, `cnpj`; OAuth `pix.read`. Page size `paginacao.itensPorPagina`: min 1, max **1000**, default **100**. | Same spec, `GET /pix`; parameter `itensPorPagina`. |
| Maximum window / retention | The OAS defines no maximum `inicio`–`fim` window and no retention period. Those are PSP-specific. | Same spec; `Inicio`/`Fim` are only `date-time` filters. |
| OAuth | client credentials + mTLS; relevant scopes `pix.read`, `webhook.read`, `webhook.write` (and `pix.write` only for refunds). | BCB spec `security` definitions; BCB manual: <https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf> |

### 2.3 Agibank conclusion for API Pix

| Question | Answer | Basis |
|---|---|---|
| Offered? | **unknown** | No docs/onboarding; host pair exists but returns 403. |
| To whom? | **unknown** | No PF/PJ/MEI scope published. |
| Webhook? | **unknown** | No Agibank webhook contract published. |
| Webhook auth? | **unknown** | BCB standard is mTLS; Agibank-specific IP allowlist/HMAC not documented. |
| Received list (`GET /pix`)? | **unknown** | Standard endpoint exists, but Agibank’s implementation is not documented/reachable. |
| Payload deviations? | **unknown** | No sample or spec from Agibank. |
| Sandbox? | **unknown** | `pix-h.agibank.com.br` exists but is not publicly reachable or documented. |
| Docs URL? | **none public** | No developer portal on agibank.com.br; `DeveloperPortalUri` is null in the Open Finance directory. |

**Do not assume** that because Agibank is a mandatory Pix participant it exposes API Pix to DREX. The BCB spec is a standard; each PSP’s contract and product scope decide availability.

---

## 3. Pix sent by the account holder

### 3.1 No proprietary sent-Pix API found

No Agibank developer portal, OpenAPI, webhook catalogue or “Pix enviado” API documentation was found. The consumer app shows sent Pix and a receipt, but that is a UI, not a documented API. The app’s Pix receipt is covered in §5.

### 3.2 Open Finance payment initiation (the only documented machine path)

Agibank exposes the Open Finance **payments-pix** family. The directory lists these active, self-certified endpoints:

- `POST https://mtls-auth-sensedia.agibank.com.br/open-banking/payments/v5/pix/payments`
- `GET  https://mtls-auth-sensedia.agibank.com.br/open-banking/payments/v5/pix/payments/{paymentId}`
- consent endpoints: `/open-banking/payments/v5/consents`, `/consents/{consentId}`, `/consents/{consentId}/pix/payments`

Sources: Open Finance directory entry, `ApiFamilyType: payments-pix`, `ApiVersion: 5.0.0`, `FamilyComplete: true` — <https://data.directory.openbankingbrasil.org.br/participants>; conformance submission: <https://github.com/OpenBanking-Brasil/conformance/blob/main/submissions/functional/payments/5.0.0/10664513_API-Pagamentos-v5.0.0-_payments_v5.0_21-05-2026.json>.

The payment response schema includes **`endToEndId`** (required) and `paymentId`; the spec explicitly says `paymentId` must be different from `endToEndId`. The public spec version is 4.0.0 (5.0.0 is not in the public repo as of 2026-12-08), but the field is present in both the conformance family and the 4.0.0 schema: <https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/swagger-apis/payments/4.0.0.yml> (`/pix/payments`, `ResponsePixPaymentData`/`ResponsePatchPixPaymentData`, both requiring `endToEndId`).

| Question | Answer | Basis |
|---|---|---|
| API? | **yes** — Open Finance payment initiation | Directory `payments-pix` active; conformance file. |
| Carries `endToEndId`? | **yes** | Payments schema requires `endToEndId`; `paymentId` must differ. |
| Can list historical outgoing Pix? | **no** | Only `POST /pix/payments` and `GET /pix/payments/{paymentId}`; no list endpoint. |
| Status webhook? | **unknown / none documented** | The documented payments API is poll-based; no webhook in the spec. A proprietary Agibank webhook is not documented. |
| Who? | **unknown** | The directory does not publish PF/PJ eligibility; Open Finance consent rules apply. |
| Docs URL | `https://web.directory.openbankingbrasil.org.br/participants` (directory), plus the payments spec above | — |

**Critical limitation for DREX:** this API reports only Pix **created through Open Finance payment initiation**. It cannot enumerate Pix the owner sent from the Agibank app, and it has no history listing. For historical sent Pix, there is no documented API.

---

## 4. Statement (extrato) API

### 4.1 There is no proprietary statement API

Agibank’s public material describes statements only in the app and internet banking: the 2022 FAQ says the app has “Ver extrato” and the internet banking has “Conta Corrente → Meu Extrato”, with a maximum of **90 days per query**: <https://static.agibank.com.br/web_public/site/faq.pdf>. The PF account conditions say statements are available through the bank’s electronic channels: <https://static.agibank.com.br/web_public/site/CONDI%C3%87%C3%95ES+GERAIS+APLIC%C3%81VEIS+%C3%80+PROPOSTA+DE+ABERTURA,+MOVIMENTA%C3%87%C3%83O+E+MANUTEN%C3%87%C3%83O+DE+CONTA+DE+DEP%C3%93SITO+(CONTA+CORRENTE)+PESSOA+F%C3%8DSICA.PDF>. The PJ conditions give a free-tier statement depth of the current month plus the two previous months: same PJ PDF, clause 15.9.

No public statement REST API for account holders was found.

### 4.2 Open Finance accounts API is the documented machine-readable statement

Agibank’s directory entry has `ApiFamilyType: accounts`, `ApiVersion: 2.5.1`, `FamilyComplete: false`, `Status: Active`, with these discovery endpoints:

- `GET https://mtls-auth-sensedia.agibank.com.br/open-banking/accounts/v2/accounts`
- `GET .../accounts/{accountId}`
- `GET .../accounts/{accountId}/balances`
- `GET .../accounts/{accountId}/transactions`
- `GET .../accounts/{accountId}/transactions-current`
- `GET .../accounts/{accountId}/overdraft-limits`

Source: Open Finance directory, Agibank `ApiResources` — <https://data.directory.openbankingbrasil.org.br/participants>; conformance file: <https://github.com/OpenBanking-Brasil/conformance/blob/main/submissions/functional/accounts/2.5.1/10664513_API-Customer-Data_accounts_v2.5.1_03-08-2026.json>.

The public spec (2.5.0-beta.2; 2.5.1 is the version in the directory but is not in the public repo) defines:

| Topic | Detail | Source |
|---|---|---|
| Historical window | `/transactions`: maximum **12 months in the past + 12 months in the future**. | Open Finance accounts spec 2.5.0-beta.2, `/accounts/{accountId}/transactions`: <https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/swagger-apis/accounts/2.5.0-beta.2.yml> |
| Recent window | `/transactions-current`: **7 days in the past + 12 months in the future**. | Same spec, `/transactions-current`. |
| Page size | `page-size`: default 25, max **1000**. | Same spec, `pageSize` parameter. |
| `endToEndId` | **Absent.** The transaction schema has no `endToEndId` field. | Same spec, `AccountTransactionsData`. |
| Transaction id | `transactionId` (max 100; pattern `^[a-zA-Z0-9][a-zA-Z0-9-]{0,99}$`); it is an institution-provided id, **not** documented as the E2E. | Same spec, `transactionId` description. |
| Counterparty name | No structured name field. `transactionName` is the bank’s free-text description (e.g. “Transferencia Enviada Lima Santos”); it may contain a name. | Same spec, `transactionName`. |
| Counterparty document | `partieCnpjCpf` (CPF/CNPJ, unformatted; mandatory for payment transactions per IN BCB 371 from 2023-05-02). | Same spec, `partieCnpjCpf`. |
| Counterparty person type | `partiePersonType` (`PESSOA_NATURAL` / `PESSOA_JURIDICA`). | Same spec. |
| Counterparty bank | `partieCompeCode` (3-digit COMPE/STR code), `codeISPB` (8 chars, the counterparty ISPB; direction depends on `creditDebitType`). | Same spec, `partieCompeCode` and `codeISPB`. |
| Counterparty account | `partieBranchCode`, `partieNumber`, `partieCheckDigit`. | Same spec. |
| Direction | `creditDebitType` (`CREDITO`/`DEBITO`). | Same spec. |
| Amount/date | `transactionAmount.amount` + `transactionAmount.currency`; `transactionDateTime` (ISO-8601 with milliseconds, UTC). | Same spec. |
| Who may use it | Accredited Open Finance receivers with a consent; Agibank’s directory lists `customers-personal` but **no `customers-business`** family. Personal is confirmed; PJ coverage is unverified. | Directory `ApiFamilyType` list. |

### 4.3 What the Agibank app statement shows

The official Agibank video “Como consultar o extrato da conta? | Agibank” (published 2025-10-10) shows the app statement UI: rows labelled **“Recebimento Pix”**, with the counterparty name (**“Tiago Souza”**) and amount (**“+ R$ 32,80”**), a **“Versão para impressão”** button and a **“Pix”** filter. It does not show an E2E field: <https://www.youtube.com/watch?v=VDipnvOsQrE> (frame at ~45 s).

Conclusion: the app statement is useful for human-readable reconciliation (name + amount + date), but **it does not expose the E2E** in the observed UI. The Open Finance statement is machine-readable but also **has no E2E** and no structured counterparty name.

---

## 5. Receipts

### 5.1 Observed app receipt layout

A public 2025 tutorial (“Como fazer PIX no Agibank 2025”, Global Economic Insights, published 2025-02-02) shows the real app receipt after a Pix send: <https://www.youtube.com/watch?v=an6yRORikUE&t=270s>.

Observed fields (names/CPF blurred by the video author; the labels are visible):

| Area | Text / field | Notes |
|---|---|---|
| Header | “Pix enviado!”; “Você enviou R$ 0,01 para [name]”; “Ver comprovante” | Success screen, then receipt. |
| Date/time | `01/02/2025 às 21:33:16` | Brazilian format, local time. |
| Amount | `R$ 0,01` | — |
| Type | `pix` (rendered as “pixx”, likely “pix” + a copy icon) | No E2E string visible. |
| Payer block | Avatar initials “BF”; name (blurred); `CPF` (blurred); `Banco Agibank - 121` | Payer is the Agibank account holder. |
| Direction arrow | down arrow | — |
| Payee block | Avatar initials “BF”; name (blurred); `CPF` (blurred); `Banco MERCADO PAGO IP LTDA. - 323` | Bank name + COMPE code. |
| Footer | `Compartilhar` button | Share action. |

**The visible receipt does not show `endToEndId` or any “ID da transação” field.** It shows the payer/payee name, CPF, bank name and COMPE code, date/time and amount. This is the strongest direct evidence for the app’s on-screen receipt as of February 2025.

Agibank’s own blog corroborates the content (without mentioning an E2E): “Pelo comprovante. Ele mostra o nome de quem recebeu, parte do CPF ou CNPJ, o banco e a chave usada.” — <https://blog.agibank.com.br/fiz-um-pix-errado-e-agora/>.

### 5.2 Share format

The receipt has a **`Compartilhar`** button, but the tutorial stops before the share sheet; neither Agibank’s help center nor its press material documents whether the shared artifact is a PDF with a text layer, an image, or plain text. The only public trace of a shared artifact is a now-deleted Scribd upload:

- URL: third-party upload (URL withheld) — returns **HTTP 410 / “Deletion notice”** on 2026-12-08.
- Indexed snippet (weak, unverifiable): “O ID da transação é **E10664513202506041620xxxxxxxxxxx**.” and “**BCO AGIBANK S.A - 121**”.
- The filename `1749054139144` looks like a Unix-millisecond timestamp, consistent with an app-generated share/export, but the document is gone and the snippet cannot be independently verified.
- Structural check (not proof): `E10664513202506041620xxxxxxxxxxx` is exactly 32 characters — `E` + ISPB `10664513` + UTC timestamp `202506041620` + 11-character suffix — which matches the E2E anatomy in the DREX research (`docs/research/e2e-id-anatomy.md`). A fabricated or mistyped value would be less likely to line up this way, but the source is still a deleted upload.

Do **not** treat the deleted sample as proof of a PDF text layer or of the label. The share format remains **unknown**.

### 5.3 Does Agibank e-mail receipts?

No official documentation of automatic Pix receipt e-mail was found. The 2022 FAQ’s e-mail mentions are about investment notes and loan contract second copies, not Pix receipts: <https://static.agibank.com.br/web_public/site/faq.pdf>. A Reclame Aqui complaint asks Agibank to send a Pix receipt by e-mail, which is consistent with the receipt not being e-mailed automatically, but is not authoritative: <https://www.reclameaqui.com.br/agibank/comprovante-do-pix-enviado_NM0iC-QfFJSm5jUh/> (Cloudflare-blocked to this crawler; URL recorded). Mark **unknown**.

### 5.4 Is a real sample published?

- **Yes, publicly visible:** the third-party 2025 tutorial above shows the real in-app receipt (blurred personal data).
- **No official sample:** Agibank’s own help center/press material does not publish a Pix receipt template; the official statement video only shows the statement UI.
- **Do not use** the Scribd document `842539066` (“Comprovante de Transação Pix Agibank”): its extracted text is a **Banco do Brasil** ATM receipt (`BANCO DO BRASIL`, agency 1820, ID starting `E00000000...`), not an Agibank receipt: third-party upload (URL withheld).

---

## 6. Open Finance

### 6.1 Agibank is an active accounts transmitter

The official Open Finance directory (public participants API) contains **BCO AGIBANK S.A.**, `RegistrationId 10664513`, `Status Active`, `Size S3/S4/S5`, with one authorisation server branded **Agibank** and these active API families:

- `accounts` 2.5.1 — **FamilyComplete: false**
- `consents` 3.3.1
- `credit-cards-accounts` 2.4.0
- `credit-portability` 1.1.0
- `customers-personal` 2.3.0 — **no `customers-business`**
- `enrollments` 2.3.0
- `loans` 2.7.0
- `opendata-accounts_personal-accounts` 1.1.0
- `opendata-creditcards_personal-credit-cards` 1.1.0
- `opendata-insurance_personals` 2.1.0
- `opendata-loans_personal-loans` 1.1.0
- `payments-consents` 5.0.0
- `payments-pix` 5.0.0
- `payments-pix-recurring-payments` 2.2.1
- `payments-pix-recurring-payments-automatic` 2.2.1
- `payments-recurring-consents` 2.2.1
- `payments-recurring-consents-automatic` 2.2.1
- `resources` 3.1.0

Source: <https://data.directory.openbankingbrasil.org.br/participants> (filter `RegistrationId == 10664513`); public directory explorer: <https://web.directory.openbankingbrasil.org.br/participants>.

Auth/discovery details:

- `SupportsDCR: true`, `SupportsRedirect: true`, `SupportsCiba: false`.
- `DeveloperPortalUri: null`, `TermsOfServiceUri: null`.
- Production issuer: `https://auth-sensedia.agibank.com.br/of-auth/realms/agibank`; OpenID discovery: <https://auth-sensedia.agibank.com.br/of-auth/realms/agibank/.well-known/openid-configuration> (returns 200 JSON).
- Sandbox issuer: `https://auth-sandbox-sensedia.agibank.com.br/of-auth/realms/agibank-sbx`; discovery: <https://auth-sandbox-sensedia.agibank.com.br/of-auth/realms/agibank-sbx/.well-known/openid-configuration> (returns 200 JSON). This URL is also in Agibank’s conformance submission: <https://github.com/OpenBanking-Brasil/conformance/blob/main/submissions/functional/accounts/2.5.1/10664513_API-Customer-Data_accounts_v2.5.1_03-08-2026.json>.
- Production token endpoint (from discovery): `https://mtls-auth-sensedia.agibank.com.br/of-auth/realms/agibank/protocol/openid-connect/ext/token`.
- A direct unauthenticated request to `https://mtls-auth-sensedia.agibank.com.br/open-banking/accounts/v2/accounts` failed TLS verification with “self-signed certificate in certificate chain” (observed 2026-12-08), consistent with a private mTLS PKI; no successful unauthenticated call was made. Treat this as an operational detail to verify with Agibank/Sensedia.

### 6.2 Aggregators that publicly list Agibank

Checked public developer material (2026-12-08):

| Aggregator | What was checked | Agibank publicly listed? | Source |
|---|---|---|---|
| **Pluggy** | Full docs dump `llms-full.txt` (1.14 MB) and connector API reference page | **No mention found.** The connector list is API-driven; absence from the docs is not proof of no connector. | <https://docs.pluggy.ai/llms-full.txt>, <https://docs.pluggy.ai/en/reference/connector/connectors-list> |
| **Belvo** | OpenAPI spec download (1.8 MB) and public institutions reference page | **No mention found.** The institutions endpoint is dynamic and requires auth. | <https://developers.belvo.com/_bundle/@l10n/pt-BR/apis/BelvoOpenApiSpec.json?download>, <https://developers.belvo.com/pt-br/apis/belvoopenapispec/institutions/listallinstitutions> |
| **Klavi** | Full docs dump `llms-full.txt` (2.58 MB) | **No mention found.** | <https://docs.klavi.ai/llms-full.txt> |
| **Celcoin** | Open Finance page | No explicit coverage statement; “Agibank” appears only inside a CSS selector for a logo carousel, not as a supported-institution entry. | <https://celcoin.com.br/open-finance/> |
| **Openi** | Public sitemap and integration pages | **No Agibank integration page found** (`/integracoes/agibank` returns 502; sitemap has 0 occurrences of “agibank”). | <https://openi.com.br/sitemap.xml> |

**Conclusion:** no aggregator’s public material confirms Agibank coverage. Because Agibank is a registered Open Finance transmitter, an accredited receiver *can* request data if the aggregator supports the institution; “not listed publicly” is not the same as “not supported.” The safest statement for DREX is **unknown / must be tested with a real consent**. The JSON uses `["unknown"]`.

---

## 7. Cost and friction

### 7.1 Published Agibank tariffs (personal account)

Two official personal-account tables are currently reachable and disagree on the statement and registration lines; report both rather than assuming one is current.

**2027 simplified table** (effective 2027-01-02): <https://static.agibank.com.br/web_public/agi-ui/docs/tabela-tarifas-simplificada+2027.pdf>

| Service | Free allowance | Extra fee |
|---|---|---|
| Account maintenance | Free | Free |
| Pix | **Unlimited / free** | — |
| Statement (conta corrente) | **Free** | — |
| TED to other banks | 1 per month | R$ 17.99 |
| Withdrawals | 4 per month | R$ 15.99 |
| Boleto issuance | Unlimited (app) | — |
| Account-opening registration | — | R$ 89.99 from 2027-01-02 (footnote: R$ 79.99 until 2026-12-31) |

**2026 full table** (effective 2026-01-02, the current `agibank.com.br/tarifas` redirect): <https://static.agibank.com.br/web_public/site/tabela-tarifas.pdf>

| Service | Free allowance | Extra fee |
|---|---|---|
| Account maintenance | Free | Free |
| Pix | **Unlimited / free** | — |
| Statement (conta corrente) | **2 per month** | R$ 5.99 |
| TED to other banks | 1 per month | R$ 16.99 |
| Withdrawals | 4 per month | R$ 14.99 |
| Boleto issuance | Unlimited (app) | — |
| Account-opening registration | — | R$ 114.99 from 2026-01-02 (up to R$ 327.99 until 2025-12-31) |

The discrepancy is in the bank’s own published PDFs; verify the applied statement/registration fee with Agibank before encoding it. It is the personal-account table; **no PJ tariff table** was found at the obvious static URLs (`tabela-tarifas-pj.pdf`, `tabela-tarifas-simplificada-pj.pdf`, etc. all return 403). The PJ contract refers to a website “Tabela de Serviços Sujeitos à Tarifa” without publishing the values: PJ conditions PDF, clause 15.2–15.5.

### 7.2 API / Open Finance costs and friction

- **API Pix:** no public price, contract, onboarding steps, certificate requirements, or production lead time. The only public trace is the 403 Pix host (§2). Negotiation would go through an Agibank PJ/relationship manager; nothing published.
- **Open Finance:** Agibank exposes production and sandbox authorisation servers and supports DCR. To consume the accounts API directly, DREX would need to be (or partner with) an accredited Open Finance receiver, with mTLS/FAPI certificates and a consent UI. That is a regulatory/contractual project, not a self-service signup. The directory shows `SupportsDCR: true` but `DeveloperPortalUri: null`; no public self-service portal.
- **Aggregators:** commercial terms are aggregator-specific; the Agibank side is free to the account holder (Open Finance consent), but the aggregator may charge. Public aggregator pricing is outside this lane; see `docs/research/aggregators.md`.
- **Account opening:** free and digital for PF; PJ onboarding is not publicly advertised (legacy PJ contract only). Minimum balance/contract: not published.
- **Manual approval / time to production:** **unknown** for both API Pix and direct Open Finance.

---

## 8. What DREX would need for Agibank

### 8.1 Best available path today

**Personal account:**

1. **Preferred:** an Open Finance **accounts** connector through an accredited receiver or aggregator that actually supports Agibank. It gives account list, balances and 12 months of transactions, but **no E2E** and no structured counterparty name. Use `transactionName` + `partieCnpjCpf` + `partieCompeCode`/`codeISPB` for reconciliation.
2. **Fallback:** manual import of the Agibank app statement (90 days per query) and Pix receipts (image/PDF). OCR the receipt layout in §5. This preserves the E2E only if a shared PDF actually contains it — currently unverified.
3. **Not available today:** API Pix (no docs/access), sent-Pix history API (none), proprietary statement API (none).

**Company account:**

1. Only if the company already has an Agibank PJ account (legacy/limited; current PJ onboarding not advertised). Then the same Open Finance accounts path applies, subject to whether Agibank’s accounts API actually covers PJ accounts (unverified; the directory has `customers-personal` but no `customers-business`).
2. If the company does not already bank with Agibank, there is no published PJ onboarding path and no API Pix documentation; choose another institution or use manual ingestion.

### 8.2 Concrete work items

| # | Work item | Exact endpoints / fields |
|---|---|---|
| W1 | Build an Agibank Open Finance **accounts** connector. | `GET https://mtls-auth-sensedia.agibank.com.br/open-banking/accounts/v2/accounts`; `/accounts/{accountId}`; `/balances`; `/transactions`; `/transactions-current`; `/overdraft-limits`. |
| W2 | Map OF transactions into the canonical ingest item. | `transactionId`, `transactionName`, `transactionAmount.amount`, `transactionAmount.currency`, `transactionDateTime`, `creditDebitType`, `partieCnpjCpf`, `partiePersonType`, `partieCompeCode`, `partieBranchCode`, `partieNumber`, `partieCheckDigit`, `codeISPB`, `type`, `completedAuthorisedPaymentType`. |
| W3 | Handle the missing E2E correctly. | The OF schema has **no `endToEndId`**. Do not use `transactionId` as an E2E. Try `E[0-9A-Z]{31}` in `transactionName`; otherwise store the row with `e2e = null`/quarantine and dedupe by amount + `transactionDateTime` + counterparty. |
| W4 | Add an Agibank receipt parser for the app layout. | `DD/MM/YYYY às HH:MM:SS`; `R$` amount; payer/payee blocks with `CPF`; `Banco <name> - <COMPE>`; the observed on-screen receipt has **no E2E**. |
| W5 | Add Agibank identifier recognition. | E2E prefix `E10664513`; ISPB `10664513`; COMPE `121`; bank names `Agibank` / `BCO AGIBANK S.A.` / `Banco Agibank S.A.`. |
| W6 | If a shared PDF is obtained, parse the disputed label. | Candidate label: `ID da transação` (from a deleted Scribd snippet; unverified). Expected value shape: `E10664513` + `yyyyMMddHHmm` + suffix. |
| W7 | Use Open Finance **payments** only for new OF-initiated Pix. | `POST /open-banking/payments/v5/pix/payments`; `GET /open-banking/payments/v5/pix/payments/{paymentId}`; response `endToEndId`; no list endpoint; no webhook. |
| W8 | If Agibank grants API Pix access, implement the BCB standard. | `PUT /webhook/{chave}` with `{"webhookUrl": ...}`; callback `POST {webhookUrl}/pix`; mTLS; `GET /pix?inicio=&fim=` with OAuth `pix.read`; page size max 1000; only Pix with `txid` are notified; verify Agibank’s actual auth (IP allowlist/HMAC?) and payload. |
| W9 | Do not build against the 403 Pix hosts until documented. | `https://pix.agibank.com.br/` and `https://pix-h.agibank.com.br/` return CloudFront 403 to the public; no scopes, cert onboarding or sandbox access published. |
| W10 | Add a manual import fallback and a coverage test. | App statement export (90 days/query), receipt image/PDF OCR, OFX/CNAB if available; before committing to an aggregator, run one real consent against Agibank and verify the accounts/transactions payload. |

**Recommendation:** treat Agibank as an **Open Finance-only** institution for DREX today. Do not promise E2E-based ingestion for Agibank from OF alone; add a receipt/manual path and a clear “E2E missing” state. API Pix is a separate negotiation; even if granted, it only covers **received** Pix with a `txid`, not sent Pix.

---

## Unverified

1. **API Pix availability and scope at Agibank** — no public docs/onboarding; `pix.agibank.com.br` / `pix-h.agibank.com.br` return 403. Whether it is offered to PF, PJ, MEI, or only to PSP partners is unknown.
2. **API Pix OAuth scopes, certificate requirements, sandbox access, webhook auth, retry policy and payload deviations** — none published. The BCB standard is the only baseline.
3. **`GET /pix` maximum window and retention at Agibank** — the BCB OAS defines no maximum window or retention; Agibank-specific limits unknown.
4. **Receipt share format and E2E label** — the observed February 2025 app receipt has no E2E; the only “ID da transação” evidence is a deleted Scribd snippet (`E10664513202506041620xxxxxxxxxxx`) that cannot be verified. Whether the shared PDF/image includes the E2E, and under which label, is unknown.
5. **Whether Agibank e-mails Pix receipts** — no official documentation; a Reclame Aqui complaint asks for an e-mail copy, but this is not authoritative.
6. **Whether the deleted Scribd sample is genuine** — the document is 410; the snippet is indexed but unverifiable.
7. **PJ current onboarding and PJ tariff table** — the PJ contract (2023) and 2022 FAQ describe PJ accounts, and Woovi (2026) references a PJ account, but the current site has no PJ page and no PJ tariff table; whether new PJ accounts are opened today is unknown.
8. **Aggregator coverage** — Pluggy/Belvo/Klavi/Celcoin/Openi do not publicly list Agibank in the material checked; this does not prove they cannot connect via Open Finance. Must test with a real consent.
9. **Open Finance accounts coverage of PJ accounts** — the directory has `customers-personal` but no `customers-business`; whether the accounts API returns PJ accounts is unknown.
10. **Open Finance mTLS production behavior** — `mtls-auth-sensedia.agibank.com.br` failed TLS verification with “self-signed certificate in certificate chain” on an unauthenticated request; whether this is a private mTLS PKI, a sandbox-only quirk, or a misconfiguration must be verified with Agibank/Sensedia.
11. **Open Finance API version 2.5.1 / 5.0.0 exact schemas** — the public OpenBanking-Brasil repo used here has 2.5.0-beta.2 and payments 4.0.0; the directory advertises 2.5.1 / 5.0.0. Field names cited are from the closest public versions and the conformance submissions.
12. **BCB API Pix “offered” inference** — the host/certificate evidence is strong but does not prove a customer-facing product; only Agibank can confirm.
