# iugu — DREX reconnaissance

Research date: 2026-12-07. Read-only survey of iugu's official developer portal
(`dev.iugu.com`), its help center (`support.iugu.com`), the Banco Central Pix participant list,
the Open Finance Brasil participant directory, published receipt PDFs, and the aggregator
coverage snapshot in `banks/_aggregator-coverage.json`. No credentials were used and no
production API was called. Two receipt PDFs linked as examples in iugu's own API reference were
downloaded and converted with `pdftotext`; their text is quoted below.

**Scope note for the JSON.** `api_pix.offered` in `iugu.json` is `no` because the question
asks for the **Banco Central API Pix** standard; iugu does receive Pix and does have
webhooks and a received list, but through proprietary endpoints (detailed in §2).

**One-line answer.** iugu is a payment institution (ISPB `15111975`) that sells to companies;
a direct account is PJ-only, while PF accounts exist only as BaaS subaccounts opened by a CNPJ
platform. It has a broad proprietary Pix API but does **not** offer the Banco Central API Pix
contract (`/cob`, `/cobv`, `/pix`, `/webhook/{chave}`), OAuth scopes or mTLS. Its receipt and
transfer APIs do expose the `endToEndId`, and its webhooks plus receipt PDFs make a workable
canonical-push path for a company account.


---

## 1. Identity

| Item | Value | Source |
|---|---|---|
| Legal entity in the BCB Pix list | **IUGU IP S.A.** | BCB, *Lista de participantes ativos do Pix*, CSV published 2026-12-07, row `670`: `670;IUGU IP S.A.;15111975;15.111.975/0001-64;Instituição de Pagamento;Sim;Direta;Facultativa;Provedor de Conta Transacional;Não;Não` — <https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv> |
| ISPB | **15111975** | same BCB row; also `server/data/participants.json` in this repo (`{"ispb":"15111975","name":"IUGU IP S.A."}`) |
| CNPJ | **15.111.975/0001-64** | same BCB row; receipt PDF prints `CNPJ 15.111.975/0001-64` |
| COMPE | **401** | receipt PDF prints `Banco 401 - IUGU IP S.A.` |
| Legal name used in Open Finance and BaaS | **IUGU INSTITUICAO DE PAGAMENTO S.A.** | Open Finance Brasil participant directory, organisation `f1f45e74-57da-43d0-b246-fbb29e348661`, `RegistrationNumber` `15111975000164` — <https://data.directory.openbankingbrasil.org.br/participants>; BaaS FAQ: “a Instituição Prestadora de Serviços BaaS é a **iugu Instituição de Pagamento S.A.**” — <https://support.iugu.com/hc/pt-br/articles/59085992952347-Banking-as-a-Service-e-Resolu%C3%A7%C3%A3o-Conjunta-n%C2%BA-16-2025> |
| Nature | Payment institution authorised by the BCB; authorisation published in the DOU on 2020-08-27 | <https://support.iugu.com/hc/pt-br/articles/360048864931-A-iugu-%C3%A9-regulada-pelo-Banco-Central> |
| Customer segments | **Company (PJ) only for a direct account**; PF and PJ exist only as BaaS subaccounts (“Parceiro de Negócio”) opened by a CNPJ-holding master | “**Cadastro somente em Pessoa Jurídica**” — <https://support.iugu.com/hc/pt-br/articles/201531709-O-que-%C3%A9-necess%C3%A1rio-para-come%C3%A7ar-a-usar-iugu>; “Conta digital … **Disponível para PF e PJ, sempre vinculada a empresas com CNPJ**” — <https://www.iugu.com/banking-as-a-service>; BaaS FAQ §5: the Parceiro de Negócio is “a pessoa física ou jurídica que possui uma Subconta na iugu” — <https://support.iugu.com/hc/pt-br/articles/59085992952347-Banking-as-a-Service-e-Resolu%C3%A7%C3%A3o-Conjunta-n%C2%BA-16-2025> |

**Segment note for the JSON.** `segments.personal` is `false` because a private individual
cannot open or contract an iugu account directly (“Cadastro somente em Pessoa Jurídica”). The
BaaS product does allow **PF subaccounts**, but they are opened by a CNPJ-holding master and the
PF has no own API token; that is why the table lists PF under the BaaS qualifier while the JSON
records the direct customer segment as company-only. If the consumer counts BaaS end-users as
“served”, `personal` would be `true`; the source for both readings is the row above.

**Naming note.** The BCB Pix list still publishes `IUGU IP S.A.`, while the receipt prints the
same CNPJ as `IUGU IP S.A.` and the Open Finance directory publishes
`IUGU INSTITUICAO DE PAGAMENTO S.A.`. These are the same CNPJ root `15111975`, hence the same
ISPB. Do not treat them as two institutions. The company has no second Pix ISPB in the BCB list;
Juno, acquired in 2022, does not appear as a separate Pix participant in the 2026-12-07 CSV.

**MEI.** No official page says MEI is excluded; MEI is a PJ with a CNPJ. The onboarding article
requires a PJ registration, which a MEI has. iugu does not publish a MEI-specific product or
limit, so “MEI accepted” is plausible but **not explicitly confirmed** (see Unverified).

---

## 2. Banco Central API Pix (receiving side)

### 2.1 Is the BCB API Pix offered?

**No.** iugu's developer reference has no `/cob`, `/cobv`, `/pix` or `PUT /webhook/{chave}`
surface. Its Pix receiving surface is proprietary:

| Product | Endpoint / mechanism | Source |
|---|---|---|
| Enable Pix on an iugu payment account | `PUT /v1/payments/pix` with `{"enable":true}`; creates an EVP key at the BCB | <https://dev.iugu.com/reference/baas-ativar-desativar-pix>; help center: “ao habilitar o recebimento de faturas com Pix, será criada uma chave aleatória no BACEN” — <https://support.iugu.com/hc/pt-br/articles/23601828913051-Pix-como-meio-de-pagamento-nas-cobran%C3%A7as> |
| Charge a customer with Pix | `POST /v1/invoices` with `payable_with:["pix"]`; the response has a `pix` object with `qrcode`, `qrcode_text`, `status`, `payer_cpf_cnpj`, `payer_name`, `end_to_end_id`, `end_to_end_refund_id`, `account_number_last_digits` | <https://dev.iugu.com/docs/realizar-cobran%C3%A7a-com-pix-por-api>; schema in <https://dev.iugu.com/reference/listar-faturas> |
| Static QR deposit into the iugu account | `POST /v1/static_qr_codes/` with optional `amount_cents` and `description` | <https://dev.iugu.com/reference/baas-criar-qr-deposito> |
| Receive a Pix to the account’s key | `deposit.pix_status_changed` webhook and `GET /v1/deposits` | <https://dev.iugu.com/docs/gatilhos-deposito>; <https://dev.iugu.com/reference/listar-dep%C3%B3sitos> |
| List Pix keys | `GET /v1/bank_account_pix_keys` | <https://dev.iugu.com/reference/baas-listar-chaves-pix> |

There is **no** `GET /pix` and no `PUT /webhook/{chave}`. The closest pollers are
`GET /v1/deposits` (received deposits) and `GET /v1/invoices` (Pix-paid invoices).

### 2.2 Who may use it, and how credentials are obtained

- **Company accounts only** for a direct relationship: “Cadastro somente em Pessoa Jurídica”
  (<https://support.iugu.com/hc/pt-br/articles/201531709-O-que-%C3%A9-necess%C3%A1rio-para-come%C3%A7ar-a-usar-iugu>).
  A PF can only be a BaaS subaccount holder under a CNPJ master; the API token belongs to the
  master/subaccount, not to the individual.
- **Opening**: click “Quero contratar” on iugu.com, fill in company data, validate a mobile
  number; iugu then contacts the applicant. A bank domicile must be registered and is approved
  in **24–48 h**. Pix receiving itself is enabled in the panel and is **immediate, with no
  credit analysis**: “Não é necessário aguardar nenhuma análise” — same help article.
- **API token**: create in Alia (`Configurações > Integração via API > Novo`), choosing
  `live`, `test` or `master`. Creating a token **requires RSA** and **administrator approval**;
  until approved, calls return `401`. Tokens are valid for **90 days** and cannot be renewed.
  Source: <https://dev.iugu.com/docs/tokens-de-autenticacao>.
- **Authentication on calls**: HTTP Basic (`Authorization: Basic base64(api_token + ":")`),
  Bearer, or `api_token` query parameter. There are **no OAuth scopes** and **no mTLS client
  certificate**. Source: <https://dev.iugu.com/reference/autentica%C3%A7%C3%A3o>.
- **RSA**: only required for sensitive endpoints (Pix/TED out, withdrawals, internal transfers,
  account creation, API-token creation). Generate a 2048-bit RSA key, sign the raw request body
  with SHA-256, base64 it, and send `Request-Time` plus `Signature: signature=...`.
  Source: same auth page, sections “Autenticação com Assinatura RSA” and the OpenSSL commands.
- **Sandbox**: iugu has a **Modo Teste** and a `test_api_token`. Pix invoices can be paid in test
  mode by reading the QR code or pasting the copy-and-paste code, with no real money movement;
  boleto cannot be tested. Source: <https://support.iugu.com/hc/pt-br/articles/360051259552-Como-simular-um-pagamento-via-Pix>;
  <https://support.iugu.com/hc/pt-br/articles/214223243-Como-realizar-pagamentos-em-modo-de-teste>.
  Pix key/deposit/outbound operations are production-only in the documentation: the financial
  statement says “Somente em modo produção há movimentação de saldo”, and the key-list endpoint
  returns “Apenas disponível para o ambiente produção” for test credentials.
  Sources: <https://dev.iugu.com/reference/baas-extrato-financeiro>;
  <https://dev.iugu.com/reference/baas-listar-chaves-pix>.

### 2.3 Webhook registration and authentication

- **Registration**: panel `alia.iugu.com > Configurações > Integrações > Comunicação via Gatilho`,
  or `POST /v1/web_hooks` with `{"event":"...","url":"https://...","authorization":"..."}`.
  A maximum of 30 triggers per account is documented. Sources:
  <https://dev.iugu.com/docs/gatilhos>; <https://dev.iugu.com/reference/criar-gatilho>.
- **Body content type**: `application/x-www-form-urlencoded`, not JSON. Source:
  <https://dev.iugu.com/docs/gatilhos> (“As chamadas dos nossos gatilhos são enviadas com o
  cabeçalho `Content-Type` definido como `application/x-www-form-urlencoded`”).
- **Authentication**: no mTLS, no HMAC and no per-event signature. The only documented controls
  are (a) an optional static `authorization` value configured when creating the trigger, “para
  usar como ‘Basic Authentication’ na validação do recebimento dos gatilhos”
  (<https://dev.iugu.com/reference/criar-gatilho>), and (b) an outbound source IP for firewall
  allowlisting: **`98.82.243.132`**, updated on 2025-08-04 from `54.207.210.151`
  (<https://dev.iugu.com/docs/gatilhos>). Treat this as **mixed** (optional static header plus
  optional IP allowlist), not as a cryptographic webhook signature.
- **Retry**: up to **40 attempts over about 30 minutes**: attempts 1–5 every 2 s, 6–25 every
  10 s, 26–40 every 2 min. Deliveries can repeat, so idempotency is required. Source:
  <https://dev.iugu.com/docs/gatilhos>.
- **Path suffix**: none. The customer supplies the full URL; there is no `/webhook/{chave}`
  convention and no fixed suffix. Source: same page.

### 2.4 Callback payloads and deviations from the BCB body

The BCB body is `{"pix":[{endToEndId, valor, horario, txid?, chave?, infoPagador?, devolucoes?}]}`.
iugu sends **one flat form-encoded event per call**, with fields named `event` and `data[...]`.
Concrete received-Pix events:

**A. Pix paid on an invoice — `invoice.status_changed`** (also `invoice.released` for the
settled/released event). Relevant fields:

| Field | Meaning | Example |
|---|---|---|
| `data[payment_method]` | must be `iugu_pix` for Pix | `iugu_pix` |
| `data[status]` | invoice status; filter `paid` | `paid` |
| `data[pix_end_to_end_id]` | “End To End ID Para transações Pix” | `E1234567820250908123456780R31T0L` in the split table; `c2403281-a401-496b-af0e-53b7e16ba207` (a UUID, not an e2e) in the status table |
| `data[payer_name]`, `data[payer_cpf_cnpj]` | payer identity | `Maria`, `12345678910` |
| `data[paid_cents]`, `data[paid_at]` | amount in cents, payment time | `100`, `2025-09-08T20:12:46.457Z` |
| `data[id]` | invoice id (not a Pix `txid`) | `1757E1D7FD5E410A9C563024250015BF` |
| `data[pix_end_to_end_refund_id]` | refund id on `invoice.refund` | `D1234567820250908123456780R31T0L` |

Sources: <https://dev.iugu.com/docs/gatilhos-fatura> (sections “Mudança de Status da Fatura”,
“Reembolso de Fatura”, “Fatura liberada”, “Mudança de Status do Split”).
The invoice object itself exposes the same id as `pix.end_to_end_id`
(<https://dev.iugu.com/reference/listar-faturas>).

**B. Pix deposited to the account/key — `deposit.pix_status_changed`**:

| Field | Meaning | Example |
|---|---|---|
| `deposit_id` | iugu deposit id | `B123F45G6HI789JKL012MNO345P678QR` |
| `status` | `accepted` / `refunded` | `accepted` |
| `amount_cents` | integer cents | `1000` |
| `deposit_type` | `pix` / `qrcode` / `ted` | `pix` |
| `sender_ispb`, `sender_compe`, `sender_bank_name` | payer’s bank | `12345678`, `001`, `Banco Alpha` |
| `sender_bank_branch`, `sender_bank_account` | payer’s branch/account | `1234`, `987654321` |
| `sender_name`, `sender_cpf_cnpj` | payer identity | `João Silva Oliveira`, `12345678901` |
| `receiver_*` | payee identity and bank | `IUGU IP S.A.`, ISPB `15111975` |
| `transfered_at`, `accepted_at` | times | `2024-12-16T12:00:00.000Z` |
| `description`, `qr_code_id`, `qr_code_description` | free text / QR reference | `Transferência via PIX` |
| `statement_identifier` | “Identificador do extrato” — **not documented as the e2e** | `A123456789202412161200ZXY9WUVT` |

Source: <https://dev.iugu.com/docs/gatilhos-deposito>.

**Deviations to encode in DREX** (all evidenced by the two sources above and
<https://dev.iugu.com/docs/gatilhos>):

1. **No JSON envelope and no `pix` array.** The body is form-urlencoded, one event per call;
   fields arrive as `event` plus `data[...]` keys.
2. **No `endToEndId` at item root.** For invoices it is `data[pix_end_to_end_id]`; for deposits
   the documented field is `statement_identifier`, not `end_to_end_id`; for outgoing transfers
   it is `statement` in the webhook and `end_to_end_id` in the REST resource.
3. **Amount is integer cents** (`paid_cents`, `amount_cents`, `total_paid_cents`), not the
   decimal string `valor`.
4. **Time is ISO-8601** (`paid_at`, `transfered_at`, `accepted_at`, `done_at`), not
   `horario.liquidacao`.
5. **Payer identity replaces `infoPagador`**: `payer_name` + `payer_cpf_cnpj` (invoice) or
   `sender_name` + `sender_cpf_cnpj` + `sender_ispb` + `sender_bank_name` (deposit). There is no
   free-text `infoPagador`.
6. **No `txid`, `chave`, `componentesValor` or `devolucoes[]`.** Refunds are separate events
   (`invoice.refund` with `pix_end_to_end_refund_id`, or a `refunded` deposit status), not an
   array inside the received-Pix body.
7. **Event filtering is mandatory.** `invoice.status_changed` fires for any status change, not
   only payment; filter `data[status] == "paid"` and `data[payment_method] == "iugu_pix"`.
   `invoice.released` is the “fully paid and released” event but is **live_mode only**.
8. **No fixed callback path suffix**, no per-key webhook, and no BCB-style `PUT /webhook/{chave}`;
   registration is per event via `POST /v1/web_hooks`.

**Documentation defect to handle defensively.** The `invoice.status_changed` table gives the
`pix_end_to_end_id` example as a UUID (`c2403281-a401-496b-af0e-53b7e16ba207`), while the split
table and the receipt PDFs show a 32-character `E…` id. Do not reject the field solely because
the doc example is wrong; validate it against the contract’s e2e pattern and quarantine
non-conforming values.

### 2.5 Received-Pix list endpoint

**Yes, `GET /v1/deposits`** lists received deposits (Pix, QR code and TED). Parameters are only
`limit` (max **1,000**, default 100) and `start` (offset); **no date filter and no documented
retention window** are published. Source: <https://dev.iugu.com/reference/listar-dep%C3%B3sitos>.
The returned object has `id`, `status`, `deposit_type`, `created_at`, `updated_at`,
`amount_cents`, `accepted_at`, `transfered_at`, `rejected_at`, receiver branch/account/name,
`sender_account_bank` (ISPB), `sender_account_branch`, `sender_account_number`,
`sender_name`, `sender_document_number`, `sender_document_type`, `account_id`, `amount`, and
`receipt_url`. It has **no `end_to_end_id` and no `statement_identifier`**. `GET /v1/deposits/{id}`
returns the same shape. The `receipt_url` is the only documented field that leads to a receipt
carrying the deposit’s `E…` id; the list response itself does not expose it.

For Pix-paid invoices, `GET /v1/invoices` supports `created_at_from/to`, `paid_at_from/to`,
`limit` (max 100), `start`, and returns the `pix` object with `end_to_end_id`. Source:
<https://dev.iugu.com/reference/listar-faturas>.

---

## 3. Pix sent by the account holder

### 3.1 API

iugu exposes a proprietary **PIX/TED Out** API, not a BCB payment-initiation API:

- `POST /v1/transfer_requests` with `transfer_type: "pix" | "ted" | "institucional"`, `amount_cents`, optional `scheduled_date`, `description`, `external_reference`, `conciliation_id`, and a `receiver` object. For a Pix by key: `receiver.pix = {"type":"cpf|cnpj|email|phone|evp","key":"..."}`; for a Pix to a bank account: `receiver.name`, `receiver.cpf_cnpj`, `receiver.bank = {ispb, branch, account, account_type}`.
  Source: <https://dev.iugu.com/reference/baas-pix-ted-out>.
- The request must carry a fresh RSA signature: `Request-Time` and `Signature: signature=<base64>` headers. Source:
  <https://dev.iugu.com/docs/transfer%C3%AAncia-para-terceiros>; <https://dev.iugu.com/reference/autentica%C3%A7%C3%A3o>.
- The `202` response includes **`end_to_end_id`**, `transfer_request_id`, `created_at`,
  `amount_cents`, `transfer_type`, `external_reference`, `receipt_url`, `status`:

```json
{
  "transfer_request_id": "00000000000000000000000000000000",
  "created_at": "2023-02-15T21:50:45-03:00",
  "amount_cents": 2,
  "transfer_type": "pix",
  "end_to_end_id": "E15111975202302160050xxxxxxxxxxx",
  "external_reference": "T002",
  "receipt_url": "third-party upload (URL withheld)",
  "status": "done"
}
```

Source: <https://dev.iugu.com/reference/baas-pix-ted-out> (response example).

### 3.2 Webhooks

Register with `POST /v1/web_hooks` (same generic mechanism as §2.3). Documented events:

| Event | When | E2E field | Other fields |
|---|---|---|---|
| `transfer_request.status_changed` | any status change (Pix or TED) | `statement` — “Identificador de transação”; examples include `STR12345678910111213` and `X1234567892023102318abcd4533c254` | `transfer_request_id`, `transfer_status` (`pending`, `processing`, `rejected`, `refunded`, `done`, `error`), `amount_cents`, `transfer_type`, `conciliation_id`, sender/receiver identity and bank, `receiver_ispb`, `receiver_pix_key`, `done_at`, `rejected_at`, `rejection_reason` |
| `transfer_request.pix_status_changed` | Pix-only status change | `statement` — example `X1234567892023102318abcd4533c254` | same shape, Pix-specific |
| `transfer_request.done` | success | `statement` — example `E17111983202411235956e6a398c2f` | `done_at`, `receiver_*`, `sender_*` |
| `transfer_request.rejected` | rejection | `statement` — example `E16122185202512122105cd37ge4c3f` | `rejection_reason`, `rejected_at` |

Source: <https://dev.iugu.com/docs/gatilhos-pix-ted-out>. The field is called `statement`, not
`end_to_end_id`; its examples are mostly `E…` ids but the documentation also prints an `X…`
value, so validate before using it as the key.

### 3.3 Lookup and history

- `GET /v1/transfer_requests/{id}` returns the transfer resource with **`end_to_end_id`**,
  `status`, `transfer_type`, `amount_cents`, `amount`, `created_at`, `updated_at`,
  `executed_at`, `rejected_at`, `receipt_url`.
  Source: <https://dev.iugu.com/reference/baas-consultar-comprovante-de-pix-ted-out>.
- `GET /v1/transfer_requests/` lists the account’s third-party transfer receipts. Parameters:
  `limit` (max 100), `start`, `query` (required by the OpenAPI; “valor, chave Pix ou banco”),
  `sortBy` (`amount_cents` or `executed_at`), `created_at_from/to`, `updated_at_from/to`.
  The documented 200 example includes **`end_to_end_id`**, `status`, `transfer_type`,
  `amount_cents`, `amount`, `created_at`, `updated_at`, `executed_at`, `receipt_url`.
  Source: <https://dev.iugu.com/reference/baas-listar-comprovantes-de-pix-ted-out>.
- **History is listable**, not only lookup by an id you already hold, and the list carries the
  e2e. There is no documented maximum date window or retention; the filters are optional and
  pagination is `limit` + `start`.

### 3.4 Who may send

Company accounts only. Pix Out is gated by iugu’s security analysis and must be contracted
through a support ticket: “A utilização do Pix de Saída … está condicionada a uma análise de
segurança. Para contratar, entre em contato com o nosso time de atendimento por meio da
abertura de um ticket.” Daily/monthly limits are set by the fraud team; there is a night cap of
**R$ 1,000.00 between 22:00 and 06:00**. Source:
<https://support.iugu.com/hc/pt-br/articles/8859920448283-Pix-de-Sa%C3%ADda>.

---

## 4. Statement (extrato) API

### 4.1 Account financial statement

`GET /v1/accounts/financial` (the BaaS account statement) accepts `year`, `month`, `day`,
`limit` (max **1,000**, recommended 100), `start`, and `hl` (`en` or `pt-BR`). It returns:

```json
{
  "transactions": [{
    "amount": "R$ 1,00",
    "type": "credit",
    "description": "Pagamento recebido: Fatura #4C6A54F52FF04A969A9170ABA3C9C710",
    "entry_date": "2024-04-08",
    "reference": "4C6A54F52FF04A969A9170ABA3C9C710",
    "reference_type": "Invoice",
    "account_id": "27016E1AD888499A98994E781B6C3762",
    "transaction_type": "misc",
    "invoice_email": "js@email.com",
    "customer_name": null,
    "amount_cents": "100.0",
    "balance": "R$ 2,61",
    "balance_cents": "261.0",
    "customer_ref": "js@email.com",
    "payer_name": null
  }],
  "initial_balance": {"amount": "R$ 1,61", "amount_cents": "161.0", "entry_date": "2024-03-31"},
  "initial_date": "2024-03-31T00:00:00-03:00",
  "final_date": "2024-04-30T13:12:04-03:00",
  "transactions_total": 4
}
```

Source: <https://dev.iugu.com/reference/baas-extrato-financeiro>.

**It does not carry the `endToEndId`.** It also does not carry the counterparty document or the
counterparty ISPB/bank: only `payer_name` and `customer_name` (both nullable), plus a free-text
`description` and an invoice `reference`. `reference_type` is e.g. `Invoice`. A Pix row can be
recognised only from `description`/`transaction_type` text, not from a typed Pix field.

### 4.2 Other statement endpoints

| Endpoint | What it returns | E2E / counterparty |
|---|---|---|
| `GET /v1/accounts/financial` | account movements, year/month/day filters | no e2e; partial name only |
| `GET /v1/accounts/financial/settled` | settled transactions and pending/effected payments for one `date` (must be ≤ yesterday), production only | no e2e documented; `transactions` schema is empty in the OpenAPI, `payments.*` has `destination_document`, `destination_branch`, `destination_account` |
| `GET /v1/accounts/invoices` | invoice statement by `year`, `month`, `status` | no e2e; `customer_name`/`customer_email`, no document/ISPB |

Sources: <https://dev.iugu.com/reference/extrato-financeiro> (same `/accounts/financial`);
<https://dev.iugu.com/reference/extrato-consolidado-de-liquidados>;
<https://dev.iugu.com/reference/extrato-de-faturas>.

### 4.3 Who may use it and history depth

The statement requires the `live_api_token` of the subaccount or master account; it is a company
feature. The panel exposes “Extrato Detalhado” in XLS/CSV/OFX, and the help center says panel
reports can be extracted in **maximum 90-day intervals**. The API itself documents year/month/day
parameters but **no retention limit**; do not assume 90 days applies to the API. Sources:
<https://dev.iugu.com/reference/baas-extrato-financeiro>; <https://support.iugu.com/hc/pt-br/articles/201752073-Quais-tipos-de-relat%C3%B3rios-a-iugu-disponibiliza>.

---

## 5. Receipts

### 5.1 Published sample PDFs (text layer confirmed)

iugu’s own API reference publishes two `receipt_url` examples under `comprovantes.iugu.com`.
Both URLs returned `HTTP/2 200`, `content-type: application/pdf`, a one-page PDF 1.4 produced by
Prawn, with embedded `MuseoSans-500` / `MuseoSans-300` TrueType fonts and Unicode maps. They are
real, public, downloadable sample receipts, not mock HTML:

| Sample | URL | SHA-256 |
|---|---|---|
| Pix Out (transfer to a third party) | third-party upload (URL withheld) | `3f201df9188b18e5970c237c50b296afe5366d2b7b5eb977273a714bbcfd833a` |
| Pix/QR deposit received | third-party upload (URL withheld) | `44e7c2157baa2b83b1992d1edf1bbd8e2466471e26738759589d68a32506a73a` |

`pdftotext -layout` yields:

```text
                 Comprovante de transação bancária

Situação
Efetivado

Realizado em
15 de Fevereiro de 2023, 21:50

Valor
R$ 0,02

Tipo de Transferência
Pix

Nome do Depositante
Tech Test

CNPJ
15.111.975/0001-64

Banco
401 - IUGU IP S.A.

Nome do Favorecido
CICLANO DE TAL

CPF
***.000.000-**

Banco
323 - Mercado Pago

Chave Pix
00000000000

Número de controle
E15111975202302160050xxxxxxxxxxx

Número de autenticação
00000000-0000-0000-0000-000000000000-000000
```

```text
                 Comprovante de transação bancária

Situação
Aceito

Aceito em
22 de Fevereiro de 2024, 14:12

Valor
R$ 0,50

Tipo de Depósito
Qr Code

Nome do Depositante
FULANO DE TAL

CPF
***.000.000-**

Banco
380 - Picpay

Nome do Favorecido
IUGU INSTITUICAO DE PAGAMENTO S.A.

CNPJ
15.111.975/0001-64

Banco
401 - IUGU IP S.A.

Número de controle
E22896431202402221712xxxxxxxxxxx

Número de autenticação
00000000-0000-0000-0000-000000000000-000000
```

**Label.** The e2e is printed as **“Número de controle”**, full 32 characters, with no
“EndToEndID” wording and no truncation. **“Número de autenticação” is not the e2e**; it is the
iugu receipt token/UUID (and it matches the last path segment of the `receipt_url`). A parser
that treats “Número de autenticação” as the id will store the wrong value.

**Counterparty fields.** “Nome do Depositante” / “Nome do Favorecido”, “CPF” or “CNPJ” (masked
or full), “Banco” as COMPE + name (e.g. `401 - IUGU IP S.A.`), and “Chave Pix” on the outgoing
receipt. There is no ISPB printed on the receipt; only the COMPE code and bank name.

### 5.2 How the receipt is shared

- **App**: the iugu App has a Pix area with “Extrato”; the consumer blog says a Pix receipt can
  be “visualizar, baixar em PDF ou compartilhar”, and that the PDF is the second-copy format.
  Sources: <https://support.iugu.com/hc/pt-br/articles/21592080914203-Pix-no-iugu-App-Conhe%C3%A7a-todas-as-funcionalidades>;
  <https://www.iugu.com/blog/comprovante-de-pix>.
- **Panel**: withdrawals have an explicit “Ver Comprovante” action and the page can be printed
  to PDF; this is documented for *saques*, not for every Pix. Source:
  <https://support.iugu.com/hc/pt-br/articles/7490674854299-Como-emitir-um-Comprovante-de-Saque>.
- **API**: the `receipt_url` returned by Pix Out (`POST/GET /transfer_requests`) and by
  `GET /deposits` is a public bearer URL to the PDF. It is how a script gets the receipt
  without the app. Sources: <https://dev.iugu.com/reference/baas-pix-ted-out>;
  <https://dev.iugu.com/reference/listar-dep%C3%B3sitos>.

### 5.3 E-mail

iugu documents a transactional e-mail identifier **`invoice_receipt`** in
`GET /v1/emails/supported_emails`, alongside `invoice_reminder`, `invoice_due`,
`invoice_canceled`, `invoice_refund`, etc. Source:
<https://dev.iugu.com/reference/listar-emails-dispon%C3%ADveis>. The help center documents
transactional e-mails/SMS being enabled per event in the panel or via `POST /v1/emails`
(<https://dev.iugu.com/docs/e-mails-transacionais>). This is evidence that iugu can e-mail an
**invoice receipt**; the documentation does not show the template body, and it does not say
whether a Pix **transfer** (as opposed to an invoice payment) triggers an e-mail with the PDF.
See Unverified.

### 5.4 Cross-reference to the repo

`docs/research/receipt-layouts.md` does **not** contain iugu (grep over the file finds no
`iugu`). This section is a new layout, not a copy. It should be added there if the corpus is
updated.

---

## 6. Open Finance

### 6.1 Is iugu a data transmitter for accounts?

**No.** The Open Finance Brasil participant directory lists iugu as an active organisation
(`IUGU INSTITUICAO DE PAGAMENTO S.A.`, CNPJ `15111975000164`, organisation
`f1f45e74-57da-43d0-b246-fbb29e348661`) with one authorisation server
(`https://api.iugu.linaob.com.br`, discovery document at
`https://api.iugu.linaob.com.br/.well-known/openid-configuration`). Its `ApiResources` are:

- `payments-consents` 5.0.0
- `payments-pix` 5.0.0
- `payments-pix-recurring-payments` 2.2.0
- `payments-recurring-consents-automatic` 2.2.0
- `payments-pix-recurring-payments-automatic` 2.2.0
- `payments-recurring-consents` 2.2.0
- `admin` 2.0.1

There is **no `accounts` family** (no `accounts-consents`, no `accounts-transactions`, no
`accounts-balances`). iugu is therefore an **Open Finance payment initiator (OPFI)**, not an
accounts data transmitter. Source: <https://data.directory.openbankingbrasil.org.br/participants>
(retrieved 2026-12-07; search the JSON for `RegistrationNumber":"15111975000164"`).

This matches iugu’s own BaaS FAQ, which lists “parcerias no âmbito do Open Finance” among the
things that are **not** BaaS and does not describe account-data sharing
(<https://support.iugu.com/hc/pt-br/articles/59085992952347-Banking-as-a-Service-e-Resolu%C3%A7%C3%A3o-Conjunta-n%C2%BA-16-2025>).

### 6.2 Aggregators that list iugu

**None of the eight aggregators in the repo’s 2026-12-07 coverage snapshot lists iugu** as a
supported institution, in either the Open Finance list or the “other methods” list:

| Aggregator | Institution-list source checked | iugu present? |
|---|---|---|
| Pluggy | <https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage> | no |
| Belvo | <https://developers.belvo.com/products/aggregation_brazil/aggregation-brazil-institutions> | no |
| Klavi | <https://docs.klavi.ai/connect/participant-institutions> | no |
| Celcoin | <https://developers.celcoin.com.br/docs/listar-marcas-no-open-finance> | no |
| Openi4Devs (Openi / GARGO TECH S.A.) | <https://developer.openi.com.br/docs/openfinance/connectors/list-connectors> | no |
| Lina (Data Link) | <https://lina-itp.readme.io/reference/listinstitutions> | no |
| Iniciador | <https://iniciador.com.br/produtos/dados-bancarios> | no |
| Tecnospeed PlugBank | <https://atendimento.tecnospeed.com.br/hc/pt-br/articles/35369165374871-Bancos-Dispon%C3%ADveis-para-Extratos-Open-Finance> | no |

Source for the compiled lists and counts: `banks/_aggregator-coverage.json` (generated
2026-12-07; `jq` over `.aggregators[].institutions[]` and `.institutions_other_methods[]` finds
no `iugu`). This is consistent with §6.1: an aggregator cannot expose an accounts API that the
institution does not publish. iugu’s Open Finance endpoints are hosted on Lina
(`api.iugu.linaob.com.br`), but Lina’s own institution list does not include iugu as a data
source either.

---

## 7. Cost and friction

iugu does **not publish a price table** for Pix or for API access. The contract says fees live
in the client’s `Acordo de Tarifa` / `Proposta Comercial` and in the panel (`Meu Plano`), and
the Pix Out help article says: “A precificação das tarifas é negociada individualmente com cada
cliente.” Sources:
<https://www.iugu.com/juridico/contrato> (definitions of `Remuneração`, `Acordo de Tarifa`,
`Setup`, `Valor Mínimo Contratado`); <https://support.iugu.com/hc/pt-br/articles/8859920448283-Pix-de-Sa%C3%ADda>.

| Friction | Published behaviour | Source |
|---|---|---|
| Account opening | Not self-service: “Quero contratar” form → iugu contacts the company; **PJ only**; company data + mobile validation | <https://support.iugu.com/hc/pt-br/articles/201531709-O-que-%C3%A9-necess%C3%A1rio-para-come%C3%A7ar-a-usar-iugu> |
| Bank domicile | Required; approval **24–48 h** | same |
| Pix receiving | Enable in panel; **no analysis**, immediate | same; <https://support.iugu.com/hc/pt-br/articles/23601828913051-Pix-como-meio-de-pagamento-nas-cobran%C3%A7as> |
| Pix Out | Requires **security analysis** and a support ticket; daily/monthly limits set by fraud team; night cap R$ 1,000 (22:00–06:00) | <https://support.iugu.com/hc/pt-br/articles/8859920448283-Pix-de-Sa%C3%ADda> |
| API token | Creation requires **RSA public key** and **administrator approval**; `401` until approved; token valid **90 days**, no renewal; optional IP allowlist via support | <https://dev.iugu.com/docs/tokens-de-autenticacao> |
| API call auth | Basic/Bearer/query token; **no OAuth, no mTLS**; RSA signature for transfers | <https://dev.iugu.com/reference/autentica%C3%A7%C3%A3o> |
| Sandbox | Modo Teste + `test_api_token`; Pix invoice can be simulated; boleto cannot; Pix key/deposit/outbound are production-only | <https://support.iugu.com/hc/pt-br/articles/360051259552-Como-simular-um-pagamento-via-Pix>; <https://dev.iugu.com/reference/baas-listar-chaves-pix> |
| Minimum contract | No published minimum; the contract allows a negotiated `Valor Mínimo Contratado` (monthly revenue or TPV) in the commercial proposal | <https://www.iugu.com/juridico/contrato> |
| Production lead time | No published SLA. Sequence is: sales contact → account/bank-domicile approval (24–48 h) → Pix activation (immediate) → Pix Out security analysis (unstated) → token approval (unstated) | synthesized from the rows above; see Unverified |

**Practical reading.** For a company that only needs to *receive* Pix, iugu is low-friction:
enable Pix and create an API token. For *sending* Pix and for a fully automated production
integration, the friction is high: sales contract, security analysis, RSA key management,
administrator approval, 90-day token rotation, and no sandbox for deposits/outbound.

---

## 8. What DREX would need for this institution

### 8.1 Best available path today

**Company account (recommended).**

1. Open/verify a PJ iugu account, enable Pix in the panel (`Configurações > Recebimento > Pix`),
   create a `live_api_token` with an RSA key and administrator approval.
2. Register three triggers with `POST /v1/web_hooks`:
   `invoice.status_changed` (filter `iugu_pix` + `paid`), `deposit.pix_status_changed`, and
   `transfer_request.pix_status_changed` (plus `transfer_request.done` if needed). Optionally
   set the `authorization` static key and allowlist `98.82.243.132`.
3. Backfill/poll with `GET /v1/invoices`, `GET /v1/deposits`, and `GET /v1/transfer_requests/`.
4. For every row missing an e2e (deposits), download `receipt_url`, run `pdftotext`, and read
   “Número de controle”.

**Personal account.** There is **no direct personal iugu account or personal API**. A PF can
only be a BaaS subaccount holder under a CNPJ master; the master holds the API token and the
`user_token`. The practical personal path is therefore:

- share the PDF receipt from the iugu App (text layer, “Número de controle”), or
- have the CNPJ platform that opened the subaccount push canonical JSON into DREX with that
  subaccount’s token; the individual cannot self-serve credentials.

### 8.2 Concrete work items

1. **Form-urlencoded webhook decoder.** Accept `application/x-www-form-urlencoded` bodies with
   keys `event` and `data[...]`; do not require a JSON `pix` array. (iugu has no JSON envelope;
   see §2.3–2.4.)
2. **`invoice.status_changed` adapter.** Filter `data[payment_method] == "iugu_pix"` and
   `data[status] == "paid"` (or use `invoice.released`, live only). Map:
   `data[pix_end_to_end_id]` → `e2e_id`; `data[paid_cents] / 100` → `amount_cents`;
   `data[paid_at]` → `occurred_at`; `direction = "in"`; `data[payer_name]` →
   `counterparty.name`; `data[payer_cpf_cnpj]` → `counterparty.document`;
   `description = "Fatura <data[id]>"`; `txid = null` (the invoice id is not a Pix `txid`).
   Validate the e2e pattern and quarantine the known UUID-shaped doc example.
3. **`deposit.pix_status_changed` adapter.** Map `amount_cents`, `accepted_at` (fallback
   `transfered_at`), `direction = "in"`, `sender_name`/`sender_cpf_cnpj`/`sender_ispb`/
   `sender_bank_name` → counterparty, `deposit_id` → description. For the e2e, first try
   `statement_identifier` only if it matches `^[ED][0-9A-Z]{8}[0-9]{12}[A-Za-z0-9]{11}$`;
   otherwise fetch `receipt_url` and parse “Número de controle”. Do **not** assume
   `statement_identifier` is the e2e.
4. **`transfer_request.*` adapter.** Map `statement` (webhook) or `end_to_end_id` (REST) →
   `e2e_id`; `amount_cents`; `done_at`/`created_at`; `direction = "out"`;
   `receiver_name`/`receiver_cpf_cnpj`/`receiver_ispb`/`receiver_bank_name` → counterparty;
   `description`; `transfer_request_id` → external id. Reject `X…`/`STR…` values that are not
   valid e2e ids rather than storing them as history.
5. **Backfill puller.** Implement:
   - `GET /v1/invoices?paid_at_from=&paid_at_to=&limit=100&start=` (paginate; read
     `items[].pix.end_to_end_id`);
   - `GET /v1/deposits?limit=1000&start=` (paginate; no date filter; capture `receipt_url`);
   - `GET /v1/transfer_requests/?created_at_from=&created_at_to=&limit=100&start=&query=`
     (the `query` parameter is marked required in the OpenAPI; test an empty value).
   Dedupe on `(e2e_id, account_id)` and tolerate the same id arriving from a webhook and a poll.
6. **Receipt parser extension.** Add the label **“Número de controle”** (not “ID”,
   “EndToEndID”, “Número de autenticação” or “Número da transação”). Accept the header
   “Comprovante de transação bancária”, the sections “Nome do Depositante” / “Nome do
   Favorecido”, “CPF”/“CNPJ”, “Banco” (`COMPE - name`), “Chave Pix”, “Valor”, “Realizado em” /
   “Aceito em”. Ignore “Número de autenticação” for identity. The PDFs have a text layer, so
   `pdftotext` is enough; no OCR.
7. **Receipt downloader.** For every `receipt_url`, fetch the PDF (public bearer URL), extract
   text, and feed the canonical receipt parser. Retain the PDF only if needed; the parsed e2e
   is the key.
8. **Webhook verifier.** Support the optional static `authorization` (Basic) value and the
   documented source IP `98.82.243.132`; there is no HMAC/mTLS to verify. Because iugu retries
   up to 40 times over ~30 minutes, make handlers idempotent and return 2xx quickly.
9. **Do not build a BCB API Pix `/pix` connector.** iugu has no `/cob`, `/cobv`, `/pix` or
   `PUT /webhook/{chave}`. Model iugu as a **canonical push** source (`source: "api"`), not as
   `bcb_pix_webhook`.
10. **Statement ingest.** `GET /v1/accounts/financial` has no e2e and no counterparty
    document/ISPB. Either skip it for Pix history, or ingest its rows as **unconfirmed** entries
    (with the invoice reference as `external_id`) and let receipts/webhooks confirm them.
    `GET /v1/accounts/financial/settled` is production-only and single-date; it is not a
    backfill source for e2e.
11. **Open Finance exclusion.** iugu publishes only payment-initiation APIs; no accounts API.
    Do not include it in the Open Finance transactions connector or expect aggregator coverage.
12. **Personal path.** Do not promise a PF API. Document that a PF can only deliver receipts
    (PDF text) or go through the CNPJ BaaS master; the individual cannot create an iugu API
    token.

---

## Unverified

1. **`pix_end_to_end_id` vs a UUID.** The `invoice.status_changed` documentation gives
   `c2403281-a401-496b-af0e-53b7e16ba207` as the example while other iugu tables and the PDF
   receipts show a 32-character `E…`. No production call was made. Which value iugu actually
   sends for a Pix-paid invoice is unverified; the adapter must validate and handle both.
   Sources: <https://dev.iugu.com/docs/gatilhos-fatura>;
   <https://dev.iugu.com/reference/listar-faturas>.
2. **`statement_identifier` is the e2e.** The deposit webhook calls it “Identificador do
   extrato” and its example is `A123456789202412161200ZXY9WUVT`, not an `E…`/`D…` id. The
   deposit receipt’s “Número de controle” is a valid-looking `E…`, but the webhook field was
   not confirmed to be the same value. Source: <https://dev.iugu.com/docs/gatilhos-deposito>.
3. **`GET /v1/deposits` retention/window.** Only `limit` (max 1,000) and `start` are documented;
   no date filter and no retention. Whether older deposits remain listable is unknown.
   Source: <https://dev.iugu.com/reference/listar-dep%C3%B3sitos>.
4. **`GET /v1/transfer_requests/` `query` parameter.** The OpenAPI marks `query` as required
   with `in: path` even though it is a query parameter; whether an empty value works or the
   list requires a search term is untested. Source:
   <https://dev.iugu.com/reference/baas-listar-comprovantes-de-pix-ted-out>.
5. **Personal account eligibility.** The help center says “Cadastro somente em Pessoa
   Jurídica”, but the BaaS page says “Disponível para PF e PJ, sempre vinculada a empresas com
   CNPJ”. Whether a PF can be a direct iugu customer (not a subaccount) is unknown; the
   documented direct path is PJ only. Sources:
   <https://support.iugu.com/hc/pt-br/articles/201531709-O-que-%C3%A9-necess%C3%A1rio-para-come%C3%A7ar-a-usar-iugu>;
   <https://www.iugu.com/banking-as-a-service>.
6. **MEI.** No page explicitly says MEI is accepted or rejected. A MEI has a CNPJ and fits the
   “PJ” wording, but iugu publishes no MEI-specific rule. Source:
   <https://support.iugu.com/hc/pt-br/articles/201531709-O-que-%C3%A9-necess%C3%A1rio-para-come%C3%A7ar-a-usar-iugu>.
7. **E-mailed transfer receipt.** `invoice_receipt` is a documented e-mail identifier, but the
   template body is not public and it is not confirmed that a Pix **transfer** (not an invoice)
   triggers an e-mail with the PDF. Source:
   <https://dev.iugu.com/reference/listar-emails-dispon%C3%ADveis>.
8. **Fees and minimum contract.** No public price table; the contract allows a negotiated
   `Valor Mínimo Contratado` but no number is published. “Negociada individualmente” is the only
   public statement. Sources: <https://support.iugu.com/hc/pt-br/articles/8859920448283-Pix-de-Sa%C3%ADda>;
   <https://www.iugu.com/juridico/contrato>.
9. **Production lead time for Pix Out / token approval.** The help center gives 24–48 h for bank
   domicile and immediate Pix receiving, but no SLA for the security analysis or administrator
   token approval. Source:
   <https://support.iugu.com/hc/pt-br/articles/201531709-O-que-%C3%A9-necess%C3%A1rio-para-come%C3%A7ar-a-usar-iugu>.
10. **`GET /v1/invoices` e2e in production.** The schema has `pix.end_to_end_id`, but the
    published example is for a pending invoice (`status: "pending"`, `pix` empty). Whether a
    paid Pix invoice reliably returns a non-null `pix.end_to_end_id` is unverified. Source:
    <https://dev.iugu.com/reference/listar-faturas>.
11. **BCB API Pix absence.** No iugu page explicitly says “we do not offer the BCB API Pix”;
    the conclusion is from the absence of `/cob`, `/cobv`, `/pix`, `PUT /webhook/{chave}`,
    OAuth scopes and mTLS across the developer reference and the use of a proprietary
    `POST /v1/invoices` / `POST /v1/transfer_requests` surface. The docs index is the evidence:
    <https://dev.iugu.com/llms.txt>.
12. **Open Finance transmitter status.** The directory shows only payment families, no
    `accounts` family, on 2026-12-07. If iugu adds an accounts API later, the directory entry
    would change; this is a snapshot, not a permanent denial. Source:
    <https://data.directory.openbankingbrasil.org.br/participants>.
