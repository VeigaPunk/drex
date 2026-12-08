# Banco Inter — DREX 兼容性侦察（2026-12-07）

范围：Banco Inter S.A.（ISPB `00416968`）面向账户持有人的 Pix 数据出口。只读仓库；本文件与同名
`.json` 是唯一产物。

**取证方法（重要）**：`developers.inter.co` 是 Docusaurus SPA，所有 `/docs/*`、`/references/*` 直接
GET 都返回同一个 85 KB 的首页壳（实测 4 条路径返回同一 md5 `19a7b5efd0c17cc010bbe12f7d1c37b0`），
reader 渲染同样只得到首页。因此本报告的 API 事实来自站点自己发布的原始 OpenAPI 资产
（`/redocusaurus/*.yaml`）与文档页对应的 JS chunk（页面正文逐字提取），而不是渲染后的页面。
引用时同时给出人类可读页面 URL 与原始资产 URL。

- 原始 OpenAPI（可直接 curl，200）：
  - <https://developers.inter.co/redocusaurus/swagger-banking-yaml.yaml>（API Banking，OpenAPI 3.0.3，151 857 B）
  - <https://developers.inter.co/redocusaurus/swagger-api-pix-yaml.yaml>（API Pix，OpenAPI 3.0.3，300 057 B）
  - <https://developers.inter.co/redocusaurus/swagger-token-yaml.yaml>（OAuth，5 681 B）
- 渲染入口（人类可读）：<https://developers.inter.co/references/banking>、
  <https://developers.inter.co/references/pix>、<https://developers.inter.co/references/token>

---

## 1. 身份与客群

| 项 | 值 | 来源 |
|---|---|---|
| 官方名称 | `BANCO INTER S.A.` | Open Finance 官方目录 `LegalEntityName`，RegistrationId `00416968`：<https://data.directory.openbankingbrasil.org.br/participants> |
| ISPB | `00416968` | 同上；仓库 `server/data/participants.json` 亦为 `00416968 / BANCO INTER / Inter` |
| CNPJ | `00416968/0001-01`（目录写作 `00416968000101`） | 同上 |
| Open Finance 组织 | `OrganisationId 31ee4f72-8769-5136-83e4-03f2dd4c935e`，Status `Active`，Size `S3/S4/S5` | 同上 |
| 客户群 | PF（含 Kids/You）、MEI、PJ；PJ 线品牌为 “Inter Empresas” | PF/MEI 帮助页：<https://ajuda.inter.co/conta-digital-pessoa-fisica-e-mei/como-acessar-o-extrato-da-conta-digital-pf-kids-ou-you>；PJ：<https://inter.co/empresas/conta-digital/pessoa-juridica/>；Open Finance 帮助页明说 “disponível para clientes PF, MEI e PJ”：<https://ajuda.inter.co/open-finance/como-compartilhar-dados-pelo-open-finance-na-conta-pf> |

`participants.json` 中没有 Inter 的第二家支付机构 ISPB（grep `INTER` 只命中 `BANCO INTER`；
`CC CREDINTER`、`COOP CRESOL INTERAÇÃO` 等为无关机构）。账户持有人实际开户的实体就是
`BANCO INTER S.A.`，API 门户也只对应 “Inter Empresas / Conta Digital PJ”。

**API 的客群 ≠ 银行的客群**：开发者门户原文 “Para realização das integrações com as APIs do Inter é
necessário ser um cliente Inter PJ.”
（<https://developers.inter.co/docs/introducao/sobre-este-portal>）；“O acesso às APIs do Inter é
exclusivo para clientes pessoa jurídica.”
（<https://developers.inter.co/docs/introducao/como-criar-uma-aplicacao>）。API Pix 落地页同样要求
“você precisa ter uma conta PJ no Inter”（<https://inter.co/empresas/api-pix/> FAQ “Como começar a
usar a API Pix?”）。

---

## 2. Banco Central API Pix（收款侧）

### 2.1 是否提供、给谁

- 提供。主机：生产 `https://cdpj.partners.bancointer.com.br/pix/v2`，沙箱
  `https://cdpj-sandbox.partners.uatinter.co/pix/v2`
  （OAS `servers`，`swagger-api-pix-yaml.yaml`；页面 <https://developers.inter.co/references/pix>）。
- 面向 **PJ 账户**（Inter Empresas）。PF 没有 API Pix；MEI 在 Inter 属于 PJ 账户体系（PJ 帮助中心含
  MEI 页面，如 <https://ajuda.inter.co/conta-digital-pessoa-juridica/como-faco-para-emitir-o-atestado-de-titularidade-da-minha-conta-digital-mei-ou-pj>），
  但文档没有任何一句明说 “MEI 可创建集成” → 见 Unverified。
- 收录的 BCB 标准端点（`swagger-api-pix-yaml.yaml` → `paths`）：
  `PUT|PATCH|GET /cob/{txid}`、`POST|GET /cob`、`PUT|PATCH|GET /cobv/{txid}`、`GET /cobv`、
  `PUT|PATCH|GET /lotecobv/{id}`、`GET /lotecobv`、`POST|GET /loc`、`GET /loc/{id}`、
  `DELETE /loc/{id}/txid`、`GET /pix/{e2eId}`、`GET /pix`、
  `PUT|GET /pix/{e2eId}/devolucao/{id}`、`PUT|GET|DELETE /webhook/{chave}`、
  `GET /webhook/callbacks`、`POST /webhook/callbacks/retry`。
- 沙箱专用扩展：`POST /cob/pagar/{txid}`、`POST /cobv/pagar/{txid}`、`POST /sandbox/cob/pagamento`
  （OAS summary 带 “(Sandbox)”）。生产发 Pix 不走这里，走 API Banking（见 §3）。

### 2.2 凭证获取（门户 → 合同/审批 → Internet Banking）

文档步骤（<https://developers.inter.co/docs/introducao/como-criar-uma-aplicacao>）：

1. 登录 PJ Internet Banking（`https://contadigital.bancointer.com.br/?t=pj`）。
2. 菜单 **Integrar → Nova integração**，填写名称/描述，勾选权限（即 OAuth scopes），首次需接受每个
   API 的使用条款。
3. 提交后进入人工审核，状态 “Em validação”；审核期间不能创建其它集成；结束会发邮件。
4. 审核通过后状态 “Novo”；在 “Minhas Integrações → Ações → Detalhes” 下载 **chave e certificado**
   （`.crt` + `.key`），弹窗一次性展示 `Client ID` / `Client Secret`（之后不可再见）。
5. 数分钟后状态变 “Ativo”。

证书有效期 **1 年**；到期前 90 天起可 “Renovar”，换发新 `.crt/.key`，`ClientId/ClientSecret` 与
scopes 不变；已过期集成状态 “Expirado” 可能停用；取消不可逆
（<https://developers.inter.co/docs/introducao/como-renovar-uma-integracao>）。

OAuth（`swagger-token-yaml.yaml`）：

- `POST https://cdpj.partners.bancointer.com.br/oauth/v2/token`（沙箱
  `https://cdpj-sandbox.partners.uatinter.co/oauth/v2/token`），
  `application/x-www-form-urlencoded`，字段 `client_id`、`client_secret`、`grant_type`
  （默认/要求 `client_credentials`）、`scope`（空格分隔多 scope）。
- 响应 `access_token`、`token_type`、`expires_in`、`scope`；文档：token 60 分钟，token 端点
  **5 次/分钟**（生产与沙箱相同）。
- **mTLS 是硬要求**：所有 API 域名的 TLS 客户端证书就是上面下载的 `.crt/.key`；Postman 配置页给出
  域名与文件扩展名（`cdpj.partners.bancointer.com.br` 生产、`cdpj-sandbox.partners.uatinter.co` 沙箱，
  CRT 字段 `.crt`、KEY 字段 `.key`，可带 passphrase）
  <https://developers.inter.co/docs/configurando-postman-testes/como-add-certificado>。
  mTLS 概念页（无 Inter 专属 CA 名）：<https://developers.inter.co/docs/introducao/autenticacao-mtls>。
  OAS 没有 `securitySchemes`，安全要求只写在每个 operation 的 description 里。

### 2.3 Scopes（逐字取自各 OAS 的 “Escopo requerido”）

- API Pix：`cob.read`、`cob.write`、`cobv.read`、`cobv.write`、`lotecobv.read`、`lotecobv.write`、
  `payloadlocation.read`、`payloadlocation.write`、`pix.read`、`pix.write`、`webhook.read`、`webhook.write`。
- API Banking：`extrato.read`、`pagamento-pix.read`、`pagamento-pix.write`、`pagamento-boleto.read`、
  `pagamento-boleto.write`、`pagamento-darf.write`、`pagamento-lote.read`、`pagamento-lote.write`、
  `webhook-banking.read`、`webhook-banking.write`。
- pixhist 所需最小集：`pix.read`、`webhook.read`、`webhook.write`（收款侧）；
  `extrato.read`、`pagamento-pix.read`、`webhook-banking.read`、`webhook-banking.write`（Banking 侧）。

### 2.4 限流（OAS description，生产/沙箱成对给出）

| 端点 | 限额 |
|---|---|
| `POST /oauth/v2/token` | 5/min |
| `GET /banking/v2/extrato`、`/extrato/exportar` | 10/min |
| `GET /banking/v2/extrato/completo` | 10/min（scope `extrato.read`） |
| `POST /banking/v2/pix` | 60/min，且 **1 次/秒** |
| `GET /banking/v2/pix/{codigoSolicitacao}` | 20/min |
| `PUT|GET|DELETE /banking/v2/webhooks/{tipoWebhook}`、`/callbacks` | 10/min |
| `POST /banking/v2/webhooks/{tipoWebhook}/callbacks/retry` | 5/min |
| `GET /pix/v2/pix`、`GET /pix/v2/pix/{e2eId}` | 120/min |
| `PUT|GET|DELETE /pix/v2/webhook/{chave}` | 10/min |

### 2.5 Webhook 注册

- API Pix：`PUT /pix/v2/webhook/{chave}`，body `{"webhookUrl": "https://..."}`（`WebhookSolicitado`，
  `required: ["webhookUrl"]`，pattern `^https://[^\s]*$` —— 强制 https）。返回 **204**。
  `GET /webhook/{chave}` 返回 `WebhookCompleto {webhookUrl, chave, criacao}`；`DELETE` 取消。
  OAS **没有** BCB 的 `GET /webhook` 列表端点。
- API Banking（发 Pix 的通知）：`PUT /banking/v2/webhooks/{tipoWebhook}`，
  `tipoWebhook ∈ {pix-pagamento, boleto-pagamento}`，body `{"webhookUrl": "https://..."}`
  （`WebhookModel`，同样强制 `https://`），每个类型单独注册。
- 门户内置 “Validar webhook” 校验器：填 URL、选回调类型，平台立即向你的 URL 发一条示例回调，显示
  HTTP 状态与响应体（<https://developers.inter.co/docs/webhooks/validar-url-do-webhook>）。

### 2.6 回调认证：mTLS + 可选 IP 放行

官方页 <https://developers.inter.co/docs/webhooks/como-config-webhooks>：

- “Seu servidor deve possuir a versão mínima do TLS 1.2.”
- 在 PJ Internet Banking **Soluções para sua empresa → Minhas integrações → Certificado Webhook** 下载
  `ca.crt`（Inter 的公开证书，ZIP）。
- “O endpoint deverá receber requisições do tipo POST e validar a origem da chamada com a chave pública
  (ca.crt) … portanto ele deverá ser criado num servidor HTTPS.”
- 官方 Node.js 示例用 `https.createServer({requestCert:true, rejectUnauthorized:false, ca:fs.readFileSync('ca.crt')…})`
  并显式 `if (!req.client.authorized) { res.writeHead(401); … }`
  （<https://developers.inter.co/docs/webhooks/callback-webhook>）。
- 页面折叠区给出 Inter 回调出口 IP 列表（AWS 弹性 IP + Zscaler 段），明确用途是 “Caso necessite
  liberar no Firewall os IP's que o Inter utiliza para envio de callback” —— **是客户侧防火墙放行建议，
  不是 Inter 侧白名单校验**。抓到的片段示例：`3.22.50.76`、`18.228.201.125`、`52.15.229.40`、
  `54.232.192.91`、`64.215.22.0/24`、`136.226.48.0/23`、`170.85.16.0/23`。
- 没有 HMAC、没有签名头、没有 callback 里的 token header。结论：**mtls**（Inter ca.crt 客户端证书校验），
  可选叠加客户侧 IP 放行。

### 2.7 重试

- API Pix：失败后 “até 4 tentativas com intervalos de 20, 30, 60 e 120 minutos”
  （`PUT /webhook/{chave}` description）。
- API Banking：失败后 “até 4 tentativas com intervalos de 5, 10, 30 e 60 minutos”
  （`PUT /webhooks/{tipoWebhook}` description）。
- 另有**回调审计 + 补发**（Inter 特有，BCB 没有）：
  `GET /banking/v2/webhooks/pix-pagamento/callbacks?dataHoraInicio&dataHoraFim&pagina&tamanhoPagina(10–50)&endToEnd`
  —— 按发送时间倒序返回每次尝试的 `payload`、`numeroTentativa`、`dataEnvio`、`sucesso`、`httpStatus`、
  `mensagemErro`；`POST …/callbacks/retry` body `{"codigoSolicitacao":["uuid",…]}`（1–50 个）。
  API Pix 侧对应 `GET /pix/v2/webhook/callbacks`、`POST /pix/v2/webhook/callbacks/retry`。
  这是 DREX 补漏的关键：即使漏收 webhook，也能按 `endToEnd` 找到原始 payload。

### 2.8 回调体与相对 BCB 标准的偏差

回调地址：`{webhookUrl}/pix`（OAS `callbacks` 键 `'{$request.body#/webhookUrl/pix}'`，与 BCB 一致），
`POST`，`Content-Type: application/json`，体为 `{"pix":[ … ]}`。

与 BCB 标准（仓库 `docs/research/bcb-pix-api.md`）的差异：

1. **回调请求多一个 header `x-conta-corrente`**（回调 operation 的参数，值如 `13525622`，
   “Conta corrente relacionada ao callback”）。BCB 规范没有。
2. **`Pix` 元素多一个非标准对象 `pagador`**：`{nome: string, cpfCnpj: string}`，且 CPF 会被掩码
   （“Caso o pagador seja uma pessoa física, o campo cpfCnpj virá mascarado. Ex: ***853226**”）。
   BCB 的 Pix callback 没有 `pagador`。这正好是 DREX 想要的对手方姓名/证件，但**姓名不掩码、CPF 掩码**。
3. `GET /webhook/{chave}` 返回 `{webhookUrl, chave, criacao}`，BCB 是 `{webhookUrl, cnpj, criacao}`
   （`chave` ≠ `cnpj`）。
4. `PUT /webhook/{chave}` 返回 **204**（BCB 为 200）。
5. `WebhookSolicitado.webhookUrl` 强制 `^https://`（BCB 只要求 `format: uri`）。
6. 没有 `GET /webhook` 列表端点（BCB 有）。
7. 回调体示例（`CallbackPixCobrancaExemploSemDevolucao` / `…ComDevolucao`）把 `devolucoes` 写成
   **单个对象**，而 schema 是数组；`PixConsultados.required` 写的是 `cobs`，实际属性名是 `pix`
   —— OAS 文本缺陷，不是真实负载差异（以 schema 为准，但解析器要兼容对象/数组两种）。
8. `GET /pix` 只返回**通过 API Pix 生成的 Cob/CobV，或 IBPJ（Boleto com Pix）二维码支付**所产生的收款：
   “As transações de Pix retornadas nas consultas são recebimentos que tiveram origem de um Pix Cobrança
   (Cob ou CobV) gerado pela API Pix ou IBPJ(Boleto com Pix) pagos via QR Code.” 普通“别人往你的 key 转账”
   是否出现在这里，文档没有承诺 → 对 DREX 是重大限制（见 Unverified）。

### 2.9 收款列表 `GET /pix`、窗口与留存

- `GET /pix/v2/pix` 参数：`inicio`、`fim`（必填，`yyyy-MM-dd'T'HH:mm:ss[.SSS]XXX`，按创建时间过滤）、
  `txId`、`txIdPresente`、`devolucaoPresente`、`cpf`、`cnpj`、`paginacao.paginaAtual`（0 起）、
  `paginacao.itensPorPagina`（最大 **1000**，默认 100）、header `x-conta-corrente`。
- 响应 `PixConsultados {parametros, pix[]}`，`Pix` 字段：`endToEndId`、`txid`、`valor`（字符串
  `\d{1,10}\.\d{2}`）、`componentesValor`、`chave`、`horario`（date-time）、`infoPagador`（≤140）、
  `devolucoes[]`（`Devolucao`）。
- **最大时间窗口：OAS 与文档页都没有写**（不像 extrato 明写 90 天）。提交 `inicio/fim` 的实际上限
  → unknown。
- **留存：没有发布** → unknown。
- 单笔查询 `GET /pix/{e2eId}` 存在，scope `pix.read`。

### 2.10 沙箱

- 独立开发者账户（社区账号登录 `https://developers.inter.co/sandbox`），沙箱集成**不需选 scope**
  （自动带全部 scopes），创建后立刻下载 `.crt/.key`，几分钟内 “Ativo”。
- 环境可用时间：**周一至周五 8:00–20:00**；其余时间不能创建/管理集成与测试。
- 沙箱数据为虚构；提供专用测试端点（`/cob/pagar/{txid}`、`/cobv/pagar/{txid}`、
  `POST /sandbox/cob/pagamento`）。
  来源：<https://developers.inter.co/docs/sandbox/como-criar-uma-aplicacao>、
  <https://developers.inter.co/docs/sandbox/como-testar-aplicacao>。

---

## 3. 账户持有人发出的 Pix（outgoing）

### 3.1 API Banking 发 Pix（PJ）

- `POST /banking/v2/pix`，scope `pagamento-pix.write`，header `x-id-idempotente`（UUID）、
  `x-conta-corrente`。body `PagamentoPixRequestBody`：
  `valor`（number）、`dataPagamento`（`YYYY-MM-DD`，可选）、`descricao`（≤140）、
  `destinatario.tipo ∈ {DADOS_BANCARIOS, CHAVE, PIX_COPIA_E_COLA}`，对应字段
  `contaCorrente/tipoConta/cpfCnpj/agencia/nome/instituicaoFinanceira.ispb`、
  `chave`、`pixCopiaECola`。
- 响应 `PagamentoPixResponse {tipoRetorno, codigoSolicitacao, dataPagamento, dataOperacao}`，
  `tipoRetorno ∈ {APROVACAO, PROCESSADO, AGENDADO}`。`APROVACAO` 表示按账户配置需要人工审批
  （IB：Aprovar → Gestão de Aprovações）。
- 查询：`GET /banking/v2/pix/{codigoSolicitacao}`，scope `pagamento-pix.read`，20/min，
  **“O período máximo para consulta é de 90 dias.”** 响应
  `{transacaoPix:{contaCorrente, recebedor:{codIspb,codAgencia,nroConta,cpfCnpj,nome,tipoConta}, erros[],
  endToEnd, valor, status, dataHoraMovimento, dataHoraSolicitacao, chave, codigoSolicitacao}, historico[]}`；
  `status ∈ {CRIADO, AGUARDANDO_APROVACAO, APROVADO, REPROVADO, EXPIRADO, CANCELADO, FALHA, AGENDADO,
  PAGO, ENVIADO, CANCELADO_SEM_SALDO, DEBITADO, PARCIALMENTE_DEBITADO, PARCIALMENTE_PAGO, NAO_DEBITADO,
  AGENDAMENTO_CANCELADO}`。

### 3.2 发 Pix 的 webhook

`PUT /banking/v2/webhooks/pix-pagamento` 注册；回调地址是 **`{webhookUrl}/pix-pagamento`**（OAS
`callbacks` 键 `'{$request.body#/webhookUrl/pix-pagamento}'`），`POST`，请求头同样带
**`x-conta-corrente`**。body 的 schema 是 **`[CallbackPixPagamentoModel]`（数组）**，但官方示例给的是
**单个对象**（`CallbackPixPagamentoChave`）——接入端必须两种都收。对象形如：

```json
{"chave":"01123456000123","codigoSolicitacao":"c42f0787-…","dataHoraMovimento":"2023-09-30T17:34:00.663504",
 "dataHoraSolicitacao":"2023-09-30T17:34:00.527","descricaoPagamento":"Pagamento Pix Teste",
 "endToEnd":"E00416968202309302034aqtneKsYCqs","instituicaoDestinatario":"Banco Inter S.A.",
 "recebedor":{"cpfCnpj":"01123456000123","nome":"João da Silva"},
 "status":"PROCESSADO","tipoMovimentacao":"PAGAMENTO","valor":"0.01"}
```

- `status` 的 schema 枚举是 `EFETIVADO|ERRO|REPROVADO|APROVACAO_EXPIRADA|CANCELADO`，而示例写
  `PROCESSADO` —— 文档自相矛盾（见 Unverified）。
- `recebedor.cpfCnpj` 在 CPF 时**掩码**；用 “dados bancários” 发起的 Pix 会额外带
  `recebedor.codIspb/codAgencia/nroConta/tipoConta`（官方第二个示例 `CallbackPixPagamentoDadosBancarios`）。
- `tipoMovimentacao` 只有 `PAGAMENTO`。
- 回调落点是 `{webhookUrl}/pix-pagamento`（不是裸 URL，也不是 `/pix`）；调用方务必接受“数组或单对象”两种 body。

### 3.3 能否列历史发出的 Pix

- **没有** “列出 Pix 付款” 的端点：`GET /banking/v2/pagamento` 明确是 “coleção de pagamentos de
  **boletos**”（scope `pagamento-boleto.read`），不覆盖 Pix。
- 历史只能：(a) 用 `codigoSolicitacao` 单笔查，窗口 90 天；(b) 从
  `GET /banking/v2/extrato/completo` 的对账单里取（每条 Pix 行带 `endToEndId`，见 §4），可按 90 天窗口
  一直往回翻；(c) 依赖 `pix-pagamento` webhook（实时）。
- 因此 “can_list_history = yes” 指的是**经由对账单**，不是 Pix 专用列表端点。

### 3.4 PF 发出 Pix

PF 没有任何官方 API 或 webhook 报告发出的 Pix。能拿到的只有 App/IB 的收据（§5）与 Open Finance
Accounts（无 e2e，见 §6）。

---

## 4. 对账单（extrato）API

### 4.1 端点与使用者

- `GET /banking/v2/extrato`：简单对账单，`TransacaoSimples` 仅
  `cpmf,dataEntrada,tipoTransacao,tipoOperacao,valor,titulo,descricao` —— **无 e2e**。
- `GET /banking/v2/extrato/exportar`：同一期间的 **PDF**，90 天窗口。
- `GET /banking/v2/extrato/completo`：**富对账单**，scope `extrato.read`。参数
  `dataInicio`、`dataFim`（必填，`YYYY-MM-DD`，**最大 90 天**）、`pagina`（0 起）、
  `tamanhoPagina`（≤10000）、`tipoOperacao ∈ {D,C}`、`tipoTransacao`、`scrollEnabled=true`、
  `scrollId`、header `x-conta-corrente`。
  - 传统分页上限 **10 000 条**；超过用 scroll：每页最多 10 000，**每账户仅一个活跃 scroll**，
    空闲 **6 分钟**自动过期，`hasMore:false` 结束。
  - 响应 `{totalPaginas,totalElementos,ultimaPagina,primeiraPagina,tamanhoPagina,numeroDeElementos,
    transacoes[]}` 或 `{totalElementos,numeroDeElementos,scrollId,hasMore,transacoes[]}`。
- 使用者：**PJ**。PF 没有对账单 API；IB/Super App 只导出文件（§4.4）。

### 4.2 Pix 行字段（`TransacaoCompleta.detalhes` → `DetalhePix`）

顶层行：`idTransacao`、`dataInclusao`、`dataTransacao`、`tipoTransacao`（`PIX` 为枚举值之一）、
`tipoOperacao`（`D` 出 / `C` 入）、`valor`、`titulo`、`descricao`、`numeroDocumento`、`detalhes`。

`DetalhePix`（title “Pix”）：

| 字段 | 含义 | 备注 |
|---|---|---|
| `endToEndId` | Pix 端到端 ID | 例 `E00416968202206201436ghzKRVgnb7A`；2022-11-21 由 `idPix` 改名而来（<https://developers.inter.co/changelog/21/11/2022>） |
| `txId` | QR 码 txid | 2022-11-21 新增 |
| `nomePagador` / `cpfCnpjPagador` | 付款人 | 字段名 2022-11-07 由 `cpfPagador` 改为 `cpfCnpjPagador`（<https://developers.inter.co/changelog/07/11/2022>） |
| `nomeRecebedor` / `cpfCnpjRecebedor` | 收款人 | 同上 |
| `nomeEmpresaPagador` / `nomeEmpresaRecebedor` | 机构名（示例 `Banco Inter`、`CAIXA ECONOMICA FEDEREAL`，原文拼写如此） | — |
| `chavePixRecebedor` | 收款 key（电话/邮箱/文档/EVP） | — |
| `agenciaRecebedor` / `contaBancariaRecebedor` | 收款账号 | — |
| `descricaoPix` | 描述 | — |
| `origemMovimentacao` | 例 `CHAVE` | — |
| `codigoSolicitacao` | 发 Pix 的请求号（出账行） | — |
| `tipoDetalhe` | 例 `COMPLETE` | — |

**`devolucoes` 缺失**：2023-02-16 的 changelog 明说在 “Consultar extrato enriquecido” 的 Pix 对象里
**加入了 `devoluções` 数组**（<https://developers.inter.co/changelog/16/02/2023>），但 2026-12-07 抓到的
`swagger-banking-yaml.yaml` 的 `DetalhePix` 并**没有**该字段。属文档漂移 → Unverified。

### 4.3 历史深度

- 单次查询窗口 **90 天**（OAS description；落地页 “extratos em PDF de até 90 dias”：
  <https://inter.co/empresas/api-banking/>）。
- 可向后翻多久（账户全生命周期？）OAS 未写；IB 的导出上限是 **2 年**（§4.4），API 侧的留存上限未知。

### 4.4 文件导出（PF/PJ）

- PF/MEI：Super App → Saldo → 导出 → “Enviar por e-mail”，收到 **PDF、CSV、OFX**；IB → Conta Digital →
  Extrato → Exportar → PDF/CSV/OFX。可查 **最长 2 年**（起止日期之间）
  <https://ajuda.inter.co/conta-digital-pessoa-fisica-e-mei/como-acessar-o-extrato-da-conta-digital-pf-kids-ou-you>。
- PJ：IB → Conta Digital → Extrato → Período → Exportar；同样 **2 年**上限
  <https://ajuda.inter.co/conta-digital-pessoa-juridica/como-acessar-o-extrato-da-conta-digital-pj>。
- 这些 CSV/OFX/PDF 是否带 `endToEndId`：未发布 → Unverified。

---

## 5. 收据（comprovante）

### 5.1 获取与分享

- App（PF 与 PJ 同流程）：Saldo → 点交易 → 底部 **“Ver comprovante”**。
  PF：<https://ajuda.inter.co/conta-digital-pessoa-fisica-e-mei/como-emitir-o-comprovante-de-uma-transacao-realizada>；
  PJ：<https://ajuda.inter.co/conta-digital-pessoa-juridica/como-emitir-o-comprovante-de-uma-transacao-realizada-na-conta-pj>。
- Pix 收据专页：<https://ajuda.inter.co/pix/como-emitir-o-comprovante-de-um-pix>。
- 分享：“Você poderá compartilhar o comprovante por WhatsApp, e-mail ou através de outros aplicativos
  instalados.”（<https://ajuda.inter.co/pix/como-faco-um-pix-pela-conta-pf>）——走系统分享面板，
  **文档没有说导出的是图片还是 PDF**。
- IB：“Conta Digital → **Comprovante 2ª via** → 选交易 → 点旁边的 **PDF** 图标”
  ——IB 明确产出 PDF；是否有文本层未说明。
- 收据可追溯至 **2017**，但必须**按 3 个月为一段**检索（同两条帮助页原文：
  “Está disponível os comprovantes a partir de 2017, mas você deve fazer a busca de 3 em 3 meses.”）。
- 是否自动邮件发送收据：帮助中心没有此类页面 → unknown（分享到 e-mail 是手动的）。

### 5.2 E2E 标签与版式（在仓库 `docs/research/receipt-layouts.md` 基础上核验 + 扩展）

仓库已有结论（`receipt-layouts.md` §2.7）：标签 **`ID da transação`**，标签单独一行、值在下一行，
值形如 `E00416968202506032251xxxxxxxxxxx`；日期 `Terça, 03/06/2025`；时间 `19h51`；金额在标题下
`R$ 58,00`；双方块顺序为先 `Quem recebeu` 后 `Quem pagou`；来源为 4 份 OCR 样本（`ocr` 级）。

本次**核验**：Inter 自己的帮助页在教用户找客服时写 “apresentando o comprovante com o **‘ID da
transação’**”，标签名与仓库一致。**扩展**：

1. 载体不止截图：IB 的 “Comprovante 2ª via” 明确给 **PDF**（图标即 “PDF”）。仓库说的“未见文本层 PDF”
   应理解为“未见公开的文本层 PDF 样本”，而不是“没有 PDF”。
2. 分享面：App 支持系统分享（WhatsApp/邮件/其它 App），因此 DREX 可能收到**图片或 PDF 两种**
   [推断：分享载体未在文档中写明]。
3. 时间窗口：IB 2ª via 只能按 **3 个月** 分段查，2017 年起 —— 批量补历史时这是硬约束。
4. 公开真实样本：GitHub `Davidamascen07/Projeto-extractor-ocr` 的
   `data/processed/comprovantes_estruturados.json` 收有 `comprovante_015/023/049/084.jpg`
   （<https://github.com/Davidamascen07/Projeto-extractor-ocr/blob/main/extrator-comprovantes-ocr/data/processed/comprovantes_estruturados.json>），
   是**第三方公开的截图**，不是 Inter 官方发布的样本；官方帮助中心没有 PDF/图片样张。
5. OCR 陷阱（保留仓库结论）：`E00416968…` 的 `0` 常被读成 `O`；标签命中后应先做 `O/o/D/Q→0`、
   `I/l/i→1`、`S/s→5`、`B→8` 的数字纠正再套 CONTRACT 正则。

---

## 6. Open Finance

- **是数据转输方（transmitter）**，且 PF 与 PJ 各有独立授权服务器：
  - `Banco Inter PF` → `https://auth-openfinance.bancointer.com.br/of-auth/realms/inter-pf`，
    ApiFamilyType 含 `accounts`、`credit-cards-accounts`、`customers-personal`、`consents`、
    `payments-pix`、`payments-consents`、`enrollments` 等。
  - `Banco Inter PJ` → `…/realms/inter-pj`，含 `accounts`、`customers-business`、`payments-pix`、
    `payments-pix-recurring-payments`、`payments-consents` 等。
  - 来源：Open Finance 官方目录
    <https://data.directory.openbankingbrasil.org.br/participants>（按 `RegistrationId=00416968` 过滤；
    `Status=Active`，`SupportsDCR=true`，`SupportsRedirect=true`）。
- 客户端侧也有官方说法：“O recurso está disponível para clientes PF, MEI e PJ”，并且用户可以把 Inter
  的数据分享给别的机构（即 Inter 作为转输方）
  <https://ajuda.inter.co/open-finance/como-compartilhar-dados-pelo-open-finance-na-conta-pf>。
- **Accounts API 不带 e2e**：仓库 `docs/research/open-finance-accounts-api.md` 已核实；原始依据是官方
  spec 2.5.1：`AccountTransactionsData` 没有 `endToEndId`，只有机构自定义的 `transactionId`；`PIX` 只能靠
  `type` + `creditDebitType` 识别，对手方有 `partieCnpjCpf` / `codeISPB` 但**没有姓名**
  （<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml>）。
  因此 Open Finance 能补“金额+日期+对手方证件”，补不了 e2e。

支持 Inter 的聚合商（有开发者 API 的）：

| 聚合商 | 是否支持 Inter | 证据 |
|---|---|---|
| **Pluggy** | 是，`Inter` 行 `Pessoal, Empresarial`，Accounts/Transactions/Credit Cards/Investments 全绿 | <https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage> |
| **Klavi** | 是，`077 Banco Inter Dados PF (NATURAL)`、`1077 Banco Inter PJ (LEGAL)` | <https://docs.klavi.ai/connect/participant-institutions> |
| **Openi** | 是，Inter 页写明 “contas PJ e PF”，Open Finance | <https://openi.com.br/integracoes/inter> |
| **Belvo** | **否**：其 “Bancos Brasil” OFDA 机构表没有 Inter（BB、Bradesco、Caixa、Itaú、Nubank、Sicoob、Sicredi、Safra、XP… 均列出） | <https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions> |
| **Celcoin** | unknown：其公开文档只把用户指向 Open Finance 官方参与列表，未给自家覆盖清单；`/itp/v2/participants/brands` 匿名调用 404 | <https://suporte.celcoin.com.br/hc/pt-br/articles/8014476762651> |

---

## 7. 成本与摩擦（仅按已发布内容）

- **PJ 账户免费**（“Conta PJ 100% gratuita”“Pix gratuito e ilimitado”）
  <https://inter.co/empresas/conta-digital/pessoa-juridica/>。
- **API Pix 集成免费**：“A integração da API Pix é gratuita e a tarifação dos recebimentos por ela são
  de baixo custo.” 收款单价未发布 <https://inter.co/empresas/api-pix/>。
- **API Banking 价格未发布**；落地页只有 “Taxas competitivas”，没有价目/最低合同/调用费
  <https://inter.co/empresas/api-banking/>。→ cost_notes 只能写到这一层。
- **人工审批**：创建集成后进入 “Em validação”，期间不能再建新集成，结束发邮件；**没有公布 SLA/时长**。
- **证书生命周期**：1 年；到期前 90 天可续；过期状态 “Expirado” 可能停用；取消不可逆
  <https://developers.inter.co/docs/introducao/como-renovar-uma-integracao>。
- **沙箱时间窗**：工作日 8:00–20:00；其余时间不可用（测试集成与联调都会受影响）。
- **没有按调用计费的公开价格**；也没有公开的最低合同/月费。

---

## 8. DREX 需要做什么（按机构）

### 8.1 今天可用的最佳路径

- **PJ（公司账户）**：直连 Inter API Banking。
  - 回填：`GET /banking/v2/extrato/completo`，按 ≤90 天窗口切片，传统分页或 scroll（每账户一个
    scroll，6 分钟空闲过期），取 `tipoTransacao=PIX` 的行。
  - 实时：`PUT /banking/v2/webhooks/pix-pagamento` + mTLS 回调 + `endToEnd` 入库；漏收用
    `GET …/callbacks?endToEnd=…` 补 payload，或 `POST …/callbacks/retry`。
  - 发出 Pix 单笔核对：`GET /banking/v2/pix/{codigoSolicitacao}`（90 天）。
- **PF（个人账户）**：没有官方 API。
  - 数据面：接一家支持 Inter 的 Open Finance 聚合商（Pluggy/Klavi/Openi），用 Accounts API 拿
    金额/日期/对手方证件（**无 e2e、无姓名**）。
  - 身份面：只能靠收据（App 分享的图片/PDF，或 IB “Comprovante 2ª via” PDF）里的
    `ID da transação`。

### 8.2 工程工作项（可直接拆票）

1. **mTLS 传输层**：支持每主机客户端证书（`.crt` + `.key`，可带 passphrase），域名
   `cdpj.partners.bancointer.com.br` / `cdpj-sandbox.partners.uatinter.co`；证书 1 年轮换，加到期告警
   （提前 90 天可续）。
2. **OAuth 取 token**：`POST /oauth/v2/token`，`client_credentials` + 空格分隔 scopes，
   token 60 分钟、5 次/分钟；按 scope 分组缓存（`extrato.read` / `pagamento-pix.read` /
   `webhook-banking.read` / `webhook-banking.write` / `pix.read` / `webhook.write`）。
3. **对账单 puller**：`GET /banking/v2/extrato/completo`，90 天切片 + `scrollEnabled`，header
   `x-conta-corrente`（多账户时；文档正文的 curl 示例写的是 `x-inter-conta-corrente`，两者都要兼容）。
   映射 `DetalhePix`：`endToEndId→e2e_id`、`tipoOperacao(C/D)→direction`、`valor`、
   `dataTransacao`、`nomePagador/nomeRecebedor`、`cpfCnpjPagador/cpfCnpjRecebedor`、
   `nomeEmpresaPagador/nomeEmpresaRecebedor`、`chavePixRecebedor`、`agenciaRecebedor`、
   `contaBancariaRecebedor`、`codigoSolicitacao`、`txId`。
   注意：`devolucoes` 在当前 OAS 缺失（changelog 说 2023 年加过）——按可选字段处理，缺失不报错。
4. **`pix-pagamento` 回调接收器（非 BCB 信封）**：扁平对象（数组元素）、`endToEnd`（不是 `endToEndId`）、
   `recebedor{cpfCnpj,nome,codIspb,codAgencia,nroConta,tipoConta}`、`status`
   （`EFETIVADO|ERRO|REPROVADO|APROVACAO_EXPIRADA|CANCELADO`，示例却给 `PROCESSADO`，需容错）、
   `tipoMovimentacao=PAGAMENTO`、`valor` 为字符串；路径 **`{webhookUrl}/pix-pagamento`**，带
   `x-conta-corrente` 头；body 按 schema 是数组、官方示例是单对象，两种都收。
5. **回调鉴权**：TLS 1.2+；用 IB 下载的 `ca.crt` 作为 `ca` 校验客户端证书并要求 `client.authorized`，
   否则 401；可选按官方 IP 列表在防火墙放行；**没有 HMAC/签名头**可验。
6. **回调补漏**：`GET /banking/v2/webhooks/pix-pagamento/callbacks?dataHoraInicio&dataHoraFim&endToEnd`
   （分页 10–50）落库 + `POST …/callbacks/retry`（≤50 个 `codigoSolicitacao`）；幂等键用 `endToEnd`。
7. **收款侧 API Pix（可选/后续）**：`PUT /pix/v2/webhook/{chave}`（204，https 强制）+ 回调
   `{webhookUrl}/pix`，体 `{"pix":[…]}`，多一个 `pagador{nome,cpfCnpj 掩码}` 和 header
   `x-conta-corrente`；轮询 `GET /pix/v2/pix`（`inicio/fim`，页大小 ≤1000）与 `GET /pix/{e2eId}`。
   注意它**只保证返回 Cob/CobV/IBPJ 的收款**，普通 key 收款是否出现未知；`webhook.read/write`。
8. **收据解析**：标签 **`ID da transação`**（值在下一行）、日期 `Terça, 03/06/2025`、时间 `19h51`、
   金额 `R$ 58,00`；先做 OCR 数字纠正（`O→0` 等）再套 CONTRACT 的 e2e 正则；PDF（IB）与图片
   （App 分享）两条入口都要；IB 2ª via 只能按 3 个月窗口查（2017 起）。
9. **PF 聚合商适配器**：接 Pluggy（或 Klavi/Openi）的 Open Finance connector；把 Accounts
   `transactions` 映射到 canonical item 时，`transactionId` **不能**当 e2e；只填金额/日期/方向/
   `partieCnpjCpf`/`codeISPB`，e2e 留空等收据补齐（与仓库 Open Finance 研究结论一致）。
10. **不要做**：不要假设 `GET /banking/v2/pagamento` 能列 Pix（它是 boleto）；不要假设
    `GET /webhook`（无后缀）存在；不要用 `GET /banking/v2/extrato`（无 e2e）；不要把 `x-conta-corrente`
    当 query 参数。

---

## Unverified

1. `GET /pix/v2/pix` 的**最大时间窗口**（OAS/文档未写）与收款数据**留存期限**。
2. 普通“别人向你的 key 转账”的 Pix 是否出现在 `GET /pix`（文档只承诺 Cob/CobV/IBPJ 来源）。
3. `DetalhePix.devolucoes` 当前是否存在：2023-02-16 changelog 说已加入，2026-12-07 OAS 无此字段。
4. `pix-pagamento` 回调 `status` 的真实枚举：schema 为 `EFETIVADO|ERRO|REPROVADO|APROVACAO_EXPIRADA|CANCELADO`，
   官方示例为 `PROCESSADO`；同一回调的 body 在 schema 里是数组、在示例里是单对象。
5. MEI 能否创建 API 集成（文档只说 “cliente Inter PJ”；MEI 在 Inter 属 PJ 体系，但无明文）。
6. 生产凭据的审批时长（无 SLA/公开数据）。
7. API Banking 的定价/最低合同（只有 “Taxas competitivas”，无价目）。
8. IB “Comprovante 2ª via” PDF 是否带文本层；App 分享的载体是图片还是 PDF。
9. Inter 是否自动把收据发到注册邮箱（未找到任何相关帮助页）。
10. PF/PJ 导出的 CSV/OFX/PDF 对账单是否包含 `endToEndId`。
11. 回调 mTLS 所用 `ca.crt` 的签发 CA 名称/证书链（只知从 IB “Certificado Webhook” 下载）。
12. 文档正文 curl 示例使用 `x-inter-conta-corrente`、参数定义使用 `x-conta-corrente`，服务端实际接受哪个/是否都接受。
13. Celcoin 对 Inter 的覆盖（公开文档未给清单，匿名 API 404）。
14. Inter 的 Payments API（Open Finance `payments-pix`）能否被第三方 ITP 用于“代发并回传 e2e”——
    目录里存在该 API family，但接入方需具备 ITP 资格，超出本次范围。
