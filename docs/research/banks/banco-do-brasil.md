# Banco do Brasil — DREX compatibility reconnaissance

Scope: one institution, Banco do Brasil S.A. (BB), and what DREX would need to ingest its Pix
history. Read-only reconnaissance; no repository files were changed.

Source-quality labels used below:

- **[official]** — a page or JSON served by BB, Banco Central or Open Finance Brasil.
- **[official-index]** — an official page that returned an error to this host but whose text is
  visible in the search index; the URL is given and the access failure is recorded.
- **[third-party]** — an SDK, integration project or consultancy that either ran against BB's
  homologation environment or states it read BB's official OpenAPI. Used only where the official
  page could not be retrieved; every such claim says so.

Access notes (findings in their own right):

- `https://apoio.developers.bb.com.br/apis/28` and other `apoio.developers.bb.com.br` pages returned
  **HTTP 403 "Erro no acesso"** to a plain `curl` request (the page prints the requesting IP). With
  a browser-style `User-Agent` they return the Angular shell (HTTP 200, 5.7 KB) but the content
  component then renders "Não foi possível carregar este conteúdo no momento." Some pages did
  render through a reader proxy; those are marked **[official]** with the note "via reader proxy".
  The Webhook Pix page and the certificate (`certificado-mtls`) page never rendered; the
  credentials page did render through the reader proxy.
- `https://api.externo.bb.com.br/docs/v1/openapi/{id}/{version}` (BB's official OpenAPI host,
  documented by the kmee project) answers `403 "A chave de aplicacao (AppKey) nao foi informada"`
  without an app key, and `403 "A chave de aplicacao (AppKey) informada e invalida"` with the only
  public sandbox key found. The official OpenAPI could not be downloaded.
- The WordPress developer pages (`https://www.bb.com.br/site/developers/...`) are public and were
  read directly; their content sits in custom-element attributes, not in the rendered text.

## 1. Identity

- Official name: **BANCO DO BRASIL S.A.**; ISPB **00000000**; CNPJ **00.000.000/0001-91**;
  registration id in the Open Finance directory `00000000`; status Active. Source:
  <https://data.directory.openbankingbrasil.org.br/participants> (JSON entry with
  `"OrganisationName":"BANCO DO BRASIL S.A."`, `"RegistrationId":"00000000"`,
  `"RegistrationNumber":"00000000000191"`). The repository's
  `server/data/participants.json` has the same mapping (`00000000` → `BCO DO BRASIL S.A.`,
  short name `Banco do Brasil`).
- The entities a retail account holder actually banks with are BB S.A. itself. No second BB ISPB
  appears in `participants.json` for the retail bank; `Banco do Nordeste do Brasil S.A.`
  (ISPB `07237373`) is a separate institution and is not BB.
- Segments: **personal and company, both**.
  - Personal: BB's retail portal is `https://www.bb.com.br/site/pra-voce/` (title "Pra Você |
    Banco do Brasil").
  - Company: every BB API page states the audience as *pessoa jurídica*; e.g. API Pix
    ("Ser cliente BB pessoa jurídica") and API Extratos ("API exclusiva para pessoas jurídicas")
    — see §2 and §4.
  - Open Finance confirms both segments independently: BB's directory entry has active
    `customers-personal` and `customers-business` API families, and Pluggy's coverage table lists
    BB under "Personal, Business" (<https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage>).

## 2. Banco Central API Pix (receiving side)

### 2.1 Offered, and to whom

- **Offered: yes.** BB calls it "API (v2) Pix" and describes "configuração e gestão de QR Codes
  para recebimento via Pix, bem como a configuração e administração do Pix Automático"
  (<https://www.bb.com.br/site/developers/api-pix/>). The technical page adds the resource list:
  immediate charges (`cob`), charges with due date (`cobv`), `LoteCobV`, Pix Automático, Pix Saque
  and Pix Troco, received Pix and refunds, webhook, and `location`
  (<https://apoio.developers.bb.com.br/apis/28?versaoApi=2>, via reader proxy).
- **Who: company (pessoa jurídica).** The technical page says "Cliente pessoa jurídica, com chave
  Pix cadastrada no BB" and the prerequisites are: a Pix key registered at BB, a Portal Developers
  account, a signed API adhesion term, and an mTLS digital certificate. The marketing page says
  "Qualquer negócio representado por uma Pessoa Jurídica que possuam chave Pix cadastrada e ativa
  no BB" and "Ser cliente BB pessoa jurídica". No personal-account or MEI-specific offer is
  documented; MEI is a CNPJ holder but BB does not say so explicitly (see Unverified).
- API Pix v2 has been available since 06/2023 and v1 was disabled; new v1 integrations were closed
  in 06/2023 (<https://apoio.developers.bb.com.br/apis/28?versaoApi=2>).

### 2.2 Credentials and OAuth

- Registration and credentials: create an application in **Portal Developers BB**
  (`https://app.developers.bb.com.br/`, reached from `https://www.bb.com.br/site/developers/`),
  add the API Pix, then generate **Client ID**, **Client Secret** and **App key**. The app key is
  sent as the query parameter **`gw-dev-app-key`** on every business call
  (<https://apoio.developers.bb.com.br/guias-e-tutoriais/seguranca/credenciais/credenciais-de-acesso-as-apis>,
  via reader proxy).
- OAuth 2.0 **client_credentials**; production token endpoint
  **`https://oauth.bb.com.br/oauth/token`**; HTTP Basic with `client_id:client_secret`;
  `Content-Type: application/x-www-form-urlencoded`; `grant_type=client_credentials`; `scope`
  mandatory and space-separated. Example response uses `expires_in: 600`. The homologation
  environment is limited to **10 token calls per 10 minutes**
  (<https://apoio.developers.bb.com.br/guias-e-tutoriais/seguranca/credenciais/client-credentials>,
  via reader proxy). Scope names are defined in the API's OpenAPI `securitySchemes`
  (<https://apoio.developers.bb.com.br/guias-e-tutoriais/seguranca/credenciais/parametro-scope>).
- Scopes actually granted to a BB homologation application with the Pix API marked, as observed by
  the kmee project on 2026-10-28: `cob`, `cobv`, `pix`, `webhook`, `lotecobv`,
  `payloadlocation`, each in `.read` and `.write`
  (<https://github.com/kmee/brbank/blob/main/docs/bb-homologacao.md> **[third-party]**). The Vintem
  project independently lists `cob.read`, `cob.write`, `cobv.read`, `cobv.write`, `pix.read`,
  `pix.write`, `webhook.read`, `webhook.write`
  (<https://github.com/vintemhq/vintem/blob/develop/docs/BB.md> **[third-party]**).
- Exact base paths and hosts, from third-party projects that exercised BB homologation:
  - Production: `https://api-pix.bb.com.br/pix/v2`
  - Homologation: `https://api.hm.bb.com.br/pix/v2` (no mTLS on this host)
  - The separate host `api-pix.hm.bb.com.br` requires a certificate.
  Sources: <https://github.com/kmee/brbank/blob/main/docs/bb-homologacao.md>,
  <https://github.com/vintemhq/vintem/blob/develop/docs/BB.md>,
  <https://intopays.com/en/blog/pix-api-by-bank>. These paths are consistent with the BCB API Pix
  v2 paths (`/cob`, `/cobv`, `/pix`, `/webhook/{chave}`, `/loc`) but BB's own page did not enumerate
  them to this host.

### 2.3 Certificate and mTLS

- BB accepts **A1 digital certificates only**, issued by a certification authority recognised by
  **ICP-Brasil**. The certificate is uploaded in the logged-in Portal Developers area: select the
  application, click "enviar certificado", fill the fields and submit
  (<https://apoio.developers.bb.com.br/apis/28?versaoApi=2>, "Autenticação mútua de certificados
  (mTLS)" section).
- The kmee homologation notes add: A1 ICP-Brasil, preferably e-CNPJ, EKU "Client Authentication",
  TLS 1.2, public chain in PEM, and **up to 30 minutes** for the certificate to become valid
  (<https://github.com/kmee/brbank/blob/main/docs/bb-homologacao.md> **[third-party]**).
- The API Pix page's mTLS section says "para mais informações sobre a conexão mTLS com o BB
  verifique documentação disponível no Portal Developers"; the explicit A1/ICP-Brasil rule is on
  the same page, so the certificate requirement for API Pix is official. The production API host
  is the mTLS endpoint; whether the token endpoint `oauth.bb.com.br` itself also demands the client
  certificate is not stated on the pages reachable here (see Unverified).

### 2.4 Endpoints and scopes (receiving side)

BB's technical page lists the resources, not a field-by-field endpoint table:

- Immediate charges (`cob`), charges with due date (`cobv`), `LoteCobV`, Pix Automático, Pix Saque
  and Pix Troco, received Pix and refunds, webhook, `location`
  (<https://apoio.developers.bb.com.br/apis/28?versaoApi=2>).
- Queries: "permite pesquisas de transações por status, período, txid e/ou end2end. Recentemente,
  foi incluído novo recurso para consulta com filtro por chave Pix" (same page). This is BB's
  "Consulta Pix-BB" extension: filters by Pix key, by contestation, and a refund-specific query
  (same page, "recursos negociais exclusivos do BB").
- The underlying paths are the BCB API Pix v2 standard (among others): `PUT /cob/{txid}`,
  `PUT /cobv/{txid}`, `GET /pix/{e2eid}`, `GET /pix`, `PUT /pix/{e2eid}/devolucao/{id}`,
  `PUT /webhook/{chave}`, `/loc` (<https://github.com/bacen/pix-api/blob/master/openapi.yaml>).
  BB's own docs do not publish a different path prefix in the pages reachable here; the
  third-party hosts above append `/pix/v2` to the base.

### 2.5 Webhook: registration

Two registration surfaces are documented or indicated:

1. **Portal Developers (BB platform event).** In the logged-in portal: select the application →
   card "Webhook" → "Eventos" → "Cadastrar novo evento"; fill identifier, server URL and e-mail;
   save. The "Eventos" tab is only available when the application is already in the **Produção**
   state. The identifier is the resource that links the event (for Pix, the Pix key). Source:
   <https://apoio.developers.bb.com.br/guias-e-tutoriais/webhook/cadastrando-evento> (via reader
   proxy).
2. **API Pix standard `PUT /webhook/{chave}`** with body `{"webhookUrl":"..."}`. BB lists
   "Gerenciamento de webhook (mensageria ativa sobre liquidações)" as an API Pix resource
   (<https://www.bb.com.br/site/developers/api-pix/>), and the BCB API Pix v2 defines the endpoint
   (<https://github.com/bacen/pix-api/blob/master/openapi.yaml>, path `/webhook/{chave}`). The
   Vintem project registers through `PUT /webhook/{chave}`
   (<https://github.com/vintemhq/vintem/blob/develop/docs/BB.md> **[third-party]**).

The callback URL must be a hostname, not an IP address, and its **common name must equal the
hostname** used in the event registration
(<https://apoio.developers.bb.com.br/guias-e-tutoriais/webhook/visao-geral> and
<https://apoio.developers.bb.com.br/guias-e-tutoriais/webhook/seguranca-e-certificados>).

### 2.6 Webhook: authentication, retries, ports

- **Authentication: mutual TLS, both directions.** "A comunicação de acionamento do webhook é feita
  via mTLS, isto é, depende que tanto você quanto o BB utilizem certificados digitais." The
  receiver must configure its server to trust **only BB's certificate**; BB's webhook client
  certificate is valid for **1 year** and is published/rotated at
  `https://apoio.developers.bb.com.br/comunicados/troca-de-certificados`. The receiver's server
  certificate must be a valid **A1 server certificate** from a trusted CA, with CN equal to the
  hostname; the full chain must be sent. BB no longer requires the receiver to upload its
  certificate to the portal. Source:
  <https://apoio.developers.bb.com.br/guias-e-tutoriais/webhook/seguranca-e-certificados> (via
  reader proxy).
- **Source IP ranges published by BB:** production `170.66.0.0/16`; tests/sandbox
  `201.33.144.0/20` (same page). A receiver may use this as an additional allowlist; it is not a
  substitute for mTLS.
- **No header token, HMAC or signature is documented.** The BCB API Pix spec also says the callback
  is protected by mTLS and declares `security: []`
  (<https://github.com/bacen/pix-api/blob/master/openapi.yaml>, callback `listaPix`).
- **Retries:** respond `200` or `201` with a short acknowledgement. If no acknowledgement, the same
  event is sent **up to 3 times within 10 seconds**. A duplicate delivery is answered `409` when the
  webhook is sent more than once even though the endpoint is healthy. Source:
  <https://apoio.developers.bb.com.br/guias-e-tutoriais/webhook/cadastrando-evento>.
- **Ports:** default 443; also allowed: `3001`, `4431`, `8111`, `8443`, `8483`, `9093`, `44300`,
  `50900`, `59360` (same page).
- **Sandbox:** no mTLS is required for sandbox webhook delivery; the event is fired manually by the
  "Disparar Evento" button; the receiver must be reachable on the public internet
  (<https://apoio.developers.bb.com.br/guias-e-tutoriais/webhook/testes-via-sandbox>).

### 2.7 Callback payload and deviations

- The BCB API Pix v2 callback body is `POST {webhookUrl}/pix` with
  `{"pix":[{endToEndId, valor, horario, txid?, chave?, infoPagador?, devolucoes?}]}`; the callback
  is fired when one or more Pix associated with a `txid` are received and that Pix's key has a
  registered webhook, and again when a refund reaches `DEVOLVIDO` or `NAO_REALIZADO`
  (<https://github.com/bacen/pix-api/blob/master/openapi.yaml>, callback `listaPix` and
  `WebhookPixBody`). BB's API Pix page lists the webhook as "mensageria ativa sobre liquidações"
  (<https://www.bb.com.br/site/developers/api-pix/>).
- BB's own "Webhook Pix" guide says the triggering events are "o recebimento pelo Banco do Brasil
  de processamento de Pix" and "a devolução de um Pix, iniciada pelo usuário recebedor, após a sua
  conclusão com sucesso" (<https://apoio.developers.bb.com.br/guias-e-tutoriais/webhook/apis-com-webhook/api-pix>
  **[official-index]**; the page returned "Não foi possível carregar este conteúdo no momento" to
  every attempt from this host).
- **Documented BB deviations found:** none for the callback body. The deviations that are
  documented by third parties are API-response/transport quirks, not callback-envelope quirks:
  - The Pix charge response uses **`textoImagemQRcode`** where the BCB spec uses
    `pixCopiaECola`; kmee maps the alias
    (<https://github.com/kmee/brbank/blob/main/src/brbank/adapters/pix_bacen.py> **[third-party]**).
  - The app key is a **query parameter** (`gw-dev-app-key`), not a header (official credentials
    page above).
  - Gateway errors can arrive as a **list**; txid and refund id can be repeated without a
    documented error, so the adapter queries before creating
    (<https://github.com/vintemhq/vintem/blob/develop/docs/BB.md> **[third-party]**).
  - Intopays' summary (third-party): "The specification is: resources, fields and webhook format
    are defined by the central bank. App registration, certificate delivery, a few extra parameters
    (BB's app key, Inter's account header) and onboarding differ."
    (<https://intopays.com/en/blog/pix-api-by-bank>).
- Conclusion for DREX: accept the standard `{"pix":[...]}` envelope; do not expect a BB-specific
  envelope, but keep unknown fields in `raw`. The exact BB callback field set could not be verified
  from BB's own page (see Unverified).

### 2.8 Received-Pix list endpoint

- **`GET /pix` exists** (BCB API Pix "Consultar Pix recebidos", scope `pix.read`), with required
  `inicio` and `fim` (RFC 3339), optional `txid`, `txIdPresente`, `devolucaoPresente`,
  `finalidadeMED`, `cpf`, `cnpj`, `paginacao.paginaAtual` (0-based) and
  `paginacao.itensPorPagina` (1–1000, default 100); response `{"parametros":{...},"pix":[...]}`
  (<https://github.com/bacen/pix-api/blob/master/openapi.yaml>, path `/pix`).
- BB exposes it: the API Pix page lists "Consultas: permite pesquisas de transações por status,
  período, txid e/ou end2end" and a received-Pix query with filters by key and contestation
  (<https://www.bb.com.br/site/developers/api-pix/>;
  <https://apoio.developers.bb.com.br/apis/28?versaoApi=2>).
- **Maximum window and retention: not published** in the BB pages reachable here. The BCB spec sets
  no maximum window and says nothing about retention
  (<https://github.com/bacen/pix-api/blob/master/openapi.yaml>, `Inicio`/`Fim` descriptions). Treat
  both as unknown and poll an overlapping window.

## 3. Pix sent by the account holder

- **API: yes, but payment initiation, not account-level reporting.**
  - **API Pagamentos em Lote v1** is the batch payment API. It supports "Transferências via Pix
    para crédito em contas no BB e em outros bancos" (modality 45), up to **320 entries** per
    request, scheduling up to **180 days**, and "Consultas diversas sobre o status de um
    pagamento" (<https://www.bb.com.br/site/developers/api-pagamentos-em-lote/>;
    <https://apoio.developers.bb.com.br/apis/23?versaoApi=1>). Audience: **pessoa jurídica**;
    prerequisites: active PAG payment agreement (`convênio PAG`), A1 mutual certificate, Portal
    Developers registration. The PAG agreement is contracted at the relationship branch with
    negotiated tariffs, float and limits
    (<https://apoio.developers.bb.com.br/apis/23?versaoApi=1>).
  - **API PagBB** is another payment-automation API; BB's webhook list includes a "Webhook Pag BB"
    that notifies when a payment request reaches "efetivação ou não-efetivação"
    (<https://apoio.developers.bb.com.br/guias-e-tutoriais/webhook/apis-que-utilizam-webhook>).
    The API PagBB marketing page is linked from BB's developer home as
    `https://www.bb.com.br/site/developers/api-pag-bb/`, but that URL answered HTTP 403 to this
    host.
- **Carries `endToEndId`: unknown.** The Pagamentos em Lote fields observed in BB's homologation by
  the kmee project are `codigoIdentificadorPagamento`, `identificadorPagamento`,
  `identificadorTransferencia`, `codigoPagamento`, `indicadorAceite`/`indicadorMovimentoAceito`,
  `estadoPagamento`, and errors in `erros`/`errors`/`errorCodes`
  (<https://github.com/kmee/brbank/blob/main/docs/bb-duvidas.md> **[third-party]**). No
  `endToEndId` mapping is documented there. BB's public page does not name the field. Do not assume
  the Pix e2e is returned.
- **Can it list historical outgoing Pix?** Not at account level. The documented queries are for
  lots/requests you created (by request number and payment type), not an enumeration of every Pix
  sent from the account. kmee: "A consulta do lote é por tipo (`/lotes-boletos/{n}/solicitacao` e
  afins). A genérica `/{n}/solicitacao` responde 'Modalidade de pagamento inválida' para boleto, e
  `/requisicoes/{n}` responde 404" (<https://github.com/kmee/brbank/blob/main/docs/bb-duvidas.md>).
  The public page only promises "Consultas diversas sobre o status de um pagamento"
  (<https://www.bb.com.br/site/developers/api-pagamentos-em-lote/>). Mark as unknown/no account-wide
  history.
- **Webhook: yes.** BB's webhook catalogue includes "Webhook Pagamentos em Lote" and "Webhook Pag
  BB" (<https://apoio.developers.bb.com.br/guias-e-tutoriais/webhook/apis-que-utilizam-webhook>).
  The field set of those callbacks could not be retrieved (the two guide pages returned empty
  content). Treat the e2e field as unknown.

## 4. Statement (extrato) API

- **Offered: yes — API Extratos, now v2.** "A API de Extratos disponibiliza extratos de contas de
  titularidade do próprio contratante"; it returns debits/credits and partial balances, 24/7, for
  **pessoa jurídica** current accounts. Prerequisites: signed adhesion term, active Portal
  Developers registration, mTLS certificate. v1 is incompatible with the alphanumeric CNPJ and its
  planned deactivation date is **20/11/2026**; v2 is the supported version
  (<https://apoio.developers.bb.com.br/apis/80?versaoApi=2>; marketing page
  <https://www.bb.com.br/site/developers/api-extratos/>).
- **Endpoint and parameters** (from the kmee project, which states it read BB's official OpenAPI
  2.0.1; **[third-party]**):
  - Base: production `https://extratos.mtls.api.bb.com.br/v2`; homologation
    `https://extratos.mtls.api.hm.bb.com.br/v2` (mTLS required even in homologation).
  - `GET /conta-corrente/agencia/{agencia}/conta/{conta}?dataInicioSolicitacao=DDMMYYYY&dataFimSolicitacao=DDMMYYYY&numeroPaginaSolicitacao=N&quantidadeRegistroPaginaSolicitacao=120&gw-dev-app-key=...`
  - Agency and account go **without check digit and without leading zeros**; the date format is
    `DMMYYYY` in practice (the day is not zero-padded; kmee's `_data_bb` emits
    `f"{dia.day}{dia.month:02d}{dia.year}"`).
  - Maximum **31 days** per query; page size 50–120; pagination via `numeroPaginaProximo` (0 means
    last page); `404` means wrong account or no entries.
  - Source: <https://github.com/kmee/brbank/blob/main/src/brbank/adapters/bb_extrato.py> and
    <https://github.com/kmee/brbank/blob/main/docs/bb-duvidas.md>.
- **Field names** (same source, from BB OpenAPI 2.0.1):
  - Envelope: `listaLancamento[]`, `numeroPaginaProximo`.
  - Line: `dataLancamento`, `dataMovimento`, `codigoAgenciaOrigem`, `numeroLote`,
    `numeroDocumento`, `codigoHistorico`, `codigoSubHistorico`, `valorLancamento`,
    `indicadorSinalLancamento` (`C`/`D`), `textoDescricaoHistorico`,
    `textoDescricaoSubHistorico`, `textoInformacaoComplementar`,
    `textoIdentificadorUnicoTransacao`.
  - Counterparty: `numeroCadastroPessoaFisicaCadastroNacPessoasJuridicasContrapartida` (CPF/CNPJ),
    `codigoBancoContrapartida`, `codigoAgenciaContrapartida`, `numeroContaContrapartida`.
  - Balance rows: `codigoHistorico` `0` = previous/partial balance, `999` = final balance.
- **Does each Pix row carry the `endToEndId`?** **Unknown.** The only candidate is
  `textoIdentificadorUnicoTransacao`, which kmee says exists only from **D-1** and uses as
  `id_transacao`; Nekt says `unique_transaction_id` is "filled in by the bank from the next day on"
  (<https://docs.nekt.com/sources/banco-do-brasil>). Neither source says it equals the Pix
  `endToEndId`. BB's own announcement of Extratos v2 describes only "inclusão de identificador
  único dos lançamentos, evitando duplicidade nas integrações" — not an e2e id
  (<https://www.projetoacbr.com.br/forum/topic/92562-banco-do-brasil-disponibiliza-nova-api-extratos-v2/>,
  a third-party forum quoting BB). Treat as **not confirmed**; DREX must not key Pix entries on it
  without a receipt/webhook cross-check.
- **Counterparty name:** not present in the field list above; document, bank, branch and account are
  present. Mark `carries_counterparty: yes` for document/bank/account, with name unknown.
- **History depth:** maximum 31 days per request; how far back BB retains/returns data is not
  published (see Unverified). Who may use it: **pessoa jurídica** only.

## 5. Receipts

Existing repository research already covers BB's two layouts in
`docs/research/receipt-layouts.md` §2.4 (SISBB and App). This section verifies and extends it; it
does not copy the samples.

- **Internet banking / SISBB:** the printed "Comprovante Pix" is a PDF with a **text layer**. A
  fresh public sample (2026-08-07) shows the exact labels:
  - `SISBB - SISTEMA DE INFORMACOES BANCO DO BRASIL`, `Comprovante Pix`
  - `ID:` followed by the 32-character id, e.g. `E00000000202608041221xxxxxxxxxxx`
  - `CNPJ DO PAGADOR:`, `VALOR:`, `TARIFA:`, `DATA:`
  - `PAGO PARA:`, `CPF:`, `CHAVE PIX:`, `INSTITUICAO: 60701190 ITAÚ UNIBANCO S.A.`,
    `AGENCIA:`, `CONTA:`, `TIPO DE CONTA:`
  - `Notificacao enviada em:` (a notification timestamp, not an e-mail body)
  - `DOCUMENTO:`, `AUTENTICACAO SISBB: 0.0F1.AA0.0F0.DFC.000`
  Source: third-party upload (URL withheld) (public
  procurement attachment; text extracted with `pdftotext -layout`).
- **App "Comprovante BB":** the repository's prior research records the labels `Comprovante BB`,
  `Pix Enviado`, `ID` (often without a colon, value on its own line), `Autenticação SISBB`, and
  `Notificação enviada em`; OCR can drop the `ID` label, leaving an isolated `E…` line
  (`docs/research/receipt-layouts.md` §2.4.2). I did not independently obtain a BB-generated app
  PDF; the public sample I extracted from the same PDF is an Itaú app receipt, not BB's.
- **E2E label:** `ID:` in SISBB; `ID` in the app. This is the label DREX's receipt parser must
  recognize. The value is BB's `E00000000…` prefix (BB ISPB `00000000`).
- **Sharing:** SISBB prints/shares a PDF with text; the app shares a receipt (PDF/image per the
  prior research; image-only sharing is not confirmed for BB). The PDF text layer is enough for
  DREX's `text/plain` or PDF extraction path.
- **Official authenticity check:** BB publishes a **"Validador de Comprovantes BB"** at
  <https://comprovantes.apps.bb.com.br/>. It validates Boletos, Convênios, **Pix**, TED and BB
  transfers using: receipt type, payer agency, payer current account, posting date and the
  **SISBB authentication number**. It does **not** ask for the `endToEndId`. This is a useful
  independent confirmation that the SISBB authentication is the receipt's authenticity anchor, not
  the e2e id.
- **E-mail receipts:** **unknown.** The SISBB receipt says "Notificacao enviada em", which proves a
  notification is sent, but no e-mail body or e-mail receipt was obtained. Do not claim BB e-mails
  the receipt.

## 6. Open Finance

- **BB is an active data holder / transmitter for accounts.** The Open Finance Brasil directory
  entry for BB has `Status: Active`, an active authorisation server
  (`https://oauth.bb.com.br/oauth/of/bancodobrasil`), and active API families including:
  - `accounts` v2.5.1, with endpoints under
    `https://customerdata-mtls.of.bb.com.br/bancodobrasil/open-banking/accounts/v2/accounts`,
    `.../accounts/{accountId}`, `.../balances`, `.../transactions`,
    `.../transactions-current`, `.../overdraft-limits`.
  - `customers-personal`, `customers-business`, `credit-cards-accounts`, `consents`, `payments-pix`,
    `payments-pix-recurring-payments`, `payments-pix-recurring-payments-automatic`, and others.
  Source: <https://data.directory.openbankingbrasil.org.br/participants> (JSON entry with
  `RegistrationId: "00000000"`).
- **Accounts API does not expose the Pix `endToEndId`.** The repository's
  `docs/research/open-finance-accounts-api.md` §4.2 documents that no published Accounts API
  version has an `endToEndId`; the only transaction identifier is `transactionId`, which the
  account-holding institution defines and which is not required to equal the Pix e2e. BB's
  directory entry confirms it exposes the standard Accounts API, so the same limitation applies.
- **Aggregators with developer APIs that list BB as supported:**
  - **Pluggy** — coverage table row "Banco do Brasil | Personal, Business" with Accounts,
    Transactions, Credit Cards, Investments and Investment Transactions all available
    (<https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage>). Pluggy also publishes BB
    PJ connection tutorials (<https://docs.pluggy.ai/en/docs/developer-tools/tutorials/bb-pj>).
  - **Belvo** — "Banco do Brasil PJ: ... dados de: contas, proprietários e transações de todas as
    contas correntes" (<https://belvo.com/pt-br/blog/cobertura-bancos-pj-brasil/>). Belvo lists BB
    for the PJ segment.
  - **Klavi** — "Participant Institutions" table: institution code `001`, name
    `Banco do Brasil`, business type `BOTH`
    (<https://docs.klavi.ai/connect/participant-institutions>).
  - **Openi** — BB page says "Banco do Brasil tem contas PJ e PF entre as instituições disponíveis
    para conexão. Saldos e extratos chegam com o consentimento do titular"; the institution list is
    dated 06/11/2026 (<https://openi.com.br/integracoes/banco-do-brasil>).
  - **Celcoin** — not confirmed. Its Open Finance docs describe the standard participant-directory
    APIs but do not name BB in the pages reachable here
    (<https://developers.celcoin.com.br/reference/participantes-pix> is a Pix participant list,
    not an Open Finance coverage list). Mark unknown, not "no".

## 7. Cost and friction

- **Portal access: free.** BB's developer homepage: "Grátis — Você não paga nada para acessar a
  nossa Plataforma" (<https://www.bb.com.br/site/developers/>; text extracted from the page).
- **API Pix:** no API fee is published. The prerequisites are a PJ account, a Pix key, a signed
  adhesion term and an A1 ICP-Brasil certificate. Contracting can be:
  - **digital**, through BB Digital PJ, when the selected APIs are eligible; the term is signed by
    a registered legal representative under "Pendências Administrativas → Confirmação do Termo de
    Adesão à Utilização de API";
  - **manual**, when the API requires BB intervention; the request starts in Portal Developers and
    is completed by the relationship manager.
  Source: <https://apoio.developers.bb.com.br/guias-e-tutoriais/gestao-da-aplicacao/formas-de-contratacao>
  (via reader proxy).
- **Pagamentos em Lote:** the PAG agreement is contracted at the relationship branch; tariffs,
  float, release limits and per-payment limits are negotiated there
  (<https://apoio.developers.bb.com.br/apis/23?versaoApi=1>). This is a real commercial gate, not
  a self-service signup.
- **Certificate:** an ICP-Brasil A1 e-CNPJ (or e-CPF where applicable) is an external cost; BB does
  not issue it. Validation in the portal can take up to 30 minutes (kmee).
- **Sandbox:** free and available; the OAuth homologation environment is rate-limited to 10 token
  calls per 10 minutes (official client-credentials page). The Pix homologation host
  `api.hm.bb.com.br/pix/v2` does not require mTLS, but `api-pix.hm.bb.com.br` does (kmee). The
  sandbox webhook is fired manually, not by real settlements (official sandbox page; kmee).
- **Time to production:** not published. Anecdotally, certificate validation is up to 30 minutes;
  term signature and manual contracting add unknown time. Mark unknown.
- **Aggregator cost (for the personal path):** Pluggy's own docs state Pro at **R$ 2.500/month**
  with a 14-day trial and Enterprise on request (<https://pluggy.ai/llms.txt>); Openi, Belvo and
  Klavi are quote-based. These are aggregator prices, not BB prices.

## 8. What DREX would need

### 8.1 Best available path today

- **Personal account (PF):** BB offers **no API Pix** to individuals. The practical path is
  **Open Finance via an aggregator that covers PF** (Pluggy, Openi or Klavi) to obtain statement
  rows, balances and counterparty data, plus **shared BB receipts** to obtain the `endToEndId`.
  Belvo lists BB for PJ only, so it is not a PF option. The Accounts API does not carry the e2e, so
  a pure Open Finance feed cannot key DREX entries by `endToEndId`; the receipt (SISBB `ID:` / app
  `ID`) is the e2e source. This is a two-connector path, not a single API.
- **Company account (PJ):** the best path is BB's own APIs:
  1. **API Pix v2** for received Pix: `PUT /webhook/{chave}` (or Portal Developers event) plus a
     `GET /pix` poller as backstop, with mTLS and `gw-dev-app-key`.
  2. **API Extratos v2** for statement rows and counterparty document/bank, in 31-day windows.
  3. **API Pagamentos em Lote** (modality 45) for outgoing Pix status, accepting that the e2e is
     not confirmed.
  4. **Receipts** (SISBB PDF) as the fallback/confirmation source for the e2e.

### 8.2 Concrete DREX work items

1. **Webhook adapter/profile for BB.** Accept the standard `{"pix":[...]}` body; map
   `endToEndId`→`e2e_id`, `valor`→`amount_cents`, `horario`→`occurred_at`, `txid`→`txid`,
   `infoPagador`→`description`; each `devolucoes[]` with `status=DEVOLVIDO` becomes a separate
   `kind: refund` item keyed by `rtrId` (same mapping as the BCB adapter). Keep unknown fields in
   `raw`. Source for shape: BCB `WebhookPixBody`.
2. **mTLS reverse proxy for BB webhooks.** Trust BB's webhook client certificate (PKI BB from
   04/11/2026; 1-year rotation at BB's certificate page — kmee homologation notes); serve an A1
   server certificate whose CN equals the public hostname; optionally allowlist `170.66.0.0/16`.
   No header token/HMAC exists.
3. **Webhook registration.** Implement `PUT /webhook/{chave}` with `webhook.write` and
   `gw-dev-app-key`; document the alternative Portal Developers event registration (only after the
   application is in Produção). Handle `409` on duplicate delivery and `200/201` acknowledgement.
4. **`GET /pix` poller.** Use `inicio`/`fim` (RFC 3339), `paginacao.paginaAtual`/`itensPorPagina`,
   `pix.read`; overlap windows because BB publishes no retention; map the same fields as the
   webhook; skip `EM_PROCESSAMENTO` refunds.
5. **Extratos v2 puller.** `GET https://extratos.mtls.api.bb.com.br/v2/conta-corrente/agencia/{ag}/conta/{cc}`
   with `dataInicioSolicitacao`/`dataFimSolicitacao` in `DMMYYYY` (day not zero-padded), max 31
   days, `numeroPaginaSolicitacao`, `quantidadeRegistroPaginaSolicitacao=120`, `gw-dev-app-key`;
   map `listaLancamento[]` fields; treat `textoIdentificadorUnicoTransacao` as a **bank transaction
   id, not an e2e id**; map counterparty document/bank/branch/account; skip/record
   `codigoHistorico` 0/999 balance rows.
6. **Sent-Pix status poller.** For Pagamentos em Lote, store the BB payment id
   (`codigoIdentificadorPagamento` / `identificadorPagamento` / `identificadorTransferencia` /
   `codigoPagamento`) and poll the lot/request status; do not expect an e2e. If the e2e is required,
   the receipt is the current fallback.
7. **Receipt parser.** Add BB labels: `ID:` (SISBB) and `ID` (app) with `E[0-9A-Z]{31}`; accept an
   isolated 32-character `E…` line as fallback; do not confuse `DOCUMENTO:` or
   `AUTENTICACAO SISBB:` with the e2e; extract `INSTITUICAO` + ISPB and `PAGO PARA` for
   counterparty. The official validator uses agency/account/date/SISBB authentication, so the
   authentication number is a separate field, not the e2e.
8. **Open Finance ingest for PF.** Use an aggregator's Accounts API; map `transactionId` to a
   non-e2e bank id, `creditDebitType` to direction, `transactionDateTime` to `occurred_at`; link to
   receipts by amount/date/counterparty when no e2e exists. Do not pretend `transactionId` is an
   e2e.
9. **OAuth/token client.** `POST https://oauth.bb.com.br/oauth/token`, Basic auth, scope per API,
   cache until `expires_in`; add `gw-dev-app-key` to every business URL; support A1 certificate
   loading (PFX/PEM) and rotation.
10. **Fixtures/tests.** Add a text-layer SISBB PDF fixture (labels above) and an app-receipt OCR
    fixture; assert the parser finds `ID:`/`ID`, ignores `DOCUMENTO`/`AUTENTICACAO SISBB`, and
    handles the `E00000000…` prefix.

## Unverified

1. **BB's exact callback body.** The official "Webhook Pix" page
   (`https://apoio.developers.bb.com.br/guias-e-tutoriais/webhook/apis-com-webhook/api-pix`)
   returned "Não foi possível carregar este conteúdo no momento" on every attempt. The standard BCB
   `{"pix":[...]}` envelope is expected, but BB-specific extra/renamed fields are not confirmed.
2. **`GET /pix` maximum window and retention at BB.** BB's pages do not publish either; the BCB
   spec sets no maximum. Poll with overlap and do not assume history depth.
3. **Whether `textoIdentificadorUnicoTransacao` is the Pix `endToEndId`.** kmee says it exists from
   D-1 and uses it as `id_transacao`; Nekt says it is filled from the next day; BB's own v2
   announcement calls it only a "identificador único dos lançamentos". Not confirmed as e2e.
4. **Whether Pagamentos em Lote / PagBB returns an `endToEndId`** for Pix transfers, and the field
   name if it does. The public page and kmee's field list do not show it.
5. **Exact API Pix endpoint paths and scope spelling in BB's own OpenAPI.** The official OpenAPI
   host requires an app key; the official docs page's endpoint/scope tabs did not render. Paths
   above come from the BCB standard plus third-party hosts.
6. **Production app-key parameter name.** Official credentials page says `gw-dev-app-key`; DBSeller
   and Vintem report `gw-app-key` in production for some BB API families. Confirm per API.
7. **MEI eligibility for API Pix.** BB says "pessoa jurídica"; MEI is a CNPJ but no explicit MEI
   statement was found.
8. **Whether BB e-mails Pix receipts.** The SISBB receipt has "Notificacao enviada em", but no
   e-mail body was obtained.
9. **BB app receipt PDF text layer.** The repository's prior research says the app PDF has a text
   layer; the sample independently extracted here is an Itaú app receipt, not BB's. Only SISBB's
   text layer was independently verified.
10. **Counterparty name in Extratos v2.** The OpenAPI 2.0.1 fields read by kmee include document,
    bank, branch and account, but no name. A name field may exist under another name; not confirmed.
11. **Celcoin lists BB.** No BB-specific Celcoin coverage page was found; its docs describe the
    standard Open Finance directory APIs but do not name BB.
12. **Time to production.** No published SLA; certificate validation is up to 30 minutes
    (third-party), term signature and manual contracting add unknown time.
13. **BB's official OpenAPI files** (`api.externo.bb.com.br/docs/v1/openapi/{id}/{version}`) could
    not be downloaded: `403` without an app key, `403` with the public sandbox key.
14. **Whether the OAuth token endpoint `https://oauth.bb.com.br/oauth/token` itself requires the
    client certificate** in production, in addition to the API host. BB's pages do not state it;
    the kmee notes exercise mTLS at the API host.
15. **Whether BB exposes an account-wide list of sent Pix.** The documented Pagamentos em Lote
    queries are by lot/request number and payment type; no endpoint that enumerates every Pix sent
    from the account was found.

## Claim-to-source map (for the JSON)

| JSON claim | Value | Source |
|---|---|---|
| `ispb` | `00000000` | <https://data.directory.openbankingbrasil.org.br/participants>; `server/data/participants.json` |
| `segments.personal` | true | <https://www.bb.com.br/site/pra-voce/>; BB directory `customers-personal` |
| `segments.company` | true | <https://www.bb.com.br/site/developers/api-pix/>; <https://apoio.developers.bb.com.br/apis/80?versaoApi=2>; BB directory `customers-business` |
| `api_pix.offered` | yes | <https://www.bb.com.br/site/developers/api-pix/> |
| `api_pix.who` | company | <https://www.bb.com.br/site/developers/api-pix/> ("Ser cliente BB pessoa jurídica") |
| `api_pix.webhook` | yes | <https://www.bb.com.br/site/developers/api-pix/> ("Gerenciamento de webhook"); <https://apoio.developers.bb.com.br/guias-e-tutoriais/webhook/apis-que-utilizam-webhook> |
| `api_pix.webhook_auth` | mtls | <https://apoio.developers.bb.com.br/guias-e-tutoriais/webhook/seguranca-e-certificados> |
| `api_pix.received_list` | yes | <https://www.bb.com.br/site/developers/api-pix/> ("Consultas ... por status, período, txid e/ou end2end"); BCB `GET /pix` |
| `api_pix.sandbox` | yes | <https://www.bb.com.br/site/developers/> ("Temos um ambiente exclusivo para testar nossas APIs") |
| `sent_pix.api` | yes | <https://www.bb.com.br/site/developers/api-pagamentos-em-lote/> (modalidade 45 Pix) |
| `sent_pix.webhook` | yes | <https://apoio.developers.bb.com.br/guias-e-tutoriais/webhook/apis-que-utilizam-webhook> ("Webhook Pagamentos em Lote", "Webhook Pag BB") |
| `sent_pix.who` | company | <https://apoio.developers.bb.com.br/apis/23?versaoApi=1> ("clientes pessoas jurídicas") |
| `statement_api.offered` | yes | <https://apoio.developers.bb.com.br/apis/80?versaoApi=2> |
| `statement_api.carries_counterparty` | yes | <https://github.com/kmee/brbank/blob/main/src/brbank/adapters/bb_extrato.py> (document/bank/branch/account fields) |
| `statement_api.who` | company | <https://www.bb.com.br/site/developers/api-extratos/> ("API exclusiva para pessoas jurídicas") |
| `receipt.share_formats` | pdf_text | third-party upload (URL withheld) (text layer verified with pdftotext) |
| `receipt.e2e_label` | `ID:` | same PDF (`ID: E00000000202608041221xxxxxxxxxxx`); `docs/research/receipt-layouts.md` §2.4 |
| `receipt.sample_published` | yes | same public PDF; <https://comprovantes.apps.bb.com.br/> |
| `open_finance.data_transmitter` | yes | <https://data.directory.openbankingbrasil.org.br/participants> (BB `accounts` v2.5.1 active) |
| `open_finance.aggregators` | Pluggy, Belvo, Klavi, Openi | <https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage>; <https://belvo.com/pt-br/blog/cobertura-bancos-pj-brasil/>; <https://docs.klavi.ai/connect/participant-institutions>; <https://openi.com.br/integracoes/banco-do-brasil> |
