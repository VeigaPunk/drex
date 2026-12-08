# Efí (Efí Bank / Efí Pay) — reconnaissance for DREX

Reconnaissance date: 2026-12-07. Read-only on the repository; this file and `efi.json` are the only outputs.
Method: official developer docs (`dev.efipay.com.br`), the institution's site/help center (`sejaefi.com.br`),
the official Efí webhook certificate chains (`certificados.efipay.com.br`), the public Efí SDK on npm/unpkg,
Banco Central's active-Pix-participants list, the official Open Finance Brasil directory API, and the
published coverage pages of Pluggy/Openi/Klavi/Celcoin. Where a page was fetched raw, the URL is the citation.

Access notes: GitHub's unauthenticated org API returned **403** (rate limit), so the Efí SDK was read from
npm/unpkg (`sdk-node-apis-efi@2.0.1`). `docs.belvo.com` did not resolve (NXDOMAIN); `developers.belvo.com`
was used. `https://pix.api.efipay.com.br`, `https://pix-h.api.efipay.com.br` and
`https://extratos.api.efipay.com.br` return **403 without the client certificate**, which is expected mTLS
behaviour, not a missing page. The Portuguese webhook page omits the skip-mTLS section that the English page
has; both are official.

Snapshot:

| Item | Value | Source |
|---|---|---|
| Legal name (BCB Pix list) | **EFÍ S.A. - IP** | [BCB active Pix participants, 2026-12-07](https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix_pdf/lista-participantes-instituicoes-em-adesao-pix-20261207.pdf) |
| Legal name (Open Finance directory) | **EFI S.A. - INSTITUICAO DE PAGAMENTO** | [Open Finance Brasil directory](https://data.directory.openbankingbrasil.org.br/participants) |
| ISPB | **09089356** | both sources above; the repo mirror is `server/data/participants.json` (entry `EFÍ S.A. - IP`) |
| CNPJ | **09.089.356/0001-18** | BCB list; Open Finance directory (`RegistrationNumber`) |
| Brand | **Efí Bank** (consumer), **Efí Pay** (developer/API) | [site footer](https://sejaefi.com.br/tarifas); [receipt sample](https://dev.efipay.com.br/img/comprovante.png) |
| Pix participation | Direct SPI participant; Pix **Facultativa**; **Provedor de Conta Transacional**; payment transactions **Sim** | BCB list, row 633 |
| Open Finance role | **Payment initiator (ITP)** only; no accounts/data families | Open Finance directory; [Efí API Open Finance product page](https://sejaefi.com.br/efi-pay/api-open-finance) |

A second identifier appears in Efí's own reconciliation file: the *bank code* **364** in the CSV header
(`CA;Efí;364;...`), which is not the ISPB ([layout PDF v5.0, p. 4](https://gerencianet-pub-prod-1.s3.us-east-1.amazonaws.com/Extrato_conciliacao_API_Pix_v5.0.pdf)).

---

## 1. Identity and customer segments

- **What account holders bank with:** the payment institution **EFÍ S.A. - IP**, ISPB **09089356**,
  CNPJ **09.089.356/0001-18**. BCB classifies it as *Instituição de Pagamento*, authorised, direct SPI
  participant, and a **Provedor de Conta Transacional** ("transactional account provider"), with
  "Transação de Pagamento: Sim" and no cash-out/troco facilitator role (FSS: Não)
  ([BCB list, 2026-12-07](https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix_pdf/lista-participantes-instituicoes-em-adesao-pix-20261207.pdf), row 633).
  There is no second Efí bank entity in that list, and the Open Finance directory has one organisation
  with the same CNPJ/ISPB ([directory](https://data.directory.openbankingbrasil.org.br/participants)).
- **Brand:** the site and receipts say "Efí Bank"; the footer still identifies the legal entity as
  "Efí - Instituição de Pagamento" ([tarifas page footer](https://sejaefi.com.br/tarifas)). The receipt
  sample prints "EFI S.A. - Instituição de Pagamento", CNPJ `09.089.356/0001-18`, and an "Ouvidoria
  0800 940 0361" line ([sample](https://dev.efipay.com.br/img/comprovante.png)).
- **Segments: both.**
  - Personal: **Efí Pro**, described as the account for entrepreneurs "mesmo que você não tenha ponto
    físico, nem CNPJ" ([Efí Pro](https://sejaefi.com.br/efi-bank/efi-pro)). This is a PF account with
    receiving tools and API access (the send-Pix docs publish separate limits for "Contas Efí Pro").
    Efí's official community is explicit: there are two CPF account types, "Efí para você" (no API) and
    "Efí Pro" (API); the upgrade is free and does not go through analysis, and "as APIs de Cobrança, Pix
    e Pix via Open Finance estão disponíveis para as contas Efí Pro"
    ([thread](https://comunidade.sejaefi.com.br/discussao/acesso-apis-contas-cnpj-cpf-efi-pro-38);
    [upgrade thread](https://comunidade.sejaefi.com.br/discussao/upgrade-conta-efi-pro-criacao-aplicacao-pix)).
  - Company: **Efí Empresas** — the PJ product; the tariff page and the send-Pix docs use "Conta Efí
    Empresas" ([tarifas](https://sejaefi.com.br/tarifas);
    [send Pix](https://dev.efipay.com.br/docs/api-pix/envio-pagamento-pix)).
  - MEI: not separately documented. A MEI has a CNPJ and therefore opens the PJ product; the docs do
    not single out MEI. `[INFERENCE]` from the account/CNPJ model.
- **Not a bank:** it is a payment institution holding transactional/payment accounts, not a commercial
  bank. No "Efí S.A. - Banco" entry exists in the BCB Pix list or the Open Finance directory.

Sources: BCB list above; [Open Finance directory](https://data.directory.openbankingbrasil.org.br/participants);
[Efí Pro](https://sejaefi.com.br/efi-bank/efi-pro); [tarifas](https://sejaefi.com.br/tarifas);
[receipt sample](https://dev.efipay.com.br/img/comprovante.png).

---

## 2. Banco Central API Pix — receiving side

### 2.1 Offered, to whom, and how credentials are obtained

**Offered: yes.** Efí implements the BCB API Pix (v2 paths: `/v2/cob`, `/v2/cobv`, `/v2/lotecobv`, `/v2/loc`,
`/v2/webhook/{chave}`, `/v2/pix`, `/v2/pix/{e2eId}/devolucao/{id}`) and documents it as "API Pix Efí"
([credentials page](https://dev.efipay.com.br/docs/api-pix/credenciais);
[immediate charges](https://dev.efipay.com.br/docs/api-pix/cobrancas-imediatas);
[webhooks](https://dev.efipay.com.br/docs/api-pix/webhooks)).

**Who:** both personal and company accounts. The docs only require "uma Conta Digital Efí"; the send-Pix
page publishes limits for both "Contas Efí Pro" and "Contas Efí Empresas", which is direct evidence that
both account types can hold API applications ([credentials](https://dev.efipay.com.br/docs/api-pix/credenciais);
[send Pix](https://dev.efipay.com.br/docs/api-pix/envio-pagamento-pix)). For PF, the API-enabled product is
**Efí Pro**; a plain "Efí para você" account has no API access
([community](https://comunidade.sejaefi.com.br/discussao/acesso-apis-contas-cnpj-cpf-efi-pro-38)).
MEI is covered as PJ (CNPJ), not as a separate product. `[INFERENCE]`

**How a customer gets credentials** (self-service, no contract or approval documented):

1. Open the Efí account (web/app); API menu → "Criar aplicação".
2. Enable "API Pix" and select the scopes for **Produção** and **Homologação** (editable later).
3. The application receives **two pairs** of `Client_Id`/`Client_Secret`, one per environment.
4. API → "Meus Certificados" → choose environment → "Novo Certificado" → description → confirm →
   download the **P12/PFX immediately** (it cannot be downloaded again). Up to **5 certificates per
   environment**; one certificate can be used by several applications.
5. Every request — including the OAuth token request — must present the P12. OAuth is
   **HTTP Basic** (`Client_Id:Client_Secret`) with `grant_type=client_credentials` at `POST /oauth/token`.
6. Production base URL `https://pix.api.efipay.com.br`; homologation `https://pix-h.api.efipay.com.br`.

Sources: [credentials page](https://dev.efipay.com.br/docs/api-pix/credenciais) (sections "Obtendo as
credenciais", "Gerando um certificado P12", "Rotas base", "Autorização com OAuth2").

**Scopes (full list, relevant ones in bold):** `cob.write`, `cob.read`, `pix.write`, **`pix.read`**,
**`pix.send`**, **`gn.pix.send.read`**, **`webhook.write`**, `webhook.read`, `payloadlocation.write/read`,
`gn.pix.evp.write/read`, `gn.balance.read`, `gn.settings.write/read`, **`gn.reports.write`**,
**`gn.reports.read`**, `cobv.write/read`, `gn.split.read/write`, `lotecobv.read/write`,
`gn.infractions.write/read`, `gn.qrcodes.pay`, **`gn.receipts.read`**, `rec.read/write`,
`solicrec.read/write`, `cobr.read/write`, `payloadlocationrec.read/write`, `webhookrec.read/write`,
`webhookcobr.read/write` ([credentials page](https://dev.efipay.com.br/docs/api-pix/credenciais)).

**Certificate requirements:** the client certificate is generated **by Efí inside the account** as a P12;
self-signed client certificates are not part of the flow; the P12 is mandatory on all requests including
token issuance ([credentials page](https://dev.efipay.com.br/docs/api-pix/credenciais)).

**Sandbox:** yes — a functional homologation environment (`https://pix-h.api.efipay.com.br`) with
deterministic Pix behaviour by amount: R$ 0.01–10.00 is confirmed and generates a webhook; R$ 10.01–20.00
is rejected with a webhook; above R$ 20.00 is rejected at the request without a webhook; R$ 4.00 generates
two R$ 2.00 refunds; R$ 5.00 generates one R$ 5.00 refund; key sends only work with the homologation test
key (an e-mail key whose address is obfuscated in the fetched page as `[email protected]`; read it on the
docs page) ([send Pix, "Instruções para testes em Homologação"](https://dev.efipay.com.br/docs/api-pix/envio-pagamento-pix)).

### 2.2 Webhook registration

- Endpoint: **`PUT /v2/webhook/:chave`**, scope `webhook.write`, body `{"webhookUrl": "https://…"}`.
  The URL must be HTTPS. One URL can serve many keys; **one key can point to only one URL**.
- At registration Efí sends a **test notification to the registered URL** (the base URL, not `/pix`).
- Real callbacks are sent to **`{webhookUrl}/pix`** (the BCB standard suffix). To suppress the suffix,
  register the URL with **`?ignorar=`** (e.g. `https://host/webhook?ignorar=`); this is an Efí extension.
- Registration failures include `A URL do webhook deve usar o protocolo HTTPS`,
  **`A autenticação de TLS mútuo não está configurada na URL informada`**, `A URL informada está inacessível`,
  timeout, `ECONNRESET/EPIPE`, and non-2xx responses
  ([webhooks, "Configurar o webhook Pix"](https://dev.efipay.com.br/docs/api-pix/webhooks)).
- For Pix Automático there are separate webhook registrations whose real callbacks get **`/rec`** and
  **`/cobr`** suffixes, again suppressible with `?ignorar=` (same page, sections for "recorrências" and
  "cobranças").

### 2.3 Callback authentication

**Default: mutual TLS with Efí's private CA.**

- Efí publishes two chain files:
  production `https://certificados.efipay.com.br/webhooks/certificate-chain-prod.crt` and
  homologation `https://certificados.efipay.com.br/webhooks/certificate-chain-homolog.crt`
  ([webhooks page](https://dev.efipay.com.br/docs/api-pix/webhooks)).
- At registration Efí performs **two requests**: first **without** a client certificate, expecting the
  server to reject it; then **with** the Efí certificate, completing the handshake. TLS **1.2 minimum**.
- Production chain, inspected with OpenSSL on 2026-12-07 (2 certificates):
  - **Leaf**: subject `C=BR, ST=Minas Gerais, O=Efi S.A. - Instituicao de Pagamento, OU=Infraestrutura,
    CN=webhook.efipay.com.br, emailAddress=infra@sejaefi.com.br`; issuer `…CN=Efi Pay Root CA…`;
    serial `02`; RSA 4096; `sha512WithRSAEncryption`; validity 2023-05-25 → 2033-05-22;
    **`Basic Constraints: critical, CA:TRUE, pathlen:0`**; Key Usage `Digital Signature, Certificate Sign,
    CRL Sign`; **no Extended Key Usage at all**; SAN `DNS:*.efipay.com.br`;
    SHA-256 `B8:A4:CC:20:E3:CB:06:40:1B:32:73:F5:F0:8F:DC:E5:23:BC:6A:96:17:06:91:1C:50:06:47:FC:F0:8B:38:61`.
  - **Root**: self-signed `CN=Efi Pay Root CA` (same O/OU/email), serial
    `36:F0:3A:55:5F:AE:17:B7:B2:02:86:3B:26:D9:58:42:4C:A8:AB:27`; RSA 4096; sha512; validity
    2023-05-09 → 2038-05-05; `CA:TRUE` (no pathlen); Key Usage same; SAN `DNS:*.efipay.com.br`;
    SHA-256 `E4:3A:AD:AA:EB:98:AE:4B:0A:E6:38:24:06:AC:B9:7D:52:74:9C:75:FC:20:BB:64:7F:E4:94:76:E0:35:80:6D`.
  - Chain verification: `openssl verify -CAfile root leaf` → OK; `-purpose sslclient` → OK (because the
    leaf has **no EKU**, OpenSSL does not restrict the purpose). The oddity is that the certificate Efí
    presents as a **client** identity is itself a **CA certificate** (pathlen 0) for `*.efipay.com.br`,
    not a normal end-entity leaf, and the root also carries the wildcard SAN.
  - Practical consequence: a proxy that pins the private root and accepts the chain works with standard
    OpenSSL/nginx `ssl_verify_client`; a validator that **requires `clientAuth` EKU** still passes (no EKU
    means unrestricted), but one that **rejects CA:TRUE certificates as client certs** will fail.
    Pin issuer + CN + fingerprint, not only the SAN. `[INFERENCE]` for non-OpenSSL stacks.
  - Homologation leaf: `CN=webhook-h.efipay.com.br`, serial `03`, validity 2023-05-25 → 2033-05-22, same
    issuer/root.

**Optional additional layers** (documented, recommended together):

- **IP allowlist**: accept only Efí's IP **`34.193.116.226`** ("IP atualmente utilizado nas comunicações")
  ([webhooks, "Validação por IP"](https://dev.efipay.com.br/docs/api-pix/webhooks)).
- **Static secret in the URL**: register the webhook with a query parameter such as
  `?hmac=xyz&ignorar=`; every callback then carries that parameter, and the receiver must validate its
  presence/value. This is **not** a body HMAC, signature, timestamp or nonce; it is a shared secret in the
  URL ([webhooks, "Utilizando HMAC na URL do webhook"](https://dev.efipay.com.br/docs/api-pix/webhooks)).
- No HTTP header token, no body signature, and no per-message HMAC is documented. mTLS is the only
  cryptographic authentication of the sender.

### 2.4 Documented no-mTLS option (`x-skip-mtls-checking`)

The **English** docs have a section that the Portuguese page does not:

- "For hosting on shared servers, there may be restrictions regarding the insertion of certificates
  generated by another entity, such as our CA, for example. Therefore, we provide the option to skip
  mTLS, which allows registering the webhook without the need for mTLS validation."
- "we will always send the certificate in webhooks, whether in registration or in Pix notification.
  However, when skip-mTLS is used, you, the integrating party, are responsible for validating our
  certificate."
- Recommended compensating controls: the IP allowlist (`34.193.116.226`) and a hash in the URL
  (`?hmac=xyz&ignorar=`).
- Registration: pass the header **`x-skip-mtls-checking: true`** (or `false` to enforce mTLS).
  ([English webhooks page, "Skip-mTLS"](https://dev.efipay.com.br/en/docs/api-pix/webhooks)).

The official community confirms the header is mandatory in the request and that `true` skips validation
(used with webhook.site in homologation):
[Obrigatoriedade da Propriedade x-skip-mtls-checking](https://comunidade.sejaefi.com.br/discussao/obrigatoriedade-x-skip-mtls-checking-webhook-23);
[Testes de Webhooks e Uso do mTLS](https://comunidade.sejaefi.com.br/discussao/testes-webhooks-mtls-34).
The docs do not say `true` is rejected in production; the community frames it as a testing/homologation
measure. Treat production skip-mTLS as **unverified** and, if used, enforce IP + URL secret.

### 2.5 Retry behaviour

- Each callback waits for a **2XX**; timeout **60 seconds**. Non-2XX triggers up to **9 notification
  attempts in total** (the text says "até 9 novas tentativas", but the table lists 9 attempts including
  the first): attempt 1 immediate; attempts 2–4 after 5 min each; 5 after 10 min; 6 after 20; 7 after 40;
  8 after 80; 9 after 160 min. After that, no automatic re-send
  ([webhooks, "Recebendo Callbacks"](https://dev.efipay.com.br/docs/api-pix/webhooks)).
- Manual re-send: **`POST /v2/gn/webhook/reenviar`**, scope `webhook.write`, body
  `{"tipo":"PIX_RECEBIDO|PIX_ENVIADO|DEVOLUCAO_RECEBIDA|DEVOLUCAO_ENVIADA","e2eids":[…]}`; 1–1000 ids,
  no duplicates. It is available for transactions from 27/12 10:00 and for at most **30 days**; the
  re-send is attempted **once** and is **not rescheduled**, unlike normal sends. Refund/webhook re-sends
  send the whole `devolucoes` array rather than one webhook per refund
  ([webhooks, "Reenviar webhook Pix"](https://dev.efipay.com.br/docs/api-pix/webhooks)).

### 2.6 Received-Pix list endpoint (`GET /v2/pix`)

- **`GET /v2/pix`**, scope `pix.read`. `inicio` and `fim` are **mandatory** query parameters
  (RFC 3339). The BCB spec also defines optional filters `txid`, `txIdPresente`, `devolucaoPresente`,
  `finalidadeMED`, `cpf`, `cnpj`, `paginacao.paginaAtual`, `paginacao.itensPorPagina`; Efí's page
  re-documents only `inicio`/`fim` and the pagination, so which optional filters Efí accepts is unverified
  ([Efí "Gestão de Pix"](https://dev.efipay.com.br/docs/api-pix/gestao-de-pix);
  [BCB OAS 2.10.0 `/pix`](https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml)).
- Response: `{"parametros":{inicio,fim,paginacao:{paginaAtual,itensPorPagina,quantidadeDePaginas,
  quantidadeTotalDeItens}},"pix":[{endToEndId,txid,valor,chave,horario,infoPagador,
  pagador:{contaBanco:{codigoBanco}},devolucoes:[…]}]}`. The docs' list example uses
  `itensPorPagina: 100` (an example, not a documented maximum)
  ([Gestão de Pix](https://dev.efipay.com.br/docs/api-pix/gestao-de-pix)).
- Single lookup: **`GET /v2/pix/:e2eId`**, scope `pix.read`, with `?exibirCodigoBanco=true` to include
  the payer's bank code.
- **Maximum window and retention: not documented.** Neither the Efí page nor the BCB OAS states a
  maximum `inicio`–`fim` span or how long received Pix remain queryable. Marked unknown below.
- Received Pix from **static QR codes are only notified if the charge has a `txid`**; otherwise the
  webhook never fires and only polling (`GET /v2/pix`) can see them
  ([webhooks, "Configurar o webhook Pix"](https://dev.efipay.com.br/docs/api-pix/webhooks)).

### 2.7 Callback body and deviations from the BCB standard

Standard received-Pix callback (BCB shape) **plus** Efí-specific fields:

```json
{"pix":[{
  "endToEndId":"E090893562024101648554e991d24ccb",
  "txid":"c547f5f498c0420a9d1db5970a0d34c3",
  "chave":"ca179e79-df8a-4717-b915-549f1de4d31d",
  "valor":"0.01",
  "horario":"2024-10-16T18:56:36.000Z",
  "infoPagador":"Pedido X",
  "gnExtras":{
    "pagador":{
      "nome":"EFI SA - INSTITUICAO DE PAGAMENTO",
      "cnpj":"09089356000118",
      "codigoBanco":"09089356",
      "contaBanco":{"codigoBanco":"60746948","agencia":"1234","conta":"1234567","tipoConta":"cacc"}
    },
    "split":{"id":"…","revisao":0},
    "tarifa":"0.01"
  }
}]}
```

- `gnExtras` is an **item-level extra object** not in the BCB schema. Subfields observed:
  `pagador{nome, cpf|cnpj, codigoBanco, contaBanco{codigoBanco,agencia,conta,tipoConta}}`,
  `split{id,revisao}`, `tarifa`. `gnExtras.pagador` is optional (it appears when payer data is available).
- `devolucoes[]` items carry an extra **`natureza`** (e.g. `MED_FRAUDE`) besides `id`, `rtrId`, `valor`,
  `horario{solicitacao,liquidacao}`, `status` ([webhooks, "Devolução" examples](https://dev.efipay.com.br/docs/api-pix/webhooks)).
- **Security-refused receipt** uses a different envelope, not `pix[]`:
  ```json
  {"info":[{"chave":"…","pagador":{"nome":"PAGADOR DE EXEMPLO","cpf":"XXX000000XX","ispbOrigem":"12345678"},
            "valor":"0.10","status":"RECEBIMENTO_RECUSADO","motivo":"…","recusadoEm":"2026-07-22T16:00:00.000Z"}]}
  ```
  There is **no `endToEndId`** and no `txid` in this envelope
  ([webhooks, "Recebimento recusado por segurança"](https://dev.efipay.com.br/docs/api-pix/webhooks)).
- **Sent-Pix callback** (same `pix[]` array and same URL): extra fields `tipo` (`SOLICITACAO`),
  `status` (`REALIZADO` / `NAO_REALIZADO`) and `gnExtras{idEnvio, favorecido{nome,cpf,contaBanco},
  erro{codigo,origem,motivo}}`; `horario` can be `null` on rejection
  ([webhooks, "Envio" examples](https://dev.efipay.com.br/docs/api-pix/webhooks)).
- **Registration test** is sent to the base URL, before the `/pix` suffix is applied; real callbacks go to
  `{url}/pix` unless `?ignorar=` is present. That suffix is BCB-standard; the **`ignorar`** parameter is
  Efí's.
- **Static QR without `txid`**: no webhook.
- **Pix Automático** uses different envelopes (the documented example is a `cobsr` array; the page has
  separate tabs for recurrence and recurring-charge events) and different suffixes (`/rec`, `/cobr`); it
  is a separate product, not the plain received-Pix callback.

The received callback carries **no HTTP header token** and **no body HMAC**; the URL secret (`hmac` query
parameter) is only what the integrator chooses to add. `[INFERENCE]` from the absence of any such header
in the docs and examples.

---

## 3. Pix sent by the account holder

**API: yes.** Efí exposes a proprietary send-Pix API (outside the BCB API Pix standard, which covers the
receiver side):

- **`PUT /v3/gn/pix/:idEnvio`**, scope `pix.send`, **idempotent** on `idEnvio`. Body examples:
  - by key: `{"valor":"12.34","pagador":{"chave":"00000000000","infoPagador":"…"},
    "favorecido":{"chave":"<recipient key>"}}` (the docs' e-mail example is behind an anti-spam
    placeholder in the fetched page)
  - by bank data: `{"valor":"12.34","pagador":{"chave":"…"},"favorecido":{"contaBanco":{"nome":"JOSE
    CARVALHO","cpf":"00000000000","codigoBanco":"09089356","agencia":"1","conta":"123453",
    "tipoConta":"cacc"}}}`
  - validating the key holder: `favorecido.chave` + `favorecido.cpf`
  - phone key: `"+5531999998888"`
- Response `201`: `{"idEnvio":"…","e2eId":"E09089356202011251226APIff82f2e5","valor":"12.31",
  "horario":{"solicitacao":"2021-11-25T12:26:42.905Z"},"status":"EM_PROCESSAMENTO"}` — the **`e2eId` is
  returned immediately**, before settlement.
- Lookup:
  - **`GET /v2/gn/pix/enviados/:e2eId`** (scope `gn.pix.send.read`)
  - **`GET /v2/gn/pix/enviados/id-envio/:idEnvio`** (same scope)
  - both return `endToEndId`, `idEnvio`, `valor`, `chave`, `status`, `infoPagador`,
    `horario{solicitacao,liquidacao}`, `favorecido{chave|contaBanco, identificacao{nome,cpf}}`.
- **List: `GET /v2/gn/pix/enviados`** (scope `gn.pix.send.read`) with **mandatory `inicio` and `fim`**
  query parameters; "Este endpoint possui filtros … `inicio` e `fim` são obrigatórios". The docs' example
  uses a whole-year window. **No pagination parameters are documented**, and the response example is a
  single object rather than an array — likely a documentation defect; treat the array shape and
  pagination as unverified ([send Pix, "Consultar lista de Pix enviados"](https://dev.efipay.com.br/docs/api-pix/envio-pagamento-pix)).
- **Status webhook: yes.** The same webhook URL receives `pix[]` items with `tipo: "SOLICITACAO"`,
  `status: "REALIZADO" | "NAO_REALIZADO"`, `e2eId`, `valor`, `horario`, `gnExtras.idEnvio`,
  `gnExtras.favorecido{…}`, and on failure `gnExtras.erro{codigo,origem,motivo}`. The docs explicitly tell
  the integrator to "Aguarde o retorno do webhook de notificação de status do Pix enviado"
  ([send Pix](https://dev.efipay.com.br/docs/api-pix/envio-pagamento-pix);
  [webhooks, "Envio"](https://dev.efipay.com.br/docs/api-pix/webhooks)).
- **Who:** both. The docs publish daily pre-approved limits "Contas Efí Pro: R$ 0,30" and "Contas Efi
  Empresas: R$ 1,00" for self/known contacts, and state that only an **Efí Empresas** account can change
  the sending limits. The two values look like a documentation error (they are far below any plausible
  Pix limit), but they are what is published; treat the effective limits as unverified
  ([send Pix, "Instruções para o ambiente de Produção"](https://dev.efipay.com.br/docs/api-pix/envio-pagamento-pix)).
- **Same-ownership send:** the documented route is **`PUT /v2/gn/pix/:idEnvio/mesma-titularidade`**,
  scope `gn.pix.sameownership.send`; **production only** (not homologation). The section still says
  "`PUT /v3/gn/pix/:idEnvio` é idempotente" (copy of the general text), and the SDK exposes
  `pixSendSameOwnership` at `/v2/gn/pix/:idEnvio/mesma-titularidade`; the same response/status webhook
  applies ([send Pix, "Requisitar envio de Pix para contas de mesma titularidade"](https://dev.efipay.com.br/docs/api-pix/envio-pagamento-pix);
  [SDK endpoints](https://unpkg.com/sdk-node-apis-efi@2.0.1/dist/esm/constants/endpoints.js)).
- **Pay a QR code:** `PUT /v2/gn/pix/:idEnvio/qrcode` / `POST /v2/gn/qrcodes/detalhar`, scope
  `gn.qrcodes.pay` (SDK: `pixQrCodePay`) ([send Pix](https://dev.efipay.com.br/docs/api-pix/envio-pagamento-pix)).
- **Historical outgoing Pix:** yes, via `GET /v2/gn/pix/enviados?inicio&fim`; depth and pagination are
  **not documented**. The reconciliation CSV (below) is the reliable historical source.
- **Idempotency/5xx:** on a 5xx do **not** retry with a new `idEnvio`; wait for the webhook, or re-send
  with the same `idEnvio`, or query by `idEnvio` first
  ([send Pix, "Idempotência"](https://dev.efipay.com.br/docs/api-pix/envio-pagamento-pix)).

---

## 4. Statement (extrato) API

Efí offers **two different statement paths**, and only one carries the endToEndId.

### 4.1 Pix reconciliation report (CSV) — carries the e2e

- Request: **`POST /v2/gn/relatorios/extrato-conciliacao`**, scope **`gn.reports.write`**. Body:
  ```json
  {"dataMovimento":"2023-12-15",
   "tipoRegistros":{"pixRecebido":true,"pixEnviadoChave":true,"pixEnviadoDadosBancarios":true,
     "estornoPixEnviado":true,"pixDevolucaoEnviada":true,"pixDevolucaoRecebida":true,
     "tarifaPixEnviado":true,"tarifaPixRecebido":true,"estornoTarifaPixEnviado":true,
     "saldoDiaAnterior":true,"saldoDia":true,"transferenciaEnviada":true,"transferenciaRecebida":true,
     "estornoTransferenciaEnviada":true,"tarifaTransferenciaEnviada":true,
     "estornoTarifaTransferenciaEnviada":true,"estornoTarifaPixRecebido":true,
     "splitPixDevolucaoEnviada":true},
   "dadosAdicionais":{"pixRecebido":["nome"],"pixEnviadoChave":["nome","documento"]}}
  ```
- Response `202`: `{"id":"…","dataSolicitacao":"…","status":"AGUARDANDO_PROCESSAMENTO"}`; statuses
  `AGUARDANDO_PROCESSAMENTO`, `EM_PROCESSAMENTO`, `CONCLUIDO`. Average processing ~30 s.
- Download: **`GET /v2/gn/relatorios/:id`**, scope **`gn.reports.read`**; `200` returns the CSV, `202`
  while still processing, `404` if not found/another account, `500` on generation failure.
- The CSV is **one day per request** (`dataMovimento` must be before the current date), semicolon-separated,
  all fields strings. Header `CA;Efí;364;1;517613;João da Silva;2021-12-17;2021-12-10;Extrato de
  Conciliação API Pix;1.0`; trailer `T;…`; balances `SD0`/`SD1`.
- Record types and fields (layout PDF v5.0, May 2026):
  - **PR (Pix recebido)**: `Protocolo`, **`E2eid`** (32), `Txid`, `Valor`, `Documento` (payer CPF/CNPJ),
    `Info Pagador` (base64), `Info Adicionais` (base64), `Horário` (UTC), `Nome` (documented as
    "Nome do favorecido", although the row's document is the payer's — semantic ambiguity, see unverified).
  - **PEC (Pix enviado via chave)**: `Protocolo`, **`E2eid`**, `ID de Envio`, `Valor`, **`Chave`**,
    `Info Pagador` (base64), `Origem` (`API`), `Horário`, `Documento` (beneficiary), `Nome`.
  - **PEB (Pix enviado via dados bancários)**: `Protocolo`, **`E2eid`**, `ID de Envio`, `Valor`, `Nome`,
    `Documento`, **`Código do Banco`** (ISPB, 8 digits), `Agência`, `Conta + dígito`, `Tipo de conta`,
    `Info Pagador` (base64), `Origem`, `Horário`.
  - **PDE (devolução enviada)**: `Protocolo`, **`E2eid`**, `Txid`, **`ID da Devolução`**, **`RtrId`**
    (`D…`, 32), `Valor`, `Horário`.
  - **PDR (devolução recebida)**: `Protocolo`, **`E2eid`**, **`RtrId`**, `Valor`, `Horário`.
  - **EPE (estorno de Pix enviado)**: `Protocolo`, **`E2eid`**, `Valor`, `Horário`.
  - **TPR/TPE/ETPR/ETPE** (fees and fee reversals) and **SPDE** (split refund) also carry the `E2eid`.
  - `Info Pagador` and `Info Adicionais` are **base64** because `;` can occur in the free text; decode
    after splitting.
- Who may use it: the docs require an API application with `gn.reports.write/read` and do **not** state a
  segment restriction. Efí's community says the Pix APIs are available to **Efí Pro** (PF) as well as to
  company accounts, so the Pix report is usable by both; the separate **CNAB/API Extratos** product's PF
  availability is not stated ([community](https://comunidade.sejaefi.com.br/discussao/acesso-apis-contas-cnpj-cpf-efi-pro-38)).
- History depth/retention: **not documented**.
- Source: [Efí "Endpoints exclusivos"](https://dev.efipay.com.br/docs/api-pix/endpoints-exclusivos-efi);
  [layout PDF v5.0](https://gerencianet-pub-prod-1.s3.us-east-1.amazonaws.com/Extrato_conciliacao_API_Pix_v5.0.pdf);
  [SDK route table](https://unpkg.com/sdk-node-apis-efi@2.0.1/dist/esm/constants/endpoints.js).

### 4.2 CNAB 240 statement — no documented e2e

- Separate API **API Extratos**, base `https://extratos.api.efipay.com.br`, OAuth at
  `POST /v1/oauth/token` (also with the P12 client certificate).
- Scopes: `gn.cnab-statement.statement.read` (list/download), `gn.cnab-statement.statement.write`
  (recurrence), `gn.cnab-statement.keys.write` (SFTP key).
- Endpoints: `GET /v1/extrato-cnab/arquivos`, `GET /v1/extrato-cnab/download/:nome_arquivo`,
  `GET /v1/extrato-cnab/agendamentos`, `POST /v1/extrato-cnab/agendar`,
  `PATCH /v1/extrato-cnab/agendar/:identificador`, `POST /v1/extrato-cnab/gerar-chaves`.
- Recurrence body: `{"periodicidade":"diario","envia_email":true,"comprimir_arquivos":true}`;
  periods are **daily, weekly, monthly**; generated files can be **emailed** and compressed. The CNAB
  statement is available **exclusively via the API Extratos** today (the help center says web/app are
  "em breve"); it is **tariffed** (price shown in the account under "Tarifas e prazos")
  ([API Extratos docs](https://dev.efipay.com.br/docs/api-extratos/extratos);
  [help center: API Extratos](https://sejaefi.com.br/central-de-ajuda/api/api-extratos);
  [help center: Extrato CNAB 240](https://sejaefi.com.br/central-de-ajuda/Extrato-CNAB-240/extrato-cnab-240)).
- Efí's CNAB layout manual describes the FEBRABAN "Extrato de Conta Corrente para Conciliação Bancária"
  (Lot header, Segment E, Lot trailer) and **does not define an endToEndId field**; Segment E has
  `Complemento do Lançamento` (20 chars) and `Nº Documento` (39 chars), but the manual does not map either
  to the Pix e2e ([manual PDF](https://dev.efipay.com.br/pdfelement/Manual_de_procedimentos_Extrato_CNAB_240.pdf)).
  Therefore CNAB is **not** a reliable e2e source unless a real file shows the id in the free fields.

### 4.3 App/web statement (human export)

The web "Extrato" can be filtered to `Pix` and exported as **PDF, JSON, XLS or CSV** ("Gerar extrato
financeiro"); for accounts with many transactions the file can take up to **two business days** and the
user is notified in the app. The app shares receipts via "Compartilhar comprovante". Financial
statements are listed as free on the tariff page
([help center: Extratos e comprovantes](https://sejaefi.com.br/central-de-ajuda/pix/extratos-e-comprovantes-de-transacoes-pix);
[tarifas](https://sejaefi.com.br/tarifas)).

---

## 5. Receipts (comprovantes)

- **App:** `Menu → Extrato → Mais filtros → Pix → select transaction → "Compartilhar comprovante"`.
  **App/web:** `Pagar ou transferir → Comprovantes` (the help article says "Seja no app mobile ou
  plataforma web"), with download; the web statement can be exported as PDF/PNG/JSON/XLS/CSV
  ([help center: Extratos e comprovantes](https://sejaefi.com.br/central-de-ajuda/pix/extratos-e-comprovantes-de-transacoes-pix);
  [help center: Como visualizar comprovantes](https://sejaefi.com.br/central-de-ajuda/extrato-e-transferencias/como-visualizar-comprovantes)).
- **The e2e label is "ID PIX".** The help center says verbatim: "O comprovante de pagamento contém um dado
  chamado **'ID Pix'**, também intitulado de **EndToEndId**" (same article). The published sample shows the
  field **`ID PIX`** with value `E09089356202504241338APIaf8beb95`
  ([sample PNG](https://dev.efipay.com.br/img/comprovante.png)).
- **Sample published: yes** — `https://dev.efipay.com.br/img/comprovante.png` is a real Efí receipt layout
  (206×681 PNG): title "Comprovante de pagamento via chave Pix"; `VALOR`; `Pago por` (NOME, CNPJ,
  INSTITUIÇÃO); `Recebido por` (NOME, CNPJ, INSTITUIÇÃO); `Dados do pagamento` with `ID PIX`,
  `DATA DO PAGAMENTO`, `DESCRIÇÃO`; `Autenticação` (a separate control code, **not** the e2e); footer
  "efi bank", legal name/CNPJ and Ouvidoria 0800 940 0361. `Autenticação` must not be parsed as the id.
- **API:** `GET /v2/gn/pix/comprovantes`, scope `gn.receipts.read`, base `https://pix.api.efipay.com.br`.
  Exactly **one** identifier per request: `e2eId`, `idEnvio`, `rtrId` or `txid`. It returns a **binary**
  receipt (SDK `pixGetReceipt` uses `responseType: "arraybuffer"`); the docs show only an image
  (`/img/comprovante.png`). A third-party simulator states the response is a **PDF** and that it covers
  sent, received and refunds ([endpoint docs](https://dev.efipay.com.br/docs/api-pix/endpoints-exclusivos-efi);
  [SDK route table](https://unpkg.com/sdk-node-apis-efi@2.0.1/dist/esm/constants/endpoints.js);
  [Mimicr "Baixar comprovante"](https://mimicr.dev/desenvolvedores/efi/api/baixar-comprovante) — third
  party, not primary).
- **E-mail:** no automatic e-mail of Pix receipts is documented. The CNAB recurrence can e-mail the
  **statement file** (`envia_email: true`), not receipts. The app/web share sheet can send a receipt
  manually, but that is user action, not an institution e-mail
  ([API Extratos](https://dev.efipay.com.br/docs/api-extratos/extratos)).
- **Text layer:** unconfirmed. The published sample is a PNG; the app/web exports can be PDF or PNG. There
  is no public text-layer receipt PDF to test with `pdftotext`.
- Repo note: `docs/research/receipt-layouts.md` currently has **no Efí row** (it has Nubank, Itaú,
  Bradesco, BB, Caixa, Santander, Inter, C6, Mercado Pago, PicPay, PagBank, Sicoob, Sicredi, BTG). The row
  to add: `ID PIX` label, value `E…` on one line, `Pago por`/`Recebido por` blocks, `Autenticação` as a
  look-alike, full CNPJ, PDF/PNG export, text layer unverified.

---

## 6. Open Finance

- **Efí is not a data transmitter for accounts.** The official Open Finance Brasil directory entry for
  `EFI S.A. - INSTITUICAO DE PAGAMENTO` (RegistrationId `09089356`, CNPJ `09089356000118`, status Active)
  lists only these API families on its authorisation server
  (`https://authorize.opf.efipay.com.br`): `enrollments`, `payments-consents`, `payments-pix`,
  `discovery_outages`, `discovery_status`, `admin`, `payments-pix-recurring-payments`,
  `payments-recurring-consents-automatic`, `payments-recurring-consents`,
  `payments-pix-recurring-payments-automatic`. There is **no `consents` (data sharing), `accounts`,
  `credit-cards-accounts`, `customers-*` or any other data family**
  ([directory JSON](https://data.directory.openbankingbrasil.org.br/participants), fetched 2026-12-07).
- Efí is in the ecosystem as a **payment initiator (ITP)**: its product page says it is an
  "Iniciador de Transação de Pagamento (ITP) autorizado pelo Banco Central", OpenID-certified and
  homologated in Open Finance ([API Pix via Open Finance](https://sejaefi.com.br/efi-pay/api-open-finance)).
  The directory flags also include `Habilitada para Iniciação de Pagamento`, `ITP - JSR`,
  `ITP - Pix automático`, `Obrigatório no arranjo Pix`, and Pix availability index `C`.
- **Aggregators with developer APIs:**
  - **Pluggy: yes, but only for PJ and not through Open Finance.** Pluggy's business connector table has a
    row **"Efí Bank"** with *Contas* and *Transações* green (Identidade, Cartões, Investimentos, MFA red;
    automatic updates green). The tutorial tells the customer to create an **"Integração"** inside the Efí
    Bank Empresas account, copy Client ID/Client Secret and generate a **P12**, then upload all three to
    Pluggy; the scopes are **API Extratos** plus **API Pix** "Consultar saldo", "Solicitar relatórios",
    "Consultar relatórios". Transactions sync **1 day after** the connection is created
    ([Pluggy tutorial](https://docs.pluggy.ai/pt/docs/developer-tools/tutorials/efi-pj);
    [Pluggy connector coverage](https://docs.pluggy.ai/pt/docs/connections/connectors-coverage)).
    Pluggy's **Open Finance** coverage page has no Efí row, consistent with Efí not being a data
    transmitter ([Pluggy OF coverage](https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage)).
  - **Openi:** its public reconciliation page lists Itaú, Santander, Banco do Brasil, Inter, BTG Pactual,
    Sicoob, Sicredi, Safra, C6, Banrisul, XP and Banco Pan — **no Efí**
    ([Openi](https://openi.com.br/solucoes/conciliacao)).
  - **Belvo, Klavi, Celcoin:** their public pages do not publish an institution list that mentions Efí.
    Klavi's and Celcoin's account-data products are Open Finance-based, and Efí is not a transmitter;
    Belvo's product page is generic and does not name Efí. No public evidence of an Efí account-data
    connector was found. Treated as unknown/not listed (see Unverified).
- **Implication for DREX:** there is no Open Finance Accounts path for an Efí account. The only
  third-party aggregation observed is Pluggy's **PJ direct-credentials** connector, which uses Efí's own
  API Extratos + Pix reports and therefore depends on the customer creating API credentials inside Efí
  (not on Open Finance).

---

## 7. Cost and friction

Published prices ([tarifas](https://sejaefi.com.br/tarifas)):

| Item | Price |
|---|---|
| Receiving Pix by key / static QR / bank data | **1.19%** |
| Receiving by dynamic QR via API / Pix Cobrança (Cob/CobV) | **1.19%** |
| Sending Pix (transfers) | **free** |
| Pix Automático | **R$ 3.50 per settled Pix** |
| Account opening and maintenance | **free** |
| Financial statements (app/web) | **free** |
| 30 Pix/month in the app | free, but **not valid for receipts by a Pix key registered in the API/webhook** |
| CNAB 240 statement | **tariffed**; price in "Configurações → Tarifas e prazos" ([help](https://sejaefi.com.br/central-de-ajuda/api/api-extratos)) |
| API integration | no separate API fee published; usage is priced by the Pix receiving fee |

Friction:

- **No minimum contract, no manual approval, no published waiting time.** The customer creates the
  application and the P12 inside the account; production and homologation credentials are issued
  immediately, and the P12 can only be downloaded once
  ([credentials](https://dev.efipay.com.br/docs/api-pix/credenciais)).
- **Certificate management is mandatory:** every request, including `POST /oauth/token`, needs the P12;
  up to 5 certificates per environment.
- **Rate limit:** 500 requests/second for every PUT/POST endpoint of the Pix API
  ([limits](https://dev.efipay.com.br/docs/api-pix/limites-de-consumo)).
- **API Extratos friction:** accepting its terms requires an **electronic signature** in the account;
  the CNAB statement is API-only today and tariffed
  ([help: API Extratos](https://sejaefi.com.br/central-de-ajuda/api/api-extratos)).
- **Send limits:** the docs publish Pro R$ 0.30 and Empresas R$ 1.00 as daily pre-approved limits for
  self/known contacts, and only an Efí Empresas account can change send limits
  ([send Pix](https://dev.efipay.com.br/docs/api-pix/envio-pagamento-pix)). This is a real friction for
  using Efí as a payment originator, if the published values are literal.

---

## 8. What DREX would need for this institution

### Best available path today

- **Personal (PF, Efí Pro):** create an API application on the Efí Pro account with `pix.read`,
  `webhook.write`, `gn.reports.read` (and `gn.receipts.read` if receipts are archived), register the
  webhook per Pix key, and backfill with `GET /v2/pix`. The Pro account's published send limit is tiny, so
  do **not** plan to originate payments from it. Fallback (and the only path for a non-Pro personal
  account): web/app "Extrato" export (**PDF/PNG/JSON/XLS/CSV**) plus the app's "Compartilhar comprovante".
  There is no Open Finance Accounts path.
- **Company (PJ, Efí Empresas):** create the API application with `pix.read`, `gn.pix.send.read`,
  `gn.reports.read/write`, `gn.receipts.read`, `webhook.write` (plus `pix.send` only if DREX is allowed to
  initiate); use the webhook + `GET /v2/pix` + `GET /v2/gn/pix/enviados` + the **daily reconciliation CSV**
  as the primary history, and CNAB 240 only for non-Pix/account reconciliation. Require the customer to
  generate the P12 and to raise/verify the send limits if payments are in scope.

### Field mapping (Efí → DREX canonical ingest)

| Efí source | DREX field | Notes |
|---|---|---|
| `pix[].endToEndId` (callback), `pix[].endToEndId` / `E2eid` (API/CSV) | `e2e_id` | 32 chars, `E…` |
| `pix[].valor`, `Valor` | `amount_cents` | decimal string → integer centavos (no float) |
| `pix[].horario`, `Horário`, `horario.liquidacao/solicitacao` | `occurred_at` | RFC 3339 UTC |
| `pix[].txid`, `Txid` | `txid` | nullable |
| `pix[].infoPagador`, `Info Pagador` (base64 in CSV) | `description` | free text |
| `gnExtras.pagador.nome`, `Nome` (PR) | `counterparty.name` | PR `Nome` semantics ambiguous |
| `gnExtras.pagador.cpf`/`cnpj`, `Documento` | `counterparty.document` | may be masked |
| `gnExtras.pagador.codigoBanco`, `Código do Banco` (PEB) | `counterparty.ispb` | resolve `bank_name` from `participants.json` |
| `gnExtras.pagador.contaBanco`, `Agência`/`Conta`/`Tipo de conta` | `raw` | no canonical account fields |
| `gnExtras.favorecido.chave`, `Chave` (PEC) | `counterparty.key` | sent Pix only |
| `devolucoes[].rtrId`, `RtrId` | `e2e_id` of a `refund` entry | prefix `D…`; `refund_of` = original `E…` |
| `devolucoes[].valor`, `Valor` (PDE/PDR) | `amount_cents` of the refund | |
| `devolucoes[].horario.solicitacao/liquidacao`, `Horário` | `occurred_at` of the refund | |
| `gnExtras.idEnvio`, `ID de Envio` | `raw` (external id) | useful for reconciliation |
| `Protocolo` | `raw` | Efí's own protocol |
| `pix[].chave` (received) | `raw` | **receiver's** key, not the counterparty's |
| `pix[].gnExtras.split`, `tarifa` | `raw` | not canonical |
| `info`/`RECEBIMENTO_RECUSADO` | none | no e2e; audit only |

### Work items

1. **Webhook route:** accept `POST {ingest}/pix` (or register with `?ignorar=`), return 200 to the
   registration test notification, and dedupe on `(e2e_id, account_id)`; expect up to 9 attempts and a
   60-second timeout.
2. **Received mapping:** parse `pix[]`, map `endToEndId`/`valor`/`horario`/`txid`/`infoPagador`; read
   `gnExtras.pagador` into `counterparty` (name, document, ISPB via `codigoBanco`, bank name from
   `participants.json`); keep `gnExtras` in `raw`.
3. **Sent mapping:** parse sent-Pix `pix[]` items (`tipo`, `status`), create an `out` entry only for
   `REALIZADO`, map `gnExtras.favorecido` (name/cpf/contaBanco) and keep `gnExtras.idEnvio`/`erro` in
   `raw`; ignore `NAO_REALIZADO` for history (log it).
4. **Refunds:** create `kind=refund` entries keyed by `rtrId` (`D…`) with `refund_of` = the original
   `endToEndId` (`E…`), amount/time from `devolucoes[]` or PDE/PDR rows; only `status=DEVOLVIDO` is
   settled (the webhook also sends `EM_PROCESSAMENTO` and `NAO_REALIZADO`). Direction: **PDE** (devolução
   enviada) = `out`, **PDR** (devolução recebida) = `in`; in a callback, a refund attached to a received
   Pix is `out`, to a sent Pix is `in`. An **EPE** ("estorno de Pix enviado") carries the original `E…`
   and no `D…` id, so it cannot become a canonical refund entry; log it or add a separate reversal event.
5. **Refused-receipt envelope:** handle `{"info":[…]}` with `status=RECEBIMENTO_RECUSADO` as a non-Pix
   event; it has no e2e and must not produce a history or unconfirmed row unless DREX adds an event type.
6. **Puller `GET /v2/pix`:** loop pages with `inicio`/`fim` and `paginacao.*`; use it as backfill and as
   the backstop for static QR without `txid` and for missed webhooks.
7. **Puller `GET /v2/gn/pix/enviados`:** loop the mandatory `inicio`/`fim` window; add lookup by `e2eId`
   and `idEnvio`; treat pagination/array shape as unverified until tested.
8. **Reconciliation CSV puller:** `POST /v2/gn/relatorios/extrato-conciliacao` per `dataMovimento`, poll
   `GET /v2/gn/relatorios/:id` (202→200), parse `;`-separated `CA/PR/PEC/PEB/PDE/PDR/EPE/TPR/TPE/ETPR/ETPE/SPDE/T`,
   split before decoding base64 (`Info Pagador`, `Info Adicionais`), map `E2eid`/`RtrId`/`Documento`/`Nome`/
   `Código do Banco`/`Chave`/`ID de Envio`/`Protocolo`.
9. **CNAB puller (optional):** API Extratos (`https://extratos.api.efipay.com.br`, `/v1/oauth/token`,
   `gn.cnab-statement.*`) for non-Pix rows; do not rely on it for e2e — its manual defines no e2e field.
10. **mTLS/proxy:** trust `Efi Pay Root CA` (SHA-256 `E4:3A:…:80:6D`), accept the `webhook.efipay.com.br`
    client cert although it is `CA:TRUE, pathlen:0` with **no EKU**, verify issuer+CN+fingerprint, and do
    not require `clientAuth` EKU. If `x-skip-mtls-checking: true` is used (documented for shared hosting),
    enforce the IP allowlist `34.193.116.226` and the `?hmac=` URL secret; treat production skip as
    unverified.
11. **Receipts:** `GET /v2/gn/pix/comprovantes` with exactly one of `e2eId`/`idEnvio`/`rtrId`/`txid`
    (scope `gn.receipts.read`), archive the binary, and add the label **`ID PIX`** to the receipt parser
    (also add Efí to `docs/research/receipt-layouts.md`; do not confuse `Autenticação` with the e2e).
12. **Open Finance:** do not build an Efí Open Finance Accounts connector; Efí has no accounts/consents
    family. For PF use the web/app export; for PJ use API Pix + reports. If a third-party aggregator is
    required, Pluggy currently covers Efí **PJ only** through customer-created API credentials.

---

## Unverified

1. **`GET /v2/pix` maximum window and retention** — neither the Efí page nor the BCB OAS states a maximum
   `inicio`–`fim` span or how long received Pix remain queryable.
2. **`GET /v2/gn/pix/enviados` pagination, array shape and history depth** — the docs show a single object
   and no pagination parameters. The endpoint is documented as a list; verify with a real account.
3. **Reconciliation report retention and lower date bound** — the docs only say `dataMovimento` must be
   before the current date; no retention or maximum look-back is published.
4. **Whether the CNAB/API Extratos statement is available to PF** — the Pix reconciliation report is
   covered by the community statement that Pix APIs are available to Efí Pro, but API Extratos is a
   separate product and its docs do not state a segment.
5. **Receipt binary format and text layer** — the API returns an `arraybuffer`; the official sample is a
   PNG; a third-party simulator says PDF. No public text-layer PDF was available to test `pdftotext`.
6. **Automatic e-mail of Pix receipts** — no such behaviour is documented; only manual share/download and
   CNAB statement e-mail (`envia_email`) exist.
7. **`x-skip-mtls-checking: true` in production** — documented in the English page without a production
   restriction; the community frames it as a homologation/testing measure.
8. **Retry wording** — "até 9 novas tentativas" vs a table of 9 attempts including the immediate one;
   count the actual delivery attempts in a test.
9. **`RECEBIMENTO_RECUSADO` callback path** — the envelope is documented, but the page does not explicitly
   say it is posted to the same `{webhookUrl}/pix` path; assumed yes.
10. **PR record `Nome` semantics** — the layout says "Nome do favorecido" while the row's `Documento` is
    the payer's CPF/CNPJ. Confirm with a real CSV whether `Nome` is the payer or the account holder.
11. **Effective API send limits for Efí Pro/Efí Empresas** — the published R$ 0.30/R$ 1.00 daily values are
    implausibly low and look like a documentation error; verify in the account/with support.
12. **Whether any other PF variant can create API applications** — the community distinguishes only
    "Efí para você" (no API) and "Efí Pro" (API); the developer docs do not mention the distinction.
13. **Belvo, Klavi, Celcoin and other aggregators** — no public institution list mentioning Efí was found.
    Klavi's and Celcoin's account-data products are Open Finance-based and Efí is not a data transmitter;
    Belvo's public product page is generic. Their authenticated `/institutions` APIs were not queried.
14. **`GET /v2/pix` returning `pagador.contaBanco.codigoBanco` without `exibirCodigoBanco=true`** — the list
    example includes it, the single-GET page documents the filter; test both.
15. **Received webhook `gnExtras.pagador` completeness** — it is optional and depends on the payer's PSP
    data; test with external payers (the examples include Efí-internal and external cases).
16. **Certificate-chain acceptance in non-OpenSSL stacks** — the CA:TRUE/pathlen:0 “leaf” with no EKU
    verifies under OpenSSL for `sslclient`; Java/Go/nginx variants may reject a CA certificate presented as
    a client identity.
17. **Whether the Pix reconciliation report is tariffed** — the API/docs publish no price for
    `POST /v2/gn/relatorios/extrato-conciliacao`; the CNAB 240 statement is explicitly tariffed. Confirm in
    the account's "Tarifas e prazos".
