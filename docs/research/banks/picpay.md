# PicPay (including Banco Original) — DREX reconnaissance

Research date: 2026-12-07. Read-only survey of PicPay's official developer portal, help centers,
Open Finance Brazil, and public aggregator documentation. No credentials were used and no
production API was called.

Scope: PicPay's personal and company accounts, the released API Pix product, the
unreleased/beta Pix Out product documented under `/docs/next`, receipts, statements, and Open
Finance reachability. Banco Original is covered as the group's wholesale bank; its retail
customers were migrated to PicPay.

**One-line answer.** PicPay has no Banco Central API Pix for account holders. It has a released,
proprietary Pix-acceptance API for e-commerce sellers (`POST /charge/pix`, webhook and
`GET /charge/{merchantChargeId}`), which carries `endToEndId` only for charges the seller created.
A beta, explicitly unreleased `/docs/next` adds Pix Out (`POST /pix/transfer/async`), a balance
endpoint, and mTLS, but its certificates are marked "Em breve". Personal accounts have no Pix API
at all; their best machine-readable path is the read-only PicPay MCP statement (90 days, no
`endToEndId`) plus Open Finance (no `endToEndId`) and receipt PDFs (which do carry it).

---

## 1. Identity

PicPay operates through two institutions with different CNPJs and ISPBs; Banco Original is a third,
separate legal entity in the same group.

| Entity | Official name | CNPJ | ISPB | What it is for |
|---|---|---|---|---|
| Payment institution | **PicPay Instituição de Pagamento S.A.** | 22.896.431/0001-10 | **22896431** | Payment account, day-to-day Pix, payments, boletos, top-ups. The receipt footer and the `E22896431…` prefix on the receipts are this entity. |
| Bank | **PicPay Bank Banco Múltiplo S.A.** | 09.516.419/0001-75 | **09516419** | Investment balances: cofrinhos, CDBs and other yield products. The balance API calls it the "IF" account; its balance is temporary and is automatically swept to the payment institution "in a few seconds". |
| Wholesale bank | **BANCO ORIGINAL** | not published in the sources used | **92894922** | Separate wholesale bank. Retail (PF) customers were incorporated into PicPay; Original focuses on atacado. |

Sources for the two PicPay entities, their CNPJs and their split of duties:
[PicPay help — two income reports](https://meajuda.picpay.com/hc/pt-br/articles/49263661666323-Por-que-recebo-Informe-de-Rendimentos-de-duas-institui%C3%A7%C3%B5es-financeiras-do-PicPay).
The same split appears in the balance API: `GET /pix/balance` takes an `ispb` header and the
documentation says to query PicPay Bank with `09516419` and PicPay IP with `22896431`
([balance endpoint](https://developers-business.picpay.com/pix/docs/next/api/get-pix-balance)).
The local BCB snapshot `server/data/participants.json` contains all three rows:
`PICPAY` = 22896431, `PICPAY BANK - BANCO MÚLTIPLO S.A` = 09516419, `BANCO ORIGINAL` = 92894922.

Notes:

- **The receipt is branded by the IP, not the bank.** The 2024 and 2025 PDF samples end with
  `PicPay Instituição de Pagamento S.A` and `CNPJ nº 22.896.431/0001-10`; their PDF metadata
  `Creator` is `PicPay Bank S.A.` (the bank generates the PDF, the IP owns the customer
  relationship). See §5.
- **The `E…` prefix is not the account's ISPB.** It is the payer's PSP. The research in this
  repository already fixes this; the PicPay samples show `E22896431…` because the payer is at
  PicPay, not because every PicPay account has that ISPB.
- **Which ISPB receives a Pix to a PicPay key is not publicly documented.** The app account is the
  IP; investment balances sit at the bank. Do not infer the receiving ISPB from the receipt or the
  `E…` prefix. Marked unverified.
- **Banco Original is no longer the retail path.** PicPay's official press release is titled
  "PicPay incorpora clientes pessoa física do Banco Original, que amplia estratégia no atacado"
  and its meta description says the move strengthens each brand in its strongest segment
  ([PicPay press release](https://picpay.com/pt-br/sala-de-imprensa/institucional/pic-pay-incorpora-clientes-pessoa-fisica-do-banco-original-que-amplia-estrategia-no-atacado);
  the body is client-rendered, so only the title/description were readable). Finsiders reports the
  retail migration and the wholesale pivot in detail
  ([Finsiders, 2023-02-08](https://finsidersbrasil.com.br/reportagem-exclusiva-fintechs/por-que-o-picpay-esta-absorvendo-a-area-de-varejo-do-original/)).
  `https://www.original.com.br/` returned HTTP 403 from this network; no official developer portal
  was found (`developers.original.com.br` and `api.original.com.br` did not resolve). The official
  Open Finance "Quem Participa" page lists PicPay and PicPay Negócios but, in the 2026-10 HTML
  snapshot, no "Original" brand
  ([Quem Participa](https://openfinancebrasil.org.br/quem-participa/)). Openi still lists Banco
  Original PJ/PF as connectable ([Openi — Original](https://openi.com.br/integracoes/original));
  this contradiction is unverified.

**Segments.** Both. Personal: the PicPay app, including Pix by key/QR, receipts and Open Finance
([PicPay help — Pix](https://meajuda.picpay.com/hc/pt-br/articles/360048740912-O-que-%C3%A9-o-Pix-no-PicPay-e-como-ele-funciona)).
Company: PicPay Empresas, a CNPJ account with Pix receive/send, boleto, links and card acquiring
([PicPay Empresas — what is available](https://ajudaempresas.picpay.com/hc/pt-br/articles/15090713620763-O-que-est%C3%A1-dispon%C3%ADvel-na-conta-da-minha-empresa-no-PicPay);
[PJ account](https://meajuda.picpay.com/hc/pt-br/articles/42718651627923-O-que-%C3%A9-a-conta-PJ-do-PicPay-Empresas)).
MEI eligibility for the API/Checkout is not published; the company-account article only says that
an "Empresário Individual" with up to two partners gets the full feature set, while other legal
natures cannot send or receive Pix. Whether a MEI is treated as that case is unverified.

---

## 2. Banco Central API Pix (receiving side)

### 2.1 What exists, and what does not

PicPay does **not** publish the Banco Central API Pix contract. There is no `/cob`, `/cobv`,
`/pix/{e2eid}`, `PUT /webhook/{chave}` or `GET /pix` in its documentation. What PicPay calls
"API Pix" is a proprietary e-commerce charge API:

- `POST /oauth2/token` — OAuth 2.0 `client_credentials`, 5-minute token
- `POST /charge/pix` — create a Pix charge with a QR Code
- `GET /charge/{merchantChargeId}` — look up a charge by the seller's own id
- `POST /charge/{merchantChargeId}/refund` — total/partial refund or cancel an unpaid charge
- a charge-status webhook configured in the merchant panel

Sources: [introduction](https://developers-business.picpay.com/pix/docs/introduction),
[API reference index](https://developers-business.picpay.com/pix/docs/api/charge),
[`POST /charge/pix`](https://developers-business.picpay.com/pix/docs/api/charge-pix),
[`GET /charge/{merchantChargeId}`](https://developers-business.picpay.com/pix/docs/api/find-charge),
[refund](https://developers-business.picpay.com/pix/docs/api/charge-refund/). The absence of the
BCB endpoints was checked against the complete docs sitemap (58 URLs), not only against the
reference index ([sitemap](https://developers-business.picpay.com/pix/sitemap.xml)).

This is the receiving side DREX can use today, but only for **sales that go through a PicPay
charge**. It is not a general "Pix received on my account" feed.

### 2.2 Who may use it

- **Company accounts / e-commerce sellers.** The docs describe an "E-commerce" integration, a
  "Seller", a "lojista" and a "Painel Lojista"; the introduction says the API exists so an
  e-commerce can receive Pix sales through PicPay checkouts or a transparent checkout
  ([introduction](https://developers-business.picpay.com/pix/docs/introduction)).
- **Personal accounts: no API (documentary absence).** The PicPay personal app receives Pix, but
  no developer credentials or Pix API are offered to individuals. Established by reading the
  full `/pix/sitemap.xml` (58 URLs): the only Pix endpoints are charge create/find/refund, token,
  and the beta `/docs/next` balance/Pix Out set; no `/cob`, `/cobv`, `/pix/{e2eid}` or
  `PUT /webhook/{chave}` appears
  ([sitemap](https://developers-business.picpay.com/pix/sitemap.xml)). The consumer integration that does exist is
  the read-only MCP connector (§4), not an API Pix.
- **Banco Original:** no public API Pix or account API was found. `original.com.br` returned
  HTTP 403 and neither `developers.original.com.br` nor `api.original.com.br` resolved from this
  network; the retail book was migrated to PicPay, and the remaining operation is wholesale. Do
  not plan a separate Original connector for retail accounts.
- **MEI:** unknown. The Checkout onboarding is a company form and the commercial team decides
  ([how to obtain Checkout](https://ajudaempresas.picpay.com/hc/pt-br/articles/27710479350939-Como-obter-o-Checkout-E-commerce-do-PicPay));
  no MEI-specific statement was found.

### 2.3 Credentials and onboarding

1. Apply for **PicPay E-commerce / Checkout** at
   [ecommerce-gateway.picpay.com](https://ecommerce-gateway.picpay.com/); the form goes to the
   commercial team, which contacts the company. Development can be in-house or through a partner
   platform
   ([how to obtain Checkout](https://ajudaempresas.picpay.com/hc/pt-br/articles/27710479350939-Como-obter-o-Checkout-E-commerce-do-PicPay)).
2. The **E-commerce Checkout** solution must be enabled on the registration; then, in the
   **Painel Lojista**, open **Integrações**, click **Gerar Token** on the **Checkout** integration,
   and copy `client_id` and `client_secret`
   ([production credentials](https://ajudaempresas.picpay.com/hc/pt-br/articles/22746950703131-Como-gerar-as-credenciais-de-produ%C3%A7%C3%A3o-para-integra%C3%A7%C3%A3o)).
   The secret is shown once; a new credential revokes the old one after 7 days
   ([authentication](https://developers-business.picpay.com/pix/docs/authentication)).
3. Exchange the credentials at `POST https://ecommerce-api.svcp.picpay.com/oauth2/token` with
   `grant_type=client_credentials`; the token lasts **5 minutes**
   ([token endpoint](https://developers-business.picpay.com/pix/docs/api/token),
   [authentication](https://developers-business.picpay.com/pix/docs/authentication)).
   Homologation host: `https://ecommerce-api.svcp.ppay.me`.

Sandbox credentials are generated in the same panel, on the **Teste Checkout API** card, and are
also a `client_id`/`client_secret` pair
([sandbox credentials](https://developers-business.picpay.com/pix/docs/sandbox/credentials)).
Sandbox transactions are temporary and the sandbox does not reproduce every production error
([sandbox limitations](https://developers-business.picpay.com/pix/docs/next/sandbox/limitations)).

### 2.4 OAuth scopes

PicPay does not publish a granular Pix scope list. The token response documents `scope` as
"a string with all scopes of the credential separated by a space"; the example is:

```
"scope": "ecommerce.checkout.transactional credential.client_secret.rotate"
```

([token endpoint](https://developers-business.picpay.com/pix/docs/api/token)). There are no
BCB-style `pix.read` / `pix.write` / `webhook.write` scopes, and no per-consent scopes. The
credential's scopes are fixed by the integration; the only documented control is the
`client_credentials` grant.

### 2.5 Certificates and transport security

For the released charge API: **no client certificate / mTLS is documented.** Authentication is
OAuth 2.0 client credentials over HTTPS, and the request must come from a backend
([authentication](https://developers-business.picpay.com/pix/docs/authentication)). The
"Certificados e Segurança" page does not describe a Pix certificate; it requires **PCI DSS
compliance** for any establishment integrating the Checkout API
([security](https://developers-business.picpay.com/pix/docs/security)). That is a compliance
certification, not a mutual-TLS credential.

For the beta Pix Out product, the model changes: Cash Out and balance use **mTLS**, and the
client certificates are listed as "Em breve" for both production and homologation
([mTLS](https://developers-business.picpay.com/pix/docs/next/authentication/authentication-mtls)).
The Pix Out webhook must also be an mTLS endpoint; registering a non-mTLS URL returns
`URL_NON_MTLS` ([webhook registration](https://developers-business.picpay.com/pix/docs/next/api/pixout-webhook)).
No CA name, certificate subject or IP allowlist is published.

### 2.6 Webhook: registration and authentication

For the released charge API:

- Configure the URL in **Painel Lojista → Ajustes → Meu checkout → URL de notificação**.
- The URL must be **HTTPS**, must not contain a query parameter, and must not be an IPv4 address.
- After saving, PicPay generates an **authentication token shown once**. It is sent in the
  `Authorization` header of every request.
- The request also carries an event header documented as `event_type` in the prose and
  `event-type` in the curl example, with the value `TransactionUpdateMessage`.

Sources: [webhook](https://developers-business.picpay.com/pix/docs/webhook), and the beta rewrite
[Pix IN webhook](https://developers-business.picpay.com/pix/docs/next/webhooks/charge). The
header-name inconsistency (`event_type` vs `event-type`) is a real implementation ambiguity; the
refund webhook uses `event-type` ([PIX refund webhook](https://developers-business.picpay.com/pix/docs/next/webhooks/pix_refund)).

There is **no HMAC signature, no timestamp/nonce, and no documented IP allowlist** for the charge
webhook. The static bearer token is the only authentication. Treat it as a shared secret and
terminate TLS with a proxy; rotate it if it leaks.

### 2.7 Webhook body and its deviations from the BCB callback

The standard BCB API Pix callback is:

```json
{"pix":[{"endToEndId":"E…","valor":"150.00","horario":"…","txid":"…","chave":"…","infoPagador":"…","devolucoes":[]}]}
```

PicPay's charge webhook is a different envelope:

```json
{
  "type": "PAYMENT",
  "eventDate": "2025-04-16T11:30:04.157929932",
  "merchantDocument": "47723455000100",
  "merchantCode": "000000001179422",
  "id": "d65712a5-6222-4156-883a-d89e5fa9c87b",
  "data": {
    "status": "PAID",
    "amount": 10000,
    "originalAmount": 10000,
    "refundedAmount": 0,
    "customer": {"document": "00000000000", "documentType": "CPF", "email": "…", "name": "…"},
    "merchantChargeId": "6751cac1-9e13-437d-bbf9-8f00708b9b20",
    "paymentSource": "GATEWAY",
    "transactions": [{
      "createdAt": "2025-04-16T14:29:31.393779",
      "transactionId": "160784f8-e433-4c3a-b587-d78abe1725da",
      "status": "PAID",
      "paymentType": "PIX",
      "amount": 10000,
      "pix": {
        "qrCode": "000201…",
        "qrCodeBase64": null,
        "endToEndId": "E00416911112501234429olrr6BQh8vW",
        "payer": {"id": "26204109", "name": "FULANO DE TAL", "documentNumber": "000******00",
                  "type": "REGULAR", "bankIspb": "22896431", "branchNumber": "1",
                  "bankName": "PICPAY", "accountNumber": "1234"}
      }
    }]
  }
}
```

Source: [webhook](https://developers-business.picpay.com/pix/docs/webhook).

Documented deviations relevant to DREX:

| # | BCB API Pix callback | PicPay charge webhook |
|---|---|---|
| 1 | `{"pix":[…]}` array envelope | `{type, eventDate, merchantDocument, merchantCode, id, data}` charge event |
| 2 | one object per Pix at the top level | Pix data under `data.transactions[]` (an array; filter `paymentType == "PIX"`) |
| 3 | `endToEndId` at item root | `data.transactions[].pix.endToEndId` |
| 4 | `valor` is a decimal string (`"150.00"`) | `amount`, `originalAmount`, `refundedAmount` are integer **cents** |
| 5 | `horario` is the Pix processing time | `createdAt`, `updatedAt` on the transaction; `eventDate` on the envelope |
| 6 | no payer identity; only `infoPagador` free text | `pix.payer` with `name`, masked `documentNumber`, `bankIspb`, `bankName`, `branchNumber`, `accountNumber` |
| 7 | `txid`, `chave`, `infoPagador`, `componentesValor`, `devolucoes` | none of these; the webhook carries no `txid`, key or description |
| 8 | refunds are `devolucoes[]` with `rtrId`, `status`, `natureza` | refunds are not in the webhook; `GET /charge/{merchantChargeId}` returns `refunds[]` with `refundId`, `amount`, `createdAt` only |
| 9 | Pix only | the same event carries `CREDIT` and `WALLET` transactions; a relay must ignore them |
| 10 | no application auth header in the spec | static `Authorization` token, plus `event_type`/`event-type` |
| 11 | fixed PSP callback semantics | only charges created through PicPay's API; a Pix received to the account's key outside a charge is not covered |

Sources: [webhook](https://developers-business.picpay.com/pix/docs/webhook),
[`GET /charge/{merchantChargeId}`](https://developers-business.picpay.com/pix/docs/api/find-charge),
[`POST /charge/pix`](https://developers-business.picpay.com/pix/docs/api/charge-pix).

The `refunds[]` object is a dead end for DREX's `refund_of` link: its `refundId` is an internal
string such as `rfnd_1234567890`, not the BCB `rtrId` (`D…`). The beta asynchronous refund (v2)
does return a `refund_id` labelled "Identificador endToEndId do BACEN" via a separate
`PIX_REFUND` webhook, but the example value starts with `E…`, not `D…`, so it must not be assumed to
be the `rtrId` without verification
([async refund](https://developers-business.picpay.com/pix/docs/next/async_pix_refund),
[refund webhook](https://developers-business.picpay.com/pix/docs/next/webhooks/pix_refund)).

### 2.8 Retry and delivery

- **Charge / Pix IN webhook:** no retry schedule, no delivery guarantee and no dead-letter policy
  are documented on the Pix IN page. The webhook is described only as "a POST on every status
  change" ([webhook](https://developers-business.picpay.com/pix/docs/webhook)).
- **PIX refund webhook (beta):** the documentation says PicPay retries when the URL returns
  anything other than 2xx, with **exponential backoff**, and recommends idempotency by `reference`
  ([PIX refund webhook — Retry e garantias](https://developers-business.picpay.com/pix/docs/next/webhooks/pix_refund)).
- **Pix Out webhook (beta):** the docs require idempotency because the same notification may be
  sent more than once, but do not publish a schedule
  ([Pix Out webhook](https://developers-business.picpay.com/pix/docs/next/webhooks/pixout)).

For DREX, treat the released charge webhook as at-least-once with an unknown retry policy: store
`(endToEndId, account_id)` idempotently and reconcile by polling the charge.

### 2.9 Is there a received-Pix list endpoint?

**No.** The released API reference has only create charge, find charge by the seller's
`merchantChargeId`, and refund/cancel
([Cobrar group](https://developers-business.picpay.com/pix/docs/api/charge),
[find charge](https://developers-business.picpay.com/pix/docs/api/find-charge)). There is no
`GET /pix`, no "list charges by date", and no "list received Pix" endpoint. The beta `/docs/next`
sitemap adds Pix Out, balance, and webhooks, but still no received-Pix list
([beta API reference index](https://developers-business.picpay.com/pix/docs/next/api/pix-out)).

Consequences:

- You can only look up a charge if you already hold its `merchantChargeId` (the id your system
  generated). You cannot discover arbitrary Pix received by the account. This rests on the
  complete sitemap: no list/statement endpoint exists in either the released or the beta tree
  ([sitemap](https://developers-business.picpay.com/pix/sitemap.xml)).
- No maximum window and no retention are documented for charge data. The only documented windows
  are elsewhere: MCP statements max **90 days** (§4), receipt downloads **18 months** (§5), and
  personal statement exports from **2025-01-01** onward (§4).
- The beta balance endpoint `GET /pix/balance` is a balance, not a statement
  ([balance](https://developers-business.picpay.com/pix/docs/next/api/get-pix-balance)).

### 2.10 Sandbox

Yes, for the released charge API: production `https://ecommerce-api.svcp.picpay.com`, homologation
`https://ecommerce-api.svcp.ppay.me`; sandbox credentials on the "Teste Checkout API" card
([authentication](https://developers-business.picpay.com/pix/docs/authentication),
[sandbox credentials](https://developers-business.picpay.com/pix/docs/sandbox/credentials)). The
sandbox supports PIX among the listed features
([sandbox](https://developers-business.picpay.com/pix/docs/sandbox)), but transactions are
temporary and error coverage is partial
([limitations](https://developers-business.picpay.com/pix/docs/next/sandbox/limitations)). For the
beta Pix Out product there is a homologation host `https://api-pix-hml.ppay.me`, but the mTLS
certificates are "Em breve" ([mTLS](https://developers-business.picpay.com/pix/docs/next/authentication/authentication-mtls)).

---

## 3. Pix sent by the account holder

### 3.1 Released API (1.5.0): no send-Pix endpoint

The released documentation is receive-only. Its only money-movement endpoints are the charge
create/query/refund. There is no `POST /pix`, no transfer endpoint and no outgoing-Pix webhook
([API reference index](https://developers-business.picpay.com/pix/docs/api/charge),
[introduction](https://developers-business.picpay.com/pix/docs/introduction)).

### 3.2 Beta / unreleased Pix Out (Cash Out) — documented, not released

The `/docs/next` documentation is explicitly a **Beta / unreleased** documentation, so the
JSON records `sent_pix.api`, `sent_pix.webhook` and `sent_pix.carries_e2e` as `unknown`
(production availability is not confirmed). The documented lookup and webhook contracts do name
`endToEndId`; the full contract is below for planning, and a production check is the only way to
turn those into `yes`. The banner
says: "Esta é uma documentação não lançada para API Pix PicPay Beta 🚧. Para a documentação
atualizada, veja: última versão (1.5.0). Versão: Beta 🚧"
([beta API reference](https://developers-business.picpay.com/pix/docs/next/api/pix-balance)).
Treat everything in this subsection as a future path, not as a production capability.

Endpoints and fields:

| Purpose | Method and path | Key request fields | Key response fields |
|---|---|---|---|
| Send Pix asynchronously | `POST /pix/transfer/async` | `merchantTransactionId`, `receiver.type` = `KEY` or `BANK_ACCOUNT`; for `KEY`: `key.type` (`RANDOM`, `CPF`, `CNPJ`, `PHONE_NUMBER`, `EMAIL`), `key.value`, optional `key.document`; for `BANK_ACCOUNT`: `name`, `document`, `ownership` (`PERSONAL`/`OTHER_PERSONAL`), `accountType`, `accountNumber`, `branchNumber`, `ispb`; `info`, `amount` (decimal string) | `id`, `acceptanceDate`, `merchantTransactionId`, `status` (`IN_PROCESSING`), `endToEndId` = **null** in the async response |
| Look up a transfer | `GET /pix/transfer/{transferId}` | `transferId` = the seller's external id, 6–36 chars | `message`, `id`, `acceptanceDate`, `merchantTransactionId`, `status` (`IN_PROCESSING`/`PROCESSED`/`FAILED`), `endToEndId` |
| Register the Pix Out webhook | `POST /pix/webhook` | `url` | `message`, `id`, `url`; errors `URL_INVALID`, `URL_NON_HTTPS`, `URL_NON_MTLS` |
| Update the Pix Out webhook | `PUT /pix/webhook/{webhookId}` | `url` | `message`, `id`, `url` |
| List webhook calls for a transfer | `GET /pix/transfer/webhook/{transferId}` | `transferId` | array of `{status, timestamp, url}` |

Sources: [Pix Out guide](https://developers-business.picpay.com/pix/docs/next/pixout),
[Pix Out API index](https://developers-business.picpay.com/pix/docs/next/api/pix-out),
[`POST /pix/transfer/async`](https://developers-business.picpay.com/pix/docs/next/api/pix-transfer-async),
[`GET /pix/transfer/{transferId}`](https://developers-business.picpay.com/pix/docs/next/api/find-pix-transfer),
[webhook registration](https://developers-business.picpay.com/pix/docs/next/api/pixout-webhook),
[webhook update](https://developers-business.picpay.com/pix/docs/next/api/update-pix-out-webhook),
[webhook history](https://developers-business.picpay.com/pix/docs/next/api/get-pix-out-webhook-history).

Pix Out webhook body (success):

```json
{
  "id": "5dca72e1-be39-443a-8984-eafccf37b11f",
  "timestamp": "2022-05-01T16:00:00-03:00",
  "merchantTransactionId": "123456",
  "status": "PROCESSED",
  "endToEndId": "EN3192310",
  "amount": 52,
  "receiver": {"bankIspb": "00000000", "name": "FULANO DE TAL",
               "documentNumber": "000.***.***-00", "keyDictType": "EMAIL",
               "keyDict": "email@test.com", "bankName": "PICPAY"}
}
```

Refund variant: `status: "REFUNDED"`, `endToEndOriginalId`, `originalTransactionAmount`; failure
variant: `status: "FAILED"`, `error`. Source:
[Pix Out webhook contract](https://developers-business.picpay.com/pix/docs/next/webhooks/pixout).

Answers:

- **Carries `endToEndId`?** Yes, on `GET /pix/transfer/{transferId}` and on the `PROCESSED` webhook
  (per the documented beta contract; the product itself is unreleased, see above).
  The async create response deliberately returns `endToEndId: null` until processing.
- **Can it list historical outgoing Pix?** **No.** There is no list-transfers endpoint; only
  `GET /pix/transfer/{transferId}` for an id you already hold, confirmed by the full sitemap
  ([sitemap](https://developers-business.picpay.com/pix/sitemap.xml)). The webhook-history endpoint lists
  notification calls for one transfer, not transfers.
- **Who?** "Seller" — e-commerce/company accounts. No personal Pix Out API is documented.
- **Auth?** mTLS; the client certificates are "Em breve" for both environments, and the mTLS flow
  is also "Em breve". No OAuth scope list is published for Pix Out.
- **Retry?** Idempotency is required because notifications may repeat; the schedule is not
  published.

The example `endToEndId` values `EN3192310` are not 32-character Pix ids; they look like truncated
placeholders. Do not validate against the real 32-character shape without checking a real payload.

### 3.3 Other outbound products

- **Remessa de Crédito (B2P)** is a company API that distributes money/credit from a PJ to a PF,
  but the recipient must have a PicPay account. No `endToEndId` is documented; treat it as an
  internal PicPay credit distribution, not as a Pix API. Contracting is commercial (form → PicPay team)
  ([what is Remessa de Crédito](https://ajudaempresas.picpay.com/hc/pt-br/articles/15090676704027-O-que-%C3%A9-Remessa-de-Cr%C3%A9dito);
  [how to contract](https://ajudaempresas.picpay.com/hc/pt-br/articles/15090718075291-Como-contrato-o-servi%C3%A7o-de-remessa-de-cr%C3%A9dito);
  [what can be configured](https://ajudaempresas.picpay.com/hc/pt-br/articles/15090755571867-O-que-posso-configurar-usando-a-API-de-remessa-de-cr%C3%A9dito)).
- **Personal accounts** can send Pix only in the app; no API, webhook or API key is documented
  ([how to transfer](https://meajuda.picpay.com/hc/pt-br/articles/360044743611-Como-transferir-o-saldo-do-PicPay-para-outra-conta)).

---

## 4. Statement (extrato) API

### 4.1 Personal: PicPay MCP `statements_list` (machine-readable, read-only)

PicPay publishes an MCP server at `https://mcp.svc.picpay.com/v2/mcp`. Its tools include
`statements_list`, which returns account movements:

| Field | Meaning |
|---|---|
| `dias[].date` | day grouping |
| `dias[].transacoes[].type` | transaction type |
| `dias[].transacoes[].description` | human-readable description |
| `dias[].transacoes[].amount` | amount |
| `periodo.inicio`, `periodo.fim` | queried period |

Inputs: `data_inicio`, `data_fim` (`YYYY-MM-DD`), `limite` (default 15), `tipo`
(`RECENTE` default, or `FUTURO`). **Default period: last 7 days. Maximum: 90 days.**
Source: [PicPay MCP tool documentation](https://houston-campaign-cdn.picpay.com/campaigns_repository/com.picpay/houston/content_hub/docs-59f87146.html).

The schema has **no `endToEndId` field**, no counterparty document, no bank/ISPB and no Pix key.
The only free-text field is `description`; whether PicPay puts the counterparty's name there is
not documented. So `carries_e2e = no` (dedicated field) and `carries_counterparty = no`
(structured fields); a name may appear in `description`, but that is unverified.

Access is personal: the official help article calls it "PicPay no Claude", a free read-only
integration for a PicPay account. It can query balance, cofrinhos, boletos, investments, cards,
favorite Pix contacts and recent/future movements; it **cannot** send Pix, pay boletos or move
money. Connection is through the Claude connector and a 6-digit PicPay app password
([what it is](https://meajuda.picpay.com/hc/pt-br/articles/54860607226003-O-que-%C3%A9-o-PicPay-no-Claude-e-o-que-d%C3%A1-pra-consultar);
[how to connect](https://meajuda.picpay.com/hc/pt-br/articles/54860722557459-Como-conectar-o-PicPay-ao-Claude)).
The MCP documentation also lists `pix_contacts_list`, `pix_keys_list` and `pix_limits_get`; none
returns transaction history or an `endToEndId`.

There is no company MCP article in the PicPay Empresas help center. The MCP tool document's
placeholder says "Client ID [Coloque o client ID da loja]" (store), which may indicate a
merchant-facing variant of the same endpoint; the consumer help article confirms the personal
Claude connector. Whether `mcp.svc.picpay.com/v2/mcp` serves company accounts as well is
unverified.

### 4.2 Personal: app exports

The personal app exports **PDF and CSV** for periods starting **2025-01-01**; earlier periods are
available only through support and without CSV. The PDF shows "tipo de movimentação, origem ou
destino e forma de pagamento"; no `endToEndId` is listed. The export is also e-mailed in PDF/CSV
within 30 minutes
([how to download the statement](https://meajuda.picpay.com/hc/pt-br/articles/4408499088525-Como-baixar-o-extrato-em-PDF)).

### 4.3 Company: app exports and a daily SFTP file

PicPay Empresas exports the account statement as **PDF, CSV, Excel and OFX**, sent to the
company's e-mail ([export article](https://ajudaempresas.picpay.com/hc/pt-br/articles/20394079449371-Como-posso-exportar-o-extrato-do-PicPay-Empresas-diretamente-no-aplicativo)).
For e-commerce/receivables clients there is also a **daily SFTP extract**, enabled on request
([frequency and delivery](https://ajudaempresas.picpay.com/hc/pt-br/articles/15090753714459-Com-qual-frequ%C3%AAncia-e-de-que-forma-recebo-meu-arquivo-de-extrato)).
No layout, field list or sample of that SFTP file is published; whether it carries `endToEndId`,
counterparty name/document/bank is **unknown**. The reconciliation file is free
([reconciliation file](https://ajudaempresas.picpay.com/hc/pt-br/articles/15090719150875-Eu-pago-pelo-arquivo-para-concilia%C3%A7%C3%A3o)).
The app statement itself lists "recebimentos, transferências, pagamentos, débitos, taxas,
comprovantes, entradas e saídas", not transaction ids
([what the statement shows](https://ajudaempresas.picpay.com/hc/pt-br/articles/20393766964635-O-que-posso-ver-no-Extrato-banc%C3%A1rio);
[statement tabs](https://ajudaempresas.picpay.com/hc/pt-br/articles/51020833537307-O-que-vejo-em-cada-uma-das-abas-do-Extrato)).

### 4.4 Open Finance is not a statement id source

PicPay is an Open Finance transmitter, but the Open Finance Brasil Accounts API has **no
`endToEndId` field** in any published version; its only transaction id is the institution's
`transactionId`, which is not guaranteed to equal the Pix id. The repository's
`docs/research/open-finance-accounts-api.md` documents this at length. Open Finance can supply
the counterparty (name, document, ISPB/bank) and the amount/date, but not the Pix identity.

The JSON records `statement_api.who = personal` because the only machine-readable statement
endpoint (`statements_list` over MCP) is a personal-account integration. The company side has
statement **exports** (PDF/CSV/Excel/OFX) and an SFTP file, not a REST statement endpoint, so it
does not change that value.

### 4.5 History depth

| Source | Window |
|---|---|
| MCP `statements_list` | default 7 days; **max 90 days** |
| Personal app statement | from 2025-01-01 in PDF/CSV; older via support (PDF only) |
| Personal receipt | **18 months** in the app; older via support |
| Company app statement | period selectable; exports PDF/CSV/Excel/OFX; no published retention |
| Company SFTP extract | daily file; no published retention/layout |
| Charge API | no list; no retention documented |

Sources: MCP doc above; personal export article above; receipt article in §5; company export
article above; SFTP article above.

---

## 5. Receipts

### 5.1 What is already in the repository

`docs/research/receipt-layouts.md` §2.10 already records PicPay as a **text-layer PDF**, label
`ID da transação`, value split across two lines, date `14/nov/2024`, time `- 19 55 32` (spaces,
not colons), amount `R$ 150,00`, blocks `Para` then `De`, and footer
`PicPay Instituição de Pagamento S.A` / `CNPJ nº 22.896.431/0001-10`. This report verified those
claims against the two public PDFs and extends them with the PDF metadata and the exact split
positions.

### 5.2 Verification performed

Both samples were downloaded and inspected with `pdfinfo` and `pdftotext -layout` (poppler
26.10.0):

| Sample | Producer / Creator | Text layer | Split of the id |
|---|---|---|---|
| 2024-11-14, R$ 150.00 | `Creator: PicPay Bank S.A.`; `Producer: iOS 17.6.1 Quartz PDFContext` | 702 chars (`pdftotext -layout | wc -m`); exact | `E22896431202411142255xxxxxxx` + newline + `xxxx` (28+4) |
| 2025-11-04, R$ 675.00 | `Creator: PicPay Bank S.A.`; `Producer: iOS 26.0.1 Quartz PDFContext` | 477 chars; exact | `E22896431202511041342xxx` + newline + `xxxxxxxx` (24+8) |

URLs: 2024 PDF: third-party upload (URL withheld),
2025 PDF: third-party upload (URL withheld).
No sample receipt layout page was found in PicPay's help center. A real sample layout is however
publicly available (the two PDFs above, third-party hosted), so the JSON records
`sample_published = yes` in the sense of "a real sample is published anywhere"; PicPay itself
does not publish a template.

The repository's `receipt-layouts.md` counts 710 characters for a PicPay file; this survey measured
702 (2024) and 477 (2025), so the exact character count depends on the sample. The
`receipt-layouts.md` claim of a text layer is confirmed for both.

The 2025 sample's e2e contains a letter `D` inside the free segment
(`…xxxxxxD` + `xxxxxxxx`), which is legal; the split is not fixed to 28+4.

Exact 2024 text layer (names/documents anonymised here; labels and layout preserved):

```text
Comprovante de Pix
14/nov/2024 - 19 55 32

Valor

R$ 150,00
Para
[CONTRAPARTE]
[CNPJ]
BCO DO BRASIL S.A.

De
[TITULAR]
***.000.000-**
PICPAY

ID da transação
E22896431202411142255xxxxxxx
xxxx

Chave Pix do recebedor
00000000000000

Dados bancários do recebedor
AG 0000 | CC 0000000

                                      Ouvidoria:
                                      0800 025 2000 (dias úteis das 9h às 18h)
PicPay Instituição de Pagamento S.A
                                      SAC: 0800 025 8000
CNPJ nº 22.896.431/0001-10.           Canais de atendimento em libras:
                                      picpay.emlibras.com
```

### 5.3 How the receipt is shared

- The personal app opens the receipt from the statement; it can be **downloaded** (download icon)
  and **shared by e-mail or WhatsApp**. For transactions older than **18 months**, the customer
  must ask support
  ([how to access receipts](https://meajuda.picpay.com/hc/pt-br/articles/360059089711-Como-acesso-os-comprovantes-no-meu-Extrato-do-PicPay)).
- **No separate internet-banking receipt flow was found.** PicPay's help documents the app (and
  PicPay AI) as the receipt surface; the website has a customer login, but no article describes a
  web receipt download/share flow. Treat the app as the only documented channel.
- The PicPay AI can fetch a recent receipt on request ("mostra o comprovante do Pix que fiz hoje
  pra Ana") ([PicPay AI receipt](https://meajuda.picpay.com/hc/pt-br/articles/53982583461523-Como-acessar-um-comprovante-pelo-PicPay-AI)).
- The company help article "Posso compartilhar comprovante por WhatsApp ou e-mail?" exists but is
  behind a Zendesk login from this network (HTTP 403 / redirect to sign-in); its content could not
  be read. The fact that the article exists is recorded, not its text
  ([URL](https://ajudaempresas.picpay.com/hc/pt-br/articles/46079301991323-Posso-compartilhar-comprovante-por-WhatsApp-ou-e-mail)).
- **Automatic e-mail delivery of a Pix receipt is not documented.** The personal flow is manual
  share; the statement is e-mailed automatically within 30 minutes, but that is the statement, not
  the receipt. Marked unknown.
- The app's exact share MIME is not documented. The two public samples are PDFs with a text layer;
  no image or plain-text share was confirmed. `share_formats = ["pdf_text"]`.

### 5.4 E2E label and parser implications

- Label: **`ID da transação`** (no colon; value on the following lines).
- The value is **split by the text layer**: observed 28+4 and 24+8. The parser must join the next
  line and validate 32 characters, not assume a fixed split.
- Date: `dd/mmm/yyyy` with a lowercase Portuguese month (`14/nov/2024`, `04/nov/2025`).
- Time: `- HH MM SS` (spaces instead of colons).
- Amount: `R$ 150,00` / `R$ 675,00`.
- Footer: `PicPay Instituição de Pagamento S.A` and `CNPJ nº 22.896.431/0001-10`; PDF metadata
  `Creator: PicPay Bank S.A.`.
- The receipt's `De`/`Para` blocks identify the owner and counterparty; the owner-side document is
  masked (`***.000.000-**`), so the holder test must treat masks as wildcards per the contract.
- **Refund receipts were not sampled for PicPay.** Both samples are ordinary payments. Whether
  PicPay prints the refund's `D…` id and the original `E…` id on a refund receipt, and with which
  labels, is unverified.

---

## 6. Open Finance

### 6.1 Participation

PicPay is an Open Finance participant and a **data transmitter**. The official "Quem Participa"
page lists **PicPay** and **PicPay Negócios** as brands
([Quem Participa](https://openfinancebrasil.org.br/quem-participa/)). PicPay's own help says a
customer can share PicPay data with another institution, and gives the app path: in the other
institution, select PicPay as the source, choose the data, confirm in the PicPay app
([personal sharing](https://meajuda.picpay.com/hc/pt-br/articles/4407857372051-Como-compartilho-e-gerencio-meus-dados-no-Open-Finance-do-PicPay)).
The company help says the same for PicPay Empresas: the process starts at the receiving bank, and
the authorization is completed in the PicPay app
([company sharing](https://ajudaempresas.picpay.com/hc/pt-br/articles/15090771646619-Como-fa%C3%A7o-pra-compartilhar-meus-dados-do-PicPay-Empresas-com-outra-institui%C3%A7%C3%A3o)).
Open Finance is free for the PicPay customer
([what Open Finance is](https://meajuda.picpay.com/hc/pt-br/articles/4407855752083-O-que-%C3%A9-o-Open-Finance-e-como-ele-funciona-no-PicPay)).

`PicPay Negócios` is the company brand; Klavi lists both connector codes: **380 PicPay**
(`NATURAL` = PF) and **2380 PicPay Negócios** (`LEGAL` = PJ)
([Klavi participant institutions](https://docs.klavi.ai/connect/participant-institutions)).
Pluggy lists **PicPay** (Pessoal) with accounts, transactions, credit cards and investments, and
**PicPay Negócios** (Empresarial) with accounts and transactions only
([Pluggy coverage](https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage)).
Openi lists PicPay PJ/PF
([Openi — PicPay](https://openi.com.br/integracoes/picpay)). Organizze lists PicPay among its
connectable banks; PJ accounts require the Conectado Plus plan
([Organizze help](https://ajuda.organizze.com.br/hc/pt-br/articles/34229891699475-Web-Conex%C3%A3o-Banc%C3%A1ria-O-que-%C3%A9-a-Conex%C3%A3o-Banc%C3%A1ria-no-Organizze)).
Belvo supports **PicPay retail only** (`ofpicpay_br_retail`), with 12 months of historical data
and accounts/transactions
([Belvo institutions](https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions)).

| Aggregator with a developer API | PicPay PF | PicPay PJ | Notes |
|---|---|---|---|
| Pluggy | yes | yes (PicPay Negócios) | PF: accounts, transactions, cards, investments; PJ: accounts and transactions only |
| Belvo | yes | no PicPay-branded business connector in the list | 12 months historical |
| Klavi | yes (380) | yes (2380) | `NATURAL` / `LEGAL` |
| Openi | yes | yes | "contas PJ e PF" |
| Organizze | yes | yes, Conectado Plus | REST API v2 and remote MCP |
| Celcoin | unknown | unknown | Celcoin's help only points to the official Open Finance list; no PicPay-specific connector list was found |

**Banco Original in Open Finance:** Openi lists Banco Original PJ/PF and says balances/statements
arrive via Open Finance ([Openi — Original](https://openi.com.br/integracoes/original)), but the
official "Quem Participa" page did not show an "Original" brand in the 2026-10 snapshot, and
Pluggy/Belvo/Klavi do not list Original. The discrepancy is unresolved; treat Original's Open
Finance reachability as unverified.

**Important for DREX:** Open Finance Brasil's Accounts API does not expose `endToEndId`; the only
transaction identifier is `transactionId` (institution-defined, not guaranteed to equal the Pix
id). The repository's `docs/research/open-finance-accounts-api.md` §4.2–4.3 and §13.1 document
this. A PicPay Open Finance row can therefore feed an **unconfirmed** entry or enrich a receipt,
but cannot create a confirmed history entry by itself.

---

## 7. Cost and friction

### 7.1 Pix fees

- **Free** for Pix transfers/receipts using keys created in the Pix area (phone, CPF/CNPJ,
  e-mail, random), QR Code/Copia e Cola generated in the Pix area, and same-owner transfers
  ([Pix fees](https://ajudaempresas.picpay.com/hc/pt-br/articles/26341733044507-O-Pix-cobra-tarifas)).
- **0.99 % per receipt** on: Link de Pagamento, QR Code na Plaquinha, QR Code impresso via app,
  and PicPay Maquininha (same article). This is the merchant acquiring fee; it is not stated to be
  the API Checkout fee.
- **Checkout E-commerce fees are not public.** The help tells the merchant to view them in the
  PicPay Empresas app or panel under "Taxas e Parcelamento"
  ([Checkout fees](https://ajudaempresas.picpay.com/hc/pt-br/articles/27710411373723-Quais-s%C3%A3o-as-taxas-do-Checkout-E-commerce-do-PicPay)).
- The reconciliation file is free
  ([reconciliation file](https://ajudaempresas.picpay.com/hc/pt-br/articles/15090719150875-Eu-pago-pelo-arquivo-para-concilia%C3%A7%C3%A3o)).
- The consumer MCP integration and Open Finance are free for the customer
  ([MCP article](https://meajuda.picpay.com/hc/pt-br/articles/54860607226003-O-que-%C3%A9-o-PicPay-no-Claude-e-o-que-d%C3%A1-pra-consultar);
  [Open Finance](https://meajuda.picpay.com/hc/pt-br/articles/4407855752083-O-que-%C3%A9-o-Open-Finance-e-como-ele-funciona-no-PicPay)).

### 7.2 Contracting and approval

- **Checkout E-commerce:** apply at `ecommerce-gateway.picpay.com` with company data; the
  commercial team contacts the company; integration can be in-house or via a partner. There is no
  published SLA, minimum contract or time to production credentials
  ([how to obtain Checkout](https://ajudaempresas.picpay.com/hc/pt-br/articles/27710479350939-Como-obter-o-Checkout-E-commerce-do-PicPay)).
- **PCI DSS:** any establishment integrating the Checkout API must have PCI DSS compliance
  certification ([security](https://developers-business.picpay.com/pix/docs/security)). This is a
  significant friction item for a small deployment.
- **Production credentials:** once Checkout is enabled, they are self-service in the Painel
  Lojista (`Integrações` → `Gerar Token` → `Checkout`), with a 5-minute token and a 7-day overlap
  when rotating ([production credentials](https://ajudaempresas.picpay.com/hc/pt-br/articles/22746950703131-Como-gerar-as-credenciais-de-produ%C3%A7%C3%A3o-para-integra%C3%A7%C3%A3o)).
- **Pix Out:** no contracting path or certificate availability is published; the mTLS page says
  "Em breve" and the docs are beta/unreleased.
- **Remessa de Crédito:** request contact via the form; the team explains conditions and
  onboarding ([how to contract](https://ajudaempresas.picpay.com/hc/pt-br/articles/15090718075291-Como-contrato-o-servi%C3%A7o-de-remessa-de-cr%C3%A9dito)).
- **Time to production / minimum contract:** unknown; nothing published.

---

## 8. What DREX would need for this institution

### 8.1 Best available path today

**Personal account (PF):**

1. **Receipts are the only source that carries the `endToEndId`.** The app produces a PDF with a
   text layer; the label is `ID da transação`, and the value is split across two lines. The user
   can download/share it, or ask PicPay AI for a recent receipt. This is a manual, per-receipt
   flow; there is no personal Pix webhook or list API.
2. **Open Finance** (PicPay as transmitter, via Pluggy/Belvo/Klavi/Openi/Organizze) gives the
   account statement and counterparty data, but **no `endToEndId`**. Use it to create
   `unconfirmed` entries and enrich receipts; do not mint a Pix id from `transactionId`.
3. **PicPay MCP `statements_list`** gives a read-only 90-day statement (type, description,
   amount), with no e2e and no structured counterparty. It is useful for reconciliation and for
   finding missing movements, not for identity.

**Company account (PJ):**

1. **If the company sells through PicPay Checkout / API Pix:** create charges with
   `POST /charge/pix`, receive the `endToEndId` in the charge webhook, and reconcile with
   `GET /charge/{merchantChargeId}`. This is the only released API that delivers an e2e, and it
   covers only charges the company created. There is no list endpoint and no documented retention.
2. **If the company only has a PicPay Empresas account (no Checkout):** there is no API Pix and no
   REST statement API. Use Open Finance (`PicPay Negócios`), the app exports (PDF/CSV/Excel/OFX),
   the daily SFTP extract (layout unknown), and receipts. None of these is documented to carry the
   e2e; receipts are the likely e2e source.
3. **Sent Pix:** the released API cannot send. The beta Pix Out API (`POST /pix/transfer/async`,
   `GET /pix/transfer/{transferId}`, mTLS webhook) is the only documented path that returns the
   outgoing e2e, but it is explicitly unreleased and its certificates are "Em breve". Do not
   build a production dependency on it yet.

### 8.2 Concrete DREX work items

1. **Add a PicPay charge-webhook relay/adapter.** Accept the envelope
   `{type, eventDate, merchantDocument, merchantCode, id, data}`; verify the static
   `Authorization` token and the `event-type`/`event_type` header; iterate
   `data.transactions[]`; keep only `paymentType == "PIX"`; map
   `pix.endToEndId` → `e2e_id`, `amount` (cents) → `amount_cents`, `createdAt`/`updatedAt` →
   `occurred_at`, `pix.payer` → `counterparty`, and `merchantChargeId`/`transactionId`/`qrCode` →
   `raw`. Post the result to `POST /v1/ingest/pix` (or a new connector endpoint; do not overload
   the BCB `/v1/hooks/{token}/pix` contract).
2. **Add a per-charge poller** for `GET /charge/{merchantChargeId}` to reconcile missed webhooks.
   Treat the response's `endToEndId` as optional (the schema does not list it, although the
   examples show it) and do not treat `refunds[].refundId` as a `D…` id.
3. **Do not rely on refunds from the released API.** `refunds[]` has no `rtrId`/status/natureza;
   the beta async refund's `refund_id` is labelled "endToEndId do BACEN" but its example is `E…`,
   not `D…`. Keep refunds as unlinked or raw until a real `D…` id is observed.
4. **Add a Pix Out adapter for the beta product, feature-flagged off by default.** Map
   `POST /pix/transfer/async` (request `merchantTransactionId`, `receiver`, `info`, `amount`) and
   the `PROCESSED` webhook (`endToEndId`, `receiver`, `amount`) to an `out` entry; handle
   `REFUNDED` with `endToEndOriginalId`/`originalTransactionAmount`; only lookup by `transferId`.
   Gate it on the mTLS certificates actually being available.
5. **Extend the receipt parser for the verified PicPay layout.** Label `ID da transação`; join
   the next line; accept 28+4 and 24+8 splits; date `dd/mmm/yyyy`; time `- HH MM SS`; footer
   `PicPay Instituição de Pagamento S.A` / CNPJ `22.896.431/0001-10`; PDF `Creator: PicPay Bank
   S.A.` as a hint. Reject a PDF without a text layer rather than OCR it silently.
6. **Add PicPay/PicPay Negócios Open Finance mappings.** Accept `transactionId` as an
   `external_id` for an `unconfirmed` entry (the contract already supports this); do **not** treat
   it as an e2e; map the OF counterparty fields to the unconfirmed entry so a later receipt can
   confirm it.
7. **Add ISPB aliases and disambiguation.** `22896431` = PicPay IP, `09516419` = PicPay Bank,
   `92894922` = Banco Original. Never infer the account's ISPB from the `E…` prefix. Add a
   `short_name` alias `PicPay` that maps to both 22896431 and 09516419, and keep Original separate.
8. **Add a receipt-retention/statement note to the UI.** The app shows receipts for 18 months and
   statements from 2025-01-01; older receipts/statements need support. This affects how far back a
   personal-account backfill can go.
9. **Add an optional MCP statement puller.** If DREX wants a personal-account statement without
   Open Finance, implement the PicPay MCP `statements_list` (90-day max, `limite` default 15,
   `tipo` RECENTE/FUTURO). It must create `unconfirmed` entries, never history entries, because the
   schema has no e2e.
10. **Add a company SFTP extract ingestion job (after obtaining the layout).** The daily SFTP file
    is the only automated company statement feed documented; its fields and whether it carries
    `endToEndId` are unknown. Request a sample/layout from PicPay before writing the mapper.
11. **Document the onboarding gates.** Checkout approval is commercial; PCI DSS certification is
    required; the API token is self-service after approval; fees are in the panel, not public.
    DREX cannot get PicPay API credentials for a personal account because none exist.

---

## Unverified

Access failures observed during this survey: the canonical `picpay.github.io/pix/...` URLs return
GitHub Pages "Site not found" (the docs are served through `developers-business.picpay.com/pix/...`);
`https://developers-business.picpay.com/pix/swagger/*.json` returns HTTP 403;
`https://www.original.com.br/` returns HTTP 403 and `developers.original.com.br` /
`api.original.com.br` do not resolve; `https://studio.picpay.com/produtos/b2p/api-reference`
fails with `ERR_TLS_CERT_ALTNAME_INVALID`; the PicPay Empresas article
`.../46079301991323-Posso-compartilhar-comprovante-por-WhatsApp-ou-e-mail` redirects to a Zendesk
sign-in (HTTP 403); and the PicPay press-release body is client-rendered, so only its title/meta
description were readable. These are recorded as findings, not as evidence of absence.

The following are gaps, not findings. Anything marked `unknown` in the JSON is listed here.

1. **Pix Out beta status.** The `/docs/next` pages are explicitly unreleased/beta; the mTLS
   certificates and the mTLS flow are "Em breve". Whether any seller can use Pix Out in production
   today, and whether the production host is live, is unknown.
2. **Pix Out authentication composition.** The mTLS page covers Cash Out; the API reference also
   shows HTTP Bearer auth. Whether Pix Out requires mTLS only or mTLS plus an OAuth2 token is not
   stated.
3. **Pix Out `endToEndId` examples.** `EN3192310` is not a 32-character Pix id; the docs may be
   truncated placeholders. No real Pix Out payload was observed.
4. **Charge webhook retry policy.** No schedule, delivery guarantee or dead-letter policy is
   documented for the Pix IN/charge webhook. The PIX refund webhook does document exponential
   backoff; that is a different event.
5. **Charge webhook header name.** The prose says `event_type`, the curl example says
   `event-type`. The actual header was not observed.
6. **Charge API retention and history.** No maximum window or retention is documented for charges;
   whether `GET /charge/{merchantChargeId}` still returns old charges is unknown.
7. **`GET /charge/{merchantChargeId}` schema vs example.** The response schema lists
   `pix.qrCode`/`qrCodeBase64` but not `endToEndId`; the examples show `endToEndId`. Whether the
   field is always present after payment is unknown.
8. **Whether a Pix received outside a charge appears anywhere in the API.** The webhook is
   charge-status driven; no endpoint lists arbitrary received Pix. This is an inference from the
   documented endpoint set, not a sentence in the docs.
9. **MEI eligibility.** No source says whether a MEI can contract Checkout/API Pix or use the full
   Pix features. The company article only describes "Empresário Individual" with up to two
   partners.
10. **Automatic e-mail of a Pix receipt.** No article says PicPay e-mails a Pix receipt
    automatically; the documented flow is manual share/download, and the 18-month limit.
11. **Receipt share MIME.** Only PDFs with a text layer were verified; whether the app can also
    share an image or plain text is unknown.
12. **Company SFTP layout.** No field list/sample; whether the daily extract carries `endToEndId`,
    counterparty name/document/bank is unknown.
13. **MCP statement `description` content.** The schema has no e2e/counterparty fields; whether the
    free-text `description` includes a counterparty name is unknown.
14. **MCP authentication for third-party clients.** The help describes the Claude connector and a
    6-digit app password; the MCP doc mentions a "Client ID". Whether a non-Claude client can
    authenticate and pull `statements_list` is unknown.
15. **Banco Original's current Open Finance participation and API.** The official "Quem Participa"
    snapshot did not show an Original brand; Openi lists Original PJ/PF; Original's site returned
    403 and no developer portal resolved. Whether Original still has retail accounts or a Pix API
    is unknown.
16. **Which PicPay ISPB receives a Pix to a key.** The app account is the IP (22896431), but
    investment balances are at PicPay Bank (09516419); no source says which ISPB is the Pix
    receiver for a given key/account.
17. **Full OAuth scope list.** Only the example
    `ecommerce.checkout.transactional credential.client_secret.rotate` is published; the complete
    set is not.
18. **mTLS CA/subject and IP allowlist.** No CA name or IP allowlist is published for Pix Out or
    the webhook.
19. **Celcoin support for PicPay.** Celcoin's help points to the official Open Finance list; no
    PicPay-specific connector page was found.
20. **Contracting time / minimum contract.** No published SLA, minimum volume or time to
    production credentials for Checkout, Pix Out or Remessa de Crédito.
21. **Whether the PicPay MCP serves company accounts.** The tool document's "Client ID da loja"
    placeholder suggests a merchant variant; the help article is personal. The same endpoint may
    serve both, or they may be separate connectors.
22. **PicPay refund receipt layout.** No refund receipt sample was found; whether it prints both the
    refund id and the original e2e, and with which labels, is unknown.
23. **Whether Pix Out really returns a usable e2e in production.** The documented signatures name
    `endToEndId`, but the only examples are not valid 32-character ids; `sent_pix.carries_e2e` is
    therefore `unknown` rather than `yes`.
