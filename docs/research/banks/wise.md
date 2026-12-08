# Wise (Wise Brasil) — DREX 兼容性侦察（2026-12-07）

范围：Wise 在巴西面向账户持有人的 Pix 数据出口。只读仓库；本文件与 `wise.json` 是唯一产物。
方法：优先读 Wise 官方文档的 `.md` 源（`docs.wise.com/...md`，服务器直接返回正文，避免 SPA 壳）、
Wise 帮助中心文章、Wise 巴西法律页、Open Finance 官方目录 `participants` JSON、以及 Pluggy/Belvo/
Klavi 的官方机构清单。所有价格与条款为 2026-12-07 页面所载，最终以合同为准。

背景：仓库 `_ranking.md` 第 219 行记录 Wise 以 3,563,571 个已登记 Pix 键排第 28（份额 0.3443%）。

---

## 1. 身份与客群

| 项 | 值 | 来源 |
|---|---|---|
| 支付机构法人 | **Wise Brasil Instituição de Pagamento Ltda.**（“Wise Pagamentos”） | Wise 帮助中心《How is Wise regulated in each country and region?》：<https://wise.com/help/articles/2932693/how-is-wise-regulated-in-each-country-and-region> |
| CNPJ | **40.571.694/0001-31** | 同上；Open Finance 目录 `RegistrationNumber=40571694000131`：<https://data.directory.openbankingbrasil.org.br/participants> |
| ISPB | **40571694** | 仓库 `server/data/participants.json`（`WISE BRASIL IP LTDA.`）；Open Finance 目录同一组织 `WISE BRASIL INSTITUICAO DE PAGAMENTO LTDA`，`Size=IP DETENTORA`，`RegistrationNumber=40571694000131`：<https://data.directory.openbankingbrasil.org.br/participants> |
| 关联汇兑机构 | **Wise Brasil Corretora de Câmbio Ltda.**，CNPJ **36.588.217/0001-01**；Wise Pagamentos 属于以该 Corretora 为首的审慎集团 | 同上的监管帮助页；Pix QR 补充条款：<https://wise.com/br/legal/qr-code-supplement-pt> |
| 地址 | Rua Girassol, 555, 1º andar, Vila Madalena, São Paulo/SP, CEP 05.433-001 | 监管帮助页；Open Finance 目录 |
| Pix 参与者状态 | Open Finance 目录标签：`Obrigatório no arranjo Pix`、`Homologada no Pix Tester`、`Instituicao de Pagamento` | <https://data.directory.openbankingbrasil.org.br/participants> |
| 客群 | **个人 + 企业（含 MEI）** | 见下 |

客群证据：

- Wise 帮助中心明说 Pix 面向 “customers and businesses with addresses registered in Brazil”；个人最多
  5 个 Pix 键，企业最多 20 个，键类型可为 CPF、CNPJ、电话、邮箱或随机键：<https://wise.com/help/articles/5ovNPaOp8MGAlYmDcSIfFe/using-pix-with-wise>
- 巴西企业账户可开 Wise Business，法律类型明确包含 **MEI（Empresário Individual，法律性质代码 213-5）**、
  Ltda/Unipessoal（206-2）、Sociedade Unipessoal de Advocacia（232-1）：<https://wise.com/help/articles/7hdqRgpo7Otr84XRtMBdqv/how-do-i-open-a-wise-account-for-my-brazilian-business>
- BRL 账户资料的收款限额同时给出个人与企业两档：个人 250,000 BRL/笔，企业 5,000 USD/笔；收款费 None，
  到账即时：<https://wise.com/help/articles/5QmvUSedxs8i1KVPeRUE30/how-do-i-receive-money-with-my-brl-account-details>

**矛盾点（必须记录）**：同一篇巴西企业账户帮助文章在 “You currently won't be able to” 下列出
**“Receive BRL”**（<https://wise.com/help/articles/7hdqRgpo7Otr84XRtMBdqv/how-do-i-open-a-wise-account-for-my-brazilian-business>），
但 Pix 文章说企业可有 20 个键并可收款，BRL 账户资料页又给出企业收款限额。两者不能同时成立。
我按“企业可持有/发送 Pix、能否收 BRL 视账户状态而定”处理，并在 Unverified 里列为待确认。
Wise 巴西企业落地页的文案则写 “incluindo Reais através da sua Chave Pix”
（<https://wise.com/br/business/>）。

---

## 2. Banco Central API Pix（收款侧）

### 2.1 是否提供、给谁

**没有面向账户持有人的 BCB API Pix 产品。** Wise 作为 Pix 参与者（`Obrigatório no arranjo Pix`）
在机构侧必然接 BCB 的 Pix 接口 `[INFERENCE]`，但其**公开**开发者产品是 **Wise Platform API**，
不是 `POST /cob`、`GET /pix`、`PUT /webhook/{chave}` 那套 API Pix。证据：

- Wise Platform API 参考的完整资源目录里没有 `cob`、`cobv`、`lotecobv`、`loc`、`pix`、`webhook/{chave}`
  任何一项；资源是 Quote、Recipient、Transfer、Balance、Profile、Rate、Incoming Transfer、Activity、
  Balance Statement、Webhook 等：<https://docs.wise.com/api-reference>
- Wise 的 “Brazil / PIX Payments” 文档描述的是**合作方如何把钱汇入 Wise**（生成 Pix 码、把 transfer ID
  放进 Pix 附言），不是 Wise 账户持有人如何用 API 收 Pix：<https://docs.wise.com/guides/regional/brazil/pix-payments>
- 个人 API token 明确只适用于 **Wise 企业账户**，且只开放 quote、recipient、transfer、batch group、
  transfer events 等端点；“retrieving balance statements” 仅对美国、加拿大、澳大利亚、新西兰、新加坡、
  马来西亚账户开放，**巴西不在其中**：<https://docs.wise.com/guides/developer/auth-and-security/personal-api-token>
- 完整 Platform API 需要 **partnership agreement + OAuth 2.0 + mTLS**，凭证在 Developer Hub 由 Wise 的
  sales/implementation 团队开通：<https://docs.wise.com/guides/developer/auth-and-security>

因此 `api_pix.offered = "no"` 的口径是：**没有公开的、账户持有人可自助开通的 BCB API Pix**；
机构侧的 Pix 参与者接口不向客户暴露。

“给谁”分两层：

- **BCB API Pix**：无。个人、MEI、企业都没有 `cob`/`pix`/`webhook` 端点可用。
- **Wise Platform API**：给签了 partnership agreement 的银行、金融机构、平台与企业合作方；
  不是给 Wise 个人账户持有人。Wise Business 账户持有人只能拿 personal token，且端点受限：
  <https://docs.wise.com/guides/developer/auth-and-security>、
  <https://docs.wise.com/guides/developer/auth-and-security/personal-api-token>

### 2.2 凭证、OAuth、证书、沙箱

- 生产基址 `https://api.wise.com/2027Q2`，沙箱 `https://api.wise-sandbox.com/2027Q2`
  （mTLS 另有 `api-mtls.*`）：<https://docs.wise.com/api-reference>
- 合作方在 onboarding 时由 Wise 销售/实施团队发放 **client ID**（sandbox 与 production 各一套），
  在 Developer Hub 生成 **client secret**：<https://docs.wise.com/guides/developer>
- OAuth 2.0 token 类型：client credentials（应用级，12 小时）、user access token（profile 级，12 小时）、
  refresh token（最长 20 年）；`POST /oauth/token` 必须 `application/x-www-form-urlencoded`：
  <https://docs.wise.com/guides/developer/auth-and-security/oauth-2-setup>
- **OAuth scope 名称没有公开枚举**。文档只说 “Request only the scopes your application needs”，
  scope 由 onboarding 时确定；示例 token 响应里出现 `"scope": "transfers"`
  （<https://docs.wise.com/guides/developer/auth-and-security/client-credentials-token>）。
  具体 scope 清单 = unknown。
- **证书口径**：这里没有 BCB API Pix 的 ICP-Brasil 证书要求，因为没有对客户的 Pix API；
  Wise Platform 的 mTLS 用的是 Wise 自己签发的客户证书与 Wise CA chain（Developer Hub 下载），
  不是 ICP-Brasil。webhook mTLS 用的也是 Wise 提供的 CA chain，不是银行 ICP-Brasil 链。
- mTLS：生成 CSR（RSA 4096，PEM，不能带注释）→ 上传 Developer Hub → 下载 Wise 证书放入 truststore；
  生产 mTLS 主机 `api-mtls.transferwise.com`，沙箱 `api-mtls.wise-sandbox.com`；客户证书有效期
  **12 个月**，到期前约 4 周通知，过期后所有 mTLS 调用在 TLS 握手阶段失败：
  <https://docs.wise.com/guides/developer/auth-and-security/mtls>
- 沙箱：`https://api.wise-sandbox.com`（TLS）与 `https://api-mtls.wise-sandbox.com`（mTLS）；
  但官方明确沙箱稳定支持的区域/币种只有 **UK / GBP、USD、EUR**，巴西与 BRL 不在稳定支持列表；
  加上 Wise 没有面向客户的 Pix API，所以 `api_pix.sandbox = "no"`（Pix 无沙箱可测）：
  <https://docs.wise.com/guides/developer/environments>

### 2.3 Webhook

**Wise Platform 的 webhook 与 BCB Pix 回调是两套东西。** 下面的注册与认证事实描述的是 Wise 的
通用 webhook 机制（`api_pix.webhook_auth = "mixed"`）；它**没有** Pix 专用回调，所以
`api_pix.webhook = "no"` 指的是“没有 Pix 回调”，不是“Wise 没有 webhook”。

注册方式：

- Developer Hub 的 Webhooks → Subscriptions，或 `POST /applications/{clientKey}/subscriptions`
  （应用级） / `POST /profiles/{profileId}/subscriptions`（profile 级）；每个订阅**只能选一个事件类型**，
  body 必填 `name`、`trigger_on`、`delivery.version`、`delivery.url`；创建后自动发一条测试事件：
  <https://docs.wise.com/guides/developer/webhooks/subscribe-to-webhooks>
- URL 要求：必须 `https://`、不能带端口、不能带 query、不能带用户凭证；只接受 443；证书必须由受信任
  CA 签发；不接受重定向；5 秒内返回成功。两处文档措辞不一致：event-handling 写 `2xx`，webhooks
  指南写“only when we receive a `200` response”，实现上按 200 最稳：
  <https://docs.wise.com/guides/developer/webhooks/event-handling>、
  <https://docs.wise.com/guides/developer/webhooks>

回调认证（混合，`mixed`）：

1. **RSA-SHA256 签名头** `X-Signature-SHA256`，对原始 body 签名、Base64；用 Wise 公布的 production/
   sandbox 公钥验签；另有 `X-Delivery-Id`（每次投递唯一 UUID）与 `X-Test-Notification: true`：
   <https://docs.wise.com/guides/developer/webhooks/event-handling>
2. **可选 mTLS**：订阅时 `delivery.mtls_enabled: true`，把 Wise 提供的 CA chain 导入 webhook 服务器；
   2027-03-01 起公共 CA 不再签发带 Client Authentication EKU 的证书，需按迁移指南调整：
   <https://docs.wise.com/guides/developer/auth-and-security/mtls-for-webhooks>
3. **可选 IP allowlist**：Wise 可给合作方配置固定出口 IP；webhook 侧也可只放行 Wise 的发送 IP：
   <https://docs.wise.com/guides/developer/webhooks>

重试：

- 首次失败后指数退避：1 分钟、2 分钟、4 分钟……最大 24 小时；共 **25 次**，覆盖约 **两周**；
  400/401/403/404/405/409/410/417/422 这类不可恢复错误只重试 **3 次**；尊重 `Retry-After`
  （http-date 或秒数）；手动重试会产生新的 `X-Delivery-Id`：
  <https://docs.wise.com/guides/developer/webhooks>
- 事件可能乱序，需用 `data.occurred_at` / 事件序号字段排序：
  <https://docs.wise.com/guides/developer/webhooks/event-ordering>

与 BCB 标准回调体的偏差：

- Wise 没有 Pix 专用回调。最接近的是 `incoming-transfer#credited`，其信封是
  `{schema_version, subscription_id, event_type, sent_at, data:{incoming_transfer_id, occurred_at}}`，
  **不是** `{"pix":[{endToEndId, valor, horario, ...}]}`：
  <https://docs.wise.com/api-reference/webhook-event/eventincomingtransfercredited>
- 该事件只给 `incoming_transfer_id`，必须再 `GET /incoming-transfers/{id}` 取详情（notification + fetch）：
  <https://docs.wise.com/guides/product/receive-money/incoming-transfer-notifications>
- 详情资源的 `scheme` 枚举是 `SWIFT, CHAPS, SEPA, SEPA_INSTANT, ACH, FEDWIRE, FEDNOW,
  FASTER_PAYMENTS, BACS, WISE_NETWORK, EUR_T2` —— **没有 PIX**：
  <https://docs.wise.com/api-reference/incoming-transfer/getincomingtransfer>
- 详情资源确实有 `endToEndId` 字段（“assigned by the debtor”），但它是通用字段，文档没有说 Pix 会填；
  且 `debtor.agent.nationalCodeType` 只有 `ABA` / `SORT_CODE`，没有 ISPB；`debtor` 没有 CPF/CNPJ 字段：
  同上。

### 2.4 收款列表 / 轮询

`api_pix.received_list = "no"`。

- **没有 `GET /pix` 这类收款列表端点**。Platform 参考中不存在；能列出资金变动的只有
  `GET /profiles/{profileId}/balance-statements/{balanceId}/statement.json` 与
  `GET /profiles/{profileId}/activities`。
- Balance statement 单次区间上限 **469 天**（约 1 年 3 个月）；`type=COMPACT|FLAT`；SCA 对在
  US/AU/NZ/SG/CA/MY 以外注册的 profile 生效，每 **90 天**一次：
  <https://docs.wise.com/api-reference/balance-statement/balancestatementget>
- Activities：`since`/`until`、`nextCursor`、`size` 1–100，无公开最大窗口或保留期：
  <https://docs.wise.com/api-reference/activity/activitylist>
- statement 与 activities 都**没有** `endToEndId` 字段；statement 只有 `referenceNumber`
  （Wise 自己的唯一引用）、`details.senderName`、`details.senderAccount`、`details.paymentReference`：
  同上。

---

## 3. 账户持有人发出的 Pix

### 3.1 API

`sent_pix.api = "unknown"`：Wise 确有 BRL 付款 API（`POST /transfers` + `type=brazil` 收款人），
也能列历史（`GET /transfers` 支持日期区间与分页，故 `can_list_history = "yes"`），但文档
**没有说这笔 BRL 付款走 Pix**，BRL 收款人 schema 也没有 Pix key 字段；`carries_e2e = "no"`
（JSON 无 E2E 字段）是确定的。因此“有 BRL 付款 API”与“有 Pix 付款 API”不能划等号。

用户侧帮助文章确实说可以从 BRL 或非 BRL 向 Pix key 发送（<https://wise.com/help/articles/LwhANkNr1Q6Fa2tIiVjTm/sending-money-with-pix>），
但 API 侧只确认 **BRL 转账可创建、可列出、可下回执**；二者之间的“rail = Pix”这一步没有文档，列入 Unverified。

Wise Platform 的 **Standard Transfer** 可以创建到巴西收款人的 BRL 转账；BRL recipient 的字段是
`type=brazil`、`details.bankCode`、`details.branchCode`、`details.accountNumber`、`details.accountType`
（CHECKING/SAVINGS）、`details.cpf`，地址必填项含 State（巴西）：
<https://docs.wise.com/guides/product/send-money/recipients/recipient-creation-by-currency>

- 创建：`POST /transfers`（UserToken / PersonalToken），返回 transfer `id`、`status`、`sourceValue`、
  `targetValue`、`details.reference` 等：<https://docs.wise.com/api-reference/standard-transfer/transfercreate>
- 列表：`GET /transfers?profile&status&sourceCurrency&targetCurrency&createdDateStart&createdDateEnd&limit&offset`，
  可按日期与状态过滤，能列历史（保留期未公布）：
  <https://docs.wise.com/api-reference/standard-transfer/transferlist>
- 单笔：`GET /transfers/{transferId}`：
  <https://docs.wise.com/api-reference/transfer/transferget>
- 付款行信息：`GET /transfers/{transferId}/invoices/bankingpartner` 返回 `processorName`、
  `deliveryMode`、`bankingPartnerReference`、`bankingPartnerName`、`mt103`；文档示例的 deliveryMode 是
  SWIFT，**没有 Pix 专用字段，也没有 endToEndId**：
  <https://docs.wise.com/api-reference/transfer/transferpayoutinfoget>
- 回执：`GET /transfers/{transferId}/receipt.pdf`，仅 `outgoing_payment_sent` 状态可下：
  <https://docs.wise.com/api-reference/transfer/transferreceiptget>

**E2E：没有任何文档化字段。** transfer 对象、列表、banking partner、receipt 端点都没有
`endToEndId`；Pix 的 E2E 只能来自回执/收据文本（见 §5）。`carries_e2e = "no"` 的口径是
“API 的 JSON 不返回 E2E”，不是“这笔转账没有 E2E”。

### 3.2 Webhook

`sent_pix.webhook = "yes"`（有转账状态 webhook，但它不是 Pix 专属，也不带 E2E）。
`sent_pix.who = "company"`：只有 Platform 合作方/Wise Business 的 personal token 能调这些端点；
个人账户持有人不能。

- `transfers#state-change`：`POST` 信封同样含 `schema_version`、`subscription_id`、`event_type`、
  `sent_at`、`data.resource.{type,id,profile_id,account_id}`、`data.current_state`、`data.previous_state`、
  `data.occurred_at`、`data.type`；**没有 E2E**：
  <https://docs.wise.com/api-reference/webhook-event/eventtransfersstatechange>
- `transfers#payout-failure`、`transfers#refund`、`transfers#active-cases` 同样不带 E2E：
  <https://docs.wise.com/api-reference/webhook-event>
- 对 topup-to-balance 的转账不触发 `transfers#state-change`，要改订 `balances#update`：
  同上。
- 这是**转账级** webhook，不是 Pix 级：文档没有说 BRL 转账一定走 Pix，也没有 Pix 专属事件；
  它只能作为“该 transfer 状态变了”的信号，E2E 仍不在 payload 里。

### 3.3 谁可以用

- **企业/合作方**：Platform 合作方用 OAuth user token；Wise Business 账户可用 personal token 创建、
  列出 transfers（但 personal token 不支持巴西的 balance statements）：
  <https://docs.wise.com/guides/developer/auth-and-security/personal-api-token>
- **个人**：没有官方 API 路径（personal token 只给企业账户）。

---

## 4. 对账单（extrato）API

`statement_api.offered = "yes"`、`statement_api.who = "company"`（Platform user token；personal token 对巴西不开放
statement），`carries_e2e = "no"`、`carries_counterparty = "no"`。注意 `who=company` 指**合同/凭证
主体**：Platform 合作方可以用 user token 代表 personal profile 读取（文档说 user token 用于
“on behalf of a specific profile”），但个人账户持有人不能自助开通 API。

- 端点：`GET /profiles/{profileId}/balance-statements/{balanceId}/statement.json`，同一路径可换
  `.csv`、`.pdf`、`.xlsx`、`.xml`（CAMT.053）、`.mt940`、`.qif`：
  <https://docs.wise.com/api-reference/balance-statement/balancestatementget>
- 必填 `currency`、`intervalStart`、`intervalEnd`；`type=COMPACT|FLAT`；单次区间 **≤469 天**；
  SCA 对巴西等地区生效，每 90 天一次：同上。
- JSON 每行字段：`type`（DEBIT/CREDIT）、`date`、`amount.{value,currency}`、`totalFees`、
  `details.type`（CARD/CONVERSION/DEPOSIT/TRANSFER/…）、`details.description`、
  `details.senderName`、`details.senderAccount`、`details.paymentReference`、
  `details.merchant.*`、`exchangeDetails`、`runningBalance`、`referenceNumber`：
  同上。
- **没有 `endToEndId`**；**没有对手方 CPF/CNPJ**；**没有对手方 ISPB/银行代码**。
  所以 `carries_e2e = "no"`、`carries_counterparty = "no"`：`senderName` / `senderAccount` /
  `paymentReference` 只是存款人姓名、账号与附言，不是“姓名+文档+银行”的完整对手方结构。
- 谁可以用：`Security: UserToken, PersonalToken`，但 personal token 的 statement 权限仅限
  US/CA/AU/NZ/SG/MY，巴西不开放；因此实际是 Platform 合作方的 user token：
  <https://docs.wise.com/guides/developer/auth-and-security/personal-api-token>
- PDF 对账单由 Wise 生成（含 Wise 品牌），但公开文档没有给文本层/版式样本；无法确认 PDF 是否
  带文本层、是否含 E2E：<https://docs.wise.com/api-reference/balance-statement/balancestatementget>
- 保留期：文档只给单次 469 天窗口，没有给历史保留年限 → unknown。
- 网页/App 侧：可下载最多 **365 天/次** 的 PDF/XLSX/CSV/MT940/QIF/CAMT.053，超过 365 天要分段：
  <https://wise.com/help/articles/2736049/how-do-i-download-a-statement>
  交易页导出支持 CSV/PDF，最多 365 天：<https://wise.com/help/articles/2489458/how-do-i-download-my-transaction-history>

---

## 5. 收据（comprovante）

### 5.1 分享载体与获取路径

`receipt.share_formats = ["unknown"]`：能确认有 PDF（App/网页与 API），但“分享出去的真实载体是
PDF、图片还是纯文本”没有公开样本，故不填 `pdf_text`/`image`/`text` 中的任何一个。

- **App/网页**：已完成转账可在交易列表 → 三点 → “Get transfer confirmation” 下载 **PDF**；
  iOS 叫 “Get PDF receipt”，Android 叫 “Download transfer receipt”；只有**付款人**能下载，
  收款人不能；进行中/已取消的转账没有该 PDF：
  <https://wise.com/help/articles/2977946/how-do-i-download-a-transfer-confirmation>
- **API**：`GET /transfers/{transferId}/receipt.pdf`，仅 `outgoing_payment_sent`：
  <https://docs.wise.com/api-reference/transfer/transferreceiptget>
- Wise 的 “Create custom receipts” 指南说明回执可由合作方用 transfer + banking partner 两段数据
  自行拼 PDF/HTML/纯文本；它列出应含：sender/recipient 姓名与账号、金额、币种、状态、创建时间、
  processor name、delivery mode、banking partner reference/name、MT103：
  <https://docs.wise.com/guides/product/send-money/transfers/receipts>
- **Pix QR 付款**（Wise Corretora 的 eFX 产品）：合同补充条款写 “Mediante solicitação, a Wise
  fornecerá comprovante ou extrato da transação”，列出的必含项是操作描述/日期、双方身份、BRL 金额与
  外币金额/币种、汇率、费用/税费——**没有列 E2E**：
  <https://wise.com/br/legal/qr-code-supplement-pt>
- 没有独立的 “internet banking” 门户；Wise 是 App + 网页同一账户 `[INFERENCE]`（帮助文章只描述
  App 与网站两种入口）。

### 5.2 E2E 标签

**unknown。** 没有找到 Wise 的公开 Pix 收据样本（帮助中心、博客、法律页、新闻稿都没有），
Wise 帮助文章也不展示收据字段。可确认的只有监管底线：BCB《Requisitos Mínimos para a Experiência
do Usuário》要求收据含 “Valor e ID da transação”，该 ID 即 `EndToEndID`，且巴西同业普遍把它标为
**“ID da transação” / “ID/Transação”**（本仓库 `docs/research/pix-receipt-rules.md` §2、§4，
`docs/research/receipt-layouts.md` §1.1 已对 14 家银行实测）。因此解析器应按 “ID da transação”
优先匹配，但同时接受 “ID/Transação”“ID transação”“EndToEndId” 等变体；Wise 实际用哪个标签需拿到
真实收据后确认。

### 5.3 是否邮件发送收据

`receipt.emails_receipt = "unknown"`。帮助中心只说明：批量下载对账单/交易附件时，Wise 会**邮件发送下载链接**（链接 7 天有效，
ZIP ≤2GB），这不是逐笔收据：<https://wise.com/help/articles/2489458/how-do-i-download-my-transaction-history>。
没有任何文章说 Wise 会把 Pix 收据自动邮件给付款人或收款人。

### 5.4 是否公开真实样本

**no。** 已检索且未发现样本的范围与证据：

- 帮助中心 “How do I download a transfer confirmation?” 只有步骤，无 PDF/截图：
  <https://wise.com/help/articles/2977946/how-do-i-download-a-transfer-confirmation>
- “Create custom receipts” 只有字段清单，无版式样本：
  <https://docs.wise.com/guides/product/send-money/transfers/receipts>
- 巴西 Pix QR 补充条款只列应含信息，无样本：
  <https://wise.com/br/legal/qr-code-supplement-pt>
- Wise 巴西博客的 Pix 文章只有产品文案，无收据图：
  <https://wise.com/br/blog/transferencia-para-brasil-chave-pix>
- 本仓库 `receipt-layouts.md` 已收录 14 家银行的真实样本，Wise 不在其中。

因此 `sample_published = "no"` 是“公开渠道未找到”，不是“Wise 不提供收据”。

---

## 6. Open Finance

### 6.1 是否为数据发射方（accounts）

**不是（就 Accounts 数据而言）。** `open_finance.data_transmitter = "no"`。Open Finance 官方目录里
Wise 的 authorisation server 只登记了
支付类 API family：

```
enrollments 2.3.0
payments-consents 5.0.0
payments-pix 5.0.0
payments-pix-recurring-payments 2.2.1
payments-pix-recurring-payments-automatic 2.2.1
payments-recurring-consents 2.2.1
payments-recurring-consents-automatic 2.2.1
```

没有 `accounts`、`credit-cards-accounts`、`loans`、`investments` 等数据 family。
来源：<https://data.directory.openbankingbrasil.org.br/participants>（2026-12-07 抓取，4,469,394 B）。
所以 Wise 是**支付发起方/收款方**（payments-pix），不是账户数据发射方。
这也解释了为什么 Open Finance 聚合器的 “Open Finance institutions” 清单里没有 Wise。

### 6.2 聚合器

| 聚合器 | 是否列 Wise | 证据 |
|---|---|---|
| **Pluggy** | **是，但只是 direct connector**：Personal 表 `Wise` 行 Identity 🟢、Accounts 🟢、Transactions 🟢、Payment Data 🔴、Investments 🔴、Loans 🔴、MFA 🔴、Auto Updates 🟢 | <https://docs.pluggy.ai/en/docs/connections/connectors-coverage> |
| Pluggy（Open Finance 清单） | 否。Open Finance institutions coverage 表中没有 Wise | <https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage> |
| **Belvo** | 否。巴西机构清单（OFDA）无 Wise | <https://developers.belvo.com/pt-br/products/aggregation_brazil/aggregation-brazil-institutions> |
| **Klavi** | 否。Participant Institutions 表无 Wise | <https://docs.klavi.ai/connect/participant-institutions> |
| **Celcoin** | 未知。其 “Marcas no Open Finance” 是运行时查官方目录，静态页没有名单 | <https://developers.celcoin.com.br/docs/marcas-no-open-finance> |
| **Openi** | 未知。公开文档没有静态机构清单 | <https://developer.openi.com.br/llms.txt> |

`open_finance.aggregators = ["Pluggy"]`（仅 direct connector，不是 Open Finance）。

结论已写入 JSON：`aggregators = ["Pluggy"]`，且这是 **direct connector（屏幕/凭证连接），不是
Open Finance**；Pluggy 的 Wise 连接器连的是 Wise 自己的登录，不是巴西 Open Finance 的 accounts API。
Pluggy 的 Open Finance 清单里没有 Wise，与官方目录“无 accounts family”一致。

---

## 7. 成本与摩擦

### 7.1 个人账户

- 开户免费；Pix 收款免费（BRL 账户资料 “Receiving fees: None”）：
  <https://wise.com/help/articles/5QmvUSedxs8i1KVPeRUE30/how-do-i-receive-money-with-my-brl-account-details>
- 发送从 BRL 或非 BRL 均可；费率 “a partir de 0,4%”（按币种）：
  <https://wise.com/br/pricing/>
- Pix 限额：按日间/夜间、按收款人、按可信联系人可调；设置变更需等 24 小时：
  <https://wise.com/help/articles/4oKRnEKD6KLrWzNryMtTXu/pix-limits-and-trusted-contacts>
- API：个人账户**没有**官方 API；personal token 只给 Wise **企业**账户，且文档把可用端点限定为
  quote、recipient、transfer、batch group 与 transfer events；因此“个人零成本”与“个人零 API”是
  同一个产品边界。

### 7.2 企业账户

- 巴西企业开户需有效 CNPJ，且企业只能有一个 100% 持股人，该持有人必须同时是 Wise 个人账户持有人；
  可接受 MEI：<https://wise.com/help/articles/7hdqRgpo7Otr84XRtMBdqv/how-do-i-open-a-wise-account-for-my-brazilian-business>
- 开通“接收不同币种账户资料”需一次性费用；巴西企业可用 **Pix** 支付该费用：
  同上；以及 <https://wise.com/help/articles/2978028/how-do-i-open-account-details-to-receive-money>
- 同一文章另提到一笔 **250 BRL 的 feature charge** 可通过 Pix QR 收取（“no matter who the payer is”）；
  文档没有说明这笔费用的性质与触发条件，不能当作“开户费”报价：
  <https://wise.com/help/articles/7hdqRgpo7Otr84XRtMBdqv/how-do-i-open-a-wise-account-for-my-brazilian-business>
- 企业发送限额：从 BRL 每笔 5,000 USD（或等值）；汇入 BRL 对个人 3,000 USD、对企业 10,000 USD：
  同上。
- API 本身 “free to use”（帮助中心《What's the Wise API?》）：<https://wise.com/help/articles/2958106/o-que-e-a-api-da-wise>
- 但 Wise Platform 的商务条款（最低合同、按月费、上线 SLA、生产凭证时长）**没有公开价格页**；
  官方只写 “contact our team / Contact sales”，且需要 partnership agreement：
  <https://wise.com/platform>、<https://docs.wise.com/guides/developer/auth-and-security>
- 生产凭证：由 Wise 销售/实施团队在 onboarding 中发放；沙箱可先自助注册，但稳定支持区域只有 UK /
  GBP、USD、EUR，巴西/BRL 不在其中：
  <https://docs.wise.com/guides/developer/environments>
- 个人 API token：账户设置 → Accounting integrations → Developer tools → API tokens → Add new token，
  需 2-step verification；token 一直有效直到撤销；但只限企业账户且端点受限：
  <https://docs.wise.com/guides/developer/auth-and-security/personal-api-token>

**摩擦总结**：个人可免费收/发 Pix，但没有官方 API。企业若只要“发 BRL + 查转账”，personal token
可自助（但巴西的 balance statement 不开放）；若要“收 Pix + 对账单 + webhook”，必须走 Wise Platform
合作，需人工审批/合同/mTLS，且没有公开报价与时限。个人账户的数据出口只剩 Pluggy direct connector
（待验证巴西覆盖）与收据解析。

---

## 8. DREX 需要做什么

### 8.1 今天可用的最佳路径

- **个人账户**：没有官方 API。聚合器里只有 **Pluggy 的 Wise direct connector** 列了 Wise
  （Accounts + Transactions，无 Payment Data、无 E2E），但其公开覆盖表只按 connector 列能力，
  **没有写是否覆盖巴西 BRL/Pix 账户**，用前必须实测。若不可用，只剩 **收据解析**（App 的 PDF
  收据/分享）这一条可编程路径补 E2E。
- **企业账户**：走 **Wise Platform 合作**（OAuth2 + mTLS + Developer Hub）。可拿到 BRL 付款 API
  （`POST /transfers` + `type=brazil`）、`GET /transfers`（发出的 BRL 转账历史）、
  `GET /profiles/{id}/balance-statements/{balanceId}/statement.json`（BRL 收支）、
  `GET /transfers/{id}/receipt.pdf`、`transfers#state-change` webhook。
  **任何一条都不返回 E2E**；E2E 仍需收据文本。且文档没有把 BRL 付款标为 Pix，需向 Wise 确认 rail。

### 8.2 具体工作项

1. **不要实现 BCB API Pix 的 `/cob`、`/cobv`、`/pix`、`/webhook/{chave}` 客户端**：Wise 不向账户
   持有人提供这套 API；写了也没有凭证可拿。
2. **新增 Wise Platform webhook 适配器**（若走企业路径）：接受信封
   `{schema_version, subscription_id, event_type, sent_at, data:{incoming_transfer_id, occurred_at}}`，
   按 `event_type=incoming-transfer#credited` 取 `data.incoming_transfer_id`，再
   `GET /incoming-transfers/{id}`；不要按 `{"pix":[...]}` 解析。
3. **写 `GET /incoming-transfers/{id}` 映射**：`endToEndId → e2e_id`（字段存在但可能为空）、
   `amounts.credited.{value,currency} → amount_cents`、`creditedTime → occurred_at`、
   `debtor.name → counterparty.name`、`debtor.account.number → counterparty.account`、
   `debtor.agent.name → counterparty.bank_name`；`debtor` 没有 CPF/CNPJ，`agent` 没有 ISPB，
   `scheme` 枚举没有 PIX —— 这些字段必须允许 null，不能猜。
4. **写 balance statement 拉取器**：`GET /profiles/{profileId}/balance-statements/{balanceId}/statement.json`
   以 `currency=BRL`、`intervalStart/intervalEnd`（单次 ≤469 天）分页回填；
   映射 `transactions[].type DEBIT/CREDIT → direction`、`amount.value`（负数表示 debit）、
   `date`、`details.description`、`details.senderName`、`details.senderAccount`、
   `details.paymentReference`、`referenceNumber`；`e2e_id` 留空。
5. **写 sent-BRL 拉取器（先确认 rail 再叫它 Pix）**：
   `GET /transfers?targetCurrency=BRL&createdDateStart=…&createdDateEnd=…` 回填，映射
   `sourceValue/targetValue`、`details.reference`、`status`；用
   `GET /transfers/{id}/invoices/bankingpartner` 取 `bankingPartnerReference` 作为对账参考；
   不要把它当 E2E。文档没有说 `type=brazil` 的付款走 Pix（且没有 Pix key 字段），上线前必须向
   Wise 确认 rail。
6. **订阅 `transfers#state-change`** 作为发出的 BRL 转账的实时信号；幂等键用 transfer `id`；
   注意 topup-to-balance 不触发该事件。
7. **收据解析器加 Wise 分支**：先按 “ID da transação” 匹配（BCB 强制用语），再接受
   “ID/Transação”“ID transação”“EndToEndId”；Wise 实际标签未确认，拿到真实 App PDF 后回填。
   解析 PDF 文本层；若只有图片则 OCR。金额/日期按巴西格式（`R$ 1.234,56`、`dd/mm/yyyy`）。
8. **回执获取**：企业路径用 `GET /transfers/{id}/receipt.pdf`（仅 `outgoing_payment_sent`）；
   个人路径只能让用户在 App 里 “Get transfer confirmation” 导出 PDF 后走 `POST /v1/ingest/receipt`。
9. **聚合器适配（个人）**：先验证 Pluggy 的 Wise direct connector 是否真的覆盖巴西 BRL/Pix 账户
   （覆盖表只写 connector 能力，未写国家/币种范围）。若覆盖，拉 Accounts/Transactions，按金额、日期、
   方向、`description` 匹配，不把 `providerId`/`referenceNumber` 当 E2E；若不覆盖，收据是唯一来源。
   Belvo/Klavi 当前不列 Wise，不建适配。
10. **认证/运维**：若走 Platform，实现 client_credentials + user token、mTLS 证书（12 个月轮换，
    提前 4 周告警）、webhook 的 RSA-SHA256 验签（Wise 公钥）+ 可选 mTLS/allowlist；沙箱只测
    UK/GBP、USD、EUR，巴西/BRL 只能生产验证。
11. **不要做**：不要为 Wise 建 Open Finance accounts 连接器（Wise 不是 accounts 数据发射方）；
    不要把 Wise 的 `referenceNumber`、`bankingPartnerReference`、`transactionId` 当 E2E；
    不要假设 `incoming-transfer` 一定覆盖 Pix（scheme 枚举无 PIX）。

---

## 9. Unverified

1. Wise Brasil 是否真的为 BRL Pix 收款生成 `incoming-transfer` 资源，以及 `scheme` 会填什么值
   （官方枚举没有 `PIX`）。
2. Pix 的 E2E 是否会出现在 statement JSON 的 `referenceNumber` / `details.paymentReference` 中
   （文档未说明；字段语义是 Wise 引用/存款附言，不是 E2E）。
3. Wise Pix 收据上 E2E 的确切标签与版式（没有公开样本；只能按 BCB “ID da transação” 推断）。
4. Wise 是否会把 Pix 收据自动邮件给付款人/收款人（只确认了大批量对账单会邮件发下载链接）。
5. balance statement 的历史保留年限（只确认单次查询 ≤469 天）。
6. Wise Platform 的 OAuth scope 完整清单（文档只说 onboarding 时确定，示例只有 `transfers`）。
7. 巴西 Wise Business 账户能否收 BRL/Pix：企业帮助页写 “Receive BRL” 暂不可用，但 Pix 文章说企业
   可有 20 个键、BRL 账户资料页给企业收款限额，三处冲突。
8. Wise Platform 的最低合同、月费、生产凭证审批时长/上线 SLA（没有公开价格页）。
9. Belvo/Klavi 之外，Celcoin/Openi 等动态目录是否实际支持 Wise（未拿到静态名单）。
10. statement.pdf 是否有文本层、是否含 E2E 字段（无公开样本；API 文档只描述 JSON 字段）。
11. 直接向 BCB 的 Pix 参与者名单核对 ISPB（本次用 Open Finance 官方目录 + 仓库
    `participants.json`；BCB `participantespix` 页面是 JS 壳，未取到表格数据）。
