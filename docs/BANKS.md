# Bank compatibility: what it takes, institution by institution

Reconnaissance done on 2026-12-07 across 43 institutions and four cross-cutting
questions. This is an engineering summary, not legal advice. Each institution has
a card under [`research/banks/`](research/banks/) with its sources and its own
list of what could not be confirmed; the cards are working notes, several partly
in Chinese, with Portuguese quotations. What DREX does today is defined by
[`CONTRACT.md`](CONTRACT.md). Under "Build plan", steps 1 to 3 and 7 are built;
steps 4 to 6 are proposals, not features.

## The short version

- **No standard, present or proposed, gives all-bank access to a Pix history with
  its id.** The Banco Central API Pix (2.10.0, and the 2.11.0 release candidate)
  covers received Pix only. The Open Finance Accounts API (2.5.1) carries no
  `endToEndId` and no counterparty name, and no later version is drafted. The
  Banco Central publishes no per-transaction statement for citizens. See
  [`_roadmap.md`](research/banks/_roadmap.md).
- **Personal accounts hold 94.9% of all Pix keys, and almost none of them has an
  API.** For a personal account the id comes from the receipt, at every
  institution surveyed except Sicoob, Efí (Efí Pro) and Asaas. See
  [`_ranking.md`](research/banks/_ranking.md).
- **No aggregator returns the Pix id on account transactions.** Aggregators give
  breadth (Pluggy and Tecnospeed list all 30 of the largest banks) and feed
  unconfirmed entries; receipts confirm them. Self-service access exists only at
  Pluggy (the free Meu Pluggy, whose own FAQ says Pix data is still missing) and
  Openi4Devs (published price from R$ 279,90 a month). See
  [`_aggregator-coverage.md`](research/banks/_aggregator-coverage.md).
- **Company accounts are where automation is real.** The standard API Pix webhook
  is offered to companies by most banks, but real callbacks deviate from the
  specification in path, envelope, field names and authentication. A handful of
  institutions also expose both directions with the id through their own APIs.
  See [`_api-pix-quirks.md`](research/banks/_api-pix-quirks.md).

The 43 institutions below hold about 96.5% of the active Pix keys registered at
the Banco Central on 2026-11-30 (the only per-institution measure it publishes;
it is a count of keys, not of transactions).

## Matrix

Rank and share are by active Pix keys. "Personal API" is whether an individual
account holder can obtain API credentials. "Company, received" and "Company,
sent" say what a company account holder can automate and whether it carries the
id. "Receipt" is how the receipt's text reaches DREX: exact text from a
text-layer PDF, or through on-device OCR. "Aggregator" is whether an aggregator
with a developer API lists the institution.

| # | Institution | Keys | Personal API | Company, received | Company, sent | Receipt | Aggregator | Note |
|---|---|---|---|---|---|---|---|---|
| 1 | [Nubank](research/banks/nubank.md) | 18.27% | no | none | none | OCR (image; PDF unconfirmed) | yes | No public API of any kind. |
| 2 | [Caixa](research/banks/caixa.md) | 12.87% | no | standard, by agreement; webhook details unpublished | none | text (Gerenciador) / OCR (app) | yes | Onboarding through a manager, weeks; developer portal was down. |
| 3 | [PicPay](research/banks/picpay.md) | 10.02% | no | own charge API (sellers), static header auth | none (beta, unreleased) | text; id wrapped across lines | yes | Id nested in a charge-event envelope, amounts in centavos. |
| 4 | [Mercado Pago](research/banks/mercado-pago.md) | 8.12% | no | own Orders API, HMAC `x-signature` | none (payouts carry no id) | text; label varies, 2026 layout is a trap | yes | Needs a translator into the canonical endpoint. |
| 5 | [Inter](research/banks/inter.md) | 5.99% | no | standard + payer block | statement API lists both directions with id and counterparty | unconfirmed (app share) | yes | Company only. Callback path: spec says `/pix`, an implementer reports the bare URL and a bare array. |
| 6 | [Bradesco](research/banks/bradesco.md) | 5.64% | no | standard; field-name variants (`endToEndId`, `endToendId`, `e2edId`) | lookup by known id only | text; label `Número de Controle` | yes | Includes Next and Digio. |
| 7 | [Itaú](research/banks/itau.md) | 5.15% | no | standard | `lancamentos_pix` / reconciliation API lists both directions with id (2020 manual; successor behind login) | text; label `ID da transação` | yes | Company only; agreement per API through a manager. |
| 8 | [Santander](research/banks/santander.md) | 4.11% | no | standard; second endpoint adds payer name and document | lists only Pix sent through its API | text; label `ID/Transação` | yes | Polling endpoint covers the current day only. |
| 9 | [PagBank](research/banks/pagbank.md) | 3.87% | unconfirmed | standard-like but bare array, `txId`, no timezone, ambiguous amount scale | none (transfers carry no id) | OCR (image-only samples) | yes | Documented list example shows a hex id without the `E` prefix. |
| 10 | [Banco do Brasil](research/banks/banco-do-brasil.md) | 3.66% | no | standard; A1 certificate, app-key header, source range `170.66.0.0/16` | statement field `textoIdentificadorUnicoTransacao` (not confirmed to be the id) | text; label `ID:` | yes | Support site refused this host; some fields from third-party readings. |
| 11 | [C6 Bank](research/banks/c6.md) | 2.73% | no | standard payload, but two documented envelopes; callback auth undocumented | statement rows may carry the id (optional), no counterparty | unknown; label `E2E ID` | yes | Company only. |
| 12 | [Neon](research/banks/neon.md) | 2.30% | no | no company accounts | — | unknown; id printed with no label | yes | Personal accounts only. |
| 13 | [99Pay](research/banks/99pay.md) | 2.19% | no | no company accounts | — | unknown (no sample) | yes | Personal accounts only. |
| 14 | [CloudWalk (InfinitePay)](research/banks/cloudwalk.md) | 1.49% | no | checkout webhook without the id | none | OCR or text; prefix `EEID` | yes | `transaction_nsu` is not the id. |
| 15 | [Banco Pan](research/banks/banco-pan.md) | 1.24% | no | none (company page sends to BTG) | none | unknown | yes | Operates separately from BTG after the 2026 share incorporation. |
| 16 | [Sicredi](research/banks/sicredi.md) | 1.20% | no | standard; only Pix with `txid` notify | lookup by known id only | text; label `ID da transação`; dotted duplicate under `Autenticação Eletrônica` | yes | 96 participants; company members only for the API. |
| 17 | [Stone / Ton](research/banks/stone.md) | 0.95% | no | standard API for POS partners, sandbox only | legacy API listed sent Pix with id (availability unconfirmed) | unknown (no sample) | yes | Acquiring CSV carries the id for card-terminal Pix. |
| 18 | [RecargaPay](research/banks/recargapay.md) | 0.95% | no | none | none | OCR; id after `NSU:`, while `ID da Transação` is an order number | yes | Date printed in ISO order. |
| 19 | [Will Bank](research/banks/will-bank.md) | 0.58% | — | — | — | old receipts: id under `Autenticação` | no | In extrajudicial liquidation since 2026-01-21; history only. |
| 20 | [Sicoob](research/banks/sicoob.md) | 0.48% | **yes** | standard; only Pix with `txid` notify | lookup by known id only | text; label `ID/Transação` | yes | 140 participants; personal access with an A1 e-CPF. Webhook auth documented two ways. |
| 21 | [Banco do Nordeste](research/banks/bnb.md) | 0.46% | no | standard; request by e-mail, 100 calls/hour | none | OCR (app shares PNG) | yes | Portal returned 503. |
| 22 | [XP / Rico / Clear](research/banks/xp.md) | 0.43% | no | none found | none | OCR (app shares JPEG); label `ID da transação` | yes | Partner portal behind login. |
| 23 | [Binance](research/banks/binance.md) | 0.42% | no | own fiat API, no id | own fiat API, no id | unknown | no | Capture from the other bank's receipt. |
| 24 | [NG.CASH](research/banks/ng-cash.md) | 0.41% | no | no company accounts | — | unknown (no sample) | no | No machine path at all. |
| 25 | [Maree (ex-ShopeePay)](research/banks/maree.md) | 0.40% | no | none | none | unknown (no sample) | Klavi only | Open Finance rows without the id. |
| 26 | Dock (accounts for other brands) | 0.39% | brands only | own API and three webhook envelopes | own listing with the id | per brand, not found | Pluggy lists it | Field detail comes from documentation behind a login; not reproduced here. |
| 27 | [BV](research/banks/bv.md) | 0.37% | no | standard, partners only | lookup by known id only | unknown (no BV-issued sample) | yes | Two legal entities. |
| 28 | [Wise](research/banks/wise.md) | 0.34% | no | own API; Pix id not shown to be filled | lists transfers without the id | unknown | direct connector only | No balance statements for Brazil. |
| 29 | [Agibank](research/banks/agibank.md) | 0.32% | unknown | no public documentation | none | **a real app receipt shows no id** | none listed | Shares data through Open Finance. |
| 31 | [Banrisul](research/banks/banrisul.md) | 0.26% | unconfirmed | standard, identical to 2.10.0 | none | text; label `ID Transação:` | yes | |
| 34 | [BRB](research/banks/brb.md) | 0.20% | no | none (app only) | none | text; label is the bare word `ID` | yes |  |
| 38 | [BTG Pactual](research/banks/btg.md) | 0.17% | no | own account webhooks with id and counterparty, both directions | statement API with id per row | unconfirmed | yes | Production API only in the R$ 200/month plan. |
| 41 | [Cora](research/banks/cora.md) | 0.14% | no accounts | own invoice API without id; empty-body webhook | none; statement lists Pix without the id | text; label `ID da transação` | Pluggy, Openi | Company accounts only; not an Open Finance data source. |
| 44 | [Celcoin (accounts for other brands)](research/banks/celcoin.md) | 0.10% | brands only | own envelope, header auth; amount unit contradictory in docs | statement with id and counterparty, 7-day windows | per brand (Jota: image) | Pluggy (beta) |  |
| 46 | [Cielo](research/banks/cielo.md) | 0.09% | no accounts | standard; list endpoint adds payer name, document and bank | none | unknown | Pluggy, Klavi, PlugBank | Company only. Fits DREX's webhook path as is. |
| 50 | [Asaas](research/banks/asaas.md) | 0.06% | **yes** | own API key; list with `endToEndIdentifier` | lists transfers with the id | unknown | none | Own webhook envelope carries an internal id; needs a second lookup. |
| 52 | [dLocal](research/banks/dlocal.md) | 0.05% | — | own API, no id | own API, no id | does not issue receipts | no | Capture from the other bank's receipt. |
| 55 | [Efí](research/banks/efi.md) | 0.04% | **yes** (Efí Pro) | standard; 9 retries; private CA with an unusual chain | lists sent Pix with id; daily CSV with id and counterparty | API returns it; label `ID PIX` | direct connector only | Self-service, no approval step. |
| 63 | [Woovi (OpenPix)](research/banks/woovi.md) | 0.03% | no accounts | own envelope with id and payer; layered signatures | lists payments with the id | API returns PDF; label `ID da Transação` | no | States it does not offer the standard API. |
| 64 | [Safra](research/banks/safra.md) | 0.03% | unconfirmed | exists; manual unobtainable; mutual TLS enforced | none | unknown | Openi, Klavi |  |
| 67 | [iugu](research/banks/iugu.md) | 0.02% | no accounts | own, form-encoded; invoice id field shows a UUID in docs | lists transfers with the id | text; label `Número de controle` | no | Company accounts only. |
| 68 | [iFood Pago](research/banks/ifood-pago.md) | 0.02% | no accounts | none | none | unknown | no | Partner restaurants only; no machine path. |
| — | [Ailos (incl. Viacredi)](research/banks/ailos.md) | — | no | charge API for company/MEI; callback undocumented | none | OCR (app shares PNG) | none |  |

## Build plan

Ordered by how much of the key base each step reaches per unit of work.

1. **Receipt parser, against the layouts found here (built).** This is the only
   path for most of the 94.9%. The parser is tested against 76 fixtures taken
   from real layouts, with every personal value replaced. What it does is in the
   receipt section of [`CONTRACT.md`](CONTRACT.md); the principle is that
   ambiguous text is refused, never completed.
   - Labels it reads the id under, all found on real receipts: `ID da
     transação`, `ID/Transação`, `ID Transação:`, the bare word `ID`, `ID PIX`
     (Efí), `E2E ID` (C6), `E2E ID da transação` (Stone), `Número de Controle`
     (Bradesco), `Número de controle` (iugu), `Código da transação Pix`
     (PagBank), `EEID` glued to the id (InfinitePay), `NSU:` (RecargaPay, where
     `ID da Transação` is an order number), no label at all (Neon), and the line
     under `Autenticação` (Will Bank).
   - Traps it refuses: `Código da transação Pagbank` (a UUID), `Autenticação
     Cora` (a UUID), Sicredi's 11-digit `Número de Controle`, Mercado Pago's
     2026 layout where the id's old label carries a 12-digit internal number,
     InfinitePay's `transaction_nsu`.
   - Mercado Pago prints the receipt of the original Pix with a refund-history
     section. That section shows neither the refund's amount nor its time, so
     the original Pix is stored and the refund is not. No sample of a receipt
     issued for a refund itself was found at any institution; such a receipt
     needs the direction from the user.
   - No verified receipt sample exists yet for 99Pay, NG.CASH, Maree, Safra, BV,
     C6, Wise, Binance, Ailos, Banco do Nordeste, XP and the brands running on
     Dock and Celcoin. Neon's share screen shows no id. One real Agibank app
     receipt shows no id at all; if that holds, Agibank can only ever produce
     unconfirmed entries.
2. **A tolerant webhook endpoint (built).** The callback is accepted at the
   registered URL and at that URL plus `/pix`. Besides `{"pix":[…]}` it takes a
   bare top-level array (Inter, PagBank), a payload carried as a JSON string
   inside an outer envelope (C6), a flat Pix object, the field spellings
   `endToendId`, `e2edId` and `txId`, refunds as an object instead of a list,
   and a payer block when present (Inter, Bradesco, Santander, Efí, Cielo). A
   sent Pix in Efí's envelope is stored as outgoing only when settled. Amounts
   must have exactly two decimals and timestamps an explicit offset; anything
   else is refused per item, which keeps PagBank's ambiguous amounts and
   zoneless times out until they are checked against a real callback. Inter's
   separate callback for sent Pix is not handled; it belongs to step 5.
3. **A polling backstop for received Pix (built).** The specification
   guarantees no delivery and several banks notify only Pix tied to a `txid`
   (Sicoob, Sicredi, C6). `server/scripts/poll-pix.ts` lists received Pix with
   the holder's own credentials and delivers each page to the webhook. Cielo's
   list also returns the payer's name, document and bank. It is tested against
   the specification and a local stand-in; no bank sandbox could be reached
   without a contract, so it has not run against a real bank.
4. **Puller scripts for institutions that list both directions with the id.**
   In order of confidence: Efí (self-service, individuals included), Asaas
   (individuals included), Inter (company; id and full counterparty), BTG
   Empresas (company; paid plan), Woovi, then Itaú's reconciliation API, Banco do
   Brasil's statement field and C6's statement once each is confirmed against a
   live account. Celcoin and Dock expose the same to the brands they serve, not
   to end customers.
5. **Translators for providers with their own webhook format:** Mercado Pago,
   PicPay, PagBank, Asaas, Woovi, iugu, BTG. Each maps one envelope and one
   signature scheme onto the canonical ingest item.
6. **An aggregator connector for detection.** It makes every Open Finance
   institution appear as unconfirmed entries, which receipts then confirm. It
   needs an aggregator contract; DREX does not obtain consent itself.
7. **Data fix (done):** the short name "Banrisul" was on Banrisul Pagamentos
   (92934215) instead of the bank (92702067); BV's retail entity and Cielo had
   none.

What no amount of work reaches: sent Pix from a personal account at a bank with
no API, other than through its receipt; and any id at NG.CASH, iFood Pago,
Binance or dLocal beyond what the counterparty's bank prints.

## Findings that contradict each other

- **Inter's callback path.** Inter's specification says callbacks go to the
  registered URL plus `/pix`; a third-party implementer reports they arrive at
  the registered URL itself, as a bare array. Accept both.
- **C6's callback shape.** Two C6 documents show different envelopes.
- **Sicoob's webhook authentication.** One page offers an IP allowlist or mutual
  TLS on request; another says callbacks use mutual TLS.
- **Meu Pluggy and Pix.** The aggregator survey lists it as the free self-service
  path; Pluggy's FAQ, quoted in the CloudWalk card, says Pix data is still
  missing from it.
- **Card summaries are not uniform.** Some cards mark sent Pix or a statement as
  available when the only route is Open Finance through a licensed initiator. The
  matrix above was normalized by hand from the cards' text; where they differ,
  the matrix is the intended reading.

## How this was produced, and its limits

One research lane per institution, each told to use primary sources, cite a URL
per claim and write `unknown` rather than recall. Several developer portals were
down, behind a login or refused the host (Caixa, Banco do Nordeste, Banco do
Brasil's support site, Itaú's reconciliation docs, Safra's manual, XP, BTG's
merchant docs). The web search tool was rate-limited for much of the run, so
later lanes worked from direct page fetches. Nothing here was tested against a
live bank account. Dock's card is not included: its field-level detail came from
API specifications that sit behind Dock's developer login.
