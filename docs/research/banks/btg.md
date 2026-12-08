# BTG Pactual / BTG Empresas / Banco Pan — Pix, extrato e Open Finance

Data da coleta: 2026-12-07. Escopo: BTG Pactual (PF e PJ), BTG Pactual Empresas e Banco Pan.
Método: leitura do portal público `developers.empresas.btgpactual.com`, do portal legado
`developer.btgpactual.com` (login-gated), do portal do Banco Pan, do Diretório/ranking do Open
Finance Brasil, das listas públicas de Pluggy/Belvo/Klavi/Openi, e de um SDK não oficial do
produto merchant. O repositório DREX foi lido apenas; nada foi alterado.

> **Resumo em cinco linhas**
> 1. O BTG tem **dois portais e quatro superfícies de API Pix**: o portal **BTG Pactual Empresas** (PJ, público,
>    API própria de Pix Cobrança/Pagamentos/Extrato, OAuth2 Bearer, webhooks `{webhookId,event,data}`),
>    o portal legado **BTG Pactual Payments** (merchant/PSP, docs atrás de login, API com cara de
>    BCB API Pix: `/pm/pix-api/v2.x/cob`, `/pix`, `/loc`) e o produto **Pix Participante Indireto**
>    para PSPs.
> 2. Só **PJ/CNPJ** tem API pública. Não há API pública para conta PF; o caminho PF é Open Finance
>    (Pluggy/Belvo/Klavi/Openi) + comprovante do app.
> 3. No Empresas, o **extrato** carrega `endToEndId` por movimento e os webhooks de conta
>    (`transactions.credit`/`transactions.debit`) carregam `payload.endToEndId` **e** `relatedParty`
>    (nome, CPF/CNPJ, `bankCode` COMPE) — é a melhor fonte para o DREX.
> 4. O webhook `instant-collection.paid` do Pix Cobrança **não** traz `endToEndId`; é preciso
>    reler `GET .../instant-collections` (`paymentInfo.endToEndId`).
> 5. Produção exige **Plano Avançado** (R$ 200/mês) e verificação de aplicativo de até **7 dias
>    úteis**; sandbox é gratuito, mockado e sem webhooks.

---

## 1. Identidade

| Entidade | ISPB | CNPJ / observação | Segmentos | Papel |
| --- | --- | --- | --- | --- |
| **BANCO BTG PACTUAL S.A.** | **30306294** | CNPJ raiz 30.306.294; o rodapé do portal Empresas mostra a filial **30.306.294/0002-26** | PF e PJ | banco; marca **BTG Pactual Empresas** para PJ |
| **BANCO PAN** | **59285411** | CNPJ **59.285.411/0001-13** (rodapé do site) | PF (conta digital); PJ não localizado | banco separado, agrupado ao BTG apenas no escopo deste estudo |
| PAN FINAN | 02682287 | entidade relacionada ao Pan; não é o banco de conta corrente | — | papel exato não confirmado; não tratar como banco depositário |

Fontes: `server/data/participants.json` (nomes oficiais e ISPBs, derivado da lista do BCB) e a
lista oficial de participantes do Pix em <https://www.bcb.gov.br/estabilidadefinanceira/participantes>.
O CNPJ do rodapé do portal Empresas aparece em qualquer página, por exemplo
<https://developers.empresas.btgpactual.com/docs/intro>; o CNPJ do Pan aparece em
<https://www.bancopan.com.br/produtos/open-finance/>.

- **BTG Pactual PF**: existe conta digital PF (“Conta Digital Gratuita e Completa”) em
  <https://banking.btgpactual.com/>; o help center chama o app de “App Banking” e descreve
  extrato/comprovantes em <https://banking.btgpactual.com/ajuda/contacorrente/pagamentosetransferencias>.
- **BTG Pactual PJ**: a marca **BTG Pactual Empresas** oferece conta PJ sem tarifa de manutenção,
  Pix ilimitado e API; ver <https://empresas.btgpactual.com/conta-pj>.
- **Banco Pan**: o site institucional vende “Conta Digital PAN” com Pix, cartão, investimentos e
  cashback (<https://www.bancopan.com.br/>); o menu público não tem seção “Para empresas”, e
  `https://www.bancopan.com.br/empresas/` e `.../conta-pj/` retornam **404** (observado em
  2026-12-07). O portal de desenvolvedores do Pan lista **apenas APIs de crédito** (consignado,
  financiamento de veículos, empréstimo com garantia de veículo):
  <https://developers.bancopan.com.br/>.
- **MEI**: o portal Empresas exige `companyId` = CNPJ e fala em “conta PJ”; não há menção
  explícita a MEI nas páginas consultadas. Ver “Unverified”.

---

## 2. API Pix do Banco Central (lado recebedor)

### 2.1 Quatro superfícies Pix diferentes

| Superfície | Quem contrata | Forma dos endpoints | Autenticação | Estado da documentação |
| --- | --- | --- | --- | --- |
| **BTG Empresas — Pix Cobrança (cash-in)** | conta PJ / CNPJ | `/v1/companies/{companyId}/pix-cash-in/instant-collections`, `/locations` | OAuth2 **Authorization Code** via BTG Id; Bearer | pública e completa |
| **BTG Empresas — Conta (transações)** | conta PJ / CNPJ | `/{companyId}/banking/accounts/...`; webhooks `transactions.credit/debit` | OAuth2 Authorization Code; Bearer | pública e completa |
| **BTG Payments / PIX Merchant Client (legado)** | merchant / parceiro comercial | `/pm/pix-api/v2.x/cob/`, `/cobv/`, `/loc/`, `/pix/` (forma BCB) | OAuth2 `client_credentials` em `/cm/authentication/token/` | **login-gated**; endpoints confirmados por SDK não oficial e por sondagem 403 |
| **Pix Participante Indireto (legado)** | PSP / instituição | `/pi/pix/...` (visto no bundle do portal) | credenciais fornecidas pelo BTG; mTLS no webhook (doc. de terceiro) | login-gated |

O portal legado anuncia “PIX Merchant Client — Send and receive Pix transactions as a BTG Pactual
merchant client through API” e “Pix Indirect Participant — Use BTG Pactual as an intermediary to
operate Pix along Brazilian Central Bank” em <https://developer.btgpactual.com/>. A documentação
do portal legado hoje abre a tela **“Documentation Access Restricted”** em
<https://developer.btgpactual.com/dochub> (renderizado em navegador em 2026-12-07).

### 2.2 BTG Empresas — Pix Cobrança (a API pública para conta PJ)

**Quem pode usar.** Conta PJ no BTG Pactual Empresas; o `companyId` é o CNPJ da empresa. A página
do produto diz “Contas correntes e de pagamento podem receber Pix” e lista os casos de uso de
cobrança/QR dinâmico (<https://developers.empresas.btgpactual.com/docs/starting-doc/Produtos%20de%20API/Conta%20PJ/Cobran%C3%A7as/pix-cobranca>).
A ficha técnica exige `openid` e um dos escopos:

| Escopo | Efeito |
| --- | --- |
| `empresas.btgpactual.com/pix-cash-in` | criar/consultar Pix Cobrança e receber webhooks |
| `empresas.btgpactual.com/pix-cash-in.readonly` | consultar Pix Cobrança e receber webhooks |

Fonte: <https://developers.empresas.btgpactual.com/docs/tecspecs/Banking%20-%20PixCashin-spec>.
O fluxo é **Authorization Code** (não é client credentials) e o token dura 24 h; refresh dura
10 dias e é renovável (<https://developers.empresas.btgpactual.com/docs/starting-doc/Integrando/Fluxo%20de%20autoriza%C3%A7%C3%A3o/BTG%20Id>).

**Endpoints e campos.**

- `POST /v1/companies/{companyId}/pix-cash-in/instant-collections` cria a cobrança. Corpo:
  `pixKey`, `locationId?`, `expiresIn` (default 86400), `amount.original`,
  `amount.allowCustomerChangeValue`, `displayText`, `payer.{name,taxId}`, `tags`. Resposta:
  `id`, `txId`, `taxId`, `status` (`ACTIVE`/`PAID`), `pixKey`, `displayText`, `amount.value`,
  `emv`, `location.{id,type,path,url,integrationUrl}`.
  <https://developers.empresas.btgpactual.com/docs/api-specs-target/Banking%20-%20PixCashin/create-instant-collection>
- `GET /v1/companies/{companyId}/pix-cash-in/instant-collections` lista as cobranças, **sem
  paginação**, por data de criação decrescente; filtros `locationId`, `initialDate`, `finalDate`,
  `onlyActive`; “qualquer outro parâmetro filtra pelas tags”. A resposta traz
  `data[].paymentInfo.{endToEndId,paymentDate,paidAmount}` e `data[].status`.
  <https://developers.empresas.btgpactual.com/docs/api-specs-target/Banking%20-%20PixCashin/get-instant-collections>
- `POST/GET/DELETE /v1/companies/{companyId}/pix-cash-in/locations` criam, listam e desvinculam
  QR Codes.

Há uma **coleção Postman pública oficial** com Authorization Code flow, Pagamentos, Pix Cobrança,
Locations, Instant collections e Saldo/Extrato:
<https://developers.empresas.btgpactual.com/docs/starting-doc/Integrando/Recursos/postman-collections>
(collection: <https://www.postman.com/interstellar-flare-793012/workspace/public-btg-empresas/collection/28222185-f852de9b-a3f5-4d7b-954a-4bd8cc03f342>).
Isso corrobora a superfície do Empresas sem substituir a doc.

**Webhook do Pix Cobrança.** O evento é `instant-collection.paid` (e
`instant-collection.unlinked`). O payload documentado de `data` é:

```json
{"id":"488f99ff-...","txId":"f35eb3fa...","status":"PAID","pixKey":"b1e00008-...",
 "displayText":"Fatura 000000008",
 "amount":{"value":720,"allowCustomerChangeValue":false},
 "location":{"id":"9c14c560-...","type":"cob","path":"...png","url":"...png"},
 "paidAt":"2023-05-04T14:41:06.0530057Z","paidAmount":720,
 "payee":{"taxId":"00000000000001","currency":"BRL","branchCode":"00","number":"000000006"},
 "paidBy":{"taxId":"000000000000002","name":"JUBIABA LTDA","currency":"BRL","branchCode":"50000","number":"10000"}}
```

**Não há `endToEndId` nesse payload.** O E2E só aparece em
`GET .../instant-collections` → `data[].paymentInfo.endToEndId`. Fonte:
<https://developers.empresas.btgpactual.com/docs/tecspecs/Banking%20-%20PixCashin-spec>.

**Atenção ao nome do evento**: a ficha do Pix Cobrança usa `instant-collection.paid` (singular),
mas a página de Pix Automático usa `instant-collections.paid` (plural) ao descrever o pagamento
imediato (<https://developers.empresas.btgpactual.com/docs/pix-autom%C3%A1tico>); validar o nome
exato na assinatura do webhook.

### 2.3 Webhooks de conta: a melhor fonte de E2E + contraparte

A ficha técnica da API de Conta documenta os eventos `transactions.credit`, `transactions.debit` e
`balance.avaliable` (grafia do original). O payload de `data` para um Pix recebido é:

```json
{"accountId":"25257331000132-208-50-003633854","date":"2023-04-10T13:47:16.146Z",
 "creditDebitIndicator":"CREDIT","amount":65,"currency":"BRL","transactionId":"10000000000",
 "type":"Pix","reason":"",
 "relatedParty":{"taxId":"03000000000","bankCode":"000","name":"PEDRO ALVARES CABRAL",
                 "currency":"BRL","branchCode":"1000","number":"00000000000000000"},
 "payload":{"txId":"PIXyz2K7jSRdnDXu9OM09CDdJ","endToEndId":"E00360305202304101345201fa2cd0f3"},
 "description":"Pix recebido de PEDRO ALVARES CABRAL PIXyz2K7jSRdnDXu9OM09CDdJ"}
```

Há variantes `transactions.debit(ag. 50)` e `transactions.credit(ag. 1)`; a de ag. 1 não traz
`payload` nem `relatedParty` (só `taxId`, `accountId`, `amount`, `transactionId`, `description`,
`personType`, `febrabanCode`). Fonte:
<https://developers.empresas.btgpactual.com/docs/tecspecs/Banking%20-%20Accounts-spec>.

Para Pix **recebidos**, esse é o ponto público do BTG Empresas em que o Pix chega com **E2E +
nome + CPF/CNPJ + banco** no mesmo objeto (para enviados, `payments.confirmed` também combina
E2E + contraparte). A pegadinha: `amount` aparece como inteiro (`65`) em um exemplo e como
decimal (`768.84`) em outro; a unidade não está documentada — validar contra o sandbox/produção.

### 2.4 Portal legado: PIX Merchant Client (forma BCB API Pix)

O portal legado está atrás de login, mas o SDK não oficial
<https://github.com/btg-unofficial-merchant-sdk/pix-api> (C#, baseado no `dochub`) reproduz o
contrato que ele implementa:

- Base produção `https://api.developer.btgpactual.com/`; homologação
  `https://api-h.developer.btgpactual.com/`.
- Token: `POST /cm/authentication/token/` com `client_id`, `client_secret`,
  `grant_type=client_credentials`.
- Coleções: `/pm/pix-api/v2.x/cob/` (cobrança imediata), `/cobv/` (com vencimento), `/loc/`
  (locations), `/pix/` (Pix recebidos).
- `GET /pm/pix-api/v2.x/pix?inicio=...&fim=...&txId=...&cpf=...&cnpj=...&devolucaoPresente=...&txIdPresente=...&paginacao.paginaAtual=...&paginacao.itensPorPagina=...`
  retorna `{parametros, pix:[{endToEndId, txid, valor, horario, infoPagador, devolucoes}]}`.
- `GET /pm/pix-api/v2.x/pix/{endToEndId}` retorna um `Pix` com `chave`, `endToEndId`, `txid`,
  `valor`, `horario`, `infoPagador`, `devolucoes`, `componentesValor`.
- `GET /pm/pix-api/v2.x/cob/{txid}` e `GET /pm/pix-api/v2.x/loc/{id}` seguem o modelo BCB.
- Limite de página do SDK: 200.

Sondagem sem credencial em 2026-12-07: `GET /pm/pix-api/v2.x/pix`, `/cob/` e `/webhook/` em
`api.developer.btgpactual.com` retornam **403** com `{"errorCode":"PAE001","message":"Unauthorized"}`;
um caminho inexistente (`/pm/pix-api/v2.x/nonexistent-xyz`) retorna **403** com
`{"message":"Missing Authentication Token"}`. Ou seja: as rotas parecem existir, mas exigem credencial.
Isso **não** é documentação oficial do payload; a forma exata (incluindo o envelope de webhook)
está atrás do login.

**Conclusão prática:** para um cliente merchant/PSP, o BTG oferece uma API com cara de BCB
(`pix[]`, `endToEndId`, `devolucoes`, `GET /pix`). Para uma conta PJ comum, a API pública é a do
BTG Empresas, com envelopes próprios.

### 2.5 Autenticação de webhook, retry e sandbox (BTG Empresas)

- **Endpoint**: HTTPS, porta padrão, sem portas customizadas.
- **Envelope**: `{"webhookId": "...", "event": "transactions.debit", "data": {...}}`.
- **Autenticação**: o exemplo oficial manda `Authorization: Bearer <webhook secret>`; o comentário
  diz “O header authorization é preenchido com seu webhook secret”. **Não há HMAC nem mTLS
  documentados** para esse produto; também não há allowlist de IP documentada.
  <https://developers.empresas.btgpactual.com/docs/starting-doc/Integrando/Webhooks/utilize-webhooks-para-receber-atualiza%C3%A7%C3%B5es-sobre-produtos-conectados>
- **Correlação**: header `x-correlation-id`, repetido igual em cada retentativa.
- **Timeout**: 10 s para responder.
- **Retry**: em 4XX/5XX, mais **3** tentativas dentro de **10 minutos**; depois o envio fica no
  painel de webhooks para reprocessamento manual (unitário ou em lote).
  <https://developers.empresas.btgpactual.com/docs/starting-doc/Recursos%20para%20Desenvolvedores/Webhooks/reprocessamento-de-envios-com-falha>
- **Cadastro**: `POST /{companyId}/apps/{appId}/webhooks` com `appId`, `endpoint`, `description`,
  `events[]`, `messageFilter`, `tags`, `idAlias`, `secret`; a resposta devolve `webhookId`,
  `key`, `secret`. Escopo `brn:btg:empresas:apps:webhooks` via **Client Credentials**.
  <https://developers.empresas.btgpactual.com/docs/api-specs-target/Webhooks/criar-um-webhook>
  e <https://developers.empresas.btgpactual.com/docs/tecspecs/Webhook%20-%20tec>.
- **Sandbox**: `https://api.sandbox.empresas.btgpactual.com`; respostas estáticas/mockadas;
  `companyId` fixo **30306294000145**; **webhooks não disponíveis no sandbox**; header
  `x-response: success` nos exemplos. <https://developers.empresas.btgpactual.com/docs/starting-doc/Integrando/Ambientes/Sandbox>
  e <https://developers.empresas.btgpactual.com/docs/starting-doc/Integrando/Webhooks/utilize-webhooks-para-receber-atualiza%C3%A7%C3%B5es-sobre-produtos-conectados>.

Para o portal legado (merchant), o bundle público do portal mostra um formulário de assinatura de
webhook com o campo **“Secret Key Hash Signature (HMAC SHA256 Hash)”** e um toggle **`isMtls`**
(<https://developer.btgpactual.com/static/js/main.e917da00.chunk.js>). O nome exato do header
HMAC e a CA do mTLS não estão públicos. O produto **Pix Participante Indireto** (para PSPs) é
descrito por documentação de terceiro (Lerian) como webhook com mTLS validado contra um
certificado público fornecido pelo BTG (`BTG_CERTIFICATE_URL`, header `X-Client-Cert`):
<https://docs.lerian.studio/pt/interfaces/pix-btg/indirect-pix-integration.md>.

### 2.6 Desvios documentados do callback padrão BCB

O callback padrão do BCB é `{"pix":[{endToEndId, valor, horario, txid?, chave?, infoPagador?, devolucoes?}]}`
(<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml>). No BTG:

1. **Empresas não usa `{"pix":[...]}`**: usa `{"webhookId","event","data"}`; cada evento tem um
   `data` com forma própria.
2. **`instant-collection.paid` não tem `endToEndId`** — só `id`, `txId`, `status`, `pixKey`,
   `displayText`, `amount`, `location`, `paidAt`, `paidAmount`, `payee`, `paidBy`.
3. **`payments.*` põe o E2E em `data.detail.endToEndId`**, não no topo. Exemplo de
   `payments.confirmed` para `PIX_KEY`: `detail:{creditParty:{taxId,name,account:{type,number,branch,bankCode,ispb}},key:{type,value},endToEndId}`;
   `authenticationCode` aparece igual ao E2E no exemplo.
   <https://developers.empresas.btgpactual.com/docs/tecspecs/Banking%20-%20Payments-spec>
4. **`transactions.credit/debit` põe o E2E em `data.payload.endToEndId`** e a contraparte em
   `data.relatedParty`; `amount` pode aparecer como inteiro (unidade não documentada).
5. **`automatic-pix.scheduling-paid` usa `paymentEndToEndId`** (nome diferente) e
   `paymentTxId`; <https://developers.empresas.btgpactual.com/docs/tecspecs/Banking%20-%20PixAuto-authorize-spec>.
6. **Não há array `devolucoes`** nos eventos do Empresas; devoluções aparecem como
   `payments.reverted` ou `instant-collection.unlinked` (eventos separados).
7. **Autenticação**: `Authorization: Bearer <webhook secret>` (Empresas); no legado merchant há
   HMAC-SHA256 e opção de mTLS. Não é o mTLS obrigatório do BCB.
8. **Não existe `GET /pix` no Empresas**: o pull é `GET .../instant-collections` (cobranças) ou
   `GET .../banking/accounts/statements` (todos os movimentos com `endToEndId`).
9. **O legado merchant é BCB-shaped** (`/pm/pix-api/v2.x/pix`, `pix[]`, `devolucoes`), mas está
   atrás de login e é outro produto.

### 2.7 Lista de recebidos, janela e retenção

- **Empresas / Pix Cobrança**: `GET /v1/companies/{companyId}/pix-cash-in/instant-collections`
  com `initialDate`/`finalDate`; **sem paginação**; a doc não publica janela máxima nem retenção.
- **Empresas / Conta**: `GET /{companyId}/banking/accounts/statements` e
  `GET /{companyId}/banking/accounts/{accountId}/statements`; `endDate`/`date:lt` é obrigatório,
  `startDate`/`date:gt` é opcional; paginação por `cursor` (100 por página no endpoint agregado);
  a doc não publica janela máxima nem retenção.
- **Legado merchant**: `GET /pm/pix-api/v2.x/pix` com `inicio`/`fim`; o SDK limita a página a 200,
  mas não informa janela máxima. O próprio OAS do BCB não fixa janela máxima para `GET /pix`
  (`docs/research/bcb-pix-api.md` §8.14).
- **Resposta curta**: existe pull de recebidos, mas **não** no formato `GET /pix` no Empresas;
  a janela e a retenção são **unknown** nos produtos consultados. O JSON marca `api_pix.received_list: "yes"` pela existência desse pull
  (instant-collections + statements), não por um `GET /pix` literal no Empresas.

---

## 3. Pix enviado pelo titular

### 3.1 API de iniciação (BTG Empresas)

`POST /{companyId}/banking/payments` (até 20 itens por requisição; header `x-idempotency-key`;
`api-version` default `2024-05-27`). Tipos Pix documentados:

| `type` | `detail` |
| --- | --- |
| `PIX_KEY` | `creditParty.{name,taxId}`, `key.{value,type}` (`TAX_ID`, `EMAIL`, ...) |
| `PIX_QR_CODE` | `creditParty.{name,taxId}`, `emv` **ou** `location`; `recurrences` opcional |
| `PIX_MANUAL` | dados bancários do favorecido (TED/TEF/PIX manual) |
| `PIX_REVERSAL` | `originalEndToEndId` (E2E do Pix original) |

Campos comuns: `amount`, `debitParty.{branchCode,number,bankCode,type}`, `paymentDate`,
`description` (visível no comprovante, até 140), `internalDescription`, `batchId`,
`tags.externalId`. Fonte:
<https://developers.empresas.btgpactual.com/docs/api-specs-target/Banking%20-%20Payments/criar-iniciacao-de-pagamento-ou-transferencia>.

**A resposta de criação não documenta `endToEndId`**; ela devolve `paymentId`, `type`, `status`,
`amount`, `debitParty`, `detail`, `tags`, `paymentDate`. O E2E do Pix enviado aparece nos
**webhooks** `payments.created`/`payments.confirmed` em `data.detail.endToEndId` (ver §3.2) e no
**extrato** (`endToEndId` do movimento de débito). Fonte:
<https://developers.empresas.btgpactual.com/docs/api-specs-target/Banking%20-%20Payments/banking-payments>
e <https://developers.empresas.btgpactual.com/docs/tecspecs/Banking%20-%20Payments-spec>.

### 3.2 Webhooks de pagamento com E2E

Eventos: `payments.created`, `payments.confirmed`, `payments.processed`, `payments.reverted`,
`payments.canceled`, `payments.failed`, `payments.adjourned`, `payments.scheduled`,
`payments.validated`, `payments.invalidated`, `payments.retained`.

Exemplo de `payments.confirmed` para Pix (`PIX_KEY`):

```json
{"paymentId":"999ed999-...","type":"PIX_KEY","amount":1,
 "scheduledDate":"2024-06-04","paymentDate":"2024-06-04","status":"CONFIRMED",
 "debitParty":{"taxId":"9999995980990112","name":"EXEMPLO","number":"0099999941","branchCode":"50","bankCode":"208"},
 "detail":{"creditParty":{"taxId":"499999990009999","name":"Criar Agencia",
   "account":{"type":"CC","number":"39999919","branch":"1","bankCode":"999","ispb":"99899899096"}},
   "key":{"type":"TAX_ID","value":"9999995999915"},
   "endToEndId":"E9999999999041446999999d16d"},
 "authenticationCode":"E9999999999041446999999d16d","tags":{}}
```

Fonte: <https://developers.empresas.btgpactual.com/docs/tecspecs/Banking%20-%20Payments-spec>.
O `payments.created` também traz `detail.endToEndId` no exemplo `PIX_KEY`.

### 3.3 Listar histórico

- `GET /{companyId}/banking/payments?pageSize=1..100&pageNumber=1..N` com filtros
  `paymentType` (ex.: `PIX_MANUAL`), `receiver`, `batchId`, `minPaymentDate`, `maxPaymentDate`,
  `minAmount`, `maxAmount`, `status`, `cursor`, `paymentDateSorting`, `tagKey`, `tagValue`.
  Resposta: `data[]` com `paymentId`, `type`, `status`, `amount`, `debitParty`, `detail`, `tags`,
  `paymentDate`. **O schema exibido na página da lista não inclui `endToEndId`** (o exemplo é o shape
  `BankSlipPayment`). Fonte:
  <https://developers.empresas.btgpactual.com/docs/api-specs-target/Banking%20-%20Payments/listar-iniciacao-de-pagamento-ou-transferencia>.
- `GET /{companyId}/banking/payments/{paymentId}` devolve um pagamento específico; o schema
  exibido também é o shape de boleto, sem `endToEndId` (exceto `PIX_REVERSAL`, que usa
  `originalEndToEndId`).
- Para o E2E de um Pix já enviado, use o **extrato** (§4), que traz `endToEndId` em todos os
  movimentos Pix, ou o **webhook** no momento da confirmação.

**Resposta curta:** a API lista o histórico de pagamentos por data e tipo, mas não devolve o E2E
na listagem; o E2E vem do webhook e/ou do extrato. O JSON marca `sent_pix.carries_e2e: "yes"` porque o **ecossistema** (webhook +
/extrato) carrega o E2E; a resposta REST de criação/listagem, isolada, não o carrega.

### 3.4 Comprovante do Pix enviado

`GET /{companyId}/banking/payments/{paymentId}/receipt` com `Accept: application/pdf` devolve
**PDF binário** (“Retorna um binário de PDF”). É o comprovante do pagamento iniciado pela API.
<https://developers.empresas.btgpactual.com/docs/api-specs-target/Banking%20-%20Payments/obter-recibo>.

O extrato também tem PDF: `GET /{companyId}/banking/accounts/{accountId}/statements/pdf` com
`startDate`, `endDate`, `order`, `type`; a página chama de “GET pdf base64”.
<https://developers.empresas.btgpactual.com/docs/api-specs-target/Banking%20-%20Accounts/get-pdf-base-64>.

---

## 4. API de extrato (statement)

### 4.1 Endpoints e parâmetros

| Endpoint | Parâmetros | Observações |
| --- | --- | --- |
| `GET /{companyId}/banking/accounts/statements` | `date:gt` (opcional), `date:lt` (**obrigatório**), `accountId:in` (lista por vírgula), `cursor` | extrato agregado das contas; aceita **só** esses parâmetros; usa `type=simple`, ordem `desc`, 100/página |
| `GET /{companyId}/banking/accounts/{accountId}/statements` | `startDate` (opcional), `endDate` (**obrigatório**), `type` (`simple`/`withdraw-applications`/`yields`), `pageSize` (default 100), `order` (`desc`/`asc`), `cursor` | `accountId` no formato `{taxId}-{banco}-{agência}-{conta}`; conta de outra empresa → 403 |
| `GET /{companyId}/banking/accounts/{accountId}/statements/pdf` | `startDate`, `endDate`, `order`, `type` | PDF do extrato |

Fontes: <https://developers.empresas.btgpactual.com/docs/api-specs-target/Banking%20-%20Accounts/consultar-extratos>,
<https://developers.empresas.btgpactual.com/docs/api-specs-target/Banking%20-%20Accounts/consultar-extrato-por-account-id>
e <https://developers.empresas.btgpactual.com/docs/api-specs-target/Banking%20-%20Accounts/get-pdf-base-64>.

### 4.2 Campos por movimento

O schema publicado (endpoint agregado) tem:

```
data.dailyMovements[].date
data.dailyMovements[].balance
data.dailyMovements[].movements[]:
  account.{accountNumber,branch,bank,bankName}
  id
  type                  // "credit" | "debit"
  category.{name,description}
  description           // ex.: "CREDITO CCB", "Pix realizado"
  dateHour
  amount
  descriptionDetails    // texto livre, ex.: "Descrição" / "Banco 201 | CPF ***.000.000-**"
  endToEndId            // "Presente somente em caso de transações do tipo PIX"
  returnInfo
  openFinanceStatus     // TRANSACAO_EFETIVADA | LANCAMENTO_FUTURO | TRANSACAO_PROCESSANDO | null
  movementId            // transactionId do Open Finance
  details.originId
```

Fonte: <https://developers.empresas.btgpactual.com/docs/api-specs-target/Banking%20-%20Accounts/consultar-extratos>.
O endpoint por conta tem o mesmo `endToEndId` e um `details.{originId,barcode,ourNumber}`.
O guia de conciliação confirma: “PIX — `endToEndId` — Compare com o endToEndId retornado nas APIs
de cobranças ou Pagamento”; “Pagamentos — `descriptionDetails` — Utilize o valor informado no
campo `internalDescription`”. <https://developers.empresas.btgpactual.com/docs/tecspecs/Banking%20-%20Accounts-guia-concil-spec>.

### 4.3 Contraparte

**Não há objeto estruturado de contraparte** no extrato: não existe `counterparty.name`,
`counterparty.document` nem `counterparty.ispb`. O que existe é:

- `description` (texto livre; em alguns casos “Pix recebido de PEDRO ALVARES CABRAL ...”),
- `descriptionDetails` (texto livre; o exemplo do artefato OpenAPI mostra
  `"Banco 201 | CPF ***.000.000-**"`),
- `account.{bank,bankName,branch,accountNumber}` (no endpoint agregado; pode identificar a conta
  do próprio titular ou a contraparte — o schema não deixa claro).

Para contraparte **estruturada** (nome + CPF/CNPJ + banco/ISPB), o caminho é o webhook
`transactions.credit/debit` → `data.relatedParty` (§2.3). O webhook de pagamento
`payments.confirmed` também traz `detail.creditParty.account.ispb`.

Por isso o JSON marca `statement_api.carries_counterparty: "no"`: o extrato **não** tem campos
estruturados de contraparte; a informação existe só como texto livre (e, às vezes, nem o nome).

### 4.4 Quem pode usar, histórico e retenção

- **PJ apenas**: `companyId` é CNPJ; a autenticação de produção exige usuário Operador ou
  superior (<https://developers.empresas.btgpactual.com/docs/starting-doc/Integrando/Ambientes/Produ%C3%A7%C3%A3o>).
- Escopo: `brn:btg:empresas:banking:accounts` (Authorization Code); o escopo legado
  `empresas.btgpactual.com/accounts.readonly` também aparece na ficha técnica
  (<https://developers.empresas.btgpactual.com/docs/tecspecs/Banking%20-%20Accounts-spec>).
- **Profundidade histórica / retenção**: não publicada. `endDate` é obrigatório; `startDate` é
  opcional; a paginação é por cursor. Marcar **unknown**.

---

## 5. Comprovantes

### 5.1 App PF

O help center oficial responde “Como consulto meus comprovantes de transferências e pagamentos
pela conta BTG Pactual Banking?”: os comprovantes ficam no **App Banking**; caminho **Menu >
Conta > Extrato > tocar na transferência/pagamento > “Conferir comprovante”**. Não há indicação
de PDF nem de e-mail.
<https://banking.btgpactual.com/ajuda/contacorrente/pagamentosetransferencias>.

### 5.2 PJ / API

- Pagamento iniciado por API: `GET /{companyId}/banking/payments/{paymentId}/receipt` →
  `application/pdf` binário. É o comprovante do pagamento.
  <https://developers.empresas.btgpactual.com/docs/api-specs-target/Banking%20-%20Payments/obter-recibo>.
- Extrato: `GET /{companyId}/banking/accounts/{accountId}/statements/pdf` → PDF (“pdf base64”).
- O BTG Empresas também salva comprovantes automaticamente no **Google Drive/OneDrive** a cada
  transação, via “Tarefas automatizadas”:
  <https://empresas.btgpactual.com/tarefas-automatizadas>. O formato do arquivo salvo não é
  especificado.

### 5.3 Layout e rótulo do E2E

O `docs/research/receipt-layouts.md` §2.14 já cobre o BTG com dois samples OCR
(`comprovante_010.jpg` / `comprovante_073.jpg`). Verificação/ extensão:

- Título: **“Comprovante de transferência”** (ou “Comprovante de envio Pix” em outros emissores).
- Rótulo do E2E: **`ID da transação`**, em linha própria, com o valor na linha seguinte; o valor
  começa por `E30306294...`.
- Há também **`Código de autenticação`** (hash hexadecimal) — não confundir com o E2E.
- Blocos `Para` / `De` (nessa ordem), com `CPF:***...-**` colado ao rótulo; `Instituição` com o
  nome do banco.
- OCR costuma ler `E30306294...` como `ES30306294...`; aplicar a correção condicional
  `O/o/D/Q→0`, `I/l→1`, `S/s→5`, `B→8` apenas nos 20 caracteres após o `E`.
- Fonte dos samples: dataset público de OCR
  <https://github.com/Davidamascen07/Projeto-extractor-ocr/blob/main/extrator-comprovantes-ocr/data/processed/comprovantes_estruturados.json>
  (citado no próprio `receipt-layouts.md`).

O comprovante que o BTG **emite como pagador** é o do dataset (app BTG). Um sample público no
Scribd (“Comprovante de Envio Pix - BTG Pactual”, third-party upload (URL withheld))
é, na verdade, um comprovante do **Banco Bmg** com o BTG como instituição destinatária; **não**
deve ser usado como layout BTG. O texto confirma apenas que o rótulo `ID da Transação` é usado
nesse tipo de comprovante.

### 5.4 Formatos de compartilhamento, e-mail e sample oficial

- **App PF**: o help center só descreve visualização; os samples públicos são **imagens**
  (JPG/OCR). Não há evidência de PDF com camada de texto no app PF. O JSON usa
  `share_formats: ["image","unknown"]` porque o PDF do PJ existe, mas a camada de texto não foi
  verificada.
- **PJ/API**: PDF binário confirmado para pagamentos e extrato; a **camada de texto** do PDF não
  foi testada (não há credencial) — ver “Unverified”.
- **E-mail**: não foi encontrada nenhuma página oficial dizendo que o BTG envia comprovante de
  Pix por e-mail. Marcar **unknown**.
- **Sample oficial**: não foi encontrado sample publicado pelo BTG (help center/press). Existem
  samples públicos de terceiros (dataset OCR acima). O JSON marca `sample_published: "yes"` com
  a ressalva de que a publicação é de terceiro, não do BTG.

---

## 6. Open Finance

### 6.1 BTG como transmissor e como receptor

- **Transmissor (dados de conta do BTG para outras instituições)**: o ranking público de
  transmissores do Open Finance Brasil lista **BANCO BTG PACTUAL** entre as instituições, com
  volume de 3,12B no recorte exibido:
  <https://dashboard.openfinancebrasil.org.br/transactional-data/ranking/transmitters>.
  O próprio BTG mantém uma página de consentimento para clientes PJ
  (<https://empresas.btgpactual.com/open-finance>) e o app/online do Pan tem fluxo de
  compartilhamento (<https://www.bancopan.com.br/produtos/open-finance/>).
- **Receptor (BTG consumindo dados de outras instituições)**: o BTG Empresas tem um produto
  “Open Finance — Consulta de conta, saldo e extrato” que permite ao cliente PJ consumir saldo de
  contas de outras instituições participantes, com escopos
  `brn:btg:empresas:openfinance:accounts:balances.readonly` e
  `...:info.readonly` (<https://developers.empresas.btgpactual.com/docs/starting-doc/Produtos%20de%20API/Conta%20PJ/Recursos%20da%20conta/open-finance>).
  Isso é o BTG como **receiver**, não como transmissor.

### 6.2 Agregadores com API de desenvolvedor que listam BTG

| Agregador | Evidência | Conector / código | Segmentos |
| --- | --- | --- | --- |
| **Pluggy** | tabela de cobertura: linha “BTGPactual” com “Pessoal, Empresarial” e 🟢 em Accounts/Transactions/Credit Cards/Investments; nota diz que a linha cobre **BTGPactual (675)** e **BTGPactual Empresas (655)** | 675 / 655 | PF + PJ |
| **Belvo** | lista de instituições: `BTG` `ofbtg_br_retail` (Varejo), `BTG` `ofbtg_br_business` (Negócios), `BTG Empresas` `ofbtgempresas_br_business` (Negócios); 🟢 Contas/Transações/etc. | `ofbtg_br_retail`, `ofbtg_br_business`, `ofbtgempresas_br_business` | PF + PJ |
| **Klavi** | tabela de participantes: `BTG Banking` (NATURAL), `BTG Empresas` (LEGAL), `BTG Investimentos` (NATURAL) | — | PF + PJ + investimentos |
| **Openi** | página “BTG Pactual na Openi”: “BTG Pactual tem contas PJ, PF e investimentos entre as instituições disponíveis para conexão” | — | PJ + PF + investimentos |
| **Celcoin** | não há lista pública nominal; o suporte manda conferir o Diretório oficial | — | **unknown** |

Fontes: <https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage>,
<https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions>,
<https://docs.klavi.ai/connect/participant-institutions>,
<https://openi.com.br/integracoes/btg> e
<https://suporte.celcoin.com.br/hc/pt-br/articles/8014476762651-Quais-institui%C3%A7%C3%B5es-participam-do-Open-Finance>.

### 6.3 Banco Pan no Open Finance

- **Pluggy**: linha “Banco PAN”, contexto **Pessoal**, 🟢 Accounts/Transactions/Credit Cards/
  Investments/Inv. Transactions.
- **Belvo**: `Banco Pan` `ofbancopan_br_retail` (Varejo), 🟢 Contas/Transações.
- **Klavi**: `Banco PAN` (NATURAL).
- **Openi**: `Banco Pan` com **PF** (a lista da Openi mostra “Banco Pan PF”, não PJ).
- **Pan é transmissor** para esses conectores; o site do Pan tem fluxo de consentimento
  (<https://www.bancopan.com.br/produtos/open-finance/>). A posição exata do Pan no ranking do
  Open Finance Brasil não foi verificada.

**Limite importante para o DREX**: a API de contas do Open Finance (Padrão Brasil) entrega
`transactionId`, `transactionName`, `partieCnpjCpf`, `partieCompeCode`, etc., mas **não entrega o
`endToEndId`**. O E2E continua vindo do comprovante/API do banco. Ver
`docs/research/open-finance-accounts-api.md` e o schema oficial
<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml>.

---

## 7. Custo e fricção

### Planos PJ (BTG Pactual Empresas)

| Item | Básico | Intermediário | Avançado |
| --- | --- | --- | --- |
| Mensalidade | Gratuito | R$ 75,00 | **R$ 200,00** |
| Transações incluídas/mês | até 30 | até 75 | até 200 |
| Conectividade CNAB | N/A | Incluído | Incluído |
| **Conectividade API** | **N/A** | **N/A** | **Incluído** |
| Excedente por TED/boleto/Pix Automático/QR Code | R$ 1,90 | R$ 1,70 | R$ 1,50 |
| Transferência via Pix | Isento e ilimitado | Isento e ilimitado | Isento e ilimitado |

Fonte: <https://empresas.btgpactual.com/tarifas> (valores vigentes desde setembro/2026; a página
bloqueia `curl`/headless com 403, mas o conteúdo foi obtido pelo leitor `r.jina.ai`). O portal de
desenvolvedores confirma: “As APIs do BTG Pactual Empresas em produção só podem ser consumidas
com o Plano Avançado” (<https://developers.empresas.btgpactual.com/docs/intro>).

### Fricção de credenciamento

1. Abrir conta PJ no BTG Pactual Empresas
   (<https://app.empresas.btgpactual.com/criar-conta?origin=developers-documentation>).
2. Cadastrar um usuário **desenvolvedor** na Gestão de usuários; o convidado precisa baixar o app
   BTG Empresas, fazer biometria e passar por análise
   (<https://developers.empresas.btgpactual.com/docs/starting-doc/Iniciando%20sua%20integra%C3%A7%C3%A3o/Registrar%20usu%C3%A1rio%20desenvolvedor>).
3. Criar o aplicativo na Área do Desenvolvedor, escolher escopos e redirect URI; o sandbox fica
   disponível na hora e é gratuito
   (<https://developers.empresas.btgpactual.com/docs/starting-doc/Iniciando%20sua%20integra%C3%A7%C3%A3o/Cria%C3%A7%C3%A3o%20de%20aplicativo>).
4. Para produção: contratar o **Plano Avançado**, criar o app em modo “produção” e aguardar a
   verificação; a devolutiva pode levar **até 7 dias úteis** após o plano contratado.
5. O token de produção precisa ser emitido por um usuário **Operador** ou superior; token de
   desenvolvedor falha
   (<https://developers.empresas.btgpactual.com/docs/starting-doc/Integrando/Ambientes/Produ%C3%A7%C3%A3o>).

### Portal legado (merchant/PSP)

- “Sign up for free on our Sandbox in just a few seconds”; para integrar, “Contact us if
  interested in integrating” (<https://developer.btgpactual.com/>).
- Não há preço público; é contrato comercial. A documentação é login-gated
  (<https://developer.btgpactual.com/dochub>).
- O sandbox antigo `https://sandbox.developer.btgpactual.com/login` responde 404 na sondagem
  direta (2026-12-07); o fluxo de login do sandbox legado não foi localizado.

### Banco Pan

- O portal de desenvolvedores é para **parceiros de crédito** (consignado, financiamento de
  veículos, AutoPan), não para conta/Pix; não há preço público:
  <https://developers.bancopan.com.br/>.
- Para o titular, o caminho é Open Finance via agregador (sem custo publicado por parte do Pan).

---

## 8. O que o DREX precisa para o BTG

### 8.1 Melhor caminho hoje — conta pessoal (PF)

**Não foi encontrada API pública de conta/Pix para PF.** O caminho viável:

1. **Open Finance** via Pluggy/Belvo/Klavi/Openi: conectar a conta BTG PF (conector 675 na Pluggy;
   `ofbtg_br_retail` na Belvo; “BTG Banking” na Klavi; “BTG Pactual PF” na Openi) e puxar
   extrato/transações com contraparte.
2. **E2E**: o Open Finance não entrega `endToEndId`; o E2E vem do **comprovante do app** (imagem,
   OCR) ou do PDF/recibo quando disponível. O parser do DREX já cobre o rótulo `ID da transação`
   (`receipt-layouts.md` §2.14).
3. Alternativa manual: o usuário compartilha o comprovante do app (imagem) e o DREX faz OCR/texto.

### 8.2 Melhor caminho hoje — conta PJ (BTG Empresas)

**API pública, com Plano Avançado.** Fluxo recomendado:

1. **OAuth2 Authorization Code** no BTG Id (`https://id.btgpactual.com/oauth2/authorize` /
   `/oauth2/token`), com `openid` + `brn:btg:empresas:banking:accounts` e
   `brn:btg:empresas:banking:payments`; token 24 h, refresh 10 dias.
2. **Webhooks de conta** (`transactions.credit`/`transactions.debit`): são a fonte primária de
   E2E + contraparte (nome, CPF/CNPJ, banco) para Pix recebidos e enviados. Autenticar pelo
   `Authorization: Bearer <secret>`; responder 200 em < 10 s; deduplicar por `x-correlation-id`.
3. **Webhooks de pagamento** (`payments.created`/`payments.confirmed`): fonte do E2E de Pix
   enviado por API (`data.detail.endToEndId`).
4. **Backfill/polling**:
   - `GET /{companyId}/banking/accounts/statements?date:gt=...&date:lt=...&accountId:in=...&cursor=...`
     → `endToEndId` por movimento;
   - `GET /v1/companies/{companyId}/pix-cash-in/instant-collections?initialDate=...&finalDate=...`
     → `paymentInfo.endToEndId` (necessário porque `instant-collection.paid` não traz E2E);
   - `GET /{companyId}/banking/payments?pageSize=100&pageNumber=...&minPaymentDate=...&maxPaymentDate=...`
     → histórico de pagamentos (sem E2E na listagem; usar extrato/webhook para E2E).
5. Se a empresa for **merchant/PSP** e conseguir acesso ao portal legado, o **PIX Merchant Client**
   oferece uma API BCB-shaped (`/pm/pix-api/v2.x/pix` com `pix[]` e `endToEndId`), mas exige
   contrato comercial e a doc está atrás de login; não é o caminho self-service.

### 8.3 Itens de trabalho concretos

1. **Conector OAuth2 BTG Empresas**: Authorization Code (o portal tem uma página separada para
   Authorization Code com PKCE), refresh de 10 dias, renovação proativa; guardar `companyId`
   (CNPJ) e `accountId` no estado do conector.
2. **Receptor de webhook BTG Empresas**: rota única, envelope `{webhookId,event,data}`, validação
   do header `Authorization: Bearer <secret>`, idempotência por `x-correlation-id` + `event` +
   `data.transactionId`/`paymentId`, resposta 200 em < 10 s.
3. **Mapeador `transactions.credit/debit`**: `data.payload.endToEndId` → `endToEndId`;
   `data.relatedParty.{name,taxId,bankCode}` → contraparte; `data.amount` (centavos vs decimal!)
   → valor; `data.date`/`data.dateHour` → horário; `data.creditDebitIndicator` → direção.
4. **Mapeador `payments.created/confirmed`**: `data.detail.endToEndId` → E2E;
   `data.detail.creditParty.{name,taxId,account.ispb}` → contraparte; `data.paymentId` → id
   externo; `data.authenticationCode` como alias/verificação.
5. **Mapeador `instant-collection.paid`**: **não** tentar ler E2E do payload; usar `data.id`/
   `data.txId` e depois `GET .../instant-collections?initialDate=...&finalDate=...` para obter
   `paymentInfo.endToEndId`; aceitar a corrida webhook→listagem com retry.
6. **Puller de extrato**: `GET /{companyId}/banking/accounts/statements` com janela
   `date:gt`/`date:lt` (`date:lt` obrigatório), `accountId:in`, cursor; mapear `endToEndId`,
   `type`, `amount`, `dateHour`, `description`, `descriptionDetails`, `details.originId`,
   `openFinanceStatus`; validar a unidade de `amount` (inteiro vs decimal) no endpoint agregado.
7. **Parser de contraparte do extrato**: como não há campo estruturado, parsear
   `descriptionDetails` no formato `Banco <COMPE> | CPF ***.***.***-**` e `description`
   (`Pix recebido de <NOME> <txid>`); quando o webhook de conta existir, preferir
   `relatedParty`.
8. **Comprovante**: adicionar/validar o rótulo `ID da transação` (valor na linha seguinte),
   ignorar `Código de autenticação`, corrigir OCR `ES...`→`E...` e validar o regex de E2E;
   aceitar imagem (app PF) e PDF (PJ/API) — se o PDF não tiver camada de texto, cair para OCR no
   cliente.
9. **Extrato PDF**: `GET .../statements/pdf` com `startDate/endDate/order/type`; o endpoint
   devolve “pdf base64”; decodificar e testar `pdftotext` antes de prometer text layer.
10. **Sandbox**: usar `api.sandbox.empresas.btgpactual.com`, `companyId` fixo
    `30306294000145`, header `x-response: success`; não contar com webhooks no sandbox; criar
    fixtures a partir dos exemplos oficiais.
11. **Plano/custo**: bloquear a configuração do conector PJ quando o cliente não tiver Plano
    Avançado; exibir R$ 200/mês e o limite de 200 transações/mês; avisar que QR Code conta como
    transação e excedente custa R$ 1,50.
12. **Banco Pan**: não implementar conector de API bancária; usar Open Finance (Pluggy/Belvo/
    Klavi/Openi) + comprovante do app; Pan PJ não confirmado.

---

## Unverified

1. **Documentação do portal legado merchant/PSP**: `/dochub` abre “Documentation Access
   Restricted”; os paths/payloads vêm de SDK não oficial e de sondagem 403, não de doc oficial.
2. **Janela máxima e retenção** de `GET /pix` (merchant), de `GET .../instant-collections` e de
   `GET .../statements` do BTG: não publicadas.
3. **Camada de texto** dos PDFs de comprovante/extrato do BTG Empresas: não testada (sem
   credencial).
4. **Envio de comprovante por e-mail** pelo BTG: nenhuma página oficial encontrada.
5. **Formato de compartilhamento do comprovante PF** (imagem vs PDF) e comportamento do internet
   banking PF: o help center só descreve “Conferir comprovante” no app.
6. **MEI**: o BTG Empresas exige CNPJ, mas não há menção explícita a MEI nas páginas consultadas;
   confirmar elegibilidade e limites.
7. **Banco Pan PJ**: não foi encontrada conta PJ pública; o portal de desenvolvedores só lista
   APIs de crédito. Confirmar com o Pan se existe conta PJ/API não publicada.
8. **Celcoin**: não há lista pública nominal de instituições; não foi possível confirmar BTG/Pan.
9. **mTLS do portal legado**: o bundle mostra `isMtls` e “HMAC SHA256”, mas o nome do header, a CA
   e o certificado exigido não estão públicos; para o produto de Participante Indireto, a doc de
   terceiro (Lerian) descreve mTLS com `X-Client-Cert` e `BTG_CERTIFICATE_URL`.
10. **Cobertura dos webhooks `payments.*`** para todos os tipos de Pix e todos os planos: os
    exemplos cobrem `PIX_KEY`; não há matriz pública tipo × evento. O nome do evento de cobrança
    aparece como `instant-collection.paid` (singular) na ficha e `instant-collections.paid`
    (plural) na página de Pix Automático.
11. **`relatedParty` em Pix sem CPF/CNPJ** (chave aleatória, etc.): o schema não diz o que vem
    quando não há documento; validar em sandbox/produção.
12. **Posição do Banco Pan no ranking de transmissores** do Open Finance Brasil e se o Pan é
    transmissor de dados de conta ou apenas receptor: os agregadores listam Pan, mas o ranking
    público consultado não foi filtrado para o Pan.
13. **CNPJ/ISPB do “PAN FINAN” (02682287)**: entidade relacionada ao Pan, mas não é o banco de
    conta corrente; papel exato não confirmado.
14. **Preço do portal legado** (merchant/PSP): não publicado; somente “contact us”.
