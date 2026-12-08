# Neon — Pix history reconnaissance for DREX

Research date: 2026-12-07. Scope: Neon (Brazilian payment institution), personal and
company/MEI accounts. Read-only on the DREX repository; no credentials used, no production API
called. Sources are listed inline and again in §10.

**Five-line summary**

1. Neon has **no public developer API, no BCB API Pix, no webhook and no statement API**; every
   probe of the usual surfaces is negative and the product is app-only.
2. Neon's transactional account is **PF (individual) only**: the PJ account was closed in 2021 and
   the official migration page sets August 2026 as the mandatory discontinuation date for the MEI Fácil PJ account/card (the date is now past); a CNPJ MEI is merely linked to a
   PF account in the app's "Área MEI".
3. The app's Pix receipt prints the **endToEndId as a bare 32-character line with no label**, directly
   under "Comprovante de transação"; a second layout ("Pix enviado") shows payer/payee name,
   CPF/CNPJ and institution but no visible E2E.
4. Neon **is an Open Finance data transmitter** (official participant list + transmitter ranking),
   and Pluggy and Klavi list it — **personal context only**; Belvo does not list it.
5. Best DREX path today: **receipt ingest for the E2E** plus **Open Finance via Pluggy/Klavi** for
   bulk transactions (no E2E, so they become unconfirmed entries and are confirmed by receipts).
   For a CNPJ owner there is **no Neon account**.

---

## 1. Identity and segments

### 1.1 Entities, ISPB and bank code

| Entity (official name) | CNPJ | ISPB | COMPE code | Role for the customer | Source |
|---|---|---|---|---|---|
| **NEON PAGAMENTOS S.A. IP** | 20.855.875/0001-82 | **20855875** | 536 | The transactional/payment account (Pix, debit, TED); the entity an account holder actually banks with | BCB Pix participant list (row 708): https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix_pdf/lista-participantes-instituicoes-em-adesao-pix-20261204.pdf ; BCB STR list: https://bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.pdf ; DREX `server/data/participants.json` |
| NEON FINANCEIRA — SCFI S.A. | 11.285.104/0001-06 | 11285104 | 426 | Credit, credit card and CDB issuer; Neon acts as its correspondent. Not the deposit/payment account and **not in the Pix participant list** | BCB STR list (row 119): https://bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.pdf ; Neon footer: https://neon.com.br/ |
| NEON CTVM S.A. | — | 61723847 | 113 | Broker for investments (CDB/investment distribution) | BCB STR list (row 431): https://bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.pdf |
| NEON CONSIGA MAIS COBRANÇA E SERVIÇOS S.A. | — | — | — | Payroll-loan / benefits platform; not a deposit account | Neon footer: https://neon.com.br/ |

Notes:

- Neon describes itself as "uma Instituição de Pagamento autorizada pelo Banco Central do Brasil",
  not as a bank: https://neon.com.br/conheca-a-neon and the site footer
  ("Neon Pagamentos® 2026 · Instituição de Pagamento", CNPJ 20.855.875/0001-82).
- The BCB Pix list row is: `708 NEON PAGAMENTOS S.A. IP 20855875 20.855.875/0001-82 Instituição de
  Pagamento Sim Direta Obrigatória ... Provedor de Conta Transacional ... Sim Não` — i.e. direct SPI
  participant, mandatory Pix participation, provider of transactional accounts. It does **not** say
  API Pix is offered (the BCB list has no such column).
- The ISPB 20855875 appears as the agent prefix of a Neon-generated E2E in the receipt sample in §5
  (`E20855875...`), which is consistent with the payer's PSP being Neon for a sent Pix.
- Do not confuse this Neon with Neon (the serverless Postgres company, neon.com / neon.tech) or with
  Neon Payments (neonpay.com). The Brazilian entity is neon.com.br.

### 1.2 Segments served

| Segment | Served? | Evidence |
|---|---|---|
| **Personal (PF)** | **Yes** | Account opening, Pix, cards, CDB and credit are marketed to individuals: https://neon.com.br/ , https://neon.com.br/conta-digital/pix , https://site.neon.com.br/tarifas |
| **Company (PJ)** | **No** | The PJ account was discontinued in 2021: https://www.mobiletime.com.br/noticias/15/04/2021/neon-vai-encerrar-contas-de-pessoas-juridicas-e-focar-em-meis. The official migration page sets August 2026 as the mandatory discontinuation date for the MEI Fácil PJ payment account and card (the date is now past): https://site.neon.com.br/mei-facil-agora-neon ("A conta Neon é uma conta de pessoa física…"; "sua conta de pagamentos PJ e o cartão MEI Fácil serão obrigatoriamente descontinuados em agosto de 2026"). |
| MEI (CNPJ linked to a PF account) | Yes, but **not a company account** | https://neon.com.br/mei ("Abra seu CNPJ MEI grátis no app"; "Receba com chaves Pix… direto no extrato do seu app Neon"); https://site.neon.com.br/mei-facil-agora-neon ("Seu CNPJ MEI estará vinculado à sua nova conta"). |

Consequences for DREX:

- The account holder document is a **CPF**. A CNPJ owner cannot pass DREX's same-owner rule with a
  Neon account; there is no CNPJ-held Neon payment account.
- A MEI's CNPJ-keyed Pix movements land in the same PF account; DREX must attach that account as the
  individual's CPF account, not as a company account.
- The "Para empresas" footer group now contains only "Área MEI": https://neon.com.br/ (footer).

---

## 2. Banco Central API Pix (receiving side)

### 2.1 Verdict

**No public API Pix offering was found.** No developer portal, no API reference, no OAuth scopes, no
certificate/mTLS instructions, no sandbox and no webhook are published. The receiving product is the
app's Pix Cobrança/QR flow and the receipt; there is no documented programmatic interface for an
account holder (personal or MEI).

`api_pix` in the JSON: `offered: "no"`, `who: "unknown"`, `webhook: "no"`,
`webhook_auth: "unknown"`, `received_list: "no"`, `sandbox: "no"`.

### 2.2 Negative evidence (observed 2026-12-07)

| Probe | Observed result | URL |
|---|---|---|
| `developers.neon.com.br` | DNS **NXDOMAIN** | https://developers.neon.com.br |
| `developer.neon.com.br` | DNS **NXDOMAIN** | https://developer.neon.com.br |
| `sandbox.neon.com.br`, `homolog.neon.com.br`, `matls.neon.com.br`, `pix.neon.com.br` | DNS NXDOMAIN | (same pattern) |
| `neon.com.br/api` | HTTP 404 | https://neon.com.br/api |
| `neon.com.br/developers` | HTTP 404 | https://neon.com.br/developers |
| `api.neon.com.br/` | HTTP 404, `text/plain`, CloudFront "Could not route request" | https://api.neon.com.br/ |
| `api.neon.com.br/v1`, `/api`, `/docs`, `/swagger-ui.html`, `/openapi.json`, `/v1/pix`, `/health` | all HTTP 404 `text/plain` ("Could not route request") | https://api.neon.com.br/v1 (and siblings) |
| GitHub organisation `neonpagamentos` | Exists, **0 public repositories** (`GET /orgs/neonpagamentos/repos` → `[]`) | https://github.com/neonpagamentos ; https://api.github.com/orgs/neonpagamentos/repos |
| Official site navigation | No "developers", "API" or "integração" link; only app/account/products | https://neon.com.br/ |
| Help centre | No API article was found; the sampled Pix articles describe app steps only | https://neon.com.br/perguntas/artigo/2405402073-onde-encontro-o-comprovante-de-uma-transferncia-pix-e-ted ; https://neon.com.br/perguntas/artigo/2405991911-onde-posso-verificar-uma-transao-que-fiz-e-o-comprovante |
| Third-party integration catalogue | "Sem integração direta… Não há integração direta com o Neon hoje"; "Extrato importado direto da API: Não" | https://financeiro.ai/integracoes/bancos/neon |

The `api.neon.com.br` host exists behind CloudFront but returns the same 404 for every probed path
and exposes no documentation; it is not a public API surface. A private/partner-only API cannot be
excluded from outside, but nothing public documents one; see §9.

### 2.3 What a customer can do instead

- **Receive Pix**: Pix keys (CPF/CNPJ for MEI, e-mail, phone, random) and QR/Pix Cobrança in the app:
  https://neon.com.br/conta-digital/pix ; https://neon.com.br/aprenda/mei/pix-cobranca.
- **Credentials**: none beyond the app login; there is no client_id/secret, no certificate, no
  contract for API access.
- **Webhook**: none. The BCB API Pix webhook (`PUT /webhook/{chave}`) and the callback envelope
  `{"pix":[{endToEndId, valor, horario, ...}]}` do not exist at Neon because Neon does not expose the
  API Pix surface. Therefore there are **no documented payload deviations, no callback path suffix,
  no retry behaviour, no mTLS/CA, no IP allowlist and no header token** to report.
- **Received-Pix list endpoint** (`GET /pix`): none. No polling backstop exists.
- **Sandbox**: none.

The only receiving-side integration DREX can build is the receipt (§5) and, indirectly, Open Finance
transactions (§6), which do not carry the E2E.

---

## 3. Pix sent by the account holder

### 3.1 Verdict

**No public API or webhook was found that reports sent Pix with its endToEndId.** There is no payment-initiation
API for account holders, no transfer API, no status webhook and no list endpoint. The app's
transaction detail shows the sent Pix but not a programmatic E2E.

`sent_pix` in the JSON: `api: "no"`, `carries_e2e: "unknown"`, `can_list_history: "unknown"`,
`webhook: "no"`, `who: "unknown"`.

### 3.2 What exists

- **App transaction detail** (sampled 2024-09): title "Pix enviado", value, "Ocorreu em 15 de
  setembro de 2024 às 02:13", "Quem pagou" (Nome, CPF/CNPJ, Instituição "NEON PAGAMENTOS"),
  "Quem recebeu" (Nome…), and a "Compartilhar" button. The sampled screen did not show an E2E line;
  the E2E is on the separate "Comprovante de transação" screen (§5).
  Video: https://www.youtube.com/watch?v=v5XrnlFtds8 (frames 183–256).
- **Open Finance payment initiation (ITP)**: Neon is registered as a Pix payment initiator:
  https://neon.com.br/perguntas/artigo/4023418902-a-neon-est-na-lista-de-iniciadores-de-pagamento-pix
  ("Sim! A Neon está registrada como um iniciador de pagamento via Pix"). Its app can pull money from
  another institution ("Pix de outra conta" / "Open Finance → Minhas autorizações"):
  https://neon.com.br/perguntas/artigo/4023549986-como-depositar-ou-transferir-via-pix-pelo-open-finance.
  This is Neon initiating a payment *from another bank* on the user's behalf; it is not an API that
  exposes the user's Neon outgoing-Pix history. Neon's ITP authorisation was reported on 2025-03-31:
  https://finsidersbrasil.com.br/economia-open/neon-e-autorizada-a-operar-como-iniciador-de-pagamento-no-open-finance/
  (secondary).
- **Open Finance transactions** (as transmitter): outgoing Pix rows are available to aggregators, but
  the OF Accounts transaction model carries the bank's `transactionId`, not `endToEndId` (see
  `docs/research/open-finance-accounts-api.md` in the repo). They become DREX unconfirmed entries.
- **No send API**: Neon is not in the list of banks with a documented Pix send API in
  `docs/research/bank-apis-digital.md`, and its own site/help centre exposes only app flows.

### 3.3 Can it list historical outgoing Pix?

Not programmatically. The app shows the account statement and per-transaction detail; there is no
API to page through history. A user can export a statement PDF (§4) and share a receipt (§5). DREX
would have to ingest those files, not call an endpoint.

---

## 4. Statement (extrato) API

### 4.1 Verdict

**No statement API for account holders was found.** The app has an "Extrato" with filters and a PDF export,
but no documented endpoint, no JSON rows and no credentials.

`statement_api` in the JSON: `offered: "no"`, `carries_e2e: "unknown"`,
`carries_counterparty: "unknown"`, `who: "unknown"`.

### 4.2 What the app offers

- **Path**: home → "Saldo" (history) or "Produtos" → "Extrato"; tap a transaction to open its detail
  and the receipt:
  https://neon.com.br/perguntas/artigo/2405991911-onde-posso-verificar-uma-transao-que-fiz-e-o-comprovante
  ("Toque na seta ao lado do saldo atual… ou entre em 'Produtos' e depois em 'Extrato'. Toque na
  transação desejada para acessar o comprovante.").
- **Filters**: date, type and category (same help article).
- **Periods**: the app's "Exportar extrato" screen offers "Últimos 3 meses" and "Últimos 6 meses"
  (video frames 080–098): https://www.youtube.com/watch?v=OwwV_JVSXv4. A 2022 secondary article says
  the app also offers 30 days, 3, 6, 9 months and "últimos anos", and that there is no Pix-specific
  statement: https://finanzero.com.br/blog/como-tirar-o-extrato-do-pix-da-neon/ (secondary; verify in
  the current app).
- **Export**: "Exportar extrato" generates a PDF named `Extrato_Periodo.pdf` and opens it in a PDF
  viewer: https://www.youtube.com/watch?v=yna1tuGa9ZM (frames 123–133) and
  https://www.youtube.com/watch?v=OwwV_JVSXv4 (frames 122–133). An older build also shows
  "Extrato do período" with an "enviar por email" action (OwwV_JVSXv4 frames 084–108).
- **Per-row fields**: the transaction detail shows direction/title ("Pix enviado para …"), value,
  date/time, "Quem pagou" / "Quem recebeu" with Nome, CPF/CNPJ and Instituição (sample:
  https://www.youtube.com/watch?v=v5XrnlFtds8). The shared receipt ("Comprovante de transação")
  shows the E2E but not the counterparty (§5).
- **History depth**: 3/6 months in the export UI (2024 build); the 2022 secondary article claims up
  to "últimos anos". No official page states a maximum retention or a full-history export. This is
  listed under §9.
- **Who may use it**: any PF account holder in the app; no web/internet-banking surface was found (the site only opens the app) and there is no API.
  A MEI uses the same PF account.

### 4.3 Does a statement row carry the E2E?

Not in the app's transaction detail sample (no E2E line was visible). The E2E is printed on the
separate receipt. Whether the exported `Extrato_Periodo.pdf` contains the E2E in a text layer was
not confirmed — the only video sample shows the PDF viewer with the content obscured. This is a
concrete DREX work item: obtain a real PDF and run `pdftotext`; if the E2E is absent, the statement
PDF is only a reconciliation source and cannot create confirmed history entries.

---

## 5. Receipts

### 5.1 How the app exposes a receipt

- Help centre: after sending a Pix/TED the receipt is available; later, go to "Saldo", tap the
  transaction and "Comprovante":
  https://neon.com.br/perguntas/artigo/2405402073-onde-encontro-o-comprovante-de-uma-transferncia-pix-e-ted.
- Or "Produtos" → "Extrato" → tap the transaction → "Acessar comprovante":
  https://neon.com.br/perguntas/artigo/2405991911-onde-posso-verificar-uma-transao-que-fiz-e-o-comprovante.
- The receipt screen has a **"Compartilhar"** button (`share sheet`); the app does not document a web
  or e-mail delivery path. The statement screen has "enviar por email" (statement, not receipt).

### 5.2 Sampled layouts (public real samples, third-party tutorial videos)

**Layout A — "Comprovante de transação" (March 2024).** Source:
https://www.youtube.com/watch?v=FIAXZnegKWE (frame at 01:18–01:19; receipt dated 28/03/2024).

```
neon
Comprovante de transação
E20855875202403281458xxxxxxxxxxx      <- bare 32-char line, no label
------------------------------------
Tipo
Pix
Valor
R$ 0,10
Pago em
28/03/2024 às 11:59
Descrição
-
[ Compartilhar ]
```

Key facts:

- The E2E is **unlabeled**: it is a bare 32-character `E…` line directly under the title, above the
  divider. There is no "ID da transação", "Autenticação", "Controle" or any other label.
- The id decodes as `E` + `20855875` (Neon's ISPB, payer's PSP) + `202403281458` (2024-03-28
  14:58 UTC) + `xxxxxxxxxxx` (11 free chars) [original text split 14+9 and labelled “11 free chars”
  (1+8+14+11 = 34, not 32); corrected to 12+11]. The printed "Pago em 28/03/2024 às 11:59" is the
  America/Sao_Paulo local time, consistent with 14:58:50 UTC (11:58:50 BRT).
- Fields: `Tipo` = "Pix"; `Valor` = "R$ 0,10"; `Pago em` = "28/03/2024 às 11:59"; `Descrição` = "-".
- **No counterparty name, document or bank** on this receipt.
- **No txid, no chave, no devolução** on this receipt.

**Layout B — "Pix enviado" transaction detail (September 2024).** Source:
https://www.youtube.com/watch?v=v5XrnlFtds8 (frames 183–256).

```
Pix enviado
R$ 1,00
Ocorreu em 15 de setembro de 2024 às 02:13
Quem pagou
  Nome            [blurred]
  CPF/CNPJ        [blurred]
  Instituição     NEON PAGAMENTOS
Quem recebeu
  Nome            [blurred]
  ...
[ Compartilhar ]
```

- This is the **transaction detail** screen, not the shareable "Comprovante de transação". It gives
  the counterparty name/document/institution and a direction title ("Pix enviado"), but **no visible
  E2E**. The user reaches the receipt via "Acessar comprovante" on the previous screen.
- A received-Pix variant was not sampled; do not infer direction from the E2E prefix — it is the payer's PSP, not the account's bank.

There is also an older/newer receipt visual variant in circulation (the tutorial videos span 2024),
so the parser must tolerate both the bare-E2E card and the "Pix enviado/recebido" detail screen.

### 5.3 Share format

The screen has a "Compartilhar" button, but the **file format delivered by the share sheet was not
confirmed** (PDF with a text layer vs image vs plain text). The videos stop at the receipt screen /
show the Android share action without opening the resulting file. The app's statement export is a
PDF (`Extrato_Periodo.pdf`), but that is the statement, not the receipt.

Therefore `receipt.share_formats` = `["unknown"]`, and a parser must accept whatever the user pastes
or uploads (text, image OCR, or a PDF text layer) via the existing receipt endpoint.

### 5.4 E-mail

No official page documents automatic e-mail delivery of receipts. The help centre only says the
receipt is in the app and can be shared. Another sampled statement screen has "enviar por email" for the
**statement**. `receipt.emails_receipt` = `"unknown"`; see §9.

### 5.5 Is a real sample published?

Yes — the public tutorial above shows a real receipt (dated 28/03/2024) with the bare E2E, and a
second public tutorial shows the transaction detail with payer/payee fields. These are third-party
videos, not an official Neon sample; no official PDF/sample was found on neon.com.br or the help
centre. `receipt.sample_published` = `"yes"` (public real sample; not official).

### 5.6 Parser rules for DREX (concrete)

1. **E2E**: search for a standalone `^[ED][0-9A-Z]{31}$` line. In Layout A it is the first line under
   "Comprovante de transação" and has **no label**; do not require "ID da transação". Validate the
   12 timestamp digits as a real UTC date/time and the 8-char agent as 8 alphanumerics (may be an
   ISPB or an OF initiator CNPJ prefix; never require it to equal Neon's ISPB).
2. **Direction**: Layout B's title "Pix enviado" → `out`; "Pix recebido" → `in` (not sampled). Layout
   A has no direction → require `?direction=` or infer from the account context / the payer-payee
   blocks; if neither, `422 unparseable_receipt` rather than guessing.
3. **Amount**: `Valor` followed by `R$ 0,10` / `R$ 1.234,56`; strip `R$`, dots and comma → centavos.
4. **Time**: `Pago em 28/03/2024 às 11:59` (dd/mm/yyyy, local America/Sao_Paulo) or `Ocorreu em 15 de
   setembro de 2024 às 02:13` (dd de mês de yyyy). Convert to UTC; do not trust the E2E timestamp as
   the occurrence time if the receipt prints a local time (they should agree within a minute).
5. **Counterparty**: only Layout B has `Quem pagou` / `Quem recebeu` with `Nome`, `CPF/CNPJ`,
   `Instituição`. The owner side is the block whose document matches the account holder; the other
   block is the counterparty. Layout A has no counterparty → leave null.
6. **Description**: `Descrição` may be `-` → null.
7. **txid / chave / devolução**: not printed on the sampled receipts → null; do not synthesize.
8. **Same-owner test**: the owner-side document on Layout B is the account holder's CPF (Neon account
   is PF). A CNPJ owner cannot use a Neon account (§1.2).

---

## 6. Open Finance

### 6.1 Is Neon a data transmitter?

**Yes.** Evidence:

- Neon appears in the official Open Finance Brasil participant list:
  https://openfinancebrasil.org.br/quem-participa/ (logo/name "Neon").
- Neon Pagamentos appears in the official "Maiores transmissores" ranking of the Open Finance Brasil
  dashboard, in the transactional-data section, with total 617,663,884 API calls in the ranking data
  embedded in the page (the page exposes a 3-month filter):
  https://dashboard.openfinancebrasil.org.br/transactional-data/ranking/transmitters
  (the page's own note: "Este gráfico exibe as instituições participantes que atuam como
  transmissores de dados…"; data item `{"organisation":"NEON PAGAMENTOS","total":617663884,...}`).
- Neon's own help centre says it shares data both ways: "No momento aqui na Neon, você consegue
  compartilhar seus dados de outros bancos com a gente e vice e versa":
  https://neon.com.br/perguntas/artigo/2406613186-o-que-open-finance-e-como-funciona-na-neon.
- Neon also consumes Open Finance data ("Trazer meus dados", "Pix de outra conta"):
  https://neon.com.br/perguntas/artigo/4023451665-como-compartilho-meus-dados-de-outros-bancos-com-a-neon ;
  https://neon.com.br/perguntas/artigo/4023549986-como-depositar-ou-transferir-via-pix-pelo-open-finance.
- Neon is registered as a Pix payment initiator (ITP):
  https://neon.com.br/perguntas/artigo/4023418902-a-neon-est-na-lista-de-iniciadores-de-pagamento-pix.

`open_finance.data_transmitter` = `"yes"`.

### 6.2 Aggregators with developer APIs that list Neon

| Aggregator | Lists Neon? | Context / products | Source |
|---|---|---|---|
| **Pluggy** | **Yes** | `Neon` — OF Context **Personal**; Accounts 🟢, Transactions 🟢, Credit Cards 🟢, Investments 🟢, Inv. Transactions 🟢. **No Business context** | https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage (table row "Neon") |
| **Klavi** | **Yes** | Connect participant institutions: id `536`, `Neon`, business type `NATURAL`; Payment institutions: `Neon`, `PF` | https://docs.klavi.ai/connect/participant-institutions ; https://docs.klavi.ai/payment/participant-institutions |
| **Belvo** | **No** | The Brazil banks table does not contain Neon | https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions |
| **Celcoin** | Unknown | No public per-institution coverage list; its "Instituições no Open Finance" page is about logo usage, not coverage | https://developers.celcoin.com.br/docs/copy-of-institui%C3%A7%C3%B5es-no-open-finance |
| **Openi** | Unknown | Coverage is discovered at runtime via `GET /v1/connectors` with an API key; no static list published | https://developer.openi.com.br/docs/openfinance/connectors/list-connectors |

Notes:

- Pluggy's table has one row per context; "Neon | Personal" means the **business/CNPJ context is not
  offered**, consistent with Neon's PF-only account.
- Klavi's `NATURAL` and `PF` values mean individual/personal; it is not a company connector.
- Belvo's list is a point-in-time page; absence is an observation, not a proof of permanent
  non-support (see §9).
- Other aggregators (Lina, Iniciador, Quanto, etc.) were not checked in this lane; the aggregator
  coverage lane should reconcile them.

### 6.3 What Open Finance gives DREX for Neon

- Accounts, transactions, credit cards and investments for a **personal** consent, with the Open Finance regulatory minimum of 12 months of history (the actual Neon retention is not published; see `docs/research/open-finance-accounts-api.md`).
- Each transaction has the bank's `transactionId`, `transactionName`, amount, date and counterparty
  fields — **not** the Pix `endToEndId`. DREX ingests these as **unconfirmed entries** and confirms
  them with a receipt (§5) or manual confirmation.
- No company context; a CNPJ MEI cannot be connected as a business account through Pluggy/Klavi.

---

## 7. Cost and friction

| Item | Published value | Source |
|---|---|---|
| Account opening / maintenance / closure | R$ 0,00 | https://site.neon.com.br/tarifas |
| Pix send/receive, Pix saque, Pix troco | R$ 0,00 | https://site.neon.com.br/tarifas |
| TED / transfer to other banks | R$ 0,00 | https://site.neon.com.br/tarifas |
| Debit card / credit card annual fee | R$ 0,00 | https://site.neon.com.br/tarifas |
| Cash withdrawal (Banco24Horas) | R$ 8,90 per withdrawal | https://site.neon.com.br/tarifas |
| Physical prepaid debit card service fee (inactive 360 days) | R$ 7,99/month | https://site.neon.com.br/tarifas |
| MEI account opening/maintenance, boletos, statements, TED | R$ 0,00 | https://site.neon.com.br/tarifas-mei |
| MEI cash withdrawal | R$ 6,90 (1 free/month) | https://site.neon.com.br/tarifas-mei |
| API Pix / developer API | **Not offered**; no contract, no credential, no per-call fee, no sandbox | §2 |
| Open Finance consent | Free in the Neon app; aggregator fees are separate (Pluggy/Klavi pricing not part of this lane) | https://neon.com.br/perguntas/artigo/4023451665-como-compartilho-meus-dados-de-outros-bancos-com-a-neon |
| Minimum contract / manual approval / time to production credentials | **None for an API** because there is no API. Account opening is app-only (KYC); MEI CNPJ is linked via the app/gov.br. No API production credential process exists | §2, §1.2 |

Friction for DREX:

- There is no credential to request, no contract to sign, no sandbox to test and no production
  onboarding timeline — the blocker is the absence of an API, not a slow approval.
- The MEI migration adds friction: the MEI Fácil PJ account/card deadline was August 2026 (now past), Pix keys must
  be re-registered, the old statement history is not transferred, and boleto/recibo issuance was
  removed from the app:
  https://site.neon.com.br/mei-facil-agora-neon.
- Open Finance is the only programmatic rail; its friction is the aggregator contract and the user's
  in-app consent, not Neon.

---

## 8. What DREX would need for Neon

### 8.1 Best available path today

| Owner type | Best path | Why |
|---|---|---|
| **Personal (CPF)** | **(a) Receipt ingest** from the app's "Comprovante de transação" (bare E2E), plus **(b) Open Finance via Pluggy or Klavi** (personal context) for bulk transactions/backfill. Receipts confirm the OF unconfirmed entries. | No API. Receipt is the only source of the E2E; OF gives volume but only `transactionId`. |
| **Company (CNPJ)** | **None.** Use another institution. | Neon has no PJ account since 2021; the official migration page sets August 2026 as the mandatory discontinuation date for the MEI Fácil PJ account/card (now past). A MEI CNPJ is linked to a PF account, so a CNPJ owner cannot satisfy DREX's same-owner rule. |
| **MEI (individual owner, CNPJ linked)** | Attach the Neon account as the individual's **CPF** account; ingest receipts and/or OF transactions. The CNPJ is a linked tax registration, not the account holder. | https://site.neon.com.br/mei-facil-agora-neon ("A conta Neon é uma conta de pessoa física…"). |

### 8.2 Concrete DREX work items

1. **Add a Neon receipt parser** (new bank in the receipt adapter):
   - accept the bare 32-char E2E line directly under "Comprovante de transação" (no label);
   - accept both the 2024 "Comprovante de transação" card and the "Pix enviado/recebido" detail
     screen;
   - parse `Pago em dd/mm/yyyy às HH:MM` and `Ocorreu em dd de <mês> de yyyy às HH:MM` as
     America/Sao_Paulo; convert to UTC;
   - parse `Valor` / `R$ n,nn`; `Descrição` (`-` → null);
   - map `Quem pagou` / `Quem recebeu` (Nome, CPF/CNPJ, Instituição) to counterparty on the detail
     layout; leave counterparty null on the card layout;
   - direction: title "Pix enviado"/"Pix recebido", or require `?direction=` for the card layout;
   - reject/flag if the E2E timestamp and the printed time disagree by more than a few minutes.
2. **Add de-identified fixtures** for both layouts (card with bare E2E; detail with payer/payee),
   including the `E20855875…` sample structure and a received-Pix variant (once a sample is obtained).
3. **Add a Neon statement-PDF path** (optional, second priority): obtain a real `Extrato_Periodo.pdf`,
   run `pdftotext`, and check whether each Pix row carries the E2E and counterparty. If yes, build a
   statement parser; if no, use it only for reconciliation and keep receipts as the E2E source.
4. **Add a Neon Open Finance connector** via Pluggy or Klavi (personal): map the OF transaction
   `transactionId` to DREX `external_id`, amount, date, description and counterparty; ingest as
   **unconfirmed** (no E2E); let the receipt confirmation link it. Do not require a `txid`.
5. **Enforce the holder rule**: Neon accounts are CPF-held. Reject a Neon account for a CNPJ owner with
   `holder_mismatch`; document that MEI CNPJ is not a company account.
6. **Do not build** an API Pix connector, webhook receiver, `GET /pix` poller or statement API client
   for Neon: there is no public surface. Building one would be dead code.
7. **Add Neon to the docs** (future work; this lane is read-only):
   - `docs/research/receipt-layouts.md`: new bank section with the bare-E2E rule and both layouts;
   - `docs/research/bank-apis-digital.md`: add a Neon row (no API; receipt + OF);
   - `docs/CONNECTORS.md` §8: coverage note "receipt/OF only, personal only, no API";
   - `docs/research/aggregators.md`: Pluggy/Klavi personal coverage; Belvo absent.
8. **UI copy**: "Neon: no API. Use the app receipt or Open Finance (personal). CNPJ/MEI owners cannot
   attach a Neon account; the MEI CNPJ is linked to a personal account."
9. **Bank metadata**: ISPB `20855875`, name `NEON PAGAMENTOS S.A. IP`, short `Neon` are already in
   `server/data/participants.json`; no change needed. The COMPE code 536 is not the ISPB.
10. **Monitor**: if Neon ever publishes a developer portal/API (or a private partner API becomes
    available), re-run the probes in §2 and add the connector; today there is nothing to integrate.

---

## 9. Unverified / limits of this lane

1. **No public API is an observation, not a Neon statement.** The negative probes in §2 are strong
   for the public surface, but a private/partner-only API (e.g. a BaaS or corporate integration) could
   exist without documentation. Do not treat "no API" as a guarantee of absence.
2. **Receipt share format** (PDF with text layer vs image vs plain text) was not confirmed. The app
   shows a "Compartilhar" button; the resulting file/share-sheet payload was not captured.
3. **Automatic e-mail of receipts** was not confirmed. The help centre only documents in-app access;
   another sampled statement screen has "enviar por email" for the statement, not the receipt.
4. **Statement PDF fields**: whether `Extrato_Periodo.pdf` contains the E2E and counterparty in a text
   layer is unknown; only a PDF viewer frame (content obscured) was sampled.
5. **Received-Pix receipt layout**: the sampled receipt is a sent Pix (payer's PSP = Neon). A received
   Pix receipt may have a different title/fields; not sampled. Do not infer direction from the E2E
   prefix.
6. **Full statement history depth**: the 2024 app export shows 3/6 months; a 2022 secondary article
   claims 30 days/3/6/9 months/"últimos anos". No official current maximum was found.
7. **Celcoin and Openi coverage** of Neon was not confirmed: Celcoin publishes no per-institution
   coverage list (its page is about logo usage), and Openi's `GET /v1/connectors` requires an API key.
8. **Other aggregators** (Lina, Iniciador, Quanto, etc.) were not checked in this lane; the
   aggregator-coverage lane should reconcile.
9. **Klavi's exact Neon products** (accounts/transactions/credit cards/investments) were not
   enumerated; only the institution listing (PF/NATURAL) was confirmed.
10. **Refund/devolução receipts** and any `rtrId` layout were not sampled; no API/webhook exists to
    observe them.
11. **PJ history before 2021 / MEI Fácil history**: closed accounts; no API and no receipt path for
    historical data after the August 2026 migration (the old statement history is not transferred,
    per Neon's migration page).
12. **OF history depth for Neon** was not confirmed; 12 months is the Open Finance regulatory minimum,
    not a Neon-specific retention statement.
13. **All remaining "unknown" values in `neon.json`** (`api_pix.who`, `api_pix.webhook_auth`,
    `api_pix.docs_url`, `sent_pix.carries_e2e`, `sent_pix.can_list_history`, `sent_pix.who`,
    `sent_pix.docs_url`, `statement_api.carries_e2e`, `statement_api.carries_counterparty`,
    `statement_api.who`, `statement_api.docs_url`, `receipt.emails_receipt`,
    `receipt.share_formats`) are unknown because no public API or receipt-file sample was available;
    see §2–§5.
14. **The `sample_published` "yes"** refers to a public third-party tutorial video, not an official
    Neon-published sample; no official sample was found on neon.com.br or the help centre.

---

## 10. Sources

Primary / official:

- Neon home and footer (entity, CNPJ, "Instituição de Pagamento"): https://neon.com.br/
- Neon "Conheça a Neon": https://neon.com.br/conheca-a-neon
- Neon Pix product page: https://neon.com.br/conta-digital/pix
- Neon blog — Pix Cobrança for MEI (app/QR, no API): https://neon.com.br/aprenda/mei/pix-cobranca
- Neon MEI page: https://neon.com.br/mei
- Neon MEI migration page (PF-only statement; PJ closure deadline August 2026): https://site.neon.com.br/mei-facil-agora-neon
- Neon tariffs: https://site.neon.com.br/tarifas ; MEI tariffs: https://site.neon.com.br/tarifas-mei
- Neon help — receipt location: https://neon.com.br/perguntas/artigo/2405402073-onde-encontro-o-comprovante-de-uma-transferncia-pix-e-ted
- Neon help — transaction/receipt access: https://neon.com.br/perguntas/artigo/2405991911-onde-posso-verificar-uma-transao-que-fiz-e-o-comprovante
- Neon help — Open Finance: https://neon.com.br/perguntas/artigo/2406613186-o-que-open-finance-e-como-funciona-na-neon
- Neon help — share data with Neon: https://neon.com.br/perguntas/artigo/4023451665-como-compartilho-meus-dados-de-outros-bancos-com-a-neon
- Neon help — Pix via Open Finance: https://neon.com.br/perguntas/artigo/4023549986-como-depositar-ou-transferir-via-pix-pelo-open-finance
- Neon help — ITP: https://neon.com.br/perguntas/artigo/4023418902-a-neon-est-na-lista-de-iniciadores-de-pagamento-pix
- BCB Pix participant list (2026-12-04): https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix_pdf/lista-participantes-instituicoes-em-adesao-pix-20261204.pdf
- BCB STR participant list (Neon Pagamentos 20855875 / Neon Financeira 11285104 / Neon CTVM 61723847): https://bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.pdf
- Open Finance Brasil — who participates: https://openfinancebrasil.org.br/quem-participa/
- Open Finance Brasil dashboard — largest transactional-data transmitters: https://dashboard.openfinancebrasil.org.br/transactional-data/ranking/transmitters
- DREX repo participant list: `server/data/participants.json` (ISPB 20855875, "NEON PAGAMENTOS S.A. IP", short "Neon")

Aggregators:

- Pluggy institutions coverage (Neon, Personal, all products): https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage
- Klavi Connect participant institutions (536 Neon NATURAL): https://docs.klavi.ai/connect/participant-institutions
- Klavi Payment participant institutions (Neon PF): https://docs.klavi.ai/payment/participant-institutions
- Belvo available institutions (no Neon): https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions
- Celcoin "Instituições no Open Finance" (logo usage; no coverage): https://developers.celcoin.com.br/docs/copy-of-institui%C3%A7%C3%B5es-no-open-finance
- Openi connector listing docs (runtime `GET /v1/connectors`): https://developer.openi.com.br/docs/openfinance/connectors/list-connectors

Negative API probes (observed 2026-12-07):

- https://developers.neon.com.br — DNS NXDOMAIN
- https://developer.neon.com.br — DNS NXDOMAIN
- https://neon.com.br/api — HTTP 404
- https://neon.com.br/developers — HTTP 404
- https://api.neon.com.br/ — HTTP 404 `text/plain` "Could not route request"
- https://api.neon.com.br/v1 — HTTP 404
- https://api.neon.com.br/openapi.json — HTTP 404
- https://github.com/neonpagamentos — 0 public repos (https://api.github.com/orgs/neonpagamentos/repos)

Public real samples (third-party tutorial videos, not official):

- Receipt "Comprovante de transação" (2024-03-28, bare E2E): https://www.youtube.com/watch?v=FIAXZnegKWE
- Transaction detail "Pix enviado" (2024-09-15): https://www.youtube.com/watch?v=v5XrnlFtds8
- Statement export `Extrato_Periodo.pdf` and "Exportar extrato" 3/6 months: https://www.youtube.com/watch?v=yna1tuGa9ZM ; https://www.youtube.com/watch?v=OwwV_JVSXv4

Secondary:

- Mobile Time, "Neon vai encerrar contas de pessoas jurídicas e focar em MEIs" (2021-04-15): https://www.mobiletime.com.br/noticias/15/04/2021/neon-vai-encerrar-contas-de-pessoas-juridicas-e-focar-em-meis
- FinanZero, "Como tirar o extrato do Pix da Neon" (2022): https://finanzero.com.br/blog/como-tirar-o-extrato-do-pix-da-neon/
- FinanceiroAI, "Neon: sem integração direta" (no direct API): https://financeiro.ai/integracoes/bancos/neon
- Finsiders, "Neon é autorizada a operar como iniciador de pagamento" (2025-03-31): https://finsidersbrasil.com.br/economia-open/neon-e-autorizada-a-operar-como-iniciador-de-pagamento-no-open-finance/
- Manio, "Neon via Open Finance" (claims Neon Empresas/PJ; conflicts with Neon's PF-only page): https://manio.app/pt/banks/neon
