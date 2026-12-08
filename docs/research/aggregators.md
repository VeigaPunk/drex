# 巴西 Open Finance / 银行数据聚合器调研（pixhist `open_finance` connector）

- 调研日期：2026-12-07
- 目标：为 pixhist 的 `open_finance` 连接器选择可包装的聚合器，并确认其交易接口能否提供 pixhist 需要的 `endToEndId`、对手方姓名、对手方 CPF/CNPJ、对手方银行。
- 方法：优先直接抓取厂商官方文档、OpenAPI/schema、价格页、法律条款；厂商文档需要登录或密码时，明确标注“未能从一手来源确认”。所有价格均为厂商页面当日展示，未含税，最终以合同为准。
- 关键基准：Open Finance Brasil 官方 Accounts API 的 transaction 资源没有 `endToEndId` 字段；`transactionId` 是“机构提供的交易标识”，不保证是 Pix E2E。官方字段字典见 [accountsGetAccountsAccountIdTransactions_v2.5.0.csv](https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/dictionary/accountsGetAccountsAccountIdTransactions_v2.5.0.csv)，官方 `transactionId` 说明见 [Orientações - [DC] Contas](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252/Orienta+es+-+DC+Contas)。

## 0. 结论摘要

1. **在已核实文档的厂商中（Pluggy、Belvo、Klavi、Celcoin、Lina、Openi4Devs），账户交易资源都没有文档化的 `endToEndId` 字段；Iniciador 文档需登录，未核实。** 官方 Open Finance Accounts API 也没有；`endToEndId` 只出现在支付发起（Pix payment initiation）相关的 API/ webhook 中，例如 Pluggy 的 `scheduled_payment/completed`、`automatic_pix_payment/completed` [来源](https://docs.pluggy.ai/en/docs/products/transactions)、[来源](https://docs.pluggy.ai/llms-full.txt)。因此，任何 `open_finance` 连接器都不能假设聚合器会返回 E2E；只能从 `transactionId`、`institutionTransactionId`、`providerId`、`transactionName`、`description` 中用正则尝试提取，提取不到就不能伪造。
2. **对手方 CPF/CNPJ 在 Pix 上通常有。** 自 2023-05-02 起，IN BCB nº 371 要求 Pix 等支付交易共享对手方 CPF/CNPJ；官方 Contas 指引明确 PIX 的 `creditDebitType=CREDITO` 和 `DEBITO` 都必须发送对手方信息 [来源](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252/Orienta+es+-+DC+Contas)。但字段名因厂商而异：Celcoin/Lina/Klavi 用 `partieCnpjCpf` [来源](https://developers.celcoin.com.br/docs/accounts)、[来源](https://lina-itp.readme.io/reference/getaccounttransactions)、[来源](https://docs.klavi.ai/connect/Pe09-v1)；Belvo 用 `counterparty.document_number` [来源](https://developers.belvo.com/_bundle/@l10n/pt-BR/apis/BelvoOpenApiSpec.json?download)；Openi 用 `payer.document` / `receiver.document` [来源](https://developer.openi.com.br/docs/openfinance/bank-account/list-transactions)。
3. **对手方姓名不是官方交易字段。** 官方 transaction 资源只有 `transactionName`（银行给整笔交易的描述）和 `partieCnpjCpf` / `partieCompeCode` 等，没有 `partieName` [来源](https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/dictionary/accountsGetAccountsAccountIdTransactions_v2.5.0.csv)。因此姓名只能从 `transactionName` 保守解析，或使用厂商自己的 enrichment（Openi 的 `payer.name` / `receiver.name`）[来源](https://developer.openi.com.br/docs/openfinance/bank-account/list-transactions)。解析不出来时应留 `null`，不要猜。
4. **对手方银行有两个来源。** 新版官方字典有 `codeISPB`，Celcoin 直接返回 `data[].codeISPB` [来源](https://developers.celcoin.com.br/docs/accounts)；Lina/Klavi/Belvo 只有 `partieCompeCode` / `counterparty.clearing_code`（COMPE 3 位）[来源](https://lina-itp.readme.io/reference/getaccounttransactions)、[来源](https://docs.klavi.ai/connect/Pe09-v1)、[来源](https://developers.belvo.com/_bundle/@l10n/pt-BR/apis/BelvoOpenApiSpec.json?download)，需要用 COMPE→ISPB 表转换为 pixhist 的 `counterparty.ispb`。Openi 的 `routingNumberIspb` 是 ISPB [来源](https://developer.openi.com.br/docs/openfinance/bank-account/list-transactions)。
5. **推荐顺序（详见第 4 节）：** 如果只能先做一个、且能接受 B2B 合同，先包 **Celcoin**（响应几乎就是 Open Finance Accounts API，含 `codeISPB`、`partieCnpjCpf`）[来源](https://developers.celcoin.com.br/docs/accounts)；如果要求自助开通、公开价格、最快跑通，先包 **Openi4Devs**（公开文档/价格/沙箱、`payer`/`receiver` 含姓名/文档/ISPB，但自有 schema）[来源](https://openi4devs.com.br/precos)、[来源](https://developer.openi.com.br/docs/openfinance/bank-account/list-transactions)；零成本个人场景只能用 **Meu Pluggy**，但必须把它当“发现/补全”通道，不能当 E2E 主键来源 [来源](https://www.pluggy.ai/meu-pluggy)。**Quanto 已停摆** [来源](https://www.quanto.com.br/)；**Klavi V1.1 删除了 `partieCnpjCpf`** [来源](https://docs.klavi.ai/connect/checkingaccount)；**Belvo 不服务个人且无对手方姓名字段** [来源](https://belvo.com/pt-br/planos-precos/)、[来源](https://developers.belvo.com/_bundle/@l10n/pt-BR/apis/BelvoOpenApiSpec.json?download)。

## 1. 判定标准与官方字段事实

pixhist 的 `PixEntry` 需要：`e2e_id`、`direction`、`kind`、`amount_cents`、`occurred_at`、`counterparty.{name,document,ispb,bank_name,key}`、`txid`、`description`、`refund_of`。其中 `e2e_id` 是身份键，`(e2e_id, account_id)` 唯一。Open Finance 能提供什么：

| pixhist 字段 | Open Finance Accounts API 对应字段 | 说明 |
|---|---|---|
| `e2e_id` | 无专用字段；可能出现在 `transactionId` 或 `transactionName` | 官方 `transactionId` 是机构交易标识，不保证 E2E；不能假定 |
| `direction` | `creditDebitType` = `CREDITO` / `DEBITO` | 直接映射 |
| `amount_cents` | `transactionAmount.amount`（字符串，2–4 位小数）+ `currency` | 转分，注意字符串精度 |
| `occurred_at` | `transactionDateTime`（RFC 3339 UTC） | 直接映射 |
| `counterparty.document` | `partieCnpjCpf` | Pix 支付交易强制（IN BCB nº 371），批量交易除外 |
| `counterparty.ispb` | `codeISPB`（v2.5 字典）；旧版只有 `partieCompeCode` | COMPE 不等于 ISPB，需要映射 |
| `counterparty.bank_name` | 无 | 用 ISPB 查 pixhist 自带的 participants 表 |
| `counterparty.name` | 无 | 只能从 `transactionName` 解析或使用厂商 enrichment |
| `counterparty.key` | 无 | Open Finance 交易资源不返回 Pix key |
| `txid` | 无 | Open Finance 交易资源不返回 Pix txid |
| `refund_of` | 无 `rtrId` 字段 | 退款只能靠描述/独立交易推断，不能可靠填 |
| `kind=refund` | 无专用类型 | 同上；没有 `D…` 时不要伪造 |
| `description` | `transactionName` | 直接映射或截断 |
| `raw` | 整个交易对象 | 保留原始 JSON |

官方字典中的完整交易字段为：`transactionId`、`completedAuthorisedPaymentType`、`creditDebitType`、`transactionName`、`type`、`typeAdditionalInfo`、`transactionAmount.amount`、`transactionAmount.currency`、`transactionDateTime`、`partieCnpjCpf`、`partiePersonType`、`partieCompeCode`、`partieBranchCode`、`partieNumber`、`partieCheckDigit`、`codeISPB`（[字典 CSV](https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/dictionary/accountsGetAccountsAccountIdTransactions_v2.5.0.csv)）。没有 `endToEndId`、`partieName`、`txid`、`rtrId`。

官方对 `transactionId` 的说明是“Código ou identificador único prestado pela instituição que mantém a conta para representar a transação individual”，并要求在 PIX 的 D0 起不可变，但**没有规定它必须是 E2E**（[Orientações - [DC] Contas](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252/Orienta+es+-+DC+Contas)）。官方示例 `TXpRMU9UQTROMWhZV2xSU1FUazJSMDl` 也不是 E2E 格式。

> 结论：`open_finance` 连接器必须把“从 Open Finance 取到 E2E”当作**可选成功**，而不是保证。取不到时，要么跳过该行，要么把它放进“待人工/收据补全”的隔离区；这需要契约层面明确，见第 6 节。

## 2. 厂商逐个结论

### 2.1 Pluggy

**监管状态（厂商自述）**
- 法律主体：Pluggy Brasil Instituição de Pagamento LTDA.，CNPJ 37.943.755/0001-30；厂商称“autorizada pelo Banco Central do Brasil como Iniciadora de Transação de Pagamento (ITP)”，并称“A Pluggy é uma instituição regulada pelo Banco Central” [来源](https://www.pluggy.ai/llms.txt)、[来源](https://www.pluggy.ai/meu-pluggy)。
- 数据路径同时包含 Open Finance 官方连接器和 direct connectors（screen scraping 认证连接）[来源](https://docs.pluggy.ai/en/docs/products/transactions)。

**用户连接方式**
- `Pluggy Connect` 托管 widget：用户在 partner 产品内选择银行并授权，不离开 partner 产品 [来源](https://www.pluggy.ai/llms.txt)。
- `Meu Pluggy` 是个人自助入口：用户自己在 `meu.pluggy.ai` 连接银行，再在 Dashboard 创建 application、拿 Client ID/Secret，通过 `MeuPluggy` 连接器把数据授权给该 application [来源](https://www.pluggy.ai/meu-pluggy)。

**交易接口与 Pix 字段**
- 端点：`GET /v2/transactions`，cursor 分页，每页最多 500；旧 `GET /transactions` 已废弃，只保留到 2026-12-31 [来源](https://docs.pluggy.ai/en/docs/products/transactions)。
- 交易对象关键字段：`id`、`date`、`description`、`descriptionRaw`、`amount`、`currencyCode`、`status`（`PENDING`/`POSTED`）、`type`（`DEBIT`/`CREDIT`）、`operationType`（含 `PIX`）、`providerId`（仅 Open Finance 连接器）、`providerCode`、`paymentData` [来源](https://docs.pluggy.ai/en/docs/products/transactions)。
- `paymentData` 结构：`payer` / `receiver` 各有 `name`、`branchNumber`、`accountNumber`、`routingNumber`、`routingNumberISPB`、`documentNumber.{type,value}`；另有 `referenceNumber`、`receiverReferenceId`、`paymentMethod`、`reason` [来源](https://docs.pluggy.ai/en/docs/products/transactions)。
- `referenceNumber` 的定义是“The identifier for the transaction that is provided by the institution”；文档在介绍 `paymentData` 时写作“reference numbers like PIX Identifier” [来源](https://docs.pluggy.ai/en/docs/products/transactions)。**它不是文档化的 `endToEndId` 字段**，也没有格式保证。
- `providerId` 的定义是“Provider's identifier for the transaction. Only returned for Open Finance connectors.” [来源](https://docs.pluggy.ai/en/docs/products/transactions)。它是 Open Finance 的机构交易标识，不等于 E2E。
- Pluggy 的 `endToEndId` 只出现在支付发起相关对象/ webhook 中，例如 `scheduled_payment/completed`、`automatic_pix_payment/completed`，不在 `/v2/transactions` 的交易对象里 [来源](https://docs.pluggy.ai/llms-full.txt)。
- 对手方覆盖：Pluggy 有一张 Open Finance connector 的 `paymentData` CPF/CNPJ 覆盖表，PIX CR/DR 在多数连接器为绿色（>90% 有值），但按机构/交易类型不同；批量 PIX 等场景会缺失 [来源](https://docs.pluggy.ai/en/docs/open-finance/payment-data)。这张表只评估 CPF/CNPJ，不保证姓名/ISPB。
- `Payment Data & Boleto Payment Data are available for our direct connectors`（文档原句）；Open Finance 连接器的 `paymentData` 覆盖则以上表为准 [来源](https://docs.pluggy.ai/en/docs/products/transactions)、[来源](https://docs.pluggy.ai/en/docs/open-finance/payment-data)。

**新交易 webhook**
- `transactions/created`：payload 带 `createdTransactionsLink`，按链接分页拉取新交易 [来源](https://docs.pluggy.ai/en/docs/products/transactions)。
- `transactions/updated`：按 `accountId` + `ids` 拉取更新；`transactions/deleted`：按 id 删除 [来源](https://docs.pluggy.ai/en/docs/products/transactions)。
- `id` 跨 sync 稳定；重连会创建新 item、新 id，需要按 `providerId` + 交易属性自行去重 [来源](https://docs.pluggy.ai/en/docs/products/transactions)。

**沙箱**
- 免费 Sandbox connector，支持 MFA、joint account、QR login、Open Finance flow；沙箱数据每周刷新，30 天不更新会被删除 [来源](https://docs.pluggy.ai/en/docs/guides/sandbox)。

**价格与免费层**
- 数据产品：R$ 2.500/月起，含最多 500 个 active connections；支付产品：R$ 500/月起；生产环境 15 天免费试用，不需要信用卡；Sandbox 免费 [来源](https://www.pluggy.ai/precos)。
- `Meu Pluggy`：个人使用免费、自助、无审批，最多 5 个 active connections，同一 holder；数据每 24 小时自动更新；通过 Dashboard 的 Client ID/Secret 调 `api.pluggy.ai`；商业用途必须转付费 [来源](https://www.pluggy.ai/meu-pluggy)。

**个人/免费自助产品**
- 有，`Meu Pluggy`。它是本次调研中唯一明确“个人免费 + 自助 + 提供 API”的产品。限制是 5 个连接、同一 titular、24h 更新、商业用途禁止。
- 厂商 FAQ 把 “PIX” 列为 `MeuPluggy` 连接器相对付费产品的缺失项之一：“E ainda faltam PIX, categorização automática e identidade/KYC” [来源](https://www.pluggy.ai/precos)。这句话没有区分“Pix 支付发起”与“Pix 交易数据”，所以不能据此断定免费层没有 Pix 交易；但也不能假定它有完整 `paymentData`。

**对 pixhist 的判断**
- 免费个人路径成本最低，但 E2E 只能从 `providerId` / `referenceNumber` 猜；`referenceNumber` 可能正是银行给的 Pix 标识，但 Pluggy 不保证格式。必须做正则校验，失败则不要 ingest。
- 若走付费 Open Finance 连接器，`paymentData` 可提供姓名、CPF/CNPJ、ISPB；但仍没有 E2E 专用字段，且价格对单用户自托管不现实。

### 2.2 Belvo

**监管状态（厂商自述）**
- 2022-09-27 公告称获得 Banco Central 的 `Iniciadora de Transação de Pagamentos (ITP)` 许可 [来源](https://belvo.com/pt-br/blog/belvo-recebe-autorizacao-para-atuar-com-pagamentos/)。
- 厂商称其 Open Finance 产品面向“instituições reguladas”，同时提供“dados financeiros padronizados de fontes reguladas e não-reguladas” [来源](https://belvo.com/pt-br/blog/belvo-recebe-autorizacao-para-atuar-com-pagamentos/)。数据聚合时 Belvo 作为 receptor 的具体法律角色/主体，本次页面未明确，标为未验证。

**用户连接方式**
- Hosted Widget：后端用 `POST /api/token/` 生成 widget `access_token`，把用户送到 `https://widget.belvo.io/?access_token=...&locale=pt`；用户在银行授权后回到 `callback_urls.success`，Belvo 返回 `link_id` [来源](https://developers.belvo.com/products/aggregation_brazil/aggregation-brazil-integration-widget)。
- 也支持 API 直接创建 link；widget 只是托管流程。

**交易接口与 Pix 字段**
- 端点：`GET /api/transactions/?link={link_id}`；也支持 `POST /api/transactions/`、`GET /api/transactions/{id}/` [来源](https://developers.belvo.com/pt-br/apis/belvoopenapispec/transactions/transactionopenfinancebrazil)。
- 交易 schema（`TransactionOpenFinanceBrazil`）关键字段：`id`、`internal_identification`、`account`、`collected_at`、`created_at`、`value_date`、`transacted_at`、`amount`、`currency`、`description`、`type`（`INFLOW`/`OUTFLOW`）、`status`、`operation_type`、`counterparty` [来源](https://developers.belvo.com/_bundle/@l10n/pt-BR/apis/BelvoOpenApiSpec.json?download)（OpenAPI 1.224.0）。
- `internal_identification` 的定义：“A identificação interna da instituição para a transação.” 示例 `TXpRMU9UQTROMWhZV2xSU1FUazJSMDl`，不是 E2E 格式 [来源](https://developers.belvo.com/pt-br/apis/belvoopenapispec/transactions/transactionopenfinancebrazil)。
- `counterparty` 只有：`type`（`INDIVIDUAL`/`COMPANY`）、`document_number`、`clearing_code`（COMPE，示例 `"001"`）、`agency`、`number`、`check_digit`；**没有 `name`** [来源](https://developers.belvo.com/_bundle/@l10n/pt-BR/apis/BelvoOpenApiSpec.json?download)。
- 没有 `end_to_end_id`；在整个 Belvo OpenAPI JSON 中检索不到该字段（本次下载的 1.8 MB schema 中无匹配）。
- `description` 是“A descrição da transação fornecida pela instituição”，可能包含对手方姓名，但不是结构化字段 [来源](https://developers.belvo.com/_bundle/@l10n/pt-BR/apis/BelvoOpenApiSpec.json?download)。
- 银行只能从 `counterparty.clearing_code`（COMPE）映射到 ISPB；Belvo 没有 `codeISPB`。

**新交易 webhook**
- `webhook_type = TRANSACTIONS`，事件包括：
  - `historical_update`（首次历史加载完成，payload 带 `total_transactions`、`total_inflow_transactions`、`total_outflow_transactions`、日期范围）
  - `new_transactions_available`（周期性刷新发现新交易，payload 带 `new_transactions` 数量）
  - `transactions_updated`（带 `updated_transactions` id 列表）
  - `transactions_deleted`（带 `deleted_transactions` id 列表）
  [来源](https://developers.belvo.com/developer_resources/resources-webhooks-aggregation)
- 新交易不是逐笔推送，而是“数量通知 + 再拉取”；拉取建议用 `created_at__range` 或 `id__in` [来源](https://developers.belvo.com/developer_resources/resources-webhooks-aggregation)。

**沙箱**
- Sandbox 免费，支持 Aggregation/Enrichment；Production 需要付费计划并通过认证。Widget 和 webhook 都能在 Sandbox 测试 [来源](https://belvo.com/pt-br/planos-precos/)、[来源](https://developers.belvo.com/pt-br/apis/belvoopenapispec/transactions/transactionopenfinancebrazil)。

**价格**
- `Launch`：R$ 1.500/月；`Growth`：custom；Sandbox 免费；生产环境需要付费计划。页面明确写：“O plano Launch é exclusivo para instituições de crédito, bancos, pagamentos e fintechs, proptech e mercado imobiliário e telecom. Demais segmentos e **uso pessoal não são atendidos**.” [来源](https://belvo.com/pt-br/planos-precos/)。

**个人/免费自助产品**
- 没有。Sandbox 是开发者测试环境，不是个人数据产品；价格页明确不服务个人使用。

**对 pixhist 的判断**
- 字段层面：CPF/CNPJ 有，但姓名没有、银行只有 COMPE、E2E 没有；需要大量补充逻辑。价格 R$ 1.500/月起且排除个人，不适合作为自托管单用户的第一选择。
- 若已有 Belvo 合同，映射仍可做：`internal_identification` 先试 E2E 正则；`counterparty.document_number` 填文档；`clearing_code` → ISPB；`description` 解析姓名（保守，失败留空）。

### 2.3 Klavi

**监管状态（厂商自述）**
- 法律主体：`KLAVI INSTITUIÇÃO DE PAGAMENTO E GESTÃO DE DADOS LTDA.`，CNPJ 44.459.799/0001-54；条款称其为“instituição de pagamento autorizada a funcionar pelo Banco Central do Brasil, participante do arranjo Pix e do Open Finance na modalidade de iniciadora de transações de pagamento (ITP)”，服务范围包括“agregação de dados” [来源](https://klavi.ai/termos-de-uso-ip)。
- 公司历史页称 2024 年收购 Inipay（受 BCB 监管的 ITP），2025 年获 BCB 授权通过 Open Finance 发起支付 [来源](https://klavi.ai/sobre-nos)。

**用户连接方式**
- `Link` 三种集成：Basic WhiteLabel（静态 URL）、Advance WhiteLabel（`POST /data/v1/links` 动态 URL）、API Only（自建前端，`POST /data/v1/consents`）[来源](https://docs.klavi.ai/connect/how-to-integrate-link)。
- 以 API Only 为例：`POST /data/v1/auth` 拿 accessToken → `POST /data/v1/links` 拿 `linkURL`/`linkToken` → 选机构 → `POST /data/v1/consents` 拿 `consentRedirectURL` → 用户在银行授权 [来源](https://docs.klavi.ai/connect/api-only)。

**交易接口与 Pix 字段**
- Klavi 不是“逐笔交易 REST 查询”模型，而是**报告产品**：`POST /data/v1/personal/institution-data`（或 business）请求 `pf_checking_account` / `pj_checking_account` 等产品，报告通过 webhook 或 Console 返回 [来源](https://docs.klavi.ai/connect/api-only)。
- 报告中的交易位于 `checkingAccounts[].transactionDetails[]`，字段包括：`transactionDate`、`transactionDateTime`、`transactionId`、`completedAuthorisedPaymentType`、`creditDebitType`、`transactionAmount.{amount,currency}`、`transactionName`、`partiePersonType`、`partieCompeCode`、`partieBranchCode`、`partieNumber`、`partieCheckDigit`、`type` [来源](https://docs.klavi.ai/connect/Pe09-v1)、[来源](https://docs.klavi.ai/connect/YnXR-v11)。
- **版本差异（关键）**：V1 的 `transactionDetails` 含 `partieCnpjCpf`；V1.1（2024-04-25）的变更日志明确写“Delete key `partieCnpjCpf` from `transactionDetails` object”，并改为加密 `enquiryCpf` [来源](https://docs.klavi.ai/connect/checkingaccount)。因此当前默认 V1.1 **不返回对手方 CPF/CNPJ**；要用文档字段只能走 V1（Plain CPF）并取得合同许可。
- `transactionId` 是 Open Finance 交易标识；示例 `TXpRMU9UQTROMWhZV2xSU1FUazJSMDl`，不是 E2E。
- 没有 `partieName`；姓名只能从 `transactionName` 解析。
- 没有 `codeISPB`；银行只有 `partieCompeCode`（COMPE 3 位），需要 COMPE→ISPB 映射。
- 没有 `endToEndId` 字段。

**新交易 webhook**
- `Product Webhooks`：报告生成后推送到 `productsCallbackURL`，支持一次性、per-link、全局三种配置；事件包括报告开始/失败/完成，`product_generated_success` 只表示报告已生成，报告本身在另一个 webhook [来源](https://docs.klavi.ai/connect/product-webhooks)、[来源](https://docs.klavi.ai/connect/faq)。
- 另有 consent/link 事件 webhook（`consent_authorised`、`consent_rejected`、`consent_revoked` 等）[来源](https://docs.klavi.ai/connect/api-events)。
- 不是逐笔“新交易”推送；本质是报告快照。

**沙箱**
- 有 Sandbox / Testing / Production 三套环境，API host 分别为 `api-sandbox.klavi.ai`、`api-testing.klavi.ai`、`api.klavi.ai`；Sandbox 用 Klavi Mock Bank，凭据需向 Klavi 申请 [来源](https://docs.klavi.ai/connect/environment)、[来源](https://docs.klavi.ai/connect/faq)。

**价格与免费层**
- 未找到公开价格页；API Only 文档写“contact Klavi business personnel … until you are ready to upgrade to a paid plan with live financial institutions and real customers” [来源](https://docs.klavi.ai/connect/api-only)。属于销售报价制。

**个人/免费自助产品**
- 没有面向个人的数据 API。`Portal Klavi` 只用于个人查看/撤销已授权的连接（`https://portal.klavi.ai/login`），登录区明确“destinada para o acesso de empresas parceiras, e não de pessoas físicas” [来源](https://klavi.ai/gerencie-seus-dados)。

**对 pixhist 的判断**
- 默认 V1.1 缺少 `partieCnpjCpf`，直接违反 pixhist 对对手方文档的核心需求；即使改用 V1，也没有姓名、ISPB、E2E。报告制 + 销售报价也不适合作为第一连接器。**不建议先包 Klavi。**

### 2.4 Quanto（quan.to / quanto.com.br）

**监管状态（历史）**
- 2021-10-19，Valor 报道 BC 授权 `Quanto Network` 作为 instituição de pagamento，modalidade `iniciador de transação de pagamento (ITP)` [来源](https://valor.globo.com/financas/noticia/2021/10/19/bc-concede-autorizao-de-instituio-de-pagamento-para-fintech-quanto.ghtml)。
- 2022-09-05，Finsiders 报道 Quanto 已完成测试/ homologação，准备作为 ITP 在 Pix/Open Finance 运营，并提“ITP as a service” [来源](https://finsidersbrasil.com.br/reportagem-exclusiva-fintechs/quanto-esta-apta-a-operar-como-iniciador-e-mira-itp-as-a-service/)。

**当前状态**
- 2023-05，Quanto 裁员约 85%（第二次裁员）[来源](https://valor.globo.com/financas/noticia/2023/05/17/fintech-quanto-demite-85percent-do-quadro-de-funcionarios.ghtml)。
- 2024-09-19，Finsiders 报道 Quanto 自 2023 年起尝试出售运营和 ITP 许可；BC 的 2023 年下半年财报中 Quanto 自述“está atualmente em um estado dormente, buscando opções de venda ou liquidação” [来源](https://finsidersbrasil.com.br/reportagem-exclusiva-fintechs/cresce-cancelamento-e-venda-de-licencas-por-fintechs/)。
- 2026-12-07 实测：`quan.to` 与 `www.quan.to` 无 DNS；`quanto.com.br` 返回标题“Quanto - POC fechado”的占位页（HTTP 200）[实测](https://www.quanto.com.br/)。

**接口/字段/价格/沙箱**
- 没有可访问的官方 API 文档、价格、沙箱或个人产品。不能作为当前候选；历史字段无法核实。

**对 pixhist 的判断**
- 不包。若未来恢复运营，需要重新做尽调（主体、许可、文档、数据合同）。

### 2.5 Celcoin

**监管状态（厂商自述）**
- 首页：“Iniciador e detentor de contas de Open Finance e Participante Direto do Pix”“Licença do Banco Central (BC) para atuar como Instituição de Pagamento” [来源](https://www.celcoin.com.br/)。
- Open Finance 产品页称提供 consent 管理、ITP、Financial Data、Detentora de Conta、PCM 集成等 [来源](https://www.celcoin.com.br/open-finance/)。

**用户连接方式**
- 数据共享：`POST /baas/v1/open/dat/v1/consents`，body 含 `brandId`、`redirectUrl`、`data.loggedUser.document`、`data.permissions` 等；返回 `{ "authorizationUrl": "...", "id": "consent-uuid" }`，把用户重定向到 `authorizationUrl`，在银行授权后回到 `redirectUrl` [来源](https://developers.celcoin.com.br/docs/cria%C3%A7%C3%A3o-de-consentimento-de-dados)。
- 之后用 consent token 调数据 API；流程是“创建 consent → 用户授权 → 生成 token → 读数据” [来源](https://developers.celcoin.com.br/docs/como-funciona-consentimento-e-consumo-de-dados)。
- Sandbox 用 Bricks Demo 模拟 transmissora，`authorizationUrl` 60 分钟过期；测试 CPF `12345678909`，登录 `user01` / `12345678` [来源](https://developers.celcoin.com.br/docs/transmissora-de-dados-ambiente-sandbox)。

**交易接口与 Pix 字段**
- 端点：`GET /baas/v1/open/dat/accounts/{accountId}/transactions`；另有 `/transactions-current`。支持 `page`、`page-size`（最大 1000）、`fromBookingDate`、`toBookingDate`、`creditDebitIndicator`、`pagination-key`；历史最多 12 个月，含未来 12 个月 [来源](https://developers.celcoin.com.br/docs/accounts)。
- 响应字段：`data[].transactionId`、`completedAuthorisedPaymentType`、`creditDebitType`、`transactionName`、`type`、`typeAdditionalInfo`、`transactionAmount.{amount,currency}`、`transactionDateTime`、`partieCnpjCpf`、`partiePersonType`、`partieCompeCode`、`partieBranchCode`、`partieNumber`、`partieCheckDigit`、`codeISPB` [来源](https://developers.celcoin.com.br/docs/accounts)。
- `codeISPB` 定义：“Código ISPB da instituição contraparte. Para `CREDITO`: ISPB da instituição de origem dos recursos. Para `DEBITO`: ISPB da instituição de destino. Obrigatório quando existir informação de contraparte.” [来源](https://developers.celcoin.com.br/docs/accounts)。
- `partieCnpjCpf` 定义：“CPF ou CNPJ da contraparte (pagador ou recebedor), sem formatação. A partir de 02/05/23, obrigatório para transações de pagamento (IN BCB nº 371).” [来源](https://developers.celcoin.com.br/docs/accounts)。
- 没有 `partieName`；姓名只能从 `transactionName` 解析。没有 `endToEndId`；`transactionId` 示例 `TXpRMU9UQTROMWhZV2xSU1FUazJSMDl`，不是 E2E。
- 账户端点 `GET /baas/v1/open/dat/accounts` 返回 `brandName`、`companyCnpj`、`type`、`compeCode`、`branchCode`、`number`、`checkDigit`、`accountId`；没有 `codeISPB`，所以账户侧仍需 COMPE→ISPB 映射 [来源](https://developers.celcoin.com.br/docs/accounts)。

**新交易 webhook**
- 公开文档中未见“账户交易级”webhook；Open Finance 数据是 pull + consent 回调。Celcoin 有大量 webhook 用于 Pix 收付、ITP、consent/BaaS 等，例如 `pix-payment-in`、`pix-payment-out`、`pix-reversal-in/out`、`ITP - Webhooks` [来源](https://developers.celcoin.com.br/llms.txt)。这些是 Celcoin 自身支付产品的 webhook，不是“外部账户新交易”通知；不要混用。
- 因此 connector 需要定时轮询 `/transactions` 或 `/transactions-current`，并遵守 Open Finance 月度 operational limits（文档有“Limites de Consumo Operacionais”页）[来源](https://developers.celcoin.com.br/docs/limites-de-consumo-operacionais-dos-dados-do-open-finance-brasil)。

**沙箱**
- 有完整 Sandbox（Bricks Demo）：数据 consent、银行模拟、测试 CPF、测试凭据；也支持 API 方式自动批准 [来源](https://developers.celcoin.com.br/docs/transmissora-de-dados-ambiente-sandbox)。

**价格与免费层**
- 未找到公开价格；官网只有“Contratar / Fale com um especialista”，属于 B2B 合同报价 [来源](https://www.celcoin.com.br/)。

**个人/免费自助产品**
- 没有。Celcoin 是 B2B Infratech/BaaS。

**对 pixhist 的判断**
- **OF 原生透传最佳**：交易响应几乎就是 Open Finance Accounts API 的字段集合，且多一个 `codeISPB`，可以直接映射 pixhist 的 `counterparty.ispb`；`partieCnpjCpf` 提供文档；consent 流程清晰；sandbox 完整。
- 缺点：没有 `partieName`、没有 E2E、没有交易级 webhook、需要 B2B 合同。适合作为“正式 connector”的第一选择（如果接受合同）。

### 2.6 Iniciador

**监管状态（厂商自述）**
- 法律页：“Iniciador Instituição de Pagamento LTDA”，CNPJ 44.471.172/0001-19；“Somos uma Instituição de Pagamento autorizada pelo Banco Central que oferece serviços de iniciação de pagamento e compartilhamento de dados via Open Finance” [来源](https://iniciador.com.br/legal)。
- 条款还写明其作为 ITP、数据共享、JSR、Pix Automático 等服务的角色 [来源](https://iniciador.com.br/legal)（v5.1，06.2026）。

**用户连接方式**
- 产品页描述：用户选择银行，在银行 app 内授权，然后返回企业界面确认；授权在用户允许期间持续有效 [来源](https://iniciador.com.br/produtos/dados-bancarios)。
- 具体是 widget、redirect 还是 API 直连，公开页面没有给出组件名/端点；文档站在登录后。

**交易接口与 Pix 字段**
- 产品页只说明：100+ 机构、最多 12 个月交易历史、数据“No padrão Open Finance”、单一 API [来源](https://iniciador.com.br/produtos/dados-bancarios)。
- **未能从一手来源确认**端点路径、字段名、是否有 `endToEndId`、是否返回 `partieCnpjCpf`/`codeISPB`/姓名。`https://docs.iniciador.com.br` 会 302 到 `accounts.iniciador.com.br/sign-in?redirect_url=.../auth-start`，需要登录 [实测](https://docs.iniciador.com.br/)。
- 按 Open Finance 标准推断，交易对象大概率是 `transactionId`、`transactionName`、`partieCnpjCpf`、`partieCompeCode` 等；但这是推断，不是确认。

**新交易 webhook / 沙箱 / 价格 / 个人产品**
- 公开页面未找到交易级 webhook、沙箱地址、价格表或个人免费 API。属于销售/登录后文档制。
- 个人产品：没有；其 legal 条款面向企业客户（`Cliente do INICIADOR` 是 pessoa jurídica）[来源](https://iniciador.com.br/legal)。

**对 pixhist 的判断**
- 监管与产品定位很强，但公开技术信息不足，不能作为“第一连接器”直接开工。需要先拿到 API 文档/ sandbox，确认 `partieCnpjCpf`、`codeISPB`、交易 webhook。若其返回 OF 原生字段，映射会接近 Celcoin。

### 2.7 Lina（Lina Open X / Data Link）

**监管状态（厂商自述）**
- 隐私政策主体：`LINA INSTITUIÇÃO DE PAGAMENTO S.A.` [来源](https://linaopenx.com.br/politica-de-privacidade)。
- 公司历史：2023 年获 BCB 授权作为 `Iniciadora de Transação de Pagamento (ITP)`；2024 年获授权提供 Pix [来源](https://linaopenx.com.br/quem-somos)。
- 产品页称 Data Link 数据来自“mais de 50 instituições” / “mais de 60 instituições homologadas pelo Banco Central”，符合 Open Finance、FIDO2、LGPD [来源](https://linaopenx.com.br/data-link)、[来源](https://linaopenx.com.br/)。

**用户连接方式**
- Data Link 有 hosted `Widget` / whitelabel web；文档目录含“Conexão Widget”“Como funciona o whitelabel (web)”“Consentimento de dados” [来源](https://lina-itp.readme.io/llms.txt)。
- 也提供 consent API；`POST` consent 后把用户重定向到银行授权，回调后同步数据。具体 consent 端点见 Data Link API 文档的“Consentimento”分组 [来源](https://lina-itp.readme.io/reference/consentimento-1)。

**交易接口与 Pix 字段**
- 端点：`GET /api/v1/users/{user_id}/accounts/{account_id}/transactions`；query `minDate`、`maxDate`、`page`、`pageSize`（默认 100）、`paymentType`（`TRANSACAO_EFETIVADA` / `LANCAMENTO_FUTURO` / `TRANSACAO_PROCESSANDO`）；省略日期时返回最近 12 个月 [来源](https://lina-itp.readme.io/reference/getaccounttransactions)。
- 响应 `data[]` 字段：`transactionId`、`completedAuthorisedPaymentType`、`creditDebitType`、`transactionName`、`type`（含 `PIX`）、`transactionAmount.{amount,currency}`、`transactionDateTime`、`partieCnpjCpf`、`partiePersonType`、`partieCompeCode`、`partieBranchCode`、`partieNumber`、`partieCheckDigit` [来源](https://lina-itp.readme.io/reference/getaccounttransactions)。
- 示例 `transactionId` 是 `TXN-001-20240909`，不是 E2E；没有 `endToEndId` 字段。
- 没有 `partieName`；没有 `codeISPB`。银行只有 `partieCompeCode`（COMPE，示例 `"341"`），需要 COMPE→ISPB 映射。
- Data Out 队列的 `account-transactions` payload 与 API 相同，也明确“O conteúdo de `data` segue o padrão do Open Finance Brasil” [来源](https://lina-itp.readme.io/docs/recursos-e-exemplos-de-payload)。

**新交易 webhook**
- `account.transactions.updated`：payload `{ accountId, userId, newTransactionsCount }`，表示有新交易，需要再拉取 [来源](https://lina-itp.readme.io/reference/catalogo-de-eventos)。
- 另有 `consent.created/confirmed/rejected/revoked`、`user.data.insert.start/finish`、`account.balance.updated` 等 [来源](https://lina-itp.readme.io/reference/catalogo-de-eventos)。
- 数据更新频率：账户交易每 3 小时，账户列表每周，余额每 2 小时（受 Open Finance 月度 operational limits 约束，超限返回 429）[来源](https://lina-itp.readme.io/docs/atualização-de-dados)。

**沙箱**
- Sandbox base URL：`https://sandbox.datalink.com.br/v1`；有“Ambiente de Homologação”，可在 Data Manager 切换 Homologação/Produção 并下载 Postman collection [来源](https://lina-itp.readme.io/reference/getaccounttransactions)、[来源](https://lina-itp.readme.io/docs/credenciais)。
- 官网提供 30 天免费 API 试用 [来源](https://linaopenx.com.br/trial)。

**价格与免费层**
- 未找到公开价格；官网只有“Teste grátis”/“Fale com especialistas”，属于销售报价制 [来源](https://linaopenx.com.br/data-link)。

**个人/免费自助产品**
- 没有面向个人的免费数据 API；30 天试用面向企业/开发者。Data Link 的“Conecte suas contas”是 B2B console 入口 [来源](https://linaopenx.com.br/trial)。

**对 pixhist 的判断**
- 公开文档完整（ReadMe），交易字段与 Celcoin 接近，且有 `account.transactions.updated` 新交易通知；但缺 `codeISPB`、缺姓名、缺 E2E，价格不公开。
- 如果已有 Lina 合同/试用，可作为第二候选；字段映射与 Celcoin 类似，只是银行要 COMPE→ISPB。

### 2.8 Openi4Devs（Openi / GARGO TECH S.A.）

**监管状态（厂商自述）**
- 产品页明确：“A Openi é uma empresa de tecnologia e **não afirma autorização própria do Banco Central**. A operação de Open Finance acontece conforme o escopo contratado e as regras aplicáveis, com instituições e provedores participantes.” [来源](https://openi4devs.com.br/api-open-finance)。
- 法律主体：`GARGO TECH S.A.`，CNPJ 51.066.584/0001-39 [来源](https://openi4devs.com.br/seguranca/termos)。
- 因此它不是持牌 ITP/receptor；它是技术层，背后通过参与机构/提供商完成 Open Finance。对 pixhist 来说，合规责任仍在实际持牌方与用户 consent，选型时要确认其合作机构。

**用户连接方式**
- `Connect` widget：后端 `POST /v1/connect-sessions`（`redirectUrl`、可选 `externalId`）→ 返回 `connectUrl` → 用户在 widget 选择机构/登录/授权 → 回到 `redirectUrl?itemId=...&status=success` [来源](https://developer.openi.com.br/docs/openfinance/quickstart)。
- 也可不用 widget：`POST /v1/items` 创建 item，`GET /v1/items/:id` 拿 `auth.authUrl` 或 `auth.consentUrl`，用户完成后 item 变 `synced` [来源](https://developer.openi.com.br/docs/openfinance/connection-flow)。

**交易接口与 Pix 字段**
- 端点：`GET /v1/items/:itemId/accounts/:accountId/transactions`；query `ids`、`page`、`limit`（最大 250）、`from`、`to`、`createdAtFrom`；保证 12 个月历史 [来源](https://developer.openi.com.br/docs/openfinance/bank-account/list-transactions)。
- 字段：`id`、`accountId`、`providerId`（可 null）、`institutionTransactionId`（可 null；文档明确“Estável entre reconexões só quando a instituição o mantém: use-o para deduplicar depois que o usuário reconecta, mas não o trate como garantido”）、`category`、`description`、`descriptionRaw`、`status`（`PENDING`/`POSTED`）、`type`（`CREDIT`/`DEBIT`）、`amount`（字符串）、`amountInCurrency`、`currency`、`operationType`（含 `PIX`）、`payer`、`receiver`、`paymentMethod`、`reason`、`transactionAt`、`balanceAfter`、`createdAt`、`updatedAt` [来源](https://developer.openi.com.br/docs/openfinance/bank-account/list-transactions)。
- `payer` / `receiver` 字段：`name`、`accountNumber`、`branchNumber`、`routingNumber`、`routingNumberIspb`、`documentType`、`document` [来源](https://developer.openi.com.br/docs/openfinance/bank-account/list-transactions)。
- 没有 `endToEndId`；`institutionTransactionId` / `providerId` 都不是文档化的 E2E。姓名/文档/ISPB 明确在 `payer` / `receiver` 中，但官方措辞是“quando a instituição informa”（产品页），所以填充率不保证 [来源](https://openi4devs.com.br/api-open-finance)。
- 账户字段：`bankCompeCode`（COMPE，不是 ISPB）、`bankBranchNumber`、`accountNumber`、`accountDigit`、`accountSuffix`、`currency`、余额等；没有 `ispb` [来源](https://developer.openi.com.br/docs/openfinance/bank-account/list-accounts)。

**新交易 webhook**
- `TRANSACTIONS_CREATED`、`TRANSACTIONS_UPDATED`、`TRANSACTIONS_DELETED`；事件信封 `{id,event,createdAt,data}`；重试间隔 5 min、30 min、1 h、3 h、8 h、12 h；`TRANSACTIONS_CREATED` 后按 transactionIds 拉取 [来源](https://developer.openi.com.br/docs/openfinance/webhooks/receiving-webhooks)。
- 另有 item/consent/investment/loan/identity 事件。

**沙箱**
- 自助 Sandbox：账号即创建 `of_test_` key；两个模拟 connector；“Instituição de Teste” 用 CPF `111.444.777-35` 成功产出 2 个账户、90 天交易等；`529.982.247-25` 触发 `INVALID_CREDENTIALS` [来源](https://developer.openi.com.br/docs/openfinance/sandbox)。
- 7 天免费试用（商业计划）[来源](https://openi4devs.com.br/precos)。

**价格**
- `Inicial` R$ 279,90/月：5 个 active consent，超出 R$ 5,00/个/月；`Profissional` R$ 629,90/月：50 个，超出 R$ 4,00；`Premium` R$ 839,90/月：250 个，超出 R$ 2,00；`Enterprise` 从 R$ 1.679,80 起。均含 7 天免费试用 [来源](https://openi4devs.com.br/precos)。
- 价格页写“Uso comercial”；个人自托管是否被接受，需要看合同/条款，页面没有明确的个人免费层。

**个人/免费自助产品**
- 没有免费个人层；只有 7 天商业试用。不是 Meu Pluggy 那种个人产品。

**对 pixhist 的判断**
- 本次调研中**最适合自助跑通**的付费选项：公开文档、公开价格、自助 sandbox、交易级 webhook、`payer`/`receiver` 含姓名/CPF-CNPJ/ISPB，价格远低于 Pluggy/Belvo。
- 缺点：自有 schema（需要 normalization）、不声称自己有 BCB 授权、没有 E2E、`institutionTransactionId` 明确不保证稳定、`payer`/`receiver` 填充率取决于机构。
- 如果 pixhist 的 `open_finance` connector 要“让用户自己开账号就能用”，Openi 是第一选择；如果要求“响应就是 OF 标准”，Celcoin 更合适。

## 3. 对比表

### 3.1 商业、监管与接入

| 厂商 | 监管状态（厂商自述） | 用户连接方式 | 交易接口 | 新交易通知 | 沙箱 | 公开价格/免费层 | 个人免费自助产品 |
|---|---|---|---|---|---|---|---|
| **Pluggy** | BCB 授权 ITP；法律主体 Pluggy Brasil IP LTDA. | Pluggy Connect widget；Meu Pluggy 自助入口 | `GET /v2/transactions` | `transactions/created` / `updated` / `deleted` | 免费 Sandbox；生产 15 天试用 | 数据 R$ 2.500/月起；支付 R$ 500/月起 | **有**：Meu Pluggy，免费，5 连接，API，24h 更新，禁止商业用途 |
| **Belvo** | BCB 授权 ITP（2022-09-27） | Hosted Widget（`widget.belvo.io`），后端发 access token | `GET /api/transactions/?link=...` | `TRANSACTIONS` 的 `historical_update` / `new_transactions_available` / `updated` / `deleted` | 免费 Sandbox；生产需付费+认证 | Launch R$ 1.500/月；Growth custom；**个人不服务** | 无 |
| **Klavi** | Klavi IP e Gestão de Dados LTDA.；BCB 授权 IP，Open Finance ITP | Link（Basic/Advance WhiteLabel）或 API Only；`consentRedirectURL` | 报告产品：`POST /data/v1/personal/institution-data`，交易在 `transactionDetails[]` | 报告 webhook（`product_generated_success` 等），非逐笔 | 有 Sandbox/Testing/Production；Mock Bank；凭据需申请 | 未公开；销售报价 | 无；Portal 只管理 consent |
| **Quanto** | 历史：2021 获 BCB IP/ITP 授权；2022 准备运营 | 无可访问入口 | 无可访问文档 | 无 | 无 | 无 | 无；2023 裁员 85%，2024 休眠/卖牌照，2026 站点“POC fechado” |
| **Celcoin** | BCB IP 牌照；“Iniciador e detentor de contas de Open Finance e Participante Direto do Pix” | 创建 consent → `authorizationUrl` → 银行授权 → callback | `GET /baas/v1/open/dat/accounts/{accountId}/transactions` | 未见账户交易级 webhook；有支付/ITP/consent webhook | Bricks Demo Sandbox（完整 consent 流程） | 未公开；B2B 合同 | 无 |
| **Iniciador** | Iniciador IP LTDA.；BCB 授权 IP，ITP + 数据共享 | 用户选银行、银行 app 授权、返回 | 未公开（文档登录后）；产品称 OF 标准 | 未公开 | 未公开 | 未公开；销售 | 无 |
| **Lina** | LINA INSTITUIÇÃO DE PAGAMENTO S.A.；2023 ITP，2024 Pix | Data Link Widget/whitelabel + consent API | `GET /api/v1/users/{user_id}/accounts/{account_id}/transactions` | `account.transactions.updated`（count） | Sandbox `sandbox.datalink.com.br/v1`；30 天试用 | 未公开；30 天免费 API 试用 | 无 |
| **Openi4Devs** | GARGO TECH S.A.；**明确不声称自己有 BCB 授权**，技术层，依托参与机构/提供商 | Connect widget（`POST /v1/connect-sessions`）或直接 `POST /v1/items` | `GET /v1/items/:itemId/accounts/:accountId/transactions` | `TRANSACTIONS_CREATED` / `UPDATED` / `DELETED` | 自助 Sandbox（`of_test_`，测试 CPF） | R$ 279,90 / 629,90 / 839,90 每月；7 天试用 | 无免费层；商业试用 |

### 3.2 Pix 字段覆盖

| 厂商 | E2E 专用字段 | 交易 ID 字段（可能含 E2E） | 对手方姓名 | 对手方 CPF/CNPJ | 对手方银行 | 备注 |
|---|---|---|---|---|---|---|
| **Pluggy** | 无（`endToEndId` 只在支付发起对象） | `providerId`、`paymentData.referenceNumber` | `paymentData.payer.name` / `receiver.name`（覆盖依机构） | `paymentData.*.documentNumber.value`（PIX 覆盖率多数连接器 >90%） | `paymentData.*.routingNumberISPB` | 付费 OF 连接器有 `paymentData`；免费 MeuPluggy 是否含 `paymentData` 未文档化 |
| **Belvo** | 无 | `internal_identification` | 无结构化字段；只能解析 `description` | `counterparty.document_number` | `counterparty.clearing_code`（COMPE；无 ISPB） | 无 `partieName`；需 COMPE→ISPB |
| **Klavi** | 无 | `transactionId` | 无；只能解析 `transactionName` | **V1 有 `partieCnpjCpf`；V1.1 删除** | `partieCompeCode`（COMPE；无 ISPB） | V1.1 是当前文档版本；V1 需 Plain CPF 合同 |
| **Celcoin** | 无 | `transactionId` | 无；只能解析 `transactionName` | `partieCnpjCpf` | `codeISPB` | OF 原生字段最全；账户侧仍只有 `compeCode` |
| **Iniciador** | 未确认 | 未确认 | 未确认 | 未确认（按 OF 预期 `partieCnpjCpf`） | 未确认 | 文档登录后；不能作为第一选择 |
| **Lina** | 无 | `transactionId` | 无；只能解析 `transactionName` | `partieCnpjCpf` | `partieCompeCode`（COMPE；无 ISPB） | 有 `account.transactions.updated`；3h 更新 |
| **Openi4Devs** | 无 | `institutionTransactionId`、`providerId` | `payer.name` / `receiver.name`（文档化，填充依机构） | `payer.document` / `receiver.document` | `payer.routingNumberIspb` / `receiver.routingNumberIspb` | 自有 schema；姓名/文档/ISPB 均为结构化字段；不声称自己有 BCB 授权 |
| **Quanto** | — | — | — | — | — | 已停摆 |

## 4. 推荐

### 4.1 如果只能先做一个

**推荐 A（正式、追求 OF 原生字段）：Celcoin。**

理由：
- 交易响应就是 Open Finance Accounts API 的字段集合，且有 `codeISPB`；`partieCnpjCpf`、`creditDebitType`、`transactionAmount`、`transactionDateTime` 都能直接映射。
- 有完整 sandbox（Bricks Demo），consent 流程和 redirect 清晰。
- 不需要从“报告”里二次解析交易数组，接口是逐页 REST。
- 缺点明确：没有 `partieName`、没有 E2E、没有交易级 webhook、需要 B2B 合同。对 pixhist 来说，这些都可以通过“E2E 正则 + 姓名解析 + 轮询”处理，但 E2E 仍是概率事件。

**推荐 B（自助、公开价格、最快跑通）：Openi4Devs。**

理由：
- 公开文档、公开价格、自助 sandbox、7 天试用，不需要先找销售。
- `payer` / `receiver` 直接给姓名、CPF/CNPJ、ISPB；`TRANSACTIONS_CREATED` 能做增量。
- 价格 R$ 279,90/月起，远低于 Pluggy/Belvo；适合自托管项目的早期验证。
- 缺点：自有 schema，需要 normalization；不声称自己有 BCB 授权；`institutionTransactionId` 不保证稳定；没有 E2E。
- 如果 pixhist 的目标是“任何自托管用户都能自己开通”，Openi 比 Celcoin 更现实；如果目标是“企业部署 + 已有 Celcoin 合同”，Celcoin 更干净。

### 4.2 零成本个人路径

**Meu Pluggy（仅作为补充/发现通道，不作为 E2E 主键来源）。**

- 免费、自助、5 个连接、API、24h 更新；这是唯一符合“个人自托管不花钱”的选项。
- 但 Pluggy 没有在 `/v2/transactions` 文档化 E2E；`referenceNumber` 只是“PIX Identifier”的可能来源；免费连接器是否包含 `paymentData` 未文档化。
- 正确用法：用它拉账户/交易，`operationType=PIX` 且能从 `providerId`/`referenceNumber`/`description` 提取合法 E2E 的行才 ingest；其余留给 BCB Pix webhook 或收据补全。不要把 `providerId` 直接当 E2E。

### 4.3 不建议先包

- **Klavi**：当前 V1.1 删除 `partieCnpjCpf`，直接缺对手方文档；报告制 + 销售报价；没有 E2E/姓名/ISPB。
- **Belvo**：没有对手方姓名，银行只有 COMPE，价格 R$ 1.500/月起且明确不服务个人；只有已有合同时才考虑。
- **Quanto**：停摆，无文档/接口。
- **Iniciador**：监管强，但公开技术文档不足；先拿 sandbox/字段清单再评估。若其返回 OF 原生字段，可作为 Celcoin 的替代。
- **Lina**：文档完整、有交易 webhook，但缺 `codeISPB`/姓名/E2E、价格不公开；有合同时可作为第二候选。

## 5. 字段映射

### 5.1 Celcoin → pixhist

| pixhist 字段 | Celcoin 来源 | 转换/规则 |
|---|---|---|
| `e2e_id` | `data[].transactionId`；否则 `data[].transactionName` | 只接受 `^[ED][0-9]{8}[0-9]{12}[A-Za-z0-9]{11}$`；`transactionId` 优先，`transactionName` 用正则提取；都失败则不 ingest |
| `direction` | `data[].creditDebitType` | `CREDITO` → `in`；`DEBITO` → `out` |
| `kind` | `data[].type` + 提取到的 id | `type=PIX` → `pix`；若 id 以 `D` 开头 → `refund`；否则 `pix` |
| `amount_cents` | `data[].transactionAmount.amount` | 用 Decimal 解析字符串，×100 取整；不要用 float |
| `occurred_at` | `data[].transactionDateTime` | RFC 3339 UTC；直接存 |
| `counterparty.name` | `data[].transactionName` | 去掉 `PIX RECEBIDO`、`PIX ENVIADO`、`Transferencia Enviada/Recebida` 等前缀/后缀；无法可靠解析则 `null` |
| `counterparty.document` | `data[].partieCnpjCpf` | 原样存；pixhist 不验证；可能被银行掩码 |
| `counterparty.ispb` | `data[].codeISPB`；否则 `data[].partieCompeCode` | `codeISPB` 直接存 8 位；否则 COMPE→ISPB 表映射 |
| `counterparty.bank_name` | ISPB | 用 pixhist `server/data/participants.json` 查 `name` |
| `counterparty.key` | 无 | `null` |
| `txid` | 无 | `null` |
| `description` | `data[].transactionName` | 可截断；保留 `typeAdditionalInfo` 到 raw |
| `refund_of` | 无 | 只有能从 `description`/`transactionName` 找到原 `E…` 时才填；否则 `null` |
| `source` | — | `open_finance` |
| `raw` | 整个 `data[]` 元素 | 原样 JSON |
| 账户 | `accountId`、`branchCode`、`number`、`checkDigit`、`compeCode` | `compeCode`→ISPB；`holder_document` 需从账户/持有人接口校验 |

**过滤条件（必须）**
- `completedAuthorisedPaymentType == "TRANSACAO_EFETIVADA"`；`LANCAMENTO_FUTURO` / `TRANSACAO_PROCESSANDO` 不 ingest，因为 `transactionId` 可能变化，会破坏 append-only 身份。
- `type == "PIX"`；其他类型按契约拒绝为 `not_pix`，但不要先创建 entry。
- `creditDebitType` 只接受 `CREDITO`/`DEBITO`。
- 账户侧 `compeCode` 需要单独的 COMPE→ISPB 表；Celcoin 的账户对象不返回 `codeISPB`。

### 5.2 Openi4Devs → pixhist

| pixhist 字段 | Openi 来源 | 转换/规则 |
|---|---|---|
| `e2e_id` | `institutionTransactionId` → `providerId` → `description`/`descriptionRaw` 正则 | 只接受合法 E2E；`institutionTransactionId` 文档明确“不保证稳定”，不能无条件当身份；失败则不 ingest |
| `direction` | `type` | `CREDIT` → `in`；`DEBIT` → `out` |
| `kind` | 提取到的 id + `operationType` | `operationType=PIX` → `pix`；`D…` → `refund`；否则 `pix` |
| `amount_cents` | `amount`（字符串） | Decimal×100；`amountInCurrency` 忽略（BRL 账户） |
| `occurred_at` | `transactionAt` | RFC 3339 UTC |
| `counterparty.name` | `out` → `receiver.name`；`in` → `payer.name` | 直接取；null 则留空 |
| `counterparty.document` | `out` → `receiver.document`；`in` → `payer.document` | 原样存；`documentType` 可用于诊断（CPF/CNPJ） |
| `counterparty.ispb` | `out` → `receiver.routingNumberIspb`；`in` → `payer.routingNumberIspb` | 直接存；为空则 `null` |
| `counterparty.bank_name` | ISPB | 用 participants 表 |
| `counterparty.key` | 无 | `null` |
| `txid` | 无 | `null` |
| `description` | `description`；`descriptionRaw` 进 raw | 直接存 |
| `refund_of` | 无 | 只有描述里能找到原 `E…` 才填；否则 `null` |
| `source` | — | `open_finance` |
| `raw` | 整个 transaction 对象 | 原样 JSON |
| 账户 | `id`、`bankBranchNumber`、`accountNumber`、`accountDigit`、`bankCompeCode` | `bankCompeCode`→ISPB；`holder_document` 需校验 |

**过滤条件（必须）**
- `status == "POSTED"`；`PENDING` 不 ingest（Openi 文档明确 PENDING 是未结算/未来）。
- `operationType == "PIX"`；`paymentMethod` 可能为空，不要只依赖它。
- `type` 只接受 `CREDIT`/`DEBIT`。
- `TRANSACTIONS_CREATED` webhook 后按 `transactionIds` 拉取；注意 `TRANSACTIONS_UPDATED` 可能改金额/描述，pixhist 的 `merged` 只填充 null，不会覆盖金额/方向，需在 connector 侧先判 conflict。

### 5.3 其他厂商的最短映射

| 厂商 | E2E 来源 | direction | 姓名 | 文档 | 银行 | 备注 |
|---|---|---|---|---|---|---|
| **Pluggy** | `providerId` → `paymentData.referenceNumber` → 描述正则 | `type=CREDIT/DEBIT`（银行账户） | `paymentData.payer/receiver.name` | `paymentData.*.documentNumber.value` | `paymentData.*.routingNumberISPB` | `paymentData` 覆盖依机构；免费 MeuPluggy 未确认 |
| **Belvo** | `internal_identification` → 描述正则 | `type=INFLOW/OUTFLOW` | 解析 `description`，失败留空 | `counterparty.document_number` | `counterparty.clearing_code`→ISPB | 无姓名/ISPB；价格高 |
| **Klavi** | `transactionId` → `transactionName` 正则 | `creditDebitType` | 解析 `transactionName` | V1 `partieCnpjCpf`；V1.1 无 | `partieCompeCode`→ISPB | V1.1 缺文档；报告制 |
| **Lina** | `transactionId` → `transactionName` 正则 | `creditDebitType` | 解析 `transactionName` | `partieCnpjCpf` | `partieCompeCode`→ISPB | 有 `account.transactions.updated` |
| **Iniciador** | 未确认 | 未确认 | 未确认 | 未确认 | 未确认 | 先拿文档 |
| **Quanto** | — | — | — | — | — | 不包 |

## 6. 契约层面的缺陷/歧义（需要协调者决定，不在本文件修改 CONTRACT.md）

1. **`e2e_id` 与 Open Finance 的冲突。** 契约规定 `/v1/ingest/open-finance` 的 body 是 Open Finance Brasil Accounts API transactions response，且每条 Pix entry 的 `e2e_id` 必须匹配 `^[ED][0-9]{8}[0-9]{12}[A-Za-z0-9]{11}$`。但官方 Accounts API 没有 `endToEndId`，`transactionId` 只是机构交易标识，且允许在 `LANCAMENTO_FUTURO`/`TRANSACAO_PROCESSANDO` 时变化。结果：**合规的 OF 响应可能整批没有合法 E2E，adapter 只能全部拒绝**。需要明确：
   - 是跳过无 E2E 的行（connector 返回 0 created，记录 skipped），还是新增“quarantine/待补全”存储？
   - 是否允许从 `transactionName`/`description` 提取 E2E，以及提取规则/优先级？
   - 是否允许 `open_finance` 条目在后续收到 BCB webhook/收据时“认领/合并”？当前 `(e2e_id, account_id)` 是主键，没有“临时 ID”概念。
2. **`counterparty.name` 没有官方来源。** 契约要求 `counterparty.name` 可空，这是对的；但若产品 UI 期望显示姓名，必须明确“OF 来源的姓名是 best-effort，可能为空/不准确”。不要为了填满而把 `transactionName` 整串当姓名。
3. **`codeISPB` 的版本/机构差异。** 官方 v2.5 字典有 `codeISPB`，但 Lina/Belvo/Klavi 的响应没有；Celcoin 有。契约/connector 需要决定是否要求 `counterparty.ispb` 可空，或用 COMPE→ISPB 表补齐。pixhist 的 `Account` 也需要 ISPB；如果聚合器只给 COMPE，必须有一个内置映射表。
4. **退款无法可靠识别。** OF 交易没有 `rtrId`、没有 `refund_of`；`kind=refund` 只能靠 `D…` id 或描述，可能误判。建议：OF 来源默认 `kind=pix`，只有明确 `D…` 且能关联原交易时才 `refund`；否则留 `refund_of=null`。
5. **`txid`/Pix key 不可得。** OF 交易资源不返回 `txid` 或 key；契约允许 null，没问题，但产品文档要说明“OF 来源没有 Pix key/txid”。
6. **操作限制与轮询频率。** Open Finance 有按 CPF/CNPJ + resource 的月度 operational limits；Lina 文档明确超限 429，Belvo 有 `operational_limits_reached` webhook。connector 需要退避、缓存、按资源限流，不能把 OF 当实时源。
7. **consent 撤销与 append-only/LGPD。** 用户撤销 consent 后，connector 必须停止拉取并断开账户；pixhist 目前只有“删除整个 owner”能删历史。是否需要支持“按 consent 停止/删除 raw”需要产品/合规决定。

## 7. 未能从一手来源确认的内容

- **Iniciador 的字段级 API 细节**：`https://docs.iniciador.com.br` 需要登录（302 到 `accounts.iniciador.com.br/sign-in`），无法确认交易端点、`transactionId`、`partieCnpjCpf`、`codeISPB`、webhook、sandbox、价格。公开产品页只确认 100+ 机构、12 个月、OF 标准、用户银行授权后返回。
- **Iniciador 的交易级 webhook/沙箱/价格**：公开页面没有；不能写“有”或“无”，只能写“未公开/未确认”。
- **Pluggy 的 `referenceNumber` 是否等于 E2E**：文档只说“PIX Identifier”/“institution-provided identifier”，没有格式或字段映射承诺；需要真实交易验证。
- **Pluggy `Meu Pluggy` 免费连接器是否返回 `paymentData`（姓名/CPF/ISPB）**：文档没有单独说明；`Meu Pluggy` 页面说提供 saldos/extratos/cartões/investimentos，FAQ 又把 “PIX” 列为缺失项（未区分支付与数据）。需要实测。
- **Belvo 数据聚合的法律主体/ receptor 角色**：只确认 2022 ITP 许可；其作为 Open Finance 数据 receptor 的具体授权/合作模式未在本次页面确认。
- **Belvo 的 `counterparty` 是否在所有机构都返回**：schema 允许 nullable，文档说“if available”；实际覆盖率未确认。
- **Celcoin 的公开价格/合同门槛**：官网只有“Contratar”，没有公开价格；是否能以个人/小项目签约未确认。
- **Klavi 的公开价格/合同门槛**：无公开价格；API Only 文档说联系商务。
- **Lina 的公开价格**：只有 30 天试用；没有价格表。
- **Quanto 的 2026 年法律状态**：只有 2024 年“dormant/卖牌照”报道和 2026 年站点“POC fechado”；没有 2026 年官方声明。
- **任何厂商的 `transactionId`/`institutionTransactionId` 是否在具体银行等于 E2E**：官方不保证，厂商也没有文档化承诺；只能按银行实测。
- **官方 `codeISPB` 在各银行/各 API 版本的覆盖**：v2.5 字典有，但并非所有聚合器/银行都返回；需要逐机构验证。
- **Openi 的 `payer`/`receiver` 实际填充率**：文档说“quando a instituição informa”；产品页宣称有姓名/文档/ISPB，但没有覆盖表；需要 sandbox/真实账户验证。
- **Openi 是否允许个人自托管/非商业使用**：价格页写“Uso comercial”，条款定义 `EMPRESA` 包含“pessoa física ... em contexto profissional/empresarial”；个人自托管是否可签约未确认。

## 8. Implications for pixhist

### 必须做（must）

- **把 Open Finance 定位为“发现/补全”通道，而不是 E2E 主键来源。** 权威 E2E 仍来自 BCB Pix webhook（`endToEndId`）和收据解析；OF 只用于回填账户历史、对手方文档、金额/时间。
- **只 ingest 已结算交易。** OF 用 `completedAuthorisedPaymentType=TRANSACAO_EFETIVADA`（Celcoin/Lina/Klavi）或 `status=POSTED`（Pluggy/Openi/Belvo 的 status 语义需按厂商映射）。不要 ingest `LANCAMENTO_FUTURO`/`TRANSACAO_PROCESSANDO`/`PENDING`，否则 `transactionId` 可能变化，append-only 身份会坏。
- **对每行做 E2E 正则校验。** 优先级：厂商交易 ID（`transactionId`/`institutionTransactionId`/`providerId`/`internal_identification`）→ `paymentData.referenceNumber` → `transactionName`/`description`。只接受合法 `^[ED][0-9]{8}[0-9]{12}[A-Za-z0-9]{11}$`；失败则跳过/隔离，不伪造。
- **对手方文档直接存 `partieCnpjCpf` / `counterparty.document_number` / `payer.document` / `receiver.document`。** 不要验证/格式化；pixhist 允许掩码。
- **对手方银行优先用 `codeISPB` / `routingNumberIspb`；否则用 COMPE→ISPB 表。** 把这个表放进 `server/data/` 或连接器常量；不要用 COMPE 冒充 ISPB。`bank_name` 用 ISPB 查 participants。
- **姓名解析要保守。** 只在 `transactionName`/`description` 有明确“PIX RECEBIDO - JOAO SILVA”/“Pix enviado para MARIA”等模式时提取；无法确认就 `null`。不要用整串描述冒充姓名。
- **账户侧校验 holder_document。** 聚合器账户对象应带持有人文档（或通过 owner/identity 接口取）；与 pixhist owner 的 CPF/CNPJ 做同 owner 校验，失败则拒绝该账户/条目。
- **处理 consent 生命周期。** 保存 consent id/expiry；撤销/过期后停止拉取；`429 operational_limits_reached` 要退避，不能重试风暴。
- **保留 raw。** 每个 OF 交易对象原样存 `raw`；后续 E2E 认领/审计/字段补齐都需要。
- **文档化“OF 条目的不完整性”。** 在 `/v1/agent`、OpenAPI、README 中说明：OF 来源可能没有 `counterparty.name`、`key`、`txid`、`refund_of`，且 `e2e_id` 可能是从描述提取的。

### 绝不能做（must not）

- **不要把 `transactionId` 无条件当 E2E。** 官方和所有厂商都没有这个承诺；Klavi/Belvo/Celcoin 的示例 ID 都不是 E2E 格式。
- **不要为 OF 行伪造 E2E**（例如用 hash/UUID 拼一个 `E…`）。这会破坏“e2e 是支付系统给的 id”这一产品前提。
- **不要把 `kind=refund`/`refund_of` 从金额正负或描述猜测。** 没有 `D…`/`rtrId` 就留 `pix` + `null`。
- **不要把 PENDING/未来交易写入 append-only 历史。** 这类行的 id 可能变，之后会产生重复/冲突。
- **不要假设所有聚合器都有 `codeISPB`。** Lina/Belvo/Klavi 只有 COMPE；Celcoin 有 `codeISPB`；Openi 有 `routingNumberIspb`。
- **不要把 Klavi V1.1 当作有对手方 CPF/CNPJ 的来源。** 它在 2024-04-25 明确删除 `partieCnpjCpf`。
- **不要用 Quanto。** 当前无 DNS/站点关闭/2024 休眠。
- **不要把 Meu Pluggy 用于商业多用户产品。** 免费层只允许同一 holder 的 5 个连接，商业用途需要付费；厂商 FAQ 明确。

### 应该文档化（should document）

- **CONTRACT.md 增补（由协调者决定）：**
  - `open_finance` ingest 遇到无合法 E2E 的行时的行为：跳过、隔离、还是 `rejected: invalid_e2e_id`；
  - 是否允许从 `transactionName`/`description` 提取 E2E，以及提取优先级；
  - `counterparty.name` 的来源与“可能为空/不准确”的声明；
  - COMPE→ISPB 的映射责任（connector 内置还是 server 提供）；
  - 退款/`refund_of` 在 OF 来源下的限制。
- **产品文档：**
  - OF 连接是“周期性同步”，不是实时；Celcoin 无交易级 webhook，Lina 3h、Pluggy 24h/按 sync、Openi 按计划；
  - OF 来源可能缺姓名/ISPB/key/txid；
  - 个人免费路径（Meu Pluggy）的限制与商业用途禁止；
  - 数据保留与 consent 撤销的 LGPD 处理。
- **运维文档：**
  - 各厂商的 API base URL、sandbox、认证方式、webhook 签名/重试验证；
  - operational limits/429 的退避策略；
  - 每个聚合器的字段映射表（本文件第 5 节可直接作为起点）。

---

### 附：本次调研实际抓取的关键官方 URL

- Open Finance 官方交易字典：https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/dictionary/accountsGetAccountsAccountIdTransactions_v2.5.0.csv
- Open Finance 官方 Contas 指引：https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252/Orienta+es+-+DC+Contas
- Pluggy 交易：https://docs.pluggy.ai/en/docs/products/transactions
- Pluggy OF Payment Data 覆盖：https://docs.pluggy.ai/en/docs/open-finance/payment-data
- Pluggy 价格：https://www.pluggy.ai/precos
- Pluggy Meu Pluggy：https://www.pluggy.ai/meu-pluggy
- Belvo 交易 schema：https://developers.belvo.com/pt-br/apis/belvoopenapispec/transactions/transactionopenfinancebrazil
- Belvo OpenAPI：https://developers.belvo.com/_bundle/@l10n/pt-BR/apis/BelvoOpenApiSpec.json?download
- Belvo webhook：https://developers.belvo.com/developer_resources/resources-webhooks-aggregation
- Belvo 价格：https://belvo.com/pt-br/planos-precos/
- Klavi V1.1：https://docs.klavi.ai/connect/YnXR-v11
- Klavi V1：https://docs.klavi.ai/connect/Pe09-v1
- Klavi API Only：https://docs.klavi.ai/connect/api-only
- Klavi 条款：https://klavi.ai/termos-de-uso-ip
- Celcoin 账户 API：https://developers.celcoin.com.br/docs/accounts
- Celcoin consent：https://developers.celcoin.com.br/docs/cria%C3%A7%C3%A3o-de-consentimento-de-dados
- Celcoin sandbox：https://developers.celcoin.com.br/docs/transmissora-de-dados-ambiente-sandbox
- Celcoin 首页监管表述：https://www.celcoin.com.br/
- Iniciador 法律：https://iniciador.com.br/legal
- Iniciador 数据产品：https://iniciador.com.br/produtos/dados-bancarios
- Lina Data Link 交易：https://lina-itp.readme.io/reference/getaccounttransactions
- Lina 事件目录：https://lina-itp.readme.io/reference/catalogo-de-eventos
- Lina 数据更新：https://lina-itp.readme.io/docs/atualização-de-dados
- Lina 试用：https://linaopenx.com.br/trial
- Openi 交易：https://developer.openi.com.br/docs/openfinance/bank-account/list-transactions
- Openi webhook：https://developer.openi.com.br/docs/openfinance/webhooks/receiving-webhooks
- Openi 价格：https://openi4devs.com.br/precos
- Openi 监管表述：https://openi4devs.com.br/api-open-finance
- Quanto 当前站点：https://www.quanto.com.br/
- Quanto 2024 报道：https://finsidersbrasil.com.br/reportagem-exclusiva-fintechs/cresce-cancelamento-e-venda-de-licencas-por-fintechs/
