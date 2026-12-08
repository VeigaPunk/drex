# CloudWalk / InfinitePay — DREX compatibility reconnaissance

Date: 2026-12-07. Scope: the Brazilian payment institution behind **InfinitePay**.
Repository read-only; this note only extends the existing research in
`docs/CONNECTORS.md` §2–§6, `docs/research/open-finance-accounts-api.md`,
`docs/research/receipt-layouts.md` and `docs/research/aggregators.md`.

Evidence grades used below:

- **official doc** — institution/BCB/Open Finance page or file.
- **official artifact** — the institution's own APK (2.338.1, obtained from the APKMirror page;
  the binary is CloudWalk's signed app) or the public receipt web app; strings/JS are quoted by
  name so they can be re-checked.
- **OCR of official help-center GIF** — a frame of InfinitePay's own help-center animation; the
  image is published by the institution, but OCR can misread a character.

The key negative finding: **InfinitePay publishes no Banco Central API Pix** (no `/pix` endpoints,
no OAuth/mTLS, no `PUT /webhook/{chave}`, no `GET /pix`, no sandbox). Its only public Pix-related
developer surface is **Checkout Integrado**, a payment-link API. Its webhook notifies `paid`/`settled`
events but carries **no `endToEndId`**, and it is not the BCB callback. Open Finance is the only
automated account-data path, and the Open Finance Accounts API carries no `endToEndId` either.
DREX therefore needs the owner's **app receipt** (which prints `EEID`) to turn CloudWalk rows into
confirmed, e2e-keyed history entries.

---

## 1. Identity

| Item | Value | Source |
|---|---|---|
| Legal name (BCB) | **CLOUDWALK INSTITUIÇÃO DE PAGAMENTO E SERVICOS S.A.** | [BCB `pessoasJuridicas` JSON, CNPJ 18189547](https://www3.bcb.gov.br/informes/rest/pessoasJuridicas?cnpj=18189547) |
| Short name / brand | **CLOUDWALK IP S.A.** / **InfinitePay** | [BCB STR CSV](https://www.bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.csv) (`18189547,CLOUDWALK IP S.A.,542,...`); [Pix participants CSV 2026-12-07](https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv) (`390;CLOUDWALK IP S.A.;18189547;...`) |
| CNPJ | **18.189.547/0001-42** | [BCB `pessoasJuridicas` JSON](https://www3.bcb.gov.br/informes/rest/pessoasJuridicas?cnpj=18189547); [SPI participants PDF 2026-12-07](https://www.bcb.gov.br/content/estabilidadefinanceira/spi-pdf/participantes-spi-20261207.pdf) |
| ISPB | **18189547** | [BCB Pix participants CSV](https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv); `server/data/participants.json` in this repo |
| Bank/COMPE code | **542** | [BCB STR CSV](https://www.bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.csv); [BCB `pessoasJuridicas`](https://www3.bcb.gov.br/informes/rest/pessoasJuridicas?cnpj=18189547) (`codigoCompensacao: 542`) |
| Institution type | **Instituição de Pagamento**; Sociedade Anônima de Capital Fechado; “Autorizada em Atividade” | [BCB `pessoasJuridicas` JSON](https://www3.bcb.gov.br/informes/rest/pessoasJuridicas?cnpj=18189547) |
| Address | R. Eugênio de Medeiros 303, conj. 1501C, Pinheiros, São Paulo/SP, CEP 05425-000 | [BCB `pessoasJuridicas` JSON](https://www3.bcb.gov.br/informes/rest/pessoasJuridicas?cnpj=18189547); [Terms of Use](https://www.infinitepay.io/legal/termos-de-uso) |
| Pix participation | **Direta**, **Facultativa**, **Provedor de Conta Transacional**, “Iniciação de Transação de Pagamento: Sim”, FSS “Não” | [BCB Pix participants CSV 2026-12-07](https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv) |
| Pix/SPI start | STR entry 19/07/2023; SPI entry 24/08/2023 | [BCB STR CSV](https://www.bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.csv); [SPI participants PDF](https://www.bcb.gov.br/content/estabilidadefinanceira/spi-pdf/participantes-spi-20261207.pdf) |

**Brand and group.** InfinitePay is CloudWalk's Brazilian consumer/SMB brand; CloudWalk Inc. is the
group (`https://www.cloudwalk.io/`). InfinitePay's own help center says “A Cloudwalk (CNPJ nº
18.189.547/0001-42) é a empresa responsável pela InfinitePay no Brasil” and describes the product as
a digital account + maquininha + Tap to Pay + card + loans + payment link + online store
([help article 3406787](https://ajuda.infinitepay.io/pt-BR/articles/3406787-quem-e-a-empresa-por-tras-da-infinitepay)).

**Name divergence (important for matching).** The current BCB record is **S.A.**, but two
institution-controlled documents still say **LTDA.**:

- Terms of Use: “CLOUDWALK INSTITUIÇÃO DE PAGAMENTO E SERVIÇOS LTDA.”, CNPJ
  18.189.547/0001-42 ([terms](https://www.infinitepay.io/legal/termos-de-uso)).
- Open Finance directory: `CLOUDWALK INSTITUICAO DE PAGAMENTO E SERVICOS LTDA`
  ([directory JSON](https://data.directory.openbankingbrasil.org.br/participants)).
- The Open Finance TLS certificate at `qrcode.openfinance.banking.infinitepay.io` also carries
  `O=CLOUDWALK INSTITUICAO DE PAGAMENTO E SERVICOS LTDA` (observed in the certificate chain;
  see §6).

Use the BCB name/ISPB as the canonical key, and map these aliases:
`CLOUDWALK IP S.A.`, `CLOUDWALK INSTITUIÇÃO DE PAGAMENTO E SERVICOS S.A.`,
`CLOUDWALK INSTITUIÇÃO DE PAGAMENTO E SERVIÇOS LTDA.`, `CLOUDWALK INSTITUICAO DE PAGAMENTO E SERVICOS LTDA`, `InfinitePay`, ISPB `18189547`, COMPE `542`.

**Segments.** Both personal and company accounts exist:

- **Personal (CPF):** “Com uma conta CPF, você recebe pagamentos presenciais e online pelo App
  InfinitePay, sem precisar de CNPJ nem de MEI”; the CPF account can use InfiniteTap, Link de
  Pagamento, Gestão de Cobrança, Planos e Recorrências, Loja Online, **Checkout Integrado**, Pix,
  etc. Only the Maquininha Smart and Pix Automático require CNPJ
  ([help article 3406705](https://ajuda.infinitepay.io/pt-BR/articles/3406705-pessoa-fisica-pode-vender-com-a-infinitepay)).
- **Company (CNPJ/MEI):** “contas CNPJ, incluindo as de MEI, seguem a mesma tabela das contas CPF”;
  the CNPJ account can be created inside the same app and multiple CNPJs are allowed
  ([help article 9680790](https://ajuda.infinitepay.io/pt-BR/articles/9680790-quais-sao-as-taxas-da-infinitepay-para-cnpj);
  [help article 3406705](https://ajuda.infinitepay.io/pt-BR/articles/3406705-pessoa-fisica-pode-vender-com-a-infinitepay)).
- The account is a **prepaid payment account**, not a bank account: “A conta de pagamento é da
  modalidade pré-paga” ([terms §3.2.1](https://www.infinitepay.io/legal/termos-de-uso)); it does
  not accept INSS/FGTS/benefits, is not a salary account or savings account
  ([Conta Inteligente article](https://ajuda.infinitepay.io/pt-BR/articles/6843254-o-que-e-a-conta-inteligente-da-infinitepay)).

There is only one CloudWalk entity in the active Pix list and in `server/data/participants.json`
(`18189547`). No second CloudWalk ISPB was found.

---

## 2. Banco Central API Pix (receiving side)

### 2.1 Is it offered?

**No public BCB API Pix is documented.** InfinitePay's developer page lists exactly two
integrations:

1. **InfiniteTap** — in-person Tap to Pay on the merchant's phone (debit/credit).
2. **Checkout Integrado** — hosted payment links with Pix or credit card.

([developer page](https://www.infinitepay.io/desenvolvedores): “A InfinitePay oferece duas
integrações: InfiniteTap ... e Checkout Integrado ...”)

There is no public `/pix` API reference, no `/cob`/`/cobv` endpoints, no OAuth2 client-credentials
over mTLS, no `PUT /webhook/{chave}`, no `GET /pix`, and no sandbox. The help-center search for
“API Pix” returns only app articles (scheduling Pix, limits, keys, Pix Automático), not an API
product (searched `https://ajuda.infinitepay.io/pt-BR/?q=API%20Pix`; results: 10041109, 6791825,
10572395, 6904935, 9534251, 6085592, 16986492, 18668385, 10538042, 9376612 — all app UI).

What does exist is **Checkout Integrado**, which can receive a Pix payment on a hosted page but is
not the BCB API Pix. The documentation is explicit about the limits:

- The API only creates payment links and checks their status: “A API tem apenas criação de links e
  consulta de status” ([checkout doc FAQ](https://www.infinitepay.io/checkout-documentacao)).
- It does **not** return the Pix copy-and-paste code or QR Code: “Não existe API que devolva o
  código Pix ou QR Code, nem checkout transparente, SDK ou tokenização de cartão”
  ([same FAQ](https://www.infinitepay.io/checkout-documentacao)).
- There is no API to list links by `order_nsu`: “A API não tem consulta de link pelo order_nsu”
  ([same FAQ](https://www.infinitepay.io/checkout-documentacao)).
- There is no sandbox: “Existe ambiente de testes (sandbox)? Não. O botão Testar API da
  documentação cria um link real na sua conta” ([same FAQ](https://www.infinitepay.io/checkout-documentacao)).

**Who can use Checkout Integrado.** A “conta de lojista InfinitePay” plus the “Habilitar checkout
integrado” toggle; no prior approval or ticket (“Não precisa pedir liberação nem abrir chamado.
Assim que você liga a opção, ela já vale”) ([checkout doc FAQ](https://www.infinitepay.io/checkout-documentacao)).
CPF seller accounts can use Checkout Integrado (it is listed among the CPF-account solutions in
[help article 3406705](https://ajuda.infinitepay.io/pt-BR/articles/3406705-pessoa-fisica-pode-vender-com-a-infinitepay));
CNPJ/MEI accounts can too. This is **not** API Pix and is not open to a pure personal account that
has not become a seller.

### 2.2 Checkout Integrado — exact surface

| Item | Detail | Source |
|---|---|---|
| Create link | `POST https://api.checkout.infinitepay.io/links` | [checkout doc](https://www.infinitepay.io/checkout-documentacao) |
| Check payment | `POST https://api.checkout.infinitepay.io/payment_check` | same |
| Auth | `X-Api-Key: inchk_...` header. Optional for link creation; required for `options`. The key is created in Dashboard → Checkout settings, starts with `inchk_`, is shown once, max 5 active keys. | same |
| Link body | `handle` (InfiniteTag), `items[]` (`quantity`, `price` in centavos, `description`), optional `order_nsu`, `redirect_url`, `webhook_url`, `customer`, `address`, `options` (`assured_installments`, `require_delivery_address`, `single_payment`, `valid_until`, `payment_methods_enabled`, `discounts`) | same |
| Response | `url` of the hosted checkout. After payment, the redirect carries `receipt_url`, `order_nsu`, `slug`, `capture_method` (`credit_card` or `pix`), `transaction_nsu` | same |
| Payment check body | `handle`, `order_nsu`, `transaction_nsu`, `slug`; response `success`, `paid`, `amount`, `paid_amount`, `installments`, `capture_method` | same |
| Minimum | R$ 1.00; `price` in centavos | same |
| Sandbox | none; “Testar API” creates a real link | same |

`transaction_nsu` is documented as “ID único da transação” and shown in examples as a UUID, not a
32-character Pix e2e. `order_nsu` is the merchant's order id. Neither is documented as the
`endToEndId`.

### 2.3 Webhook (proprietary, not the BCB callback)

- **Registration:** per link, in the link creation body: either `webhook_url` (simple string, fires
  on `paid`) or `webhook: {url, events}` with `events` from `created`, `paid`, `settled`,
  `canceled`, `refunded`, `payment_failed`. There is no portal/API registration per Pix key and no
  `PUT /webhook/{chave}` ([checkout doc](https://www.infinitepay.io/checkout-documentacao)).
- **Transport/path:** the event is POSTed to the merchant's `webhook_url` as-is; there is no
  `/pix` path suffix and no batch envelope.
- **Authentication:** **none documented.** The doc says “O webhook não tem assinatura. Pra ter
  certeza de um pagamento, confirme cada aviso no /payment_check” ([checkout doc FAQ](https://www.infinitepay.io/checkout-documentacao)).
  No mTLS, IP allowlist, header token or HMAC is documented, and no CA/chain is published because
  there is no mTLS callback. Treat the URL as a capability URL and verify the event with
  `POST /payment_check`.
- **Retry:** any status outside 2xx is a failure and “a entrega é tentada novamente”; respond
  quickly (preferably < 1 s), 200 for success, 400 for error. The retry count/schedule/backoff is
  not documented ([checkout doc](https://www.infinitepay.io/checkout-documentacao)).
- **Payload (documented example):**

```json
{
  "invoice_slug": "abc123",
  "amount": 1000,
  "paid_amount": 1010,
  "installments": 1,
  "capture_method": "credit_card",
  "transaction_nsu": "UUID",
  "order_nsu": "UUID-do-pedido",
  "receipt_url": "https://comprovante.com/123",
  "items": []
}
```

There is **no `pix[]` array**, no `endToEndId`, no `txid`, no `chave`, no `infoPagador`, no
`devolucoes`, and no `horario` of the Pix itself. The event time is not in the documented body; the
`receipt_url` is the only pointer to the transaction's rendered receipt
([checkout doc](https://www.infinitepay.io/checkout-documentacao)).

### 2.4 Deviations from the BCB callback

The standard callback is `POST {webhookUrl}/pix` with
`{"pix":[{endToEndId, valor, horario, txid?, chave?, infoPagador?, devolucoes?}]}`, registered with
`PUT /webhook/{chave}` and authenticated by mutual TLS (no OAuth token) — see
`docs/CONNECTORS.md` §4 of the repository and the
[API Pix 2.10.0 OAS](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml). Checkout Integrado
deviates in every dimension:

| Dimension | BCB API Pix | InfinitePay Checkout Integrado |
|---|---|---|
| Discovery | `/pix`, `/cob`, `/cobv` | `/links`, `/payment_check` only |
| Envelope | `{"pix":[...]}` | flat event object (`invoice_slug`, `amount`, `paid_amount`, `installments`, `capture_method`, `transaction_nsu`, `order_nsu`, `receipt_url`, `items`) |
| Id | `endToEndId` (32 chars) | `transaction_nsu` (UUID-shaped) / `order_nsu`; no e2e |
| Payment fields | `valor`, `horario`, `txid`, `chave`, `infoPagador`, `devolucoes` | `amount`/`paid_amount` cents, `capture_method`, `installments`; no `horario`, `txid`, `chave`, `devolucoes` |
| Path | `{webhookUrl}/pix` | merchant URL as provided |
| Registration | `PUT /webhook/{chave}` | per-link `webhook_url` / `webhook` object |
| Auth | mTLS (client certificate) | no signature, no mTLS, no token documented; verify with `/payment_check` |
| Retry | not specified by BCB | non-2xx retried; schedule undocumented |
| Batch | may batch several Pix | one event per call (not documented as batched) |

**Received list.** No. There is no public `GET /pix`, no “list received Pix” endpoint, no list of
sales, and no list of links. The only lookup is `POST /payment_check` with `handle`, `order_nsu`,
`transaction_nsu` and `slug` — i.e. an id you already hold from the redirect or webhook
([checkout doc](https://www.infinitepay.io/checkout-documentacao)). Because there is no `GET /pix`,
there is no maximum window or retention to state; the standard's `inicio`/`fim` window and PSP
retention do not apply to InfinitePay's public surface.

**Sandbox.** No. The checkout “Testar API” creates a real link; validate with a real R$ 1.00
purchase ([checkout doc FAQ](https://www.infinitepay.io/checkout-documentacao)).

**Scopes/certificates.** None. There is no OAuth scope, no client certificate, no ICP-Brasil
requirement for Checkout Integrado; the only credential is the `X-Api-Key` (`inchk_...`).

**Answer for DREX:** do not implement an API Pix connector for CloudWalk. There is no BCB callback
to accept, no `GET /pix` poller, and no scope/certificate to request. The only receiving API is
Checkout Integrado, and its webhook cannot key an entry by `endToEndId`.

---

## 3. Pix sent by the account holder

**No public API.** InfinitePay's public developer surfaces are Checkout Integrado (receives money) and
InfiniteTap (card Tap to Pay); neither sends a Pix from the account holder's balance
([developer page](https://www.infinitepay.io/desenvolvedores)). The app's Pix send flow is UI-only:

1. Open App InfinitePay → saldo/Área Pix → **Enviar**.
2. Enter the Pix key, amount, confirm the receiver, **Transferir agora**.

([help article 6085608](https://ajuda.infinitepay.io/pt-BR/articles/6085608-como-fazer-um-pix-usando-o-app-infinitepay))

- **Webhook:** none for outgoing Pix. There is no “Pix sent” event in the Checkout webhook; the
  checkout events are about a payment link, not an account-holder transfer.
- **List/history:** no API. The app shows history and the statement export (§4), but there is no
  endpoint to list historical outgoing Pix and no endpoint to look one up by an id you hold.
- **E2E on the outgoing receipt:** yes, visually. The app's receipt screen prints the Pix
  `EEID` (see §5), so a user-shared receipt is the only e2e-bearing artifact for a sent Pix.
- **Who can send:** both personal (CPF) and company (CNPJ/MEI) accounts can send Pix in the app
  ([help article 3406705](https://ajuda.infinitepay.io/pt-BR/articles/3406705-pessoa-fisica-pode-vender-com-a-infinitepay);
  [Conta Inteligente](https://ajuda.infinitepay.io/pt-BR/articles/6843254-o-que-e-a-conta-inteligente-da-infinitepay)).
  Pix Automático (recurring receiving) is CNPJ-only.

**Answer for DREX:** sent Pix can only enter through a receipt (the app's `EEID`), not through an
API. There is no status webhook and no `GET /pix`-style lookup.

---

## 4. Statement (extrato)

**No public statement API.** The developer page lists no statement API
([developer page](https://www.infinitepay.io/desenvolvedores)); the account holder can export a
statement from the app:

1. Open App InfinitePay → tap the available balance.
2. **Filtros** to choose what is shown.
3. Download icon → **Alterar** to choose the period.
4. Choose **PDF, CSV, OFX and/or XLS**.
5. The report is sent to the registered e-mail; processing can take a few minutes.

([help article 8092260](https://ajuda.infinitepay.io/pt-BR/articles/8092260-como-gerar-um-extrato-de-movimentacoes))

- **Formats:** PDF, CSV, OFX, XLS; delivered by e-mail, not by an API.
- **History depth:** the Terms say the statement of credit/debit operations is available “por prazo
  indeterminado” while the registration is active
  ([terms §3.3.3](https://www.infinitepay.io/legal/termos-de-uso)). The app's period filters include
  last year/six months/three months/month/week/custom, but the maximum export window and whether
  the export is capped are not documented; treat the Terms as the retention statement and the UI
  filters as a convenience (`statement_period_filter_last_year` etc. are app strings).
- **Does each Pix row carry the e2e?** **Unknown.** No public sample of the CSV/OFX/XLS was found,
  and the article does not list columns. The app binary contains internal endpoints
  `/api/statements` and `/api/statements/{id}/receipt-url` plus `statement_pdf`,
  `statement_report_failed`, `statement_period_filter_*` (APK 2.338.1, `libapp.so` strings;
  [APKMirror page](https://www.apkmirror.com/apk/cloudwalk/infinitepay-tap-conta-cartao/infinitepay-tap-conta-cartao-2-338-1-release/)), which
  suggests each statement item can produce a receipt URL. That is an internal app API, not a public
  integration surface; do not scrape it.
- **Counterparty fields:** unknown for the export. The receipt screen does show counterparty name,
  masked CPF/CNPJ and bank name (§5), so the receipt is the reliable counterparty source.
- **Who can use it:** CPF and CNPJ/MEI account holders (the export is part of the account app; the
  Conta Inteligente article applies to the account generally).

**Answer for DREX:** there is no public statement API. A CSV/OFX/XLS export is a possible bulk fallback if
a real sample shows an e2e column; until then, only the per-Pix receipt is confirmed to carry the
id. If the export has no e2e, it can still be used for reconciliation, but not for confirmed
history entries.

---

## 5. Receipts

InfinitePay has **two different receipt surfaces**:

1. **App receipt** — the screen shown after a Pix/transfer, with share/download/copy actions.
2. **Public web receipt** — `https://recibo.infinitepay.io/<id>` (Next.js app, title
   “Comprovante | InfinitePay”), used by checkout/`receipt_url` links.

### 5.1 App receipt (real published sample)

InfinitePay's own help-center animation for “Como fazer um Pix usando o App InfinitePay?” contains
a receipt frame (frame 135 of the GIF attached to
[help article 6085608](https://ajuda.infinitepay.io/pt-BR/articles/6085608-como-fazer-um-pix-usando-o-app-infinitepay)).
OCR of the frame reads:

```
Comprovante
12 Jun 2021 - 18:40:00
42,00
Meio de pagamento: Pix   (OCR; the separator is the Pix icon)
Destino
  Nome: Claudio Passos
  CPF: **123.345**
  Banco: CloudWalk instituição de pagamento
  Chave Pix: 102jua7gs615a7sghjknbxgajo753179
Origem
  Nome: Claudia Walker
  CPF: *123.345**
  Banco: CloudWalk instituição de pagamento

ID da transação
EEID E1818954720220629100800804786269
```

The exact bottom crop (upscaled) reads:

- section title: **`ID da transação`**
- row label: **`EEID`**
- value: **`E1818954720220629100800804786269`** — 32 chars:
  `E` + `18189547` (CloudWalk ISPB) + `202206291008` (UTC timestamp) + `00804786269` (11 free
  chars). This is the Pix `endToEndId` shape.

So the **e2e label is `EEID`**, under the section heading `ID da transação`. This is a distinctive
deviation from the common bank label `ID da transação:` (used by Nubank/Itaú/Inter/etc. in
`docs/research/receipt-layouts.md`). A parser that only looks for `ID da transação:` followed by a
value on the same/next line will miss InfinitePay; it must accept the `EEID` row label.

The sample is a help-center demo (the displayed date `12 Jun 2021` does not match the e2e timestamp
`2022-06-29 10:08`), so treat it as a layout sample, not a real transaction. It is still an
institution-published layout.

**App strings confirming the receipt model** (APK 2.338.1, `libapp.so`; APK page
[APKMirror / CloudWalk InfinitePay 2.338.1](https://www.apkmirror.com/apk/cloudwalk/infinitepay-tap-conta-cartao/infinitepay-tap-conta-cartao-2-338-1-release/)):

- `receipt_label_eeid`, `EEID`, `end_to_end_id`
- `receipt_id_label`, `receipt_identifiers_label`, `receipt_label_identifiers_label`
- `receipt_pix_key`, `receipt_pix_payment_type`, `receipt_pix_change_type`,
  `receipt_pix_fee_type`, `receipt_pix_withdrawal_type`
- `receipt_share`, `receipt_share_button`, `receipt_modal_share`, `receipt_modal_download`,
  `receipt_modal_not_shareable_title/description`
- `receipt_image_download_loading`, `statement_receipt_share_download_image`,
  `statement_receipt_share_copy_link`
- `Compartilhar comprovante`, `Baixar comprovante`, `Copiar comprovante`
- `application/pdf`, `image/png`, `recibo.pdf`
- `pix_receipt_background_01.webp` … `pix_receipt_company_name`, `pix_receipt_permalink_share`

The app strings establish that the receipt can be shared, downloaded, copied and rendered with a
Pix-specific background; they do **not** prove that the shared PDF has a text layer. The confirmed
share artifacts are **image** and **text/link**; a PDF named `recibo.pdf` with MIME
`application/pdf` exists in the app, but the Pix-receipt PDF flow and its text layer were not
verified. DREX should assume image/OCR first, and test a real PDF if the owner can produce one.

### 5.2 Public web receipt

- URL: `https://recibo.infinitepay.io/<id>`; title `Comprovante | InfinitePay`; meta description
  “Confira o comprovante da transação”.
- Invalid id: “Opa, esse comprovante não foi encontrado” (HTML page).
- Download route: the web app fetches `/receipt/{lang?}{id}/download`; an unknown id returns
  `404` JSON `{"error":"Receipt not available for download"}`. A valid id was not available, so the
  downloaded file type/text layer is unverified.
- Share actions in the web app: native share, copy link, WhatsApp, e-mail (event names
  `SHARE_NATIVE`, `SHARE_COPY_LINK`, `SHARE_WHATSAPP`, `SHARE_EMAIL`).
- Receipt template labels (JS chunk
  [`1gprkm5n2gqct.js`](https://recibo.infinitepay.io/_next/static/chunks/1gprkm5n2gqct.js)):
  - label dictionary: `id: {br:"ID da transação", en:"Transaction ID"}`.
  - `pix` and `pix_transfer` templates render Origin (payer: `card_holder_name`,
    `card_holder_document`, `card_holder_bank_name`), Destination (`merchant_name`,
    `merchant_document`, `merchant_locale`), then a section `ID da transação` with a single row
    **`NSU`** from the `nsu` field.
  - The web template contains **no `EEID` label** and no `endToEndId` field name. Whether the
    `NSU` row holds the e2e for a Pix sale is **unverified**; it may be an internal NSU.
  - `pix` template (A) and `pix_transfer` template (N) both end with the NSU row; the card
    templates add `AUT`/`AID`/`ARQC`, which are not Pix ids.

So the two surfaces disagree: the **app** prints `EEID` with a 32-char value; the **web** receipt
prints `ID da transação` + `NSU`. DREX must handle both and validate by shape, not by label alone.

### 5.3 Share formats, e-mail, sample

| Question | Finding | Source |
|---|---|---|
| Share formats | **Image** and **text/link** confirmed. PDF exists as `recibo.pdf`/`application/pdf` in the app, but the Pix-receipt PDF flow and text layer are unverified. | APK strings; web receipt share events; help-center GIF |
| E2E label | **`EEID`** (app), under the `ID da transação` section. Web receipt: `ID da transação` + `NSU` (value not verified as e2e). | OCR of help-center GIF frame 135; web receipt JS chunk |
| E-mails receipts | **Yes, for Checkout Integrado sales**: the checkout FAQ says the receipt e-mail cannot be disabled (“Posso desativar o e-mail de comprovante ...? Não.”). The statement export is also e-mailed. An e-mailed **Pix transfer** receipt is not documented. | [checkout doc FAQ](https://www.infinitepay.io/checkout-documentacao); [statement article](https://ajuda.infinitepay.io/pt-BR/articles/8092260-como-gerar-um-extrato-de-movimentacoes) |
| Real sample published | **Yes** — the help-center GIF shows the full app receipt layout with `EEID` and a 32-char value. No PDF/SVG sample or press kit receipt was found. | [help article 6085608](https://ajuda.infinitepay.io/pt-BR/articles/6085608-como-fazer-um-pix-usando-o-app-infinitepay) |

### 5.4 Extension for `docs/research/receipt-layouts.md`

The existing table covers 14 banks and does not include InfinitePay. Add a row (or two, because the
app and web receipts differ):

| Bank | Id label | Id wrapped? | Date / time | Amount | Mask | Text reaches DREX | Grade, source |
|---|---|---|---|---|---|---|---|
| InfinitePay (app Pix receipt) | `EEID` under section `ID da transação` | single line, 32 chars | `12 Jun 2021 - 18:40:00` (sample) | `42,00` | `**123.345**` / `*123.345**` | image/OCR (app screen); PDF text layer unverified | OCR of official help-center GIF, [6085608](https://ajuda.infinitepay.io/pt-BR/articles/6085608-como-fazer-um-pix-usando-o-app-infinitepay) |
| InfinitePay (web receipt) | section `ID da transação`, row `NSU` | single line | not extracted (HTML template) | `amount` field | `card_holder_document` / `merchant_document` | HTML; download route unverified | official artifact, [recibo JS](https://recibo.infinitepay.io/_next/static/chunks/1gprkm5n2gqct.js) |

Parsing traps:

- The token `EEID` is a label, not the id. The id is the next 32-char `E…`/`D…` token.
- The app receipt prints **both** payer (Origem) and receiver (Destino) with name, masked
  CPF/CNPJ and bank name; the bank name is “CloudWalk instituição de pagamento” on both sides in
  the sample.
- The web receipt may print `NSU` instead of `EEID`; validate the value by the e2e shape.
- Do not confuse `AUT`, `AID`, `ARQC` (card templates) with the Pix id.
- The sample's CPF masks use `*` (not `•`); the contract's wildcard rule already covers them.

---

## 6. Open Finance

### 6.1 Directory entry

CloudWalk is an **Active** participant in the Open Finance Brasil directory:

- `OrganisationName`: `CLOUDWALK INSTITUICAO DE PAGAMENTO E SERVICOS LTDA`
- `RegistrationNumber`: `18189547000142`
- `OrganisationId`: `fae29bd3-fac3-4f34-b2e1-139ba63f9440`
- `CreatedOn`: `2023-02-13`
- `Status`: `Active`
- Legal-entity claim: `Open Banking` / `Banco Central do Brasil`, `Active`.

([directory JSON](https://data.directory.openbankingbrasil.org.br/participants))

**Regulatory roles** (all `Active`):

| Role | Meaning | CloudWalk |
|---|---|---|
| `CONTA` | institution holding demand-deposit/savings/prepaid payment accounts | Active, `RegistrationId: 18189547-OBB-CONTA` |
| `DADOS` | data transmitter and/or receiver | Active, `RegistrationId: 18189547-OBB-DADOS` |
| `PAGTO` | payment transaction initiator (ITP) | Active |

Role definitions: [Open Finance “Papéis regulatórios”](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/941818157/Pap%C3%A9is+regulat%C3%B3rios).

**Flags:** `Obrigatório no arranjo Pix`, `Homologada no Pix Tester`,
`Habilitada para Iniciação de Pagamento`, `Em processo de onboarding de ITP`,
`Indíce de disponibilidade do Pix: C`. The ITP flag is a caution: CloudWalk is enabled for payment
initiation but is still described as “Em processo de onboarding de ITP”.

### 6.2 API families and endpoints

One authorisation server, `InfinitePay` (logo `https://auth.infinitepay.io/images/logo.svg`), API
base `https://qrcode.openfinance.banking.infinitepay.io/open-banking`.

The **accounts** family is `v2.5.1`, `Status: Active`, `FamilyComplete: false`, self-certified
2026-07-27 to 2027-07-27. The directory advertises:

- `GET /accounts/v2/accounts`
- `GET /accounts/v2/accounts/{accountId}`
- `GET /accounts/v2/accounts/{accountId}/balances`
- `GET /accounts/v2/accounts/{accountId}/transactions`
- `GET /accounts/v2/accounts/{accountId}/transactions-current`
- `GET /accounts/v2/accounts/{accountId}/overdraft-limits`

([directory JSON](https://data.directory.openbankingbrasil.org.br/participants))

The certification URI references
`18189547_infinitepay-lina-opfi-custumerbusiness_accounts_v2_08-01-2024.json` — the submission name
suggests the business-account certification path and names **Lina** as the Open Finance platform
provider (`lina-opfi`). The current directory version 2.5.1 is self-certified. `FamilyComplete: false` is a real caveat:
not every account-family endpoint may be present/complete; treat missing endpoints as expected. Separately, the directory's `consents` resource (`v3.3.1`) carries
`ApiMetadata.fase: "Homologacao JO"`, so its production readiness should be treated with caution
even though the resource status is `Active`.

**OIDC discovery** (`https://auth.infinitepay.io/.well-known/openid-configuration`):

- `issuer`: `https://qrcode.openfinance.banking.infinitepay.io`
- `authorization_endpoint`: `https://auth.infinitepay.io/v1/oauth2/authorization`
- `token_endpoint`: `https://qrcode.openfinance.banking.infinitepay.io/v1/oauth2/token`
- `pushed_authorization_request_endpoint`: `.../v1/oauth2/par`
- `scopes_supported`: `accounts`, `consents`, `resources`, `payments`, `recurring-payments`,
  `nrp-consents`, `credit-cards-accounts`, `customers`, `credit-portability`, `loans`,
  `bank-fixed-incomes`, `credit-fixed-incomes`, `financings`, `invoice-financings`, `funds`,
  `exchanges`, `treasure-titles`, `variable-incomes`, `unarranged-accounts-overdraft`, `openid`.
- `grant_types_supported`: `authorization_code`, `client_credentials`, `refresh_token`,
  `urn:openid:params:grant-type:ciba`.
- `tls_client_certificate_bound_access_tokens`: `true`; `code_challenge_methods_supported`: `S256`.

The accounts endpoints require **mTLS** (the server sends TLS `Request CERT`); Open Finance
Brasil uses ICP-Brasil certificates, and the server's own chain is ICP-Brasil. A plain `curl` to
`https://qrcode.openfinance.banking.infinitepay.io/open-banking/accounts/v2/accounts`
fails before HTTP: the system trust store does not include the ICP-Brasil root (“self-signed
certificate in certificate chain”).
This is the expected Open Finance Brasil FAPI/mTLS posture; DREX itself should not attempt direct
calls without an OF participant identity — use an aggregator.

### 6.3 Is it a data transmitter?

**Yes.** The directory declares `CONTA` + `DADOS` and publishes the `accounts` family with
transactions endpoints; the help center tells account holders they can send their InfinitePay data
to another institution:

- “Envie seus dados para outra instituição — Se outro banco pedir os dados da sua conta
  InfinitePay, você começa o pedido no app desse banco e confirma o compartilhamento.”
- “Pague com o saldo da InfinitePay em outro app — Em apps e lojas que aceitam pagamento via Open
  Finance, você pode escolher a InfinitePay e pagar com o saldo da sua conta.”
- “Traga saldo de outras contas — ... trazer dinheiro de outros bancos sem sair do app.”

([help article 9331378](https://ajuda.infinitepay.io/pt-BR/articles/9331378-como-funciona-o-open-finance);
[Pix via Open Finance](https://ajuda.infinitepay.io/pt-BR/articles/15425907-como-usar-o-pix-via-open-finance))

The `accounts` family is `FamilyComplete: false`, so some endpoints or data types may be missing;
the directory still advertises the transactions endpoints, which is what DREX needs. Personal
coverage is less certain than business coverage (the certification submission path names
`custumerbusiness`); Pluggy lists both Personal and Business, which is independent evidence that
its connector reaches both.

### 6.4 Aggregators with developer APIs

| Aggregator | InfinitePay listed? | What is listed | Source |
|---|---|---|---|
| **Pluggy** | **Yes** | `InfinitePay` — `Personal, Business`; Accounts, Transactions, Credit Cards, Investments, Inv. Transactions all green | [Pluggy Open Finance coverage](https://docs.pluggy.ai/docs/open-finance-institutions-coverage) |
| **Klavi** | **Yes** | institution code `542`, name `InfinitePay`, business type `BOTH` | [Klavi participant institutions](https://docs.klavi.ai/connect/participant-institutions) |
| Belvo | Not found | no `InfinitePay`/`CloudWalk` occurrence in the public “Instituições Disponíveis” pages fetched | [Belvo institutions page](https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions) — absence only, not a documented “no” |
| Celcoin | Not found | the “Quais instituições participam do Open Finance?” article points to the official Open Finance site and does not contain a per-institution list; no InfinitePay mention | [Celcoin article](https://suporte.celcoin.com.br/hc/pt-br/articles/8014476762651-Quais-institui%C3%A7%C3%B5es-participam-do-Open-Finance) |
| Openi | Only as acquirer | `InfinitePay` is listed under “Adquirentes e contas de pagamento” for **payment/acquiring reconciliation** (“Cada venda com o que caiu na conta”), not as an Open Finance bank-data connector | [Openi InfinitePay](https://openi.com.br/integracoes/infinitepay); [Openi integrations](https://openi.com.br/integracoes) |
| Lina | Indirect | Lina appears in CloudWalk's Open Finance certification submission names (`lina-opfi`); no public Lina institution list confirming InfinitePay was reachable (the Lina docs returned HTTP 429 during this survey) | directory certification URI; [Lina docs](https://lina-itp.readme.io/reference/getaccounttransactions) (HTTP 429) |

**No aggregator documents an `endToEndId` for account transactions.** Pluggy's
`paymentData.referenceNumber`, Klavi's `transactionId`, etc. are institution/aggregator ids, not the
Pix e2e; `docs/research/aggregators.md` and `docs/research/open-finance-accounts-api.md` already
establish this. DREX must treat all Open Finance rows as **unconfirmed entries** (`external_id = transactionId`) and confirm them with a receipt/webhook/canonical item.

### 6.5 History, consent and limits

Open Finance Accounts API standard (the same rules apply to InfinitePay's endpoints):

- `/transactions`: 12 months back, 12 months forward; `/transactions-current`: D-6 back, 12 months
  forward.
- Always send `fromBookingDate`/`toBookingDate`; otherwise the default is the current day.
- Consent is obtained by the aggregator in the account holder's app; DREX does not obtain consent
  and is not an Open Finance participant.
- The Accounts API has **no `endToEndId`**; the only transaction id is `transactionId`
  (`^[a-zA-Z0-9][a-zA-Z0-9-]{0,99}$`), institution-defined. Pix is identified by `type = "PIX"`,
  direction by `creditDebitType`, and only settled rows
  (`completedAuthorisedPaymentType = TRANSACAO_EFETIVADA`) should be ingested.

See `docs/CONNECTORS.md` §5 and `docs/research/open-finance-accounts-api.md` for the full mapping
and the existing contract decision (unconfirmed entries, no minted e2e).

---

## 7. Cost and friction

| Item | Published position | Source |
|---|---|---|
| Account opening | Free; no adhesion or monthly fee (“Conta grátis — Zero taxa de adesão ou mensalidade”) | [Conta Inteligente](https://ajuda.infinitepay.io/pt-BR/articles/6843254-o-que-e-a-conta-inteligente-da-infinitepay) |
| Pix receiving/sending | **0.0%** (“PIX É TAXA 0,0%”); unlimited transfers | [taxas page](https://www.infinitepay.io/taxas); [Pix article](https://ajuda.infinitepay.io/pt-BR/articles/6079488-o-que-e-e-como-funciona-o-pix-na-infinitepay) |
| Card fees | debit from 0.75%; credit from 2.69%; credit 12x from 8.99% (varies by plan/volume) | [taxas page](https://www.infinitepay.io/taxas) |
| Checkout Integrado | No separate integration fee published; standard payment fees apply; self-service toggle; no approval/ticket | [checkout doc](https://www.infinitepay.io/checkout-documentacao) |
| API key | Self-service in Dashboard; starts `inchk_`, shown once; max 5 active keys | [checkout doc](https://www.infinitepay.io/checkout-documentacao) |
| Sandbox | None; real R$ 1.00 purchase to test | [checkout doc FAQ](https://www.infinitepay.io/checkout-documentacao) |
| Manual approval / minimum contract | None for Checkout Integrado; no published minimum. No public API Pix path is offered, so no contract path. | [checkout doc FAQ](https://www.infinitepay.io/checkout-documentacao) |
| Official plugins | None (“A InfinitePay não oferece integrações nem plugins oficiais”) | [checkout doc FAQ](https://www.infinitepay.io/checkout-documentacao) |
| Open Finance via Pluggy | Data from **R$ 2,500/month** (up to 500 active connections; 15-day free trial). Personal use can use the free **MeuPluggy** proxy connector (5 connections, no SLA, no commercial guarantees), **but Pluggy's own FAQ says it lacks PIX**, so verify it returns Pix transactions before relying on the free path. | [Pluggy pricing](https://www.pluggy.ai/precos) |
| Open Finance via Klavi | Price not published; quote-only | [Klavi docs](https://docs.klavi.ai/connect/participant-institutions) (no price on page); `docs/research/aggregators.md` |
| Belvo / Openi | Belvo launch from R$ 1,500/month; Openi from R$ 279.90/month; neither confirms InfinitePay account-data coverage | [Belvo pricing](https://belvo.com/pt-br/planos-precos/) (HTTP 403 to this survey); [Openi pricing](https://openi4devs.com.br/precos); `docs/research/aggregators.md` |

**Time to production.** Checkout Integrado: immediate after enabling the toggle and creating the
API key; no sandbox, so the first “test” is a real low-value sale. Open Finance: Pluggy's 15-day
trial then a commercial contract; Klavi quote; the consent itself is in the account holder's app.
API Pix: no public path, so no production path.

**Friction summary.** The account and Pix are free, but the integration surface is thin: no public
API Pix, no public statement API, no webhook signature, no sandbox, and no documented e2e in any
API. The practical friction is not price; it is the absence of an e2e-bearing machine interface.

---

## 8. What DREX would need for this institution

### 8.1 Best available path today

| Segment | Best path today | Why |
|---|---|---|
| **Personal (CPF)** | 1) Owner-shared app receipt (`EEID`, 32 chars) → `/v1/ingest/receipt` — the only free e2e-bearing path. 2) For automation, Open Finance via the Pluggy **Dados** plan (the zero-cost MeuPluggy proxy is optional, but Pluggy's FAQ says it lacks PIX, so verify it returns Pix rows) or Klavi → `/v1/ingest/open-finance` as **unconfirmed** entries. 3) Optional statement export (PDF/CSV/OFX/XLS) for reconciliation, not for e2e unless a sample proves it. | No public API Pix and no public statement API; Open Finance is the only automated data source, and it lacks e2e. The app receipt is the only confirmed e2e carrier. |
| **Company (CNPJ/MEI)** | Same Open Finance + receipt path. Add Checkout Integrado only for online sales: receive the `paid`/`settled` webhook, verify with `/payment_check`, store `transaction_nsu`/`order_nsu`, and fetch `receipt_url` to try to obtain the receipt. Use it as a **hint/notification**, never as a confirmed e2e entry. | Checkout webhook has no e2e, no signature and no list; receipts confirm. The web receipt prints `NSU`, not `EEID`; test whether `NSU` is the e2e before trusting it. |

**Bottom line:** CloudWalk/InfinitePay is a **receipt-first** institution for DREX, with Open Finance
as an unconfirmed-row feeder. There is no public API Pix path to build.

### 8.2 Concrete work items

1. **Add a CloudWalk Open Finance profile.** Base `https://qrcode.openfinance.banking.infinitepay.io/open-banking`,
   authorisation server `https://auth.infinitepay.io` (OIDC issuer
   `https://qrcode.openfinance.banking.infinitepay.io`), accounts `v2.5.1`, scopes `accounts`,
   `consents`, `resources`. Mark `FamilyComplete=false`; handle 404/501 on missing endpoints.

2. **Implement the OF puller** for `GET /accounts/v2/accounts`,
   `/accounts/{accountId}/balances`, `/accounts/{accountId}/transactions` (12 months) and
   `/transactions-current` (D-6); always send `fromBookingDate`/`toBookingDate`; page with
   `page`/`page-size` and follow `links.next`. Post each row to `POST /v1/ingest/open-finance`.

3. **Map OF fields** (do not invent e2e):

   | Accounts API field | DREX unconfirmed field |
   |---|---|
   | `transactionId` | `external_id` (identity of the unconfirmed row) |
   | `type = PIX` | required; reject non-PIX |
   | `completedAuthorisedPaymentType = TRANSACAO_EFETIVADA` | required; reject pending/future |
   | `creditDebitType` | `in` for `CREDITO`, `out` for `DEBITO` |
   | `transactionAmount.amount` / `currency` | `amount_cents` (reject non-BRL/non-cent) |
   | `transactionDateTime` | `occurred_at` |
   | `partieCnpjCpf` | `counterparty.document` |
   | `codeISPB` | `counterparty.ispb` |
   | `transactionName` | `description` |

   There is no `endToEndId`, `txid`, Pix key or refund marker in the Accounts API; do not map
   `transactionId` to `e2e_id` unless it independently matches the 32-char e2e shape (and even then
   mark it as a lucky/private convention, not a guarantee).

4. **Add receipt label `EEID`.** The app receipt prints a section `ID da transação` and a row
   `EEID` with a 32-char value; the web receipt prints `ID da transação` + `NSU`. Extend the receipt
   parser's label map with `EEID` (case-insensitive), accept the value on the same line or the next
   line, and validate by the e2e shape `^[ED][0-9A-Z]{8}[0-9]{12}[A-Za-z0-9]{11}$`. Do not capture
   the literal `EEID` token as the id.

5. **Ingest the app receipt image/PDF.** The app's share sheet exposes “Compartilhar comprovante”,
   “Baixar comprovante” and “Copiar comprovante”; strings show `image/png`,
   `receipt_image_download_loading`, `application/pdf`, `recibo.pdf`. Assume the shared artifact is
   an image first (OCR, `ocr: true`); if a PDF is produced, try `pdftotext -layout` first and fall
   back to OCR. Scan the receipt for `EEID`, the amount, the date and the payer/receiver blocks
   (`Origem`/`Destino`, `Nome`, `CPF`/`CNPJ`, `Banco`, `Chave Pix`).

6. **Add a Checkout Integrado webhook receiver** (company accounts only, and only for online
   sales). Accept the flat JSON body, filter `capture_method == "pix"`, store `transaction_nsu` and
   `order_nsu`, verify with `POST https://api.checkout.infinitepay.io/payment_check`
   (`handle`, `order_nsu`, `transaction_nsu`, `slug`), and use `receipt_url` to fetch the receipt
   and look for `EEID`/`NSU`. Do **not** create a confirmed entry from the webhook alone; there is
   no signature, no e2e and no `horario`.

7. **Add a statement-export importer** for PDF/CSV/OFX/XLS. Treat it as a reconciliation/backfill
   source, not as a confirmed history source until a real sample shows an e2e column. If the export
   has only an internal id or FITID, post it as an unconfirmed row or keep it out of history. The
   app's internal `/api/statements` and `/api/statements/{id}/receipt-url` are not a public API; do
   not scrape them.

8. **Add identity aliases** for matching: `CLOUDWALK IP S.A.`,
   `CLOUDWALK INSTITUIÇÃO DE PAGAMENTO E SERVICOS S.A.`,
   `CLOUDWALK INSTITUIÇÃO DE PAGAMENTO E SERVIÇOS LTDA.`,
   `CLOUDWALK INSTITUICAO DE PAGAMENTO E SERVICOS LTDA`, `InfinitePay`; ISPB `18189547`, COMPE
   `542`. The BCB S.A. name is authoritative; the LTDA variants are stale institution records.

9. **Add Open Finance consent lifecycle** via Pluggy/Klavi: store consent id/expiry, refresh, and
   purge/stop on consent end. The Accounts API history is 12 months (`/transactions`) and D-6
   (`/transactions-current`); older history must come from receipts or already-ingested data.

10. **Do not build a public BCB API Pix connector for CloudWalk.** No public `/pix` poller, no
    `PUT /webhook/{chave}`, no OAuth scopes, no mTLS client certificate, no `{"pix":[...]}` handler,
    no sandbox. Document the institution as “no public API Pix; receipt + Open Finance only” in the
    bank matrix. If CloudWalk offers a private/enterprise API Pix, re-evaluate (see Unverified).

11. **Add a UX confirmation loop.** When an OF unconfirmed row or a checkout event appears, prompt
    the owner to share the corresponding app receipt; show candidate matches by amount, civil day
    and counterparty, and let the owner confirm. The app receipt's `EEID` is the only reliable e2e.

12. **Field-test with real accounts.** One CPF seller account and one CNPJ account: send and receive
    a Pix, make one Checkout Integrado Pix sale, download/share the receipt, export CSV/OFX/XLS, and
    compare the web receipt's `NSU` with the app receipt's `EEID`. This resolves the remaining
    receipt/statement unknowns.

### 8.3 What not to assume

- Do not assume `transaction_nsu`, `order_nsu` or the web receipt's `NSU` is the `endToEndId`;
  validate by the 32-char shape and confirm against the app receipt.
- Do not assume the Open Finance `transactionId` is the e2e; the standard does not require it and
  CloudWalk's directory entry does not document it.
- Do not assume the statement CSV/OFX/XLS contains the e2e; no public sample was found.
- Do not scrape the app's internal `/api/statements` or use app session credentials; the contract
  and Open Finance rules exclude credential-based access.
- Do not treat the `EEID` token as the id; it is the label. The id is the 32-char value after it.

---

## Unverified

1. **App receipt PDF text layer.** `recibo.pdf` and `application/pdf` exist in the APK, and the web
   receipt has a `/download` route, but no valid Pix receipt PDF was obtained; whether it has a
   text layer (vs. an image-only PDF) is unverified. The JSON lists only image/text as confirmed
   share formats.
2. **Web receipt `NSU` vs e2e.** The web template prints `ID da transação` → `NSU` for `pix` and
   `pix_transfer`; whether `NSU` is the Pix `endToEndId` or an internal NSU is unverified.
3. **Statement export columns.** Whether the CSV/OFX/XLS/PDF export carries `EEID`, counterparty
   name/document/ISPB and bank name is unverified; no public sample was found. The Terms only say
   the statement is available “por prazo indeterminado” while the account is active.
4. **Statement export window.** The UI has last-year/six-month/three-month filters; the maximum
   custom range and whether the e-mailed report is capped are unverified.
5. **Checkout webhook retry schedule.** Non-2xx is retried, but the count, backoff, timeout and
   whether events can batch are not documented.
6. **Checkout webhook network controls.** No signature is documented; whether an undocumented IP
   allowlist, mTLS or header token exists is unverified.
7. **Belvo / Celcoin / Openi coverage.** Belvo and Celcoin did not list InfinitePay in the public
   pages fetched; Openi lists it only as an acquirer for reconciliation. Whether any of them
   supports InfinitePay as an Open Finance account-data source is unverified (absence of evidence,
   not a documented “no”).
8. **Open Finance personal-account coverage.** The `accounts` family is `FamilyComplete=false`; the
   certification URI names `custumerbusiness`. Whether transactions for personal accounts are
   complete and which endpoint is missing are unverified.
9. **Pure personal (non-seller) Checkout Integrado.** The CPF article lists Checkout Integrado for
   CPF seller accounts; whether a purely personal account can use it without “Tornar-se lojista” is
   unverified.
10. **Private/enterprise API Pix.** No public API Pix is documented; whether CloudWalk offers one
    under a private contract (or via a partner such as Lina) is unverified. The report's “no” means
    “no public offering”.
11. **E-mailed Pix transfer receipt.** The checkout e-mail receipt is documented (cannot be
    disabled); an e-mailed receipt for a Pix sent/received in the app is not documented.
12. **App receipt `EEID` always full.** The official sample shows a full 32-char value; whether the
    app can truncate/mask it in some layouts (small screens, older versions) is unverified.
13. **Open Finance `transactionId` == e2e.** No InfinitePay documentation says its
    `transactionId` is the Pix e2e; if a real row matches the e2e pattern, validate it, but do not
    rely on it as a general convention.
14. **Receipt retention.** No numeric retention period for receipts was found; the Terms cover the
    statement, not the receipt artifact.
15. **API Pix `who`.** No public BCB API Pix exists, so the segment answer is not applicable;
    Checkout Integrado is available to both CPF and CNPJ seller accounts, but it is not API Pix.
16. **Sent-Pix e2e API field.** No sent-Pix API exists; the app receipt carries `EEID`, but no API
    field carries it. The JSON's `carries_e2e: "unknown"` is for the absent API, not for the
    receipt.
17. **MeuPluggy returns Pix.** Pluggy's own FAQ says the free MeuPluggy proxy “ainda faltam PIX”;
    whether it returns Pix transactions for DREX is unverified. The paid Dados plan is the safe
    path.
