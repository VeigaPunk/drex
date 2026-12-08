# Connectors: how Pix history gets into DREX

This is an engineering summary of research done on 2026-12-07. It is not legal advice.
Every rule, field name, price and date below links to the source the research notes give
for it; the notes themselves are in [`docs/research/`](research/README.md). Where this
document says what DREX does, the authority is [`docs/CONTRACT.md`](CONTRACT.md).
Anything the research could not confirm is collected in [Not confirmed](#10-not-confirmed).

DREX never calls a bank. It exposes ingest endpoints, each authorized by a per-account
ingest token, and something outside it (a bank or PSP, an aggregator, a script the deployer
runs, or the Android app's share sheet) pushes data in ([contract](CONTRACT.md)). A
"connector" here is one of those inbound paths:

| Connector | Endpoint | `source` stamped on entries |
|---|---|---|
| Shared receipt | `POST /v1/ingest/receipt` | `receipt`, or `receipt_ocr` for on-device OCR text |
| Banco Central API Pix webhook | `POST /v1/hooks/{ingest_token}` or `/v1/hooks/{ingest_token}/pix` | `bcb_pix_webhook` |
| Open Finance transactions | `POST /v1/ingest/open-finance` | `open_finance` |
| Canonical push from a bank's own API | `POST /v1/ingest/pix` | `api` |

## 1. The identity model

### 1.1 `endToEndId` and `rtrId`

Every Pix entry in DREX is keyed by the id the Pix arrangement already gave the
transaction: the `endToEndId` (prefix `E`) of a payment, or the `rtrId` (prefix `D`) of a
refund (devolução). Identity is `(e2e_id, account_id)`, so a transfer between two of the
owner's accounts is two entries sharing one id ([contract](CONTRACT.md)).

The 32-character anatomy is defined in the SPI message catalog (`PACS008.xlsx`,
`PACS004.xlsx` and the XSDs in
[`spi.5.13.2.zip`](https://www.bcb.gov.br/content/estabilidadefinanceira/cedsfn/Catalogos/spi.5.13.2.zip)),
not in the Manual de Padrões and not in the API Pix, whose schema only checks
`[a-zA-Z0-9]{32}` ([API Pix 2.10.0](https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml);
[analysis](research/e2e-id-anatomy.md)).

| Positions | Content | Characters |
|---|---|---|
| 1 | `E` payment, `D` refund | fixed uppercase |
| 2–9 | agent that generated the id | `[0-9A-Z]{8}` |
| 10–21 | `yyyyMMddHHmm`, UTC | digits |
| 22–32 | sequence chosen by the generator, unique within that minute | `[A-Za-z0-9]{11}` |

Rules that follow from the catalog
([`spi.5.13.2.zip`](https://www.bcb.gov.br/content/estabilidadefinanceira/cedsfn/Catalogos/spi.5.13.2.zip)):

- **Case-sensitive.** The catalog says so for the `endToEndId`. Normalizing case changes the
  free part and the identity. For `rtrId` the catalog does not say it; the research infers it
  from the pattern.
- **Who generates the `E` id.** The payer's PSP (direct or indirect SPI participant) embeds
  its own ISPB. For a Pix initiated through Open Finance, the payment initiator must
  generate it, mandatorily since 25/09/2022 ([Manual de Padrões v2.10.0 §3.2](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf);
  [Open Finance Payment Initiation 5.0.0](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_payment_initiation_-_open_finance_brasil/5.0.0.yaml)),
  and the agent segment is then the first 8 characters of the initiator's CNPJ, which can
  contain letters under the alphanumeric CNPJ. The receiver's PSP never generates it, and the
  Banco Central only validates it (error `FF08`) and uses it as the idempotency key.
- **Who generates the `D` id.** The direct or indirect participant that sends the `pacs.004`,
  which in the refund flow is the original receiver's PSP; the catalog lists no initiator
  option for `rtrId` ([Guia MED v4.2](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/versoes_futuras/Guia_MED-versao4-2.pdf)).
  Each partial refund has its own `rtrId` and carries the original `E…` id.
- **The timestamp is not the settlement time.** It is the submission time (or planned
  submission time, for a scheduled Pix), with a tolerance of ±12 hours against the SPI's
  processing time; Open Finance scheduled payments use the scheduled date at a fixed 15:00 UTC.
  DREX takes `occurred_at` from the payload, never from the id.
- **The agent segment is not the counterparty's bank and not necessarily a bank.** A Nubank
  receipt can carry `E60746948…` (Bradesco) because the payer was at Bradesco
  ([receipt-layouts](research/receipt-layouts.md)). The contract therefore never requires the
  agent to match the account's ISPB ([contract](CONTRACT.md)).
- **Pix Automático and scheduled Pix keep the same format**; a retry gets a new `E` id. The
  recurrence id `idRec` (29 characters, `RR…`/`RN…`/`CR…`/`CN…`) is a different field
  ([Manual de Padrões v2.10.0, Anexo IV](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf)).
- **`L…` ids** of the same shape exist for SPI liquidity operations and are not Pix
  ([`spi.5.13.2.zip`, NotasDeVersao.pdf](https://www.bcb.gov.br/content/estabilidadefinanceira/cedsfn/Catalogos/spi.5.13.2.zip)).

The contract's pattern, `^[ED][0-9A-Z]{8}[0-9]{12}[A-Za-z0-9]{11}$`, plus the requirement that
the 12 timestamp digits form a real date and time, follows this anatomy. `E` must be
`kind: pix`, `D` must be `kind: refund` ([contract](CONTRACT.md)).

### 1.2 What `txid` is and is not

`txid` is the receiver's reconciliation id for a charge (cobrança), carried in the `pacs.008`
as `TransactionIdentification`. It is not a per-Pix key
([Manual de Padrões v2.10.0 §2.6, §5.2, §5.3](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf)):

| Context | Length | Uniqueness |
|---|---|---|
| Static QR code (EMV 62-05) | 1–25, `[A-Za-z0-9]`; `***` means absent | none: a static QR's `txid` can repeat by design |
| Dynamic QR / API cobrança | 26–35, `[A-Za-z0-9]` | unique per receiver CPF/CNPJ and PSP |

One charge can be paid by several Pix with the same `txid`, so DREX stores `txid` as
nullable metadata and keys only on the `E`/`D` id ([analysis](research/e2e-id-anatomy.md)). On
receipts the `txid` is labelled "Identificador", which is a different field from
"ID/Transação" ([Requisitos Mínimos v7.3, pp. 9, 31](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=31)).

### 1.3 What can and cannot be verified about an id

- **There is no public lookup.** The SPI is a closed system between participants
  ([Catálogo Volume VI](https://www.bcb.gov.br/content/estabilidadefinanceira/cedsfn/Catalogos/Catalogo_de_Servicos_do_SFN_Volume_VI_Versao_513.pdf)).
  `GET /pix/{e2eid}` in the API Pix is offered by the receiver's PSP to its own client under
  OAuth2 scope `pix.read`, and the DICT is queried by Pix key, by participants
  ([API Pix 2.10.0](https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml);
  [Manual Operacional do DICT](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/X_ManualOperacionaldoDICT.pdf)).
  Third-party "E2E decoders" such as
  [AbacatePay](https://www.abacatepay.com/decodificador-endtoendid-pix) and
  [PixDetector](https://pixdetector.com.br/consultar-codigo-e2e-pix) only parse the shape.
- **What DREX can check** is the shape, the prefix/kind agreement, that the timestamp is a
  real date and time, and whether the same id was already delivered by another channel. The id
  has no check digit, so a well-formed id proves nothing about authenticity.
- **Trust therefore comes from the delivering channel.** A webhook arrives from the PSP over
  mutual TLS; an Open Finance row comes from a regulated participant; a canonical push is as
  trustworthy as the script and credentials behind it; a receipt is text the owner supplied.
  Each account has its own ingest token, so a leaked token can only write into that one account
  ([contract](CONTRACT.md)).
- **The per-bank "autenticação" is not a Pix identifier.** The minimum receipt content requires
  "Valor e ID da transação", and the ID is the `EndtoEndID` of the `pacs.008`
  ([Requisitos Mínimos v7.3, p. 16, item 13](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=16)).
  No Banco Central document defines an "autenticação" field. Banks print their own control codes
  under that and similar labels, and some offer their own validator for receipts they issued
  ([Banco do Brasil](https://comprovantes.apps.bb.com.br/validacao),
  [Sicoob](https://www.sicoob.com.br/web/sicoob/autenticidade-de-documentos)). Such a code
  cannot be looked up at another PSP or at the Banco Central, and DREX never uses it as an id.

## 2. Coverage matrix

| | Shared receipt | API Pix webhook | Open Finance transactions | Canonical push from a bank API |
|---|---|---|---|---|
| Inflows | yes | only Pix tied to a `txid` | yes | where the bank's API reports them |
| Outflows | yes | refunds; Efí also reports settled sent Pix | yes | where the bank's API reports them |
| Personal accounts | yes | rarely; see §4.5 | yes | rarely; see §6 |
| Company accounts | yes | yes, where the PSP offers API Pix | yes | yes, at the institutions in §6 |
| Carries the id | yes | yes | no: rows become unconfirmed entries | yes, at the institutions in §6 |
| Carries the counterparty | name, document (often masked), PSP | payer identity when the PSP supplies it; none on refunds | document and ISPB, no name | varies by bank |
| Automatic or manual | manual, one Pix at a time | automatic, best effort | automatic through a script the deployer runs | automatic through a script the deployer runs |
| What the owner must do | share each receipt from the bank app to the Android app, or have a script turn it into text and post it | contract API Pix at the PSP, obtain OAuth2 credentials and a client certificate, register the webhook per Pix key, run an mTLS reverse proxy | contract an aggregator, give consent at the bank, run a sync script | obtain API access (usually company accounts), write a mapper |
| Evidence | [Requisitos Mínimos p. 16](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=16) requires a receipt for both payer and receiver | [API Pix 2.10.0 L2028–L2033](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2028-L2033), [Pix schema](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8153-L8359) | [Accounts 2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml), [PRD Accounts 2.5.0](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1738965008) | [bank-apis-digital](research/bank-apis-digital.md), [bank-apis-incumbents](research/bank-apis-incumbents.md) |

The connectors complement each other. A receipt or webhook that delivers an id can confirm an
unconfirmed Open Finance row; the link then makes that row's counterparty document and ISPB,
which a webhook entry may still lack, readable next to the entry (§5.2). A later receipt for the same id
fills any field still `null`; amount, direction, time and kind are never overwritten, and a
different `occurred_at` is not a conflict, because sources report time at different precision
(a webhook to the millisecond, some receipts to the minute). Only a different amount or direction
for the same id is `rejected: conflict` ([contract](CONTRACT.md)).

Three rules apply to every connector ([contract](CONTRACT.md)):

- **Per-item results.** A batch is never failed by one bad item: a malformed item is
  `rejected: invalid_item` with a message, and its neighbours go through. Only an unusable
  envelope (not JSON, the list not an array, more than 1000 items, a body over 2 MB) is a `4xx`.
- **Ingest tokens are write-only.** A response to an ingest token never reveals stored data:
  `confirms` and `confirmed_by` are omitted, `entry` holds only what was parsed from that
  request, and `dry_run` is refused with `403`. A connector author learns `duplicate` or
  `conflict` about an id and nothing more; previews and link details need the owner token.
- **Replacing a bad entry.** History is never edited, but the owner can remove one entry with
  `DELETE /v1/pix/{e2e_id}?account_id=…` (full id and account required). That is how an entry
  written wrongly by a faulty connector or a misread receipt is replaced: remove it, then ingest
  the right one. An unconfirmed entry linked to the removed entry becomes open again.

## 3. Receipts

### 3.1 What the Banco Central requires a receipt to contain

The current user-experience manual is version 7.3 (December 2025); version 7.4 applies from
01/03/2027 ([pix-receipt-rules](research/pix-receipt-rules.md)). Its item 13 requires the PSPs of
both payer and receiver to make available a receipt containing at least
([Requisitos Mínimos v7.3, p. 16](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=16)):

- name, CPF ("mascarado ou não") or CNPJ, and PSP name of the payer;
- the same for the receiver;
- the "Descrição" field when filled;
- the amount and the transaction id, which "refere-se ao 'EndtoEndID' presente na pacs.008";
- settlement date and time to the second, Brasília time;
- the PSI's name when a payment initiator was involved.

Static and dynamic QR receipts add the "Identificador" (`txid`)
([p. 31](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=31)).
A refund receipt must show the refund's own id and the original transaction's id, plus the
original and refund dates and amounts
([p. 43, item 07](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=43)).
The manual does not mandate truncating the id. Its CPF mask example is `***.777.888-**`, and its
receipt examples print the CNPJ in full ([p. 16](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=16),
[p. 81](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=81)).
Shared PDFs and images must carry the same mandatory content
([p. 10, item 17](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=10)).
These rules bind PSPs, not DREX.

### 3.2 How 14 banks print and share the receipt

From real receipts collected in [receipt-layouts](research/receipt-layouts.md). Evidence grade:
**copied** = `pdftotext` of a real text-layer PDF; **ocr** = OCR of a real image;
**reconstructed** = assembled from fragments; **app-model** = the app's UI data model.

The server reads text only (§3.3), so what matters is how each bank's receipt becomes text. In
the "Text reaches DREX" column, **exact** means the shared file is a PDF with a text layer: the
Android app reads that layer on the device (Android 15 and later), and a script can extract it
with `pdftotext`. **OCR** means the receipt is an image, or a PDF without a text layer, so its
text is recognized on the device and the entry is stamped `receipt_ocr` (§3.4). On Android
versions before 15 the app has no text-layer reader and every PDF goes through OCR as well.

| Bank | Id label | Id wrapped? | Date / time | Amount | Mask | Text reaches DREX | Grade, source |
|---|---|---|---|---|---|---|---|
| Nubank | `ID da transação:` (footer) | single line | `09 AGO 2021 - 17:05:08` | `R$ 2,00` | `•••.123.456-••` (U+2022 bullets) | OCR (images in public samples; whether a PDF with a text layer exists is unconfirmed) | app-model, [pynubank](https://github.com/andreroggeri/pynubank/blob/master/pynubank/utils/mocked_responses/pix_receipt_screen.json) |
| Itaú | `ID da transação` | single line in the app; label and value on separate lines in Empresas and Sispag | `07/08/2026 às 08:45:39`; Sispag `27/09/2024 às 16:19:13` | `R$ 5.000,00` | `***.000.000-**`; one sample glues digits after the mask (`***.000.000-**00`) | exact (text-layer PDF) | copied, app (Sispag (third-party upload (URL withheld))), third-party upload (URL withheld) |
| Bradesco | `Número de controle` / `Número de Controle`; `Identificação` on "Confirmação de Operação" | single line | `27/01/2026 - 11:42:37` | `R$ 55,05`; `R$ 3700,00` without thousands separator | `***.000.000-**`; `*.000.000-**` | exact (text-layer PDF) | copied, app 2026 (Celular (third-party upload (URL withheld))), third-party upload (URL withheld) |
| Banco do Brasil | `ID:` (SISBB); `ID` (app), sometimes lost in OCR | same or next line depending on print width | `16/01/2026 - 12:54:48`; app `01/06/2025 às 18:51:53` | `R$4.610,20` (no space) | `***.000.000-**` | exact (text-layer PDF) | copied, SISBB (third-party upload (URL withheld)) |
| Caixa | `ID da transação:`; `ID transação:`; `ID transação` | single line | `29/09/2026 às 10:32:19` | `R$ 218,09`; `Valor Original` and `Valor Atualizado` side by side | app often `***.***.***-**` | Gerenciador: exact (text-layer PDF); app: OCR (image-only PDF) | copied, Gerenciador (app (third-party upload (URL withheld))); ocr, third-party upload (URL withheld) |
| Santander | `ID/Transação` | value on the next line | `09/07/2024 - 17:04:10` | `R$ 5,00` | CPF `***.000.000-**`; CNPJ `00.***.***/0000-0*` | exact (text-layer PDF) | copied, sample (third-party upload (URL withheld)) |
| Inter | `ID da transação` | value on the next line | `Terça, 03/06/2025`, time `19h51` | `R$ 58,00` (no label) | `***000.000-**` in OCR | OCR (image) | ocr, [dataset](https://github.com/Davidamascen07/Projeto-extractor-ocr/blob/main/extrator-comprovantes-ocr/data/processed/comprovantes_estruturados.json) |
| C6 Bank | `ID da transação` | value on the next line | `Quinta-feira, 06 de fevereiro de 2025, 15:51` | `R$ 1.500,00` | `***.123.456-**` | OCR (image) | reconstructed, sample page (third-party upload (URL withheld)) |
| Mercado Pago | `ID da transação Pix` | value on the next line | `Quarta-feira, 15 de Maio de 2024 as 12:00:20` | `R$ 0,01` (no label) | `***.000.000-**` | unconfirmed: PDF or image; text layer not checked | reconstructed, Scribd (third-party upload (URL withheld)) |
| PicPay | `ID da transação` | **value split across two lines** (28+4 or 24+8 characters) | `14/nov/2024 - 19 55 32` (spaces, not colons) | `R$ 150,00` | `***.000.000-**` | exact (text-layer PDF) | copied, 2024 (third-party upload (URL withheld)) |
| PagBank | `Código da transação Pix` | value on the next line | `03/06/2025 às 18:00:24` | `R$ 27,00` | `*** 000.000-**` in OCR | OCR (image) | ocr, [dataset](https://github.com/Davidamascen07/Projeto-extractor-ocr/blob/main/extrator-comprovantes-ocr/data/processed/comprovantes_estruturados.json) |
| Sicoob | `ID/Transação` (SISBR); `ID Transação` (older layout) | value on the next line | `01/11/2024 17:41:55` | `R$ 1.592,99` | `**.**0.000/0000-**` | exact (text-layer PDF) | copied, SISBR (third-party upload (URL withheld)) |
| Sicredi | `ID da transação:` | single line | `02/10/2025 - 18:04:03` | `R$ 8.600,00` | company sample prints the CNPJ in full | unconfirmed: PDF, text layer not checked | ocr, [GERPED](https://github.com/ericoneto1405/GERPED-PLUS/blob/main/data/comprovantes_dataset.jsonl) |
| BTG Pactual | `ID da transação` | value on the next line | `04 Jun. 2025, 20:17:55` | `R$ 38,00` | `***000.000-**` in OCR | OCR (image) | ocr, [dataset](https://github.com/Davidamascen07/Projeto-extractor-ocr/blob/main/extrator-comprovantes-ocr/data/processed/comprovantes_estruturados.json) |

Codes printed next to the id that are not the id: `Identificador` (the `txid`; Nubank, Bradesco,
Caixa), `Autenticação` / `Código de autenticação` (hex or hash codes; Itaú, Santander, C6,
Mercado Pago, BTG), `Controle` (15 digits; Itaú), `N° de controle` (21 digits; Bradesco
"Confirmação de Operação"), `Código da operação` and `Chave de segurança` (Caixa),
`Código da transação Pagbank` (a UUID), and Sicredi's `Autenticação Eletrônica`, which is the
same id split by dots (`E264.0816.…`) ([receipt-layouts](research/receipt-layouts.md)).

### 3.3 Parsing rules the contract fixes

From `POST /v1/ingest/receipt` in the [contract](CONTRACT.md):

- **Text only.** The endpoint takes `text/plain`, or JSON `{"text", "direction"?, "ocr"?}`; any
  other content type is `415 unsupported_media_type`. The text is at most 64 KB, else
  `413 payload_too_large`. The server parses no PDF and does no OCR: a PDF parser can turn a few
  hundred kilobytes of hostile input into gigabytes of memory, and the service holding everyone's
  history is the wrong place for that risk ([contract](CONTRACT.md)).
- **Who turns the receipt into text.** The Android app does it on the phone: it reads a PDF's
  text layer, and falls back to on-device OCR, sending `"ocr": true`, for images and for PDFs it
  cannot read as text (§3.2, §3.4). A script-based integration, such as one that collects receipts
  forwarded by e-mail, must extract the text itself before posting, for example with
  `pdftotext -layout receipt.pdf -`, the tool the research used on the copied samples
  ([receipt-layouts](research/receipt-layouts.md)). A PDF without a text layer yields nothing that
  way and needs OCR, which the script then declares with `"ocr": true`.
- **Minimum.** The parser must find the id, the amount and the date, or it answers
  `422 unparseable_receipt`.
- **Shape, not label.** The id is located by its shape. Labels vary per bank (§3.2) and several
  look-alike codes sit next to it. In the collected samples none of those codes has the id's
  shape; Sicredi's copy of the id is broken up by dots.
- **Line joining.** The id may be wrapped across lines and is rejoined. PicPay's text layer
  splits it in the middle of the value; Itaú Empresas, Inter, Santander, Sicoob and others put it
  on the line after the label ([receipt-layouts](research/receipt-layouts.md)).
- **Narrow id repair.** The map is exactly `O`→`0`, `I`→`1`, `l`→`1`, `S`→`5`, `B`→`8`. It is
  applied within the 12 timestamp characters, which the pattern guarantees are digits. Within the
  8-character agent segment it applies only when `ocr` is true and the repaired value is an ISPB in
  the bundled bank directory. The 11 free characters are never altered. A repaired item carries
  `repaired: true`.
- **Refund receipts** carry both the `D…` id and the original `E…` id and become a `refund`
  entry with `refund_of` set to the `E…` id.
- **Owner check.** The owner-side party printed on the receipt goes through the same-owner test
  as `holder_document`: it must not contradict the owner's document. To compare two documents the
  contract removes `.`, `/`, `-` and spaces from both. With equal lengths it compares position by
  position, where every remaining character outside `[0-9A-Za-z]` (`*`, Nubank's `•`) is a
  wildcard, and so are `X`/`x` in an 11-position document (a CPF has no letters); letters compare
  case-insensitively. With different lengths, two unmasked documents contradict (a CPF is not a
  CNPJ), while a pair with a masked one is not comparable and does not contradict
  ([contract](CONTRACT.md)). Counterparty documents are stored exactly as printed, masks included.
- **Known gap: digits glued after a mask.** One copied Itaú app receipt prints
  `CPF: ***.000.000-**00` (sample (third-party upload (URL withheld));
  [receipt-layouts](research/receipt-layouts.md)): two digits run on after the masked check
  digits. Without punctuation that is 13 characters with masks, so against an 11-digit CPF it is
  not comparable: it can neither confirm nor contradict the owner, and the check passes without
  having checked anything.
- **Direction.** It can be passed as `direction` in the JSON body or as `?direction=`. How the
  parser infers it otherwise is not spelled out in the contract; the research recommends
  comparing the owner against the payer and receiver blocks rather than trusting the title,
  because titles like "Comprovante de transferência" appear on both sides
  ([receipt-layouts](research/receipt-layouts.md)).
- **Preview.** `?dry_run=1` parses and validates without storing; each result carries the
  `entry` that would be written, so a client can show it before committing. Dry runs need the
  owner token (an ingest token gets `403`).

The research note proposed a broader repair (also `D`/`Q`→`0`, across all 20 positions after the
prefix) ([receipt-layouts](research/receipt-layouts.md)). The contract deliberately repairs only
positions where the pattern guarantees a digit, and the agent segment only against the
directory, because the agent can legitimately contain letters (§1.1).

### 3.4 Image receipts and on-device OCR

Several banks share receipts only as images: Inter, C6, PagBank and BTG in the public samples,
Caixa's app as an image-only PDF, and Nubank according to user reports
([receipt-layouts](research/receipt-layouts.md);
[Nubank community](https://comunidade.nubank.com.br/sugestoes-ideias/post/sugestao-salvar-comprovante-em-pdf-ou-png-utKaacOjhwePnOh)).
Their text, and the text of any PDF the app cannot read as text, is recognized on the device; the
app sends it as JSON with `"ocr": true`, and the entry is stamped `source: receipt_ocr` so anyone
reading the history knows its id may contain a misread character ([contract](CONTRACT.md)).
Text-layer PDFs read as text avoid that risk entirely, which is why the §3.2 column matters.

Misreads seen in real OCR output ([receipt-layouts](research/receipt-layouts.md)):

| Real id starts | OCR read | Repairable by the contract's rule? |
|---|---|---|
| `E00000000…` (Banco do Brasil) | `EO0000000…` | yes, if `ocr` is true and the result is a directory ISPB |
| `E00416968…` (Inter) | `EOO416968…` | yes, same condition |
| `E30306294…` (BTG) | `ES30306294…` (an extra character) | no: the token no longer has 32 characters |

The free 11 characters mix upper and lower case, so `l`/`I`/`1` or `O`/`0` confusions there
produce a different id with a valid shape, which no rule can detect
([Gateway Labs validator](https://gateway-labs.com/ferramentas/validador-e2e-pix) warns about the
same confusions). [inference] If that happens, the history holds a wrong id, and a later webhook
or receipt for the same Pix creates a second entry instead of a duplicate. The mitigations are
the `dry_run` preview (owner token), the `repaired` flag, and asking the user to compare the id
against the bank app before saving. A wrong entry that got through can be removed with
`DELETE /v1/pix/{e2e_id}?account_id=…` and the receipt ingested again with the corrected text.

## 4. Banco Central API Pix webhook

### 4.1 What it is

The API Pix (specification 2.10.0, released 2026-08-19; 2.11.0-rc1 is still a release candidate
on 2026-12-07) standardizes services the **receiver's** PSP offers its own client
([release](https://github.com/bacen/pix-api/releases/tag/2.10.0);
[OAS L8–L13](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8-L13);
[bcb-pix-api](research/bcb-pix-api.md)). It is not a national endpoint: every PSP, account holder
and certificate is set up separately. Third-party software chosen by the receiver is allowed, but
it runs on the receiver's own credentials
([Manual de Padrões v2.10.0, Anexo II §3.2, footnote 98](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf)).
A client id is bound to one CPF or CNPJ and sees only that holder's accounts (Anexo II §3.1,
item 8).

### 4.2 Setup against a PSP

1. **Create the account in DREX.** Set `DREX_PUBLIC_URL` first: without it `webhook_url` is
   built from the request's host, which is only right for local use. Setting it, or binding to a
   non-loopback address, makes `DREX_ADMIN_TOKEN` mandatory (the server refuses to start
   without it), because open owner creation must not be reachable by strangers. Even on a loopback
   instance without an admin token, `POST /v1/owners` answers `403` to a request that came through
   a proxy (a `Forwarded` or `X-Forwarded-*` header) or names a non-loopback `Host`
   ([contract](CONTRACT.md)). Then `POST /v1/accounts` with `"connector": "bcb_pix_webhook"`
   returns an `ingest_token` and `webhook_url` = `<DREX_PUBLIC_URL>/v1/hooks/<ingest_token>`.
2. **Contract API Pix at the PSP** and obtain OAuth2 client credentials and a client
   certificate. The flow is OAuth2 client credentials over mutual TLS with certificate-bound
   tokens (RFC 8705); self-signed client certificates are not accepted
   ([Manual de Padrões v2.10.0, Anexo II §3.1, items 1–2](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf)).
   Scopes needed: `webhook.write` to register, `webhook.read` to check, `pix.read` for the
   polling backstop ([OAS scopes](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2871-L2907)).
3. **Register the webhook per Pix key.** `PUT /webhook/{chave}` at the PSP with body
   `{"webhookUrl": "<webhook_url>"}`. The key must be a valid DICT key belonging to this
   receiver, otherwise `400 WebhookOperacaoInvalida`
   ([OAS L2017–L2056](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2017-L2056),
   [L641–L645](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L641-L645)). The API
   has no endpoint that lists the receiver's keys, so the owner must supply them. Repeat for every
   key of the account.
4. **Do not add `/pix` or a trailing slash to the registered URL.** The standard PSP posts to
   `{webhookUrl}/pix` ([OAS L2057–L2059](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2057-L2059)),
   while Inter, C6 and Efí with `ignorar=` can post to the registered URL itself. DREX accepts
   both `/v1/hooks/<ingest_token>` and `/v1/hooks/<ingest_token>/pix`, and nothing else:
   `/pix/pix` is `404`. Query parameters such as Efí's `?hmac=…&ignorar=` are ignored by the
   application and are never logged or stored; validate that shared secret at the proxy.
5. **Terminate mutual TLS at the reverse proxy.** The callback carries no OAuth token
   (`security: []`); the specification names mTLS as its only authentication and defines no
   signature or HMAC ([OAS L2057–L2068](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2057-L2068)).
   The manual recommends reusing the API Pix certificates for the webhook channel, or others by
   agreement with the PSP (Anexo II §3.1, item 9). DREX listens on loopback and expects the
   proxy to verify the PSP's client certificate ([contract](CONTRACT.md)). The PSP's mutual TLS
   is the first factor; the ingest token in the URL is only the second, because it also lives in
   the PSP's configuration and in any proxy access log outside DREX's control. Rotate it with
   `rotate-token` if it leaks ([contract](CONTRACT.md)). Some PSPs publish
   the chain to trust: Efí at `certificados.efipay.com.br/webhooks/certificate-chain-prod.crt`
   ([Efí](https://dev.efipay.com.br/docs/api-pix/webhooks)); Santander at
   `bundle-pix.api.webhook.santander.com.br`, updated 2026-02-11 in production
   ([Santander](https://developer.santander.com.br/blog/generation-qrcode-webhook)).
6. **Check it.** `GET /webhook/{chave}` returns the registered URL; `404` means none
   ([OAS L2084–L2126](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2084-L2126)).

Operational consequences:

- One webhook per key, judging by the endpoint shape (the specification does not say it in
  words). Registering DREX **replaces** whatever webhook the owner's ERP or PSP integration
  had on that key ([bcb-pix-api](research/bcb-pix-api.md)).
- The PSP may remove a webhook unilaterally once the key no longer belongs to the receiver
  ([OAS L2108–L2117](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2108-L2117)).
- `POST /v1/accounts/{id}/rotate-token` changes the `webhook_url`, so each key must be
  registered again afterwards ([contract](CONTRACT.md)).
- Routing is by the URL path, never by the payload's `chave`, which is optional and absent from
  both official examples ([OAS L8330–L8345](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8330-L8345)).

### 4.3 The callback payload

The standard callback is `POST {webhookUrl}/pix`, `Content-Type: application/json`, body
`{"pix": [Pix, …]}`; the PSP may batch several Pix of the same key into one call and expects
`200` ([OAS L2059–L2083](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2059-L2083),
[L4791–L4806](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L4791-L4806)). DREX also
accepts a root array (Inter, PagBank), one flat Pix object (C6), a root `devolucoes` list or
single object (Efí refund-only), and C6's `information` JSON string. The string is parsed exactly
once and the inner `horario` is used, never C6's outer `date_time`. Efí's `{"info":[…]}` events
and its empty registration probe answer `200` with zero results. The 1000-item cap counts every
Pix plus every nested `devolucoes` element, before any item is prepared; one Pix with 1000 refunds
is therefore 1001 items and is refused. Every other envelope and every non-empty non-JSON body is `400`
([contract](CONTRACT.md)). Standard shape only, values elided:

```json
{"pix":[{"endToEndId":"E…","txid":"…","valor":"150.00","horario":"…",
  "infoPagador":"…","chave":"…","componentesValor":{"original":{"valor":"150.00"}},
  "devolucoes":[{"id":"…","rtrId":"D…","valor":"10.00","natureza":"ORIGINAL",
    "horario":{"solicitacao":"…","liquidacao":"…"},"status":"DEVOLVIDO"}]}]}
```

| Field | Required | Notes | DREX |
|---|---|---|---|
| `endToEndId` | yes | `[a-zA-Z0-9]{32}`; `endToendId` and `e2edId` are accepted aliases | `e2e_id`; normally `in`, or `out` for Efí's settled sent Pix |
| `valor` | yes | exactly two decimals: `\d{1,10}\.\d{2}` or `\d{1,10},\d{2}` | `amount_cents`; every other shape, including a JSON number or integer string, is `invalid_amount` |
| `horario` | yes | "Horário em que o Pix foi processado no PSP"; explicit offset required | `occurred_at`; zoneless values are `invalid_timestamp` |
| `txid` | no in the schema | 26–35 characters; `txId` is an accepted alias | `txid` |
| `infoPagador` | no | payer's free text, ≤ 140 | `description` |
| `chave` | no | receiver's key, ≤ 77 | kept in `raw` |
| `componentesValor` | no | `original`, `saque`, `troco`, `juros`, `multa`, `abatimento`, `desconto` | kept in `raw` |
| `devolucoes[]` | no | `id`, `rtrId`, `valor`, `natureza`, `descricao`, `horario`, `status`, `motivo` | each `DEVOLVIDO` element is a `refund` keyed by `rtrId`, directed opposite to its parent (`out` after an incoming Pix, `in` after a sent Pix), with `occurred_at` = `horario.liquidacao`, else `horario.solicitacao`; `EM_PROCESSAMENTO` and `NAO_REALIZADO` are skipped |

Sources: [Pix schema](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8153-L8359),
[Devolucao](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8669-L8723),
[contract](CONTRACT.md). Notes on the schema:

- The standard BCB `Pix` object has **no `pagador`**, but PSP extensions do carry payer identity.
  DREX maps `pagador{nome,cpf|cnpj|cpfCnpj}` from Bradesco, Inter and Efí (`gnExtras.pagador`),
  Santander's `pagador` shape, and Cielo's `detalhesPagador{nomePagador,documentoPagador,bancoPagador}`
  to the incoming entry's counterparty. A full CPF/CNPJ must pass its check digits and a masked one
  must have a valid CPF/CNPJ shape; an invalid document is dropped while the name is retained.
  DREX collects eight-digit values from both `codigoBanco` and `contaBanco.codigoBanco` on a payer
  or Efí favorecido. Exactly one distinct value becomes `counterparty.ispb`; differing values are
  ambiguous and produce `null`, while non-eight-digit values are ignored. Refunds never receive a
  counterparty. Other identity fields stay in `raw`, and a later receipt
  can still fill fields that remain null ([Bradesco API Pix 2.0.0](https://assets.bradesco/content/dam/portal-bradesco/pix/assets/docs/api_pix_200.pdf)).
- `Devolucao.horario` is a required object whose sub-fields are both optional, so `{}` is valid
  ([OAS L8692–L8707](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8692-L8707)).
- **A bad refund never costs an accepted parent.** Each settled refund is an item of its own: a
  malformed `DEVOLVIDO` element (say, with no usable `rtrId`) is its own `rejected: invalid_item`,
  and a refund still `EM_PROCESSAMENTO` is skipped. DREX never mints a refund id
  ([contract](CONTRACT.md)). Conversely, if the adapter rejects the parent for any reason—field
  type, id, amount or timestamp—every nested refund is separately `invalid_item` (`parent Pix was
  rejected`) and none is stored.
- **A refund never has its parent's direction.** It is `out` under an incoming Pix and `in` under
  a sent Pix. Across deliveries, if the `refund_of` row already exists in the same account with the
  same direction, `Store.ingest` rejects the refund as `conflict` and stores nothing for it.
- The official `pixWebhook1` example writes `devolucoes` as an object, while the schema says array
  ([OAS L4058–L4071](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L4058-L4071)).
  DREX treats one object as a one-element list. A scalar or malformed element rejects only that
  refund while the parent is accepted.
- The callback fires again when a refund on that Pix reaches `DEVOLVIDO` or `NAO_REALIZADO`, so
  the same `endToEndId` arrives more than once; the `duplicate` status absorbs it
  ([OAS L2064–L2066](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2064-L2066)).
- **Unknown fields are tolerated.** 2.11.0-rc1 adds optional `tributo` and `valorLiquido` to
  `Pix`, and the specification counts new response fields as backward-compatible
  ([changelog](https://github.com/bacen/pix-api/blob/2.11.0-rc1/changelog.md),
  [OAS L20–L40](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L20-L40)). The contract
  tolerates unknown fields in the callback (only DREX's own request bodies reject them), so
  these and PSP-specific extras survive in `raw` and do not break ingestion ([contract](CONTRACT.md)).
  A refund's `raw` contains the parent without `devolucoes` plus only that refund, never the full
  sibling list; raw storage therefore grows linearly rather than quadratically with batch size.
- **Renamed fields are accepted.** Bradesco's 2020 manual writes `endToendId` and `e2edId`
  ([Bradesco API Pix 2.0.0](https://assets.bradesco/content/dam/portal-bradesco/pix/assets/docs/api_pix_200.pdf));
  PagBank writes `txId`. DREX accepts those spellings without ever minting an id from `txid` or
  C6's outer `tax_id`. An element with none of the three id spellings is `rejected: invalid_item`.
- **PagBank remains item-by-item refusal when its examples are unsafe.** Its bare array envelope
  is accepted, but the published zoneless `horario` is `invalid_timestamp`, and a whole-number
  `valor` such as `"1200"` is `invalid_amount` because reais and centavos are 100× apart. Only a
  two-decimal string with an explicitly offset timestamp can be stored; no per-source scale or
  time zone is guessed ([contract](CONTRACT.md)).
- **Efí sent Pix share the standard `pix[]` envelope.** `tipo: "SOLICITACAO"` is stored as `out`
  only with `status: "REALIZADO"`, using `gnExtras.favorecido` as counterparty. Other statuses,
  including `NAO_REALIZADO`, are skipped without storing anything. A settled sent Pix's `DEVOLVIDO`
  refunds are `in`, since money returns to the original payer. `gnExtras.idEnvio` or
  `gnExtras.favorecido` without `tipo` instead rejects the parent and every refund as `invalid_item`
  (`sent-Pix fields without tipo; direction unknown`). `gnExtras.tarifa` never changes `valor`.
  A root refund-only notification is acknowledged, but every element is rejected
  `invalid_item` and nothing is stored: Efí has both sent and received refunds, so without the
  original Pix the direction is unknown. `{info:[…]}` non-payment events and the empty registration
  probe return zero results.

### 4.4 What it does not cover, and the polling backstop

- **Received Pix without a `txid`.** "Somente Pix associados a um txid serão notificados."
  ([OAS L2028–L2033](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2028-L2033)). A
  Pix paid straight to a key, without a `txid`, triggers nothing
  ([bank-apis-incumbents](research/bank-apis-incumbents.md)).
- **Sent Pix in the standard API.** The BCB API has no endpoint for sending or listing sent Pix;
  its only standard outflow is a refund of a received Pix
  ([OAS paths](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L911-L2830)). Efí's
  settled `SOLICITACAO` extension is the documented exception handled above.
- **Payer identity when absent.** The standard schema has none; only the PSP extensions above
  supply it, and Open Finance or a receipt can supplement missing fields.
- **Delivery.** The SLA is left to each PSP; the specification defines no retries, backoff,
  ordering, timeout or event id, and no behaviour when the receiver answers anything but `200`
  ([OAS L2066–L2076](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2066-L2076)).
  Treat the webhook as a fast hint, not as the record.

A deployer who wants complete inflows needs a poller against `GET /pix` (scope `pix.read`,
"Consultar Pix recebidos") ([OAS L1680–L1710](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L1680-L1710)).
`server/scripts/poll-pix.ts` implements this backstop (§11). Facts it respects:

- `inicio` and `fim` (RFC 3339) are required; the specification sets no maximum window and says
  nothing about how far back a PSP keeps data.
- Pages start at `paginacao.paginaAtual=0`; `paginacao.itensPorPagina` is 1–1000, default 100; the
  response reports `quantidadeDePaginas` ([OAS L9067–L9090](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L9067-L9090)).
- The response includes Pix without a `txid` (there is a `txIdPresente` filter), which is what the
  webhook misses.
- `PixConsultados.required` names `cobs` instead of `pix`; a strict schema validator rejects valid
  responses ([OAS L8941–L8952](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8941-L8952)).
- The response has no account id, and `chave` is optional, so a credential covering several
  accounts may return Pix that cannot be attributed to one DREX account.
- `403 AcessoNegado` means the feature is outside the owner's contract with the PSP; retrying does
  not help ([OAS L67–L71](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L67-L71)).

The included poller overlaps windows and forwards each listed item unchanged in `{"pix":[...]}`
to `POST /v1/hooks/{ingest_token}/pix`; it does not map listed items to canonical
`POST /v1/ingest/pix` bodies. The webhook adapter handles the Pix and its refunds, preserves
extension fields in `raw`, and reports entries the webhook already delivered as `duplicate`.

### 4.5 Availability and authentication per institution

A PSP that offers API Pix must at least cover immediate-payment charges
([Regulamento do Pix, art. 15-A §2, as amended by Resolução BCB 559/2026](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?numero=1&tipo=Resolu%C3%A7%C3%A3o%20BCB));
whether it opens the API to personal accounts is a commercial choice.

| Institution | Receiving API Pix + webhook | Who can use it | Authentication | Source |
|---|---|---|---|---|
| Itaú | yes ("Recebimentos Pix", incl. notificação); API detail pages were under maintenance | companies ("empresas correntistas"), partners, indirect participants | OAuth2 + mTLS, Itaú-issued certificate (details from secondary sources) | [Itaú Pix](https://devportal.itau.com.br/baas/catalog/home-product/p/pix/) |
| Bradesco | yes (API Pix QR Code v1.1.1, 14/05/2026) | "corporate account holder"; self-service registration with CNPJ | OAuth2 + mTLS; production needs an A1 certificate from a trusted CA, valid ≥ 2 months | [manual](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/API_PIX_GERA%C3%87%C3%83O_DE_QR_CODE_INGLES_V1.1.1.pdf), [first steps](https://developers.bradesco.com.br/documents/8a2e82cd96a2f2fe0196cb3013f65539) |
| Banco do Brasil | yes (API Pix v2) | "Ser cliente BB pessoa jurídica" | OAuth2, FAPI/CIB; A1 mutual certificate (stated for another BB API) | [API Pix](https://www.bb.com.br/site/developers/api-pix/), [Pagamentos em Lote](https://www.bb.com.br/site/developers/api-pagamentos-em-lote/) |
| Santander | yes (Pix QR Code Generation, callback) | CNPJ | OAuth2 + mTLS, ICP-Brasil certificate; token 900 s | [overview](https://developer.santander.com.br/api/visao-geral/pix-visao-geral), [auth](https://developer.santander.com.br/blog/authentication-and-authorization-in-the-developer-portal) |
| Caixa | unconfirmed: `GET /pix` and `/webhook/{chave}` appear only in the error catalogue of the Pix Automático manual | companies and government (Convênio) | OIDC/OAuth2 + `apikey` header; mTLS not documented | [manual v3.0](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf) |
| Inter | yes (`/pix/v2/…`, `PUT /webhook/{chave}`) | Inter Empresas | OAuth2 + mTLS; token 60 min | [API Pix](https://developers.inter.co/references/pix) |
| C6 Bank | yes (`/v2/pix`, `PUT /webhook/{chave}`) | C6 Empresas; segment of the Pix API itself not stated | OAuth2 + mTLS | [Pix](https://developers.c6bank.com.br/apis/pix), [auth](https://developers.c6bank.com.br/apis/auth) |
| Sicoob | yes (`/pix/api/v2`) | personal and company members (e-CPF or e-CNPJ A1 certificate) | OAuth2 + mTLS; token 300 s | [docs](https://developers.sicoob.com.br/portal/documentacao) |
| Sicredi | yes (`/api/v2`) | "associados PJ" | mTLS + OAuth2 | [API Pix](https://developers.sicredi.com.br/public/docs/getting-started-pix) |
| Efí | yes (`/v2`, `PUT /v2/webhook/:chave`) | personal (Efí Pro) and company (Efí Empresas) | OAuth2 + mTLS (P12); 1.19 % per Pix received via API | [webhooks](https://dev.efipay.com.br/docs/api-pix/webhooks), [tariffs](https://sejaefi.com.br/tarifas) |
| BTG Pactual | unconfirmed; documentation is behind a login | merchants | unconfirmed | [portal](https://developer.btgpactual.com/) |
| Mercado Pago, PagBank, PicPay, Stone, Asaas, Cora | no standard API Pix; proprietary payment APIs | — | — | [bank-apis-digital](research/bank-apis-digital.md) |
| Nubank, Banco Original, Safra | no public account API | — | — | [bank-apis-digital](research/bank-apis-digital.md) |

## 5. Open Finance

DREX does not obtain Open Finance consent itself and is not an Open Finance participant.
Only institutions authorized by the Banco Central participate
([BCB FAQ](https://www.bcb.gov.br/meubc/faqs/p/o-open-finance-e-seguro)). A company without that
authorization can receive Open Finance data only as a partner entity (entidade parceira) of a
participant that acts as integrating institution, with consent given specifically for that
partner in the participant's environment
([Resolução Conjunta 1/2020, art. 36, consolidated v10](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf);
[Resolução Conjunta 21/2026](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20Conjunta&numero=21);
[open-finance-participation](research/open-finance-participation.md)). In practice the owner (or
the deployer) contracts an aggregator, the owner authorizes sharing in the bank's own app, and a
script the deployer runs fetches the transactions and posts them to
`POST /v1/ingest/open-finance` ([contract](CONTRACT.md)).

### 5.1 The fields that matter

Accounts API 2.5.1 (2.5.0 and 2.5.1 have identical transaction schemas),
`GET /accounts/v2/accounts/{accountId}/transactions` and `/transactions-current`
([2.5.1 spec](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml);
[open-finance-accounts-api](research/open-finance-accounts-api.md)):

| Field | Required | DREX mapping ([contract](CONTRACT.md)) |
|---|---|---|
| `type` | yes | must be `PIX`, else `rejected: not_pix`. `TRANSFERENCIA_MESMA_INSTITUICAO` is a separate value |
| `completedAuthorisedPaymentType` | yes | must be `TRANSACAO_EFETIVADA`, else `rejected: not_settled`; `LANCAMENTO_FUTURO` and `TRANSACAO_PROCESSANDO` rows can change id, date and amount |
| `creditDebitType` | yes | `CREDITO`→`in`, `DEBITO`→`out` |
| `transactionAmount.amount` | yes | decimal string with 2–4 decimals, e.g. `"1000.0400"`; becomes `amount_cents`. A value that is not a whole number of centavos is `rejected: invalid_amount` |
| `transactionAmount.currency` | yes | must be `BRL`, else `rejected: unsupported_currency` |
| `transactionDateTime` | yes | UTC with exactly three millisecond digits and `Z`; becomes `occurred_at` |
| `transactionId` | yes | the institution's own id, `^[a-zA-Z0-9][a-zA-Z0-9-]{0,99}$`; becomes `external_id` (see 5.2) |
| `partieCnpjCpf` | conditional | counterparty CPF or CNPJ (alphanumeric CNPJ accepted since 2.5.0), unmasked; becomes `counterparty.document` |
| `codeISPB` | conditional | counterparty institution: the origin for `CREDITO`, the destination for `DEBITO`; becomes `counterparty.ispb` |
| `partieCompeCode` | optional | COMPE code, not an ISPB; never mapped to `counterparty.ispb` |
| `transactionName` | yes | the bank's statement text, ≤ 200; becomes `description` |

There is no `endToEndId`, no counterparty name, no Pix key, no `txid` and no refund marker in any
published Accounts specification from `1.0.0-rc6.5` to `2.5.1`
([open-finance-accounts-api](research/open-finance-accounts-api.md)). `partieCnpjCpf` is mandatory
for payment transactions since 02/05/2023 (IN BCB 371), but batch transactions and credits caused
by a rejected Pix can lack it, and `codeISPB` is required only for transactions after the 2.5.0
go-live ([Orientações - Contas](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252)).
Unlike receipts, Open Finance delivers the counterparty's document unmasked.

### 5.2 Why rows become unconfirmed entries, and how they get confirmed

Because a row carries no `endToEndId`, the contract stores it as an **unconfirmed entry**, keyed
by `(account_id, external_id)` with `external_id` = `transactionId`. It is a to-do, not history:
it never appears in `/v1/pix`, `/v1/log` or `/v1/summary`, and DREX never mints an id for it.
If an institution happens to send the `endToEndId` as its `transactionId` and the value matches
the id pattern, the row becomes a normal history entry instead ([contract](CONTRACT.md)). The
specification neither requires nor documents that practice
([open-finance-accounts-api](research/open-finance-accounts-api.md)).

An unconfirmed entry is confirmed when a history entry with a real id arrives from another
connector (a receipt, a webhook, a canonical push) and matches it ([contract](CONTRACT.md)):

- same account, same direction, same `amount_cents`;
- same civil day in `America/Sao_Paulo`;
- counterparty documents do not contradict, by the comparison rule in §3.3: masked characters are
  wildcards, a pair with a masked document is not comparable, and a missing document on either
  side does not block; but two unmasked documents of different lengths contradict. Open Finance
  rows carry the counterparty document unmasked, so a row whose counterparty is a CNPJ does not
  auto-confirm against a receipt naming an unmasked CPF, while a receipt with a masked CPF, or a
  webhook entry with no document, can match;
- each side links once; among several candidates the closest in time wins; a tie stays
  unconfirmed.

Confirmation is only a link: it changes nothing in the history entry. What the Open Finance row
knows (the counterparty's full document and the institution's ISPB) is read through the link, as
`linked_unconfirmed` on `GET /v1/pix/{id}`. Inflows received through the API Pix webhook have no
payer identity, so for them that link is where the payer document and bank are found.
Anything that does not match automatically can be linked by hand with
`POST /v1/unconfirmed/{id}/confirm`, and any link, automatic or manual, can be undone with
`DELETE /v1/unconfirmed/{id}/confirm`. Links are made as entries arrive and are never
re-evaluated, so the outcome can depend on arrival order; a wrong link is corrected through
those two endpoints. [inference] Two Pix of the same amount to the same counterparty on the same
day tie and stay open for manual confirmation.

The research notes predate this design and proposed rejecting such rows or extracting an id from
`transactionName` ([aggregators](research/aggregators.md),
[open-finance-accounts-api](research/open-finance-accounts-api.md)). The contract does neither: it
looks only at `transactionId` and keeps everything else as unconfirmed entries.

### 5.3 History window and limits

| Endpoint | Past | Future | Source |
|---|---|---|---|
| `/transactions` | 12 months | 12 months | [2.5.1 spec](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| `/transactions-current` | 7 days (D-6) | 12 months | same |

- **Always send `fromBookingDate` and `toBookingDate`.** Omitted, they default to the current day.
- "12 months" means a civil year (365 or 366 days)
  ([Orientações](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252)).
  Regulation guarantees only the last 12 months
  ([RC 1/2020, art. 9 §5 II](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf)).
  Older history has to come from receipts, or from the history DREX has already accumulated.
- Paging: `page` from 1, `page-size` up to 1000, follow `links.next`; there is no total count. A
  `pagination-key` valid for 60 minutes keeps follow-up pages out of the monthly operational limit
  ([2.5.1 spec](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml);
  [Limites operacionais](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/17924220)).
- Rate limits, if the transmitter applies them: 1,000 to 2,500+ requests per minute depending on
  the endpoint's frequency class; a monthly operational limit of at least 8, 30, 120 or 240 calls
  per client and endpoint by class; HTTP `429` for rate, `423` for the monthly limit, `529` for
  overload ([IN BCB 615/2025](https://www.bcb.gov.br/content/estabilidadefinanceira/especialnor/IN615.pdf)).
  The class of the transactions endpoints is not public; plan for the low class.
- Accounts without digital-channel integration (salary accounts, for example) are out of scope; an
  account closed more than 12 months ago becomes `UNAVAILABLE`
  ([PRD Accounts 2.5.0](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1738965008);
  [Orientações](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252)).

### 5.4 Consent handling

- **Permissions.** The transactions endpoints need `ACCOUNTS_TRANSACTIONS_READ`; the "Contas /
  Extratos" group also lists `ACCOUNTS_READ` (to discover the `accountId`) and `RESOURCES_READ`
  ([Consents 3.4.0](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_consents_-_open_finance_brasil/3.4.0.yaml)).
- **Duration.** Resolução Conjunta 7/2023 replaced the "limitado a doze meses" cap with "prazo de
  validade compatível com as finalidades", and the Consent product requirements allow longer or
  indeterminate terms by institution policy
  ([RC 1/2020 v10, art. 10 §1 III](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf);
  [Consent PRD 3.4.0](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/2122743837)).
  The Consents 3.4.0 error catalogue still uses "superior a 1 ano" as its example of an invalid
  date. The prior-art note instead cites Itaú's and Inter's consumer pages for a 12-month maximum
  ([Itaú](https://www.itau.com.br/open-finance), [Inter](https://inter.co/open-finance/)). Read
  the actual `expirationDateTime` instead of assuming either.
- **Renewal.** `POST /consents/{consentId}/extends` works only on an `AUTHORISED`, single-approver
  consent and changes only the expiry and purpose
  ([Consents 3.4.0](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_consents_-_open_finance_brasil/3.4.0.yaml)).
- **Expiry or revocation** makes the calls fail with `401`/`403`
  ([Orientações](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252)). When
  the consent or the purpose behind a connection ends, the contract's tool is
  `DELETE /v1/accounts/{id}` (stop ingesting, keep history) or `?purge=1` (erase the account with
  its history and unconfirmed entries) ([contract](CONTRACT.md)).

### 5.5 Aggregators

From [aggregators](research/aggregators.md). Prices are those shown on the vendor's page on
2026-12-07, before tax.

| Aggregator | Regulatory status (vendor's claim) | Transactions | Id field | Counterparty | New-data signal | Price | Personal use |
|---|---|---|---|---|---|---|---|
| [Pluggy](https://docs.pluggy.ai/en/docs/products/transactions) | authorized ITP | `GET /v2/transactions` | `id`, `providerId`, `paymentData.referenceNumber` (not documented as the `endToEndId`) | `paymentData.payer/receiver`: name, document, `routingNumberISPB`; coverage varies | `transactions/created` webhook | data from R$ 2.500/month ([pricing](https://www.pluggy.ai/precos)) | [Meu Pluggy](https://www.pluggy.ai/meu-pluggy): free, 5 connections, same holder, 24 h refresh, no commercial use |
| [Belvo](https://developers.belvo.com/_bundle/@l10n/pt-BR/apis/BelvoOpenApiSpec.json?download) | ITP since 2022 | `GET /api/transactions/` | `internal_identification` | `counterparty.document_number`, `clearing_code` (COMPE); no name | count-only webhooks | Launch R$ 1.500/month | "uso pessoal não são atendidos" ([pricing](https://belvo.com/pt-br/planos-precos/)) |
| [Klavi](https://docs.klavi.ai/connect/checkingaccount) | IP, ITP | report product | `transactionId` | V1.1 deleted `partieCnpjCpf`; COMPE only | report webhooks | not published | no |
| [Quanto](https://www.quanto.com.br/) | dormant; site shows "POC fechado" | — | — | — | — | — | — |
| [Celcoin](https://developers.celcoin.com.br/docs/accounts) | IP; "Iniciador e detentor de contas de Open Finance" ([site](https://www.celcoin.com.br/)) | Accounts-API fields as specified, plus `codeISPB` | `transactionId` | `partieCnpjCpf`, `codeISPB` | none for transactions; poll | not published | no |
| [Iniciador](https://iniciador.com.br/produtos/dados-bancarios) | IP, ITP and data sharing | documentation behind a login | unconfirmed | unconfirmed | unconfirmed | not published | no |
| [Lina](https://lina-itp.readme.io/reference/getaccounttransactions) | IP, ITP | Open Finance standard `data[]` | `transactionId` | `partieCnpjCpf`, `partieCompeCode`; no `codeISPB` | `account.transactions.updated`; data every 3 h | not published; 30-day trial | no |
| [Openi4Devs](https://developer.openi.com.br/docs/openfinance/bank-account/list-transactions) | "não afirma autorização própria do Banco Central" ([page](https://openi4devs.com.br/api-open-finance)) | own schema | `institutionTransactionId` (stability not guaranteed), `providerId` | `payer`/`receiver`: name, document, `routingNumberIspb` | `TRANSACTIONS_CREATED` webhook with retries | from R$ 279,90/month ([pricing](https://openi4devs.com.br/precos)) | commercial plans only |

None documents an `endToEndId` on account transactions; Pluggy's `endToEndId` appears only in its
payment-initiation events ([Pluggy](https://docs.pluggy.ai/llms-full.txt)).

**Recommendation.** The research ranks them as follows ([aggregators](research/aggregators.md)):

- **Celcoin** when a B2B contract is acceptable. Its response is already the body
  `POST /v1/ingest/open-finance` expects, `codeISPB` included.
- **Openi4Devs** for self-service sign-up, public prices and a sandbox. Its schema needs
  translating, and because it does not claim its own authorization, confirm which participant
  stands behind it (§5 opening).
- **Meu Pluggy** as the only zero-cost personal path. Whether its free connector returns
  `paymentData` is undocumented.
- Not first: Klavi (no counterparty document in V1.1), Belvo (no counterparty name, excludes
  personal use), Quanto (dormant), Iniciador (no public documentation).

### 5.6 Field mapping into `POST /v1/ingest/open-finance`

The endpoint takes the Accounts API response as the specification defines it, up to 1000 rows in
`data[]` per request. For an aggregator with its own schema, the sync script has to rebuild each
row in that shape. Extra fields are tolerated and survive in `raw` ([contract](CONTRACT.md)), so a
script may pass the aggregator's own fields along, but the specification fields must be present
under the specification's names or the row is `rejected: invalid_item`. Drop pending rows before
posting or let DREX reject them as `not_settled`. Whatever field becomes `transactionId` must
be stable across syncs, because it is the unconfirmed entry's identity.

| Accounts API field | Celcoin | Lina | Openi4Devs | Pluggy | Belvo |
|---|---|---|---|---|---|
| `transactionId` | `transactionId` | `transactionId` | `institutionTransactionId`, else `id` | `providerId` (Open Finance connectors), else `id` | `internal_identification` |
| `completedAuthorisedPaymentType` | same | same | `status`: `POSTED`→`TRANSACAO_EFETIVADA` | `status`: `POSTED`→`TRANSACAO_EFETIVADA` | from `status`; values unconfirmed |
| `creditDebitType` | same | same | `type`: `CREDIT`/`DEBIT` | `type`: `CREDIT`/`DEBIT` | `type`: `INFLOW`/`OUTFLOW` |
| `type` | same | same | `operationType` = `PIX` → `PIX` | `operationType` = `PIX` → `PIX` | from `operation_type`; Pix value unconfirmed |
| `transactionAmount.amount` | same | same | `amount` (string) | `amount`; sign and type unconfirmed | `amount`; type unconfirmed |
| `transactionAmount.currency` | same | same | `currency` | `currencyCode` | `currency` |
| `transactionDateTime` | same | same | `transactionAt`, reformatted to `yyyy-MM-ddTHH:mm:ss.SSSZ` | `date`; format unconfirmed | `value_date` or `transacted_at`; choice unconfirmed |
| `partieCnpjCpf` | same | same | `receiver.document` for debits, `payer.document` for credits | `paymentData.receiver/payer.documentNumber.value` | `counterparty.document_number` |
| `codeISPB` | same | absent | `receiver/payer.routingNumberIspb` | `paymentData.receiver/payer.routingNumberISPB` | absent (`clearing_code` is COMPE) |
| `partieCompeCode` | same | same | — | — | `counterparty.clearing_code` |
| `transactionName` | same | same | `description` | `description` | `description` |

Field names from [Celcoin](https://developers.celcoin.com.br/docs/accounts),
[Lina](https://lina-itp.readme.io/reference/getaccounttransactions),
[Openi4Devs](https://developer.openi.com.br/docs/openfinance/bank-account/list-transactions),
[Pluggy](https://docs.pluggy.ai/en/docs/products/transactions) and
[Belvo](https://developers.belvo.com/_bundle/@l10n/pt-BR/apis/BelvoOpenApiSpec.json?download).
Klavi's `transactionDetails[]` already uses the specification's field names
([Klavi V1](https://docs.klavi.ai/connect/Pe09-v1)). The Accounts API has no counterparty name
field, so the names Openi4Devs and Pluggy return are lost in this body; they reach DREX only if
a receipt for the same Pix arrives. When an aggregator does supply a value that matches the id
pattern (Pluggy's `referenceNumber` is a candidate, unverified), that row could instead go to
`POST /v1/ingest/pix` with the name included.

## 6. Proprietary bank APIs through the canonical endpoint

`POST /v1/ingest/pix` takes one item or `{"items": […]}` (up to 1000). Required: `e2e_id`,
`direction`, `amount_cents` (integer centavos), `occurred_at` (RFC 3339, UTC). Optional:
`kind` (derived from the prefix when omitted), `counterparty.{name,document,ispb,key}`, `txid`,
`description`, `refund_of`, `holder_document`. This is DREX's own format, so an unknown field
makes that item `rejected: invalid_item`; a mapper sends only these fields
([contract](CONTRACT.md)). With an ingest token there is no dry run and the response never echoes
stored data (§2), so test a mapper against a throwaway account with the owner token first. Bank
amounts and timestamps must be converted; the notes do not record the numeric encoding or the time
zone of most of the fields below.

These are the institutions whose documented APIs return the Pix id
([bank-apis-digital](research/bank-apis-digital.md),
[bank-apis-incumbents](research/bank-apis-incumbents.md)):

| Institution and surface | Directions | Who | Source |
|---|---|---|---|
| Inter: enriched statement `GET /banking/v2/extrato/completo` | in and out | Inter Empresas | [banking](https://developers.inter.co/references/banking), [changelog](https://developers.inter.co/changelog/21/11/2022) |
| Inter: `pix-pagamento` webhook and `GET /banking/v2/pix/{codigoSolicitacao}` | out (Pix sent through the API) | Inter Empresas | [banking](https://developers.inter.co/references/banking#tag/Pix-Pagamento) |
| C6: statement `GET /v1/statement/` (`end_to_end_id` optional; 30-day window) | in and out | "exclusivo … Pessoa Jurídica" | [statement OpenAPI](https://developers.c6bank.com.br/yamls/statement-api.yaml) |
| Asaas: `GET /v3/pix/transactions` | in, out and refunds | CPF/MEI and CNPJ accounts | [list](https://docs.asaas.com/reference/listar-transacoes) |
| Efí: `PUT /v3/gn/pix/:idEnvio`, `GET /v2/gn/pix/enviados/:e2eId` | out | Efí Pro and Efí Empresas | [send](https://dev.efipay.com.br/docs/api-pix/envio-pagamento-pix) |
| Sicoob: Pix Pagamentos `GET /pagamentos/{id}` ("através do endToEndId") | out | personal and company members | [catalog](https://developers.sicoob.com.br/portal/apis) |
| Sicredi: Multipag `GET /v1/pagamentos/pix/{idTransacao}` (returns `endToEnd`) | out (sent through Multipag) | company members | [Multipag](https://developers.sicredi.com.br/public/docs/guia-de-pagamentos-pix) |
| Bradesco: Pix Transfers `GET /v1/spi/consulta/transferencia/{id}/{e2e}` | out (sent through that API; no listing endpoint) | corporate account holders | [manual v1.0.3](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_Pix_transfer%C3%AAncias_PORTA_V1.0.3_INGLES.pdf) |

Unconfirmed: whether Santander's Transfers by Pix webhook carries the id
([Santander](https://developer.santander.com.br/api/user-guide/transfers-pix)), and anything about
BTG Pactual's "PIX Merchant Client" ([BTG](https://developer.btgpactual.com/)). Statements without
the id: Bradesco (`segundaLinhalLancamento` free text only), Sicoob (`transactionId` is Sicoob's
own), Sicredi, Stone (`operation_id`, with counterparty), Cora (counterparty, no id), Efí (CNAB 240
files) ([bank-apis-digital](research/bank-apis-digital.md),
[Bradesco statement manual](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_API_Saldos_Extratos_Portal_Ingles_V2.2.2.pdf)).
Those cannot feed this endpoint.

Field mapping. "—" means the source has no such field in the research; "unconfirmed" means the
notes name the data but not the field or its format.

| `POST /v1/ingest/pix` | Inter statement (Pix rows) | Inter `pix-pagamento` | C6 statement | Asaas `/v3/pix/transactions` | Bradesco Pix Transfers | Efí sent Pix | Sicredi Multipag |
|---|---|---|---|---|---|---|---|
| `e2e_id` | `endToEndId` | `endToEnd` | `end_to_end_id` (skip rows without it) | `endToEndIdentifier` | `e2e` | `e2eId` | `endToEnd` |
| `direction` | unconfirmed field | `out` | `operation_type`: `INCOMING`→`in`, `OUTGOING`→`out` | `type`: `CREDIT`→`in`, `DEBIT`→`out` | `out` | `out` | `out` |
| `kind` / `refund_of` | `devolucoes[]` present; mapping unconfirmed | `pix` | `transaction_type` `…PIX_DEVOLUTION…` marks refunds; original id unavailable | `CREDIT_REFUND`, `DEBIT_REFUND` mark refunds; original id unconfirmed | `pix` | `pix` | `pix` |
| `amount_cents` | unconfirmed field | `valor` | `amount` | `value` | `valor` | `valor` | unconfirmed |
| `occurred_at` | unconfirmed field | `dataHoraMovimento` | `created_at` or `entry_date` | `effectiveDate` | `dataEfetivacao` | `horario` | unconfirmed |
| `counterparty.name` | `nomePagador` / `nomeRecebedor` | `recebedor.nome` | — | `externalAccount.name` | `recebedor.nomeFavorecido` | unconfirmed | — |
| `counterparty.document` | `cpfCnpjPagador` / `cpfCnpjRecebedor` | `recebedor.cpfCnpj` | — | `externalAccount.cpfCnpj` | `recebedor.cpfCnpj` | unconfirmed | — |
| `counterparty.ispb` | unconfirmed | `instituicaoDestinatario` (format unconfirmed) | — | `externalAccount.ispb` | `recebedor.ispb` | unconfirmed | — (`nomeInstituicaoDestino` is a name) |
| `counterparty.key` | `chavePixRecebedor` | — | — | `externalAccount.addressKey` | — | — | — |
| `txid` | `txId` | — | — | — | — | — | — |
| `description` | unconfirmed | `descricaoPagamento` | `description` | `description` | `descricao` | unconfirmed | — |
| Settled filter | unconfirmed | `status`; values unconfirmed | statement rows | `status`; values unconfirmed | `status` = `CONCLUIDO` | status webhook | unconfirmed |

Sources: Inter [banking reference](https://developers.inter.co/references/banking) and changelogs
([2022-11-21](https://developers.inter.co/changelog/21/11/2022),
[2022-11-07](https://developers.inter.co/changelog/07/11/2022),
[2023-02-16](https://developers.inter.co/changelog/16/02/2023)); C6
[statement OpenAPI](https://developers.c6bank.com.br/yamls/statement-api.yaml); Asaas
[list](https://docs.asaas.com/reference/listar-transacoes); Bradesco
[Pix Transfers manual](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_Pix_transfer%C3%AAncias_PORTA_V1.0.3_INGLES.pdf);
Efí [send](https://dev.efipay.com.br/docs/api-pix/envio-pagamento-pix); Sicredi
[Multipag](https://developers.sicredi.com.br/public/docs/guia-de-pagamentos-pix). Sicoob's sent-Pix
response fields are not listed in the research beyond the lookup by id.

All of these APIs, except Asaas (API key in an `access_token` header), authenticate with OAuth2
plus a client certificate on every call, not only on the webhook
([bank-apis-digital](research/bank-apis-digital.md),
[bank-apis-incumbents](research/bank-apis-incumbents.md)). The script that calls them holds
per-account certificate material; DREX itself stores none.

## 7. What is deliberately not a connector

| Candidate | Why not |
|---|---|
| Statement files (OFX, CSV, PDF, XLS, CNAB 240) | None of the formats reviewed for ten banks carries the id as a structured field. CNAB 240 Segment E has only Pix category codes (`120`, `209`, `223`) and free text ([FEBRABAN CNAB 240 V11.0](https://cmsarquivos.febraban.org.br/Arquivos/documentos/PDF/Layout%20padrao%20CNAB240%20V%2011_0%20-%202026_09_11.pdf)); Caixa uses its 32-character complement for an internal "Sub-CF" ([Caixa layout v005](https://www.caixa.gov.br/Downloads/extrato-eletronico-conciliacao-bancaria/Manual_de_Leiaute_CNAB_240_Extrato_Eletronico_Para_Conciliacao_Bancaria.pdf)). Times are often date-only. An entry would need a minted id, which the contract forbids ([statement-files](research/statement-files.md)). |
| Credential scraping of internet banking | Open Finance rules keep the client's credentials away from other institutions ([RC 1/2020, art. 40 §2 III](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_P.pdf)); the Banco Central describes sharing as happening only in the bank's own app or site ([BCB](https://www.bcb.gov.br/estabilidadefinanceira/seguranca-open-finance)); access without the bank's authorization carries criminal risk under [Código Penal art. 154-A](https://www.planalto.gov.br/ccivil_03/decreto-lei/del2848compilado.htm) ([regulatory-perimeter](research/regulatory-perimeter.md)). |
| Reading bank notifications on the phone | The Banco Central's minimum for a notification is the receiver's name and the amount, no id ([Requisitos Mínimos](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf); [receipt-layouts](research/receipt-layouts.md)). Notification access is a sensitive capability whose published allowed uses are notification management, and Play Protect blocks internet-sideloaded APKs that declare it ([Play Protect guidance](https://developers.google.com/android/play-protect/warning-dev-guidance)); Android 15 redacts notifications with detected one-time codes ([Android 15](https://developer.android.com/about/versions/15/behavior-changes-all#otp-redaction)); a listener sees nothing posted before it was enabled ([android-capture](research/android-capture.md)). |
| SMS | Play restricts the SMS permissions to default SMS, Phone or Assistant handlers, with discretionary exceptions ([Play SMS policy](https://support.google.com/googleplay/android-developer/answer/10208820)); Play Protect blocks sideloaded APKs declaring `READ_SMS`/`RECEIVE_SMS`. The research also infers that Pix alerts are normally app push notifications, not SMS, and an SMS would not carry the id either ([android-capture](research/android-capture.md)). |

Statement files and the bank statement APIs without an id could still serve reconciliation, kept
out of the history. The research suggests a separate table keyed by OFX `FITID` or the bank's own
transaction id ([statement-files](research/statement-files.md)); the contract has no such table.

## 8. Bank by bank

The best path available today per institution, from the sections above. Receipts work everywhere
a receipt with the id can be shared: the Banco Central requires the id on every receipt (§3.1),
but the layout was surveyed only for the 14 banks in §3.2. Open Finance through an aggregator adds
unconfirmed entries in both directions wherever the aggregator reaches the institution. In the
last column, "Organizze" means the institution is among the 14 that Organizze connects through
Open Finance ([help page](https://ajuda.organizze.com.br/hc/pt-br/articles/34229891699475-Web-Conex%C3%A3o-Banc%C3%A1ria-O-que-%C3%A9-a-Conex%C3%A3o-Banc%C3%A1ria-no-Organizze));
it is evidence of Open Finance reach, not of any particular aggregator's coverage.

| Institution | Personal account | Company account | Open Finance evidence |
|---|---|---|---|
| Nubank | receipts (shared as images, so OCR) + Open Finance | same; no public API ([bank-apis-digital](research/bank-apis-digital.md)) | [Organizze](https://ajuda.organizze.com.br/hc/pt-br/articles/34229891699475-Web-Conex%C3%A3o-Banc%C3%A1ria-O-que-%C3%A9-a-Conex%C3%A3o-Banc%C3%A1ria-no-Organizze) |
| Itaú | receipts + Open Finance | API Pix webhook and `GET /pix` poller for inflows; receipts for outflows | Organizze |
| Bradesco | receipts + Open Finance | API Pix webhook and poller for inflows; Pix Transfers lookup for Pix sent through that API; receipts for the rest | Organizze |
| Banco do Brasil | receipts + Open Finance | API Pix webhook and poller for inflows; receipts for outflows (whether Extratos V2's unique id is the Pix id is unconfirmed) | Organizze |
| Caixa | receipts + Open Finance | receipts; API Pix receiving endpoints unconfirmed | Organizze |
| Santander | receipts + Open Finance | API Pix webhook and poller for inflows; receipts for outflows | Organizze |
| Inter | receipts (images) + Open Finance; whether a personal account can use the Empresas API is unconfirmed | canonical push from `extrato/completo` (both directions, id and counterparty) | Organizze |
| C6 Bank | receipts (images) + Open Finance | canonical push from the statement (id, no counterparty) + webhook; receipts fill the counterparty | Organizze |
| BTG Pactual | receipts (images) + Open Finance | receipts; API unconfirmed | Organizze |
| Mercado Pago | receipts + Open Finance | receipts; reports carry no id | Organizze |
| PagBank | receipts (images) | receipts; EDI fields unconfirmed | not confirmed |
| PicPay | receipts (text-layer PDF) + Open Finance | receipts | Organizze |
| Sicoob | API Pix webhook and poller + Pix Pagamentos for sent Pix (e-CPF certificate) + receipts | same with an e-CNPJ certificate | Organizze |
| Sicredi | receipts + Open Finance | API Pix webhook and poller; Multipag for Pix sent through it; receipts for the rest | Organizze |
| Efí | Efí Pro: API Pix webhook and poller + sent-Pix API | Efí Empresas: same | not confirmed |
| Stone | receipts (layout not surveyed); no personal account API found | receipts; statement has counterparty but no id | not confirmed |
| Asaas | canonical push from `/v3/pix/transactions` (CPF/MEI accounts) | same | not confirmed |
| Cora | — (company accounts only, per [Cora](https://developers.cora.com.br/)) | receipts; statement has counterparty but no id | not confirmed |
| Banco Original | receipts; Open Finance if it shares data (not confirmed) | same | not confirmed |
| Safra | receipts + Open Finance | same | Safra is a participant ([Safra](https://www.safra.com.br/sobre/open-finance.htm)) |

Sources for the API cells are in §4.5 and §6. For Efí, Stone, Asaas, Cora, Original and Safra the
receipt layout was not surveyed.

## 9. Prior art

From [prior-art](research/prior-art.md). The comparison covers public APIs and exports; what
other products store internally was not checked.

| Category | Examples | What they already do | Exposes the Pix id? |
|---|---|---|---|
| Personal finance apps | [Mobills](https://mobills.zendesk.com/hc/pt-br/articles/17287679665563-Como-integrar-sua-conta-banc%C3%A1ria-no-Mobills-via-Open-Finance-e-d%C3%BAvidas-frequentes), [Organizze](https://developers.organizze.com.br/), [Pierre](https://docs.pierre.finance/api-reference/rest/get-transactions.md), [Oinc](https://www.useoinc.com.br/), [Kinvo](https://suporte.kinvo.com.br/open-finance/articles/como-conectar-instituicoes-financeiras-via-open-finance) | multi-bank transactions through Open Finance (Kinvo mainly investments); Organizze has a REST API and a remote MCP server, Pierre has REST and MCP | no |
| Bank apps | [Santander](https://www.santander.com.br/blog/para-voce/integre-outros-bancos-novo-app-santander/), [Bradesco](https://banco.bradesco/cidadania-financeira/educacao-financeira/simuladores-jogos-e-ferramentas/meus-bancos/), [Itaú](https://www.itau.com.br/open-finance), [Nubank](https://nu.com/pt/sala-de-imprensa/consumidores/nubank-adiciona-ao-app-visualizacao-de-saldos-bancarios-de-outras-instituicoes-via-open-finance) | other banks' transactions (Santander, Bradesco) or balances (Itaú, Nubank) inside the app | no |
| Banco Central | [Registrato](https://www.bcb.gov.br/meubc/registrato) | Pix key report (current and deleted keys); no transaction history | no |
| Self-hosted tools | [Actual Budget](https://actualbudget.org/docs/transactions/importing/), [grana-mcp](https://github.com/glkwolff/grana-mcp), [financas](https://github.com/maurisilvestre/financas), [copiloto-financeiro](https://github.com/Botelho31/copiloto-financeiro), [pluggy-mcp-server](https://github.com/brunopedrazza/pluggy-mcp-server) | self-hosted budgets and local MCP servers (SQLite or Postgres) over Pluggy or OFX/CSV | no |
| Pix gateway | [Vintém](https://github.com/vintemhq/vintem) | self-hosted multi-bank receiving gateway with SQLite and MCP | handles ids for its own charges; not a history |
| B2B reconciliation | [Lerian Matcher](https://matcher.lerian.studio/pix), [DigitalPixHub](https://www.digitalpixhub.com/), [Celcoin](https://celcoin.com.br/articles/api-pix-conciliacao-bancaria-fintechs/) | match SPI extracts, bank statements and ledgers, or merchant charges, by `endToEndId` | yes, for the institution's or merchant's own flows |
| Receipt tools | [Gateway Labs validator](https://gateway-labs.com/ferramentas/validador-e2e-pix), [OpenPix receipt API](https://developers.openpix.com.br/docs/recibo/get-receipt-with-api), single-bank parsers | browser OCR and shape check; receipt by id for a merchant's own Pix | yes, narrowly |

Multi-bank aggregation and agent access to bank data are established. The research found no
product that combines these: a self-hosted, append-only history keyed by the Pix id, across every
account of one CPF or CNPJ, with refunds linked to their original Pix, the same Pix seen from two
own accounts kept as two entries under one id, a git-log style view, and a read-only export for
agents. That is a negative finding from public documentation. The same research names the cost:
no channel delivers every id from every bank automatically, and getting ids in is the hard part.
It also notes that remote MCP servers are now common among competitors; DREX's contract offers
an agent manifest and a read-only token, not MCP.

## 10. Not confirmed

**Identity (§1)**
- No Banco Central sentence says "autenticação" is unstandardized; the conclusion comes from its
  absence in the minimum receipt list ([e2e-id-anatomy](research/e2e-id-anatomy.md)).
- `rtrId` case sensitivity is inferred from the pattern.
- Whether a `D…` id can appear as the original id in a return of a return.
- No public lookup exists as far as published interfaces show; an unpublished one cannot be ruled
  out.
- [inference] A dynamic-QR `txid` is 26–35 alphanumeric characters, so a 32-character `txid` could
  in principle have the id's shape; whether this occurs on real receipts was not checked.

**Receipts (§3)**
- Nubank's PDF text layer and the block order of its outgoing receipts; Inter's PDF carrier; C6's
  and Mercado Pago's exact layouts (reconstructed) and Mercado Pago's carrier (PDF or image, text
  layer not checked); PagBank (one OCR sample); Sicredi's text layer;
  Caixa's Internet Banking layout; Sicoob's older layout; BTG's `AS CPF`/`LS CPF` prefixes
  ([receipt-layouts](research/receipt-layouts.md)).
- No bank was seen e-mailing a full receipt body; only BB's receipt mentions a notification.
- The MIME type each bank app emits when sharing ([android-capture](research/android-capture.md)).
- Whether the full 32-character id must be printed, or a shortened form is allowed
  ([pix-receipt-rules](research/pix-receipt-rules.md)).
- No numeric receipt retention period was found in the Pix rules.
- Whether any researched layout other than the one Itaú sample glues digits after a mask; that
  sample is a known gap in the contract's wildcard rule (§3.3).

**API Pix webhook (§4)**
- Retry policy, delivery semantics, timeouts and behaviour on non-`200` answers; certificate
  profile and rotation for the webhook channel; whether PSPs always send `txid` and `chave`; batch
  sizes; whether any PSP really sends `e2edId` instead of `endToEndId`
  ([bcb-pix-api](research/bcb-pix-api.md)).
- Maximum `GET /pix` window and retention; whether one credential's `GET /pix` mixes several
  accounts.
- Whether a PSP normalizes `//pix`.
- 2.11.0 final: only `2.11.0-rc1` was observed on 2026-12-07.
- Caixa's `GET /pix` and webhook; BB's certificate requirement for API Pix specifically; Itaú's
  endpoint details (portal under maintenance); C6's segment for the Pix API; BTG entirely; whether
  any of the five incumbents grants API Pix to personal accounts under a special contract.

**Open Finance (§5)**
- The frequency class of the transactions endpoints, and therefore their exact limits.
- Whether any real transmitter puts the `endToEndId` in `transactionId`.
- Whether 2.5.1 is formally the production version (it is the newest published one).
- The maximum determinate consent term in practice (one year in the Consents example; longer
  allowed since RC 7/2023; 12 months on Itaú's and Inter's pages).
- Where the `pagination-key` appears in responses; whether all transmitters default omitted dates
  to today; the `codeISPB` go-live date.
- Iniciador's fields; whether Meu Pluggy's free connector returns `paymentData`; whether Pluggy's
  `referenceNumber` equals the id; Openi4Devs' fill rates and whether it serves personal
  self-hosting; Belvo's `counterparty` coverage and its status and type values; Celcoin's, Klavi's
  and Lina's prices; which participant stands behind Openi4Devs ([aggregators](research/aggregators.md)).
- Whether the server validates `transactionDateTime` against the specification's exact
  millisecond pattern.

**Proprietary APIs (§6)**
- Inter's statement field names for direction, amount, time and refunds; whether a personal
  customer can hold an API-enabled Inter account; Inter and C6 pricing.
- Efí's sent-Pix webhook payload; Sicoob's sent-Pix response fields; Sicredi's amount and time
  fields; Asaas production pricing (the price page redirected to login); Santander's Transfers by
  Pix webhook content; Bradesco's sent-Pix webhook.
- Whether Asaas's refund rows carry the `D…` id in `endToEndIdentifier`.
- The numeric encoding and time zone of every amount and timestamp field in §6 not given in the
  notes.

**Not connectors (§7)**
- Whether any bank's OFX or CSV puts the id in a free-text field; Inter's CSV/OFX fields
  ([statement-files](research/statement-files.md)).
- A Banco Central norm that names and prohibits screen scraping; individual bank terms
  ([regulatory-perimeter](research/regulatory-perimeter.md)).
- Whether Android 15 redacts Pix notifications from Brazilian banks; whether restricted settings
  cover notification access ([android-capture](research/android-capture.md)).

**Bank by bank (§8)**
- Per-institution coverage of each aggregator; Open Finance reachability for PagBank, Efí, Stone,
  Asaas and Cora; whether Banco Original shares data through Open Finance (the research says
  "receipt/Open Finance source only" without a participation citation).

**Disagreements between notes**
- The id pattern: several notes ([receipt-layouts](research/receipt-layouts.md),
  [aggregators](research/aggregators.md), [statement-files](research/statement-files.md),
  [bank-apis-incumbents](research/bank-apis-incumbents.md)) quote an earlier contract pattern with
  a digits-only agent; [e2e-id-anatomy](research/e2e-id-anatomy.md) shows the catalog allows
  letters, and the contract now does.
- [prior-art](research/prior-art.md) says the `E`/`D` prefix is a convention the Banco Central does
  not enforce; [e2e-id-anatomy](research/e2e-id-anatomy.md) shows the SPI catalog's XSDs fix both
  prefixes. The API Pix schema alone does accept any 32 alphanumeric characters.
- [bank-apis-incumbents](research/bank-apis-incumbents.md) calls `2.11.0-rc1` the current release;
  [bcb-pix-api](research/bcb-pix-api.md) identifies `2.10.0` as stable and `2.11.0-rc1` as a release
  candidate.
- [bank-apis-incumbents](research/bank-apis-incumbents.md) suggests calling `GET /pix/{e2eid}` to
  obtain `pagador`; [bcb-pix-api](research/bcb-pix-api.md) finds no payer identity in the `Pix`
  object at all, only in the charge (`GET /cob/{txid}` `devedor`), when one exists.
- Consent duration: [open-finance-accounts-api](research/open-finance-accounts-api.md) versus
  [prior-art](research/prior-art.md), as in §5.4.
- OCR repair: [receipt-layouts](research/receipt-layouts.md) proposes a broader rule than the
  contract adopted (§3.3).

## 11. Polling received Pix

`server/scripts/poll-pix.ts` is the backstop for API Pix webhooks that were missed or never
registered. Several PSPs notify only Pix associated with a `txid`; the Banco Central API Pix
2.10.0 `GET {base}/pix` operation instead lists **received** Pix, including their refunds. The
poller pages through that operation and posts each page as `{"pix":[...]}` to the account's
DREX callback, `/v1/hooks/{ingest_token}/pix`. Item objects are forwarded unchanged, so PSP
extensions such as Cielo's `detalhesPagador` survive in DREX's `raw`.

The script is standalone Bun with no runtime dependencies. **The DREX server still makes no bank
calls.** The account holder runs the poller on the holder's own machine, with the holder's own
OAuth2 client-credentials grant and, where required, client certificate. No credential is sent to
DREX: the bank access token is used only for the bank, while the DREX callback carries only its
own ingest token in the path. Client secrets, the callback URL, and extra header/query values come
from environment variables or files, never command-line flags. Certificate and private-key paths
may be flags; their contents cannot be. The script supports PEM certificate/key/CA files through
Bun's `fetch` `tls` option. The API base, token endpoint and DREX webhook must use `https://`
unless the host is loopback (`localhost`, `127.0.0.0/8` or `::1`); there is no cleartext override.

First run (use values issued by the PSP, not these placeholders):

```sh
cd server
export DREX_POLL_CLIENT_SECRET='holder-client-secret'
export DREX_POLL_WEBHOOK_URL='http://127.0.0.1:8080/v1/hooks/drx_ingest_example'
bun run poll -- \
  --base-url 'https://pix.example.com/v2' \
  --token-url 'https://auth.example.com/oauth/token' \
  --client-id 'holder-client-id' \
  --from '2026-12-01T00:00:00Z' \
  --state "$HOME/.local/state/drex/pix-poll.json" \
  --cert "$HOME/.config/drex/bank-client.crt" \
  --key "$HOME/.config/drex/bank-client.key"
```

The callback environment variable may include or omit its final `/pix`. Later runs omit `--from`;
the script reads the state's `end`, starts ten minutes before it (`--overlap-minutes` changes the
margin), and ends at the current time unless `--to` is given. A future `--to` is capped at the
current time sampled once at start-up, with one stderr note, so state can never be poisoned by a
future watermark. It chunks requests into windows of at most `--window-hours 24`, starts at
`paginacao.paginaAtual=0`, and uses `parametros.paginacao.quantidadeDePaginas`. If that page
count is absent it never infers completion from a short page: it stops at the first empty page,
or once `quantidadeTotalDeItens` items have been seen when the bank reports that total.
`--max-pages` still bounds the loop. `--page-size` defaults to 100 and is capped at the
specification's 1000.

The state file is replaced atomically only after every page of a window has received a DREX 2xx
answer. A failed page exits non-zero without advancing that window; already committed earlier
windows remain committed. Inclusive boundaries and overlap can fetch an item again, which DREX
reports as `duplicate`, so re-running a window is safe. The token is cached for its advertised
lifetime and refreshed once after a bank `401`. `429` and `5xx` responses use bounded exponential
backoff and honour `Retry-After` up to `--max-retry-after` (default 300 seconds, also
`DREX_POLL_MAX_RETRY_AFTER`); a longer requested delay fails that request immediately instead of
sleeping without bound. Normal output is one line per window with DREX's `created`,
`duplicate` and `rejected` counts; errors never echo response bodies, tokens, secrets or callback
URLs. `--dry-run` performs the bank reads but posts nothing and leaves state untouched.

Exit code 0 means a clean run and 1 means a configuration, bank or delivery failure. If DREX
accepts a page but rejects items, the window still advances—re-polling cannot repair those
items—and the script prints `poll-pix: N item(s) rejected by DREX in window <from>..<to>` to
stderr. It processes all windows, then exits 2 if any window had rejected items.

Additional values are JSON objects in `DREX_POLL_HEADERS` (token and API requests) and
`DREX_POLL_QUERY` (`GET /pix` only). Append `_FILE` to read either object from a file.
`DREX_POLL_TOKEN_HEADERS` overrides the token headers (`{}` means none), and
`DREX_POLL_TOKEN_QUERY` adds token-only query parameters. For example, Banco do Brasil's app key
stays off the command line:

```sh
export DREX_POLL_QUERY='{"gw-dev-app-key":"app-key-issued-by-bb"}'
```

`--token-auth basic|body|none` (or `DREX_POLL_TOKEN_AUTH`) selects exactly one OAuth2 client
authentication method. `basic`, the default when a secret is configured, sends only HTTP Basic
and omits both client fields from the form. `body` sends `client_id` and `client_secret` in the
form with no Authorization header. `none`, the default without a secret, sends only `client_id`
in the form for certificate-only flows. Basic and body modes require a configured secret; the
script never combines Basic with form client authentication.

`--scope` defaults to `pix.read`; pass `--scope=` when the PSP issues a token without a scope.
`--pix-path` changes the appended list path for a nonstandard prefix. Run `bun run poll -- --help`
for every option and environment variable.

### Grounded PSP configuration notes

The table uses the 2026-12-08 API Pix 2.10.0 specification and the reconnaissance values in
`_banks.json`; `unknown` means the recon found no grounded value. URLs below are production unless
marked otherwise. A scope of `pix.read` means that scope occurs in the documented catalogue, not
that every onboarding grant includes it. **The poller was tested against the specification and a
local stand-in bank, not against a live bank.** The deviations therefore require validation with
the holder's own PSP and credentials; custom flows called out below are not implemented by the
generic client-credentials script.

| PSP | API base | Token URL | Scope | Certificate need | Known deviations / configuration notes |
|---|---|---|---|---|---|
| Itaú | `https://secure.gateway.api.itau/pix_recebimentos/v2` | `https://sts.itau.com.br/api/oauth/token` | unknown | mTLS on token and API; Itaú-issued dynamic `.crt`/`.key` | `x-itau-apikey`, correlation/flow headers; `txidPresente` uses lowercase `i`; no `finalidadeMED`; page-size maximum unknown |
| Bradesco | `https://qrpix.bradesco.com.br/v2` | `https://qrpix.bradesco.com.br/auth/server/oauth/token` | unknown | mTLS on token and API; production A1 | Payer fields and `devolucoes[].natureza`; its OAS wrongly declares `parametros` as an array; page-size maximum unknown |
| Banco do Brasil | `https://api-pix.bb.com.br/pix/v2` | `https://oauth.bb.com.br/oauth/token` | `pix.read` (documented catalogue) | A1 ICP-Brasil; API mTLS required, token mTLS unknown | `gw-dev-app-key` is a **query** parameter; scope is mandatory and space-separated |
| Santander | `https://trust-pix.santander.com.br/api/v1` | `https://trust-pix.santander.com.br/oauth/token` | `pix.read` (documented catalogue) | mTLS on token and API; A1 ICP-Brasil full chain | `inicio` and `fim` must be on the same calendar date; page-size maximum unknown; exact token URL differs across documents |
| Caixa | `https://api.caixa.gov.br:8443/servicos-bancarios/requisicoes/pix-automatico` | `https://loginservicos.caixa.gov.br/auth/realms/internet/protocol/openid-connect/token` | unknown | unknown for token and API | `apikey` header plus Bearer; no numeric GET rate limit published; retention and maximum window unknown |
| Sicoob | `https://api.sicoob.com.br/pix/api/v2` | `https://auth.sicoob.com.br/auth/realms/cooperado/protocol/openid-connect/token` | `pix.read` (documented catalogue) | mTLS on token and API; ICP-Brasil A1 e-CPF/e-CNPJ | Certificate flow has no client secret; `client_id` header on API calls; 5 requests/second |
| Sicredi | `https://api-pix.sicredi.com.br/api/v2` | `https://api-pix.sicredi.com.br/oauth/token` | `pix.read` (documented catalogue) | mTLS on token and API; Sicredi-issued certificate and full chain | Pagination is documented at the root rather than under `parametros` (the script accepts both); daily queries recommended; page-size maximum unknown |
| Banrisul | `https://mtls-api.banrisul.com.br/pix/api-mtls` | `https://mtls-api.banrisul.com.br/auth/oauth/v2/token` | `pix.read` (documented catalogue) | mTLS on token and API; Banrisul-issued certificate from CSR | Standard ten query parameters; manual example is a 30-day window but gives no maximum; page-size maximum unknown |
| BNB | unknown | unknown | `pix.read` is the standard subset; granted subset unknown | API mTLS; token mTLS unknown; e-CNPJ public key | Default plan 100 calls/hour; production and sandbox bases, token URL, maximum window and retention unknown |
| Safra | `https://api.pix.safra.com.br/pix/v2` | unknown | unknown | mTLS observed on token and API; accepted production CAs contract-defined | Private manual unavailable; even the existence and parameters of `GET /pix` are unconfirmed; unauthenticated HML returns placeholder `{}` |
| BV | `https://pix.bancobv.com.br/v2` (production base ambiguous in recon) | `https://apige-uat-sbx.bancobv.com.br/auth/oauth/v2/mtls/token-jwt` (sandbox; documented path returned 404) | unknown; documented values are placeholders | mTLS on token and API; CA/profile unknown | `client_id`/`client_secret` headers and `taxIdNumber`; production token URL and real scope catalogue unknown |
| Cielo | `https://api-mtls.cielo.com.br/cielo-pix/v1` | `https://api2.cielo.com.br/v2/oauth/access-token` | unknown | Production token/API mTLS; sandbox does not require mTLS | `detalhesPagador` occurs only in list items; no `finalidadeMED`; maximum window and retention unknown |
| Efí | `https://pix.api.efipay.com.br/v2` | `https://pix.api.efipay.com.br/oauth/token` | `pix.read` (documented catalogue) | mTLS on token and API; Efí-issued P12/PFX | Convert the P12/PFX to PEM cert/key for this script; only window and pagination filters are re-documented; other accepted filters unverified |
| Inter | `https://cdpj.partners.bancointer.com.br/pix/v2` | `https://cdpj.partners.bancointer.com.br/oauth/v2/token` | `pix.read` (documented catalogue) | mTLS on token and API; Inter-issued `.crt`/`.key` | `x-conta-corrente`; `txId` has capital `I`; only API Cob/CobV or IBPJ QR receipts are promised; 120 requests/minute |
| C6 | `https://baas-api.c6bank.info/v2/pix` | `https://baas-api.c6bank.info/v1/auth/` | `pix.read` (documented catalogue) | mTLS on token and API; C6-issued `.crt`/`.key` | Standard list parameters; 60 requests/minute per API key; its separate webhook envelope is irrelevant to polling |
| PagBank | `https://secure.api.pagseguro.com` | `https://secure.api.pagseguro.com/pix/oauth2` | `pix.read` (documented catalogue) | mTLS on token and API; PagBank-issued `.pem`/`.key` | Use `--pix-path /instant-payments/pix`; list omits payer data; collection example has a 32-hex-character id that DREX may reject |
| Ailos | `https://pixcobranca.ailos.coop.br/ailos/pix-cobranca/api/v1` | `https://pixcobranca-h.ailos.coop.br/qa/ailos/pix-cobranca/api/v1/client/connect/token` (homologation; production host equivalent) | `pix.read` (documented catalogue) | mTLS on token and API; certificate from an accepted AC | Custom `Client_Id`/`Client_Secret` token form and date-only `inicio`/`fim` are not the generic flow; `txId` capital `I`; comma-decimal and 32-hex examples may be rejected by DREX |
| Stone | `https://mtls.api.stone.com.br` (announced, not live) | `https://sdx.api.stone.com.br/auth/realms/payments/oauth2/token` (sandbox management token) | unknown | Sandbox no mTLS; announced production mTLS with Stone-signed certificate | TEF House partners only; consent plus transactional token is not implemented by this client-credentials script; sandbox pagination counts are strings, which the script accepts |

### Limits

- A bank that numbers pages from 1 rather than the specification's 0 is untested.
- A local clock ahead of the bank's clock by more than the configured overlap can miss items.

