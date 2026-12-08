# Mercado Pago — 对 DREX 的兼容性侦察

- 调研日期：2026-12-07
- 范围：Mercado Pago（巴西）作为账户持有人实际使用的支付机构；只回答 DREX 需要的 Pix 入账、出账、对账单、收据、Open Finance、成本与接入路径。
- 方法：优先读官方开发者门户（`mercadopago.com.br/developers`）、官方 OpenAPI（`github.com/mercadopago/openapi`）、官方帮助/博客；用 `curl` 抓原始 Markdown/HTML，用 `pdftotext -layout` 验证真实收据 PDF 的文本层；用 Scribd 的公开实样补齐 2025/2026 版式。所有价格与页面均为调研当日页面展示。
- 证据等级：`copied` = 真实 PDF 文本层直接提取；`sample` = 公开实样（Scribd 文本提取/截图）；`doc` = 官方文档；`existing` = 仓库既有研究（本次未重新验证）。

## 0. 结论摘要

1. **身份**：账户持有人面对的是 **Mercado Pago Instituição de Pagamento Ltda.**，CNPJ **10.573.521/0001-91**，ISPB **10573521**（BCB 参与者名 `MERCADO PAGO IP LTDA.`）。它不是银行，账户是支付账户；个人（Conta Digital）与企业（Conta Negócio，含 PF 卖家、MEI/PJ）都服务。
2. **BCB API Pix：不提供。** 官方 136 端点 OpenAPI 中没有 `/cob`、`/cobv`、`/pix`、`PUT /webhook/{chave}`；Pix 是 Orders/Payments 的一个支付方式。Mercado Pago 只提供**自有的商户侧 Pix 收款**（Orders API），e2e 在 `transactions.payments[].payment_method.e2e_id`，webhook 用 HMAC `x-signature`，**没有 mTLS/客户端证书**。
3. **出账**：Payouts API 的 `POST /v1/payouts` 可以按 Pix key 出款（`transactions[].type="pix"`），但文档中的响应和 webhook **都没有 e2e**；只能按 `payout_id`/`transaction_id` 查，不能搜索全部历史出账。
4. **对账单**：没有账户 extrato API；只有卖家侧的 **Account money / Settlements 报表**（CSV/XLSX），单份最多 **60 天**，字段无 e2e、无对手方姓名/证件。
5. **收据**：App/网页可保存/分享 PDF 或图片；真实 PDF 有文本层。e2e 标签随版式变化：`ID de transação PIX`、`ID de transação Pix`、旧版 `ID da transação Pix`，2025 版甚至用 `Número da transação do Mercado Pago` 承载 e2e；2026 版同一标签又变成 12 位内部号，是陷阱。退款收据用 `ID de devolução Pix`（`D…`）。
6. **Open Finance**：是数据**transmissor**（Open Finance Brasil 官方“Maiores transmissores”榜单含 `MERCADO PAGO`）；Pluggy、Belvo、Klavi 都列出其 Personal/Business 连接器。Open Finance Accounts 交易行本身没有 e2e。
7. **成本**：当前产品页 Pix 收款 **0,49%**；官方博客另称多数卖家 0%、新 CNPJ 且月流水 ≥ R$ 15.000 为 0,49%。开发者侧无公开月费/最低合同；Payouts 需向 Mercado Pago 集成团队**人工提交 Ed25519 公钥**。Orders 生产环境激活是自助。
8. **DREX 最佳路径**：个人账户没有公开 API，只能走收据（App 分享 PDF/图片 → Android 端取文本 → `POST /v1/ingest/receipt`）；企业账户用 Orders API 收款（带 e2e）+ Payouts 出款（无 e2e）+ 60 天报表对账 + Open Finance 发现/补全。具体工作项见 §8。

**对核心问题的直接回答**：**没有**任何公开 API 能报告“账户持有人自己的全部 Pix 入/出 + e2e”。企业卖家只有通过 Orders 成交的**收款** Pix 能在 `transactions.payments[].payment_method.e2e_id` 拿到 e2e；Payouts 出款、Account money 报表、Open Finance 交易行都不带 e2e。个人账户完全没有公开 API，只能靠收据。

## 1. 身份与客群

### 1.1 法律主体与 ISPB

| 项目 | 值 | 来源 |
|---|---|---|
| 品牌 | Mercado Pago | 官网 |
| 法律主体 | **Mercado Pago Instituição de Pagamento Ltda.** | 官网页脚与隐私附件：[链接](https://www.mercadopago.com.br/privacidade/declaracao-privacidade/current/anexo-juridico-brasil_31199)、[帮助页页脚](https://www.mercadopago.com.br/ajuda/16170) |
| CNPJ | **10.573.521/0001-91** | 同上 |
| 地址 | Av. das Nações Unidas, 3.003, Bonfim, Osasco/SP, CEP 06233-903 | 同上 |
| ISPB | **10573521** | 仓库 `server/data/participants.json`（`MERCADO PAGO IP LTDA.`）；真实收据 e2e 前缀 `E10573521…` 亦印证 |
| 机构类型 | Instituição de Pagamento（IP），不是银行；账户为支付账户 | 法律主体名称；BCB 参与者名 `MERCADO PAGO IP LTDA.` |

说明：

- ISPB 只有 **10573521**。`participants.json` 中另有 `MERCADO BITCOIN IP LTDA`（11351086），与 Mercado Pago 无关；`CC MERCADO IMOBILIÁRIO`（14913919）也不是同一集团。
- 收据上的 `E10573521…` 是 Mercado Pago 作为付款方 PSP 生成的 e2e；退款收据上的 `D10573521…` 是它作为退款发起方生成的 `rtrId`。这印证了它在 Pix 安排中的直接参与者身份；但 e2e 的 agent 段按 BCB 规则是**生成方**，不能反推账户所属机构（见 `docs/CONNECTORS.md` §1.1）。

### 1.2 客群

| 客群 | 产品 | 证据 |
|---|---|---|
| 个人（PF） | **Conta Digital** / Conta Mercado Pago；Pix、支付、收款、储蓄收益 | [Conta Digital](https://www.mercadopago.com.br/conta) |
| 企业（PJ） | **Conta Negócio**；Pix、QR Code、Checkout、Point、报表 | [Conta Negócio](https://www.mercadopago.com.br/conta-negocio) |
| PF 卖家 / MEI | Conta Negócio 明确接受 PF 卖家；MEI 有 CNPJ 即可开 | Conta Negócio FAQ：*“A Conta Negócio é indicada para quem é PF? Com certeza! Se você vende como pessoa física, pode ativar a Conta Negócio.”* / *“Sou MEI… Se você já tem um CNPJ…”* [链接](https://www.mercadopago.com.br/conta-negocio) |

对 DREX 的含义：`segments.personal=true`、`segments.company=true`。但**面向开发者的 Pix API 是商户侧产品**，不等于“个人账户持有人可以拉自己的 Pix 历史”。

## 2. Banco Central API Pix（收款侧）

### 2.1 是否提供 BCB API Pix

**不提供。** 证据：

- 官方 OpenAPI 自述 **136 endpoints / 31 tags**，覆盖 OAuth、Checkout Pro、Orders、Payments、Customers、Subscriptions、Point、QR、Reports、Payouts 等；**没有** BCB API Pix 的 `/cob`、`/cobv`、`/pix`、`/pix/{e2eid}`、`PUT /webhook/{chave}`：[mercadopago/openapi README](https://github.com/mercadopago/openapi)、[spec3.yaml](https://github.com/mercadopago/openapi/blob/master/spec3.yaml)。
- Mercado Pago 的 Pix 文档只描述 Checkout Transparente 的 **QR code / payment link**，要求先在 Mercado Pago 注册 Pix key，然后通过 Orders API 创建订单；没有“API Pix 合同/证书/密钥”流程：[Pix 文档](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/payment-integration/websites/pix)。
- 因此不存在 BCB API Pix 的 OAuth scope、mTLS/ICP-Brasil 证书、sandbox `/cob` 端点。下面 2.2–2.6 描述的是 **Mercado Pago 自有商户 Pix 收款**，不是标准 API Pix。

### 2.2 提供给谁

- 自有 Pix 收款面向 **Mercado Pago 卖家/商户账户**（Conta Negócio 或可作为卖家的 PF 账户）。文档的 Pix 集成前提是“有 Mercado Pago 账户、已注册 Pix key、创建应用”：[Pix 文档](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/payment-integration/websites/pix)。
- **不是**个人账户持有人的“我的 Pix 历史”API。个人可以在 App 里收款/付款，但没有公开的账户级 Pix API。
- MEI/PF 卖家可以开 Conta Negócio（见 §1.2），所以“company”在这里指**商户/卖家产品**，不是严格的 CNPJ 限制；文档没有写“仅 CNPJ”。

### 2.3 凭证、OAuth、证书、沙箱

| 项目 | 实际情况 | 来源 |
|---|---|---|
| 创建应用 | “Your integrations”面板 → 创建应用；测试 Access Token 自动生成，前缀 `APP_USR` | [Orders: Create application](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/create-application) |
| 生产凭证 | 面板 → Credentials → Production → **Activate production environment**；填业务领域和网站，接受隐私/条款；得到 Public Key、Access Token、Client ID、Client Secret | [Orders: Go to production](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/go-to-production) |
| API 认证 | `Authorization: Bearer <Access Token>`；测试/生产由 token 区分 | [Orders: Create application](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/create-application) |
| OAuth grant types | `authorization_code`、`refresh_token`、`client_credentials`；`/oauth/token` 请求体**没有 `scope` 参数**；token 响应可含 `scope` 示例 `offline_access read write` | [OAuth 文档](https://www.mercadopago.com.br/developers/pt/docs/security/oauth/introduction)；[spec3.yaml `/oauth/token`](https://github.com/mercadopago/openapi/blob/master/spec3.yaml) |
| OAuth scopes | 文档说 Access Token “contains scopes”，但没有公开的 scope 列表或按 scope 授权参数；属于应用级 token | 同上 |
| mTLS / 客户端证书 | **没有**文档化的 mTLS 或 ICP-Brasil 客户端证书要求；API 用 Bearer token | 官方 Pix/Orders 文档中未出现证书步骤；Payouts 另有 Ed25519 请求签名（见 §3） |
| 沙箱 | 有 Test 环境：Test Access Token、测试 Public Key、测试用户；Payouts 还要求 `X-test-token: true`；无需真实资金 | [Orders: Create application](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/create-application)、[Payouts: Credentials](https://www.mercadopago.com.br/developers/pt/docs/payouts/resources/credentials) |

补充：Orders 生产激活是**自助**的（填业务领域 + 网站 + 接受条款），文档没有人工审批步骤；Payouts 的生产签名密钥需要**联系 Mercado Pago 集成团队**提交公钥（见 §7）。

### 2.4 Webhook 注册、认证、重试

**注册**：

- 在 “Your integrations” → 应用 → **Webhooks configuration**，选择 Test/Production，填 HTTPS URL，选择事件（Orders 文档写 **Order (Mercado Pago)**；通用文档写 `payment` 主题），保存后生成该应用的 **secret signature**；可 Reset，签名不过期：[Orders: Configure notifications](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/notifications)、[Webhooks](https://www.mercadopago.com.br/developers/pt/docs/qr-code/additional-content/your-integrations/notifications/webhooks)。
- 也可以在创建 payment/preference 时传 `notification_url` 做单笔配置；Orders 用应用级 Webhooks 配置，Payouts 用 `config.notification_url`。不是按 Pix key 注册，也没有 `PUT /webhook/{chave}`。

**认证**：

- 请求头 `x-signature: ts=<毫秒时间戳>,v1=<hex>`；`x-request-id` 同时提供。
- 签名模板（逐字）：`id:[data.id_url];request-id:[x-request-id_header];ts:[ts_header];`
  - `[data.id_url]` 取 URL query 的 `data.id`；若为大写字母数字，先转小写。
  - 用应用的 secret 做 **HMAC-SHA256**，hex 后与 `v1` 比较。
- 没有文档化的 mTLS、IP allowlist 或 bearer header 作为 webhook 认证；HMAC 是文档化的机制：[Webhooks §2](https://www.mercadopago.com.br/developers/pt/docs/qr-code/additional-content/your-integrations/notifications/webhooks)。

**重试**：

- 接收方必须在 **22 秒**内返回 `200` 或 `201`；否则 Mercado Pago 每 **15 分钟**重试一次，直到收到响应。第 3 次尝试后期限会延长，但投递继续。Payouts 的通知文档用同样措辞：[Orders: Configure notifications](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/notifications)、[Payouts: Configure notifications](https://www.mercadopago.com.br/developers/pt/docs/payouts/notifications)。

### 2.5 与标准回调体的偏差

标准 BCB API Pix 回调是：

```json
{"pix":[{"endToEndId":"E…","valor":"10.00","horario":"2026-12-07T18:12:03Z","txid":"…","chave":"…","infoPagador":"…","devolucoes":[]}]}
```

Mercado Pago **没有这个 envelope**。实际有两类通知：

**A. Orders（Checkout Transparente）— 推荐路径**

```json
{
  "action": "order.processed",
  "api_version": "v1",
  "application_id": "7255333517291496",
  "data": {
    "id": "ORD01M28P44G5FG8RJPM579EH56FV",
    "status": "processed",
    "status_detail": "accredited",
    "total_amount": "200.00",
    "transactions": {
      "payments": [{
        "id": "PAY01M28P44GDSD4JYTSK5SYZT6BH",
        "amount": "200.00",
        "paid_amount": "200.00",
        "payment_method": {
          "id": "pix",
          "type": "bank_transfer",
          "e2e_id": "E…"
        },
        "status": "processed",
        "status_detail": "accredited"
      }]
    },
    "type": "online",
    "version": 1
  },
  "date_created": "2026-09-11T16:52:02.736053815Z",
  "live_mode": true,
  "type": "order",
  "user_id": "11111111"
}
```

> 注意：上面的 Pix 字段组合是按官方 Order 通知示例 + `OrderTransactionPayment` schema 画的**示意**；官方通知示例本身是信用卡，Pix 的 `e2e_id` 是否总在 webhook 体中出现**未确认**（见 §9）。生产实现必须保留 `GET /v1/orders/{id}` 兜底。

- `data` 是完整 Order；Pix 的 `payment_method` 是 `OrderTransactionPayment.payment_method`，其 schema 有 **`e2e_id`**（snake_case）：[Get order by ID](https://www.mercadopago.com.br/developers/en/reference/online-payments/checkout-api/get-order/get)、[spec3.yaml L8059](https://github.com/mercadopago/openapi/blob/master/spec3.yaml#L8059)。
- 字段名不是 `endToEndId`，也不在 `pix[]` 数组里；没有 `devolucoes[]`（退款是独立的 payment/refund 资源或收据）。
- 文档示例的 e2e 值是 **`PIXE18236120202509281610s04cf5a1234`**：35 字符、带 `PIX` 前缀，**不符合** BCB 的 32 字符 `E…` 结构；真实收据显示 `E10573521…`（32 字符）。见 §2.7。

**B. Payments（legacy / API Payments）**

```json
{
  "id": 12345,
  "live_mode": true,
  "type": "payment",
  "date_created": "2015-03-25T10:04:58.396-04:00",
  "user_id": 44444,
  "api_version": "v1",
  "action": "payment.created",
  "data": { "id": "999999999" }
}
```

- 只有 `data.id`，需要再 `GET /v1/payments/{id}`；legacy Payment schema/参考页没有 `e2e_id`（本次抓取 `Get payment`/`Search payments` 参考页均无 `e2e_id`）。
- 因此**要 e2e 必须走 Orders 路径**，legacy Payments 只能拿到 payment id 和金额/状态。

**其他偏差**：

- Webhook 是按**应用**配置的，不是按 Pix key。
- Orders 的 QR 是 Mercado Pago 订单 QR（BR Code 里可见 `mpqrinter…`），不是 BCB `/cob` 的 `txid` 收款；没有 `txid`/`cobrança` 的创建/查询端点。
- Orders 的 `payment_method` 还返回 `qr_code`、`qr_code_base64`、`transaction_security` 等自有字段；与 API Pix 的 `pix` 对象无关。

### 2.6 收款列表 / 轮询

- **没有 `GET /pix`**。标准 API Pix 的 `GET /pix`、`GET /pix/{e2eid}` 不存在。
- 商户侧有：
  - `GET /v1/orders?begin_date=…&end_date=…&limit=…&offset=…`（搜索订单；`begin_date`/`end_date` 必填；`limit` 最大 100；返回 `OrderSearchResult`，每行是 Order，含 `transactions.payments[]`）。[Orders API spec](https://github.com/mercadopago/openapi/blob/master/spec3.yaml)、[Search order](https://www.mercadopago.com.br/developers/en/reference/online-payments/checkout-api/search-order/get)
  - `GET /v1/orders/{id}` 返回完整 Order，Pix payment 的 `payment_method.e2e_id` 在这里可见。
  - `GET /v1/payments/search`（legacy）可按 `begin_date`/`end_date`、`status`、`external_reference` 等搜索，但 Payment schema 无 e2e。
- **最大窗口/保留期**：Orders/Payments 搜索文档没有给最大日期范围；Account money 报表单份最多 **60 天**（§4）。收据帮助页 [Onde encontro o comprovante do meu Pix?](https://www.mercadopago.com.br/ajuda/onde-encontro-o-comprovante-do-meu-pix_38178) 的 meta description 写 App 只保留最近 **12 个月**的 Pix 收据（§5）。因此“能往回拉多久”**未确认**，不要把报表的 60 天当成 Orders 搜索的上限。

### 2.7 e2e 的形态与规范化

- 真实收据：`E10573521202505211228xxxxxxxxxxx`、`E10573521202607131300xxxxxxxxxxx`、`D10573521202608131352xxxxxxxxxxx`——均为 32 字符，符合 BCB `^[ED][0-9A-Z]{8}[0-9]{12}[A-Za-z0-9]{11}$`。
- OpenAPI 示例：`PIXE18236120202509281610s04cf5a1234`——35 字符，`PIX` + 32 字符 e2e（其中 agent 是 Nubank 的 `18236120`）。这可能是文档写法，也可能是 Mercado Pago 真实返回值的前缀；**未确认**。
- 对 DREX 的建议（工作项）：接收 `e2e_id` 时先判 `^PIX(E[0-9A-Z]{8}[0-9]{12}[A-Za-z0-9]{11})$`，若命中则剥掉 `PIX` 再用 32 字符做 `e2e_id`；若直接是 32 字符则原样使用；其他形态拒绝并记录 raw。

## 3. 账户持有人的 Pix 出账

### 3.1 是否有出账 API

**有，但只有 Payouts（商户/卖家侧），且文档不返回 e2e。**

| 项目 | 内容 | 来源 |
|---|---|---|
| 端点 | `POST /v1/payouts` | [Payouts: Configure money transfers](https://www.mercadopago.com.br/developers/pt/docs/payouts/integration-configuration/money-transfers) |
| 批量 | 一个 payout 最多 **1000** 笔；每笔独立处理 | 同上 |
| Pix 请求字段 | `transactions[].type="pix"`；`transactions[].pix.type` ∈ `EMAIL`、`PHONE`、`CPF`、`CNPJ`、`PIX_CODE`；`transactions[].pix.chave`；`transactions[].amount.currency="BRL"`；`transactions[].amount.value`（最小 1，最大 10.000.000.000） | 同上 |
| 幂等 | `X-Idempotency-Key` 必填 | 同上 |
| 生产签名 | `X-signature`：用 Ed25519 私钥对**请求体**签名，Base64；公钥需提交给 Mercado Pago 集成团队；`X-enforce-signature: true` | [Payouts: Go to production](https://www.mercadopago.com.br/developers/pt/docs/payouts/go-to-production) |
| 响应字段 | payout `id`（`POP…`）、`status`、`external_reference`、`config.notification_url`、`transactions[].id`（`TOP…`）、`amount.currency`、`amount.value`、`external_reference` | 同上 |
| e2e | **文档化的响应/列表/webhook 都没有 `e2e_id`/`endToEndId` 字段**；只有 `TOP…` 内部交易 id | 同上、[Payouts: Notifications](https://www.mercadopago.com.br/developers/pt/docs/payouts/notifications) |
| 查询单笔 | `GET /v1/payouts/{payout_id}/transactions/{transaction_id}` | 同上 |
| 列批量内交易 | `GET /v1/payouts/{payout_id}/transactions?limit=…&offset=…`；`limit` 最大 100 | 同上 |
| 查全部历史 | **没有**跨 payout 的搜索/列表端点；只能拿已知 `payout_id` 查 | 同上；OpenAPI paths 只有 `/v1/payouts`、`/v1/payouts/{payout_id}/transactions`、`/v1/payouts/{payout_id}/transactions/{transaction_id}/cancel` |
| Who | 文档：源账户必须是 Mercado Pago 账户且有足够资金；源账户“acts as an intermediary between a service provider and one or more clients”，即卖家/平台/商户场景 | [Payouts: Overview](https://www.mercadopago.com.br/developers/pt/docs/payouts/overview) |

### 3.2 Payouts webhook

- 在 `POST /v1/payouts` 的 `config.notification_url` 指定；通知体示例：

```json
{
  "created_date": "2026-01-29T15:20:25.470+00:00",
  "external_reference": "MP0197",
  "id": "TOP01KKYN1QY2SS1MKAY4E5KM8WZ6",
  "last_updated_date": "2026-01-29T15:20:25.470+00:00",
  "payout": {
    "external_reference": "MP0197",
    "id": "POP01KKCFKH9J2C8TQSQZM4R3Z22C",
    "notification_url": "https://link-your-webhook-notification.com"
  },
  "status": "approved"
}
```

- 只有 `TOP…` 交易 id、`POP…` payout id、`status`/`status_detail`；**没有 e2e**。
- 接收方 22 秒内返回 200/201；否则每 15 分钟重试；第 3 次后期限延长但继续投递。[Payouts: Notifications](https://www.mercadopago.com.br/developers/pt/docs/payouts/notifications)

### 3.3 另一个 OpenAPI 端点（未文档化）

- `spec3.yaml` 还有 `POST /v1/transaction-intents/process`（“Create a disbursement (Pix or bank transfer)”，Brazil），以及 `GET /v1/transaction-intents/{id}`；请求示例含 `point_of_interaction.type="PIX"`、`transaction.amount`、`currency_id="BRL"`、`transaction.receiver`，但响应只写 “201 Transaction intent created”，**没有字段 schema**，开发者文档 sitemap 也没有该产品页。[spec3.yaml L2931](https://github.com/mercadopago/openapi/blob/master/spec3.yaml#L2931)
- 这可能是新的 Payouts/出款 API，但**无法确认**它是否返回 e2e、是否对普通商户开放；本次不作为主路径。

### 3.4 结论

- `sent_pix.api=yes`（Payouts），`sent_pix.carries_e2e=no`（文档化字段没有），`sent_pix.can_list_history=no`（只能按已知 payout id 查），`sent_pix.webhook=yes`（有状态通知，但不带 e2e），`sent_pix.who=company`（卖家/商户侧）。
- 个人账户持有人**没有**公开的出账 API；只能在 App 里发 Pix，然后分享收据。

## 4. 对账单（extrato）API

### 4.1 是否存在

**没有账户持有人的 extrato/statement API。** 官方 136 端点 OpenAPI 没有余额、流水、extrato、statement 端点；只有卖家侧的 **Reports**（Releases Report、Settlements Report）和 Account money 报表。[OpenAPI](https://github.com/mercadopago/openapi)、[Account money report](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/resources/reports/account-money/introduction)

- 报表可由面板手动生成，也可通过 API 创建/调度/下载；API 端点包括 `/v1/account/release_report/*`、`/v1/account/settlement_report/*`（OpenAPI tags `Releases Report`、`Settlements Report`）。
- 报表是 **CSV/XLSX 文件**，不是逐笔 JSON 交易 API；面向卖家/商户账户。

### 4.2 字段（Account money report）

关键列（逐字）：

| 列名 | 含义 | 是否有 e2e/对手方 |
|---|---|---|
| `USER_ID` | Seller account code（Cust ID），说明报表是卖家侧 | 否 |
| `SOURCE_ID` | Mercado Pago 交易 id（例如 order payment） | 否 |
| `EXTERNAL_REFERENCE` | 外部引用（order id、卖家自己的 id；转账等可能为空） | 否 |
| `PAYMENT_METHOD` | 支付方式 | 否 |
| `PAYMENT_METHOD_TYPE` | `credit_card`、`debit_card`、**`bank_transfer`（bank transfer and Pix）**、`account_money` 等 | 否 |
| `TRANSACTION_TYPE` | `SETTLEMENT`、`REFUND`、`CHARGEBACK`、`DISPUTE`、`WITHDRAWAL`、`WITHDRAWAL_CANCEL`、`PAYOUT`、`TRAVA_DE_RECEBIVEL` 等 | 否 |
| `TRANSACTION_AMOUNT` | 交易净额 | 否 |
| `TRANSACTION_DATE` | 交易创建时间 | 否 |
| `SETTLEMENT_DATE` | 审批/结算时间 | 否 |
| `OPERATION_TAGS` | 标签，含 `PIX`、`CASHOUT`（Pix Saque）、`EXTRACASHOUT`（Pix Troco） | 否 |
| `PAY_BANK_TRANSFER_ID` | 作为支付方式的银行转账的唯一标识（不是目标账号本身） | 只有内部标识，无姓名/证件 |

完整字段表：[Account money report fields](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/resources/reports/account-money/report-fields)。

**没有 `endToEndId`/`e2e_id` 列，没有对手方姓名、CPF/CNPJ、ISPB。** `SOURCE_ID` 不是 e2e；`EXTERNAL_REFERENCE` 也不是。

### 4.3 历史深度

- 单份报表最多 **60 天**数据；报表可按日/周/月调度；日期选择通过 API 时用 UTC/GMT-0，通过网页时按账户时区。([Generate report](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/resources/reports/account-money/generate))
- 文档没有给“账户总历史保留多久”；60 天是单次生成窗口，不是总保留期。**总保留期未确认。**

### 4.4 结论

`statement_api.offered=no`（无 extrato API）；`carries_e2e=no`；`carries_counterparty=no`；`who=company`（只有卖家报表这一最接近的导出面）。报表可用于金额/日期对账，但不能生成 DREX 的已确认 Pix 条目。

## 5. 收据（comprovante）

### 5.1 分享形态

- **App**：`Extrato` → 找到交易 → `Salvar comprovante` 或 `Compartilhar`；可存相册、发 WhatsApp 或 **e-mail**。([官方博客](https://www.mercadopago.com.br/blog/salvar-conferir-comprovante-pagamento))
- **网页**：`Seu dinheiro` → `Extrato` → 交易详情 → **`Baixar comprovante`**，保存为 **PDF**。([同上](https://www.mercadopago.com.br/blog/salvar-conferir-comprovante-pagamento))
- 公开实样既有图片（Scribd 手机截图），也有真实 PDF（Chrome 打印的收据页面，Skia/PDF，带文本层）。因此 `share_formats` 至少含 `image` 与 `pdf_text`。
- 官方帮助页标题“Onde encontro o comprovante do meu Pix?”的 meta description 写“comprovantes dos Pix feitos nos **últimos 12 meses** no seu app”；博客又说历史“sem prazo de expiração”。两者矛盾，保留期见 §9。[帮助页](https://www.mercadopago.com.br/ajuda/onde-encontro-o-comprovante-do-meu-pix_38178)

### 5.2 真实版式（本次新增证据）

#### A. 2026 退款收据 — 真实 PDF 文本层（`copied`）

来源：third-party upload (URL withheld)（1 页，Skia/PDF，Chrome Headless 打印）。`pdftotext -layout` 逐字：

```text
Comprovante de transferência
Domingo, 9 de agosto de 2026, às 17:01:28.

R$ 340

De
FULANO DE TAL
CPF: ***.000.000-**
BANCO SANTANDER (BRASIL) S.A.
Número da conta: 00000000

Para
RACETIME INSCRICOES ONLINE
CNPJ: 00000000000000
Mercado Pago
Agência: 0001
Número da conta: 00000000000

Número da transação do Mercado Pago
000000000000
ID de transação PIX
E90400888202608092001xxxxxxxxxxx

Histórico de devoluções
Detalhe da transferência original

Data: Quinta-feira, 13 de Agosto de 2026
Valor original: R$ 340
Estado: Devolução aprovada
Número da transação do Mercado Pago: 0000000000
ID de devolução Pix:
D10573521202608131352xxxxxxxxxxx
```

要点：

- e2e 标签是 **`ID de transação PIX`**（大写 PIX），值是 32 字符 `E90400888…`（付款方 Santander 的 ISPB）。
- 退款 id 标签是 **`ID de devolução Pix`**，值是 32 字符 `D10573521…`（Mercado Pago 发起退款）。
- **`Número da transação do Mercado Pago` 在同一张收据出现两次，值分别是 12 位 `000000000000` 和 10 位 `0000000000`，都不是 e2e**；这是解析器最重要的陷阱。
- 金额是 **`R$ 340`**（无小数）；日期是 `Domingo, 9 de agosto de 2026, às 17:01:28.`（长格式，葡萄牙语月份）。
- 双方块是 `De` / `Para`；机构名与账号在各自块内；付款方 CPF 掩码 `***.000.000-**`，收款方 CNPJ 完整 `00000000000000`。

#### B. 2026 Pix 收据 — Scribd 实样（`sample`）

来源：third-party upload (URL withheld)（公开上传；文本为 Scribd 提取，非本机 OCR）。关键行：

```text
Comprovante de Pix

13/julho/2026 às 10:00:47.

R$ 350

De
FULANO DE TAL
CPF: ***.000.000-**Mercado Pago
Para
CICLANO DE TAL
CPF: ***.000.000-**Banco Bradesco S.A.
N.° transação do Mercado Pago
000000000000
ID de transação Pix
E10573521202607131300xxxxxxxxxxx
```

要点：

- 标题 **`Comprovante de Pix`**；日期 `13/julho/2026 às 10:00:47.`（`dd/月名/yyyy`）；金额 `R$ 350`（无小数）。
- 12 位 `168570714042` 在 **`N.° transação do Mercado Pago`** 下，是内部号；e2e 在 **`ID de transação Pix`**（小写 Pix）下，值 `E10573521…`。
- 文本层把 `CPF: ***…**` 与机构名（`Mercado Pago`、`Banco Bradesco S.A.`）粘在同一行；真实 PDF 可能是分行的，但解析器要能容错。

#### C. 2025 收据 — Scribd 实样（`sample`）

来源：third-party upload (URL withheld)（R$ 80，2025-05-21，[name] → [name]）。关键行：

```text
CPF: ***.000.000-**Mercado Pago Agência: 0001 Número da conta: 00000000000
...
CPF: ***.000.000-**BANCO DO BRASIL S.A. Agência: 0000 Número da conta: 000000
Número da transação do Mercado Pago
E10573521202505211228xxxxxxxxxxx
```

要点：

- 这一版把 **e2e 放在 `Número da transação do Mercado Pago`** 下；2026 版同一标签变成 12 位内部号。**不能按标签判断值，必须按 32 字符形状判断。**
- 双方块仍是 `De`/`Para`；Mercado Pago 账户显示 `Agência: 0001` + `Número da conta`。

#### D. 2024 版 — 仓库既有研究（`existing`）

`docs/research/receipt-layouts.md` §2.9 记录：标签 `ID da transação Pix`，日期 `Quarta-feira, 15 de Maio de 2024 as 12:00:20`，金额 `R$ 0,01`，样本 `third-party upload (URL withheld)`（reconstructed，未取得完整文本层）。本次没有重新验证该 2024 样本；它说明标签至少还有 **`ID da transação Pix`**（da）这一变体。

### 5.3 标签与陷阱总结

| 版式/年份 | e2e 标签 | e2e 值示例 | 同页陷阱 |
|---|---|---|---|
| 2026 退款 PDF | `ID de transação PIX` | `E90400888202608092001xxxxxxxxxxx` | `Número da transação do Mercado Pago` = 12/10 位内部号；`ID de devolução Pix` = `D…`（退款 id，不是原 e2e） |
| 2026 Pix（Scribd） | `ID de transação Pix` | `E10573521202607131300xxxxxxxxxxx` | `N.° transação do Mercado Pago` = 12 位内部号 |
| 2025（Scribd） | `Número da transação do Mercado Pago` | `E10573521202505211228xxxxxxxxxxx` | 标签本身看起来像内部号，值却是 e2e |
| 2024（既有） | `ID da transação Pix` | `E10573521…` | `Código de autenticação`（hash） |

**对 DREX 解析器的含义**：现有 `server/src/receipt.ts` 的 `idCandidates()` 是按形状扫描全文（`LOOSE_E2E`），不是按标签，所以上述标签变体不会阻止 e2e 选中；但 `LABELS.e2e` 包含 `id da transacao pix`、`id da transacao` 等，**没有** `id de transacao pix`；`LABELS.refundOf` 也没有 `id de devolucao pix`。更重要的是**金额**：2026 Pix 收据是裸 `R$ 350`（没有 `Valor`/`Total` 标签、没有小数），会落到 `receiptAmount()` 的货币正则，而该正则要求 `,\d{2}`，因此会失败；2026 退款 PDF 有 `Valor original: R$ 340`，走标签路径 + `decimalToCents()` 可以成功，但不应依赖这个标签（详见 §8）。退款收据的 `D…` 会因 `selected` 优先 `D` 而被选中，`refund_of` 会从全文的 `E…` 兜底找到，但 `ID de devolução Pix` 标签本身不在 `LABELS.refundOf` 中。

### 5.4 是否邮件发送收据

- 官方流程是**用户手动分享**：App 里可选“enviar por WhatsApp ou e-mail”，网页里是“Baixar comprovante”PDF。没有文档说 Mercado Pago 会在交易后自动把完整收据正文发到邮箱。
- 卖家帮助页“Como eu envio o comprovante do pagamento para meu cliente?”讲的是卖家**重新发送/打印**给客户，不是银行自动邮件。[帮助页](https://www.mercadopago.com.br/ajuda/como-eu-reimprimo-ou-reenvio-o-comprovante-de-pagamento_17697)
- 因此 `emails_receipt=unknown`：没有“自动邮件”证据，但也不能证明绝对没有。见 §9。

### 5.5 是否有公开实样

有：本次找到 1 份真实 PDF（带文本层，退款收据）和 2 份 Scribd 公开实样（2025 转账、2026 Pix）。`sample_published=yes`。

## 6. Open Finance

### 6.1 是否是数据 transmissor

**是。** Open Finance Brasil 官方 Dashboard 的 **“Maiores transmissores”** 页面（按 API 调用量排名）内嵌数据含 `MERCADO PAGO`，`total` 为 16.416.741.837；页面说明该图表展示“instituições participantes que atuam como transmissores de dados”。[Dashboard — ranking/transmitters](https://dashboard.openfinancebrasil.org.br/transactional-data/ranking/transmitters)

- 按该榜单的定义（“instituições participantes que atuam como transmissores de dados”），Mercado Pago 作为 **detentor de conta / transmissor** 向其他参与机构共享其支付账户数据；不只是作为 receptor 从别家拉数据。这是基于官方榜单的推断，榜单本身没有逐项列出共享的数据类别。
- Mercado Pago 自己的博客主要讲“把别家数据分享给 Mercado Pago”（它是 receptor），但官方 Dashboard 的 transmitter 榜单把它列为 transmissor；两者不矛盾：它同时是 receptor 和 transmitter。[Mercado Pago 博客：Open Finance na sua conta](https://www.mercadopago.com.br/blog/open-finance-conta-mercado-pago)

### 6.2 聚合器覆盖

| 聚合器 | 是否列出 Mercado Pago | 具体行 | 来源 |
|---|---|---|---|
| **Pluggy** | 是 | `Mercado Pago | Pessoal, Empresarial | 🟢 🟢 🟢 🟢 🟢`（Identity、Accounts、Credit Cards、Transactions、Payment Data 全绿） | [Pluggy Open Finance coverage](https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage) |
| **Belvo** | 是 | `Mercado Pago ofmercadopago_br_retail`（Varejo）与 `ofmercadopago_br_business`（Negócios）；Accounts/Transactions 绿；12 个月交易 | [Belvo instituições disponíveis](https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions) |
| **Klavi** | 是 | 机构码 `323`，`Mercado Pago`，段 `BOTH` | [Klavi participant institutions](https://docs.klavi.ai/connect/participant-institutions) |
| Celcoin | 未确认 | 公开文档没有机构清单；其 Open Finance 产品页只描述 API | 见 §9 |
| Openi | 未确认 | 公开文档没有机构清单 | 见 §9 |

### 6.3 关键限制：Open Finance 交易行没有 e2e

- Open Finance Brasil Accounts API 的 transaction 资源没有 `endToEndId` 字段；`transactionId` 是机构交易标识，不保证是 e2e。详见仓库 `docs/research/aggregators.md` 与官方字段字典：[accountsGetAccountsAccountIdTransactions_v2.5.0.csv](https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/dictionary/accountsGetAccountsAccountIdTransactions_v2.5.0.csv)。
- 因此通过 Pluggy/Belvo/Klavi 拉 Mercado Pago 的交易，**不能假设**每行带 e2e；只能把 `transactionId`/`providerId`/`referenceNumber` 拿去试 32 字符正则，命中才当已确认条目，否则按 DREX 的 unconfirmed 路径处理。
- Mercado Pago 是否把 e2e 塞进 `transactionId` 或 Pluggy 的 `referenceNumber`，**未确认**；这值得用真实 consent 做一次字段抽样。

## 7. 成本与接入摩擦

### 7.1 费率（公开页面）

- 当前 **Código QR e Pix** 产品页显示：`Pix Na hora 0,49%`；`Débito Na hora 1,99%`；`Crédito 4,98% / 3,98%`（按即时/30 天）。[产品页](https://www.mercadopago.com.br/ferramentas-para-vender/codigo-qr-e-pix)
- 官方博客另称：多数卖家 Pix 收款 **0%**；新 CNPJ 卖家且月流水从 **R$ 15.000** 起为 **0,49%**。[博客](https://www.mercadopago.com.br/blog/quanto-custa-receber-pagamentos-via-pix-e-codigo-qr)
- 两者不一致，且博客可能有时效/促销条件；以面板 **Custos** 显示为准。对 DREX 来说，费率不是阻断项，但企业路径要按实际合同核算。

### 7.2 接入摩擦

| 项目 | 情况 | 来源 |
|---|---|---|
| 申请应用 | 自助；测试 Access Token 自动生成，`APP_USR` 前缀 | [Orders: Create application](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/create-application) |
| 生产激活（Orders） | 自助：面板 → Credentials → Production → Activate；填业务领域和网站，接受条款；无人工审批文档 | [Orders: Go to production](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/go-to-production) |
| 生产激活（Payouts） | 同样自助激活，但 **Ed25519 公钥要联系 Mercado Pago 集成团队提交**；生产请求必须带 `X-signature`，`X-enforce-signature: true` | [Payouts: Go to production](https://www.mercadopago.com.br/developers/pt/docs/payouts/go-to-production) |
| 月费/最低合同 | 开发者文档没有公开月费或最低合同；按交易收费 | 官方文档未见；产品页只列交易费率 |
| 生产时间 | 未公布；Orders 自助可即时，Payouts 公钥交换取决于集成团队 | 见 §9 |
| 证书 | 不需要 mTLS/ICP-Brasil 客户端证书；Payouts 用 Ed25519 请求签名 | [Payouts: Go to production](https://www.mercadopago.com.br/developers/pt/docs/payouts/go-to-production) |
| 沙箱 | 免费 Test 环境、测试 token、`X-test-token: true` | [Payouts: Credentials](https://www.mercadopago.com.br/developers/pt/docs/payouts/resources/credentials) |

**结论**：Orders 收款路径的摩擦远低于 BCB API Pix（无合同、无证书、无按 key 注册 webhook）；Payouts 出款路径多一道人工公钥交换和 Ed25519 签名。个人账户没有可申请的 API，摩擦是“只能手工分享收据”。

## 8. DREX 需要做什么

### 8.1 最佳可用路径

**个人账户（PF）**

1. 没有公开 API 可以拉“我的 Pix 入/出 + e2e”。
2. 最佳路径：App `Extrato` → 交易 → `Salvar comprovante`/`Compartilhar`，把 PDF 或图片交给 DREX Android App；App 读 PDF 文本层或 OCR，向 `POST /v1/ingest/receipt` 发送文本。本次验证的 2026 退款 PDF 是 Chrome 打印的收据页面（Skia/PDF），有文本层；原生“Baixar comprovante”PDF 是否同样有文本层未单独验证（见 §9）。图片则 `"ocr":true`。
3. 可选：用 Pluggy/Belvo/Klavi 的 Open Finance 连接器做“发现/补全”（余额、交易、对手方证件），但交易行没有 e2e，只能生成 unconfirmed 条目，再用收据的 e2e 确认。个人免费层可看 **Meu Pluggy**，但仓库 `docs/research/aggregators.md` 指出它明确缺 PIX，且商业用途受限；不要把它当 e2e 主路径。

**企业账户（PJ/卖家）**

1. **收款**：Orders API 创建 Pix 订单（`POST /v1/orders`，`transactions.payments[].payment_method.id="pix"`），拿 `qr_code`/`qr_code_base64`；客户支付后，`Order` 的 `transactions.payments[].payment_method.e2e_id` 是 e2e。
2. **通知**：配置 Order webhook（HMAC `x-signature`）；通知体含完整 Order，Pix 的 `payment_method.e2e_id` 若存在可直接入库；不存在则 `GET /v1/orders/{id}` 兜底。
3. **出款**：Payouts `POST /v1/payouts` 按 Pix key 出款；文档不返回 e2e，不能单独生成已确认 Pix 条目。用收据（如果 Mercado Pago 给出款收据）或 Open Finance 补 e2e；否则只能做对账，不能进 DREX 的已确认历史。
4. **对账**：Account money / Settlements 报表，单份 ≤60 天；字段 `SOURCE_ID`、`EXTERNAL_REFERENCE`、`TRANSACTION_TYPE`、`TRANSACTION_AMOUNT`、`TRANSACTION_DATE`、`OPERATION_TAGS=PIX`；没有 e2e/对手方，只能辅助核对金额和日期。
5. **Open Finance**：Pluggy/Belvo/Klavi 拉 Mercado Pago 企业账户的交易/余额；同样没有 e2e，按 unconfirmed 处理。

### 8.2 具体工作项

> 以下是给 DREX 的实现清单，按“先做个人收据、再做企业收款、最后做出款/对账”排序。文件路径是仓库内路径；本次只侦察，未改代码。

1. **收据金额：支持无小数的 `R$ 350` / `R$ 340`。**
   - 现状：`server/src/receipt.ts` 的 `receiptAmount()` 先用标签找 `Valor original`/`Valor`/`Total`；找不到时用正则 `R\$\s*(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}`，要求 `,\d{2}`。2026 Mercado Pago 的 Pix 收据是裸 `R$ 350`，没有金额标签，会失败；2026 退款 PDF 的 `Valor original: R$ 340` 走标签路径可成功，但不应依赖该标签。
   - 改法：允许 `R\$\s*(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{2})?`；仅当有 `R$` 货币标记时接受整数雷亚尔，避免把普通数字误当金额；`decimalToCents()` 本身已支持 `350` → 35000。
   - 测试：用 §5.2 的 2026 Pix 文本（裸 `R$ 350`）和 2026 退款 PDF 文本（`Valor original: R$ 340`）做 fixture；前者是失败回归，后者防标签路径退化。

2. **收据标签：补 `ID de transação PIX` / `ID de transação Pix` / `ID de devolução Pix`。**
   - 现状：`LABELS.e2e` 有 `id da transacao pix`、`id da transacao` 等，但没有 `id de transacao pix`；`LABELS.refundOf` 没有 `id de devolucao pix`。
   - e2e 选取本身是按 `LOOSE_E2E` 形状扫描，不依赖标签，所以主 id 不会丢；补标签主要是让 `refund_of`、`txid` 和诊断信息更稳。
   - 注意：**不要把 `Número da transação do Mercado Pago` 加进 e2e 标签**；它在 2026 版是 12 位内部号，在 2025 版却是 e2e。保持“按形状”是唯一安全的做法。

3. **收据 fixture：覆盖 2025/2026/退款三种版式。**
   - 新增 `server/test/fixtures/receipts/` 下的 Mercado Pago 样例：
     - 2025：`Número da transação do Mercado Pago` 后接 `E10573521202505211228xxxxxxxxxxx`。
     - 2026：`Comprovante de Pix`、`13/julho/2026 às 10:00:47.`、`R$ 350`、`N.° transação do Mercado Pago` 12 位 + `ID de transação Pix` e2e。
     - 2026 退款：`ID de transação PIX`（E90400888…）+ `ID de devolução Pix`（D10573521…）+ 两个 `Número da transação do Mercado Pago` 内部号。
   - 断言：`e2e_id` 选 32 字符值；`kind=refund` 且 `refund_of` 指向 E；`amount_cents` 正确；日期按 `America/Sao_Paulo` 解析；`counterparty.bank_name` 不被 12 位内部号污染。

4. **收据：处理 `CPF: ***…**Mercado Pago` / `CPF: ***…**Banco Bradesco S.A.` 粘连。**
   - 2026 Scribd 文本层把证件和机构名粘在一行；`partyFrom()` 的机构 fallback 会排除以 `CPF` 开头的行，可能得到 `bank_name=null`。
   - 改法：在 `partyFrom()` 里先按 `CPF/CNPJ` 标签切出证件，再把同一行剩余部分作为机构候选；或在 `looksLikeDocument` 之后清理尾随机构名。

5. **企业收款连接器：Orders API → `POST /v1/ingest/pix`。**
   - 拉取：`GET /v1/orders?begin_date=…&end_date=…&limit=100&offset=…`（订单搜索）；对每笔 `GET /v1/orders/{id}`。
   - 映射：`e2e_id` ← `transactions.payments[].payment_method.e2e_id`；`direction="in"`；`amount_cents` ← `amount` 或 `paid_amount`（十进制字符串 → 分，禁用浮点）；`occurred_at` ← 订单 `last_updated_date`（`status=processed` 时）或 Payment 的 `date_approved`（需用真实响应确认）；`description` ← `external_reference`/订单描述；`txid`/`refund_of` 留 `null`。
   - `counterparty`：Orders 的 `payer` 可能有姓名/证件；没有就留 `null`。**不要**用 e2e 的 agent 段反推对手方 ISPB（BCB 规则不允许，Open Finance 发起的 Pix 前缀可能是 CNPJ）。
   - 幂等：同一 e2e 重复推送由 DREX 的 `(e2e_id, account_id)` 去重。

6. **企业 webhook：验 `x-signature`，处理 Order 通知。**
   - 取 `x-signature` 的 `ts`/`v1`、`x-request-id`、URL query 的 `data.id`；按 `id:<data.id>;request-id:<x-request-id>;ts:<ts>;` 做 HMAC-SHA256，hex 比较。
   - 22 秒内返回 200/201；接受重试；不要依赖 mTLS/IP allowlist。
   - 通知体 `type="order"` 时，`data` 是 Order；优先从 `data.transactions.payments[].payment_method.e2e_id` 取 e2e；缺失时 `GET /v1/orders/{data.id}`。
   - 注意：文档的 Order 通知示例是信用卡，不是 Pix；Pix 的 webhook 是否总带 `e2e_id` **未确认**，所以 GET 兜底必须实现。

7. **e2e 规范化：剥 `PIX` 前缀。**
   - 输入可能是 `PIXE18236120202509281610s04cf5a1234`（OpenAPI 示例，35 字符）；先匹配 `^PIX(E[0-9A-Z]{8}[0-9]{12}[A-Za-z0-9]{11})$`，命中则取后 32 字符；再按 DREX 的 `^[ED][0-9A-Z]{8}[0-9]{12}[A-Za-z0-9]{11}$` 校验。不要直接把 35 字符传给 `POST /v1/ingest/pix`。

8. **Payouts：只做对账，不伪造 e2e。**
   - `POST /v1/payouts` 出款；`GET /v1/payouts/{payout_id}/transactions/{transaction_id}` 取状态；webhook 只给 `TOP…`/`POP…`，没有 e2e。
   - 不要用 `TOP…` 当 e2e；如果业务要求把出款进 DREX 历史，必须从收据/其他渠道拿到 e2e，或者扩展契约增加“按 payout 交易 id 的 unconfirmed 条目”（这是契约变更，不是连接器能单独解决的）。
   - 生产环境要实现 Ed25519 `X-signature` + `X-enforce-signature: true`，并与 Mercado Pago 集成团队交换公钥。

9. **Open Finance：只做发现/补全。**
   - 用 Pluggy/Belvo/Klavi 拉 Mercado Pago 账户与交易；映射 `creditDebitType`、`transactionAmount`、`transactionDateTime`、`partieCnpjCpf`、`codeISPB`（若有）到 `POST /v1/ingest/open-finance`。
   - `transactionId`/`providerId`/`referenceNumber` 只有命中 32 字符 e2e 正则才当已确认；否则走 unconfirmed。不要假设聚合器一定给 e2e。

10. **报表：≤60 天窗口，只做对账。**
    - 解析 Account money CSV：`SOURCE_ID`、`EXTERNAL_REFERENCE`、`TRANSACTION_TYPE`、`TRANSACTION_AMOUNT`、`TRANSACTION_DATE`、`OPERATION_TAGS`；按 `TRANSACTION_TYPE=SETTLEMENT/REFUND/WITHDRAWAL/PAYOUT` 分类。
    - 没有 e2e/对手方，不能生成已确认 Pix 条目；只能用于核对金额/日期、发现漏掉的收据。

11. **文档/目录：ISPB 已在 `server/data/participants.json`（10573521），无需新增；把 Mercado Pago 的标签变体、`E10573521` 前缀、`PIX` 前缀陷阱写进 `docs/CONNECTORS.md`/收据研究，避免后来者按标签硬编码。**

## 9. Unverified（未确认）

以下各项**没有**在一手来源中确认；JSON 中相应字段用 `unknown` 或已在正文标注：

1. **Orders API 真实响应是否总带 `PIX` 前缀**：OpenAPI 示例是 `PIXE182361…`（35 字符），真实收据是 32 字符 `E10573521…`；无法确认 API 线上返回值是否带前缀。
2. **Pix 的 Order webhook 是否总包含 `e2e_id`**：文档的 Order 通知示例是信用卡；`OrderTransactionPayment.payment_method` schema 有 `e2e_id`，但 Pix 通知示例未给出。GET `/v1/orders/{id}` 是必需的兜底。
3. **Pix 订单的准确 `occurred_at`**：Order 有 `created_date`/`last_updated_date`，Payment 资源有 `date_created`/`date_approved`；Order 的 `transactions.payments[]` 示例没有支付时间字段。用哪个时间作为结算时间未确认。
4. **Orders/Payments 搜索的最大日期窗口与保留期**：文档没有给上限；60 天只是 Account money 报表的单份窗口。App 收据帮助页的 meta 说 12 个月，博客说无过期，二者矛盾。
5. **Mercado Pago 是否自动邮件发送收据**：只确认了用户在 App/网页手动分享（WhatsApp/e-mail/PDF）；没有自动邮件正文的证据。
6. **Payouts 是否在未文档化字段中返回 e2e**：文档化响应/列表/webhook 都没有 e2e；不能证明线上绝对没有额外字段。
7. **个人账户能否使用 Payouts**：文档说“seller account”/“service provider and clients”，没有明确 CNPJ 限制；PF 卖家可能可用，但个人非卖家不可用。
8. **Mercado Pago 的 Open Finance `transactionId` 是否含 e2e**：官方 Accounts API 没有 `endToEndId`；Mercado Pago 是否把 e2e 塞进 `transactionId` 未抽样验证。
9. **`ID da transação Pix`（2024 版）是否仍在使用**：仓库既有研究记录该标签；本次没有重新取得 2024 完整样本。
10. **原生 `Baixar comprovante` PDF 是否带文本层**：本次验证的是 Chrome 打印的收据页面（Skia/PDF，文本层可提取）；原生下载 PDF 可能同样是 HTML→PDF，但未单独验证。
11. **Celcoin / Openi 是否支持 Mercado Pago**：公开文档没有机构清单；只确认了 Pluggy、Belvo、Klavi。
12. **Payouts 生产公钥交换的耗时/审批 SLA**：文档只说“contact the Integrations team”，没有时限。
13. **报表总历史保留期**：只确认单份最多 60 天；账户能往回生成多久未说明。
14. **API 费率/最低合同**：只找到交易费率，没有开发者月费或最低合同页面。
15. **`/v1/transaction-intents/process` 的响应字段与开放范围**：OpenAPI 有路径，但无字段 schema/产品文档；无法确认是否返回 e2e、是否对普通商户开放。
16. **是否存在未公开的企业级 BCB API Pix 或个人账户 Pix API**：公开的 136 端点 OpenAPI 与开发者文档都没有；不能排除 Mercado Pago 对大客户提供私有接口。本文的 `offered=no` 仅指公开可申请的产品。

---

### 主要一手来源索引

- 官方开发者门户：<https://www.mercadopago.com.br/developers/pt>
- 官方 OpenAPI（136 endpoints）：<https://github.com/mercadopago/openapi>、<https://github.com/mercadopago/openapi/blob/master/spec3.yaml>
- Pix（Orders）：<https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/payment-integration/websites/pix>
- Get order（含 `e2e_id` 示例）：<https://www.mercadopago.com.br/developers/en/reference/online-payments/checkout-api/get-order/get>
- Orders 通知：<https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/notifications>
- Webhooks/签名：<https://www.mercadopago.com.br/developers/pt/docs/qr-code/additional-content/your-integrations/notifications/webhooks>
- Payouts：<https://www.mercadopago.com.br/developers/pt/docs/payouts/overview>、<https://www.mercadopago.com.br/developers/pt/docs/payouts/integration-configuration/money-transfers>、<https://www.mercadopago.com.br/developers/pt/docs/payouts/notifications>、<https://www.mercadopago.com.br/developers/pt/docs/payouts/go-to-production>
- 报表：<https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/resources/reports/account-money/introduction>、<https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/resources/reports/account-money/report-fields>、<https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/resources/reports/account-money/generate>
- 收据：<https://www.mercadopago.com.br/blog/salvar-conferir-comprovante-pagamento>、<https://www.mercadopago.com.br/ajuda/onde-encontro-o-comprovante-do-meu-pix_38178>、真实 PDF（退款）third-party upload (URL withheld)、Scribd 2025 third-party upload (URL withheld)、Scribd 2026 third-party upload (URL withheld)
- Open Finance：<https://dashboard.openfinancebrasil.org.br/transactional-data/ranking/transmitters>、<https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage>、<https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions>、<https://docs.klavi.ai/connect/participant-institutions>
- 费率：<https://www.mercadopago.com.br/ferramentas-para-vender/codigo-qr-e-pix>、<https://www.mercadopago.com.br/blog/quanto-custa-receber-pagamentos-via-pix-e-codigo-qr>
- 身份：<https://www.mercadopago.com.br/privacidade/declaracao-privacidade/current/anexo-juridico-brasil_31199>、`server/data/participants.json`
