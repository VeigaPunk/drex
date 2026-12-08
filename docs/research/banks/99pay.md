# 99Pay — bank reconnaissance for DREX

Research date: **2026-12-07**. Read-only on the repository; no 99Pay credentials were used and no
account was opened. Every claim below carries the URL it came from; anything not confirmed is in
[Unverified](#unverified). Raw evidence (BCB CSV, Open Finance directory JSON, 99Pay pages, App
Store metadata) is in `banks/raw/99pay/`.

At a glance:

| Question | Answer |
|---|---|
| Institution | `99PAY IP S.A.` / `99PAY INSTITUICAO DE PAGAMENTO S.A.`, CNPJ 24.313.102/0001-25, ISPB **24313102** |
| Second entity | `99Pay Sociedade de Crédito, Financiamento e Investimento S.A.` — credit only, **no separate Pix ISPB** in the BCB active list |
| Segments | **Personal only.** Account terms restrict holders to “pessoa física … CPF em situação regular”; no PJ/MEI account |
| BCB API Pix (receiving) | **Not offered.** No `/cob`, `/cobv`, `/pix`, `/webhook/{chave}`; Pix is app-only |
| Webhook | **None.** No callback, no mTLS/IP allowlist/HMAC to document |
| Received-Pix list | **No** `GET /pix`. Open Finance transactions list received Pix, but without `endToEndId` |
| Sent Pix | No direct sending API. Open Finance transactions list outgoing Pix (12-month window) without `endToEndId` |
| Statement API | **Open Finance Accounts only** (`/accounts/v2/.../transactions`); counterparty document + ISPB, no name, no e2e |
| Receipt | In-app only (no internet banking published); no official sample found; e2e label **unknown** |
| Open Finance | **Data transmitter** for personal accounts (role `DADOS`, accounts 2.5.1 certified); Pluggy, Klavi, Tecnospeed list it, Openi only on its marketing page |
| Best DREX path today | Personal: Open Finance Accounts via an aggregator + receipt share for e2e. Company: not applicable |

## 1. Identity

- Name check: no entity called “99 Pagamentos” appears in the BCB Pix participant list; the brand is
  **99Pay**, legal name `99PAY IP S.A.` / `99PAY INSTITUICAO DE PAGAMENTO S.A.` (BCB CSV above; Open
  Finance directory below).
- Scale: in the repository’s 2026-11-30 ranking of active Pix keys, 99Pay is **#13** with
  **22,703,653 keys (2.1938% of the national stock)** (`banks/_ranking.md`; the underlying BCB series
  is the DICT key stock at <https://www.bcb.gov.br/estabilidadefinanceira/pix-em-numeros-estatisticas>).
- The Banco Central **“Lista de participantes ativos do Pix”** of 2026-12-07 has one 99Pay row
  (leading CSV row number omitted):
  `99PAY IP S.A.;24313102;24.313.102/0001-25;Instituição de Pagamento;Sim;Direta;Facultativa;Provedor de Conta Transacional;Sim;Não`
  (<https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv>,
  downloaded to `raw/99pay/pixpart.csv`). The repository copy is
  `server/data/participants.json` (row `24313102`, name `99PAY IP S.A.`, short name `99Pay`) and its
  provenance is documented in `docs/research/participants.md`.
- The account terms name the contracting entity **99PAY INSTITUIÇÃO DE PAGAMENTO S.A.**, CNPJ
  **24.313.102/0001-25**, Avenida Paulista 1.921, Bela Vista, São Paulo/SP
  (<https://99app.com/legal/termos/termos-e-condicoes-de-uso-de-conta-de-pagamento-pre-paga-99pay/>,
  clause 1.1). The same CNPJ appears on the institutional page
  (<https://99app.com/99pay/a-99pay/>).
- A **second legal entity** exists: `99Pay Sociedade de Crédito, Financiamento e Investimento S.A.`,
  which grants the personal loan; the payment account is the IP
  (<https://99app.com/99pay/seguranca/>: “Já os empréstimos são concedidos pela 99Pay Sociedade de
  Crédito, Financiamento e Investimento S.A.”). The 2025 milestone “Passa a operar também como
  Sociedade de Crédito, Financiamento e Investimento” is on
  <https://99app.com/99pay/a-99pay/>. The BCB active Pix list has **no other row whose name contains
  “99Pay” or “99”**, so the SCFI is not a separately listed Pix participant under that name (same
  CSV).
- **Segments: personal only.** The BCB row also marks `Iniciação de Transação de Pagamento = Sim`
  (matching the Open Finance `PAGTO` role); that is payment initiation, not a company account.
  Terms clause 4.1: “Pode abrir a Conta Digital a pessoa física que:
  (a) seja maior de 18 anos; (b) tenha CPF …; e (c) resida no Brasil”
  (<https://99app.com/legal/termos/termos-e-condicoes-de-uso-de-conta-de-pagamento-pre-paga-99pay/>).
  The account page repeats “aberta a qualquer pessoa a partir de 18 anos, com CPF em situação
  regular” (<https://99app.com/99pay/conta/>). No PJ/MEI account product is published: the
  institutional FAQ says the product is a *conta de pagamento* for people, not a bank account
  (<https://99app.com/99pay/a-99pay/>). A 99Pay blog article about MEI only explains how to open a
  MEI and pay the DAS, not a company account
  (<https://99app.com/blog/99pay/abrir-mei/>).
- The Open Finance directory registers `99PAY INSTITUICAO DE PAGAMENTO S.A.`, `RegistrationNumber`
  **24313102000125**, status `Active`, size `IP DETENTORA`, with `OrgDomainClaims`
  `RegistrationId: 24313102-OBB`
  (<https://data.directory.openbankingbrasil.org.br/participants>, saved as
  `raw/99pay/participants.json`).

## 2. Banco Central API Pix (receiving side)

### 2.1 Not offered

99Pay does **not** expose the Banco Central API Pix. Evidence:

- The account terms enumerate the payment services available “conforme a disponibilidade no App”:
  send/receive Pix by key and QR, schedule Pix, pay boletos, top up, gift cards, pay 99/99Food —
  all through the App; there is no API or developer product
  (<https://99app.com/legal/termos/termos-e-condicoes-de-uso-de-conta-de-pagamento-pre-paga-99pay/>,
  clause 8.1).
- The only 99 developer platform found is the **99 Para Empresas** ride API
  (`https://api-corp.99app.com/v2`, `x-api-key`, `POST /rides`, `GET /receipts/{rideId}`), documented
  at <https://open-platform.99app.com/docs/business/qs>. It has no Pix, account or statement
  endpoint.
- `developers.99pay.com` and `api.99pay.com` did not resolve in DNS on 2026-12-07; the only API
  hostnames found are `openfinance*.api99pay.com` (Open Finance) and `api-corp.99app.com` (rides).
  Probed 2026-12-07.
- 99Pay is an **IP DETENTORA** (payment institution) in the BCB list, not a bank, and its customer
  base is personal accounts. `[INFERENCE]` The BCB API Pix is normally sold to *recebedores*
  (merchants); 99Pay publishes no merchant/company account, so the usual API Pix customer segment is
  absent. Whether 99Pay offers API Pix to any personal customer is not published either — this is a
  reasoning step, not a 99Pay statement.

### 2.2 Credentials, scopes, certificates, sandbox

Not applicable: there is no API Pix contract, portal, OAuth client, scope set, mTLS certificate
programme or sandbox to obtain. The 99 Para Empresas onboarding (request a token by “Solicitar token
API”, account manager or api-suporte@99app.com, up to 2 business days) is for rides only
(<https://99app.com/ajuda/empresas/como-solicitar/>).

### 2.3 Webhook

None. There is no `PUT /webhook/{chave}`, no callback URL, and therefore no callback authentication
(mTLS, IP allowlist, header token or HMAC), no retry policy and no payload envelope to deviate from.
The standard body `{"pix":[{endToEndId,valor,horario,…}]}` is never produced by 99Pay. Sources: the
service list in the account terms, all app-only
(<https://99app.com/legal/termos/termos-e-condicoes-de-uso-de-conta-de-pagamento-pre-paga-99pay/>,
clause 8.1), and the only developer docs found, the ride API
(<https://open-platform.99app.com/docs/business/qs>).

### 2.4 Received-Pix list

No `GET /pix` (nor `/pix/{e2eid}`). The only machine-readable list of received Pix is the Open
Finance Accounts transactions endpoint described in §4, which does not carry `endToEndId`
(<https://data.directory.openbankingbrasil.org.br/participants>). The BCB API Pix contract is the one
that defines `GET /pix`; 99Pay does not publish it
(<https://github.com/bacen/pix-api>). Because there is no `GET /pix`, there is no 99Pay maximum
window or retention rule to document for it; the BCB spec’s own pagination is 1000 items/page with
no explicit window (<https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml>).

## 3. Pix sent by the account holder

- **No dedicated sending API and no status webhook.** The account terms only describe sending Pix in
  the App
  (<https://99app.com/legal/termos/termos-e-condicoes-de-uso-de-conta-de-pagamento-pre-paga-99pay/>,
  clauses 8.1 and 8.3). There is no transfer/payment-initiation API for the 99Pay account holder,
  and nothing reports a sent Pix *with its `endToEndId`*. The only API that reports outgoing rows is
  Open Finance, described next.
- **Open Finance does report outgoing rows**, because the certified Accounts API is specified to
  return account transactions, and `creditDebitType = DEBITO` marks money leaving. Endpoint (from the
  directory’s `ApiDiscoveryEndpoints` for the `accounts` family):
  `GET https://openfinance-direct-mtls.api99pay.com/bropengw/open-banking/accounts/v2/accounts/{accountId}/transactions`
  and `…/transactions-current`
  (<https://data.directory.openbankingbrasil.org.br/participants>; family `accounts` 2.5.1, status
  `Active`, certification `…/24313102_Accounts-v2.5.1_accounts_v2.5.1_24-07-2026.json`).
- Fields on each row (Open Finance 2.5.1): `transactionId`, `completedAuthorisedPaymentType`,
  `creditDebitType`, `transactionName`, `type`, `transactionAmount.amount` / `.currency`,
  `transactionDateTime`, `partieCnpjCpf`, `partiePersonType`, `partieCompeCode`, `partieBranchCode`,
  `partieNumber`, `partieCheckDigit`, `codeISPB`
  (<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml>).
  **There is no `endToEndId`, `txid`, `pixKey`, `partieName` or `refundOf` field.** The only Pix
  marker is `type = "PIX"`; the only direction marker is `creditDebitType`.
- **History:** `GET /transactions` allows at most **12 months in the past + 12 months in the
  future**; `/transactions-current` allows **7 days in the past + 12 months in the future**. Page
  size max 1000; sorted newest first
  (<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml>).
  So it can list history, not merely look up an id you already hold — but it cannot give the e2e.
- The `transactionId` is defined by the institution and is **not** guaranteed to be the Pix
  `endToEndId`; the spec never authorises that mapping
  (<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml>,
  `transactionId` description). Whether 99Pay happens to stuff the e2e there is untested and must not
  be assumed.

## 4. Statement (extrato) API

- **Direct statement API: none.** The terms say the receipt and the statement are available **in the
  App**, free: “Depois de cada transação, o comprovante fica disponível no App. O extrato da Conta
  Digital também fica disponível no App, sem custo”
  (<https://99app.com/legal/termos/termos-e-condicoes-de-uso-de-conta-de-pagamento-pre-paga-99pay/>,
  clause 8.2). There is no internet-banking statement file/API.
- **Open Finance statement: yes.** With a consent held by an authorised receiver/aggregator, 99Pay
  exposes the Accounts API (the directory marks the family `Active` with `FamilyComplete=true`):
  - `GET /open-banking/accounts/v2/accounts` — list accounts
  - `GET /open-banking/accounts/v2/accounts/{accountId}` — account identification
  - `GET …/{accountId}/balances`, `…/transactions`, `…/transactions-current`, `…/overdraft-limits`,
    `…/reserved-balances`
  (endpoint list from the directory entry, saved as `raw/99pay/participants.json`:
  <https://data.directory.openbankingbrasil.org.br/participants>; base
  `https://openfinance-direct-mtls.api99pay.com/bropengw`).
- **e2e:** no. The certified 2.5.1 schema has no `endToEndId`; 99Pay’s certification is against that
  schema (<https://github.com/OpenBanking-Brasil/conformance/blob/main/submissions/functional/accounts/2.5.1/24313102_Accounts-v2.5.1_accounts_v2.5.1_24-07-2026.json>).
- **Counterparty:** partially. `partieCnpjCpf` (CPF 11 digits or alphanumeric CNPJ 14 chars),
  `partiePersonType`, `partieCompeCode`, `codeISPB`, branch/account fields exist; **there is no
  counterparty name field**. `transactionName` is free text (max 200) and must not be parsed as the
  name. `partieCnpjCpf` is conditionally required for Pix under the OF rules, but batch Pix and
  exceptions can omit it, so the puller must tolerate null
  (<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml>;
  <https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252>).
- **History depth:** 12 months per request for `/transactions`; the regulatory minimum is also 12
  months, and account closure does not necessarily erase the last 12 months
  (<https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf>).
- **Who may use it:** only an Open Finance participant/authorised receiver with a valid consent.
  99Pay is the transmitter; a self-hosted DREX is not a participant and must go through an
  aggregator or a bank connector. Required consent permissions:
  `ACCOUNTS_READ`, `ACCOUNTS_TRANSACTIONS_READ`, `RESOURCES_READ`
  (<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_consents_-_open_finance_brasil/3.4.0.yaml>;
  see also `docs/research/open-finance-accounts-api.md` §13.4).

## 5. Receipts

- **Channel: app only.** The account is opened and used inside the 99 app: “A conta fica dentro do
  app 99. Você não baixa outro aplicativo”
  (<https://99app.com/99pay/conta/>). The terms define “App” as “o aplicativo 99Pay e os demais
  canais digitais”, and place the receipt and statement there
  (<https://99app.com/legal/termos/termos-e-condicoes-de-uso-de-conta-de-pagamento-pre-paga-99pay/>,
  clauses 2.1 and 8.2). No internet-banking channel is published; the App Store listing describes the
  product as the app only (<https://apps.apple.com/br/app/99pay/id1588184260>). **No internet
  banking** is therefore the working assumption, not a documented negative.
- **Existence:** confirmed by clause 8.2 above — after each transaction a receipt is available in the
  App.
- **Share format, e2e label, e-mail:** **unknown.** No official page, help-center article, App Store
  screenshot or Google Play asset found on 2026-12-07 shows a 99Pay Pix receipt or names
  its identifier field. The eight App Store screenshots (downloaded and OCR’d, `raw/99pay/shots/`)
  show Bitcoin, Pix transfer and social-feed marketing screens, not a receipt. The Google Play
  listing text does not describe one
  (<https://play.google.com/store/apps/details?id=com.pay99.wallet&hl=pt_BR>). The terms also do not
  say 99Pay e-mails receipts; only the App is named.
- **Published sample:** no. `docs/research/receipt-layouts.md` has no 99Pay section; the pages checked
  for a sample were the account/Pix/help pages
  (<https://99app.com/99pay/conta/>, <https://99app.com/99pay/pix/>, <https://99app.com/99pay/>,
  <https://99app.com/99pay/duvidas-frequentes/>), the terms
  (<https://99app.com/legal/termos/termos-e-condicoes-de-uso-de-conta-de-pagamento-pre-paga-99pay/>),
  and the App Store listing (<https://apps.apple.com/br/app/99pay/id1588184260>); none published a
  receipt layout.

## 6. Open Finance

- **Role: data transmitter for personal accounts.** The directory lists 99Pay with
  `OrgDomainRoleClaims` `DADOS`, `CONTA` and `PAGTO` (all `Active`), and `ApiResources` including
  `accounts` **2.5.1 Active**, `consents` 3.3.1, `customers-personal` 2.3.0, `resources` 3.1.0,
  `payments-pix` 5.0.0, `payments-consents` 5.0.0, and recurring-payment families
  (<https://data.directory.openbankingbrasil.org.br/participants>). The accounts family is
  self-certified with submission
  `24313102_Accounts-v2.5.1_accounts_v2.5.1_24-07-2026.json`
  (<https://github.com/OpenBanking-Brasil/conformance/tree/main/submissions/functional/accounts/2.5.1>).
- **Only personal:** the only customers family is `customers-personal`; there is no
  `customers-business` or business-accounts family, matching the CPF-only account terms.
- **Data-sharing direction is explicit in the contract:** clause 9.1(f) says the holder can
  “compartilhar seus dados com a 99Pay ou levar os dados da sua Conta Digital para outra
  instituição”
  (<https://99app.com/legal/termos/termos-e-condicoes-de-uso-de-conta-de-pagamento-pre-paga-99pay/>).
  The marketing page describes the opposite direction (99 as payment initiator using another bank’s
  balance via JSR) and is not evidence against data transmission
  (<https://99app.com/99pay/open-finance/>).
- **Aggregators with developer APIs that list 99Pay:**
  - **Pluggy** — table row `99Pay | Pessoal | Accounts 🟢 | Transactions 🟢 | Credit Cards 🔴 |
    Investments 🔴` (<https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage>).
  - **Klavi** — Open Finance participant table: institution code **5555**, `99Pay`, business type
    `NATURAL` (<https://docs.klavi.ai/connect/participant-institutions>); payment table lists `99Pay`
    as `PF` with Institution Id `22edf759-2e70-4ed3-a720-6baf7e5dafd4`, which is exactly 99Pay’s
    `AuthorisationServerId` in the directory
    (<https://docs.klavi.ai/payment/participant-institutions>).
  - **Tecnospeed PlugBank (Extrato Open Finance)** — the support article “Bancos Disponíveis para
    Extratos Open Finance” lists 99Pay among 136 institutions, code **383**, **Pessoa Física only**
    (the PJ column is empty)
    (<https://atendimento.tecnospeed.com.br/hc/pt-br/articles/35369165374871-Bancos-Dispon%C3%ADveis-para-Extratos-Open-Finance>).
  - **Openi** — product page says 99Pay has “contas PF” available for connection
    (<https://openi.com.br/integracoes/99pay>). **Caveat:** Openi’s *developer* connector list did
    not contain 99Pay when checked (`_raw/aggregators/openi-list-connectors.md`, 0 occurrences), so
    the marketing page and the developer catalogue disagree; treat Openi as “listed, not
    API-confirmed”.
  - **Belvo, Celcoin, Lina, Iniciador** — their institution/connector lists checked in
    `banks/_aggregator-coverage.json` do **not** contain 99Pay; no page was found claiming support.
- **Open Finance protocol facts observed:** the authorisation server is
  `https://openfinance-direct.api99pay.com/bropengw/auth-server`; its OIDC discovery advertises
  scopes `openid payments recurring-payments nrp-consents consents resources customers accounts
  financings invoice-financings loans unarranged-accounts-overdraft bank-fixed-incomes
  credit-fixed-incomes variable-incomes treasure-titles funds exchanges` and an mTLS token endpoint
  `https://openfinance-direct-mtls.api99pay.com/bropengw/auth-server/token`
  (<https://openfinance-direct.api99pay.com/bropengw/auth-server/.well-known/openid-configuration>).
  An unauthenticated call to the non-mTLS accounts host returns
  `401 {"errors":[{"code":"10512","title":"AUTHORIZED FAILED"}]}`. The mTLS host
  `openfinance-direct-mtls.api99pay.com` could not be verified with curl’s default CA bundle
  (`SSL certificate ... unable to get local issuer certificate (20)`), consistent with a
  private/ICP-Brasil chain; the exact client-certificate profile is not published (see Unverified).

## 7. Cost and friction

- **Account:** opening and maintenance are free; Pix and boleto paid with the account balance are
  free; Pix/boleto on credit card cost 4.99% once plus up to 4.99% per month for up to 21
  instalments; crypto 1% from 2026-11-23; personal loan priced per credit analysis
  (<https://99app.com/99pay/taxas-e-limites/>). The BCB “Tarifas por instituição” page for 99Pay’s
  ISPB renders “Esta instituição não informou as tarifas praticadas” on the Pessoa Física tab
  (<https://www.bcb.gov.br/fis/tarifas/htms/24313102.asp?seg=bancossegmento09&frame=1>, accessed
  2026-12-07), so the BCB table adds no fee data.
- **Onboarding:** app only — CPF regular, 18+, RG/RNM/CNH photo (front and back), facial recognition,
  4-digit payment password; “poucos minutos” for the standard flow
  (<https://99app.com/99pay/conta/>; terms clauses 5.1–5.5). Identity analysis can request extra
  documents and refuse the account (terms 5.3); no published SLA.
- **API cost/friction:** none published, because there is no API to buy. No contract, no minimum,
  no manual approval, no production credential timeline, no sandbox. The only paid route to 99Pay
  data is an Open Finance aggregator contract, whose prices are set by the aggregator, not by 99Pay:
  Pluggy charges Dados from **R$ 2,500/month** for up to 500 active connections, with a 15-day free
  trial and a free “Meu Pluggy” personal tier (up to 5 connections)
  (<https://www.pluggy.ai/precos>); Openi charges **R$ 279.90/month** (Inicial, 5 active consents,
  R$ 5.00 per extra), R$ 629.90 (Profissional, 50), R$ 839.90 (Premium, 250) and from R$ 1,679.80
  (Enterprise), with a 7-day trial (<https://openi4devs.com.br/precos>); Klavi and Tecnospeed
  publish no price and sell by commercial contract
  (<https://docs.klavi.ai/connect/participant-institutions>,
  <https://atendimento.tecnospeed.com.br/hc/pt-br/articles/35369165374871-Bancos-Dispon%C3%ADveis-para-Extratos-Open-Finance>).
- **Company:** unavailable at any price (no PJ account).

## 8. What DREX would need for this institution

**Best available path today**

- **Personal account:** Open Finance Accounts through an aggregator (Pluggy is the best-documented;
  Klavi and Tecnospeed also list 99Pay), plus the in-app receipt share as the only way to recover an
  `endToEndId`. There is no BCB API Pix, no webhook and no direct statement API. The Open Finance
  rows become **unconfirmed entries** (DREX’s existing model for sources without e2e) keyed by
  `transactionId`.
- **Company account:** **not applicable.** 99Pay does not open accounts for CNPJ/MEI. A company
  owner must use another institution; DREX should not offer a 99Pay company connector.

**Concrete work items**

1. **Do not build** an `api`/`bcb_pix_webhook` connector for 99Pay: no `/cob`, `/cobv`, `/pix`,
   `/webhook/{chave}`, no OAuth scopes, no mTLS server certificate, no sandbox. Anything built there
   would be dead code.
2. **Add a 99Pay entry to the Open Finance connector catalogue** (personal only) with consent scopes
   `ACCOUNTS_READ`, `ACCOUNTS_TRANSACTIONS_READ`, `RESOURCES_READ`, and a note that the consent is
   held by the aggregator, not by DREX.
3. **Write the puller** against
   `GET /open-banking/accounts/v2/accounts` then
   `…/{accountId}/transactions` (12-month backfill) and `…/transactions-current` (daily, 7-day
   window). Map:
   - `type == "PIX"` → Pix row (do not treat `TRANSFERENCIA_MESMA_INSTITUICAO` as Pix);
   - `creditDebitType` `CREDITO` → `direction=in`, `DEBITO` → `out`;
   - `transactionAmount.amount` string with 2–4 decimals → `amount_cents` by decimal-string parsing,
     never float; `currency` must be `BRL`;
   - `transactionDateTime` → `occurred_at`;
   - `partieCnpjCpf` → `counterparty.document` (mask allowed, never validate);
   - `codeISPB` → `counterparty.ispb`, then `server/data/participants.json` for `bank_name`;
   - `transactionName` → `description`, not counterparty name;
   - `txid` = null; `refund_of` = null;
   - `e2e_id` = none → create an **unconfirmed** entry keyed by `transactionId`, retaining the full
     row in `raw`.
4. **Add a promotion/merge rule:** when a receipt or another source later supplies the `E…` id for
   the same movement (amount, time, direction, counterparty), promote/replace the unconfirmed entry
   instead of duplicating it. Keep `transactionId` in `raw` for audit.
5. **Receipt adapter:** accept a receipt shared from the 99Pay/99 app (the only channel). The parser
   cannot be written yet because the e2e label and share format are not published; first obtain a
   real receipt from a test account, record the label (candidate names must not be guessed), and add
   a 99Pay matcher. No e-mail ingestion: no e-mail receipt is documented.
6. **UI/docs:** label 99Pay as “Open Finance only — e2e not supplied by the API; personal accounts
   only; no PJ”. Show an “unconfirmed” state instead of inventing an id.
7. **Do not** implement `GET /pix` polling, webhook registration or mTLS callback verification for
   99Pay; none exist.
8. **Operational:** handle consent expiry/revocation (401/403 → reconnect), aggregator rate limits and
   the 12-month retention horizon; backfill only once per consent and keep daily increments on
   `transactions-current`.
9. **Company:** return “unsupported” in the connector picker; no work item can create a 99Pay PJ
   account.

## Unverified

- **Receipt layout**: share format (PDF with text layer, image, plain text), the exact e2e label on
  the receipt, and whether 99Pay ever e-mails a receipt. No official sample or help-center article
  was found; terms only say the receipt is in the App.
- **COMPE code 769**: reported by third-party bank-code directories, not confirmed on a BCB page in
  this pass. The official BCB Pix CSV carries ISPB and CNPJ only.
- **99Pay SCFI**: CNPJ 59.379.565/0001-74 and any ISPB are not confirmed from an official source; the
  BCB active Pix list contains no other row named 99Pay/99, so it is not a separately listed Pix
  participant under that name.
- **Openi discrepancy**: the marketing page lists 99Pay, but Openi’s developer connector list does
  not. Whether the Openi *API* can actually connect 99Pay is unconfirmed.
- **Non-standard Open Finance fields**: whether 99Pay adds an `endToEndId` (or puts the e2e in
  `transactionId`) despite the 2.5.1 schema. Not tested against production data; do not rely on it.
- **mTLS trust**: the exact CA bundle / ICP-Brasil certificate profile accepted by
  `openfinance-direct-mtls.api99pay.com` is not published; only the TLS failure without a client
  certificate was observed.
- **BCB API Pix absence**: this is absence of evidence (no portal, docs, endpoint or contract found),
  not a formal 99Pay statement that it will never offer API Pix to merchants.
- **Account opening time / manual review**: “poucos minutos” is marketing; the real approval time,
  extra-document queue and refusal rate are not published.
- **Aggregator connector ids/prices for 99Pay**: Pluggy connector id, Klavi commercial terms and
  Tecnospeed contract terms were not obtained; only the institution listings were confirmed.
