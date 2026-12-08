# Sicoob — bank reconnaissance for DREX

Scope: Sicoob (Sistema de Cooperativas Financeiras do Brasil). Read-only reconnaissance; no
repository files were changed. All facts below carry the URL they came from. The Sicoob developer
portal is an Angular SPA; its content is served by
`https://api.sicoob.com.br/portal-developers/v2/documentacoes` and its OpenAPI specs by
`https://api.sicoob.com.br/portal-developers/v2/apis` and
`https://api.sicoob.com.br/portal-developers/v2/swaggers/{slug}`. Both answer only with the header
`client_id: portal_developer_web` (the value is shipped in the portal's own
`assets/environment.json`); without it the gateway returns
`{"httpCode":"401","httpMessage":"Unauthorized","moreInformation":"Invalid client id or secret."}`.
The public page URLs below render the same content.

## 1. Identity

- **Brand/system name:** “Sicoob – Sistema de Cooperativas Financeiras do Brasil”. The institutional
  page says “somos centenas de cooperativas financeiras com atuação em todos os estados brasileiros”
  and describes three operational levels: singular cooperatives (direct member service), 14 central
  cooperatives, and the Centro Cooperativo Sicoob (CCS), which comprises “uma confederação, um banco
  cooperativo, um instituto…, uma distribuidora…, uma processadora e bandeira de cartões”
  ([sistema-sicoob](https://www.sicoob.com.br/web/sicoob/sistema-sicoob)).
- **Legal entities:** the Open Finance Brasil directory lists the participant as
  `CONFEDERACAO NACIONAL DAS COOPERATIVAS DO SICOOB LTDA`, trading as
  `Confederacao Nacional das Cooperativas do Sicoob`, status `Active`
  ([directory](https://data.directory.openbankingbrasil.org.br/participants)). The cooperative bank is
  `BANCO SICOOB S.A.`, ISPB `02038232` (`/home/vgpnk/Projects/pixhist/drex/server/data/participants.json`).
- **ISPB set:** the Banco Central participant list mirrored in `server/data/participants.json` has
  **140 rows whose official name contains `SICOOB`**: `BANCO SICOOB S.A.` (`02038232`) plus **139
  cooperative/central entities**, each with its own ISPB (e.g. `CCLA SICOOB UNIMAIS METROPOLITANA`
  `00259231`, `SICOOB SUL-SERRANO` `00815319`). A member banks with a *singular cooperative*, not with
  Banco Sicoob; the E2E prefix on a Sicoob receipt is the payer PSP's ISPB, which can be any of these
  (the verified sample carries `E04079285…`, a cooperative ISPB, not `02038232`). DREX must therefore
  take the account's ISPB from the receipt/statement and must not collapse all Sicoob traffic to
  `02038232`. The full 140-value array is in `sicoob.json`.
- **Segments:** both personal and company.
  - PF: Pix is offered with CPF keys and “Para pessoas físicas, o uso do Pix é isento de tarifas”
    ([Pix product page](https://www.sicoob.com.br/web/sicoob/pix)).
  - PJ: “A conta feita para sua empresa… Abrindo uma conta para pessoa jurídica…”
    ([contas-empresa](https://www.sicoob.com.br/web/sicoob/contas-empresa)).
  - Scale: “Sicoob ultrapassa 9 milhões de cooperados” (July 2025)
    ([news](https://www.sicoob.com.br/web/sicoobcredicucar/imprensa/-/asset_publisher/rd7ZCcBmhQIS/content/id/289417377));
    the PJ page currently displays “10M+ Cooperados”.
- **Receipt header name (legacy):** the SISBR receipt still prints `SISTEMA DE COOPERATIVAS DE CRÉDITO
  DO BRASIL` / `PLATAFORMA DE SERVIÇOS FINANCEIROS DO SICOOB - SISBR` — keep this as a parser
  fingerprint, not as the current brand name.

## 2. Banco Central API Pix — receiving side

**Offered: yes.** Sicoob publishes a BCB-standard “API Pix” (Pix Recebimentos), OpenAPI title
`Pix Recebimentos`, version `2.0.23.28`
([swagger/api-pix](https://api.sicoob.com.br/portal-developers/v2/swaggers/api-pix);
[docs page](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis&slugSubItem=pix)).
Base URL `https://api.sicoob.com.br/pix/api/v2`
([Pix Postman collection variable `api.url.pix`](https://developers.sicoob.com.br/portal/assets/docs/postman-collections/Pix.postman_collection)).
The docs describe it as “normatizada pelo Bacen” and list Cob, CobV, LoteCobV, Pix received,
devolutions and Webhook.

**Who: both PF and PJ.** The certificate rules say the A1 certificate must be “emitido para o CNPJ do
cooperado, quando PJ… e para CPF do cooperado quando PF”
([certificado-digital](https://developers.sicoob.com.br/portal/documentacao?slugItem=seguranca&slugSubItem=certificado-digital)).
The production-app flow says “todos os cooperados podem… gerar aplicativos” and that “para pessoa
física, a credencial fica ativa na hora”
([aplicativos-de-producao](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis-do-sicoob&slugSubItem=aplicativos-de-producao),
[Novidades 03/12/2026](https://developers.sicoob.com.br/portal/documentacao?slugItem=novidades-e-atualizacoes)).
MEI is not mentioned by name; a MEI is a PJ with CNPJ, so it falls under the PJ path (see Unverified).

**How a customer gets credentials** (all from
[aplicativos-de-producao](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis-do-sicoob&slugSubItem=aplicativos-de-producao)
and [primeiros-passos](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis-do-sicoob&slugSubItem=primeiros-passos)):

1. Register at `https://developers.sicoob.com.br/portal/cadastro` (e-mail confirmation).
2. Log in → “Meus Aplicativos” → “Nova Aplicação”.
3. Authenticate with cooperative/account/access key + Sicoob Mobile Banking password, then a
   verification code in the App Sicoob.
4. Fill steps *Informações → Segurança → APIs → Confirmação → Aplicativo*; in *Segurança* paste the
   **public key** of the A1 certificate (`.PEM`, `.CRT`, `.CER`) and optionally restrict source IPs.
5. Activate: **PF is active immediately**; **PJ stays `Pendente`** until the account's responsible
   parties approve in Sicoobnet Empresarial (or App Sicoob) under
   *Transações Pendentes / Detalhamento → Autorização para Uso de APIs*
   ([autorizacao](https://developers.sicoob.com.br/portal/documentacao?slugItem=seguranca&slugSubItem=autorizacao)).
   Any change to an IP list on an account with more than one preposto sends the app back to
   `Pendente`.
6. Credentials and production URLs appear in “Meus Aplicativos”.

There is also a **partner path without a certificate**: when creating the app, select an integration
partner (e.g. Software Express, PayGo, Linx, Destaxa for TEF); the app needs no digital certificate
and “O client Secret é igual ao client ID”
([FAQ q.6](https://developers.sicoob.com.br/portal/documentacao?slugItem=faq);
[Pix no TEF](https://developers.sicoob.com.br/portal/documentacao?slugItem=pix-no-tef)).
DREX is not such a partner, so the certificate path is the relevant one.

**OAuth**: `client_credentials` only, token endpoint
`https://auth.sicoob.com.br/auth/realms/cooperado/protocol/openid-connect/token`
([autenticacao](https://developers.sicoob.com.br/portal/documentacao?slugItem=seguranca&slugSubItem=autenticacao)).
The official Postman request body is `grant_type=client_credentials`, `client_id={{client_id}}`,
`scope=…` — **there is no `client_secret` param in the certificate flow**; the client is authenticated
by mTLS
([Pix collection, “Requisição Token”](https://developers.sicoob.com.br/portal/assets/docs/postman-collections/Pix.postman_collection)).
Token TTL is **300 s**, no refresh token
([FAQ q.3](https://developers.sicoob.com.br/portal/documentacao?slugItem=faq)).
Every API request in the official collections also sends a **`client_id` header** next to
`Authorization: Bearer …` (the token request carries `client_id` in the form body instead); the
OpenAPI for the Pix APIs omits that header, so send it (see Unverified).

**Scopes (API Pix):** the docs page lists 12 —
`cob.write`, `cob.read`, `cobv.write`, `cobv.read`, `lotecobv.write`, `lotecobv.read`, `pix.write`,
`pix.read`, `webhook.read`, `webhook.write`, `payloadlocation.write`, `payloadlocation.read`
([docs page](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis&slugSubItem=pix)).
The OpenAPI security scheme additionally defines recurrence scopes (`rec.*`, `solicrec.*`, `cobr.*`,
`locr.read/locr.write`) not shown on the page
([swagger/api-pix](https://api.sicoob.com.br/portal-developers/v2/swaggers/api-pix)). DREX needs only
`pix.read` + `webhook.read`/`webhook.write`.

**Certificate:** ICP-Brasil **A1 e-CPF or e-CNPJ**, issued for the member's CPF/CNPJ, with Advanced Key
Usage `Autenticação de Cliente (1.3.6.1.5.5.7.3.2)`; self-signed certificates are refused in
production; only the public key is uploaded; the private key never leaves the client. The token is
certificate-bound (RFC 8705 §3) and the resource server checks the thumbprint (proof-of-possession).
TLS ≥ 1.2 with forward-secret cipher suites
([certificado-digital](https://developers.sicoob.com.br/portal/documentacao?slugItem=seguranca&slugSubItem=certificado-digital),
[Pix docs “Requisitos de Segurança obrigatórios”](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis&slugSubItem=pix)).

**Sandbox: yes.** All ten APIs have a sandbox host, including
`https://sandbox.sicoob.com.br/sicoob/sandbox/pix/api/v2` (Pix Recebimentos) and
`https://sandbox.sicoob.com.br/sicoob/sandbox/pix-pagamentos/v2` (Pix Pagamentos). Credentials come
from `https://developers.sicoob.com.br/portal/sandbox` after registration; they are not valid in
production; sandbox requests use an access token issued in the sandbox page and a `client_id` header
([sandbox](https://developers.sicoob.com.br/portal/documentacao?slugItem=sandbox)).

### Webhook — registration, authentication, retries, deviations

**Registration:** `PUT /webhook/{chave}` with `{"webhookUrl": "https://…/"}`; read with
`GET /webhook/{chave}`; delete with `DELETE /webhook/{chave}`; list with `GET /webhook?inicio=&fim=`
plus `paginacao.paginaAtual`/`paginacao.itensPorPagina`
([Postman “Webhook” folder](https://developers.sicoob.com.br/portal/assets/docs/postman-collections/Pix.postman_collection);
[swagger/api-pix](https://api.sicoob.com.br/portal-developers/v2/swaggers/api-pix)). The webhook is
**per Pix key** (`{chave}`), so DREX must register every key whose inflows it wants pushed.

**Authentication — the documented contradiction, resolved as far as the sources allow:**
- The API Pix page says additional security is **optional**: “poderá configurar uma whitelist de
  blocos de IPs que dispararão as notificações de PIX, **ou** solicitar autenticação mTLS mediante
  configuração realizada por nossa equipe técnica”
  ([docs page](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis&slugSubItem=pix)).
- The same page's mandatory-security section says “Para a funcionalidade de webhooks, as notificações
  oriundas do Sicoob ao usuário recebedor trafegarão utilizando um canal mTLS” (same URL).
- The OpenAPI callback description says “Este serviço está protegido por uma camada de autenticação
  mTLS”
  ([swagger/api-pix](https://api.sicoob.com.br/portal-developers/v2/swaggers/api-pix)).

So both mechanisms are officially documented, and the operational page makes the IP allowlist an
alternative configured by support rather than the default. The safe reading for DREX: **plan for
mTLS** (certificate presented by Sicoob, DREX verifies it) and **ask support to enable mTLS**, while
retaining the URL path secret; if support instead configures an IP allowlist, the only in-band check
is the secret path. The CA/chain Sicoob uses for webhook client certificates is **not published** —
see Unverified. There is no header token and no HMAC in any Sicoob document.

**Retries:** not published. The OpenAPI callback text says only “O SLA específico… fica a cargo de
cada PSP recebedor”, with the expectation of an “aviso on-line”, and allows grouping several Pix per
callback to save calls
([swagger/api-pix](https://api.sicoob.com.br/portal-developers/v2/swaggers/api-pix)). No retry count,
backoff or dead-letter policy is documented.

**Documented deviations from the standard callback:**

| Deviation | Evidence |
|---|---|
| **Path suffix:** register the URL *without* `/pix`; Sicoob appends it and posts to `<registered>/pix`. Example: register `https://api.seuapp.com.br/webhook/sicoob/`, serve `https://api.seuapp.com.br/webhook/sicoob/pix`. | [docs page](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis&slugSubItem=pix); OpenAPI callback expression `{$request.body#/webhookUrl}/pix` in [swagger/api-pix](https://api.sicoob.com.br/portal-developers/v2/swaggers/api-pix) |
| **Only Pix with a `txid` are notified** (“Somente Pix associados a um txid serão notificados”). A Pix received on a key without txid is *not* pushed and must be found by polling `GET /pix`. | [swagger/api-pix](https://api.sicoob.com.br/portal-developers/v2/swaggers/api-pix), `PUT /webhook/{chave}` description |
| **Body is the standard envelope** `{"pix":[{endToEndId, txid?, valor, horario, chave?, infoPagador?, devolucoes?}]}` — no extra or renamed fields. The docs example omits `chave` and `infoPagador`, which the schema marks optional. | [docs page](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis&slugSubItem=pix); `WebhookPixBody` → `Pix` schema in [swagger/api-pix](https://api.sicoob.com.br/portal-developers/v2/swaggers/api-pix) |
| **Spec artifacts to tolerate:** the `Pix` schema lists `pagador` as required but does not define it, and `PixConsultados` requires `cobs` while the payload property is `pix`; one webhook example shows `devolucoes` as an object instead of an array. Do not send `pagador`; parse defensively. | [swagger/api-pix](https://api.sicoob.com.br/portal-developers/v2/swaggers/api-pix) |

No Sicoob-specific envelope, no renamed `endToEndId`, no extra signature header.

### Received-Pix list endpoint (`GET /pix`)

**Yes**, a pollable list exists. `GET /pix` with required `inicio` and `fim` (RFC 3339) plus optional
`txid`, `txIdPresente`, `devolucaoPresente`, `cpf`, `cnpj` (CPF and CNPJ mutually exclusive) and
`paginacao.paginaAtual` / `paginacao.itensPorPagina` (**max 1000**, default 100). Response:
`{"parametros":{inicio,fim,paginacao:{paginaAtual,itensPorPagina,quantidadeDePaginas,quantidadeTotalDeItens}}, "pix":[Pix…]}`
([swagger/api-pix](https://api.sicoob.com.br/portal-developers/v2/swaggers/api-pix);
[Postman “Consultar Pix recebidos”](https://developers.sicoob.com.br/portal/assets/docs/postman-collections/Pix.postman_collection)).
Also available: `GET /pix/{e2eid}`, `PUT/GET /pix/{e2eid}/devolucao/{id}`.

**Maximum window and retention: unknown.** The spec puts no upper bound on `fim - inicio` and states
no retention period; only RFC 3339 filtering is described. See Unverified.

**Rate limit:** Pix 5 requests/second. The rate-limit page still says “Pix: 50 por segundo”, but the
Novidades notice dated **13/07/2026** says the Pix Recebimentos TPS was adjusted **from 50 to 5**, and
the Pix page says 5/s — treat 5/s as current
([Novidades](https://developers.sicoob.com.br/portal/documentacao?slugItem=novidades-e-atualizacoes);
[rate limit](https://developers.sicoob.com.br/portal/documentacao?slugItem=seguranca&slugSubItem=1);
[Pix docs](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis&slugSubItem=pix)).

## 3. Pix sent by the account holder

**API: yes.** Sicoob’s “Pix Pagamentos” API (OpenAPI `Pagamentos PIX`, version `2.0.24.14`, base URL
`https://api.sicoob.com.br/pix-pagamentos/v2`)
([swagger/pagamentos-pix](https://api.sicoob.com.br/portal-developers/v2/swaggers/pagamentos-pix);
[docs page](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis&slugSubItem=pix-pagamentos)).

**Resolving the earlier contradiction:** `GET /pix-pagamentos/v2/pagamentos/{id}` is explicitly *by
endToEndId*: summary “Consultar pagamento pix através do endToEndId”, description “através de um
e2eid”, and the response schema `RetornoPagamento` requires `endToEndId`. The old repo note that
“`transactionId` is Sicoob’s own id” refers to the **Conta Corrente statement** (§4), not to this API.
This lookup is therefore a genuine sent-Pix-by-e2e endpoint
([swagger/pagamentos-pix](https://api.sicoob.com.br/portal-developers/v2/swaggers/pagamentos-pix)).

Endpoints and fields:

| Operation | Path | Key fields |
|---|---|---|
| Initiate by DICT key | `POST /pagamentos` `{"chave": "...", "dataAgendamento": "yyyy-mm-dd"?}` | response `endToEndId`, `chave`, `tipo`, `proprietario{identificador,nome,tipo}` |
| Initiate by QR/copia-e-cola | `POST /pagamentos/qrcode` | QR payload → payment |
| Effect a payment initiated elsewhere | `POST /pagamentos/confirmacao` `{endToEndId, valor, meioIniciacao(CHAVE|MANUAL|QRCODE), origem?, destino?, descricao?, repeticao?, dataAgendamento?}` | `origem` optional (defaults to certificate account), `destino` required for `MANUAL` |
| Look up one sent Pix | `GET /pagamentos/{id}` where `{id}` = **endToEndId** | `RetornoPagamento`: `endToEndId`, `estado` (`NÃO_REALIZADO|EM_PROCESSAMENTO|FINALIZADO|REJEITADO`), `valor` (number), `detalheRejeicao`, `descricao`, `horario`, `origem`/`destino` (`ispb`, `cpfCnpj`, `nome`, `conta`, `agencia`, `tipo`, `chaveDict`), `dataAgendamento` |
| Register webhook | `PUT /pagamentos/webhook` `{"webhookUrl": "…"}`; `GET`/`DELETE` same path | account-level, no key |

Sources: [swagger/pagamentos-pix](https://api.sicoob.com.br/portal-developers/v2/swaggers/pagamentos-pix);
[Postman collection](https://d1zet1fng6kfaw.cloudfront.net/postman-collections/91d4408f020070992311e808993c5cd2-pix-pagamentos.postman_collection).

**Carries e2e: yes.** The lookup returns `endToEndId`; the initiation returns `endToEndId`; the
webhook’s `id` is typed as `EndToEndId` in the OpenAPI.

**Sent-Pix webhook:** registered account-wide at `PUT /pagamentos/webhook`. The OpenAPI callback
appends **`/lancamento`** to the registered URL:
`{$request.body#/pagamentos/webhookUrl}/lancamento`. The payload is small and carries **no
counterparty, no timestamp, no chave**: doc page example `{"id":"1234567890","estado":"FINALIZADO_SUCESSO","valor":"150.00"}`;
OpenAPI schema `Pix` = `{id (EndToEndId), estado (FINALIZADO_REJEICAO|FINALIZADO_SUCESSO), valor, detalheRejeicao?}`;
the OpenAPI example uses `"status"` instead of `"estado"` and an e2e-looking `id`
([docs page](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis&slugSubItem=pix-pagamentos);
[swagger/pagamentos-pix](https://api.sicoob.com.br/portal-developers/v2/swaggers/pagamentos-pix)).
DREX must accept both `estado` and `status`, and must call `GET /pagamentos/{id}` for the detail.

**Can it list history? No.** The OpenAPI has only the five paths above; there is no `GET /pagamentos`
collection, no date filter, no pagination. DREX can look up **only an e2e it already holds** (from the
initiation response, the webhook, or a receipt), and can capture future outgoing Pix via the webhook.
There is no documented backfill of outgoing history; whether the lookup/webhook also covers Pix made in
the Sicoob app (not through this API) is not stated — see Unverified.

**Who: both PF and PJ** — same certificate rule (e-CPF/e-CNPJ) and the same “all members can create
apps / PF active immediately” policy; scopes are `pixpagamentos_escrita`, `pixpagamentos_webhook`,
`pixpagamentos_consulta`
([docs page](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis&slugSubItem=pix-pagamentos);
[Postman token request](https://d1zet1fng6kfaw.cloudfront.net/postman-collections/91d4408f020070992311e808993c5cd2-pix-pagamentos.postman_collection)).

**Rate limit:** 1 request/second
([docs page](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis&slugSubItem=pix-pagamentos);
[rate limit](https://developers.sicoob.com.br/portal/documentacao?slugItem=seguranca&slugSubItem=1)).

## 4. Statement (extrato) API

**Offered: yes** — “API Conta Corrente” (OpenAPI `Conta Corrente`, version `2.1.1.43`, base URL
`https://api.sicoob.com.br/conta-corrente/v4`)
([swagger/conta-corrente](https://api.sicoob.com.br/portal-developers/v2/swaggers/conta-corrente);
[docs page](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis&slugSubItem=conta-corrente)).
Endpoints: `GET /extrato/{mes}/{ano}`, `GET /saldo`, `POST /transferencias`.

`GET /conta-corrente/v4/extrato/{mes}/{ano}` parameters:
`mes` and `ano` (path, required), `diaInicial`, `diaFinal`, `agruparCNAB` (query, optional),
`numeroContaCorrente` (query, **required**), plus a required **`client_id` header**. Response:
`saldoAtual`, `saldoBloqueado`, `saldoLimite`, `saldoAnterior`, `saldoBloqueioJudicial`,
`saldoBloqueioJudicialAnterior`, `transacoes[]`.

**Movement fields (exact names):** `transactionId`, `tipo`, `valor`, `data`, `dataLote`, `descricao`,
`numeroDocumento`, `cpfCnpj`, `descInfComplementar`
([swagger/conta-corrente](https://api.sicoob.com.br/portal-developers/v2/swaggers/conta-corrente)).

- **EndToEndId: no.** There is no `endToEndId`/`end_to_end` field. `transactionId` is documented only
  as “Identificador único de transação”; nothing says it equals the e2e. Treat statement rows as
  unkeyable by e2e.
- **Counterparty: partial.** `cpfCnpj` is “Identificador (CPF ou CNPJ) da pessoa ou estabelecimento da
  transação” — document only. There is **no counterparty name and no bank/ISPB/COMPE field**.
  `descricao` is the transaction type; `descInfComplementar` for Pix is “a descrição informada pelo
  cooperado”.
- **History depth: unknown.** The query is one month per call (`{mes}/{ano}` with optional day range);
  no maximum look-back or retention is documented.
- **Who may use: both PF and PJ.** The official Postman names the saldo request “Consulta de saldo PF ou
  PJ”; certificates may be e-CPF or e-CNPJ; scopes `cco_consulta`, `cco_transferencias`, `openid`
  ([Postman Conta Corrente](https://d1zet1fng6kfaw.cloudfront.net/postman-collections/c13e59f30aaf6c95d7b88d8e18c7c1d7-API-Conta-Corrente-Sicoob.postman_collection);
  [docs page](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis&slugSubItem=conta-corrente)).
  The `GET /saldo` parameter description says “Numero da conta corrente (pessoa juridica)”, which is
  why PJ passes the account number explicitly; PF appears to rely on the certificate account.
- **Rate limit:** 2 requests/second
  ([rate limit](https://developers.sicoob.com.br/portal/documentacao?slugItem=seguranca&slugSubItem=1)).

DREX use: enrichment only (match by `cpfCnpj` + value + date to add counterparty document to an entry
already keyed by e2e from a webhook/receipt). It cannot create Pix entries.

## 5. Receipts

**Verified, not copied:** `docs/research/receipt-layouts.md` §2.12.1 (SISBR) still matches the public
sample. I re-downloaded it and re-ran `pdftotext -layout`: 1 page, producer **iText 2.1.7**, ~1.36 kB
of text, header `SICOOB / SISTEMA DE COOPERATIVAS DE CRÉDITO DO BRASIL / PLATAFORMA DE SERVIÇOS
FINANCEIROS DO SICOOB - SISBR`, title `Pix - Comprovante de pagamento`, then the label **`ID/Transação`**
on its own line with the 32-char E2E on the next line (`E04079285202411012037xxxxxxxxxxx`), `Valor:`,
`Data/hora:`, `Descrição:`, then `Pagador` and `Destinatário` blocks in the order **Instituição → Nome
→ CPF/CNPJ**
(sample PDF: third-party upload (URL withheld)).

Extensions beyond the existing note:
- Two more public SISBR samples (2021-10-02 and 2022-07-01) show the same `ID/Transação` label and the
  variant title `Pix - Pagamento`, with the label and value on one line when the PDF text layer allows
  (`ID/Transação E54037916202207011626xxxxxxxxxxx`). Their `Pagador` block also carries `Agência` and
  `Conta corrente` (the dosp sample does not), so the parser must not assume a fixed field set inside
  the blocks
  (2021 sample: third-party upload (URL withheld),
  2022 sample: third-party upload (URL withheld)).
- The legacy layout uses **`ID Transação`** (no slash) and the title
  `COMPROVANTE DE EFETIVAÇÃO DE PAGAMENTO PIX`, per the parser evidence already in the repo; keep both
  labels.
- **Share formats:** the official Sicoobnet Pessoal handbook says the receipt can be printed or saved
  “nos formatos pdf ou imagem ao clicar no botão EXPORTAR”, and that the payment receipt “pode ser
  enviado via ‘Email, whatsApp, etc’ clicando na opção ‘EXPORTAR’”
  ([Cartilha Sicoobnet Pessoal](https://www.sicoob.com.br/documents/52856374/121319122/Cartilha+Sicoobnet+Pessoal+1.pdf/61ed3ff0-7515-f6a3-daa2-9eee973e9834?t=1657032756768)).
  The App Sicoob page likewise ends flows with “salvar, compartilhar ou imprimir o comprovante”
  ([App Sicoob](https://www.sicoob.com.br/web/sicoob/conheca-appsicoob)). So the app/IB share path is
  **PDF (SISBR PDFs have a real text layer) or image**, not plain text.
- **E2E label:** `ID/Transação` (SISBR); `ID Transação` (legacy). The value is 32 chars; the label sits
  on its own line in the SISBR layout, so the parser must join the next line.
- **Does Sicoob e-mail receipts?** No official statement found. The documented model is: receipt is
  generated in the app/IB, saved under *Conta Corrente → Comprovantes*, and the customer shares it by
  e-mail/WhatsApp via “Exportar”. Whether the bank also sends a copy automatically is **unknown**.
- **Sample published?** Yes — the public PDF above (used by the repo) plus the two pdfcoffee copies.
  These are third-party uploads of real receipts, not a Sicoob-published layout gallery; Sicoob’s own
  “segunda via” URL (`https://ib.sicoobnet.com.br/inetbank/layouts/impressao_modal.jsp?idComprovante=&zoom=100`)
  returns **403** without a session (recorded as a finding).

Parser fingerprint: require `SICOOB` + (`SISBR` or `PLATAFORMA DE SERVIÇOS FINANCEIROS DO SICOOB`) +
one of the titles; then look for `ID/Transação` / `ID Transação`, join the next line, validate
`^[ED][0-9]{8}[0-9]{12}[A-Za-z0-9]{11}$`. Do not use `E04079285` as a bank identifier (it is the payer
PSP).

## 6. Open Finance

**Data transmitter for accounts: yes.** The official Open Finance Brasil directory lists
`Confederacao Nacional das Cooperativas do Sicoob` (status `Active`, OrganisationId
`777b3ece-75ea-5fa7-a464-dd29b141e99e`) with a `Sicoob` authorisation server exposing, among others,
`accounts 2.5.1`, `consents 3.3.1`, `credit-cards-accounts 2.4.0`, `loans 2.7.0`, `financings 2.4.0`,
`customers-personal 2.3.0`, `customers-business 2.3.0`, `payments-pix 5.0.0`, `payments-consents 5.0.0`,
`payments-recurring-consents 2.2.1` and the corresponding `opendata-*` families, all `Self-Certified`
([directory JSON](https://data.directory.openbankingbrasil.org.br/participants)).

Aggregators with developer APIs that list Sicoob:

| Aggregator | Evidence | Scope |
|---|---|---|
| **Pluggy** | Coverage table row `Sicoob; Pessoal, Empresarial; green for Accounts, Transactions, Credit Cards, Investments, Inv. Transactions`; dedicated “Tutorial Sicoob PJ” connector (asks Cooperativa, Chave de Acesso, Senha) | PF + PJ, accounts/transactions/cards/investments ([coverage](https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage), [tutorial](https://docs.pluggy.ai/pt/docs/developer-tools/tutorials/sicoob-pj)) |
| **Klavi** | Participant table row `756; Sicoob; BOTH` | PF + PJ ([participant institutions](https://docs.klavi.ai/connect/participant-institutions)) |
| **Openi** | Sicoob listed among “Bancos e carteiras conectados à sua operação” | aggregation/ERP connector ([site](https://openi.com.br/)) |
| **Belvo** | 2022 post: “8 instituições de bancos PJ no Brasil, incluindo Sicoob…” | PJ, historical claim only ([post](https://belvo.com/pt-br/blog/cobertura-bancos-pj-brasil/)) |
| **Celcoin** | No Sicoob entry found on their public pages; the support article says to check the official Open Finance site | unknown ([support](https://suporte.celcoin.com.br/hc/pt-br/articles/8014476762651-Quais-institui%C3%A7%C3%B5es-participam-do-Open-Finance)) |

**Critical limitation:** the BCB Accounts API (all versions through 2.5.1) has **no `endToEndId`** and
no counterparty name; it has `transactionId`, `partieCnpjCpf`, `partieCompeCode`, etc.
(`/home/vgpnk/Projects/pixhist/drex/docs/research/open-finance-accounts-api.md` §4.2–4.3, itself citing
the BCB 2.5.1 YAML). Open Finance can therefore provide **statement history and counterparty enrichment**, never the
Pix identity key. For DREX it is a backfill/enrichment path, not a Pix-history source.

## 7. Cost and friction

- **No API price is published.** The docs say “Nossas APIs são para uso e benefício dos nossos
  cooperados”; using them as BaaS requires contacting support
  ([objetivo](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis-do-sicoob&slugSubItem=objetivo)).
  No per-call fee, plan, minimum volume or contract term appears anywhere in the portal or specs.
- **Eligibility:** must be a Sicoob member (cooperado) with an account. No separate API contract is
  documented; the app creation itself is the onboarding.
- **Manual approval:** PF app is active immediately; PJ app is `Pendente` until the account's
  responsible parties approve in Sicoobnet Empresarial/App Sicoob
  ([autorizacao](https://developers.sicoob.com.br/portal/documentacao?slugItem=seguranca&slugSubItem=autorizacao);
  [Novidades](https://developers.sicoob.com.br/portal/documentacao?slugItem=novidades-e-atualizacoes)).
  No SLA for that approval is published. Any IP-list change on a multi-preposto account re-triggers it.
- **Certificate cost/time:** an ICP-Brasil A1 e-CPF/e-CNPJ must be bought from an external AC; Sicoob
  does not issue it. No certificate is needed on the partner (Software Express/TEF) path, but that path
  requires the partner integration.
- **Operational churn:** the Novidades page records a **credential revocation on 03/12/2026** and a
  Pix TPS cut from 50 to 5 on 13/07/2026 — integrations must expect re-issuance and rate changes
  ([Novidades](https://developers.sicoob.com.br/portal/documentacao?slugItem=novidades-e-atualizacoes)).
- **IP allowlist:** contradictory. The app-creation page calls it optional
  ([aplicativos-de-producao](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis-do-sicoob&slugSubItem=aplicativos-de-producao));
  the FAQ says “No momento não se faz mais necessário solicitar a liberação de IP”
  ([FAQ q.7](https://developers.sicoob.com.br/portal/documentacao?slugItem=faq)); the Novidades notice
  says requests “serão aceitas exclusivamente quando originadas de endereços IP previamente
  cadastrados” ([Novidades](https://developers.sicoob.com.br/portal/documentacao?slugItem=novidades-e-atualizacoes)).
  Assume a fixed egress IP may be required.
- **Token lifetime:** 300 s, no refresh — a token per call burst, not a long-lived credential
  ([FAQ q.3](https://developers.sicoob.com.br/portal/documentacao?slugItem=faq)).
- **Product-level Pix fees:** PF Pix is free of tariffs; PJ may be charged “conforme a política de
  tarifas definida por cada cooperativa” — the API price is separate from the Pix transaction tariff
  ([Pix product page](https://www.sicoob.com.br/web/sicoob/pix)).
- **Rate limits:** Pix 5/s, Pix Pagamentos 1/s, Conta Corrente 2/s; increases only via support
  ([rate limit](https://developers.sicoob.com.br/portal/documentacao?slugItem=seguranca&slugSubItem=1)).

## 8. What DREX would need for Sicoob

**Best available path today — personal account (PF):** API Pix Recebimentos with an **A1 e-CPF**
certificate (PF credential active immediately). Register a webhook per key (URL without `/pix`), serve
`POST <path>/pix`, and run a `GET /pix` poller because Pix without `txid` are never pushed. For
outgoing Pix use Pix Pagamentos with the same e-CPF: `GET /pagamentos/{endToEndId}` for a known e2e and
the `/lancamento` webhook for future sends; there is no list/backfill. Use SISBR receipts (`ID/Transação`)
for history and for Pix the API cannot see. The Conta Corrente extrato backfills Sicoob's own monthly
history (no e2e); Open Finance (e.g. Pluggy) adds other institutions' history, also without e2e.

**Best available path today — company account (PJ):** the same APIs with an **A1 e-CNPJ**; expect the
PJ app to stay `Pendente` until Sicoobnet approval. Add the Conta Corrente API (`cco_consulta`) for
statement enrichment only (no e2e, `cpfCnpj` document only). Pix Pagamentos is the only documented
sent-Pix API, and its coverage of app-initiated payments is unconfirmed.

**Concrete work items:**

1. **Auth module:** OAuth2 `client_credentials` at
   `https://auth.sicoob.com.br/auth/realms/cooperado/protocol/openid-connect/token` with
   `grant_type=client_credentials`, `client_id`, `scope`, **mTLS client cert = A1 e-CPF/e-CNPJ**, no
   `client_secret`; cache the 300 s token; send `client_id` header on every API call.
2. **Secret storage:** per-account A1 certificate + private key (PEM/CRT/CER + KEY), passphrase handling,
   rotation before expiry, CN change forces a new `client_id`.
3. **Inbound connector (`bcb_pix_webhook` variant):** register `PUT /pix/api/v2/webhook/{chave}` with
   the URL **without** `/pix`; serve `POST …/pix`; parse `{"pix":[{endToEndId, valor, horario, txid?,
   chave?, infoPagador?, devolucoes?}]}`; tolerate unknown fields; map `devolucoes[].id/rtrId/valor/
   horario/status`; keep the path secret.
4. **Received-Pix poller:** `GET /pix/api/v2/pix?inicio=&fim=&paginacao.paginaAtual=&paginacao.itensPorPagina=`
   with sliding windows, `itensPorPagina ≤ 1000`, dedupe by `endToEndId`; this is mandatory because the
   webhook only covers Pix with `txid`.
5. **Sent-Pix connector:** `GET /pix-pagamentos/v2/pagamentos/{endToEndId}` with
   `pixpagamentos_consulta`; map `endToEndId`, `valor`, `horario`, `estado`, `descricao`,
   `origem`/`destino` (`ispb`, `cpfCnpj`, `nome`, `conta`, `agencia`, `tipo`, `chaveDict`); accept a
   response that spells the id `id` as well as `endToEndId`.
6. **Sent-Pix webhook:** `PUT /pix-pagamentos/v2/pagamentos/webhook` with `{"webhookUrl": "…"}`; serve
   `POST …/lancamento`; accept `{payload:{id, estado|status, valor, detalheRejeicao}}` **and** a flat
   `{id, estado|status, valor}`; map `id` → e2e; on receipt, fetch the detail endpoint to get
   counterparty.
7. **Statement enrichment job:** `GET /conta-corrente/v4/extrato/{mes}/{ano}?diaInicial=&diaFinal=&numeroContaCorrente=`
   with `client_id` header and `cco_consulta`; map `transactionId`, `tipo`, `valor`, `data`,
   `dataLote`, `descricao`, `numeroDocumento`, `cpfCnpj`, `descInfComplementar`; match to existing
   entries by document/value/date; **never mint an e2e** from `transactionId`.
8. **Receipt parser:** add Sicoob fingerprint (`SICOOB` + `SISBR`/`PLATAFORMA DE SERVIÇOS FINANCEIROS DO
   SICOOB`), labels `ID/Transação` and `ID Transação`, join the value line, validate the 32-char regex;
   accept PDF text layer (iText 2.1.7) and image OCR fallback; support the `Pix - Comprovante de
   pagamento` and `Pix - Pagamento` titles.
9. **Webhook mTLS:** ask Sicoob support to enable mTLS for pushes and to provide the client CA/chain;
   until then, if support configures an IP allowlist, verify the source IP at the proxy and keep the
   secret path. Do not expect a signature header.
10. **Fixed egress IP:** provision a stable public IP and be ready to register it in *Meus Aplicativos →
    Segurança → Restrição por IPs* (the docs conflict on whether it is mandatory).
11. **Identity registry:** store the account's own ISPB from the receipt/statement (one of the 140
    Sicoob ISPBs), not the brand-level `02038232`; the `sicoob.json` array is the full set.
12. **Open Finance fallback:** Pluggy connector (accounts/transactions) for history; consent flow; use
    `partieCnpjCpf`/`partieCompeCode` for enrichment; never expect `endToEndId`.
13. **Test matrix:** production requires ICP-Brasil certs, so use the sandbox
    (`https://sandbox.sicoob.com.br/sicoob/sandbox/pix/api/v2`) with its separate credential for
    contract tests; the sandbox does not prove webhook mTLS or payload-envelope behavior.

## Unverified

1. **Webhook CA/chain.** No Sicoob document publishes which AC signs the client certificate used for
   webhook pushes, nor a downloadable chain. The docs only say “canal mTLS”. Ask support.
2. **Whether webhook mTLS is enforced by default.** The API Pix page offers IP allowlist *or* mTLS on
   request; the security section and the OpenAPI say the callback is mTLS-protected. The actual default
   for a new app is not stated.
3. **Whether the IP allowlist is mandatory.** Three official pages disagree (optional / no longer
   needed / exclusively registered IPs). Test from a fixed IP.
4. **`GET /pix` maximum window and retention.** No upper bound on `inicio`–`fim` and no retention period
   is documented; only RFC 3339 filtering and `itensPorPagina ≤ 1000`.
5. **`client_id` header on the Pix APIs.** The OpenAPI omits it for `api-pix`/`pagamentos-pix`, but every
   official Postman request sends it and the sandbox examples say “Os Headers seguirão um padrão para
   todas as APIs”. Send it; confirm whether it is strictly required.
6. **Sent-Pix webhook shape.** OpenAPI says `{payload:{id, estado, valor, detalheRejeicao}}`; the doc
   page shows a flat `{id, estado, valor}`; the OpenAPI example uses `status` instead of `estado`.
   Actual production body not observed.
7. **Sent-Pix lookup response field.** Schema `RetornoPagamento` requires `endToEndId`, but the saved
   Postman sample response starts with `"id": "string"`. Actual field name not observed.
8. **Coverage of app-initiated outgoing Pix.** The Pix Pagamentos docs describe payments “enviados pelo
   usuário pagador” through the API; whether `GET /pagamentos/{id}` or the webhook also reports Pix made
   in the Sicoob app is not stated. If not, DREX cannot reconstruct full outgoing history.
9. **Statement `transactionId` vs e2e.** No document says they are equal; the statement has no e2e field.
   Treat as a different id unless a real sample proves otherwise.
10. **MEI.** Not mentioned by name; a MEI is a PJ with CNPJ and should follow the PJ path, but no explicit
    statement exists.
11. **Automatic e-mail receipts.** No Sicoob page says the bank e-mails a Pix receipt; the documented
    model is user-initiated export/share.
12. **App receipt label.** Only the SISBR/legacy labels are evidenced; the App Sicoob PDF/image label
    (possibly “ID da transação”) is not published.
13. **Belvo current coverage.** The only Belvo source is a 2022 PJ-coverage post; current support is
    unconfirmed.
14. **Celcoin coverage.** No Sicoob entry found on their public pages; the support article only points to
    the official Open Finance participant site.
15. **Exact counts.** Sicoob’s own counters (members, singular cooperatives, municipalities) are
    JavaScript-injected; the site text says “centenas de cooperativas” and 14 centrais, the July 2025
    news says >9 million members, and `participants.json` has 140 Sicoob rows. Exact current numbers
    are not machine-readable.
16. **Sandbox webhook behavior.** No Sicoob document says whether the sandbox delivers real webhook
    pushes (mTLS/allowlist) or only mocks the REST responses.

## JSON backing (every yes/no)

| JSON claim | Evidence |
|---|---|
| `api_pix.offered=yes`, `webhook=yes`, `received_list=yes`, `sandbox=yes` | [Pix docs](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis&slugSubItem=pix), [swagger/api-pix](https://api.sicoob.com.br/portal-developers/v2/swaggers/api-pix), [sandbox](https://developers.sicoob.com.br/portal/documentacao?slugItem=sandbox) |
| `api_pix.who=both` | [certificado-digital](https://developers.sicoob.com.br/portal/documentacao?slugItem=seguranca&slugSubItem=certificado-digital), [aplicativos-de-producao](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis-do-sicoob&slugSubItem=aplicativos-de-producao) |
| `api_pix.webhook_auth=mixed` | [Pix docs’ optional IP/mTLS sentence](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis&slugSubItem=pix) vs the same page’s mTLS sentence and [swagger/api-pix callback](https://api.sicoob.com.br/portal-developers/v2/swaggers/api-pix) |
| `sent_pix.api=yes`, `carries_e2e=yes`, `webhook=yes`, `who=both` | [swagger/pagamentos-pix](https://api.sicoob.com.br/portal-developers/v2/swaggers/pagamentos-pix), [Pix Pagamentos docs](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis&slugSubItem=pix-pagamentos) |
| `sent_pix.can_list_history=no` | only five paths in [swagger/pagamentos-pix](https://api.sicoob.com.br/portal-developers/v2/swaggers/pagamentos-pix); no `GET /pagamentos` collection |
| `statement_api.offered=yes`, `carries_e2e=no`, `who=both` | [swagger/conta-corrente](https://api.sicoob.com.br/portal-developers/v2/swaggers/conta-corrente), [Postman “PF ou PJ”](https://d1zet1fng6kfaw.cloudfront.net/postman-collections/c13e59f30aaf6c95d7b88d8e18c7c1d7-API-Conta-Corrente-Sicoob.postman_collection) |
| `statement_api.carries_counterparty=yes` (`cpfCnpj` only) | [swagger/conta-corrente](https://api.sicoob.com.br/portal-developers/v2/swaggers/conta-corrente) |
| `receipt.sample_published=yes` | sample PDF: third-party upload (URL withheld) |
| `receipt.share_formats=[pdf_text, image]` | [Cartilha Sicoobnet Pessoal](https://www.sicoob.com.br/documents/52856374/121319122/Cartilha+Sicoobnet+Pessoal+1.pdf/61ed3ff0-7515-f6a3-daa2-9eee973e9834?t=1657032756768) (“pdf ou imagem”, “Email, whatsApp”), [App Sicoob](https://www.sicoob.com.br/web/sicoob/conheca-appsicoob), and `pdftotext` on the sample (iText 2.1.7 text layer) |
| `receipt.e2e_label=ID/Transação` | sample PDF: third-party upload (URL withheld), 2022 SISBR sample: third-party upload (URL withheld) |
| `segments.personal=true` | [Pix product page](https://www.sicoob.com.br/web/sicoob/pix) (CPF keys, PF exempt from Pix tariffs), [certificado-digital](https://developers.sicoob.com.br/portal/documentacao?slugItem=seguranca&slugSubItem=certificado-digital) (e-CPF) |
| `segments.company=true` | [contas-empresa](https://www.sicoob.com.br/web/sicoob/contas-empresa), [certificado-digital](https://developers.sicoob.com.br/portal/documentacao?slugItem=seguranca&slugSubItem=certificado-digital) (e-CNPJ) |
| `open_finance.data_transmitter=yes` | [directory](https://data.directory.openbankingbrasil.org.br/participants) with `accounts 2.5.1` |
