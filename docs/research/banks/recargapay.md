# RecargaPay — bank reconnaissance for DREX

Research date: **2026-12-07/08**. Read-only on the repository; no RecargaPay credentials were used and
no account was opened. Every claim carries the URL it came from; anything not confirmed is in
[Unverified](#unverified). Raw evidence (BCB Pix CSV, Open Finance directory JSON, OIDC discovery,
RecargaPay open-data responses, help-centre articles, receipt samples, parser runs) was written only
under `/fast/scratch/drex/tmp/`.

At a glance:

| Question | Answer |
|---|---|
| Institution | `RECARGAPAY IP LTDA.` / `RECARGAPAY INSTITUICAO DE PAGAMENTO LTDA.`, CNPJ 11.275.560/0001-75, ISPB **11275560** |
| Second entity | `RP FINANCEIRA S.A. - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO`, CNPJ 44.431.743/0001-91 — **investments only, no Pix ISPB** |
| Segments | **Personal and company** (Conta PJ for MEI/ME/CNPJ); 98.1 % of Pix keys are PF |
| BCB API Pix (receiving) | **Not offered.** No `/cob`, `/cobv`, `/pix`, `/webhook/{chave}`, no developer portal, no sandbox |
| Webhook | **None.** No callback, so no mTLS/IP allowlist/header token/HMAC to document |
| Received-Pix list | **No** `GET /pix`. Open Finance Accounts lists received Pix, without `endToEndId` |
| Sent Pix | No holder-facing API. Open Finance **payment initiation** exists (RecargaPay is a `PAGTO` ITP), but it reports only payments it initiated, by `paymentId` |
| Statement API | **Open Finance Accounts only** (`/accounts/v2/.../transactions`); counterparty document + ISPB, no name, no e2e; 12-month window |
| Receipt | Shared from the app (share sheet). Real samples are **image-like PDFs**; the E2E is printed under **`NSU:`**, while **`ID da Transação` is a numeric order id — a trap** |
| Open Finance | **Data transmitter** (`DADOS`), account holder (`CONTA`) and payment initiator (`PAGTO`); accounts 2.5.1 + payments 5.0.0 self-certified |
| Best DREX path today | Personal: Open Finance Accounts via Pluggy (767) or Klavi (6666) + image receipt for the e2e. Company: same via Pluggy (768) |

## 1. Identity

- **Pix participant row** (official BCB list of active Pix participants, 2026-12-07):
  `748;RECARGAPAY IP LTDA.;11275560;11.275.560/0001-75;Instituição de Pagamento;Sim;Indireta;Facultativa;Provedor de Conta Transacional;Sim;Não`
  (<https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv>).
  Reading the columns: payment institution, BCB-authorised = yes, **indirect** SPI participant,
  optional Pix participation, **transaction-account provider**, **payment initiation = yes**, FSS = no.
- The repository copy matches: `server/data/participants.json` row `11275560` / `RECARGAPAY IP LTDA.`
  / short name `RecargaPay` (provenance in `docs/research/participants.md`).
- **Legal name as printed by the institution itself**: `RECARGAPAY INSTITUIÇÃO DE PAGAMENTO LTDA.`,
  CNPJ 11.275.560/0001-75, Av. Brigadeiro Faria Lima 4055, 1º andar, cj. 1-106, Itaim Bibi, São
  Paulo/SP (<https://recargapay.com.br/terms>; footer of <https://recargapay.com.br/terms/tarifas>).
  The Open Finance directory uses the unaccented form `RECARGAPAY INSTITUICAO DE PAGAMENTO LTDA.`
  with `RegistrationNumber` `11275560000175` (<https://data.directory.openbankingbrasil.org.br/participants>).
- **Second entity, investments only**: `RP FINANCEIRA S.A. - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E
  INVESTIMENTO`, CNPJ 44.431.743/0001-91, "instituição financeira autorizada a funcionar pelo Banco
  Central", part of the RecargaPay prudential conglomerate, reached through the app for CDBs
  (<https://recargapay.com.br/terms>, §12.1). It has **no row in the BCB Pix participant list** and
  **no separate organisation in the Open Finance directory** (checked both files above), so it is
  not a Pix account holder institution for DREX purposes.
- **Segments**: both.
  - Personal: `CONTA_PAGAMENTO_PRE_PAGA` open-data record, "Para você" product set
    (<https://as.of.recargapay.com.br/api/public/open-data/open-banking/opendata-accounts/v1/personal-accounts>).
  - Company: a separate "Conta PJ" for MEI, autônomos, ME, LTDA and SA, "100% gratuita, sem
    mensalidade", opened in the app (<https://recargapay.com.br/conta-pj>); a separate
    `business-accounts` open-data record exists
    (<https://as.of.recargapay.com.br/api/public/open-data/open-banking/opendata-accounts/v1/business-accounts>).
- **Scale** (repo ranking, 2026-11-30): #18 with 9,824,953 keys (0.9494 % of the national stock),
  **98.1 % PF** (`banks/_ranking.md`; underlying series
  <https://www.bcb.gov.br/estabilidadefinanceira/pix-em-numeros-estatisticas>).
- **Channels**: app only. `https://recargapay.com.br/login` is a JavaScript shell, no internet
  banking; the help centre tells users to do everything "no App" and redirects web visitors to the
  app (<https://recargapay.com.br/hc>). The institution's own open-data record nevertheless lists
  `openingClosingChannels: ["CHAT","INTERNET_BANKING"]` (same open-data URL) — a taxonomy label, not
  evidence of a usable web banking surface (see Unverified).

## 2. Banco Central API Pix (receiving side)

**Offered: no.** There is no RecargaPay developer portal, API reference, sandbox or credential
programme for API Pix. Evidence, in order of strength:

- `developers.recargapay.com.br`, `developer.recargapay.com.br`, `api.recargapay.com.br`,
  `docs.recargapay.com.br`, `help.recargapay.com.br`, `ajuda.recargapay.com.br` do not resolve
  (NXDOMAIN; DNS checks 2026-12-08).
- `docs.recargapay.com` is a CNAME to `recarga.github.io` and now lands on GitHub's Pages auth wall
  (`https://docs.recargapay.com/` → `https://github.com/login?return_to=…github.com/pages/auth…`), and
  the target repo `github.com/recarga/recarga.github.io` returns 404. A documentation site existed
  and was decommissioned; no snapshot exists in the Wayback Machine
  (`http://archive.org/wayback/available?url=docs.recargapay.com` → `archived_snapshots: {}`).
- `api.recargapay.com` answers every path with AWS API Gateway `403 {"message":"Forbidden"}`
  (`x-amzn-errortype: ForbiddenException`), including `/`, `/v1`, `/v1/pix`, `/openapi.json`,
  `/swagger.json`, `/.well-known/openid-configuration`. It is not a public API surface.
- `recargapay.com.br/api`, `/developers`, `/docs`, `/api-docs` → 404/403; the sitemap
  (<https://recargapay.com.br/sitemap.xml>, 408 URLs) has no developer, API or integration page.
- The 550-article help centre (Zendesk API
  `https://recargapay.zendesk.com/api/v2/help_center/articles.json?locale=pt-br`, 100/page) contains
  **no article** about API, integration, credentials, webhooks, certificates or sandbox. A
  word-boundary search (`\bAPI\b`) across all 550 bodies returns **zero** articles.
- No public GitHub organisation publishes an SDK: `github.com/RecargaPay` holds only the empty
  `recargapay.github.io` Pages repo, and `github.com/recarga` ("RecargaPay Inc") holds `.github`,
  `rules_openapi` (a fork) and bazel/lodash forks — no client library, no OpenAPI spec.

**Who could use it** (had it existed): `unknown` — nothing published.

**How credentials are obtained**: not applicable; no portal, no contract, no internet-banking steps.

**OAuth scopes**: not applicable for API Pix. (The Open Finance authorisation server publishes scopes
— see §6 — but those are for Open Finance, not API Pix.)

**Certificate requirements**: not applicable for API Pix. No A1/e-CPF/e-CNPJ programme is published.

**Sandbox**: no. There is a `sandbox.recargapay.com.br` host that resolves to an **internal** AWS ELB
address (`internal-k8s-istiosys-ingressa-…sa-east-1.elb.amazonaws.com`, 10.x addresses), i.e. not
reachable from the internet; it is not a customer sandbox.

**Webhook**: none. No registration flow, no callback URL, therefore no authentication mechanism
(mTLS CA, IP allowlist, header token, HMAC) and no retry policy to document. The standard envelope
`{"pix":[{endToEndId, valor, horario, txid?, chave?, infoPagador?, devolucoes?}]}` is never produced.

**`GET /pix` poller**: none. No received-Pix list endpoint, no window, no retention rule published.

**Closest thing to a regulated API** is Open Finance (§6), which is a different regime: it is called
by *other* participants with the holder's consent, under mTLS + FAPI, not by the account holder.

## 3. Pix sent by the account holder

**No holder-facing API or webhook reports outgoing Pix with its `endToEndId`.**

- The app's "Extrato e devoluções" screen is the only send history; the help centre describes the
  in-app path, not an API (<https://recargapay.com.br/pix/extrato-pix>).
- The only machine interface that carries a Pix `endToEndId` is **Open Finance payment initiation**,
  where RecargaPay acts as the **initiator** (`PAGTO`) for payments *from the holder's accounts at
  other institutions*:
  - `POST /pix/payments` (body `application/jwt`, `CreatePixPayment`), `GET /pix/payments/{paymentId}`
    — the payment object has `paymentId`, `endToEndId`, `consentId`, `status`, `creationDateTime`
    (<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_payment_initiation_-_open_finance_brasil/5.0.0.yaml>, lines ~2330-2360).
  - `paymentId` "deve ser diferente do `endToEndId`" — the lookup key is `paymentId`, and only
    payments created through this API are retrievable. There is **no list endpoint for arbitrary
    outgoing Pix** of a RecargaPay account, and no webhook: status is polled
    (`GET /pix/payments/{paymentId}`; the API's only paths are `/consents` and `/pix/payments`,
    same spec).
  - Who can call it: authorised Open Finance initiators over mTLS with FAPI tokens
    (`scopes openid` + `payments`, `private_key_jwt`, `tls_client_certificate_bound_access_tokens:
    true`) — <https://as.of.recargapay.com.br/realms/master/.well-known/openid-configuration>.
    An end customer cannot.
- RecargaPay's own directory record lists `payments-pix` 5.0.0 and
  `payments-consents` 5.0.0 as `Active`, self-certified 19/05/2026
  (<https://data.directory.openbankingbrasil.org.br/participants>; submission
  `…/submissions/functional/payments/5.0.0/11275560_RecargaPay_payments_v5.0_19-05-2026.json`).

So: `api` for the holder = **no**; `carries_e2e` = **unknown** (the only e2e-carrying object belongs
to OF initiation, not to account history); `can_list_history` = **no**; `webhook` = **no**.

## 4. Statement (extrato) API

**No statement API for account holders.** The only statement-shaped API is **Open Finance Brasil
Accounts 2.5.1**, which RecargaPay publishes as a transmitter:

- Base paths registered in the directory:
  `https://mtls.of.recargapay.com.br/api/public/open-banking/accounts/v2/accounts`,
  `/accounts/{accountId}/balances`, `/accounts/{accountId}/transactions`,
  `/accounts/{accountId}/transactions-current`, `/overdraft-limits`
  (<https://data.directory.openbankingbrasil.org.br/participants>; family `accounts` 2.5.1,
  `Active`, self-certified 27/07/2026:
  <https://github.com/OpenBanking-Brasil/conformance/blob/main/submissions/functional/accounts/2.5.1/11275560_RecargaPay_accounts_v2.5.1_27-07-2026.json>).
- **Field names**: `transactionId`, `completedAuthorisedPaymentType`, `creditDebitType`
  (`CREDITO`/`DEBITO`), `transactionName`, `type` (`PIX` among 20 values), `transactionAmount.amount`
  + `currency`, `transactionDateTime`, `partieCnpjCpf`, `partiePersonType`, `partieCompeCode`,
  `partieBranchCode`, `partieNumber`, `partieCheckDigit`, `codeISPB`
  (<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml>).
- **`endToEndId`: absent.** A case-insensitive count of `endToEndId` in the 2.5.1 YAML is **0**
  (same URL). `transactionId` is the institution's own id, explicitly not required to be the E2E
  (same spec, `transactionId` description).
- **Counterparty**: document (`partieCnpjCpf`) and ISPB (`codeISPB`) yes; **name no** — the schema has
  no counterparty-name field. `transactionName` is the bank's description, not a name.
- **History depth**: `/transactions` at most **12 months back + 12 months forward**;
  `/transactions-current` at most **7 days back (D-6) + 12 months forward**
  (same 2.5.1 spec, endpoint descriptions).
- **Who may use it**: authorised Open Finance data receivers, with the holder's consent, over mTLS
  with FAPI tokens (`accounts` scope; see the issuer's discovery document). Not the holder directly.
- In-app/emailed **extrato** (not an API): "Dá pra baixar um relatório com todas as transações feitas
  no app desde 2021 … o extrato chega no seu e-mail", periods: last month / 3 / 6 / 12 months,
  annual, multi-year, custom
  (<https://faq.recargapay.com.br/hc/pt-br/articles/42722220536339-Como-emitir-um-extrato-do-hist%C3%B3rico>).
  The file format is not stated. The terms separately promise that a holder may request "o histórico
  das movimentações e/ou transações efetivadas desde janeiro de 2018" through `fale-conosco`
  (<https://recargapay.com.br/terms>, §15).

## 5. Receipts

**How it is shared.** In the app: Histórico → transaction → "Ver comprovante" → share icon → choose
the target (<https://faq.recargapay.com.br/hc/pt-br/articles/42790813362195-Como-consultar-o-comprovante-de-um-Pix>;
sharing shown for card Pix at
<https://faq.recargapay.com.br/hc/pt-br/articles/51957418770835-Como-acesso-e-compartilho-o-comprovante-do-Pix-com-cart%C3%A3o>).
No internet banking, no e-mail delivery of the receipt is documented.

**Real samples (two independent user uploads, both real RecargaPay receipts).**

1. third-party upload (URL withheld) — R$ 20,00, 2025-04-07 16:06:07, payer
   RECARGAPAY IP LTDA. The extracted text is:
   ```
   Comprovante de transação PIX
   NSU: E11275560202504071903xxxxxxxxxxx
   ID da Ordem: 0000000000
   ID da Transação: 0000000000
   Valor: R$20,00
   Data/hora: 2025-04-07 - 16:06:07
   Informações do destinatário
   Instituição: CELCOIN IP S.A.
   CPF: ***.000.000-**
   Nome: FULANO DE TAL
   Informações do pagador
   Instituição: RECARGAPAY IP LTDA.
   Nome: CICLANO DE TAL
   CPF: ***.000.000-**
   Acesse a qualquer momento no seu histórico da sua conta RecargaPay.
   Se precisar de ajuda, acesse nossa Central de ajuda.
   SAC: https://recargapay.com.br/contato  Ouvidoria: 0800 202 0019
   ```
2. third-party upload (URL withheld) — R$ 61,00, 2025-01-10 13:22:06, same layout:
   `NSU: E11275560202501101621xxxxxxxxxxx` (garbled by OCR), `ID da Ordem: 000000000`,
   `ID da Transação: 000000000`.

**E2E label: `NSU`.** This is the single most important finding for the parser. The value after
`NSU:` is the 32-character `E11275560…` id; `ID da Transação` is a **10-digit order number** (and
equals `ID da Ordem`). RecargaPay is therefore a bank where the obvious label is the wrong one — the
opposite of Nubank/Bradesco, where `ID da transação`/`Número de controle` carry the E2E.

**Text layer vs image.** Both uploads extract as OCR-degraded text: inserted spaces inside the id
(`E112755602025 04071903xxxxxxxxxxx`), private-use glyphs and lost accents in the second sample
(`󰁯󰁰󰁲󰁯󰁶󰁡󰁮󰁴󰁥…`). That is the signature of an image-only (or unusable text layer) PDF, so DREX should
treat RecargaPay shares as **images** and send `"ocr": true`. The `.json` keeps
`share_formats: ["unknown"]` because no PDF was downloaded to measure with `pdftotext`; the OCR
recommendation is a working assumption, not a measurement.

**Other documented receipt facts.** The marketing page lists what the receipt contains: `NSU`,
`ID da Ordem`, `ID da Transação`, value, date/time, receiver (institution, name, part of CPF), payer
(same), and a **link to verify authenticity**
(<https://recargapay.com.br/pix/comprovante-do-pix>). A scheduled Pix receipt adds "Agendado para
<date>" at the top (same page, image `comprovante-pix-agendado.png`). Receipts cannot be deleted
(same page). If it is a refund/MED case, the receipt articles point to the contestation flow rather
than a refund receipt layout.

**App layout evidence** (screenshots in the help pages, OCR-verified): the receipt view is titled
"Comprovante de transação Pix", with "Valor", "ID da Ordem", "ID da Transação" and the two
"Informações do …" blocks.

## 6. Open Finance

**Yes — data transmitter, account holder and payment initiator.** Directory record:

- `OrganisationId 63d4b5c5-1a5b-47a8-ac33-36609f934c87`, `Status Active`, organisation
  `RECARGAPAY INSTITUICAO DE PAGAMENTO LTDA.`, `RegistrationNumber 11275560000175`,
  `OrgDomainClaims: Open Banking / Active`, and **three active roles**:
  `DADOS`, `CONTA`, `PAGTO`
  (<https://data.directory.openbankingbrasil.org.br/roles>, filter by the CNPJ).
- `AuthorisationServer` `158dfa02-fa59-4177-9bfb-b614220dd721`: issuer
  `https://mtls.of.recargapay.com.br/realms/master`, discovery
  `https://as.of.recargapay.com.br/realms/master/.well-known/openid-configuration`,
  `AutoRegistrationSupported: false`, `SupportsDCR: true`, `SupportsCiba: false`,
  `DeveloperPortalUri: null`, `TermsOfServiceUri: null` (<https://data.directory.openbankingbrasil.org.br/participants>).
- **22 active API families**, including `accounts 2.5.1`, `customers-personal/business 2.3.0`,
  `credit-cards-accounts 2.4.0`, `bank-fixed-incomes 1.1.0`, `consents 3.3.1`, `resources 3.1.0`,
  `enrollments 2.3.0`, `payments-pix 5.0.0`, `payments-pix-recurring-payments 2.2.1`,
  `payments-consents 5.0.0`, `discovery_status/outages 2.0.1`, `admin 2.0.1`
  (same directory file; every family `Status: Active`).
- Public, unauthenticated sanity checks: personal and business open-data accounts return
  `CONTA_PAGAMENTO_PRE_PAGA`, `MOVIMENTACAO_ELETRONICA`, `openingClosingChannels: CHAT +
  INTERNET_BANKING`, `minimumBalance 0.00`
  (<https://as.of.recargapay.com.br/api/public/open-data/open-banking/opendata-accounts/v1/personal-accounts>,
  <https://as.of.recargapay.com.br/api/public/open-data/open-banking/opendata-accounts/v1/business-accounts>);
  `discovery/v2/status` returns `OK`
  (<https://as.of.recargapay.com.br/api/public/open-banking/discovery/v2/status>).
- The regulated endpoints themselves are **mTLS-only**: without a client certificate
  `https://mtls.of.recargapay.com.br/…` fails at TLS with "self-signed certificate in certificate
  chain (19)" against the public trust store (observed 2026-12-08). The server certificate is an
  ICP-Brasil EV certificate (`O=RECARGAPAY INSTITUICAO DE PAGAMENTO LTDA`, `serialNumber=11275560000175`,
  `issuer=C=BR, O=ICP-Brasil, CN=AC SOLUTI SSL EV G4`).

**Aggregators with developer APIs that list it.**

| Aggregator | Listed? | Evidence |
|---|---|---|
| **Pluggy** | **yes** — Open Finance connector **767** (Personal) and **768** (`RecargaPay Empresas`, Business); Accounts 🟢, Transactions 🟢, Credit Cards 🟢, Investments 🟢 | <https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage> |
| **Klavi** | **yes** — participant row `6666 / RecargaPay / BOTH`; connector UUID equals RecargaPay's authorisation server id | <https://docs.klavi.ai/connect/participant-institutions>, <https://docs.klavi.ai/connect/get-institution-list> |
| **Belvo** | **no** — not among its 48 Open Finance Brazil institution entries | <https://developers.belvo.com/pt-br/products/aggregation_brazil/aggregation-brazil-institutions> |
| Openi4Devs | not in a static list; its `GET /v1/connectors` is dynamic and needs a key | <https://developer.openi.com.br/docs/openfinance/connectors/list-connectors> |
| Celcoin, Lina, Iniciador, Tecnospeed | list endpoint requires credentials / login, not confirmed this pass | see Unverified |

**Field coverage caveat (Pluggy).** RecargaPay is listed with Accounts and Transactions green, but its
**payment-data** row is 🔴 for both PIX directions (Personal 767 and Business 768), i.e. Pluggy's
counterparty CPF/CNPJ coverage for RecargaPay is 0 % — <https://docs.pluggy.ai/en/docs/connections/paymentdata-coverage>
(the same table where other banks are 🟢). So Open Finance gets the rows and the ISPB, but the
counterparty document may be null on this connector.

## 7. Cost and friction

- **Account**: free, no opening fee, no monthly fee, for PF and PJ; MEI explicitly supported
  (<https://recargapay.com.br/conta-pj>); "Conta grátis" on the partner page
  (<https://recargapay.com.br/parceiro>).
- **Pix (transfer)**: "Sem custo, desde que tenha saldo na wallet suficiente para cobrir a operação …
  Para envio e Recebimento de valores em transferência de recursos para usuário Pessoa Física não
  será cobrada taxa ou tarifa conforme regras do Banco Central do Brasil"
  (<https://recargapay.com.br/terms/tarifas>).
- **Pix with credit card**: 4,99 % general cards, 2,99 % RecargaPay card with granted limit; first
  Google/Apple Pay transaction 2,99 %; instalments add a separate fee
  (<https://faq.recargapay.com.br/hc/pt-br/articles/51957560961043-Quais-s%C3%A3o-as-taxas-do-Pix-com-cart%C3%A3o-de-cr%C3%A9dito>;
  the public tariff page says "até 4,99 %", <https://recargapay.com.br/terms/tarifas>).
- **Link de Pagamento / Tap to Pay**: 3,99 % at sight up to 16,65 % in 12× (Link), 0,75 % debit up to
  17,50 % in 18× (Tap to Pay) — <https://recargapay.com.br/terms/tarifas>.
- **API**: **no published price, no minimum contract, no manual-approval queue, no production
  credential timeline** — because there is no API product to buy. The only "approval" friction is
  account opening (app, KYC, "em minutos", credit analysis only for the card).
- **Open Finance cost is the aggregator's, not RecargaPay's**: Pluggy data plans start at
  **R$ 2,500/month for up to 500 active connections** with a 15-day production trial, sandbox
  included (<https://www.pluggy.ai/precos>). Klavi/Openi prices were not confirmed this pass.

## 8. What DREX would need for this institution

**Best available path today**

- **Personal account**: Open Finance Accounts via **Pluggy connector 767** (or Klavi `6666`) to pull
  12 months of transactions; every PIX row becomes an **unconfirmed** entry keyed by `transactionId`
  (the Accounts API has no e2e), and the **shared receipt** supplies the `endToEndId` to confirm it.
  Receipts are images, so the client must OCR and send `"ocr": true`.
- **Company account**: identical through **Pluggy 768** (`RecargaPay Empresas`, Business) or Klavi
  `6666` (BOTH). No API Pix, no statement export API, so receipts remain the only e2e source.

**Concrete work items**

1. **Receipt parser — new label family.** `server/src/receipt.ts` `LABELS.e2e` has no `nsu`, and the
   E2E is found only by shape. Add `nsu` as an e2e label, and make sure the numeric `ID da Transação`
   (10 digits) can never be chosen: it already cannot match the 32-char shape, but a future layout
   could print a 32-char txid there; prefer `nsu` over `id da transacao` for this bank.
2. **Receipt parser — party headers.** `LABELS.payer`/`LABELS.receiver` do not contain
   `informacoes do pagador` / `informacoes do destinatario`. Verified by running the real sample
   through `parseReceipt`: with the printed headers the counterparty comes back
   `{name:null,document:null,ispb:null,bank_name:null}`; replacing the headers with `Pagador` /
   `Destinatário` yields `{name:"FULANO DE TAL",document:"***.000.000-**",bank_name:"CELCOIN IP S.A."}`.
   Add the `informacoes do …` forms (and `Instituiçāo` with the printed macron, which `fold()` already
   normalises).
3. **Receipt parser — ISO dates.** The printed `Data/hora: 2025-04-07 - 16:06:07` is not parsed
   (`receiptDate` only matches `dd/mm/yyyy` and `dd de mês de yyyy`), so the whole receipt is rejected
   with `unparseable_receipt` / `occurred_at:false`. Add an ISO `yyyy-mm-dd[ -]HH:MM[:SS]` candidate.
   (Verified: same text with `07/04/2025` parses to `2025-04-07T19:06:07Z`.)
4. **Receipt ingestion for incoming Pix.** On a received-Pix receipt the printed payer is the
   counterparty and RECARGAPAY is one side; the parser must be given `direction=in` when the owner
   name/CPF match does not resolve (both sides print masked CPFs, and the owner's CPF may be masked
   to `***.000.000-**`, so `holderMatches` can fail). Add a documented client hint: RecargaPay
   receipts need `direction` more often than other banks.
5. **Receipt format.** Treat RecargaPay as an **image** source: the Android client must OCR, and the
   ingest call must set `"ocr":true` (id repair then also fixes O/0, I/1, S/5, B/8 inside the 8-char
   agent, which this layout needs: `E11275560…` is easy to misread).
6. **Open Finance puller.** `GET /accounts/v2/accounts` → `GET /accounts/v2/accounts/{accountId}/transactions`
   with `fromBookingDate`/`toBookingDate` (max 12 months back), page-based pagination (`page`,
   `page-size` ≤ 1000), then map:
   `transactionId → external_id`, `type == "PIX"` filter, `completedAuthorisedPaymentType ==
   "TRANSACAO_EFETIVADA"`, `creditDebitType` → direction, `transactionAmount.amount` (string, 2-4
   decimals) → `amount_cents`, `transactionDateTime → occurred_at`, `partieCnpjCpf → counterparty.document`,
   `codeISPB → counterparty.ispb`, `transactionName → description`. Post to
   `POST /v1/ingest/open-finance`; rows whose `transactionId` is not a valid E2E become unconfirmed
   entries (already implemented in `server/src/adapters.ts`).
7. **No API Pix work.** Do not build webhook, OAuth, certificate or `GET /pix` support for RecargaPay:
   the institution publishes none. Remove it from any "API Pix candidate" list.
8. **Consent lifecycle.** Open Finance consent is granted in the RecargaPay app (Perfil › Open
   Finance), can be revoked there, and the connectors require reconnection when the token dies;
   handle 401/403 as "reconnect", not as an empty history
   (<https://faq.recargapay.com.br/hc/pt-br/articles/54415679415059-Como-eu-gerencio-as-contas-e-dados-conectados-via-Open-Finance>).
9. **Do not rely on `ID da Transação` from the emailed extrato.** The receipt's `ID da Transação` is a
   numeric order id; the extrato page's "ID da transação" is likely the same field. Only `NSU` on the
   receipt (or an aggregator field that happens to hold the E2E) is trustworthy.
10. **Account creation**: ISPB `11275560` is already in `server/data/participants.json`, so
    `POST /v1/accounts` resolves `bank_name` correctly for both PF and PJ accounts.

## Unverified

- **Receipt share format**: whether the app shares a PDF with a usable text layer, a PDF that is
  image-only, or a PNG/JPG. Both public samples behave like image-only PDFs (OCR artefacts, inserted
  spaces in the id), but no file was downloadable to run `pdftotext`/`pdfinfo`, so
  `share_formats: ["image"]` is an inference, not a measurement.
- **Whether RecargaPay ever e-mails a Pix receipt**: the statement report is e-mailed
  (<https://faq.recargapay.com.br/hc/pt-br/articles/42722220536339>), but no article says the receipt
  is; `emails_receipt` is therefore `unknown`.
- **Whether an official sample layout is published**: `sample_published: "yes"` refers to the two
  real user uploads on Scribd; no help-centre article, press kit or PDF on a RecargaPay domain shows
  a receipt. An official publication was not found.
- **`INTERNET_BANKING` in the open-data record**: the institution's own open-data says accounts can
  be opened/closed through internet banking, but no web banking URL was found (`/login` is a JS
  shell, `/minha-conta` redirects to the help centre). Whether a web statement exists is unconfirmed.
- **Celcoin / Lina / Iniciador / Tecnospeed / Openi static coverage**: their institution lists need
  credentials or are dynamic (`GET /v1/connectors` is authenticated; Openi's `api.openi.com.br` does
  not resolve). Only Pluggy and Klavi were confirmed from a public list this pass; the repo's own
  `banks/_aggregator-coverage.md` marks RecargaPay ● for Tecnospeed and "dynamic" for Openi, which was
  not re-verified.
- **Pluggy payment-data 🔴**: the table says 0 % counterparty CPF/CNPJ for both PIX directions on 767
  and 768, but this is a mapper-level statement, not a production sample; whether `partieCnpjCpf`
  actually arrives for RecargaPay accounts is untested.
- **Open Finance `transactionId` content**: whether RecargaPay puts the E2E into `transactionId`
  despite the spec. The 2.5.1 schema forbids nothing, but no production row was observed; do not
  assume it.
- **Exact mTLS trust bundle / ICP-Brasil profile** accepted by `mtls.of.recargapay.com.br`: only the
  TLS failure without a client certificate and the server certificate chain were observed.
- **`admin/v2/metrics` semantics**: it is public and returns per-endpoint availability, but whether it
  is meant for external consumption is not documented.
- **Whether RecargaPay will offer API Pix later**: absence of a portal, endpoint, contract and
  certificate programme is strong evidence of "not today", not a statement of intent.
- **Account-opening time and rejection rate**: "em minutos" is marketing; no published SLA.
- **`RP FINANCEIRA` as a separate Pix/OF participant**: not in either list; whether it holds a
  different ISPB under another name was not exhaustively searched.
