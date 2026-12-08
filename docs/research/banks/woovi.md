# Woovi（OpenPix）— DREX 兼容性侦察

- 调研日期：2026-12-07
- 对象：Woovi（原 OpenPix）作为账户持有人实际开户的支付机构（IP），只回答 DREX 需要的 Pix 入账、出账、对账单、收据、Open Finance、成本与接入路径。
- 方法：优先读官方开发者门户（`developers.openpix.com.br`）、门户渲染的完整 OpenAPI（`redocusaurus/plugin-redoc-1.yaml`）、Woovi 官网/帮助中心/变更日志、Banco Central 的 Pix 参与者 CSV、Open Finance Brasil 官方目录（`data.directory.openbankingbrasil.org.br`）。文档正文用 reader/`curl` 抓取；截图用 `tesseract -l por` OCR；未使用任何凭证，也未调用生产业务接口。对本机 `curl` 生产 API 的探测被 Cloudflare 机器人挑战拦截（HTTP 403 `Just a moment...`），因此端点是否在线只以官方 OpenAPI/文档为准。
- 证据等级：`doc` = 官方文档或 OpenAPI；`bcb` = Banco Central 官方文件；`site` = 官方营销/帮助页；`ocr` = 官方页面截图 OCR；`inference` = 由已引用事实推导，本文会标明。

**一句话答案。** Woovi 不提供 Banco Central 标准 API Pix：它自己的 FAQ 明确说“A API da Woovi é a mesma API Pix do Banco Central? Não.”（[Woovi API Pix 页](https://woovi.com/pix/api-pix/)）。它提供的是自有 Pix API（AppID 头、`/api/v1/charge`、`/api/v1/transaction`、`/api/v1/payment`、`/api/v1/webhook`），仅面向 **CNPJ 企业账户**；个人只能作为 Woovi BaaS 合作方的白标客户存在。收单侧 webhook 的 e2e 在 `pix.endToEndId`，出账 webhook 的 e2e 在 `transaction.endToEndId`；没有 BCB 的 `GET /pix`，最接近的是 `GET /api/v1/transaction`（100 条/页，无公开最大时间窗）；`GET /api/v1/statement` 只有 ledger 字段，不带 e2e、不带对手方。

---

## 1. 身份

### 1.1 法律主体、ISPB、银行代码

账户持有人面对的是同一家支付机构，品牌从 OpenPix 改为 Woovi：

| 项目 | 值 | 来源 |
|---|---|---|
| 品牌 | **Woovi**（开发者文档仍大量使用旧品牌 **OpenPix**） | [developers.openpix.com.br](https://developers.openpix.com.br/)；[Woovi 首页](https://woovi.com/) |
| BCB 参与者名 | **WOOVI IP LTDA.** | [BCB Pix 参与者 CSV（2026-12-07）](https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv)，行 `845;WOOVI IP LTDA.;54811417;54.811.417/0001-63;...` |
| 合同主体名 | **WOOVI INSTITUIÇÃO DE PAGAMENTO LTDA.**（合同末尾又出现 **WOOVI INSTITUIÇÃO DE PAGAMENTO S.A.**，同一 CNPJ） | [Termo de abertura de conta](https://woovi.com/politicas/termos/) |
| CNPJ | **54.811.417/0001-63** | BCB CSV 与合同、官网页脚一致（[Woovi 变更日志页脚](https://woovi.com/changelog/novo-comprovante-em-pdf/)） |
| ISPB | **54811417** | BCB CSV；本地快照 `server/data/participants.json` 亦为 `WOOVI IP LTDA.` / 54811417 |
| 银行代码（COMPE） | **694** | [Woovi 首页](https://woovi.com/)：“Nosso código bancário é 694”；[Quem somos](https://woovi.com/quem-somos/)：“Instituição 694” |
| 机构类型 | Instituição de Pagamento（IP），**不是银行**；账户为支付账户（conta de pagamento） | BCB CSV 的 `Tipo de Instituição=Instituição de Pagamento`；合同第 2 条 |
| Pix 参与方式 | **SPI Direta**、Pix **Facultativa**、Modalidade **Provedor de Conta Transacional**、ITP **Não**、FSS **Não** | BCB CSV 同行：`Direta;Facultativa;Provedor de Conta Transacional;Não;Não` |
| BCB 授权 | `Autorizada pelo BCB = Sim` | 同上 |

说明：

- 只有一个 ISPB。BCB CSV 中 `WOOVI` 仅此一行；不存在第二个 Woovi/OpenPix ISPB。`participants.json` 也只有 `54811417`。
- 合同正文自称 “WOOVI INSTITUIÇÃO DE PAGAMENTO LTDA.”，但附件抬头又写 “WOOVI INSTITUIÇÃO DE PAGAMENTO S.A.”；BCB 登记名是 “WOOVI IP LTDA.”。三者共用 CNPJ 54.811.417/0001-63。DREX 归一化时应以 **ISPB 54811417** 和 **CNPJ 54.811.417/0001-63** 为准，名称做别名处理（`WOOVI IP LTDA.`、`WOOVI INSTITUIÇÃO DE PAGAMENTO LTDA.`、`WOOVI INSTITUIÇÃO DE PAGAMENTO S.A.`、`OPENPIX`）。
- Woovi 自称“participante direto da rede Pix”（[首页](https://woovi.com/)），BCB CSV 的 `Tipo de Participação no SPI = Direta` 与此一致。
- `E…` 前缀中的 8 位是**付款方 PSP 的 ISPB**，不能据此反推收款账户所属机构；本文所有 ISPB 均取自 BCB CSV / 仓库快照。

### 1.2 客群：企业为主，个人只能经 BaaS 合作方

- **直接开户：仅企业（CNPJ）。** 合同把 `USUÁRIO` 定义为“pessoa jurídica”，要求“CNPJ válido e ativo”，并写明“Para utilizar os Serviços, o Usuário deve ser uma pessoa jurídica devidamente constituída e registrada, com sede ou estabelecimento no Brasil”（[Termo](https://woovi.com/politicas/termos/)）。官网只卖“Conta PJ”（[Conta Woovi](https://woovi.com/virtual-account/)）。
- **个人（PF）：只能作为 BaaS 合作方的白标客户。** Woovi 的 BaaS 页写明合作方可以“Criar contas digitais — Contas PJ e PF para seus clientes, abertas por API ou link de KYC, com a marca do seu produto na frente”，并明确“Contas PJ para empresas com CNPJ ativo e contas PF para pessoas físicas”（[BaaS](https://woovi.com/baas/)）。账户仍开在 Woovi（IP），但客户关系、API 和 webhook 由合作方提供；Woovi 不向个人直销。
- **MEI：** 有 CNPJ，理论上可按企业账户开户；但官方没有单独声明支持 MEI，本文标记为未确认（见 Unverified）。
- **BaaS 是唯一能触达 PF 账户的路径**，且需要商务合同（见 §7）。**JSON 里 `segments.personal=false` 的含义是：Woovi 不向个人直销，个人不能直接拿到 Woovi 的 AppID/API；BaaS 合作方名下的 PF 账户另计。**

---

## 2. Banco Central API Pix（收单侧）

### 2.1 是否提供 BCB 标准 API Pix

**不提供。** 这是 Woovi 自己写明的：

> “A API da Woovi é a mesma API Pix do Banco Central? **Não.** O Banco Central publica a especificação da API Pix do arranjo. Para usar a API da Woovi, sua empresa integra os endpoints, a autenticação e os eventos descritos na documentação da Woovi.”
> — [woovi.com/pix/api-pix](https://woovi.com/pix/api-pix/)

OpenAPI 共 **87 条路径**，没有 BCB API Pix 的 `/cob`、`/cobv`、`/pix`、`PUT /webhook/{chave}`，也没有 OAuth2 的 `/oauth/token`（[OpenAPI YAML](https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml)，`info.version 1.0.0`）。全部是自有资源：`charge`、`transaction`、`payment`、`withdraw`、`transfer`、`webhook`、`receipt`、`statement`、`subaccount` 等。

**对 DREX 的含义：** 不存在“发一个标准 `PUT /webhook/{chave}` 就能收全部 Pix”的路径，也不存在 BCB 的 `pix[]` 回调体。必须写 Woovi 适配器（§8）。

### 2.2 提供给谁、如何拿到凭证

- **谁：** 只有已开户的企业（CNPJ）。个人没有直接 API（§1.2）。BaaS 合作方拿到的是同一套 API，用于其白标账户。
- **凭证形态：** 不是 OAuth2，也不是 mTLS。每个应用有一个 **AppID**，放在 HTTP 头 `Authorization: <AppID>`（无 `Bearer` 前缀）：

  ```
  curl https://api.openpix.com.br/api/v1/charge \
    -H 'Authorization: SEU_APPID_AQUI'
  ```
  来源：[Começando a Integração](https://developers.openpix.com.br/docs/apis/getting-started-api)。

- **获取步骤（平台，非网银）：**
  1. 用 CNPJ 注册并激活企业账户（conta de pagamento/virtual）。平台在“Contas → Criar Conta Agora”提交，官方称 **最多 48 小时** 审核开户（[Conta Woovi](https://woovi.com/virtual-account/)；[FAQ Conta Virtual](https://developers.openpix.com.br/docs/faq/faq-virtual-account)）。
  2. 以有权限的用户进入 **Admin → API/Plugins → Nova API/Plugin**。
  3. 选择类型 **API**（后端）或 **Plugin**（前端），命名并保存。
  4. 生成时要求 **双因素认证（2FA）**。
  5. 复制 **AppID**，放入后端 `Authorization` 头。
  来源：[Começando a Integração](https://developers.openpix.com.br/docs/apis/getting-started-api)。

- **同页安全要求：** 所有请求必须 HTTPS；不要缓存 IP 或证书（“Os IPs e certificados dos servidores backend da API mudam constantemente”）；AppID 可创建多个、可停用（同上）。

- **“Scopes”实际是应用权限名，不是 OAuth scope。** OpenAPI 的每个操作带 `x-required-scope`（71 处），例如 `TRANSACTION_GET_LIST`、`TRANSACTION_GET`、`STATEMENT_GET`、`PAYMENT_POST`、`PAYMENT_GET_LIST`、`WEBHOOK_POST`、`SUBACCOUNT_STATEMENT_GET`；`POST /api/v1/application` 的请求体可传 `application.scopes`（示例 `["CHARGE_POST","CHARGE_GET"]`），并且“When provided, checkScopes will be enabled automatically”；若公司开启了 `APPLICATION_SCOPES_REQUIRED` 特性，则 `scopes` 必填（[OpenAPI `application`](https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml)）。应用对象还返回 `clientId`、`clientSecret`、`appID`、`scopes`，但文档没有给出用 `clientId/clientSecret` 换 token 的端点。

- **证书：** 文档未要求客户端证书/mTLS；认证就是 AppID 头 + HTTPS。getting-started、API 参考与 webhook 文档都没有客户端证书、CA 或双向 TLS 的步骤（[Começando](https://developers.openpix.com.br/docs/apis/getting-started-api)；[API 参考](https://developers.openpix.com.br/api)）。官方只在“bancos suportados/银行集成”文档里讨论银行侧的 mTLS 证书，与 Woovi 自己的 API 无关。

- **Sandbox：** 有独立环境，需重新注册，凭据与生产不互通：
  - 控制台：`https://app.woovi-sandbox.com/`
  - API：`https://api.woovi-sandbox.com/`
  - 来源：[Ambiente de teste](https://developers.openpix.com.br/docs/intro/test-environment)；[API 参考开头](https://developers.openpix.com.br/api)。
  - Sandbox 的 webhook 签名公钥可匿名获取：`GET https://api.woovi-sandbox.com/api/v1/webhook/public-keys`，实测 200，返回 `{"public_keys":[{"key_identifier":"7c8efa…","is_current":true,"key":"-----BEGIN PUBLIC KEY-----…"}]}`（[公开密钥文档](https://developers.openpix.com.br/docs/webhook/seguranca/webhook-sandbox-public-key)）。

### 2.3 Webhook 注册

两种方式：

1. **平台：** Admin → API/Plugins → **Novo Webhook**；字段 **Nome、Ativo、Evento、URL、Ação**（Ação = “chamar api” 或 “enviar email”）。选“chamar api”时：
   - `url` 必填，且“necessário ser uma url válida e disponível para um teste de chamada no momento de salvar”（保存时会做一次测试调用）；
   - `authorization` 可选。
   来源：[Criando um webhook…](https://developers.openpix.com.br/docs/webhook/platform/webhook-platform-api)。

2. **API：** `POST /api/v1/webhook`，请求体：

   ```json
   {"webhook":{"name":"webhookName","event":"OPENPIX:CHARGE_CREATED",
               "url":"https://mycompany.com.br/webhook","authorization":"openpix",
               "isActive":true}}
   ```
   `event` 省略时默认 `OPENPIX:TRANSACTION_RECEIVED`。来源：[OpenAPI `POST /api/v1/webhook`](https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml)。

   **路径不一致（踩坑）：** 同一篇 API 教程的示例用的是 `POST https://api.openpix.com.br/api/openpix/v1/webhook`（旧前缀 `/api/openpix/v1`），而 OpenAPI 与 Redoc 写的是 `/api/v1/webhook`（[教程](https://developers.openpix.com.br/docs/webhook/api/webhook-api) vs [OpenAPI](https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml)）。生产 curl 被 Cloudflare 拦截，未能实测哪条生效；DREX 适配器应把两条都列为候选并记录 404/401。

   - 每个事件最多 **25 个 endpoint**（[woovi.com/pix/webhook](https://woovi.com/pix/webhook/) 的 FAQ）。
   - 平台可对单条交易点 **“Reenviar Webhook”** 手动重试（[FAQ Transações](https://developers.openpix.com.br/docs/faq/faq-transactions)）。

### 2.4 回调如何认证

不是 mTLS；是 **多种可选机制并存（mixed）**：

| 机制 | 细节 | 来源 |
|---|---|---|
| 自定义头/密码 | 创建 webhook 时 `authorization` 字段会作为请求头 `Authorization` 发给你的端点；平台还允许在“Cabeçalhos HTTP”里加任意自定义头（3 个标准头不可改） | [platform webhook](https://developers.openpix.com.br/docs/webhook/platform/webhook-platform-api)；[webhook-headers](https://developers.openpix.com.br/docs/webhook/webhook-headers)；官方示例代码 `ctx.headers.authorization === webhookSecret`（[GitHub](https://github.com/Open-Pix/node-backend-integration/blob/master/src/webhook/webhookPost.ts)） |
| HMAC-SHA1 | 每个 webhook 有独立 **Secret Key**（平台 Webhook 详情里查看）；请求头 **`X-OpenPix-Signature`** = `base64(HMAC-SHA1(body, secret))` | [Validando HMAC-SHA1](https://developers.openpix.com.br/docs/webhook/seguranca/webhook-hmac) |
| RSA-SHA256 | 所有请求还带 **`x-webhook-signature`** = `base64(RSA-SHA256(payload, Woovi 私钥))`；用平台公钥验证（`sha256WithRSAEncryption`，RSA 2048）；Sandbox 与生产各用各的密钥 | [Validando SHA 256](https://developers.openpix.com.br/docs/webhook/seguranca/webhook-signature-validation)；[Sandbox 公钥](https://developers.openpix.com.br/docs/webhook/seguranca/webhook-sandbox-public-key) |
| IP allowlist（可选，不推荐） | `GET /api/v1/webhook/ips` 返回 IP 列表（示例 `189.51.60.9`、`138.97.124.129`、`177.71.136.66`）；官方明确“IPs 可能随时变化”“**不**推荐用固定 IP 防火墙”，建议用 HMAC/Header 密码/公钥 | [Webhook IPs](https://developers.openpix.com.br/docs/webhook/seguranca/webhook-ips)；[OpenAPI `/api/v1/webhook/ips`](https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml) |

**没有 mTLS，也没有客户端证书。**

### 2.5 重试与超时

- **8 次尝试**（文档原文 “São feitas 8 tentativas de chamada do webhook”；表格给出 8 个间隔 `10 * 2 ^ tentativa` 秒）：10、20、40、80、160、320、640、1280 秒。
- 触发条件：HTTP **> 400**、URL 不可用、Woovi 内部错误。全部失败后不再自动重试；平台可手动重发。
- 来源：[Regras de Retentativa](https://developers.openpix.com.br/docs/webhook/webhook-retry)。
- **超时 100 秒**：你的端点 100 秒内不响应，Woovi 取消该次请求（[Timeout](https://developers.openpix.com.br/docs/webhook/webhook-timeout)）。
- 营销页说“7 次重发”，与文档的 8 次不一致（[woovi.com/pix/webhook](https://woovi.com/pix/webhook/)）。以开发者文档的 8 次为准，但 DREX 不应依赖次数。
- `Transaction` 资源里有 `webhookSent` 数组，按最近优先记录每次投递的 `{event:{status,time}, isRetry}`，可用于对账（[OpenAPI `Transaction`](https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml)）。

### 2.6 与 BCB 标准回调体的差异

BCB 标准是 `{"pix":[{endToEndId, valor, horario, txid?, chave?, infoPagador?, devolucoes?}]}`。Woovi 的回调是**完全不同的自有信封**，逐项差异如下（均来自 OpenAPI 与官方示例页）：

1. **没有 `pix` 数组。** 收单回调是单个对象：`{event, charge, pix, company, account, refunds}`（[交易收到示例](https://developers.openpix.com.br/docs/webhook/examples/webhook-transaction-received)）。
2. **`event` 字段承载事件名**（BCB 回调没有 `event`）：`OPENPIX:TRANSACTION_RECEIVED`、`OPENPIX:CHARGE_COMPLETED`、`OPENPIX:TRANSACTION_REFUND_RECEIVED`、`OPENPIX:MOVEMENT_CONFIRMED`、`OPENPIX:MOVEMENT_FAILED`、`OPENPIX:MOVEMENT_REMOVED` 等（[事件类型](https://developers.openpix.com.br/docs/webhook/webhook-events-type)；[OpenAPI `WebhookEventEnum`](https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml)）。
3. **e2e 在 `pix.endToEndId`**，不是数组项的 `endToEndId`；OpenAPI 的 callback schema 还允许 `pix.raw.endToEndId`。`Transaction` 资源同时有 `endToEndId` 和 **`endToEndID`**（大写 D）两个键，解析时必须两者都认（[OpenAPI `Transaction`](https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml)）。
4. **金额是整数分**：`pix.value` / `charge.value` 以 **centavos** 表示（示例 `1000` = R$ 10,00），不是 BCB 的十进制字符串 `valor`；`pix.raw.valor` 才保留 BCB 风格的字符串（callback schema）。
5. **时间是 ISO 8601**：`pix.time`（示例 `2024-10-11T18:32:04.840Z`），不是 `horario`；`pix.raw.horario` 才保留原始值。
6. **付款人是结构化对象**：`pix.payer` = `{name, taxID:{taxID,type}, email?, phone?, correlationID?, address?}`，不是 `infoPagador` 自由文本；`infoPagador` 另有一个字符串字段（示例 “OpenPix testing”）。
7. **txid 在 `charge.transactionID`**（也出现在 `pix.charge.transactionID` / `pix.transactionID`），不是根级 `txid`；收款 key 在 `charge.pixKey`（退款回调的 `pix.pixKey`），不是 `chave`。
8. **没有 `devolucoes[]` 数组。** 退款是单独事件 `OPENPIX:TRANSACTION_REFUND_RECEIVED`，载荷 `pix.endToEndId` 是退款 e2e（`D…`），并带 `pix.partial: true|false`；示例里 `refunds: []` 通常为空。退款也可通过 `/api/v1/refund` 资源单独查询（[退款载荷](https://developers.openpix.com.br/docs/webhook/examples/webhook-refund-payload)）。
9. **同一“收到 Pix”有两种形态：** 有 charge 时是完整的 `charge + pix`；无 charge 的“Pix avulso”示例里 `pix` 甚至没有 `endToEndId`（文档示例不完整），只有 `time/value/transactionID/infoPagador/customer/payer`（[Pix Avulso](https://developers.openpix.com.br/docs/webhook/examples/webhook-detched-payload)）。DREX 必须容忍 `pix.endToEndId` 缺失，并回退到 `GET /api/v1/transaction` 按 `transactionID` 补。
10. **出账回调是第三套信封：** `{event, payment, transaction, error?}`，e2e 在 `transaction.endToEndId`，不是 `pix.*`（[Pagamentos 载荷](https://developers.openpix.com.br/docs/webhook/examples/webhook-payment-payload)）。
11. **路径后缀：** 无固定后缀；URL 完全由你在创建 webhook 时指定（可以是任意 HTTPS 路径），没有 BCB 的 `/pix` 约定。
12. **签名头是 Woovi 专有：** `X-OpenPix-Signature`（HMAC-SHA1）+ `x-webhook-signature`（RSA-SHA256），不是 BCB 的 mTLS 模型。
13. **字段类型不一致：** callback schema 里 `pix.value` 声明为 `string`，但所有示例都是 number；`Transaction.status` 的描述写成 “Pix Transaction type”，而它的 enum 是 `CREATED/CONFIRMED/REFUNDED/PARTIAL_REFUND/IN_PROCESSING/REJECTED`；`Transaction.type` 的 enum 才是 `PAYMENT/WITHDRAW/REFUND/FEE/INTERNAL_TRANSFER/BALANCE_BLOCK/BALANCE_UNBLOCK/REVERSAL`（[OpenAPI](https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml)）。解析时不要按字段名想当然。

### 2.7 有没有 `GET /pix` 轮询、最大时间窗、保留期

- **没有 `GET /pix`。** 最接近的账户级列表是 **`GET /api/v1/transaction`**：
  - 查询参数：`start`、`end`（RFC 3339）、`charge`、`pixQrCode`、`withdrawal`、`hasWebhook`、`type`、`skip`、`limit`；
  - 单页上限 **100 条**，用 `pageInfo.skip + pageInfo.limit` 翻页；
  - 返回 `transactions[]`，每项是 `Transaction`（含 `endToEndId`/`endToEndID`、`value`、`time`、`payer`、`customer`、`charge`、`withdraw`、`webhookSent`）。
  来源：[OpenAPI `/api/v1/transaction`](https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml)；[分页教程](https://developers.openpix.com.br/docs/transaction/transaction-how-to-paginate-api)。
- **最大时间窗：** OpenAPI 与分页文档都**没有**给出 `start`/`end` 的最大跨度或保留上限（只有“100 条/页”）。→ `unknown`。
- **保留期：** 合同只承诺“Será disponibilizado o acesso às Transações realizadas pelo período mínimo de **12 (doze) meses**”（[Termo](https://woovi.com/politicas/termos/)）。API 是否也只保留 12 个月、或更久，文档未说。→ API 保留期 `unknown`；合同下限 12 个月。

---

## 3. 账户持有人发出的 Pix（Pix Out）

### 3.1 发起方式与 e2e

Woovi 有三条出账路径，只有前两条明确带 e2e：

| 路径 | 端点/字段 | 是否带 e2e | 来源 |
|---|---|---|---|
| **Pix 付款请求（Pix Out）** | `POST /api/v1/payment`；body `{type:"PIX_KEY"\|"QR_CODE"\|"MANUAL"\|"BOLETO", value, destinationAlias, destinationAliasType, qrCode?, comment?, correlationID, sourceAccountId?, autoApprove?}`；需 `PAYMENT_POST` | **是**：响应/审批响应的 `transaction.endToEndId`；webhook `transaction.endToEndId` | [OpenAPI `payment`](https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml)；[创建教程](https://developers.openpix.com.br/docs/payment/payment-how-to-use-api-to-create)；[Webhook 示例载荷](https://developers.openpix.com.br/docs/webhook/examples/webhook-payment-payload) |
| **账户提现（withdraw）** | `POST /api/v1/account/{accountId}/withdraw`；body `{value}`（分） | **是**：`withdraw.transaction.endToEndId` | [OpenAPI `account/{accountId}/withdraw`](https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml) |
| **账户间转账（transfer）** | `POST /api/v1/transfer`；body `{value, fromPixKey, toPixKey, correlationID}` | **否**：响应只有 `transaction.{value,time,correlationID}`，没有 e2e | [OpenAPI `transfer`](https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml) |

补充：

- `POST /api/v1/payment` 的 `PIX_KEY` 流程要先做 `POST /api/v1/pix-keys/{pixKey}/check`（或 `/pix-keys/check`）拿到 `pixKeyEndToEndId`，再在创建付款时回传；这个 `pixKeyEndToEndId` 是**收款方 key 的校验凭证**，不是最终交易的 e2e（[check-pix-key 文档](https://developers.openpix.com.br/docs/payment/check-pix-key)）。
- 付款请求可以 `autoApprove: true` 一步创建并审批；否则先 `CREATED`，再 `POST /api/v1/payment/approve`（body `{correlationID}`）。状态机：`CREATED → IN_PROCESSING → CONFIRMED` 或 `FAILED/DENIED`（[状态机](https://developers.openpix.com.br/docs/payment/payment-state-machine)；[OpenAPI `Payment.status`](https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml)）。
- **Pix Out 需要人工开通：** “basta entrar em contato com o suporte da OpenPix por meio do chat … para a ativação da funcionalidade”，且账户必须已激活（[Como Solicitar Acesso a Pagamentos](https://developers.openpix.com.br/docs/payment/payment-how-to-request-access)）。费用 **R$ 1,00/笔确认**（[Como Pagamentos funcionam](https://developers.openpix.com.br/docs/payment/payment-how-it-works)）。
- 付款请求只有管理员级用户可以创建/审批（同上）。

### 3.2 出账 webhook

事件 `OPENPIX:MOVEMENT_CONFIRMED`：

```json
{
  "event":"OPENPIX:MOVEMENT_CONFIRMED",
  "payment":{"value":30,"status":"CONFIRMED","destinationAlias":"00000000000",
             "comment":"","correlationID":"222a1750-…"},
  "transaction":{"value":30,"endToEndId":"E23114447202303161242u80lZNR7nQZ",
                 "time":"2023-03-16T12:42:47.526Z"}
}
```

失败事件 `OPENPIX:MOVEMENT_FAILED` 额外带 `error:{code,description}`；`OPENPIX:MOVEMENT_REMOVED` 只有 `payment.correlationID`。来源：[Payload de Pagamentos](https://developers.openpix.com.br/docs/webhook/examples/webhook-payment-payload)；事件名也列在 [WebhookEventEnum](https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml)。

注意：**金额在出账回调和 `PaymentTransaction` 里按“分”解释**（`PaymentTransaction.value` 描述为 “value of the transaction generated by the payment in cents”；`Payment.value` 也是 cents）。示例 `value: 30` 即 R$ 0,30；不要按元处理。

### 3.3 能否列历史出账

**能，但只限本公司账户。**

- `GET /api/v1/payment`：分页列出 payment 请求，每项 `{payment, transaction, destination}`；`transaction.endToEndId` 在列；需要 `PAYMENT_GET_LIST`，且该产品同样要先开通（[OpenAPI `payment`](https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml)）。
- `GET /api/v1/transaction?type=PAYMENT|WITHDRAW|REFUND|FEE|INTERNAL_TRANSFER|...&start=&end=&skip=&limit=`：统一交易列表，`WITHDRAW` 条目带 `withdraw.endToEndId`，`PAYMENT` 条目带根级 `endToEndId`/`endToEndID`；单页 100（[OpenAPI `transaction`](https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml)；[分页](https://developers.openpix.com.br/docs/transaction/transaction-how-to-paginate-api)）。
- `GET /api/v1/transaction/{id}` 的 `id` 可以是 Woovi transaction id **或银行侧的 endToEndId**（“you can use the transaction id from openpix or the endToEndId of transaction from bank”），所以拿到 e2e 后可以反查（[OpenAPI `transaction/{id}`](https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml)）。
- 没有“按收款人/按日期范围导出全部历史出账”的独立报表 API；`GET /api/v1/payment` 是否支持 `start/end` 过滤，OpenAPI 未列出（只有分页参数）。→ 历史窗口 `unknown`，合同 12 个月下限适用于“Transações”。

**结论：** 不是“只能按已知 id 查”，可以列表；但列表是**本公司账户**的交易，且 Pix Out 功能要先人工开通。

---

## 4. 对账单（Extrato）API

### 4.1 是否有 API

**有，`GET /api/v1/statement`**，描述为 “Retrieves the statement/ledger entries for a company's bank account”（[OpenAPI](https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml)）。另有子账户版本 `GET /api/v1/subaccount/{id}/statement`。

### 4.2 字段：不带 e2e、不带对手方

`GET /api/v1/statement` 返回数组，字段只有：

| 字段 | 类型 | 说明/示例 |
|---|---|---|
| `id` | string | ledger entry id，例 `507f1f77bcf86cd799439011` |
| `time` | date-time | 例 `2023-12-01T10:30:00.000Z` |
| `description` | string | 例 “Payment received from customer” |
| `balance` | number | 记账后余额，例 `1500.5` |
| `value` | number | 金额，例 `100` |
| `type` | string | 例 `CREDIT` |
| `transactionId` | string | 交易跟踪 id，例 `txn_123456789` |

**没有 `endToEndId`，没有 `endToEndID`，没有对手方姓名/证件/银行字段。** 来源：[OpenAPI `/api/v1/statement`](https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml)（响应 schema 与示例均如此；示例为 `null`，但 schema 固定上述 7 个字段）。

子账户版本多一个 `operationType` 枚举（`CREDIT/DEBIT/TRANSFER_CREDIT/TRANSFER_DEBIT/WITHDRAWAL/WITHDRAWAL_REVERSAL/WITHDRAWAL_FEE/WITHDRAWAL_FEE_REVERSAL`），同样没有 e2e/对手方（[OpenAPI `subaccount/{id}/statement`](https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml)）。

### 4.3 谁能用、历史深度

- **谁：** 企业账户（“by company”），scope `STATEMENT_GET`；子账户用 `SUBACCOUNT_STATEMENT_GET`。个人没有直接账户，故不适用（BaaS 合作方可用子账户 statement）。
- **分页/时间：** `start`、`end`（RFC 3339）、`skip`、`limit`；无最大窗口文档。
- **历史深度：** 合同承诺“acesso às Transações realizadas pelo período mínimo de **12 (doze) 个月**”，并允许“impressão do extrato”（[Termo](https://woovi.com/politicas/termos/)）。API 自身的保留期未写 → `unknown`。
- **导出替代品：** 平台提供 PDF/XLS/CSV 的“Relatório de Extrato”，以及“Relatório de Saque”，后者明确包含 **EndToEndId da transação**、客户、关联 cobrança、毛额/费用/净额、按 remessa 的提现批次（[官方文章](https://woovi.com/artigos/novos-formatos-de-relatorios-de-extrato-woovi-mais-visibilidade-controle-e-inteligencia-financeira/)；[帮助中心](https://ajuda.woovi.com/hc/duvidas-frequentes/articles/entendendo-os-relatorios-de-extrato-e-transacao-na-woovi)）。也就是说：**要 e2e 就走 transaction 列表或“Relatório de Saque”导出，不要走 `/statement`。**

---

## 5. 收据（Comprovante）

### 5.1 形式与分享

- **API 形式：** `GET /api/v1/receipt/{ReceiptType}/{EndToEndId}`，`ReceiptType ∈ {pix-in, pix-out, pix-refund}`，返回 `Content-Type: application/pdf`（binary）；找不到 e2e 返回 404。来源：[OpenAPI `receipt`](https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml)；[Como obter recibos via API](https://developers.openpix.com.br/docs/recibo/get-receipt-with-api)。
- **平台/App 形式：** “Transações → 筛选 Recebimento → 复制 endToEndId”，交易详情里点 **“Imprimir comprovante”**，打开一个可打印的收据页面（截图见 [O que é um recibo?](https://developers.openpix.com.br/docs/recibo)）。退款收据走“Reembolsos → 交易 → **Baixar comprovante**”，随后是浏览器打印对话框，可“Guardar como PDF”或直接打印（[Como baixar um comprovante de reembolso](https://ajuda.woovi.com/hc/duvidas-frequentes/articles/como-baixar-um-comprovante-de-reembolso)）。
- **2026-08-06 新版 PDF：** 官方变更日志称“O novo comprovante em PDF … já vale para os comprovantes de transação Pix e de devolução”；结构为：
  - 顶部状态徽标（绿=确认、橙=待处理、红=失败）+ 金额；
  - **Destino** 与 **Origem** 两个区块，各含名称、证件、Pix key、机构、agência、conta；
  - **技术信息独立区块**：“identificador, **endToEndId**, data e hora”；
  - CPF 默认打码；
  - 页脚提示“如何在银行流水中用 endToEndId 找到这笔交易”。
  来源：[Novo Comprovante em PDF](https://woovi.com/changelog/novo-comprovante-em-pdf/)。
- **是否有文本层：** 没有公开的 PDF 样本可直接验证。已知 (a) API 返回 `application/pdf`；(b) 平台路径是浏览器打印成 PDF（HTML → PDF，通常有文本层）；(c) 2026 新版由共享组件库生成。**PDF 文本层未直接验证**（见 Unverified）。因此 JSON 的 `share_formats` 记为 `["unknown"]`：只确认“收据以 PDF 提供、平台可打印/另存 PDF”，不声称文本层、图片或纯文本。
- **没有“internet banking”**：Woovi 只有 Web 平台（`app.woovi.com` / `app.openpix.com.br`）和 App（iOS/Android，[Conta Woovi](https://woovi.com/virtual-account/)）。因此“app 与网银如何分享”实际是“App/Web 平台如何打印/保存 PDF”。

### 5.2 e2e 在收据上的标签

两个官方来源给出两种写法（同一字段）：

1. **`ID da Transação`**：开发者文档的收据截图 OCR 出 “Recibo do Pagamento / ID da Transação: E0430759820241011183203018680116”；帮助中心也写“localize o **EndToEndId** no comprovante (**ID da transação**)”（[帮助文章](https://ajuda.woovi.com/hc/duvidas-frequentes/articles/como-encontrar-uma-transacao-utilizando-o-comprovante)；[收据页截图](https://developers.openpix.com.br/docs/recibo)，本报告用 `tesseract -l por` 读取）。
2. **`endToEndId`**：2026 新版 PDF 的“技术信息”区块明确列出“identificador, **endToEndId**, data e hora”（[变更日志](https://woovi.com/changelog/novo-comprovante-em-pdf/)）。

**解析器应同时接受 `ID da Transação`、`ID da transação`、`EndToEndId`、`endToEndId`、`EndToEndID`。** 旧版退款收据截图里出现过被裁切/折行的短串（OCR 读到 `EnB2367…`、`DE311444…`），不能据此推断 e2e 格式；解析时应把相邻行拼接后再用 `^[ED][0-9]{8}` 之类的最小规则校验，不要拿截图里的短串做模板（截图：退款收据: third-party upload (URL withheld)）。

### 5.3 是否邮件发送收据

**是（作为可选项）。** “Pix por e-mail” 服务写明“Envie automaticamente novas cobranças geradas ou **recibos de cobranças pagas** via e-mail”，价格为 **Grátis / sem tarifas**（[Planos e Preços](https://woovi.com/planos-e-precos/) 的 “Pix por e-mail” 区块；[Pix E-mail](https://woovi.com/pix/email/) 也写“a cada cobrança paga, poderá ser enviado um novo e-mail com as informações do pagamento”）。邮件里是 PDF 附件还是链接/HTML，文档未明确 → 形式 `unknown`，但“会发收据邮件”为 `yes`。

### 5.4 是否有真实版式公开

**有。**

- 开发者文档 “O que é um recibo?” 页有平台收据截图（`receipt-26087ffc1dbbb58be8d44c28f38fe846.png`，本报告 OCR 出 “Recibo do Pagamento / ID da Transação”）（[docs/recibo](https://developers.openpix.com.br/docs/recibo)）。
- 2026 新版 PDF 的官方配图（`assets_docs_new_receipt_e94b580c26.png`）（[变更日志](https://woovi.com/changelog/novo-comprovante-em-pdf/)）。
- 帮助中心多张收据/退款截图（[退款收据](https://ajuda.woovi.com/hc/duvidas-frequentes/articles/como-baixar-um-comprovante-de-reembolso)）。

但**没有可下载的 PDF 样本文件**；只有截图。

---

## 6. Open Finance

### 6.1 是否为账户数据“transmissor”

**不是（截至 2026-12-07 的官方目录）。**

- Open Finance Brasil 官方参与者目录 `https://data.directory.openbankingbrasil.org.br/participants` 返回 **105** 个参与者（JSON，含 `OrganisationName`、`RegistrationNumber`、`OrgDomainRoleClaims` 等）。对 `WOOVI`、`OpenPix`、`54811417`、`54811417000163` 全文检索均为 **0 命中**（本报告实测 `grep`）。
- BCB 的 Pix 参与者 CSV 也显示 Woovi 的 `Iniciação de Transação de Pagamento = Não`，即不是 ITP（[BCB CSV](https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv)）。
- `https://openfinancebrasil.org.br/`、`/instituicoes-participantes/`、`/participantes/` 从本机均返回 **HTTP 403**（页面级封锁），无法用站点页面二次核对；以官方 directory JSON 为准。

### 6.2 哪些聚合器列出它

**没有找到任何一家公开列出 Woovi/OpenPix 的聚合器。**

已检查：

| 聚合器 | 检查点 | 结果 |
|---|---|---|
| **Pluggy** | 官方连接器文档 `docs.pluggy.ai/pt/reference/connector/connectors-list`；站点 sitemap 的“conectores-de-dados”页 | 文档页不含 Woovi/OpenPix；`GET https://api.pluggy.ai/connectors` 需 API key（实测 403 `API_KEY_MISSING_OR_INVALID`），无法匿名枚举。Woovi 不在 OFB directory，故 Pluggy 的 Open Finance 连接器不可能覆盖它（[connectors-list](https://docs.pluggy.ai/pt/reference/connector/connectors-list)；[Pluggy 产品页](https://www.pluggy.ai/produtos/conectores-de-dados)）。 |
| **Belvo** | `https://sandbox.belvo.com/api/institutions/?country=BR` | 需认证（实测 401 `Authentication credentials were not provided`）；`docs.belvo.com` 在本机 DNS 无法解析。无公开名单可核对。 |
| **Celcoin** | `celcoin.com.br/open-finance/`、`/compartilhamento-de-dados/` | 页面只讲“instituições parceiras”，不列机构名；全文检索无 Woovi/OpenPix。 |
| **Klavi** | `klavi.ai/sitemap.xml`、`docs.klavi.ai/sitemap.xml` | sitemap 无“instituições”清单页；`docs.klavi.ai/reference/institutions` 返回 404；机构清单在需认证的 API 后面。 |
| **Openi** | `openi.com.br/solucoes/conectividade-bancaria` | 页面讲“Bancos e credenciadoras”，全文检索无 Woovi/OpenPix。 |

**结论：** `aggregators = []`。这不是“确认所有聚合器都不支持”的绝对结论，而是“在可公开核对的官方页面/目录中没有找到任何一家列出它”；Woovi 不是 OFB 参与者这一点使受监管的 Open Finance 连接器无法读取其数据（`inference`）。

---

## 7. 成本与摩擦

### 7.1 价格（官方页面，2026-12-07）

| 项目 | 价格 | 来源 |
|---|---|---|
| 开户/月费 | **R$ 0**（无月费、无开通费；账户对 Woovi 客户免费） | [Planos e Preços](https://woovi.com/planos-e-precos/)；[Conta Woovi](https://woovi.com/virtual-account/) |
| Pix 收款（Plano Percentual） | **0,80%** / Pix confirmado，**最低 R$ 0,50、最高 R$ 5,00** | [Planos e Preços](https://woovi.com/planos-e-precos/)；[FAQ Conta Virtual](https://developers.openpix.com.br/docs/faq/faq-virtual-account) |
| Pix 收款（Plano Fixo） | **R$ 0,85** / Pix confirmado | [Planos e Preços](https://woovi.com/planos-e-precos/) |
| Pix Out（Pagamento Externo） | **R$ 1,00** / 笔确认 | [Planos e Preços](https://woovi.com/planos-e-precos/)；[Como Pagamentos funcionam](https://developers.openpix.com.br/docs/payment/payment-how-it-works) |
| 提现 | **R$ 1,00**；≥ R$ 500,00 免费 | [FAQ Conta Virtual](https://developers.openpix.com.br/docs/faq/faq-virtual-account)；[Planos](https://woovi.com/planos-e-precos/) |
| Pix avulso（直接转随机 key） | **R$ 0,50**（旧 FAQ，可能与 0,80% 方案冲突） | [FAQ Transações](https://developers.openpix.com.br/docs/faq/faq-transactions) |
| 退款 | 免费（全额/部分） | [FAQ Conta Virtual](https://developers.openpix.com.br/docs/faq/faq-virtual-account) |
| Pix por e-mail | 免费 | [Planos e Preços](https://woovi.com/planos-e-precos/) |
| BaaS | **R$ 30.000** 一次性 setup；Pix In **R$ 0,85 → R$ 0,10**（按量）；Pix Out **R$ 1,00** | [BaaS](https://woovi.com/baas/) |

### 7.2 最低合同、人工审批、上线时间

- **标准账户：** 无最低合同/最低流水要求；注册免费，开户审核“最多 48 小时”（[Conta Woovi](https://woovi.com/virtual-account/)；[FAQ Conta Virtual](https://developers.openpix.com.br/docs/faq/faq-virtual-account)）。
- **生产凭证：** 账户激活后，AppID 在平台自助创建（需 2FA），**没有额外的“production key 审批”流程**；但收款/付款能力取决于账户与产品开通（[Começando](https://developers.openpix.com.br/docs/apis/getting-started-api)）。
- **Pix Out：** **人工**，需在平台聊天里向支持申请开通（[Como Solicitar Acesso](https://developers.openpix.com.br/docs/payment/payment-how-to-request-access)）。
- **BaaS：** **商务合同 + R$ 30.000 setup**，需“Falar com vendas”；面向合作方的白标账户（[BaaS](https://woovi.com/baas/)）。
- **禁入行业：**  rifas/apostas/jogos、非法药物、枪械、假货、色情、侵权等会被拒绝开户（[FAQ Políticas gerais](https://developers.openpix.com.br/docs/faq/faq-general-policies)）。
- **生产 API 探测：** 从本机 `curl` 访问 `api.openpix.com.br` 被 Cloudflare 拦截（403 `Just a moment...`），说明其对脚本流量有机器人防护；正式集成应使用正常 TLS 客户端并预期 403/挑战页，而不是把 403 当业务错误。

---

## 8. DREX 需要做什么

### 8.1 今天可用的最佳路径

**企业账户（推荐，唯一完整路径）：**

1. 以 CNPJ 开 Woovi 企业账户并激活 conta de pagamento（≤48h）。
2. 在 Admin → API/Plugins 创建 API 应用，拿 AppID（按需开启 scopes，如 `TRANSACTION_GET_LIST`、`TRANSACTION_GET`、`WEBHOOK_POST`、`STATEMENT_GET`）。
3. 收款：用 `POST /api/v1/charge`（或静态 QR）生成 cobrança；配置 `OPENPIX:TRANSACTION_RECEIVED` webhook；从 `pix.endToEndId` 取 e2e。
4. 出账：向支持申请开通 payment；用 `POST /api/v1/payment`（`autoApprove:true` 或 create+approve）；用 `OPENPIX:MOVEMENT_CONFIRMED` 的 `transaction.endToEndId` 对账；用 `GET /api/v1/payment` / `GET /api/v1/transaction` 补漏。
5. 收据：`GET /api/v1/receipt/{pix-in|pix-out|pix-refund}/{e2e}` 取 PDF；平台侧“Imprimir comprovante”。

**个人账户：**

- **没有直接路径。** Woovi 不向个人开户；个人账户只存在于 BaaS 合作方的白标产品里。若 DREX 的用户是某 BaaS 合作方的客户，必须用**该合作方**的 API/webhook，而不是 Woovi 的直接 API。
- 没有合作方接入时，个人侧唯一可拿到 e2e 的工件是**付款人收到的收据**（PDF/打印页），且 PDF 文本层未验证，需要 OCR 或让用户粘贴 e2e。
- Open Finance 不通（Woovi 不在 OFB 目录），聚合器也没有公开覆盖。

### 8.2 具体工作项

1. **新增 Woovi webhook 适配器（收单）：**
   - 接受自有信封 `{event, charge, pix, company, account, refunds}`，按 `event` 分流；
   - 校验 `x-webhook-signature`（RSA-SHA256 + 环境公钥）与/或 `X-OpenPix-Signature`（HMAC-SHA1 + 每 webhook secret），可选校验 `Authorization`；
   - 映射：`pix.endToEndId → e2e_id`，`pix.value → amount_cents`，`pix.time → occurred_at`，`pix.infoPagador → info_pagador`，`pix.payer.{name,taxID.taxID,taxID.type} → counterparty`，`charge.transactionID → txid`，`charge.pixKey → pix_key`，`company.taxID → account_holder_doc`，`account.clientId → account_ref`；
   - 容忍 `pix.endToEndId` 缺失（Pix avulso 示例），回退到 `/api/v1/transaction` 按 `transactionID` 查；
   - 不要假设 `pix.value` 是字符串（schema 说 string，示例是 number）。
2. **新增拉取器 `GET /api/v1/transaction`：**
   - 参数 `start`/`end`（RFC3339）、`type`、`skip`/`limit`（≤100）、`hasWebhook`；
   - 映射 `endToEndId` **和** `endToEndID`，`value`（分）、`time`、`payer`/`customer`、`charge`、`withdraw`、`webhookSent`；
   - 以 e2e 去重；对 `type=PAYMENT/WITHDRAW` 分别入库；无 e2e 的条目（`FEE`、`INTERNAL_TRANSFER`、`BALANCE_*`）只做流水，不冒充 Pix；
   - 不设“最大窗口”假设；按天切片并在 12 个月合同下限内回补。
3. **新增出账对账：**
   - `GET /api/v1/payment` 列表 + `GET /api/v1/transaction?type=PAYMENT`；
   - webhook `OPENPIX:MOVEMENT_CONFIRMED/FAILED/REMOVED`，e2e 在 `transaction.endToEndId`；
   - `POST /api/v1/transfer` 的响应没有 e2e，若 DREX 需要完整出账，必须禁止用 transfer 作为 Pix Out 通道，或只记为内部转账。
4. **收据解析器：**
   - API 路径 `/api/v1/receipt/{pix-in|pix-out|pix-refund}/{e2e}`，响应 `application/pdf`；
   - 标签接受 `ID da Transação`、`ID da transação`、`EndToEndId`、`endToEndId`、`EndToEndID`；
   - 处理折行/截断（旧退款收据截图显示两行截断），先尝试 PDF 文本层，失败再 OCR；
   - 把 `receiptType` 与 e2e 一起存，避免把 `D…`（退款）当 `E…`（付款）。
5. **对账单适配器（可选）：**
   - `GET /api/v1/statement` 只提供 `id/time/description/balance/value/type/transactionId`，**不能**作为 e2e 来源；只能用于余额/流水完整性校验；
   - 子账户用 `GET /api/v1/subaccount/{id}/statement`（多 `operationType`，仍无 e2e）。
6. **身份归一化：**
   - ISPB 固定 `54811417`；名称别名 `WOOVI IP LTDA.` / `WOOVI INSTITUIÇÃO DE PAGAMENTO LTDA.` / `WOOVI INSTITUIÇÃO DE PAGAMENTO S.A.` / `OpenPix` / `Woovi`；银行代码 694 仅作展示，不作主键。
7. **Webhook 注册与运维：**
   - 兼容 `POST /api/v1/webhook` 与教程里的旧路径 `/api/openpix/v1/webhook`；
   - 创建时 `url` 会被立即测试，必须公网可达、HTTPS、快速 200；
   - 记录 `webhookSent` 的 `isRetry/status`，用于发现 4xx/5xx；
   - 处理 8 次重试、100 秒超时；不要依赖 IP allowlist（官方不推荐）。
8. **Open Finance / 聚合器：** 不投入。Woovi 不在 OFB 目录；没有公开的聚合器覆盖。若未来做 BaaS 合作方，按合作方单独接。
9. **（可选）Woovi MCP：** `https://mcp.woovi.com/mcp`，OAuth 登录、按 scope 授权，读工具含“transações、webhooks、eventos”；适合人工/agent 排障，不适合作为 DREX 的服务器端主通道（[MCP 变更日志](https://woovi.com/changelog/consulte-e-opere-sua-conta-woovi-direto-do-seu-assistente-de-ia/)）。

---

## Unverified

以下项目在本次公开资料检索中无法确认，DREX 不应把它们当作事实：

1. **API 的 `start`/`end` 最大时间窗**：OpenAPI 与分页文档只写 100 条/页，没有最大跨度；`GET /api/v1/transaction` 能回溯多久未公布。
2. **API 数据保留期**：合同只保证“Transações”至少 12 个月可访问；API 是否同样、或更长，未公布。
3. **`GET /api/v1/statement` 的运行时实际字段**：OpenAPI schema 固定 7 个字段、无 e2e/对手方，但没有成功响应示例（example 为 `null`）；不排除运行时多返回未文档化字段。
4. **收据 PDF 是否带文本层**：API 返回 `application/pdf` 已确认；文本层未用真实 PDF 验证。平台打印路径（HTML→PDF）与 2026 组件库 PDF 都“很可能”有文本层，但这是 `inference`。
5. **邮件收据的形式**：确认会发“recibos de cobranças pagas”邮件；是 PDF 附件、链接还是 HTML，未公布。
6. **Webhook 创建的真实路径**：OpenAPI 写 `/api/v1/webhook`，教程示例写 `/api/openpix/v1/webhook`；生产 curl 被 Cloudflare 403 拦截，未能实测哪条返回 401/404。
7. **“Pix avulso”回调是否真的没有 e2e**：官方示例的 `pix` 对象没有 `endToEndId`，可能是示例删减；无法用真实回调验证。
8. **MEI 是否可按企业账户开户**：合同只要求 CNPJ；没有单独的 MEI 说明。
9. **聚合器覆盖**：Pluggy/Belvo/Celcoin/Klavi/Openi 的机构清单都在需认证的 API 后面；本报告只能确认“公开页面没有列出 Woovi”，不能确认其后台连接器一定没有。
10. **Woovi 的 Open Finance 角色**：OFB directory 无 Woovi；`openfinancebrasil.org.br` 对本机 403。若 Woovi 以“未上线/仅注册未激活”的形式存在，directory 可能不显示；未进一步核实。
11. **“Instituição 694”与 ISPB 的对应**：694 是 COMPE 银行代码（官网自述），不是 ISPB；两者都来自官方，但官方没有在同一个页面并列说明。
12. **退款 e2e 的完整格式**：示例 `D23114447202209161415HPf0GiKMeR4` 是 `D` + ISPB + 时间 + 随机段；是否所有退款都遵循该格式未验证。

## 参考来源（按首次出现）

- Woovi 首页：https://woovi.com/
- Woovi API Pix（明确“不是 BCB API Pix”）：https://woovi.com/pix/api-pix/
- 开户合同（PJ、CNPJ、12 个月、主体名）：https://woovi.com/politicas/termos/
- Conta Woovi（PJ、48h）：https://woovi.com/virtual-account/
- BaaS（PF 白标、R$ 30.000、费率）：https://woovi.com/baas/
- 价格：https://woovi.com/planos-e-precos/
- 开发者门户首页/API 参考：https://developers.openpix.com.br/ ；https://developers.openpix.com.br/api
- OpenAPI：https://developers.openpix.com.br/redocusaurus/plugin-redoc-1.yaml
- 认证/AppID：https://developers.openpix.com.br/docs/apis/getting-started-api
- Sandbox：https://developers.openpix.com.br/docs/intro/test-environment
- Webhook 平台创建：https://developers.openpix.com.br/docs/webhook/platform/webhook-platform-api
- Webhook API 创建（旧路径）：https://developers.openpix.com.br/docs/webhook/api/webhook-api
- Webhook 重试：https://developers.openpix.com.br/docs/webhook/webhook-retry
- Webhook 超时：https://developers.openpix.com.br/docs/webhook/webhook-timeout
- Webhook HMAC：https://developers.openpix.com.br/docs/webhook/seguranca/webhook-hmac
- Webhook RSA：https://developers.openpix.com.br/docs/webhook/seguranca/webhook-signature-validation
- Webhook 公钥（Sandbox）：https://developers.openpix.com.br/docs/webhook/seguranca/webhook-sandbox-public-key
- Webhook IPs：https://developers.openpix.com.br/docs/webhook/seguranca/webhook-ips
- Webhook 自定义头：https://developers.openpix.com.br/docs/webhook/webhook-headers
- 事件类型：https://developers.openpix.com.br/docs/webhook/webhook-events-type
- 收到交易载荷：https://developers.openpix.com.br/docs/webhook/examples/webhook-transaction-received
- Pix avulso 载荷：https://developers.openpix.com.br/docs/webhook/examples/webhook-detched-payload
- 收款完成载荷：https://developers.openpix.com.br/docs/webhook/examples/webhook-charge-payload
- 退款载荷：https://developers.openpix.com.br/docs/webhook/examples/webhook-refund-payload
- 付款载荷：https://developers.openpix.com.br/docs/webhook/examples/webhook-payment-payload
- 交易分页：https://developers.openpix.com.br/docs/transaction/transaction-how-to-paginate-api
- 提现报告：https://developers.openpix.com.br/docs/transaction/transaction-how-to-get-withdrawal-report
- 收据 API：https://developers.openpix.com.br/docs/recibo/get-receipt-with-api
- 收据说明与截图：https://developers.openpix.com.br/docs/recibo
- 付款开通：https://developers.openpix.com.br/docs/payment/payment-how-to-request-access
- 付款创建：https://developers.openpix.com.br/docs/payment/payment-how-to-use-api-to-create
- 付款状态机：https://developers.openpix.com.br/docs/payment/payment-state-machine
- 付款费用：https://developers.openpix.com.br/docs/payment/payment-how-it-works
- 键校验：https://developers.openpix.com.br/docs/payment/check-pix-key
- FAQ 交易（按 e2e 查、90 天退款）：https://developers.openpix.com.br/docs/faq/faq-transactions
- FAQ 账户与费率：https://developers.openpix.com.br/docs/faq/faq-virtual-account
- FAQ 禁入行业：https://developers.openpix.com.br/docs/faq/faq-general-policies
- 新版 PDF 收据：https://woovi.com/changelog/novo-comprovante-em-pdf/
- 邮件收据：https://woovi.com/pix/email/
- 交易报表格式：https://woovi.com/artigos/novos-formatos-de-relatorios-de-extrato-woovi-mais-visibilidade-controle-e-inteligencia-financeira/
- 帮助：查找交易/e2e：https://ajuda.woovi.com/hc/duvidas-frequentes/articles/como-encontrar-uma-transacao-utilizando-o-comprovante
- 帮助：退款收据下载：https://ajuda.woovi.com/hc/duvidas-frequentes/articles/como-baixar-um-comprovante-de-reembolso
- 帮助：Extrato/交易报表：https://ajuda.woovi.com/hc/duvidas-frequentes/articles/entendendo-os-relatorios-de-extrato-e-transacao-na-woovi
- BCB Pix 参与者 CSV（2026-12-07）：https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv
- BCB Pix 参与者页面：https://www.bcb.gov.br/estabilidadefinanceira/pix-participantes
- Open Finance Brasil directory：https://data.directory.openbankingbrasil.org.br/participants
- OpenPix 官方示例代码（webhook 校验）：https://github.com/Open-Pix/node-backend-integration/blob/master/src/webhook/webhookPost.ts
- Woovi MCP：https://woovi.com/changelog/consulte-e-opere-sua-conta-woovi-direto-do-seu-assistente-de-ia/
