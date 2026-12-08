# XP (Banco XP S.A., Rico, Clear) — bank reconnaissance for DREX

**Date:** 2026-12-07. **Scope:** one institution group: Banco XP S.A. (the Pix-account
holder), XP Investimentos CCTVM S.A. (the broker), and the Rico and Clear brands.
**Method:** public official pages, Banco Central do Brasil (BCB) participant files, Open
Finance Brasil directory, official Open Finance OpenAPI specifications, aggregator
documentation, and the public XP Android app resources. No repository file was modified.
**Read-only on the repository.** Raw scratch copies are under `/fast/scratch/drex/tmp/`.

Evidence grades used below:

| Grade | Meaning |
|---|---|
| **primary** | BCB files, Open Finance Brasil directory/specs, XP's own domain or help center |
| **app-model** | public decompiled XP/Rico Android app resources (labels and share implementation), not a printed sample |
| **aggregator** | Pluggy / Belvo / Klavi / Openi documentation; useful for coverage, not for XP's own contract terms |
| **secondary** | third-party comparison pages; used only to corroborate absence, never for identifiers |

---

## Bottom line

1. **The Pix account is Banco XP S.A., ISPB `33264668`.** XP Investimentos CCTVM S.A.
   (ISPB `02332886`, COMPE `102`) is in the STR list but **not** in the active Pix list;
   Rico and Clear are brands whose Conta Digital/Pix is served by Banco XP. The group
   serves **personal** (XP Conta Digital, Rico, Clear) and **company** (XP Empresas).
2. **No public API Pix (BCB-standard receiving API) was found for XP.** XP's developer
   portal is partner-data-only and its API catalogue requires login; XP Empresas' public
   pages describe app/internet-banking Pix and CNAB batch payments, not an API Pix. This
   is a **no-public-evidence** finding, not a confirmed "XP does not offer it": the JSON
   therefore records `unknown`, and the first question to XP is whether API Pix exists for
   PJ/PF/MEI at all.
3. **The only Pix API with an `endToEndId` is XP's Open Finance Payments-Pix API**
   (`POST/GET /open-banking/payments/v4/pix/payments`), which is for **authorized Open
   Finance payment initiators (ITPs)**, not for the account holder. It has no list endpoint
   and no webhook; status is read by `paymentId`. It cannot be used by DREX unless DREX
   becomes an ITP or partners with one.
4. **Open Finance is the usable data path today.** XP is an Open Finance participant and
   data transmitter for accounts, with personal and business brands; Pluggy, Belvo, Klavi
   and Openi all list XP (and some list Rico/Clear). The Accounts API carries
   `transactionId`, `partieCnpjCpf` and `codeISPB`, but **no `endToEndId` and no
   counterparty name**.
5. **XP's app shares a Pix receipt as a JPEG image, not a PDF with a text layer.** The
   public app code compresses the receipt view to JPEG and sends it with
   `Intent.ACTION_SEND` / `image/*`. The app string resource labels the E2E field
   `ID da transação`. DREX therefore needs OCR or a user-supplied text/PDF path for XP
   receipts; it cannot rely on a text layer.

---

## 1. Identity: legal entities, ISPB(s), segments

### 1.1 Banco XP S.A. — the Pix account holder

| Attribute | Value | Source |
|---|---|---|
| Official name | `BCO XP S.A.` (Banco XP S.A.) | BCB Pix CSV row 86: <https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv>; repo `server/data/participants.json` |
| ISPB | `33264668` | same |
| CNPJ | `33.264.668/0001-03` | same |
| Type | Banco Múltiplo, authorized by BCB | same |
| SPI/Pix participation | Direta; Facultativa; **Provedor de Conta Transacional** | same |
| Payment initiation (ITP) | **Sim** (column `Iniciação de Transação de Pagamento`) | same; BCB PDF row 86: <https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix_pdf/lista-participantes-instituicoes-em-adesao-pix-20261207.pdf> |
| FSS (saque/troco) | Não | same |
| COMPE | `348` | STR CSV: <https://www.bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.csv> |

The BCB Pix PDF has no "API Pix" column; its columns are Nome Reduzido, ISPB, CNPJ, Tipo
de Instituição, Autorizada pelo BCB, Tipo de Participação no SPI, Tipo de Participação no
Pix, Modalidade de Participação no Pix, Iniciação de Transação de Pagamento, FSS. The
`Sim` under "Iniciação de Transação de Pagamento" means **ITP authorization**, not that an
API Pix is offered. This distinction matters for §2 and §3.

### 1.2 XP Investimentos CCTVM S.A. — the broker, not the Pix account

| Attribute | Value | Source |
|---|---|---|
| Official name | `XP INVESTIMENTOS CCTVM S/A` | STR CSV: <https://www.bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.csv> |
| ISPB | `02332886` | same |
| COMPE | `102` | same |
| Pix | **Not in the active Pix list** | BCB Pix CSV has no `02332886`; only `33264668` for XP |

The broker's "Conta Investimento" is separate from the "Conta Digital". XP's own help
article says Pix is available to clients with an **active Conta Digital**; it does not say
the investment account has Pix: <https://xpisupport1639484071.zendesk.com/hc/pt-br/articles/48593414763931-O-PIX-est%C3%A1-dispon%C3%ADvel-para-todos-os-clientes-da-XP>.
This is consistent with the BCB list: the Pix participant is Banco XP, not the CCTVM.
The investment account can still send/receive TED; do not treat `02332886` as a Pix ISPB.

### 1.3 Rico

| Attribute | Value | Source |
|---|---|---|
| Brand | `Banco XP S.A. (Rico)` in the Open Finance Brasil participant directory | <https://openfinancebrasil.org.br/quem-participa/> (`data-name="banco xp s.a. (rico)"`) |
| Klavi institution code | `1102`, name `Banco XP S.A. - Rico`, business type `NATURAL` | <https://docs.klavi.ai/connect/participant-institutions> |
| Pix | Yes, for clients with an active **Conta Digital Rico** | <https://xpisupport1639484071.zendesk.com/hc/pt-br/articles/48594456956699-A-Rico-tem-PIX> |
| Separate ISPB in the Pix list? | **No** — Rico does not appear as an ISPB in the BCB Pix CSV; its Pix is under Banco XP | BCB Pix CSV above |

Rico is an investment brand with a Conta Digital; the bank-account/Pix layer is Banco XP.
The Open Finance directory gives it a separate **brand** entry, not a separate ISPB.

### 1.4 Clear

| Attribute | Value | Source |
|---|---|---|
| Conta Digital | Yes; Pix, TED and other account services | <https://xpisupport1639484071.zendesk.com/hc/pt-br/articles/48594845870107-Preciso-cadastrar-minha-biometria-facial-para-utilizar-a-Conta-Digital> |
| Pix | Only for clients with an **active Conta Digital** | <https://xpisupport1639484071.zendesk.com/hc/pt-br/articles/48594816887067-Registrei-uma-chave-Pix-em-outra-institui%C3%A7%C3%A3o-e-quero-traz%C3%AA-la-para-minha-conta-da-CLEAR-Como-fa%C3%A7o> |
| Separate ISPB in the Pix list? | **No** — no `CLEAR` row in the BCB Pix CSV | BCB Pix CSV above |
| Separate brand in the Open Finance directory? | **No** — the directory lists Banco XP S.A., Banco XP S.A. (Rico) and Banco XP S.A. (XP Empresas); no Clear entry | <https://openfinancebrasil.org.br/quem-participa/> |
| Pluggy | `Clear Corretora` is listed in Pluggy's Open Finance coverage table as an **Investimentos** institution (accounts, transactions, cards, investments); the OF Brasil directory itself has no Clear brand, so treat this as an aliased/direct connector and verify the brand mapping | <https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage> |

**Clear legal-entity link:** the absence of a Clear ISPB in the Pix list and the shared
"Conta Digital Clear" help content point to Banco XP S.A. as the Pix account holder, but I
did not find a public contract naming the legal issuer. Treat the mapping
`Clear -> Banco XP S.A. (33264668)` as an inference until a Clear account statement or
contract confirms it. This is listed under Unverified.

### 1.5 XP Empresas (company segment)

| Attribute | Value | Source |
|---|---|---|
| Product | Conta Digital PJ, no maintenance fee, unlimited Pix/TED | <https://www.xpempresas.com.br/conta-digital/> |
| Open Finance brand | `Banco XP S.A. (XP Empresas)` | <https://openfinancebrasil.org.br/quem-participa/> |
| Klavi institution code | `2348`, name `XP Empresas`, business type `LEGAL` | <https://docs.klavi.ai/connect/participant-institutions> |
| Pix/TED | Free and unlimited on the Conta XP Empresas | <https://www.xpempresas.com.br/conta-digital/> |

### 1.6 Segments

- **Personal:** XP Conta Digital (Banco XP), Rico Conta Digital, Clear Conta Digital.
- **Company:** XP Empresas (PJ), including ME, EPP, Ltda and S.A. per the product page's FAQ
  question (the rendered page showed the question but not the full answer):
  <https://www.xpempresas.com.br/conta-digital/>

No evidence of a separate MEI-only product or a separate MEI ISPB. The company account is
the XP Empresas Conta Digital under Banco XP S.A.

---

## 2. Banco Central API Pix (receiving side)

### 2.1 Is it offered?

**No XP-specific API Pix documentation was found.** This is the central negative finding.

- XP's public developer portal describes **partner data APIs** (captação, posição,
  movimentação, produto, conta, comissão) with documentation and sandbox, not a Pix
  receiving API: <https://developer.xpinc.com/>.
- The API catalogue page requires login and rendered no public product list:
  <https://developer.xpinc.com/apis> (observed 2026-12-07: "It seems that you don't have
  navigation items here"; login link only).
- The Open Finance page lists Open Finance APIs (consents, payments, accounts) but no
  BCB-standard API Pix (`/pix`, `/webhook`, cob, cobv):
  <https://developer.xpinc.com/open-finance>.
- XP Empresas' public product pages describe app/internet-banking Pix, TED, batch
  payments and DDA, not an API Pix:
  <https://www.xpempresas.com.br/conta-digital/>,
  <https://www.xpempresas.com.br/pagamentos/>.
- XP's help center has a Pix category and an "XP Empresas Pay" Pix category; the latter
  belongs to the XP Empresas Pay (acquiring/PSP) product area, and no developer API
  reference was found in it:
  <https://atendimento-empresas.xpi.com.br/categoria/xp-empresas-pay/pix>.
- No API Pix product appears in the BCB participants table; that table does not publish
  API Pix availability, so it cannot prove absence either. See §1.1.

**Machine-readable value:** `api_pix.offered = "unknown"`. The absence of public docs is
strong evidence that there is no **public** API Pix, but only XP can confirm whether a
private/contract API Pix exists for PJ/PF/MEI. Do not write `no` without that confirmation.

### 2.2 Who could get it (if it exists)

Unknown. XP's segments are personal and company; the Conta Digital is the Pix-enabled
account for both. The likely candidates are XP Empresas PJ clients and, if XP offers it,
personal Conta Digital clients. MEI may be eligible as an ME, but the XP Empresas FAQ answer
was not rendered; confirm MEI eligibility with XP. There is no published statement that API
Pix is restricted to PJ.

### 2.3 How a customer would get credentials (if it exists)

Unknown. No public onboarding page, no OAuth scope list, no certificate instructions, no
sandbox. XP's developer portal says "Documentação técnica e sandbox" for **partner APIs**,
not for API Pix: <https://developer.xpinc.com/>.

### 2.4 Standard BCB API Pix requirements (for comparison, not XP-specific)

If XP confirms API Pix, the BCB-standard shape is:

- **OAuth 2.0** client credentials for the receiving user; scopes include `pix.read`,
  `pix.write`, `webhook.read`, `webhook.write`, `cob.read`, `cob.write`, `cobv.*`
  depending on the product. The standard OpenAPI is
  <https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml>.
- **mTLS** with a client certificate; the BCB Manual de Padrões 2.10.0 is
  <https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaoDoPix.pdf>.
- **Webhook registration per Pix key**: `PUT /webhook/{chave}` with a base URL; only Pix
  associated with a key that has a registered webhook are notified. Manual 2.10.0 §6.5.4
  (same PDF).
- **Webhook callback body** standard envelope:
  `{"pix":[{"endToEndId","valor","horario","txid?","chave?","infoPagador?","devolucoes?"}]}`
  — the `Pix` schema in the OpenAPI above.
- **Webhook transport**: mTLS; the Manual recommends reusing the API Pix certificates but
  allows other certificates by bilateral agreement; there is no single national CA/profile
  mandated by BCB (Manual 2.10.0 §3.1 item 9).
- **Polling**: `GET /pix` ("Consultar Pix recebidos") with `inicio`/`fim` required in the
  OAS; the OAS does **not** set a maximum query window, and retention is not specified.
  Pagination `itensPorPagina` max 1000, default 100. `GET /pix/{e2eid}` returns one Pix.
  Sources: <https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml> (paths around
  L1646–L1746); the repo's `docs/research/bcb-pix-api.md` §5 records the same reading.
- **Retry**: the standard does not guarantee webhook retries (the repo research calls the
  webhook "best effort"); `GET /pix` is the source of truth. XP-specific retry behaviour is
  unknown.

### 2.5 Webhook authentication, retries, deviations — XP-specific

| Question | XP-specific answer | Evidence |
|---|---|---|
| How is the webhook registered? | unknown | no API Pix docs |
| Callback authentication | unknown (BCB standard would be mTLS; no XP-specific CA/IP/header/HMAC statement) | no API Pix docs |
| IP allowlist | unknown | no API Pix docs |
| Header token / HMAC | unknown | no API Pix docs |
| Retry behaviour | unknown | no API Pix docs |
| Payload deviations from the standard envelope | unknown; no XP reference to compare | no API Pix docs |
| Sandbox | unknown for API Pix; XP's partner portal advertises a sandbox for partner data APIs only | <https://developer.xpinc.com/> |
| `GET /pix` list endpoint | unknown for XP; the BCB standard has it, but XP publishes no API Pix reference | no API Pix docs |
| Maximum window / retention | unknown for XP; the BCB standard sets no maximum window and no retention rule | <https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml> |

**Do not infer a webhook implementation from the Open Finance Payments API.** That API is
a different product (§3), with a different consent model, different endpoints and no
`/webhook` resource.

### 2.6 The "API Pix" question to put to XP

A single email/manager question can close this lane:

1. Does Banco XP offer the BCB-standard API Pix (`/pix`, `/webhook`) to (a) PJ, (b) PF,
   (c) MEI?
2. If yes: OAuth scopes, certificate profile/CA, webhook registration steps, sandbox URL,
   retry policy, and any payload deviations.
3. If no: is there a private/partner API for Pix receiving (not Open Finance Payments)?
4. For XP Empresas: is "XP Empresas Pay" only acquiring, or does it expose a Pix
   receiving API?

---

## 3. Pix sent by the account holder

### 3.1 Holder-facing API/webhook: none found

No public XP API or webhook reports the account holder's **own outgoing Pix from an XP
account**. XP's app shows the transactions and receipts; the help center describes the app
screens, not an API:
<https://xpisupport1639484071.zendesk.com/hc/pt-br/articles/48593502626587-Como-posso-consultar-as-transfer%C3%AAncias-que-realizei-via-Pix-na-XP-com-o-Open-Finance>.
The article says the XP app's "Conta > Open Finance" section lists Pix **initiated in other
institutions' apps** via Open Finance, and "Extrato completo" shows all Pix receipts. That
is a UI, not an API.

### 3.2 The Open Finance Payments-Pix API (institutional only)

XP publishes Open Finance Payments endpoints on its mTLS host:

- `POST https://matls-banking-openfinance.xpi.com.br/open-banking/payments/v4/pix/payments`
- `GET  https://matls-banking-openfinance.xpi.com.br/open-banking/payments/v4/pix/payments/{paymentId}`
- `POST/GET https://matls-banking-openfinance.xpi.com.br/open-banking/payments/v4/consents`
- `POST/GET https://matls-banking-openfinance.xpi.com.br/open-banking/payments/v4/consents/{consentId}`

Source: <https://developer.xpinc.com/open-finance> (Payments-Consents and Payments-Pix
sections).

The Open Finance Brasil Payments API 4.0.0 defines:

- `POST /pix/payments` — create a payment initiation; request body is `application/jwt`
  with `CreatePixPayment`.
- `GET /pix/payments/{paymentId}` — consult one payment initiation.
- Response objects require **`paymentId`** and **`endToEndId`**; `paymentId` must be
  different from `endToEndId`. Other fields: `consentId`, `creationDateTime`,
  `statusUpdateDateTime`, `status`, `localInstrument`, `payment`, `creditorAccount`,
  `cnpjInitiator`, `debtorAccount`, `cancellation`.
- There is **no list endpoint** for all payments and **no webhook** in the Payments API;
  the ITP polls `GET /pix/payments/{paymentId}`.

Sources:
<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_payment_initiation_-_open_finance_brasil/4.0.0.yaml>
(top-level paths: `/consents`, `/consents/{consentId}`, `/pix/payments`,
`/pix/payments/{paymentId}`, `/pix/payments/consents/{consentId}`; response schemas with
`paymentId` and `endToEndId`; zero `webhook` matches in the whole file).

**Who can use it:** authorized Open Finance payment initiators (ITPs) with a consent from
the account holder. It is not a holder-facing API. XP is an ITP per the BCB table
(`Iniciação de Transação de Pagamento = Sim`), and it also exposes the receiving side of
the Payments API as the account-holding institution. DREX is neither an ITP nor a
regulated participant (per the repo's `docs/research/regulatory-perimeter.md`), so this API
is not usable directly. It becomes usable only through an ITP partner or after DREX obtains
authorization — a regulatory project, not a parser.

**Machine-readable values:** `sent_pix.api = "yes"` for this institutional API;
`sent_pix.carries_e2e = "yes"`; `sent_pix.can_list_history = "no"`;
`sent_pix.webhook = "no"`; `sent_pix.who = "both"` because the underlying accounts can be
PF or PJ, but access is ITP-only. The md is the qualification; the JSON cannot express
"ITP-only".

### 3.3 Can it list historical outgoing Pix?

No. The Payments API has only `POST /pix/payments` and `GET /pix/payments/{paymentId}`,
plus consent read/cancel; there is no `GET /pix/payments` list. The account holder's
historical outgoing Pix from an XP account is not exposed by this API. A pixhist connector
would have to know a `paymentId` already (from an ITP flow) to read one payment.

### 3.4 What about the XP app's "Open Finance" section?

It shows Pix initiated at other institutions from the XP account, because XP is the
account-holding institution for those Open Finance payments. It is a display feature; no
public endpoint or webhook is documented. Source:
<https://xpisupport1639484071.zendesk.com/hc/pt-br/articles/48593502626587-Como-posso-consultar-as-transfer%C3%AAncias-que-realizei-via-Pix-na-XP-com-o-Open-Finance>.

---

## 4. Statement (extrato) API

### 4.1 The usable API: Open Finance Accounts

XP is an Open Finance participant and data transmitter. The standard Accounts API is the
only public, consent-based statement API for XP accounts. Exact paths in the standard:

| Operation | Path | Source |
|---|---|---|
| List accounts | `GET {server}/accounts` (spec server `https://api.banco.com.br/open-banking/accounts/v2`) | OF Accounts 2.5.1: <https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml> |
| Account detail | `GET {server}/accounts/{accountId}` | same |
| Transactions (up to 12 months back + 12 months forward) | `GET {server}/accounts/{accountId}/transactions` | same |
| Recent transactions (up to 7 days back + 12 months forward) | `GET {server}/accounts/{accountId}/transactions-current` | same |
| Balances | `GET {server}/accounts/{accountId}/balances` | same |

The `/open-banking/accounts/v2` prefix comes from the standard server URL; each institution
publishes its own base URL, so the full production path is
`https://<institution>/open-banking/accounts/v2/accounts/...`. XP's public Open Finance page lists the mTLS host
`matls-banking-openfinance.xpi.com.br` for consents and payments, and defers accounts to
the Open Finance Brasil documentation:
<https://developer.xpinc.com/open-finance>. Confirm the exact accounts base path with XP;
the standard paths above are the contract.

**Consent/scopes:** the Accounts API declares the OpenId scope `openid` and the
OAuth2Security scopes `consent:consentId` and `accounts` (2.5.1 security block), plus
endpoint permissions `ACCOUNTS_READ`, `ACCOUNTS_TRANSACTIONS_READ`,
`ACCOUNTS_BALANCES_READ` and `ACCOUNTS_OVERDRAFT_LIMITS_READ` (2.5.1), with
`RESOURCES_READ` needed for account discovery in the consent (Consents 3.4.0). mTLS is
required; the consent is authorized at XP. The repo's `docs/research/open-finance-accounts-api.md` §12 records the
scope list and the operational-frequency uncertainty. XP-specific frequency limits were
not published.

### 4.2 What each Pix row carries

The Accounts API transaction item is `AccountTransactionsData` (2.5.1). Relevant fields:

| Field | Type | Required | Pix relevance |
|---|---|---|---|
| `transactionId` | string | yes | Institution-defined id; **not** the Pix `endToEndId` |
| `completedAuthorisedPaymentType` | enum | yes | `TRANSACAO_EFETIVADA`, `LANCAMENTO_FUTURO`, `TRANSACAO_PROCESSANDO` |
| `creditDebitType` | enum | yes | `CREDITO` / `DEBITO` (direction) |
| `transactionName` | string | yes | Free-text description from the institution; not a structured name |
| `type` | enum | yes | `PIX` is one of 20 values |
| `transactionAmount.amount` / `.currency` | object | yes | Amount |
| `transactionDateTime` | string | yes | UTC, 3-digit millis, `Z` |
| `partieCnpjCpf` | string | conditional | Counterparty CPF/CNPJ (no formatting); conditionally mandatory for payment transactions |
| `partiePersonType` | enum | optional | `PESSOA_NATURAL` / `PESSOA_JURIDICA` |
| `partieCompeCode` | string | optional | Counterparty COMPE code; business rule says required when the institution has one |
| `partieBranchCode`, `partieNumber`, `partieCheckDigit` | string | optional | Counterparty account |
| `codeISPB` | string | optional | Counterparty ISPB; business rule says required when counterparty info exists |

**There is no `endToEndId`, no `txid`, no `pixKey`, no `partieName`, no `refundOf`, and no
`direction` field.** The only direction is `creditDebitType`. Sources: the 2.5.1 YAML above
and the repo's field-by-field study `docs/research/open-finance-accounts-api.md` §3.2
(which cites the same YAML and the Open Finance data dictionary). The official Accounts API
wiki is <https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/17371726/API+-+Contas>.

**Consequence for DREX:** an XP Open Finance statement row can supply amount, date,
direction, counterparty document and counterparty ISPB, but **not the E2E and not the
counterparty name**. In `xp.json`, `statement_api.carries_counterparty = "yes"` therefore
means **document + bank**, not name. `transactionId` must be treated as an institution id, not as an E2E;
using it as the canonical Pix key would collide with the contract's `e2e_id` identity.

### 4.3 History depth

- `/transactions`: maximum **12 months in the past + 12 months in the future** (civil year;
  365/366 days). The regulatory minimum is the last 12 months.
- `/transactions-current`: maximum **7 days in the past (D-6) + 12 months in the future**.
- If `fromBookingDate`/`toBookingDate` are omitted, the spec treats it as "today".

Sources: 2.5.1 YAML endpoint descriptions; Open Finance Orientações
<https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252>; RC1 art. 9 §5 II
<https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf>.
This is the **API** window; XP's app extrato may show more, but XP publishes no depth.

### 4.4 XP's own app extrato

The XP app shows "Conta > Extrato" with all movements, receipts, schedules and filters:
<https://xpisupport1639484071.zendesk.com/hc/pt-br/articles/48593474285851-Como-fa%C3%A7o-para-ver-o-extrato-da-minha-Conta-Digital-XP>.
No public export API, no documented history depth, and no documented E2E field. The app is
a display surface; DREX cannot pull it programmatically without screen scraping, which is
out of scope.

### 4.5 What aggregators actually deliver for XP

Pluggy's Open Finance payment-data coverage measures how often the counterparty CPF/CNPJ
is present, per connector and operation. For XP:

| Connector | PIX (credit) | PIX (debit) | TED (credit) | TED (debit) | Notes |
|---|---|---|---|---|---|
| `XP Banking (602)` | 🟢 (>90%) | 🟢 (>90%) | 🟢 | 🟢 | Boleto not returned (`-`); card 🔴 |
| `XP Banking Empresas (702)` | 🟢 | 🟢 | 🟢 | 🟢 | Boleto not returned; card not returned |
| `Rico Investimentos (605)` | 🟢 | 🟢 | 🟢 | 🟢 | Investment-context connector |

Source: <https://docs.pluggy.ai/en/docs/open-finance/payment-data>. This is strong evidence
that an XP Pix row through Pluggy normally carries the counterparty **document**, but the
page says nothing about `endToEndId` or counterparty **name**. The standard Accounts API has
no E2E and no name (§4.2), so the aggregator cannot invent them; the document is the useful
part.

### 4.6 Partner Data Access API (not for account holders)

XP's developer portal also advertises partner data APIs for "captação, posição,
movimentação, produto, conta, comissão" with documentation and sandbox:
<https://developer.xpinc.com/>. Abstra's documentation describes XP's "Data Access" for
partner offices/consolidators (accounts, custody, fundraising, position, statement,
balance): <https://www.abstra.io/docs/tools/connectors/providers/xp-investimentos>. This is
a partner/advisor API, not a holder-facing statement API; its Pix field details are not
public. Do not plan DREX on it unless DREX becomes an XP partner.

---

## 5. Receipts (comprovante)

**Repository check:** `docs/research/receipt-layouts.md` covers 14 banks (Nubank, Itaú,
Bradesco, Banco do Brasil, Caixa, Santander, Inter, C6, Mercado Pago, PicPay, PagBank,
Sicoob, Sicredi, BTG) and has **no XP, Rico or Clear section** (verified by grep: zero `XP`,
three `rico/clear` hits are unrelated GERPED file names). This document is therefore the
first XP entry; there is no prior layout to verify or extend, only the cross-bank label
rules to reuse.

### 5.1 How the app shares a receipt

XP's help center: in the XP app, "Banco" > saldo > select the transaction > "Mostrar
comprovante"; the receipt can be shared:
<https://xpisupport1639484071.zendesk.com/hc/pt-br/articles/48593645206427-Onde-consulto-meus-comprovantes>.
The "Comprovantes" item is also in the "Conta" menu:
<https://xpisupport1639484071.zendesk.com/hc/pt-br/articles/48593505672603-Onde-consulto-os-comprovantes-das-minhas-transfer%C3%AAncias>.

**The shared artifact is a JPEG image, not a PDF and not plain text.** The public XP/Rico
Android app code shows:

- `ListViewHelper.writeBitmapToFile(...)` calls
  `bitmap.compress(Bitmap.CompressFormat.JPEG, 100, fileOutputStream)`:
  <https://github.com/estefano-nascimento/app-android/blob/main/app/src/main/java/br/com/xpinc/financecomponenents/success/model/ListViewHelper.java#L340>.
- `BaseExpandedReceiptActivity` builds `Intent("android.intent.action.SEND")`, sets type
  `"image/*"`, and puts the file URI in `Intent.EXTRA_STREAM`:
  <https://github.com/estefano-nascimento/app-android/blob/main/app/src/main/java/br/com/xpinc/financecomponenents/success/base/BaseExpandedReceiptActivity.java#L545-L548>.
- The Pix receipt screen inherits this share path: `PixReceiptExpandedActivity extends
  BaseExpandedReceiptActivity`:
  <https://github.com/estefano-nascimento/app-android/blob/main/app/src/main/java/br/com/xpinc/pix/pix_receipts/expanded/presentation/PixReceiptExpandedActivity.java#L55>.
- The method name `generatePDFToShare` is misleading; it calls
  `listViewHelper.generateImageToShare(...)`, which produces the bitmap/JPEG. Same file,
  around L470.

This is **app-model** evidence from a public decompiled APK mirror, not an official XP
statement about the share format. It is strong for the current Android app; iOS and the
web/internet-banking share may differ (unverified). It also means the receipt has **no text
layer at all** — every field must come from OCR or from the user pasting text. The JPEG has
no embedded text, so `pdftotext`-style extraction is impossible even if the user converts
the image to PDF.

### 5.2 Labels and E2E

The public app `strings.xml` contains:

| String resource | Value | Source |
|---|---|---|
| `pix_receipt_header_text` | `Comprovante de pagamento Pix` | <https://github.com/estefano-nascimento/app-android/blob/main/app/src/main/res/values/strings.xml#L1604> |
| `transaction_id` | `ID da transação` (printed receipts commonly add a colon: `ID da transação:`) | same file, L2807 |
| `pix_pending_receipt_pix_date` | `Data do Pix` | same file, L1591 |
| `pix_pending_receipt_value_label` | `Valor` | same file, L1596 |
| `pix_pending_receipt_send_to` | `Enviado para` | same file, L1592 |
| `pix_receipt_status` | `Status do Pix` | same file, L1606 |
| `pix_receipt_status_done` | `Realizado` | same file, L1607 |
| `pix_receipt_status_scheduled` | `Agendado` | same file, L1608 |
| `pix_receipt_title` | `Pix realizado` | same file, L1609 |
| `pix_qrcode_change_expanded_receipt_header` | `Comprovante de Pix Troco` | same file, L1598 |
| `pix_qrcode_withdraw_expanded_receipt_header` | `Comprovante de Pix Saque` | same file, L1600 |

The E2E label is therefore **`ID da transação`** in the app's string resources. Caveat: the
Pix receipt content is server-driven (`PixReceiptResponse.data` is a list of key/value
pairs; see
<https://github.com/estefano-nascimento/app-android/blob/main/app/src/main/java/br/com/xpinc/pix/pix_service/model/PixReceiptResponse.java>),
so the actual printed label/order could be supplied by the backend. I did not observe a real XP receipt; the label is an app-resource inference,
not a verified printed sample. The JSON records it, and it is listed under Unverified.

Field order is not published and was not observed. Do not hard-code an order; parse by
label (`ID da transação`, `Valor`, `Data do Pix`, `Enviado para`, `Status do Pix`) and
tolerate OCR noise.

### 5.3 Is a real sample published?

**No official sample was found.** The XP help-center articles describe how to open and share
the receipt but contain no receipt image or PDF:
<https://xpisupport1639484071.zendesk.com/hc/pt-br/articles/48593645206427-Onde-consulto-meus-comprovantes>,
<https://xpisupport1639484071.zendesk.com/hc/pt-br/articles/48593505672603-Onde-consulto-os-comprovantes-das-minhas-transfer%C3%AAncias>.
A scan of 201 XP/Rico/Clear/XP-Empresas help-center articles whose titles mention
comprovante/extrato/Pix/transfer found no receipt image or PDF sample; the only image URL
downloaded was empty, so no OCR sample was obtained. The public app mirror is not a sample. `sample_published = "no"`.

### 5.4 Does XP e-mail receipts?

Unknown. No XP help article found says a Pix receipt is e-mailed; the help center describes
in-app viewing and sharing. A search hit titled "Como é feito o envio dos contratos e
comprovantes?" is about contracts/receipts in the account/investment context, not a Pix
receipt e-mail statement, so it does not resolve the question:
<https://xpisupport1639484071.zendesk.com/hc/pt-br/articles/48594620667035-Como-%C3%A9-feito-o-envio-dos-contratos-e-comprovantes>.
`emails_receipt = "unknown"`.

### 5.5 Rico and Clear receipts

- Rico has parallel help articles and the app package includes Rico assets (`packages/rico`
  in the public APK tree:
  <https://github.com/estefano-nascimento/app-android/tree/main/app/src/main/assets/flutter_assets/packages/rico>), so the same app/receipt engine is likely. The Rico Pix article
  and the Rico Open Finance article mirror the XP ones:
  <https://xpisupport1639484071.zendesk.com/hc/pt-br/articles/48594456956699-A-Rico-tem-PIX>,
  <https://xpisupport1639484071.zendesk.com/hc/pt-br/articles/48594480828443-Como-posso-consultar-as-transfer%C3%AAncias-que-realizei-via-Pix-na-Rico-com-o-Open-Finance>.
- Clear has Conta Digital/Pix help articles; no Clear-specific receipt sample.
- The shared JPEG + `ID da transação` layout is likely reused; verify with one real Rico and
  one real Clear receipt before production. Listed under Unverified.

---

## 6. Open Finance

### 6.1 Is XP a data transmitter for accounts?

**Yes.** Banco XP S.A. is in the Open Finance Brasil participant directory, with three
brand entries: `Banco XP S.A.`, `Banco XP S.A. (Rico)`, `Banco XP S.A. (XP Empresas)`:
<https://openfinancebrasil.org.br/quem-participa/>.

Aggregator documentation confirms account/transaction sharing:

| Aggregator | XP coverage | Segments | Source |
|---|---|---|---|
| **Pluggy** | `XP Banking` Open Finance connector: Accounts 🟢, Transactions 🟢, Credit Cards 🟢, Investments 🟢, Inv. Transactions 🟢 | Pessoal, Empresarial | <https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage> |
| **Pluggy** | `XP Banking Empresas` (702) separate business connector; `XP Banking` (602) personal/business | Empresarial | Pluggy payment-data coverage shows `XP Banking (602)` and `XP Banking Empresas (702)`: <https://docs.pluggy.ai/en/docs/open-finance/payment-data> |
| **Pluggy** | `XP Investimentos` direct investment connector: Identity 🟢, Accounts 🔴, Cards 🟢, Transactions 🔴, Investments 🟢, Inv. Transactions 🟢, MFA 🟢, auto-updates 🟡 | Investimento | <https://docs.pluggy.ai/pt/docs/connections/connectors-coverage> |
| **Pluggy** | `Clear Corretora` (Investimentos): Accounts 🟢, Transactions 🟢, Cards 🟢, Investments 🟢 | Investimentos | <https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage> |
| **Pluggy** | `Rico Investimentos` (Investimentos): Accounts 🟢, Transactions 🟢, Cards 🟢, Investments 🟢 | Investimentos | same page |
| **Belvo** | `XP` `xp_br_retail` (Varejo): Accounts 🟢, Transactions 🟢, Credit 🟢, Loans 🟢, Savings 🟢; 12-month history | Personal | <https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions> |
| **Belvo** | `XP` `xp_br_business` (Negócios): Accounts 🟢, Transactions 🟢, Credit 🟢, Loans 🟢, Savings 🟢; 12-month history | Business | same page |
| **Klavi** | `348` `Banco XP S.A.`, business type `NATURAL` | Personal | <https://docs.klavi.ai/connect/participant-institutions> |
| **Klavi** | `1102` `Banco XP S.A. - Rico`, `NATURAL` | Personal (Rico) | same page |
| **Klavi** | `2348` `XP Empresas`, `LEGAL` | Business | same page |
| **Openi** | XP integration page: "XP tem contas PJ e PF entre as instituições disponíveis para conexão. Saldos e extratos chegam com o consentimento do titular" | Personal + Business | <https://openi.com.br/integracoes/xp> |
| **Celcoin** | No static supported-institution list; Celcoin's Open Finance "receptor" queries the OF Brasil brand directory dynamically (`GET /baas/v1/open/itp/participants/brands`, API key required) | unknown | <https://developers.celcoin.com.br/docs/listar-marcas-no-open-finance> |

**Notes and caveats:**

- Pluggy's OF page says the table is the union of contexts; a product marked 🟢 may be
  available only in one context. For XP, the row is `Pessoal, Empresarial` with Accounts
  and Transactions green, which is the relevant pair for pixhist.
- Pluggy's direct `XP Investimentos` connector does **not** cover accounts
  (`Accounts 🔴`) and has no transactions (`Transactions 🔴`); use the OF `XP Banking`
  connector for account/statement data, not the direct investment connector.
- Belvo's 12-month column is the aggregation history; it does not mean Belvo exposes the
  E2E. Belvo's transaction schema has `internal_identification`, which is not guaranteed
  to be the Pix E2E; the repo's `docs/research/aggregators.md` covers the mapping.
- Klavi lists **Banco XP S.A.** as `NATURAL` and **XP Empresas** as `LEGAL`; there is no
  separate Clear line. Rico is separate (`1102`).
- Pluggy's table lists `Clear Corretora`; the OF Brasil directory has no Clear brand, so
  Clear's Open Finance mapping is an aggregator alias/direct connector, not a separately
  registered participant. Verify before treating it as a distinct institution.
- Openi's page explicitly says PJ and PF accounts, balances and statements via consent.
- Celcoin is a receptor that can query the dynamic directory; a static "XP supported" claim
  would be wrong without an API-key query. This is listed under Unverified.

### 6.2 Is XP a data transmitter for investments/credit too?

The OF directory and Pluggy/Belvo list investments, credit cards and loans for XP; the
Accounts API is the relevant one for Pix statements. Investment data is out of scope for
DREX's Pix history, but the same consent can carry it. Pluggy's XP Banking row has
Investments and Inv. Transactions green; Belvo lists Credit/Loans/Savings. Sources above.

---

## 7. Cost and friction

### 7.1 Published account fees

| Item | Published value | Source |
|---|---|---|
| XP Conta Digital opening/maintenance | No opening or maintenance fee; TED withdrawal free | <https://xpisupport1639484071.zendesk.com/hc/pt-br/articles/48593431885083-Existe-algum-custo-para-abrir-ou-manter-a-conta-na-XP> |
| XP Empresas Conta Digital | No maintenance fee; Pix/TED free and unlimited | <https://www.xpempresas.com.br/conta-digital/> |
| Transfers via Conta Digital | Free at this time | <https://xpisupport1639484071.zendesk.com/hc/pt-br/articles/48593489904667-H%C3%A1-custo-para-a-realiza%C3%A7%C3%A3o-de-transfer%C3%AAncias> |
| BCB tariff table for Banco XP (PF) | Max R$ 0.00 for TED; max R$ 2.50 per extrato; standardized packages max R$ 36.00/36.00/59.00/82.00; card annuity max R$ 18,000.00 (as published) | <https://www.bcb.gov.br/fis/tarifas/htms/33264668.asp?frame=1&seg=bancossegmento01> |

The BCB table is a **maximum** table reported by the institution, not the actual price.
XP's help pages say transfers are free; the table's R$ 2.50 extrato maximum does not mean XP
charges it. The account itself is free per XP.

### 7.2 API / Open Finance cost and friction

- **API Pix:** no public price, contract, minimum volume, approval time or sandbox. If it
  exists, expect a bilateral contract, OAuth credentials and mTLS certificates (BCB
  standard). Not published by XP.
- **XP partner data APIs:** the developer portal advertises documentation and sandbox for
  partners, but no public pricing or self-serve signup:
  <https://developer.xpinc.com/>. `/apis` requires login.
- **Open Finance direct:** requires being an Open Finance participant (or a regulated
  receptor) with mTLS/FAPI certification and a consent journey. DREX is not a participant;
  the practical route is an aggregator.
- **Aggregators:** Belvo's public pricing page lists a "Launch" plan at R$ 1,500/month
  (from the repo's `docs/research/aggregators.md`; source
  <https://belvo.com/pt-br/planos-precos/>). Pluggy, Klavi and Openi publish no self-serve
  price on the pages consulted; they are sales-led. This is an aggregator cost, not an XP
  fee.
- **Time to production:** no XP-published SLA. Aggregator onboarding is typically
  contract + credentials + consent; the repo's aggregator research should be used for the
  commercial comparison. Do not quote an XP approval time without a source.

### 7.3 Friction specific to XP

- The developer portal's public catalogue is not browsable without login; a partner
  contract is the gate.
- The public app receipt is an image, so DREX's receipt ingestion needs OCR; that is a
  product cost, not an XP fee.
- Open Finance Accounts API lacks E2E and counterparty name; reconciliation needs a
  receipt/manual fallback. That is engineering friction, not a fee.

---

## 8. What DREX would need for XP

### 8.1 Best available path today

**Personal account (XP Conta Digital / Rico / Clear):**

1. **Open Finance via an aggregator** — Pluggy `XP Banking` (personal; Accounts +
   Transactions) or Belvo `xp_br_retail`. This yields amount, date, direction,
   `transactionId`, counterparty document (`partieCnpjCpf`) and counterparty ISPB
   (`codeISPB`) but **no E2E and no counterparty name**.
2. **Receipt ingestion** — the user shares the XP/Rico/Clear receipt; it is a JPEG, so the
   receipt connector must OCR it; the E2E label is `ID da transação`.
3. **No API Pix** — do not promise webhook-based real-time receiving for XP personal
   accounts until XP confirms API Pix.

**Company account (XP Empresas):**

1. **Open Finance via Pluggy `XP Banking Empresas` (702)**, Belvo `xp_br_business`,
   Klavi `2348` (LEGAL), or Openi. Same fields and same E2E/name gap.
2. **Receipt OCR** — same JPEG path; XP Empresas receipts may have a different header
   (`Comprovante de pagamento Pix` is the app string; the PJ app may vary) and must be
   sampled.
3. **Batch payments** — XP Empresas advertises "transações em lote" / batch payments on its
   product page: <https://www.xpempresas.com.br/conta-digital/>. No public API for them was
   found; this is not a Pix API and not a DREX ingest path. Do not assume a CNAB/PagFor
   integration without XP documentation.
4. **API Pix** — if XP confirms it for PJ, that is the best path: `GET /pix` polling plus
   `PUT /webhook/{chave}` and the standard `pix[]` envelope. Until then, no.

### 8.2 Concrete DREX work items

1. **Add an XP Open Finance account connector.** Use
   `GET {server}/accounts` and
   `GET {server}/accounts/{accountId}/transactions` (monthly backfill) +
   `.../transactions-current` (daily), with `{server}` the institution's
   `.../open-banking/accounts/v2` base. Map:
   - `transactionId` -> `raw.transaction_id` (not `e2e_id`)
   - `type == "PIX"` -> Pix candidate
   - `creditDebitType` -> direction
   - `transactionAmount.amount` -> `valor`
   - `transactionDateTime` -> `horario`
   - `partieCnpjCpf` -> counterparty document (normalize to digits)
   - `partieCompeCode` / `codeISPB` -> counterparty bank (map COMPE -> ISPB; prefer
     `codeISPB` when present)
   - `transactionName` -> description only; you may parse a name from it conservatively,
     but there is no structured counterparty name; never fail the row if parsing fails
   - `completedAuthorisedPaymentType` -> only write `TRANSACAO_EFETIVADA` rows; skip
     `LANCAMENTO_FUTURO`/`TRANSACAO_PROCESSANDO` for the append-only ledger
2. **Do not use `transactionId` as the E2E.** The Accounts API has no `endToEndId`; key the
   OF row by `(accountId, transactionId)` and leave `e2e_id` empty until a receipt or
   manual input supplies it. Add a conflict rule for a later receipt that supplies the E2E.
3. **Add an XP/Rico/Clear JPEG receipt parser.** Since the share is `image/*` JPEG, wire the
   image path to OCR (Tesseract/Google Vision) and parse by labels:
   `Comprovante de pagamento Pix`, `ID da transação`, `Valor`, `Data do Pix`,
   `Enviado para`, `Status do Pix`. Do not assume a PDF text layer. Add a fallback for
   `Comprovante de Pix Troco` / `Comprovante de Pix Saque`.
4. **Map the E2E label.** Accept `ID da transação` (XP app string) and OCR variants
   (`ID da transacao`, `ID da transação:`); validate the 32-character E2E shape. Treat
   `transactionId` / `Identificador` on other banks' receipts as a trap, as the repo's
   receipt research already warns.
5. **Map brands to the same ISPB.** Store `Banco XP S.A.` ISPB `33264668` for XP, Rico and
   Clear accounts; keep a `brand` field (`XP`, `Rico`, `Clear`, `XP Empresas`) for display.
   Confirm Clear's legal issuer before asserting it in customer-facing docs.
6. **Add aggregator connectors** (choose one commercial path):
   - Pluggy: `XP Banking` (602) and `XP Banking Empresas` (702); Clear Corretora and Rico
     Investimentos are investment-context connectors, not account/statement substitutes.
   - Belvo: `xp_br_retail` and `xp_br_business`.
   - Klavi: `348`, `1102`, `2348`.
   - Openi: XP PJ/PF.
   Map the aggregator's fields to the same canonical ingest item; keep `transactionId` and
   `partieCnpjCpf`/`codeISPB` as the dedupe inputs.
7. **Document the E2E gap in the connector capability matrix.** The XP OF connector is
   `e2e: no`, `counterparty_name: no`, `counterparty_document: yes`,
   `counterparty_bank: yes`, `history: 12 months` (API window), `direction: yes`.
   The UI should not claim "all Pix with E2E" for XP OF.
8. **If XP confirms API Pix, add the standard BCB connector:** `PUT /webhook/{chave}`,
   `GET /pix`, `GET /pix/{e2eid}`, OAuth2 + mTLS, standard `pix[]` envelope; store the
   webhook secret/cert per account; implement polling as the source of truth because the
   standard does not guarantee webhook retries. Do not reuse the Open Finance Payments API
   for this; it is a different product.
9. **Do not build on the Open Finance Payments API** unless DREX becomes an ITP or partners
   with one. It is institutional, has no list endpoint and no webhook; it cannot report the
   holder's historical outgoing Pix.
10. **Add a "XP Empresas" receipt/statement sample task.** The PJ app may use a different
    receipt header/field set than the PF app; collect one real PDF/JPEG sample from a
    consented test account before shipping the parser.

### 8.3 What would change the answer

- XP confirms API Pix for PJ/PF/MEI: the best path becomes API Pix + `GET /pix` + webhook
  for receiving; the OF connector remains for sent Pix/statement.
- XP adds `endToEndId` to its Open Finance Accounts payload (non-standard): the OF connector
  could carry E2E; verify with XP before relying on it.
- XP publishes a receipt PDF with a text layer: the OCR path can be simplified; verify with
  a real sample.
- XP exposes a holder-facing statement/export API: replace the aggregator; no public
  evidence today.

---

## Unverified

1. **Whether Banco XP offers BCB-standard API Pix at all** (PJ, PF or MEI). No public docs;
   the developer portal catalogue requires login and lists partner data APIs, not Pix.
   Confirm with XP before writing `offered: no` or building a connector.
2. **API Pix webhook authentication for XP** (mTLS CA/profile, IP allowlist, header token,
   HMAC), retry policy, payload deviations, sandbox URL, `GET /pix` retention/window.
   Nothing XP-specific is published.
3. **Whether XP Empresas Pay exposes a Pix receiving API** (as opposed to acquiring/PSP
   only). The help-center category exists, but no developer reference was found.
4. **Clear's legal issuer.** The Pix list has no Clear ISPB and the OF directory has no
   Clear brand; the mapping to Banco XP S.A. `33264668` is an inference from the shared
   Conta Digital/Pix help content, not a contract.
5. **Rico's exact legal issuer for the Conta Digital.** The OF brand is `Banco XP S.A.
   (Rico)` and Klavi code `1102`; no separate Pix ISPB. The contract naming the issuer was
   not found.
6. **The printed XP receipt label/order.** `ID da transação` is an app string resource; the
   Pix receipt data is server-driven and no real XP receipt sample was observed. Verify
   with a real PF and PJ receipt.
7. **Whether XP e-mails Pix receipts.** No help article or official page found.
8. **Whether the shared receipt is JPEG on iOS and internet banking.** The Android app code
   proves JPEG; other channels were not observed.
9. **Whether XP's Open Finance Accounts API always populates `partieCnpjCpf` and
   `codeISPB` for Pix.** The spec makes them conditional/business-required; XP's actual
   payloads were not observed.
10. **Whether XP's Open Finance `transactionId` ever equals the Pix E2E.** The spec says it
    is an institution id, not the E2E; XP-specific behavior was not observed.
11. **XP's Open Finance API rate limits/frequency class.** The repo research records the
    regulatory uncertainty; XP publishes no limit.
12. **Partner API pricing, minimum contract, approval time and production SLA.** The
    developer portal advertises a sandbox but no price or self-serve signup.
13. **Celcoin's XP support.** Celcoin queries the dynamic OF brand directory; a static
    supported list was not available without an API key.
14. **XP's app extrato history depth and whether it exposes E2E in the transaction list.**
    The help center describes the screen, not the fields.
15. **The exact accounts base path on XP's mTLS host.** The public portal lists the host for
    consents/payments and defers accounts to the OF docs; the standard base is
    `<host>/open-banking/accounts/v2`, so the expected XP path is
    `https://matls-banking-openfinance.xpi.com.br/open-banking/accounts/v2/accounts`, but
    this was not observed and must be confirmed with XP.

---

## Source access notes (failures and walls)

- `https://www.xpi.com.br/documentos/tarifas-pj/` and
  `https://www.xpi.com.br/documentos/contrato-de-abertura-de-conta-banco-xp-s-a/` returned
  **HTTP 403** to the reader/headless browser on 2026-12-07. The BCB tariff page was used
  instead for fee data; the contract text was not obtained.
- `https://developer.xpinc.com/apis` and `/documentacao` require login / rendered no
  catalogue; the public home and Open Finance page were used.
- `https://dev.xpinc.com/` returned **403**; `https://developers.xpinc.com/` and
  `https://api.xpinc.com/` did not resolve.
- The production help center `atendimento.xpi.com.br` article bodies are client-rendered
  and did not render via the reader; the public **Zendesk homologation** instance
  `xpisupport1639484071.zendesk.com` mirrors the same article IDs/content and was used.
  Treat those citations as official-but-homologation.
- The BCB Pix PDF for `20261130` returned 404; the `20261207` PDF and CSV were used.
- The public XP/Rico app mirror `estefano-nascimento/app-android` is a decompiled APK
  (JADX output), not an XP repository. Use it as **app-model** evidence only; do not cite
  it as XP documentation.
