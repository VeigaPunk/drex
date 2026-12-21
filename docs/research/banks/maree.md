# Maree — bank reconnaissance for DREX

Research date: **2026-12-07**. Read-only on the repository; no Maree credentials were used and no
account was opened. Every claim below carries the URL it came from; anything not confirmed is in
[Unverified](#9-unverified). Raw evidence (BCB participant list CSV/PDF, Open Finance directory
organisation JSON, OIDC discovery, account terms PDF, help-center HTML, Open Finance Accounts
2.5.1 spec) is in `banks/maree/raw/`.

At a glance:

| Question | Answer |
|---|---|
| Institution | `MAREE IP LTDA.` (BCB) / `Maree Instituição de Pagamento Ltda.` (contract), CNPJ 38.372.267/0001-82, ISPB **38372267** |
| Former name | `SHPP Brasil Instituição de Pagamento e Serviços de Pagamentos Ltda.` — same CNPJ; renamed, exact date not confirmed on a BCB page in this pass |
| Brand | **Maree** (ex-ShopeePay), the finance brand of Monee / Sea Limited (NYSE: SE) |
| Segments | **Both**, but asymmetric: PF consumer account + PJ account used mainly by Shopee sellers; no public PJ product page |
| BCB API Pix (receiving) | **Not offered.** No `/cob`, `/cobv`, `/pix`, `/webhook/{chave}`, no portal, no sandbox; Pix is app-only |
| Webhook | **None.** No callback, no mTLS/IP allowlist/HMAC to document |
| Received-Pix list | **No** `GET /pix`. Open Finance Accounts lists received Pix without `endToEndId` |
| Sent Pix | No direct sending API/webhook. Open Finance Accounts lists outgoing Pix (12-month window) without `endToEndId` |
| Statement API | **Open Finance Accounts only** (`/accounts/v2/.../transactions`); counterparty document + ISPB, **no name**, no e2e |
| Receipt | In-app only; no official sample found; share format and e2e label **unknown** |
| Open Finance | **Data transmitter** with two active authorisation servers (`Maree (Shopee)` PF and `Shopee Vendedor` PJ), accounts 2.5.1 self-certified; also an **ITP** (`payments-pix` 5.0.0) |
| Best DREX path today | Personal: Open Finance Accounts via an aggregator + the in-app receipt for the e2e. Company: receipt-first; the seller OF brand has no known aggregator. No API Pix to connect |
| Confidence | medium |

## 1. Identity

### 1.1 Legal entity and ISPB

- The Banco Central **“Lista de participantes ativos do Pix”** of 2026-12-07 has exactly one row for
  the brand (leading CSV row number omitted):
  `687;MAREE IP LTDA.;38372267;38.372.267/0001-82;Instituição de Pagamento;Sim;Indireta;Obrigatória;Provedor de Conta Transacional;Sim;Não`
  (<https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv>,
  saved as `raw/bcb-participantes-20261207.csv`; PDF rendering
  <https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix_pdf/lista-participantes-instituicoes-em-adesao-pix-20261207.pdf>,
  saved as `raw/bcb-participantes-20261207.pdf`, row 688).
  Reading the columns: authorised by BCB **yes**; SPI participation **indirect**; Pix participation
  **mandatory**; modality **Provedor de Conta Transacional**; payment initiation **yes**; FSS **no**.
- The repository copy is `server/data/participants.json`, ISPB `38372267`, name `MAREE IP LTDA.`
  (provenance in `docs/research/participants.md`).
- The account contract names the contracting entity as **Maree Instituição de Pagamento Ltda.**,
  CNPJ **38.372.267/0001-82**, Avenida Brigadeiro Faria Lima 949, cj. 601, Pinheiros, São Paulo/SP,
  “instituição de pagamento autorizada a funcionar pelo Banco Central do Brasil”
  (<https://help.shopee.com.br/portal/4/article/224229>, PDF at
  <https://fileproxycdn-latam.cs.susercontent.com/api/v5/service/download/permanent/helpcenter-fe/489777be2bb64db0a1320d2446627088.pdf>,
  saved as `raw/termos-maree.pdf`, page 1).
- **Former name.** The Open Finance directory still registers the legal entity as
  `SHPP Brasil Instituicao de Pagamento e Servicos de Pagamentos Ltda.`, `RegistrationNumber`
  **38372267000182**, `OrganisationName` `SHOPEE`, size `SCD/SEP`, status `Active`
  (<https://data.directory.openbankingbrasil.org.br/participants>, saved as
  `raw/of-org-shopee.json`). Same CNPJ as the BCB row, so this is the same institution before the
  renaming; the brand in its `CustomerFriendlyName` is already `Maree (Shopee)`.
  `[INFERENCE]` The renaming is the reason the two official sources disagree on the legal name; the
  BCB list and the contract are current, the OF directory lags on `LegalEntityName`.
- **Different legal entities, no Pix ISPB.** The privacy policy lists three Maree entities:
  Maree Instituição de Pagamento Ltda. (CNPJ 38.372.267/0001-82), Maree Sociedade de Crédito,
  Financiamento e Investimento S.A. (63.055.668/0001-56) and Maree Sociedade de Crédito Direto S.A.
  (48.751.854/0001-36)
  (<https://seller.br.shopee.cn/edu/article/28166/Politica-de-Privacidade-Maree>). Neither 63.055.668
  nor 48.751.854 appears in `server/data/participants.json`, and the BCB active Pix list has no
  second Maree row, so the payment account and the Pix identity are the IP only.
- **Brand lineage.** “Maree (ex-ShopeePay) é a marca de serviços financeiros da Monee no Brasil.
  Monee é parte da Sea Limited (NYSE: SE)” (<https://maree.com.br/sobre-nos/>). App listings:
  Google Play `com.shopeepay.br`, developer “Maree Instituicao de Pagamento LTDA”, 100 mil+
  downloads (<https://play.google.com/store/apps/details?id=com.shopeepay.br&hl=pt_BR&gl=BR>);
  App Store id 6756925132 (<https://apps.apple.com/br/app/maree-conta-e-cr%C3%A9dito/id6756925132>).
- **Scale.** 4,096,444 active Pix keys on 2026-11-30, rank **#25** of 844 ISPB
  (`banks/_ranking.md`; underlying BCB DICT series
  <https://www.bcb.gov.br/estabilidadefinanceira/pix-em-numeros-estatisticas>). PF keys 4,095,467,
  PJ keys 977 — the base is overwhelmingly personal.

### 1.2 Segments

**Both personal and company, with the company side tied to Shopee selling.**

- Contract clause 2.4 admits “(i) pessoas físicas residentes no Brasil, maiores de 18 anos ou
  emancipados, com inscrição ativa e regular no CPF; ou (ii) pessoas jurídicas regularmente
  constituídas, com sede no Brasil e inscrição ativa e regular no CNPJ”
  (`raw/termos-maree.pdf`, p. 4). Clause 2.7 regulates the PJ representative.
- Clause 5.1 allows **20 Pix keys for a PJ** versus 5 for a PF; clause 4.1(d) credits “valores
  provenientes de vendas realizadas na plataforma Shopee, quando o Usuário atuar como vendedor”
  (same PDF, pp. 9 and 7).
- The Open Finance directory has a **second authorisation server named `Shopee Vendedor`** under the
  same organisation, with `customers-business` 2.3.0 and `accounts` 2.5.1 endpoints on
  `seller-openbanking.shopee.com.br` (`raw/of-org-shopee.json`). That is the seller (PJ) data
  surface.
- However, **no public PJ account product page exists**: the site navigation is Conta Digital /
  Crédito / Seguros e Serviços, and the marketing copy is consumer-oriented
  (<https://maree.com.br/conta-digital/>, <https://maree.com.br/credito/>). The PJ account is
  documented only in the contract and the seller privacy/help material. `[INFERENCE]` PJ accounts
  are opened in practice for Shopee sellers, not as a general business-account offer.

## 2. Banco Central API Pix (receiving side)

### 2.1 Not offered

Maree does **not** expose the BCB API Pix. Evidence:

- **No developer surface.** `developers.maree.com.br`, `api.maree.com.br`, `dev.maree.com.br` and
  `docs.maree.com.br` return NXDOMAIN (probed 2026-12-07). `maree.com.br/developers` and
  `maree.com.br/api` return the marketing SPA shell (HTTP 200, 17,410 bytes, identical to `/`), not
  a portal. The OF directory’s `DeveloperPortalUri` is `null` for both authorisation servers
  (`raw/of-org-shopee.json`).
- **No API in the contract.** The payment-services list is “transferências entre Contas Maree;
  transferências para contas mantidas em outras instituições; pagamentos e transferências via Pix;
  pagamentos de compras na Shopee; pagamento de boletos; pagamento de obrigações de produtos”, all
  “por meio da Plataforma” — the app
  (`raw/termos-maree.pdf`, clause 1). There is no API/developer product, no credential process, no
  OAuth scope, no certificate programme and no sandbox mentioned anywhere in the 21 pages.
- **No API help article.** The Maree help-center articles in the sitemap
  (<https://help.shopee.com.br/sitemap.xml>) cover activation, Pix send/receive/schedule, keys, MED,
  statement download, Open Finance and fees; none mentions an API, webhook, client id or sandbox.
- **The only machine interface found is Open Finance** (§6), a regulated consent API for third
  parties, not a customer-facing API Pix.
- The BCB itself requires a PSP that *offers* API Pix to implement it
  (Regulamento do Pix art. 15-A/15-B,
  <https://www.bcb.gov.br/api/conteudo/app/normativos/exibenormativo?p1=Resolu%C3%A7%C3%A3o%20BCB&p2=1>),
  but offering is not mandatory in general: Pix participation is mandatory above 500,000 active
  accounts (art. 3º), while API Pix is the channel *if* the PSP automates receivables. Maree
  automates nothing outside its app. `[INFERENCE]` This is consistent with a consumer wallet that
  has no merchant acquiring product.

### 2.2 Credentials, scopes, certificates, sandbox

Not applicable: there is no API Pix contract, portal, OAuth client, scope set, mTLS certificate
programme or sandbox to obtain. The OF OIDC scopes (`accounts`, `consents`, `payments`, …) belong to
the Open Finance APIs (§6), not to API Pix.

### 2.3 Webhook

None. There is no `PUT /webhook/{chave}`, no callback URL and therefore no callback authentication
(mTLS, IP allowlist, header token or HMAC), no retry policy, and no envelope that could deviate from
the standard `{"pix":[{endToEndId,valor,horario,txid?,chave?,infoPagador?,devolucoes?}]}`. Sources:
the app-only service list (`raw/termos-maree.pdf` clause 1) and the absence of any API article in
the help-center sitemap.

### 2.4 Received-Pix list

No `GET /pix` and no `/pix/{e2eid}`. The only machine-readable list of received Pix is the Open
Finance Accounts transactions endpoint (§4), which does not carry `endToEndId`. Because there is no
`GET /pix`, there is no Maree maximum window or retention rule for it; the BCB spec’s own
`GET /pix` allows `inicio`/`fim` with pagination up to 1000 items and no explicit maximum window
(<https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml>; see
`docs/research/bcb-pix-api.md` §3–4).

## 3. Pix sent by the account holder

- **No dedicated sending API and no status webhook.** Sending is app-only: “Na sua conta Maree,
  selecione ‘Pix’ > ‘Transferir’ > ‘Chave Pix’ … insira o PIN”
  (<https://help.shopee.com.br/portal/4/article/145905>). There is no customer-facing
  transfer/payment-initiation API for the account holder and nothing reports a sent Pix with its
  `endToEndId`; the only API that returns outgoing rows is Open Finance, next.
- **Open Finance does report outgoing rows**, because the certified Accounts API returns account
  transactions and `creditDebitType = DEBITO` marks money leaving. Endpoints from the directory’s
  `ApiDiscoveryEndpoints` for the `accounts` family (`raw/of-org-shopee.json`):
  - `GET https://openbanking.shopee.com.br/open-banking/accounts/v2/accounts`
  - `GET .../accounts/{accountId}/transactions`
  - `GET .../accounts/{accountId}/transactions-current`
  - also `.../balances`, `.../overdraft-limits`
  and the PJ equivalents on `https://seller-openbanking.shopee.com.br/open-banking/accounts/v2/...`.
- **Fields on each row (Open Finance 2.5.1):** `transactionId`,
  `completedAuthorisedPaymentType`, `creditDebitType`, `transactionName`, `type`,
  `typeAdditionalInfo`, `transactionAmount.amount` / `.currency`, `transactionDateTime`,
  `partieCnpjCpf`, `partiePersonType`, `partieCompeCode`, `partieBranchCode`, `partieNumber`,
  `partieCheckDigit`, `codeISPB`
  (<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml>,
  `AccountTransactionsData`). **There is no `endToEndId`, `txid`, `pixKey`, `partieName` or
  `refundOf` field.** The only Pix marker is `type = "PIX"`; direction is `creditDebitType`.
- **History:** `/transactions` allows at most **12 months in the past + 12 months in the future**;
  `/transactions-current` allows **7 days in the past + 12 months in the future**; page size max
  1000, sorted newest first (same spec, paths and `fromBookingDate`/`toBookingDateMaxLimited`).
  So it can list history, not merely look up an id you already hold — but it cannot give the e2e.
- **`transactionId` is not the e2e.** The spec defines it as an institution-provided identifier and
  never authorises the e2e mapping; the Orientações page requires it to be stable and immutable for
  PIX from D0 but does not equate it with the e2e
  (<https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252/Orienta+es+-+DC+Contas>;
  analysis in `docs/research/open-finance-accounts-api.md` §4.3). Whether Maree happens to put the
  e2e there is untested and must not be assumed.
- **Maree as payment initiator.** The directory also registers `payments-pix` 5.0.0,
  `payments-consents` 5.0.0 and Pix Automático families on
  `https://openbanking.shopee.com.br/open-banking/payments/v5/...` with a self-certification
  (`.../payments/5.0.0/38372267_Payments-v5_payments_v5.0_02-07-2026.json`). That makes Maree an
  **ITP** able to initiate Pix from *other* institutions’ accounts with consent — not an API that
  reports its own account holder’s sent Pix (`raw/of-org-shopee.json`; Payment Initiation 5.0.0
  spec `POST /pix/payments`, `GET /pix/payments/{paymentId}` carries `endToEndId`,
  <https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_payment_initiation_-_open_finance_brasil/5.0.0.yaml>).
  The help article confirms the user journey: “O pagamento é iniciado em um outro aplicativo, e ao
  selecionar a Shopee como método de pagamento, você será direcionado para a Maree”
  (<https://help.shopee.com.br/portal/4/article/157523>).

## 4. Statement (extrato) API

- **Direct statement API: none.** The contract says the user can consult “o histórico das
  Transações realizadas, o saldo disponível na Conta Maree e o respectivo extrato” through the
  Plataforma, and request older periods from support (`raw/termos-maree.pdf`, clause 4.5). The app
  generates and downloads the statement: “Clique em ‘Eu’ > ‘Extrato da conta’ > Escolha o período”,
  with **periods up to 12 months** and **history up to 3 years** in the app
  (<https://help.shopee.com.br/portal/4/article/174179>). There is no internet-banking channel
  (no `internetbanking.maree.com.br`, `conta.maree.com.br`, `banco.maree.com.br` DNS).
- **Open Finance statement: yes.** With a consent held by an authorised receiver/aggregator, Maree
  exposes the Accounts API. The `accounts` family is `Active`, version 2.5.1, `FamilyComplete:
  false`, `CertificationStatus: Self-Certified`, certification 31/07/2026–31/07/2027
  (`raw/of-org-shopee.json`; certificate entry
  <https://github.com/OpenBanking-Brasil/conformance/blob/main/submissions/functional/accounts/2.5.1/38372267_2.5.1_accounts_v2.5.1_31-07-2026.json>).
- **e2e: no.** The certified 2.5.1 schema has no `endToEndId` (see §3).
- **Counterparty: partially.** `partieCnpjCpf` (CPF 11 digits or alphanumeric CNPJ 14 chars),
  `partiePersonType`, `partieCompeCode`, `codeISPB`, branch/account fields; **there is no
  counterparty name field**. `transactionName` is free text and must not be parsed as the name.
  `partieCnpjCpf` is conditionally required for Pix under the OF rules but batch Pix and exceptions
  can omit it, so the puller must tolerate null
  (same spec; <https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252>).
- **History depth:** 12 months per request for `/transactions`; the regulatory minimum is also 12
  months, and the account closure article says a restricted/closed account must request the
  statement by form (<https://help.shopee.com.br/portal/4/article/174420>). The app keeps 3 years of
  history but only exports 12 months per document.
- **Who may use it:** only an Open Finance participant/authorised receiver with a valid consent.
  Maree is the transmitter; a self-hosted DREX is not a participant and must go through an
  aggregator. Required consent permissions: `ACCOUNTS_READ`, `ACCOUNTS_TRANSACTIONS_READ`,
  `RESOURCES_READ` (<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_consents_-_open_finance_brasil/3.4.0.yaml>).

## 5. Receipts

- **Channel: app only.** The receipt is reached from the statement: “selecione ‘Extrato’ > filtre
  ‘Pix’ > localize a transação > clique na transação para conferir o comprovante”, or “Pix >
  ‘Extrato Pix’ > período > filtro de status > transação”. There is no web channel
  (<https://help.shopee.com.br/portal/4/article/147865>).
- **Share format: unknown.** The help center only says the receipt is viewed inside the app; it
  does not describe a share sheet, a PDF export, an image or a text copy. No help article, site
  page, store listing or press item was found that shows the shared artifact
  (<https://help.shopee.com.br/portal/4/article/147865>).
- **E2E label: unknown.** The BCB requires the receipt to show the EndToEndID under “ID/transação”
  (Requisitos Mínimos para a Experiência do Usuário, p. 16:
  “O ID/transação refere-se ao ‘EndtoEndID’ presente na pacs.008”,
  <https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf>),
  but Maree’s own label is not documented and was not observed on a real receipt. The contract and
  help center never print the label.
- **No published sample.** No Maree sample appears in the help center (article 147865 has zero
  `<img>` tags), the site, the Play/App Store screenshots (all marketing), or the Open Finance
  material. `docs/research/receipt-layouts.md` has no Maree/Shopee entry (grep count 0), so there
  is nothing to extend.
- **E-mail:** unknown. The help center describes in-app receipts only; the contract mentions e-mail
  as a contact channel, not as a receipt delivery mechanism. `[INFERENCE]` No evidence of e-mailed
  receipts.
- **Practical direction for DREX:** do not hard-code a label. Accept `ID da transação`,
  `ID/Transação`, `ID/transação` and an unlabelled isolated 32-char id, join a wrapped id across
  lines, and treat the receipt as image-or-PDF until a real sample settles it.

## 6. Open Finance

- **Data transmitter: yes.** The OF directory lists the organisation `SHOPEE` (CNPJ 38372267000182)
  with two active authorisation servers:
  - `Maree (Shopee)` — issuer `https://auth.open.shopee.com.br`, `SupportsRedirect: true`,
    `DeveloperPortalUri: null`, `OpenIDDiscoveryDocument`
    <https://auth.open.shopee.com.br/.well-known/openid-configuration>, API families including
    `accounts` 2.5.1, `customers-personal` 2.3.0, `consents`, `resources`, `loans`, `financings`,
    `payments-pix` 5.0.0, Pix Automático, and open-data families.
  - `Shopee Vendedor` — issuer `https://seller-auth.open.shopee.com.br`, `customers-business` 2.3.0
    and `accounts` 2.5.1.
  (`raw/of-org-shopee.json`, from
  <https://data.directory.openbankingbrasil.org.br/participants>.)
- **The help center confirms the transmission direction:** “[Open Finance] Transmissão de dados (da
  Maree para outras instituições)” tells the user to start the flow in the *other* institution, pick
  Maree, confirm in the Maree app, and lists “Meus compartilhamentos > Enviando para”. It also says
  deleting the Maree account ends both received and sent sharing
  (<https://help.shopee.com.br/portal/4/article/180823>).
- **Consent duration:** 12 months or unlimited, renewable 60 days before expiry, per the help
  center (<https://help.shopee.com.br/portal/4/article/171542>).
- **Scopes:** the OIDC discovery lists `openid`, `consents`, `customers`, `accounts`, `resources`,
  `loans`, `financings`, `payments`, `recurring-payments`, etc., with
  `tls_client_certificate_bound_access_tokens: true` and mTLS token/introspection/revocation
  endpoints on `https://mtls.open.shopee.com.br/oauth/as/token`
  (`raw/auth-oidc.json`). Production client certificates are ICP-Brasil BRCAC under the Open
  Finance rules (`docs/research/open-finance-participation.md` §3.2); Maree does not publish a
  certificate programme of its own.
- **Aggregators with developer APIs that list Maree/Shopee:**
  - **Klavi** — `Shopee` appears in its Participant Institutions table as `999 / Shopee / NATURAL`
    (PF only) (<https://docs.klavi.ai/connect/participant-institutions>; table parsed from the page:
    Institution Code 999, Name Shopee, Business Type NATURAL). `[INFERENCE]` “Shopee” is the Klavi
    label for the Maree/Shopee OF brand.
  - **Tecnospeed PlugBank** — no Maree/Shopee row in its 136-institution list
    (<https://atendimento.tecnospeed.com.br/hc/pt-br/articles/35369165374871-Bancos-Dispon%C3%ADveis-para-Extratos-Open-Finance>).
  - **Pluggy** — no Maree/Shopee row in its 142-row OF coverage table
    (<https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage>).
  - **Belvo** — no Maree/Shopee row in its 48-row OFDA list
    (<https://developers.belvo.com/products/aggregation_brazil/aggregation-brazil-institutions>).
  - **Openi4Devs** — no Maree/Shopee page in its integration sitemap (3,661 integration URLs
    checked, <https://openi.com.br/sitemap.xml>).
  - **Celcoin** — no static institution list; its docs resolve the live OF directory at runtime
    (<https://developers.celcoin.com.br/docs/accounts>), so coverage is unconfirmed.
  - **Official directory** — `Maree (Shopee)` and `Shopee Vendedor` both appear among the 137
    brands with an active `accounts` API (`banks/_aggregator-coverage.md` Appendix F).
- **PJ reach through aggregators:** none of the public lists above shows a `Shopee Vendedor` (PJ)
  connector; the OF directory does. `[INFERENCE]` PJ Maree data is reachable in principle but no
  aggregator documents it.

## 7. Cost and friction

- **Fees (published):** account use is free; the only fee in the contract is **R$ 15.00/month
  inactivity** after 90 days without movement (`raw/termos-maree.pdf`, clause 8.2), and the help
  center says Pix by key, QR and Copia & Cola is free both to send and to receive
  (<https://help.shopee.com.br/portal/4/article/146239>).
- **BCB tariff page (PJ):** the institution reports **no tariffs** (“Esta instituição não informou
  as tarifas praticadas”) on the Pessoa jurídica frame
  (<https://www.bcb.gov.br/fis/tarifas/htms/38372267a.asp?frame=1>). The PF frame link redirected to
  the BCB legacy page in this pass and was not read; this is a reporting gap, not a statement that
  everything is free.
- **Account opening:** app-only, Shopee login, document upload (CNH/RG issued in the last 10 years),
  validation **up to 3 business days**
  (<https://help.shopee.com.br/portal/4/article/118803>).
- **API cost/approval/time:** not applicable — there is no API Pix, no contract, no minimum, no
  manual approval, no sandbox and no production credential timeline to obtain from Maree.
- **Open Finance cost** is aggregator-side: data plans in the market start at R$ 279.90/month
  (Openi), R$ 1,500/month (Belvo Launch), R$ 2,500/month (Pluggy data), with free personal tiers at
  Meu Pluggy (5 connections) and Klavi sales-led
  (`docs/research/aggregators.md`; `banks/_aggregator-coverage.md` §1).

## 8. What DREX would need for this institution

**Best available path today**

- **Personal account:** (1) Open Finance Accounts via an aggregator that supports the `Maree
  (Shopee)` brand — Klavi is the only vendor found listing `Shopee`; Pluggy/Belvo/Tecnospeed do not
  — to list 12 months of transactions in both directions; (2) the in-app receipt to recover
  the `endToEndId`, because the OF row does not carry it. Rows without an e2e become unconfirmed
  entries keyed by `transactionId`.
- **Company account:** the same Open Finance path against the `Shopee Vendedor` server
  (`seller-openbanking.shopee.com.br`), for which **no aggregator coverage was found**; in practice
  the PJ path is receipt-first and OF only if a vendor onboards the seller brand.

**Concrete work items**

1. **Do not build an `api`/`bcb_pix_webhook` connector for Maree.** There is no BCB API Pix, no
   `PUT /webhook/{chave}`, no OAuth scope, no mTLS certificate programme and no sandbox. Document
   this as a hard limitation in the connector picker.
2. **Register two Open Finance connectors**: `maree-pf` (brand `Maree (Shopee)`, issuer
   `auth.open.shopee.com.br`) and `maree-pj` (`Shopee Vendedor`, issuer
   `seller-auth.open.shopee.com.br`), both scopes `ACCOUNTS_READ`,
   `ACCOUNTS_TRANSACTIONS_READ`, `RESOURCES_READ`, consent held by the aggregator.
3. **Write a puller** against `GET /open-banking/accounts/v2/accounts` then
   `/{accountId}/transactions` (12-month backfill) and `/transactions-current` (daily 7-day window)
   on `openbanking.shopee.com.br` for PF and `seller-openbanking.shopee.com.br` for PJ.
4. **Map fields:** `type = PIX`, `creditDebitType` CREDITO/DEBITO,
   `transactionAmount.amount` string (2–4 decimals) to centavos, `transactionDateTime`,
   `partieCnpjCpf`, `codeISPB`, `partieCompeCode`, `transactionName`; keep `txid` and `refund_of`
   null.
5. **Create unconfirmed entries keyed by `transactionId`** and retain the full OF row in `raw`,
   because the API has no `endToEndId`; promote to a confirmed Pix entry when a receipt supplies the
   `E…`/`D…` id for the same amount, time, direction and counterparty.
6. **Add a Maree receipt parser** that accepts `ID da transação`, `ID/Transação` and an unlabelled
   isolated 32-char id, joins a wrapped id across lines, handles `dd/MM/yyyy HH:mm:ss` and
   `R$ 1.234,56`, and treats the receipt as image-or-PDF (unknown text layer). Do not assume a
   single label before a real sample is obtained.
7. **Obtain one real Maree receipt** (PF and PJ) to learn the exact label, share format and whether
   an e-mail copy exists before finalising the parser; do not guess.
8. **Handle consent expiry/revocation** (401/403 → reconnect), aggregator rate limits and the
   12-month retention horizon; the app keeps 3 years but exports 12 months per document.
9. **Label Maree as Open Finance only, PF+PJ but aggregator-dependent, e2e-unavailable** in the UI;
   show an unconfirmed state instead of inventing an id.
10. **Do not implement `GET /pix` polling or mTLS callback verification** for Maree; there is
    nothing to poll and no callback.
11. **Treat the PJ connector as unproven** until an aggregator confirms `Shopee Vendedor`
    onboarding; keep PJ in “receipt-only” mode by default.
12. **Add a promotion rule** that reconciles OF rows to receipts by amount, date, direction and
    counterparty document/ISPB, then replaces the unconfirmed entry with the e2e-keyed one.

## 9. Unverified

1. **Exact e2e label and receipt layout.** No official sample, screenshot or help article shows the
   printed receipt, and the app’s share format was not observed. The label could be
   `ID da transação`, `ID/Transação` or something else; the format (PDF text layer vs image) is
   unconfirmed.
2. **Whether Maree e-mails a receipt.** No help article or contract clause mentions it; only
   in-app delivery is documented.
3. **Whether the shared receipt PDF (if any) has a text layer.**
4. **Whether `transactionId` equals the Pix e2e for Maree.** The OF spec forbids assuming it; not
   tested against a production response.
5. **Whether Maree offers API Pix to any private/partner segment.** Absence of evidence (no portal,
   docs, DNS, contract clause, help article, sandbox), not a formal Maree statement.
6. **The exact legal name in the OF directory vs the BCB list.** Same CNPJ; the directory still says
   `SHPP Brasil Instituicao de Pagamento e Servicos de Pagamentos Ltda.` while the BCB list and
   contract say `Maree Instituição de Pagamento Ltda.`; the renaming date is not confirmed on a BCB
   page read in this pass.
7. **Klavi’s `Shopee` row = Maree.** The Klavi table says `999 / Shopee / NATURAL`; it does not name
   Maree or the CNPJ. The mapping is inferred from the OF directory brand.
8. **Aggregator coverage of the PJ (`Shopee Vendedor`) brand.** None of Pluggy, Belvo, Klavi,
   Tecnospeed or Openi lists it; Celcoin resolves the directory at runtime.
9. **Whether Maree’s OF `accounts` family is `FamilyComplete=false` because some account types are
   omitted** (e.g. only payment accounts), and whether the PJ server returns the same fields.
10. **Whether the 3-year app history includes a downloadable file or only on-screen rows.**
11. **Certificate profile accepted by `openbanking.shopee.com.br`.** The endpoint returns
    `400 No required SSL certificate was sent`; the accepted CA/BRCAC profile is not published by
    Maree and follows the OF rules only by inference.
12. **Real account approval time, refusal rate and PJ onboarding friction.** Only the “up to 3
    business days” document-validation claim.
