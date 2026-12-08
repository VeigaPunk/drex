# Banco BV (Banco Votorantim) — bank reconnaissance for DREX

Research date: **2026-12-07**. Read-only on the repository; no BV credentials were used.

Primary sources: `bv.com.br` and its Central de Ajuda (fetched through the r.jina.ai reader
because Akamai returns HTTP 403 to this host's IP), the official Pix OpenAPI published on BV's
partner portal `developers.bvopen.com.br` (spec `Pix - Pagamentos instantâneos` v0.4.15,
downloaded from the Redoc “Download” button), the Banco Central Pix participant CSV, the official
Open Finance Brasil participant directory (`data.directory.openbankingbrasil.org.br`), and the
published fee tables and account contract. Every claim carries its URL; anything not confirmed is
in [Unverified](#unverified).

How the spec was obtained (so a reviewer can repeat it): the public catalogue at
<https://developers.bvopen.com.br/s/publicapis> renders each product's “Documentação” button into
an iframe `/apex/RedocApiViewerFrame?channel=…`. That viewer's “Download OpenAPI specification”
button produced a 2,390,851-byte OpenAPI 3.0 JSON with `info.title = "Pix - Pagamentos
instantâneos"`, `info.version = "0.4.15"`. The portal's own referenced file
`https://developers-sandbox.bvopen.com.br/sites/default/files/apidoc_specs/API-PIX-V1_19.yaml`
answers **HTTP 401** to an unauthenticated request (the same for `API-PIX-V1%201.yaml`), so the
Redoc download is the accessible copy; it is cited below as “spec v0.4.15 (…/s/publicapis)”.

At a glance:

| Question | Answer |
|---|---|
| Institutions | `BCO BV S.A.` ISPB **01858774** (CNPJ 01.858.774/0001-10) — the entity in the Conta BV (personal) contract; `BCO VOTORANTIM S.A.` ISPB **59588111** (CNPJ 59.588.111/0001-03) — the only Open Finance participant entry and the bank named in the PJ fee table |
| Segments | Personal (Conta BV, app + web) and company (BV Empresas / Cash Management), both confirmed |
| BCB API Pix (receiving) | **Yes**, full BCB-shaped API Pix for **partners/BaaS clients**, not for ordinary account holders; `GET /pix`, `GET /pix/{e2eid}`, `GET /webhook`, `PUT/DELETE/GET /webhook/{chave}` |
| Webhook | BCB `{"pix":[…]}` envelope at `{webhookUrl}/pix`; callback auth is **mTLS** (spec text); no signature/HMAC documented |
| Sent Pix | `POST /v6/payments` (and `/payments/request` + `PUT /payments/request/{id}` pending-confirmation flow) with `endToEndIdentification`; status/detail lookup by e2e; **no list of historical outgoing Pix** |
| Statement API | **No account-holder statement API.** Cash Management offers FEBRABAN 240 / MT940 files; the Pix OpenAPI has no extrato/saldo endpoint. Open Finance Accounts has rows but no e2e |
| Receipt | App shares the receipt to WhatsApp/e-mail and offers a download; the only public Pix receipt naming BV is **Sicredi-issued** (`ID da transação:` + dotted `Autenticação Eletrônica`), so BV's own Pix layout is unverified; public BV-issued samples are boleto receipts only |
| Open Finance | Active participant, **data transmitter** for accounts (personal and business), plus payment initiation; Pluggy, Belvo, Klavi, Tecnospeed list it |
| Best path today | Personal: shared receipt only. Company: receipt now; API Pix partnership or Open Finance aggregation later, neither self-service |

## 1. Identity

- The repository's `server/data/participants.json` carries **two** BV rows:
  `{"ispb":"01858774","name":"BCO BV S.A."}` and
  `{"ispb":"59588111","name":"BCO VOTORANTIM S.A.","short_name":"BV"}`.
- The Banco Central Pix participant CSV (2026-12-07) lists both as active direct participants,
  both “Provedor de Conta Transacional”, both authorized by BCB:
  `54;BCO BV S.A.;01858774;01.858.774/0001-10;Banco Múltiplo;Sim;Direta;Facultativa;…`
  and `83;BCO VOTORANTIM S.A.;59588111;59.588.111/0001-03;Banco Múltiplo;Sim;Direta;Obrigatória;…`
  (<https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv>).
- Which entity the retail account belongs to is stated in the **Conta BV contract**: “O Banco BV
  S.A. … inscrita no CNPJ/ME sob o nº 01.858.774/0001-10” — the same CNPJ as ISPB 01858774
  (<https://www.bv.com.br/documents/d/portal/contrato-conta-bv?download=true>).
- BV's site footer lists both legal entities side by side, with their addresses:
  “Banco BV S.A. - CNPJ: 01.858.774/0001-10” and “Banco Votorantim S.A. - CNPJ: 59.588.111/0001-03”
  (<https://www.bv.com.br/saiba-mais/documentos-importantes>).
- The Open Finance Brasil directory registers only **`BCO VOTORANTIM S.A.`**
  (`RegistrationNumber 59588111000103`, `RegistrationId 59588111`, status `Active`) with three
  authorisation servers: `banco BV` (personal: `customers-personal`), `banco BV - Corporate`
  (`customers-business`) and `Méliuz`; all three expose `accounts`, `consents`, `payments-pix`
  (<https://data.directory.openbankingbrasil.org.br/participants>). There is **no** separate
  01858774 entry there.
- The BV Pix OpenAPI's own DICT examples show the receiving account as
  `"owner": {"type":"LEGAL_PERSON","taxIdNumber":"59588111000103","name":"Banco Votorantim S.A",
  "tradeName":"Banco BV"}`, and payment notifications use `pagadorISPB 59588111` with
  `ispbUsuarioRecebedor 01858774` (spec examples, `bv-pix-spec.json`).
- **Interpretation (inference, not confirmed by a BV page):** 59588111 is the contracting/Open
  Finance/BaaS bank and 01858774 is the entity that holds the retail “Conta BV” deposit accounts;
  the conta digital PJ fee table attributes the corporate account to “Banco Votorantim S/A”
  (<https://www.bv.com.br/documents/d/portal/tabela-tarifas-conta-digital-pj>), which is consistent
  with that split but does not prove it.
  Both are live Pix participants, so a mapper must accept either ISPB.
- Segments: personal accounts are marketed as **Conta BV** (app and web, Pix, boleto, cards,
  investments, salary portability) (<https://www.bv.com.br/conta>); companies are served by
  **BV Empresas / Cash Management** (payments, collections, current account, Pix, BaaS)
  (<https://www.bv.com.br/empresas/cash-management>). Both segments confirmed.

## 2. Banco Central API Pix (receiving side)

### 2.1 Is it offered, and to whom

- BV publishes a partner-only API Pix: product card **“PIX — Ofereça aos seus clientes o novo meio
  de pagamento do Banco Central …”** and **“PIX - ITP”** (payment initiation) on the public API
  catalogue (<https://developers.bvopen.com.br/s/publicapis>).
- The audience is **partners**, not account holders. The portal says the “BV Open Plus” solutions
  are tested in Sandbox after self-registration and used in production “após a efetivação de um
  contrato de parceria com a gente”; “BV Open Data” is the public BCB-mandated set
  (<https://developers.bvopen.com.br/s/help>). The catalogue’s second page also lists
  **“PIX - Indiretos — Esta documentação é destinada a parceiros detentores de contas que
  necessitam integrar-se…”** (<https://developers.bvopen.com.br/s/publicapis>, page 2).
- Nothing on BV's site offers API Pix to a personal account holder, and nothing offers it to an
  ordinary company account holder either: the Cash Management page says payments can be integrated
  “por nossas APIs”, but the API itself is contracted through BV Open
  (<https://www.bv.com.br/empresas/cash-management>).
- Exact docs entry point: `https://developers.bvopen.com.br/s/publicapis` (product card “PIX”), and
  the API reference itself is the Redoc viewer reached from that card's “Documentação” button
  (`/apex/RedocApiViewerFrame?channel=…`); the underlying YAML path 401s, see the header of this
  note.
- In the JSON summary `api_pix.who` is `company` because every documented consumer is a legal
  entity; it does **not** mean an ordinary BV Empresas account holder can call it. The consumers
  are companies that contract BV as their bank-as-a-service/ITP provider.
- The API is offered **in the name of the partner** (BaaS/ITP/sub-acquirer), which is why the spec
  has `taxIdNumber` headers, `partner_ispb` query params, and per-partner notification endpoints.

### 2.2 Credentials, OAuth, certificates, sandbox

- Getting credentials: **BV provides them**. The auth section says “O Banco BV irá providenciar
  suas credencias para acesso aos seus recursos (client_id e client_secret)”; token request is
  `POST /mtls/token-jwt` with headers `client_id`, `client_secret`, `grant_type=client_credentials`
  and an mTLS client certificate (`https://apige-uat-sbx.bancobv.com.br/auth/oauth/v2`); the
  example response has `token_type: Bearer`, `expires_in: 3600` (spec v0.4.15, §Autenticação e
  Segurança).
- mTLS: the spec states “O Pix também implementa mTLS - mutual Transport Layer Security, como
  camada de segurança nas integrações”; the changelog records “Alterando endpoints de autenticação
  para versões com MTLS” (spec v0.4.15, changelog rows `0.3.x`). No CA, key size, CSR flow or
  certificate subject rule is published in the spec.
- Scopes: the spec declares a single OAuth2 flow with placeholder scopes `read`, `write`, `admin`
  and, on the operations that name scopes, only `webhook.write` (`PUT/DELETE/GET
  /webhook/{chave}`), `webhook.read` (`GET /webhook`), `lotecobv.write`/`lotecobv.read`. `GET /pix`
  and `PUT /webhook/{chave}` declare `security: [{"OAuth2": []}]` with **no scope name**. This is a
  BV spec deficiency; the real scope catalogue is not published.
- Auth header model: `Bearer` (`apiKey` in header `Authorization`) is used on `/payments*`,
  `/status/payment/{id}`, `/payments/{id}/details`; `OAuth2` is used on the Pix receiving side.
- Sandbox: **yes**, the whole published spec points at `https://apige-uat-sbx.bancobv.com.br`
  (and `https://pix.bancobv.com.br/v2`) tagged `SANDBOX-PIX-MTLS`; the portal's Sandbox environment
  is `developers-sandbox.bvopen.com.br`, production `developers.bvopen.com.br`
  (<https://developers.bvopen.com.br/s/howtostart>).
- Onboarding steps published: create the portal account (self-service, e-mail activation), the app
  is registered automatically with `Consumer Key` / `Consumer Secret`, then “Apis → Apis Públicas →
  Documentação → Authorize” with `client_id`/`client_secret`; production requires the partnership
  contract (<https://developers.bvopen.com.br/s/howtostart>,
  <https://developers.bvopen.com.br/s/help>).

### 2.3 Receiving endpoints

Paths (all BCB-shaped, from spec v0.4.15):

| Path | Methods | Notes |
|---|---|---|
| `/cob` (note trailing slash) | `POST`, `GET` | create/list immediate charges |
| `/cob/{txid}` | `PUT`, `PATCH`, `GET` | `taxIdNumber` header required |
| `/cobv`, `/cobv/{txid}`, `/lotecobv`, `/lotecobv/{id}` | as BCB | charges with due date |
| `/loc`, `/loc/{id}`, `/loc/batch`, `/loc/{id}/txid` | as BCB | locations |
| `/pix` | `GET` | **received Pix list** (see 2.5) |
| `/pix/{e2eid}` | `GET` | single received Pix |
| `/pix/{e2eid}/devolucao/{id}` | `PUT`, `GET` | refunds |
| `/webhook/{chave}` | `PUT`, `DELETE`, `GET` | per-key webhook |
| `/webhook` | `GET` | list webhooks |
| `/rec`, `/solicrec`, `/cobr`, `/lotecobv`, `/schedule`, `/pix-automatic/v1/authorization` | various | Pix Automático / recurrence (BV calls the recurrence API `/rec/` under `pix-automatic-receiver/v1`) |
| `/v6/payments`, `/payments`, `/payments/request`, `/payments/request/{id}`, `/status/payment/{id}`, `/payments/{id}`, `/payments/{id}/details` | send/status/details | see §3 |
| `/v2/open/payment/pix`, `/v2/open/payment/pix/{consentId}` | `POST`, `GET` | Open Finance payment initiation (ITP) |
| `/notification` | `GET` | partner notification query (cash-in/cash-out events) |

The spec also carries BV-only operational paths: `/mtls/token-jwt`, `/v1/cashin/verify`,
`/partner-validation/v1/pix-authorization`, `/v1/notify/claim`,
`/pix/operacional/consultar-detalhes-notificacao/obter`,
`/pix/operacional/reenvio-notificacao-detalhes-operacao/obter`, `/domain/participants`,
`/v2/detentoras`, `/fraud-markers`, `/funds-recovery/...`. These are additions, not deviations of
the receiving body.

### 2.4 Webhook registration and authentication

- Registration is BCB-style: `PUT /webhook/{chave}` with body `{"webhookUrl": "https://…"}`
  (`WebHook` schema requires only `webhookUrl`); `GET /webhook/{chave}` returns `webhookUrl`,
  `chave`, `criacao`; `DELETE` returns 204; `GET /webhook` lists with `inicio`/`fim` optional and a
  `Paginacao` block (spec v0.4.15).
- The callback is declared as an OpenAPI `callbacks` key **`{$request.body#/webhookUrl}/pix`** with
  `POST`, i.e. BV appends `/pix` to the registered URL exactly like BCB (spec v0.4.15,
  `PUT /webhook/{chave}`).
- Callback authentication: the callback description says verbatim “Este serviço está protegido por
  uma camada de autenticação **mTLS**. Para maiores detalhes, verificar o Manual de padrões para
  iniciação do Pix.” No signature, HMAC, shared secret, IP allowlist or event-id header is
  documented anywhere in the spec. **`webhook_auth = mtls`.**
- Retry behaviour: not documented. The spec only says the callback SLA “fica a cargo de cada PSP
  recebedor” and suggests an on-line notification; it also allows batching Pix of the same key
  (“é possível agrupar Pix associados a uma mesma chave para economizar acionamentos múltiplos”).
  There is **no** published retry schedule or dead-letter rule. BV does expose
  `POST /pix/operacional/reenvio-notificacao-detalhes-operacao/obter` (“Reenvio de uma Notificação
  de Cash-In”), i.e. the partner can ask BV to resend a notification, and
  `GET /notification` to page through past notifications. That is a BV-only recovery mechanism.
- Trigger conditions reproduce BCB: only Pix associated with a `txid`, and refunds whose final
  status is `DEVOLVIDO` or `NAO_REALIZADO` (spec callback description).

### 2.5 Deviations from the standard callback body

The callback body is the standard envelope, and BV's `Pix` schema is **field-for-field identical**
to BCB 2.10.0: `endToEndId`, `txid`, `valor`, `componentesValor`, `chave`, `horario`, `infoPagador`,
`devolucoes`, with the same `required: [endToEndId, valor, horario]`. `componentesValor` is BCB's
own field (verified in 2.10.0), and the 2.11.0-rc1 additions (`tributo`, `valorLiquido`) are
absent. So there is **no schema deviation in the callback itself**; what deviates is the transport,
the extra headers, the scopes and BV's parallel notification body:

`payload_deviations` for this bank are therefore (the JSON list merges items 4–6, so its
numbering differs from this section):

1. **BV's own `txid` example is a UUID** (`"txid": "cd1fe328-c875-4812-85a6-f233ae41b662"`, 36
   characters with hyphens) while BCB's `TxId` pattern is `[a-zA-Z0-9]{26,35}`; a parser must not
   reject UUID-shaped `txid` that a BV partner may forward.
2. **`Pix.devolucoes[].horario` arrives with only `solicitacao`** in BV's example (`retorno3`); BCB
   makes both `solicitacao` and `liquidacao` optional, so `occurred_at` for refunds must fall back
   to `solicitacao` (same rule as `docs/CONNECTORS.md` §4). Not a deviation, but a required
   compatibility path.
3. **The `CPF`/`CNPJ` schemas are unusable as regexes**: `CPF` is `"/^\\d{11}$/"` (BCB copied the
   same broken string) and BV's `CNPJ` is `"^[A-Z0-9]{12}d{2}$"` with a literal `d` (BCB 2.10.0
   uses `^[0-9A-Z]{14}$`). Validators must not trust either.
4. **`GET /webhook/{chave}` is declared with scope `webhook.write`** (not `webhook.read`), and
   `GET /pix` declares `OAuth2` with an empty scope list. Do not infer scopes from BV.
5. **Several receiving calls need an extra `taxIdNumber` header** (`CPF/CNPJ do recebedor`),
   verified on `GET /pix`, `GET/PATCH /cob/{txid}`, `GET /cob`, `GET/PATCH /cobv/{txid}`,
   `GET /cobv`; `POST /cob`, `PUT /cob/{txid}`, `PUT /cobv/{txid}`, `GET /pix/{e2eid}` and
   `PUT/GET /pix/{e2eid}/devolucao/{id}` do **not** declare it. BCB has no such header anywhere.
   It is the holder document, not the token subject.
6. **`/cob` endpoints are published with a trailing slash** (`/cob/`, `/rec/`, `/solicrec/`) and
   the base URL differs per tag (`/api/v2`, `/api/v3`, `/v1`…`/v4`, `/v2/dict`,
   `/pix-automatic-receiver/v1`). A client must use the per-operation `servers` entry, not one base.
7. **A BV-only notification body exists in parallel** (tag `notificacao`): a POST whose body is
   `{"protocolo", "evento", "mensagem", "hashMensagem", "dataHora"}` where `mensagem` is a **JSON
   string** (not an object) containing `endToendId`, `statusOperacao`, `descricaoStatusOperacao`,
   `descricaoErro`, `pagadorISPB`, `cpfCnpjUsuarioPagador`, `nomeUsuarioPagador`,
   `agenciaUsuarioPagador`, `contaUsuarioPagador`, `tipoContaUsuarioPagador`, `ispbUsuarioRecebedor`,
   `cpfCnpjUsuarioRecebedor`, `nomeUsuarioRecebedor`, `agenciaUsuarioRecebedor`,
   `contaUsuarioRecebedor`, `tipoContaUsuarioRecebedor`, `idConciliacaoRecebedor`, `valorOperacao`,
   `informacaoEntreUsuarios`, `dataHoraLiquidacao`, `dataContabil`, `chaveEnderecamento`,
   `tipoPrioridadePagamento`, `formaDeIniciacao`, `finalidadeDaTransacao`,
   `cnpjIniciadorPagamento`, `modalidadeAgente`, `prestadorDoServicoDeSaque`. It arrives for both
   **cash-in and cash-out**, and BV expects the receiver to answer
   `{"codigoRetorno": 200, "descricaoMensagemRetorno": "OK"}`. This is not the BCB webhook and does
   not replace it; it is what a BaaS partner gets.
8. **The `notificacao` channel expects a JSON acknowledgement**, not just HTTP 200: the tag
   documents the `codigoRetorno`/`descricaoMensagemRetorno` body. The BCB-style `/pix` callback
   does not document an ack body.

### 2.6 Received-Pix list: window and retention

- `GET /pix` exists with required `inicio`/`fim` (RFC 3339, `required: true`), optional `txid`,
  `txIdPresente`, `devolucaoPresente`, `cpf`, `cnpj` (not both), and pagination
  `paginacao.paginaAtual` (default 0) / `paginacao.itensPorPagina` (**max 1000**, default 100).
  Response is `PixConsultados` = `parametros` + `pix[]` (spec v0.4.15).
- **Maximum window: not documented** by BV; the spec only rejects `fim < inicio`. The BCB baseline
  likewise sets no maximum. **Retention: not documented** by BV.
- Paging: `quantidadeDePaginas`/`quantidadeTotalDeItens` are returned, so a puller can page.

## 3. Pix sent by the account holder

- **Payment-initiation API exists** and is partner-only. Two generations are published:

  - `POST /v6/payments` (and older `POST /payments`) — “Enviar Pagamento Canal Primário”. The
    request body requires `acceptanceDateTime`, `chargeBearer`, `creditor`, `debtor`,
    `endToEndIdentification`, `paymentSettlementMethod`; the response is
    `{"statusResponse":{"code","correlationId","message"}}` and means “received”, not settled.
    The caller supplies the `endToEndIdentification` (32 chars, BCB pattern) — i.e. **the client
    generates the e2e id**, and BV forwards it.
  - `POST /payments/request` + `PUT /payments/request/{id}` — two-step flow (“Solicitar envio de
    pagamento Pix – Pagador”, marked *unreleased* in the spec summary). A request stays `PENDENTE`
    and must be confirmed or cancelled within **120 seconds**, otherwise nothing is sent.
  - Refunds: `POST /refunds/request` + `PUT /refunds/request/{id}` with a **60-second** confirmation
    window.

  All under `https://apige-uat-sbx.bancobv.com.br` (sandbox tag `SANDBOX-PIX-MTLS`), auth `Bearer`.
  Status notifications for sent payments are the BV `notificacao` webhook described in §2.5 item 7
  (`evento`, `hashMensagem`, `mensagem` JSON string with `endToendId`, `valorOperacao`,
  `dataHoraLiquidacao`, `statusOperacao` 8=SPI error / 10=effected, `descricaoErro`, payer and
  payee name/document/agency/account/ISPB).

- **Lookup by an id you already hold** (not enumeration):

  | Endpoint | What it returns |
  |---|---|
  | `GET /status/payment/{id}` (base `/v1`) | `{"id": "<e2eId>", "status": "IN_PROCESS|SUCCESS|ERROR", "errorMessage"}` |
  | `GET /payments/{id}` (base `/v2`, query `partner_ispb` required, `id` = “EndtoEndId ou ReturnId”) | `operations[]` with `messageId`, `creationDate`, `numberOfTransactions`, `settlementMethod`, `endToEndId`, `transactionId`, `acceptanceDate`, `chargeBearer`, `initiatingPartyOrganizationId`, `debtorName`, `debtorPrivateId`, `debtorAgent`, `creditorAgent`, `creditorPrivateId`, `proxyId`, `remittanceInformation`, `operationStatusCode` (13 values: 1 restriction, 3 received, 7 sent to SPI, 10 effected, …) |
  | `GET /payments/{id}/details` (base `/v3`, `id` = endToEndId) | “como um comprovante”: `initiationForm` (`DICT|MANU|QRES|QRDN|INIC`), `id`, `status` (`SUCCESS|ERROR`), `debtor{name, privateIdentification, agentMemberIdentification, accountType, accountIssuer, accountIdentification}`, `creditor{…}`, `amount` (`\d{1,16}\.\d{2}`), `remittanceInformation`, `transactionIdentification` (txid), `settlementDate`, `cnpjInitiator` |

- **Can it list historical outgoing Pix?** **No.** There is no `GET /payments` list and no
  sent-Pix enumeration endpoint in the spec. `GET /notification?partner_document&start_date&
  end_date&action_type` does page through past *notifications* with
  `action_type ∈ {ENVIAR-PAGAMENTO-NOTIFICACAO-PIX, RECEBER-PAGAMENTO-NOTIFICACAO-PIX,
  ENVIAR-DEVOLUCAO-NOTIFICACAO-PIX, RECEBER-DEVOLUCAO-NOTIFICACAO-PIX}`, and each notification body
  carries the `endToendId` (§2.5 item 7). That is the closest thing to a historical feed, but it
  is a partner/BaaS surface, has no documented retention, and is not exposed to account holders.
- The other sent-Pix surface is **Open Finance payment initiation** (`POST /v2/open/payment/pix`,
  `GET /v2/open/payment/pix` with `start`, `end`, `consentStatus`, `paymentStatus`, `key`,
  `localInstrument`, `page`, `pageSize`), available to registered ITPs only.
- Who: **partners** (BaaS/ITP/sub-acquirers), same audience as §2.1. No personal or ordinary
  corporate account holder can call this. Source for every endpoint in this section: the BV Open
  API reference, product “PIX”, reached from
  <https://developers.bvopen.com.br/s/publicapis> (spec v0.4.15), plus the sent-Pix notification
  table in the `Pix enviados` tag and `GET /notification` in the spec.

## 4. Statement (extrato) API

- **No account-holder statement API is published.** The Pix OpenAPI
  (<https://developers.bvopen.com.br/s/publicapis>, spec v0.4.15) has zero `extrato`/`statement`
  paths; a full-text search for `extrato`/`statement` in the spec returns 0 matches. There is no
  `saldo`/balance path either (the 20 `saldo` hits are narrative text about Pix Saque limits and
  Pix Automático `valor` fields).
- What BV offers to companies is **file-based**, described on the Cash Management page under
  “Conta corrente → Extrato - conciliação eletrônica”: “Tenha todos os extratos de contas da sua
  empresa em um único acesso, com saldos iniciais e finais do período … Layout Febraban 240 e
  MT940 formato SWIFT … Download manual pelo Internet Banking, integração via VAN e/ou via SWIFT”
  (<https://www.bv.com.br/empresas/cash-management>). MT940 is even priced: `3.7 Extrato MT940 —
  R$ 8,00 por documento` (<https://www.bv.com.br/documents/d/portal/tabela_tarifas_pj_alt-25>).
- For individuals the only statement is the app: “Para prazos inferiores a 6 meses, você pode fazer
  diretamente pelo app … ‘Extrato’ → ‘Salvar Extrato’ … Para períodos acima de 6 meses, entre em
  contato com nossos especialistas pelo chat no app ou pelos telefones …”
  (<https://www.bv.com.br/central-de-ajuda/w/conta/outros-assuntos/como-fazer-um-extrato-bancario-da-minha-conta-bv>).
  There is no documented e-mail delivery of the statement itself; the app only asks for an e-mail
  confirmation of the export.
- Does a row carry the `endToEndId`, counterparty name, document and bank? **Unknown for the files
  and impossible for Open Finance.** FEBRABAN 240/MT940 layouts have fixed complementary fields,
  but BV publishes no field mapping, and no BV sample statement is published. Open Finance
  Accounts (the only JSON row source) carries **no `endToEndId`** by specification — the
  repository's `docs/research/open-finance-accounts-api.md` proves it across every published
  version. `statement_api.carries_e2e` is therefore `unknown` for the files, `no` for the API
  surface, and the JSON stays `unknown` conservatively.
- Who may use it: personal customers via the app/phone; companies via Internet Banking, VAN or
  SWIFT, under the Cash Management package.

## 5. Receipts

- **How the receipt is shared.** The app is the documented channel: “Você também pode optar por
  visualizar e compartilhar o comprovante pelo whatsapp, e-mail ou por onde preferir”, and for
  received Pix “é possível baixar o comprovante de recebimento com todos os dados do pagador,
  valor e data da operação” (<https://www.bv.com.br/bv-inspira/app/como-fazer-pix>). The personal
  contract only promises that balances/launches are visible in the APP BV
  (<https://www.bv.com.br/documents/d/portal/contrato-conta-bv?download=true>, clause 2.9).
- **Format.** No BV-published Pix receipt sample exists in the help center. What is public and
  verifiable is the **BV-issued Pix receipt printed by Sicredi's internet banking for a payment
  made to a BV account** — a text-layer PDF mirrored on Scribd:
  `ID da transação: E81099491202411142203xxxxxxxxxxx`, then
  `Autenticação Eletrônica: E810.9949.1202.4111.4220.3xxxxxxxxxxx`,
  `Número de Controle: 00000000000`, `Emitido em: 14/11/2024 - 19:04:52`, payer `OFICINA
  SALAMANDRAS LTDA` CNPJ `00.000.000/0000-00`, `BANCO COOPERATIVO SICREDI S.A.`, payee `CICLANO
  DE TAL` CPF `***.000.000-**`, `BANCO INTER`
  (third-party upload (URL withheld)). That is a **receipt for a Pix whose
  beneficiary bank is BV**, not a receipt issued by BV, so it does not establish BV's own layout.
- The only BV-issued receipts that are public are **boleto payment receipts** from Mercado Pago
  (“Comprovante de Pagamento Banco BV SA”), which carry `Código de autenticação`, `Beneficiário
  final BANCO BV SA`, `CPF/CNPJ ***000000***` and the boleto barcode — not a Pix e2e
  (third-party upload (URL withheld),
  third-party upload (URL withheld)). Their text layer
  is readable and would be OCR-free, but they are not Pix receipts.
- **Where the e2e is labelled.** On the one public Pix receipt naming BV as beneficiary, the label
  is `ID da transação:` with the 32-char id on the same line; `Autenticação Eletrônica` repeats the
  same id split into dot-separated groups (`E810.9949.1202.4111.4220.3xxxxxxxxxxx`), and
  `Número de Controle` is a separate 11-digit code. That matches the repository's existing
  observation for Sicredi's `Autenticação Eletrônica` pattern, because this sample is Sicredi's
  receipt. **[INFERENCE]** BV's own receipt most likely follows the same BCB-mandated label set
  (`ID da transação` per Requisitos Mínimos v7.3 item 13), but no BV-issued Pix receipt was found.
- **Does BV e-mail receipts?** No source says BV sends Pix receipts by e-mail. What BV does offer is
  “E-mail banking”, a free service that e-mails *positions and reports* (encrypted, password to
  open), and `ib.bancobv.com.br` is its login
  (<https://www.bv.com.br/para-empresas/canais-digitais>). Receipt e-mailing is **unknown**.
- **Published sample layout:** **no** (sample_published = no). Only third-party mirrors exist, and
  none is a BV-issued Pix receipt.
- Sources for this section: the BV Pix how-to (<https://www.bv.com.br/bv-inspira/app/como-fazer-pix>),
  the Conta BV contract (<https://www.bv.com.br/documents/d/portal/contrato-conta-bv?download=true>),
  the BV e-mail-banking page (<https://www.bv.com.br/para-empresas/canais-digitais>), and the
  third-party samples cited above.
- `receipt.share_formats`: the app documents sharing to WhatsApp/e-mail and “baixar” the receipt;
  the file format of that download (PDF with text layer vs. image) is not documented. The one
  public PDF that mentions BV is a text-layer PDF, but issued by Sicredi. The JSON therefore uses
  `["unknown"]` for BV's own format.

## 6. Open Finance

- **Data transmitter for accounts: yes.** The official directory lists `BCO VOTORANTIM S.A.`
  (`59588111`) as `Active` with authorisation servers `banco BV` (personal) and `banco BV -
  Corporate` (business), each exposing `accounts`, `consents`, `customers-personal` or
  `customers-business`, plus `payments-pix` (<https://data.directory.openbankingbrasil.org.br/participants>).
  The `generated` flags include “Habilitada para Iniciação de Pagamento” and
  “Instituições Bancárias”.
- BV's own Open Finance page describes the consumer flow (share data from other banks *into* BV for
  credit-limit and Pix, 6 or 12-month consents, revoke in the app)
  (<https://www.bv.com.br/open-finance>), and it runs an Open Finance management portal for
  personal and business customers (<https://www.bv.com.br/portal-open-finance>). It also runs the
  data-transmitter side, which the directory proves.
- **Aggregators listing BV** (each with the exact connector names):

  | Aggregator | Connector(s) for BV | Source |
  |---|---|---|
  | Pluggy | `BV - Corporate` (Business; Accounts, Transactions, Investments, Inv. Transactions), `BV - Pessoa Física - APP` (Personal; Accounts, Transactions, Credit Cards, Investments, Inv. Transactions), `BV - Pessoa Física - Web` (Personal; Accounts, Transactions only) | <https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage> |
  | Belvo | `Banco BV` — product ids `ofbvapp_br_retail` (Retail App, Accounts), `ofbvweb_br_retail` (Retail Web), `ofbv_br_business` | <https://developers.belvo.com/products/aggregation_brazil/aggregation-brazil-institutions> |
  | Klavi | `Banco BV Private` (NATURAL), `Banco BV Corporate` (LEGAL), `BV Pessoa Física` (NATURAL) | <https://docs.klavi.ai/connect/participant-institutions> |
  | Tecnospeed PlugBank | `BV - Corporate`, `BV - Pessoa Física - APP`, `BV - Pessoa Física - Web`, `BV - Private` | <https://atendimento.tecnospeed.com.br/hc/pt-br/articles/35369165374871-Bancos-Dispon%C3%ADveis-para-Extratos-Open-Finance> |
  | Celcoin / Openi / Lina / Iniciador | dynamic participant lookup; BV appears if the live OFB directory does (`GET /baas/v1/open/itp/participants/brands`, `GET /v1/connectors`) — not enumerated publicly | <https://developers.celcoin.com.br/docs/listar-marcas-no-open-finance>, <https://developer.openi.com.br/docs/openfinance/connectors/list-connectors> |

- The Open Finance Accounts row still carries **no `endToEndId`** (repository proof:
  `docs/research/open-finance-accounts-api.md` §4.2), so Open Finance alone cannot feed a history
  keyed by e2e. It can feed unconfirmed entries and the counterparty document/ISPB.

## 7. Cost and friction

- **Personal Pix fees: zero**, as published. The retail fee table (effective 17/04/2025; the PDF has
  **no text layer**, so this was read with `pdftoppm` + `tesseract -l por`) lists
  `6.1 Receb. Pix (E/I) — Não cobra`, `6.2 Receb. Transf. Pix (E/I) — Gratuito`,
  `6.3 Envio Pix Internet — Gratuito`, `Envio Pix Pessoal — Gratuito`, `6.4 Pix Saque (P) —
  Não cobra`, `Pix Troco (P) — Não cobra`, with the footnote that the gratuities come from
  Resolução BCB nº 19 of 01/10/2020 and may be revised by “Banco Votorantim S/A e Banco BV S/A”
  (<https://www.bv.com.br/documents/d/portal/tabela_tarifas_contapf_alt-25>). That footnote is
  additional evidence that both entities sit behind the same consumer product line.
- **Company Pix fees:** the corporate fee table (`Tabela_Tarifas_PJ_alt`, effective 17/04/2025)
  prices `4.7 Pix - Cash in — R$ 2,00 por transação`, `4.8 Pix - Cash out — R$ 2,00 por transação`,
  `4.9 Pix - Instruções — R$ 2,00 por transação`, plus `3.4 Manutenção de conta ativa — R$ 50,00
  mensal` and `3.7 Extrato MT940 — R$ 8,00 por documento`
  (<https://www.bv.com.br/documents/d/portal/tabela_tarifas_pj_alt-25>). The **conta digital PJ**
  table, by contrast, marks `3.4.1/3.4.2/3.4.3` Pix (receive for purchase, receive for transfer,
  send via internet or in person) as **Isento**
  (<https://www.bv.com.br/documents/d/portal/tabela-tarifas-conta-digital-pj>). The two PJ tables
  are inconsistent and which one applies depends on the product contracted.
- **API cost:** not published. The help center only says Sandbox is free (“Não há custo para testar
  as soluções BV Open Plus no ambiente de Sandbox”); production requires a partnership contract
  whose price is negotiated (<https://developers.bvopen.com.br/s/help>).
- **Friction / minimum contract / approval:** self-service portal account and Sandbox app with
  `Consumer Key`/`Consumer Secret`; **production credentials and mTLS material are issued by BV
  after a partnership contract** (“O uso das soluções BV Open Plus em ambiente de produção é feito
  após a efetivação de um contrato de parceria com a gente”). For BaaS, BV publishes that it has
  served 30+ partners since 2018 (Neon was the first), and the “Seja um Parceiro” form asks for
  company name, CNPJ, e-mail, phone and site
  (<https://developers.bvopen.com.br/s/beapartner>).
- **Time to production credentials:** not published anywhere. BV's portal has no SLA or
  turnaround statement.
- **Sandbox:** yes, `developers-sandbox.bvopen.com.br` + `apige-uat-sbx.bancobv.com.br`
  (all spec servers are `SANDBOX-PIX-MTLS`).

## 8. What DREX would need for this institution

- **Best available path today — personal account:** there is no API and no Open Finance-only
  identity. The only working path is the **shared Pix receipt**: the owner shares the app receipt
  to the Android app, which reads the PDF text layer or OCRs an image and posts
  `POST /v1/ingest/receipt`. Receipts for *received* Pix must be downloaded from the app; BV does
  not e-mail them. The parser needs BV's label set, which is unconfirmed; plan for the BCB-mandated
  `ID da transação` (and the possible `Autenticação Eletrônica`-style dotted duplicate and
  `Número de Controle` look-alike, which are not the e2e).
- **Best available path today — company account:** also the **shared receipt** for correctness,
  plus:
  - **Open Finance aggregation** through Pluggy / Belvo / Klavi (BV is a transmitter for both
    personal and business; the connector names are in §6) to get rows with amount, date,
    counterparty document and ISPB — but **without e2e**, so they land as unconfirmed entries and
    are linked by amount/date/document when a receipt or webhook supplies the id.
  - **API Pix via the BV Open partnership** if the company is willing to become a BV BaaS/ITP
    partner: then `PUT /webhook/{chave}` + `GET /pix` gives received Pix with e2e (only txid-linked
    Pix are pushed), and `GET /payments/{id}/details` / `/status/payment/{id}` gives sent Pix by
    e2e. This is a commercial contract, not a self-service API.
  - **FEBRABAN 240 / MT940** through Internet Banking/VAN/SWIFT for reconciliation, with no
    documented e2e.

- **Concrete work items for DREX:**

  1. **Receipt parser profile `bv`, driven by shape first.** BV's own Pix label is not confirmed;
     the only public BV-destination Pix receipt is Sicredi-issued and uses `ID da transação:` plus
     a dotted `Autenticação Eletrônica` duplicate. Locate the id by its 32-char shape as the
     contract already does, accept `ID da transação`, and reject `Autenticação Eletrônica`,
     `Número de Controle`, `Código de autenticação` and the boleto barcode as look-alikes. Accept
     the dotted 8-group variant by stripping `.` and re-checking the 32-char pattern. Obtain one
     genuine BV-issued Pix receipt before claiming exact label support (see Unverified).
  2. **No BV webhook connector for ordinary accounts.** The BCB webhook path is partner-only; do
     not register a `bcb_pix_webhook` account for a Conta BV or BV Empresas holder, because there
     is no `PUT /webhook/{chave}` they can call. If a BaaS partner contract exists, add a
     `bv_pix_webhook` decoder that accepts the BCB envelope at `{webhookUrl}/pix`, requires the
     `taxIdNumber`-scoped credentials, and uses BV's own notification body
     (`protocolo/evento/mensagem/hashMensagem/dataHora` with `mensagem` as a JSON **string**) for
     sent-Pix status. Map `endToendId`, `valorOperacao` (decimal string → `amount_cents`),
     `dataHoraLiquidacao`, `pagadorISPB`/`ispbUsuarioRecebedor`, `nomeUsuarioPagador`/
     `nomeUsuarioRecebedor`, `cpfCnpjUsuarioPagador`/`cpfCnpjUsuarioRecebedor`.
  3. **`GET /pix` puller** (partner path): page by `inicio`/`fim` with `paginacao.itensPorPagina ≤
     1000`, map `endToEndId → e2e_id`, `valor` (string) → centavos, `horario → occurred_at`,
     `infoPagador → description`, `txid → txid`, `chave → counterparty.key` (the receiver's key,
     not the payer's), `devolucoes[] → refund entries` keyed by `rtrId`. Treat
     `componentesValor` as ignorable. Because BV documents no maximum window and no retention,
     use a rolling 24–48 h overlap window and reconcile by e2e.
  4. **Sent-Pix puller** (partner path): poll `GET /notification` per `action_type`
     `ENVIAR-*-NOTIFICACAO-PIX` with `partner_document` + `start_date`/`end_date`, or query
     `GET /payments/{id}` / `GET /payments/{id}/details` for ids already known. There is no list
     endpoint, so a full outgoing history cannot be rebuilt from the API alone.
  5. **Open Finance mapping** for the BV connectors: `creditDebitType` → `in`/`out`,
     `transactionAmount.amount` → `amount_cents`, `transactionDateTime` → `occurred_at`,
     `partieCnpjCpf` → `counterparty.document`, `codeISPB` → `counterparty.ispb`; no `endToEndId`,
     so rows become Unconfirmed entries. Do not map `transactionId` to `e2e_id` unless it matches
     `^[ED][0-9A-Z]{8}[0-9]{12}[A-Za-z0-9]{11}$`.
  6. **Statement-file importer** (optional, company): parse FEBRABAN 240 or MT940 from BV's Cash
     Management channel; these files are the only account-wide export and carry no documented e2e,
     so they can only create Unconfirmed entries.
  7. **ISPB allowlist:** accept both `01858774` and `59588111` as BV for counterparty-bank
     labelling; do not infer the counterparty bank from the e2e agent segment (§1.3 of
     `docs/CONNECTORS.md`).

## Unverified

- BV's own Pix receipt layout (label, line breaks, text layer vs. image) — no BV-issued Pix receipt
  was found; only a Sicredi-issued receipt naming BV as beneficiary and BV-issued **boleto**
  receipts.
- Whether BV e-mails Pix receipts automatically; the only documented e-mail service is “E-mail
  banking” for positions and reports.
- Whether the app's “Salvar Extrato”/receipt download produces a PDF with a text layer or an image.
- The maximum `inicio`/`fim` window and the retention period of `GET /pix` (BV documents neither;
  BCB sets no maximum either).
- Webhook retry schedule / dead-letter behaviour (the spec says the SLA is per-PSP and documents
  only a manual “reenvio” endpoint).
- The real OAuth2 scope catalogue: the published spec has placeholder `read/write/admin`, an empty
  scope on `GET /pix`, and `webhook.write` on `GET /webhook/{chave}`.
- Certificate requirements (CA, key size, CSR, subject) for the mTLS client certificate; the spec
  only says mTLS is required.
- Whether BV issues API credentials to an individual account holder or an ordinary (non-partner)
  company — every public page frames production as a partnership contract.
- Who may consume statement data through an API: no account-holder statement API exists at all, so
  `statement_api.who` stays `unknown`; the only documented consumers are app users (personal) and
  Internet Banking/VAN/SWIFT users (companies) of the file exports.
- Which PJ fee table governs which product (corporate table charges R$ 2.00 per Pix; conta digital
  PJ table marks Pix as Isento).
- Whether a BV-issued FEBRABAN 240/MT940 row carries the Pix e2e, counterparty name/document/bank
  (no BV field mapping is published).
- Whether `POST /payments/request` (“unreleased”) is usable in production; the spec labels it
  unreleased but the portal lists it.
- The exact identity split: the inference that 01858774 holds retail deposit accounts and 59588111
  is the contracting/Open Finance bank is supported by the contract, footer, BCB CSV and directory,
  but no BV page states the division of roles explicitly.
- Whether a private BV Open Data catalogue exposes additional BV-specific APIs (the portal's
  catalogue is a Salesforce Community whose listing pages require an authenticated session for
  pagination and detail views; the Pix spec was retrieved from the public Redoc “Download” button).
