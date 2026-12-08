# Open Finance Brasil — Accounts API（Contas）研究报告

- 研究日期：2026-12-07
- 目标文件：`/fast/scratch/pixhist/research/open-finance-accounts-api.md`
- 范围：Open Finance Brasil **Accounts API**（API “Contas”）的 transactions 端点；当前生产版本。
- 对仓库只读；未修改仓库文件。
- 说明：正文为中文；字段名、枚举、路径、引文、URL 保持原文。

## 0. 直接答案（TL;DR）

1. **当前已发布版本是 2.5.1**：官方 `OpenBanking-Brasil/all-services-repo`，commit `b3fcfc0`（2026-06-24），changelog 页面最后更新 2026-07-10。上一版是 2.5.0（changelog 最后更新 2026-05-05；spec 的 commit 到 2026-06-09），再之前是 2.4.2。旧的 `OpenBanking-Brasil/openapi` GitHub Pages 发布停留在 `2.5.0-beta.2`，不要用它判断当前版本。[commit 历史](https://github.com/OpenBanking-Brasil/all-services-repo/commits/main/api_accounts_-_open_finance_brasil) · [2.5.1 spec](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) · [2.5.1 changelog](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1969684481)

2. **端点**（spec 中 server base 为 `https://api.banco.com.br/open-banking/accounts/v2`；每个参与机构发布自己的 base URL）：
   - `GET /accounts/v2/accounts/{accountId}/transactions`
   - `GET /accounts/v2/accounts/{accountId}/transactions-current`
   两者返回同一个 `ResponseAccountTransactions` schema。[2.5.1 spec paths](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml)

3. **Pix 只能用 `type = "PIX"` 识别**。`EnumTransactionTypes` 共 20 个值，`PIX` 是其中之一；方向由 `creditDebitType ∈ {CREDITO, DEBITO}` 表示。Accounts API **没有 `endToEndId` 字段**，从 `1.0.0-rc6.5` 到 `2.5.1` 的所有已发布版本都没有。唯一的事务标识是 `transactionId`，它由**账户持有机构自定义**，不是 Pix end-to-end id。[2.5.1 `AccountTransactionsData`](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) · [数据字典](https://openbanking-brasil.github.io/openapi/dictionary/accountsGetAccountsAccountIdTransactionsCurrent_v2.5.0.csv)

4. **对手方**：`partieCnpjCpf` 自 2023-05-02（IN BCB nº 371）起对支付类交易条件性必填；Orientações 表格对 Pix 的 credit 和 debit 都标 “S”（必填），但有批量交易的例外。`partiePersonType`、`partieCompeCode`、`partieBranchCode`、`partieNumber`、`partieCheckDigit` 在 schema 层都是 optional；`partieCompeCode` 有“机构拥有 COMPE 码时必填”的业务规则。`codeISPB` 在 schema 层 optional，但“存在对手方信息时”必填（2.5.0 起）。**没有对手方姓名字段，也没有 Pix key 字段**。[Orientações](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252) · [2.5.1 `partieCnpjCpf` / `codeISPB` 描述](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml)

5. **分页**是 page-based：`page`（从 1 开始，默认 1）、`page-size`（默认 25，最大 1000）、可选 `pagination-key`（最大 2048 字符，用于避免分页调用计入运营限额）。响应包含 `data[]`、`links {self, first?, prev?, next?}`、`meta {requestDateTime}`；2.5.x 的 transactions 响应没有总记录数。[2.5.1 参数](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) · [Limites operacionais](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/17924220)

6. **历史窗口**：`/transactions` 最多 **过去 12 个月 + 未来 12 个月**；`/transactions-current` 最多 **过去 7 天（含 D-6）+ 未来 12 个月**。如果省略 `fromBookingDate`/`toBookingDate`，spec 规定按“当天”处理。“12 个月”指 civil year（平年 365 天、闰年 366 天）。监管最低要求是最近 12 个月。[2.5.1 端点描述](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) · [Orientações](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252) · [RC1 art. 9 §5 II](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf)

7. **限流/运营限额**：transmitter 可以按 endpoint/origin 实施 TPM 限额（高频：活跃同意数 ≤ 1M 时 2,500 TPM；1–2M 时 5,000；2–3M 时 8,000；3–6M 时 10,000；超过 6M 每增加 2M 加 2,000；中高频 2,000；中频 1,500；低频 1,000），全局最低 300 TPS；还可选实施月度运营限额（按频率等级最低 8 / 30 / 120 / 240 次/月；Accounts 的 balances 和 limits 为 420）。超流量 → HTTP `429`；超运营限额 → HTTP `423`；TPS 过载 → HTTP `529`。transactions 端点具体属于哪个频率等级由 Portal do Open Finance 发布；匿名访问未能取得（见 §12）。[IN BCB 615/2025](https://www.bcb.gov.br/content/estabilidadefinanceira/especialnor/IN615.pdf) · [Limites de tráfego](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/17989722)

8. **同意**：两个 transactions 端点的功能权限都是 **`ACCOUNTS_TRANSACTIONS_READ`**；“Contas / Extratos”分组还列出 `ACCOUNTS_READ` 和 `RESOURCES_READ`。token scopes 是 `openid`、`consent:consentId`、`accounts`。旧的 12 个月上限已被 Resolução Conjunta nº 7/2023（2023-10-26）移除：现行规则是“prazo de validade compatível com as finalidades”，OF 产品要求明确说机构可以给超过 12 个月、甚至 indeterminate 的期限。Consents API 3.4.0 的错误目录仍以“superior a 1 ano quando não for prazo indeterminado”为例，说明 transmitter 仍可能把确定期限限制在 1 年；不要假设 12 个月是普适的。续期是 `POST /consents/{consentId}/extends`，只适用于 `AUTHORISED` 且简单审批的同意，且只能改到期时间和目的。[2.5.1 permissions 文本](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) · [Consents 3.4.0](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_consents_-_open_finance_brasil/3.4.0.yaml) · [RC1 v10](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf) · [Consent PRD 3.4.0](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/2122743837)

9. **Booked vs pending**：`completedAuthorisedPaymentType` 的值为 `TRANSACAO_EFETIVADA`（已入账；`transactionId` 不可变）、`LANCAMENTO_FUTURO`（未来入账；id 可变；日期是预计生效日）、`TRANSACAO_PROCESSANDO`（处理中；id 可变）。两个端点都可能返回三种状态；端点的区别是时间窗口，不是“booked vs pending”开关。[2.5.1 枚举描述](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) · [PRD Accounts 2.5.0](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1738965008)

10. **对 pixhist 的阻断性发现**：Accounts API **不暴露** Pix `endToEndId`；`docs/CONTRACT.md` 却把 `e2e_id` 定为每条 Pix entry 的身份，并说 Open Finance ingest 的 body 是 Accounts API transactions 响应。这个组合无法只靠 Accounts API 满足。这是 contract 级决策，不是 adapter 细节；详见 §13.1。

## 1. 版本与发布状态

### 1.1 “当前版本”的含义

当前官方 Open Finance Brasil spec 发布在 `all-services-repo` 仓库；旧的 `OpenBanking-Brasil/openapi` GitHub Pages 发布停留在 `2.5.0-beta.2`。Accounts 目录目前只有两个 spec YAML：`2.5.0.yaml` 和 `2.5.1.yaml`（另有 `index.html`）。[目录](https://github.com/OpenBanking-Brasil/all-services-repo/tree/main/api_accounts_-_open_finance_brasil) · [发布 UI](https://openbanking-brasil.github.io/all-services-repo/api_accounts_-_open_finance_brasil?urls.primaryName=2.5.1)

- **2.5.1**：commit `b3fcfc0`，message “Update Swagger documentation for version 2.5.1”，2026-06-24；changelog 页面最后更新 2026-07-10。[commit](https://github.com/OpenBanking-Brasil/all-services-repo/commit/b3fcfc0) · [changelog](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1969684481)
- **2.5.0**：spec 文件在 2026-02-12、2026-04-16、2026-04-17、2026-05-05、2026-06-09 都有 commit；2.5.0–2.4.2 changelog 页面最后更新 2026-05-05；2026-06-09 的 `5b5ba96` 也改到 2.5.0。[commits](https://github.com/OpenBanking-Brasil/all-services-repo/commits/main/api_accounts_-_open_finance_brasil) · [2.5.0 changelog](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096179)
- **2.4.2**：上一稳定版；“Informações Gerais”页面更新于 2025-05-30。[页面](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/979566625)

仓库没有显式的“这是生产版本”标记。因此“2.5.1 是当前生产版本”是基于以下事实的**推断**：(a) 它是官方组织下最新发布的 spec；(b) 有对应 changelog；(c) 截至 2026-12-07 没有更新的生产 spec。见 §12。

### 1.2 2.5.1 与 transactions 相关的改动

2.5.1 changelog 只列了 `GET /accounts/{accountId}/reserved-balances` 的描述变更，没有改 transactions 端点。[2.5.1 changelog](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1969684481) 我对比了 2.5.0 和 2.5.1 的 YAML：`AccountTransactionsData`、`AccountTransactionsDataAmount`、`ResponseAccountTransactions`、`TransactionsLinks`、`MetaOnlyRequestDateTime`、`EnumTransactionTypes` 以及两个 transaction path 对象**完全一致**。因此下文所有 transaction schema 结论对 2.5.0 和 2.5.1 都成立。

2.5.0 changelog 的 transaction 相关改动：[2.5.0 changelog](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096179)

- 两个 transactions 端点新增 `codeISPB`；
- 新增 `typeAdditionalInfo`；
- 新增枚举值 `APLICACAO_FINANCEIRA`、`TRANSFERENCIA_SALDO_RESERVADO`；
- `partieCnpjCpf` 的 pattern 改为支持字母数字 CNPJ（`^([0-9]{11}|[0-9A-Z]{12}[0-9]{2})$`）；
- 新增 `partieCompeCode` 的“机构拥有该码时必填”限制；
- `transactionDateTime` 描述改为：未来 entries 用预计生效日期，时间可全零；生效后用实际生效时间；
- `transactions-current` 的日期过滤改为“过去 7 天 + 未来 12 个月”，并按 `transactionDateTime` 过滤；
- 新增“最新在前”的排序要求；
- 新增 `x-v` 响应头。

## 2. 端点、协议与认证

### 2.1 精确路径

以 spec 的 server URL `https://api.banco.com.br/open-banking/accounts/v2` 为 base：

| 操作 | 完整路径 | 来源 |
|---|---|---|
| 查询 transactions（最多过去 12 个月） | `GET /accounts/v2/accounts/{accountId}/transactions` | [2.5.1 spec](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| 查询 current/recent transactions（最多过去 7 天） | `GET /accounts/v2/accounts/{accountId}/transactions-current` | [2.5.1 spec](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |

OpenAPI 文档内的 path 是 `/accounts/{accountId}/transactions` 和 `/accounts/{accountId}/transactions-current`；`/accounts/v2` 来自 server URL。每个参与机构发布自己的实际 base URL；spec 里的示例不是所有机构的生产地址。[2.5.1 servers](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml)

`accountId` 是不透明字符串，pattern `^[a-zA-Z0-9][a-zA-Z0-9\-]{0,99}$`，最大 100 字符。[2.5.1 `accountId`](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) 它是在某个 consent 下取得的账户标识，不要当作全局银行账户 id。

### 2.2 必需 header 与 security

两个操作都声明：

```yaml
security:
  - OpenId: [openid]
    OAuth2Security: [consent:consentId, accounts]
```

[2.5.1 security](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml)。`Authorization` header 必填（最大 2048 字符）。`x-fapi-interaction-id` 必填且必须在响应中回显；如果缺失或非法，transmitter 必须生成一个并在 HTTP 400 响应中返回。`x-fapi-auth-date`、`x-fapi-customer-ip-address`、`x-customer-user-agent` 可选。这些是 FAPI/Open Finance 约定，不是 pixhist 的约定。

200 响应头：

- `x-fapi-interaction-id`：必填、回显；
- `x-v`：必填，“Cabeçalho que indica a versão implementada da API pela instituição. Deve ser preenchido de forma completa, por exemplo: x-v: 1.0.2”（2.5.0 新增）。[2.5.1 `X-V`](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml)

### 2.3 状态码

操作声明了 `200`、`400`、`401`、`403`、`404`、`405`、`406`、`422`、`423`、`429`、`500`、`504`、`529`、`default`。[2.5.1 responses](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) 对 adapter 有意义的：

- `422`：查询参数在语义上不合法；Orientações 明确把 422 用于 `/transactions` 和 `/transactions-current` 的业务规则违规。[Orientações “QUANTO AO ERRO 422”](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252)
- `423`：超过月度运营限额。[Limites operacionais](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/17924220)
- `429`：超过流量/TPM 限额。[IN BCB 615/2025 §5.1.1](https://www.bcb.gov.br/content/estabilidadefinanceira/especialnor/IN615.pdf)
- `529`：站点过载/全局 TPS 限额。[IN BCB 615/2025 §5.1.2](https://www.bcb.gov.br/content/estabilidadefinanceira/especialnor/IN615.pdf)

## 3. Transactions 响应 schema（2.5.1）

### 3.1 外层结构

`ResponseAccountTransactions` 必须包含 `data`、`links`、`meta`。[2.5.1 schema](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml)

| 字段 | JSON 类型 | 必填 | 说明 | 来源 |
|---|---|---|---|---|
| `data` | array | 是 | `minItems: 0`；元素为 `AccountTransactionsData`。描述：“Lista dos lançamentos referentes às transações realizadas e de lançamentos futuros para as contas de: depósito à vista, poupança e de pagamento pré-paga”。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| `links` | object（`TransactionsLinks`） | 是 | `self` 必填；`first`、`prev`、`next` 为 URL 字符串（2.5.x 最大 4048），有条件的必填规则。`TransactionsLinks` **没有** `last` 成员。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| `meta` | object（`MetaOnlyRequestDateTime`） | 是 | 只有 `requestDateTime`（string, date-time, 最大 20），必填。2.5.x transactions 响应没有 `totalRecords` / `totalPages`。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |

`links` 的条件规则：

- `self`：必填；“URI completo que gerou a resposta atual.”
- `first`：“Obrigatório quando não for a primeira página da resposta”.
- `prev`：“Obrigatório quando não for a primeira página da resposta”.
- `next`：“Obrigatório quando não for a última página da resposta”.

[2.5.1 `TransactionsLinks`](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml)。这些是业务层“适用时必填”，OpenAPI 没有用 `required` 表达。

### 3.2 Transaction item：全部字段

`AccountTransactionsData` 共 15 个字段：7 个必填，8 个 optional/conditional。“Optional”表示 key 可以省略；一旦出现，不允许 `null`（数据字典对所有字段标 `Nulidade: Não permitido`）。[2.5.1 schema](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) · [数据字典](https://openbanking-brasil.github.io/openapi/dictionary/accountsGetAccountsAccountIdTransactionsCurrent_v2.5.0.csv)

| # | 字段 | JSON 类型 | 必填 | 约束 | 含义/注意 | 来源 |
|---|---|---|---|---|---|---|
| 1 | `transactionId` | string | **是** | minLength 1，maxLength 100，pattern `^[a-zA-Z0-9][a-zA-Z0-9-]{0,99}$` | 机构提供的事务标识；不是 Pix e2e。原文见 §4.3。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| 2 | `completedAuthorisedPaymentType` | string enum | **是** | `TRANSACAO_EFETIVADA`、`LANCAMENTO_FUTURO`、`TRANSACAO_PROCESSANDO` | booked/future/processing 指示；见 §10。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| 3 | `creditDebitType` | string enum | **是** | `CREDITO`、`DEBITO` | 相对账户的方向。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| 4 | `transactionName` | string | **是** | maxLength 200，pattern `[\w\W\s]*`（任意） | 机构数字渠道展示的流水描述；多行需拼接。不是结构化的对手方姓名。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| 5 | `type` | string enum | **是** | 20 个值；见 §3.3 | 交易分类；`PIX` 是 Pix 标记。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| 6 | `typeAdditionalInfo` | string | conditional | maxLength 144，pattern `[\w\W\s]*`；`type = OUTROS` 时必填 | 补充类型信息（2.5.0+）；`PIX` 不使用。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| 7 | `transactionAmount` | object | **是** | 必填 `amount`、`currency` | 金额对象；见 §3.2.1。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| 8 | `transactionDateTime` | string | **是** | maxLength 24，pattern `(^(\d{4})-(1[0-2]|0?[1-9])-(3[01]|[12][0-9]|0?[1-9])T(?:[01]\d|2[0123]):(?:[012345]\d):(?:[012345]\d)\.(?:[0-9]){3}Z$)` | 数字渠道展示的原始交易日期/时间；UTC，恰好 3 位毫秒，`Z`。未来 entries 用预计生效日期，时间可为 `00:00:00.000`；生效后用实际生效时间。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| 9 | `partieCnpjCpf` | string | conditional | maxLength 14；pattern `^([0-9]{11}|[0-9A-Z]{12}[0-9]{2})$` | 对手方 CPF（11 位）或 CNPJ（14 字符；2.5.0 起允许字母数字 CNPJ），无格式。条件性必填；见 §5。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| 10 | `partiePersonType` | string enum | optional | `PESSOA_NATURAL`、`PESSOA_JURIDICA` | 对手方 person type；若发送，必须与 `partieCnpjCpf` 的 CPF/CNPJ 一致。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| 11 | `partieCompeCode` | string | optional | maxLength 3，pattern `^\d{3}$` | 对手方机构的 COMPE/STR 码。2.5.0+ 业务规则：机构拥有该码时必填。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| 12 | `partieBranchCode` | string | optional | maxLength 4，pattern `^\d{4}$` | 对手方分支/agency。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| 13 | `partieNumber` | string | optional | maxLength 20，pattern `^\d{8,20}$` | 对手方账号。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| 14 | `partieCheckDigit` | string | optional | maxLength 1，pattern `[\w\W\s]*` | 对手方账号校验位。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| 15 | `codeISPB` | string | optional | pattern `^[0-9A-Z]{8}$` | 对手方机构的 ISPB。业务规则：存在对手方信息时必填；方向规则见 §5.3；2.5.0 新增。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |

不存在 `partieName`、`partieKey`、`endToEndId`、`txid`、`pixKey`、`refundOf`、`direction` 这些字段。唯一的“direction”是 `creditDebitType`。

#### 3.2.1 `transactionAmount`

| 字段 | JSON 类型 | 必填 | 约束 | 来源 |
|---|---|---|---|---|
| `amount` | string | **是** | maxLength 20，minLength 4，pattern `^\d{1,15}\.\d{2,4}$` | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| `currency` | string | **是** | maxLength 3，pattern `^[A-Z]{3}$`（ISO-4217） | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |

`transactionAmount` 描述：“Valor da transação. Expresso em valor monetário com no mínimo 2 casas e no máximo 4 casas decimais.” 金额是 **JSON string**，不是 number；可以有 3 或 4 位小数。[2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) spec/字典示例：`"1000.0400"`、`"BRL"`。

### 3.3 枚举

`EnumTransactionTypes`（2.5.1；20 个值）：[2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml)

```
TED
DOC
PIX
TRANSFERENCIA_MESMA_INSTITUICAO
BOLETO
CONVENIO_ARRECADACAO
PACOTE_TARIFA_SERVICOS
TARIFA_SERVICOS_AVULSOS
FOLHA_PAGAMENTO
DEPOSITO
SAQUE
CARTAO
ENCARGOS_JUROS_CHEQUE_ESPECIAL
RENDIMENTO_APLIC_FINANCEIRA
PORTABILIDADE_SALARIO
APLICACAO_FINANCEIRA
RESGATE_APLIC_FINANCEIRA
OPERACAO_CREDITO
TRANSFERENCIA_SALDO_RESERVADO
OUTROS
```

2.4.2 是 18 个值（没有 `APLICACAO_FINANCEIRA`、没有 `TRANSFERENCIA_SALDO_RESERVADO`）。[2.4.2](https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/swagger-apis/accounts/2.4.2.yml) `PIX` 在所有检查过的版本中都存在。

`EnumCompletedAuthorisedPaymentIndicator`：

- `TRANSACAO_EFETIVADA`
- `LANCAMENTO_FUTURO`
- `TRANSACAO_PROCESSANDO`

`EnumCreditDebitIndicator`：

- `CREDITO`
- `DEBITO`

`EnumPartiePersonType`：

- `PESSOA_NATURAL`
- `PESSOA_JURIDICA`

[2.5.1 enums](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml)。

### 3.4 Optionality/nullability 约定

使用 OpenAPI 3.0；transaction schema 没有 `nullable: true`。Optional 字段不适用时直接省略。数据字典把所有出现的字段标为“Nulidade: Não permitido”，即 key 出现时不能是 JSON `null`。[数据字典](https://openbanking-brasil.github.io/openapi/dictionary/accountsGetAccountsAccountIdTransactionsCurrent_v2.5.0.csv) 对 pixhist 来说：把缺失 key 当作“未提供”，不要赋予 null 语义。

## 4. Pix 如何识别；endToEndId 问题

### 4.1 `type = PIX` 是唯一可靠的 Pix 标记

transactions 响应中唯一结构化的 Pix 标记是 `type: "PIX"`。[2.5.1 `EnumTransactionTypes`](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) `creditDebitType` 表示账户收到（`CREDITO`）还是支出（`DEBITO`）。`transactionName` 是自由文本（最多 200 字符），不能当作可靠的类型标记解析。`TRANSFERENCIA_MESMA_INSTITUICAO` 是另一个枚举值，不要假设它是 Pix。

### 4.2 Accounts API 没有 `endToEndId` 字段

我检查了官方仓库中所有已发布的 Accounts spec：

- `OpenBanking-Brasil/openapi` 的 `swagger-apis/accounts/*.yml`，从 `1.0.0-rc6.5` 到 `2.4.2`，共 26 个 YAML；
- 官方发布/`all-services-repo` 中的 `2.5.0-beta.2`、`2.5.0`、`2.5.1`。

对 `endToEndId`、`end_to_end`、`e2e` 做大小写不敏感搜索，在所有这些文件中都是 **0 命中**。[openapi accounts 目录](https://github.com/OpenBanking-Brasil/openapi/tree/main/swagger-apis/accounts) · [all-services-repo accounts 目录](https://github.com/OpenBanking-Brasil/all-services-repo/tree/main/api_accounts_-_open_finance_brasil) 2.5.0 数据字典（最新可取得的字典；我尝试的 2.5.1 字典 URL 返回 404）也没有这个字段。[数据字典](https://openbanking-brasil.github.io/openapi/dictionary/accountsGetAccountsAccountIdTransactionsCurrent_v2.5.0.csv)

**结论：没有任何版本暴露 Pix endToEndId，因此不存在“从哪个版本开始”的答案。该字段在 Accounts API 中不存在。**

### 4.3 唯一的事务标识是 `transactionId`，它不是 e2e

2.5.1 中 `transactionId` 的描述原文：[2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml)

> Código ou identificador único prestado pela instituição que mantém a conta para representar a transação individual. 
> O ideal é que o `transactionId` seja imutável. 
> No entanto, o `transactionId` deve obedecer, no mínimo, as regras de imutabilidade propostas conforme tabela “Data de imutabilidade por tipo de transação” presente nas orientações desta API.

关键后果：

- 它是**“prestado pela instituição”**（账户持有机构提供），不是 Pix 安排提供的。
- 它的 pattern 只有 `^[a-zA-Z0-9][a-zA-Z0-9-]{0,99}$`；Pix e2e 的格式（`E` + ISPB + 时间戳 + 11 字符，32 字符）既不要求也不校验。
- Orientações 的表格要求 `PIX` 的 `transactionId` 从 D0 起唯一、稳定、不可变；但“稳定且不可变”不等于“等于 Pix endToEndId”。spec 从未说两者相同。[2.5.1 info description](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) · [Orientações](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252)
- transmitter *可能* 选择把 e2e 放进 `transactionId`；那是私有约定，不是 Open Finance 保证。我没有找到任何 spec 文本授权或要求这种映射。不要依赖它。

Pix payment initiation API（另一个 API）确实使用 `endToEndId`。[Payments API 5.0.0](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_payment_initiation_-_open_finance_brasil/5.0.0.yaml) 但这不是 Accounts 数据共享 API。Accounts API 也不暴露 `txid` 或 Pix key。

### 4.4 对“Pix identity”的含义

仅从 Accounts API 看，最接近的标识是：

- `transactionId`：机构内标识，不能保证全局唯一，不能保证等于 e2e，且 pending/future 行可能复用（见 §10）；
- `partieCnpjCpf`：对手方文档，不是事务 id；
- `transactionDateTime` + amount + account：模糊组合，不是稳定 id。

这些都不是 Pix endToEndId。这是对 pixhist 最关键的发现（见 §13）。

## 5. 对手方字段与必填规则

### 5.1 字段清单

| 字段 | JSON 类型 | schema 层必填 | 业务规则 | 来源 |
|---|---|---|---|---|
| `partieCnpjCpf` | string | conditional（字典标 “Condicional”） | 自 2023-05-02（IN BCB nº 371）起对支付类交易必填；Pix 的 credit/debit 在 Orientações 表中都是 “S”；批量交易可能没有单一对手方；见例外。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) · [Orientações](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252) |
| `partiePersonType` | string enum | optional | 若发送，必须与 `partieCnpjCpf` 的 CPF/CNPJ 一致。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| `partieCompeCode` | string | optional | 2.5.0+：“É de preenchimento obrigatório quando a instituição possuir o número-código.” | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| `partieBranchCode` | string | optional | spec 没有额外业务规则。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| `partieNumber` | string | optional | spec 没有额外业务规则。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| `partieCheckDigit` | string | optional | spec 没有额外业务规则。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| `codeISPB` | string | optional | 2.5.0+：“É de preenchimento obrigatório quando existir informação de contraparte.” 方向规则见下。 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |

**没有**对手方姓名字段，没有 Pix key 字段，也没有 `partiePersonType` 之外的“对手方类型”。对手方账号字段（`partieBranchCode`、`partieNumber`、`partieCheckDigit`）都是 optional，即使 `partieCnpjCpf` 存在也可能缺失。

### 5.2 `partieCnpjCpf` 何时必填

2.5.1 描述原文：[2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml)

> Identificação da pessoa envolvida na transação: pagador ou recebedor (Preencher com o CPF ou CNPJ, sem formatação). Com a IN BCB nº 371, a partir de 02/05/23, o envio das informações de identificação de contraparte tornou-se obrigatória para transações de pagamento. Para maiores detalhes, favor consultar a página `Orientações - Contas`.
>
> [Restrição] Quando o "type“ for preenchido com valor FOLHA_PAGAMENTO e a transmissora for a responsável pelo pagamento de salário (banco-folha), o partieCnpjCpf informado deve ser do empregador relacionado.

Orientações 表格对 `PIX` 的规则：[Orientações](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252)

- `creditDebitType = CREDITO` 时，付款方信息：**S**（必填）；
- `creditDebitType = DEBITO` 时，收款方信息：**S**（必填）；
- 观察：“No caso de transações em lote, as informações únicas de contraparte não são identificadas para o cliente.”

同一页还列了对手方必填的例外，包括 “Crédito em conta por motivo de rejeição de Pix”（因 Pix 被拒而产生的入账），这类入账可以合法地没有对手方信息。[Orientações](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252) 因此，Pix 退款入账不能假设一定有 `partieCnpjCpf`。

### 5.3 `codeISPB` 的方向语义

2.5.1 描述原文：[2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml)

> Código único atribuído pelo Banco Central do Brasil a cada instituição participante do Sistema de Pagamentos. 
>
> Este campo identifica o ISPB da instituição contraparte da transação e deve ser preenchido de acordo com o atributo que indica o sentido financeiro da transação, de acordo com o campo `creditDebitType`:
>  - Para transações de `CREDITO` (entrada de recursos na conta): informar o ISPB da instituição de origem dos recursos.
>  - Para transações de `DEBITO` (saída de recursos na conta): informar o ISPB da instituição de destino dos recursos. [RESTRIÇÃO] É de preenchimento   obrigatório quando existir informação de contraparte.

因此：

- `CREDITO`（入账）→ `codeISPB` = **付款方**机构（origin）；
- `DEBITO`（出账）→ `codeISPB` = **收款方**机构（destination）。

Orientações 补充：`codeISPB` 限制适用于 2.5.0 go-live 之后发生的交易，不要求回溯处理历史；新的 `partieCompeCode` 限制同理。[Orientações](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252) 所以历史行即使 transmitter 支持 2.5.0+，也可能没有 `codeISPB`。

### 5.4 字母数字 CNPJ

2.5.0 起，`partieCnpjCpf` 接受 `^([0-9]{11}|[0-9A-Z]{12}[0-9]{2})$`：11 位 CPF，或 14 字符 CNPJ（前 12 位可为 `0-9A-Z`，后 2 位为数字）。[2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) · [2.5.0 changelog](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096179) 这与 pixhist contract 已经预期的字母数字 CNPJ 制度一致。2.4.2 只接受 `^\d{11}$|^\d{14}$`。[2.4.2](https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/swagger-apis/accounts/2.4.2.yml)

## 6. 分页

### 6.1 查询参数

| 参数 | 位置 | 类型 | 默认 | 限制 | 来源 |
|---|---|---|---|---|---|
| `page` | query | integer (int32) | 1 | min 1，max 2147483647；第一页为 1 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| `page-size` | query | integer (int32) | 25 | min 1，max 1000 | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| `pagination-key` | query | string | — | maxLength 2048，pattern `[\w\W\s]*`；“Identificador de rechamada, utilizado para evitar a contagem de chamadas ao endpoint durante a paginação.” | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |

线上参数名是带连字符的 `page-size`，不要发 `pageSize`。

### 6.2 响应 links 与 meta

见 §3.1。`links` 使用 `self`、`first`、`prev`、`next`；`TransactionsLinks` 没有 `last` 成员；`meta` 没有 `totalRecords` / `totalPages`。2.5.x 的 `MetaOnlyRequestDateTime` 只有 `requestDateTime`，尽管旧的通用 `Meta` schema 仍为错误响应保留 `totalRecords`/`totalPages`。[2.5.1 `MetaOnlyRequestDateTime`](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml)

### 6.3 分页与运营限额

Orientações/IN BCB 615 的运营限额规则说，分页的额外请求不能计入限额，机制是 `pagination-key` 查询参数：

- transmitter 创建标识，并通过响应中的 HATEOAS 发送；
- receiver 最多使用 **60 分钟**；
- 非法/过期 key 必须让 transmitter 生成新 key 并成功返回结果；这次调用计入限额；
- 该机制适用于所有当前带分页的端点。[Limites operacionais](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/17924220) · [IN BCB 615/2025 §5.2](https://www.bcb.gov.br/content/estabilidadefinanceira/especialnor/IN615.pdf)

OpenAPI 只定义了 query 参数，没有定义专门的响应字段；HATEOAS 中 key 的具体位置未在 spec 中写明，见 §12。

### 6.4 排序

2.5.0+ 要求最新在前：“A lista deve ser ordenada da transação mais recente para a mais antiga.” [2.5.1 `/transactions`](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) spec 没有定义稳定的 secondary sort key，不要假设。

## 7. 历史能回溯多久

### 7.1 端点窗口

| 端点 | 最大过去窗口 | 最大未来窗口 | 来源 |
|---|---|---|---|
| `/transactions` | **12 个月** | **12 个月** | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |
| `/transactions-current` | **7 天**（含 D-6） | **12 个月** | [2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) |

端点描述原文：

- `/transactions`：“É permitida uma consulta máxima que se estenda em 12 meses no passado mais 12 meses no futuro. A lista deve ser ordenada da transação mais recente para a mais antiga.”
- `/transactions-current`：“É permitida uma consulta máxima que se estenda em 7 dias no passado mais 12 meses no futuro. A lista deve ser ordenada da transação mais recente para a mais antiga.”

[2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml)。未来窗口存在，是因为两个端点都可能返回 `LANCAMENTO_FUTURO`（未来/计划 entries），不是历史可以向前取。

### 7.2 日期过滤与默认值

`/transactions`：

- `fromBookingDate`：“Data inicial de filtragem. [Restrição] Deve obrigatoriamente ser enviado caso o campo toBookingDate seja informado. Caso não seja informado, deve ser assumido o dia atual.”
- `toBookingDate`：“Data final de filtragem. [Restrição] Deve obrigatoriamente ser enviado caso o campo fromBookingDate seja informado. Caso não seja informado, deve ser assumido o dia atual.”

`/transactions-current`：

- `fromBookingDate`：“Data inicial de filtragem. O período máximo utilizado no filtro é de 7 dias no passado, inclusive (D-6), e 12 meses no futuro. A filtragem deve ser feita utilizando o campo `transactionDateTime`. [Restrição] Deve obrigatoriamente ser enviado caso o campo toBookingDate seja informado. Caso não seja informado, deve ser assumido o dia atual.”
- `toBookingDate`：同上，7 天/12 个月，按 `transactionDateTime` 过滤。

[2.5.1 parameters](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml)。

**关键**：如果你期望完整历史，不要在调用时省略 `fromBookingDate`/`toBookingDate`。spec 说省略时按“当天”，所以未过滤调用返回的是当天窗口，不是 12 个月。这很容易造成“历史为空”的 bug。

### 7.3 “12 个月”是 civil year

Orientações：“Quando a especificação se refere a 12 meses, ela está se referindo ao ano Civil que em anos comuns tem o total de 365 dias e em anos bissextos 366 dias.” [Orientações](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252) 不要把 12 个月简单实现成固定 365 天。

### 7.4 监管最低要求与销户

RC1 art. 9 §5 II 要求共享“no mínimo, os dados e o histórico de transações realizadas nos últimos doze meses”。[RC1 v10](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf) Orientações 补充：

- “Em caso de encerramento de conta, se o cliente ainda tiver acesso ao canal eletrônico e houver transações nos últimos 12 meses, os dados devem continuar sendo compartilhados.”
- 销户超过 12 个月的账户，在 Resources API 中为 `UNAVAILABLE`（不返回数据）。
- 没有数字渠道集成的账户（例如工资账户）不在 Accounts API 范围内。[Orientações](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252) · [PRD Accounts 2.5.0](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1738965008)

**因此：** API 不提供完整生命周期历史，最多最近 12 个月；监管只保证最近 12 个月。更早历史必须来自 receipts/其他数据源，或持续同步积累。

## 8. 限流与运营限额

### 8.1 流量限额（TPM）

IN BCB 615/2025（Manual de APIs do Open Finance v7.0，2025-05-06）§5.1.1 定义了 transmitter 实施流量限额时的 per-endpoint、per-origin TPM 下限。对认证 API，origin 是请求机构的 `organizationId`，不是 IP。

| 端点频率等级 | TPM 下限 | 来源 |
|---|---|---|
| 高频，0 < active consents ≤ 1,000,000 | 2,500 | [IN BCB 615/2025](https://www.bcb.gov.br/content/estabilidadefinanceira/especialnor/IN615.pdf) |
| 高频，1,000,000 < QCA ≤ 2,000,000 | 5,000 | 同上 |
| 高频，2,000,000 < QCA ≤ 3,000,000 | 8,000 | 同上 |
| 高频，3,000,000 < QCA ≤ 6,000,000 | 10,000 | 同上 |
| 高频，QCA > 6,000,000 | 每增加 2,000,000 加 2,000（例如 6–8M → 12,000） | 同上 |
| 中高频 | 2,000 | 同上 |
| 中频 | 1,500 | 同上 |
| 低频 | 1,000 | 同上 |

计数器按完整分钟统计（00.000–59.999），每分钟清零。超过限额的请求不计入响应时间统计。错误是 HTTP `429`。[IN BCB 615/2025 §5.1.1](https://www.bcb.gov.br/content/estabilidadefinanceira/especialnor/IN615.pdf) · [Limites de tráfego](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/17989722)

### 8.2 全局 TPS

基础设施必须至少支持 **300 个并发请求/秒**（TPS），不含内部调用；达到 300 TPS 后必须增加 150 TPS，以此类推。达到 TPS 限额时返回 HTTP `529`。[IN BCB 615/2025 §5.1.2](https://www.bcb.gov.br/content/estabilidadefinanceira/especialnor/IN615.pdf) · [Limites de tráfego](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/17989722)

### 8.3 月度运营限额

transmitter 可以选择实施 per-endpoint、per-client（CPF/CNPJ）的月度访问限额，也按 resource/product 和消费机构计算。若实施，最低值为：

| 频率等级 | 最低调用次数/月 | 来源 |
|---|---|---|
| 低频 | 8 | [IN BCB 615/2025 §5.2](https://www.bcb.gov.br/content/estabilidadefinanceira/especialnor/IN615.pdf) |
| 中频 | 30 | 同上 |
| 中高频 | 120 | 同上 |
| 高频 | 240 | 同上 |
| Accounts “Saldos da conta” 和 “Limites da conta” | 420 | 同上 |

只有 HTTP 2XX 响应计入；带有效 `pagination-key` 的额外分页请求不计入。超过运营限额 → HTTP `423`。所有受运营限额约束的认证调用必须带 `x-fapi-interaction-id`，并在响应中回显。[Limites operacionais](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/17924220) · [IN BCB 615/2025 §5.2](https://www.bcb.gov.br/content/estabilidadefinanceira/especialnor/IN615.pdf)

### 8.4 transactions 端点属于哪个等级？

IN BCB 615/2025 说每个端点的频率等级登记在 **Portal do Open Finance**，流量/运营/性能要求基于该等级。[IN BCB 615/2025 §4](https://www.bcb.gov.br/content/estabilidadefinanceira/especialnor/IN615.pdf) 我读到的 spec 和 wiki 页面没有说明 `/accounts/{accountId}/transactions` 或 `/transactions-current` 属于哪一级。公开 Open Finance 站点在本次研究中匿名访问返回 HTTP 403，我没有找到匿名页面暴露该等级，因此无法确认它是高频、中高频、中频还是低频。见 §12。规划时按保守等级：下限从低频 8 次/月、1,000 TPM，到中频 30/1,500，中高频 120/2,000，高频 240/2,500；不要按最宽松的等级做预算。

## 9. 同意权限、最长期限与续期

### 9.1 transactions 所需权限

Accounts API 的 `info.description` 按 path 列出：[2.5.1 permissions 文本](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml)

```
### `/accounts/{accountId}/transactions`
  - permissions:
    - GET: **ACCOUNTS_TRANSACTIONS_READ**
### `/accounts/{accountId}/transactions-current`
  - permissions:
    - GET: **ACCOUNTS_TRANSACTIONS_READ**
```

Consents API 的“最小分组”矩阵对 “Contas / Extratos” 列出三个 permission：[Consents 3.4.0](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_consents_-_open_finance_brasil/3.4.0.yaml)

- `ACCOUNTS_READ`（列出账户；发现 `accountId` 所需）；
- `ACCOUNTS_TRANSACTIONS_READ`（读 `/transactions` 和 `/transactions-current`）；
- `RESOURCES_READ`（Resources API；资源/账户发现所需）。

端点级功能权限是 `ACCOUNTS_TRANSACTIONS_READ`。实际上，只有 `ACCOUNTS_TRANSACTIONS_READ` 而没有 `ACCOUNTS_READ` 的 consent 无法通过 `/accounts` 发现 accountId；分组表把三者视为 “Extratos” 包。操作声明的 OAuth2 token scopes 是 `openid`、`consent:consentId`、`accounts`。[2.5.1 security](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) scope 和 permission 是不同层。

### 9.2 同意最长期限：2023 年改过规则

这是很多二手资料最容易出错的地方。

**Resolução Conjunta nº 7/2023 之前**，RC1 art. 10 §1 III 的原文是：consent 必须“prazo de validade compatível com as finalidades de que trata o inciso II, **limitado a doze meses**”。这个旧表述仍可在合并版 v8 PDF 中、紧挨着修订文本看到。[RC1 v8](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v8_P.pdf)

**Resolução Conjunta nº 7, de 26/10/2023** 将其改为：

> III - ter prazo de validade compatível com as finalidades de que trata o inciso II;
> (Redação dada pela Resolução Conjunta nº 7, de 26/10/2023.)

[RC1 v10, art. 10 §1 III](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf)。固定的 12 个月上限从法规中移除。

Open Finance 的 Consent API v3.4.0 产品要求明确说：

- “Resolução Conjunta nº 7/2023: simplifica a renovação e permite prazos de validade superiores a 12 meses, conforme política das instituições.”
- “... permite que as instituições ofertem prazos de validade superiores a 12 meses, conforme políticas próprias.”
- 它还支持在续期时把确定期限改成 indeterminate（RF-REN-009）。[Consent PRD 3.4.0](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/2122743837)

Consents API 3.4.0 同时支持确定期限和 indeterminate：

- `expirationDateTime`：“de preenchimento obrigatório nos casos em que houver validade determinada. Em casos de consentimento com prazo indeterminado o campo não deve ser enviado.”
- 错误目录 `DATA_EXPIRACAO_INVALIDA` 说，日期非法包括“ultrapassando o limite máximo permitido pelas regras vigentes (ex.: superior a 1 ano quando não for prazo indeterminado)”。[Consents 3.4.0](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_consents_-_open_finance_brasil/3.4.0.yaml)

**所以最大期限是多少？** 现行法规没有统一的固定数字；由 transmitter 的政策决定，可以超过 12 个月，也支持 indeterminate。但 3.4.0 错误目录仍以 1 年作为确定期限的最大值示例，因此某个 transmitter 仍可能把确定期限限制在 1 年。客户端必须读取实际 consent 的 `expirationDateTime`，不能硬编码 12 个月。对 pixhist 的文档建议写：“历史上为 12 个月；RC7/2023 后由机构政策决定，可超过 12 个月，也可 indeterminate；transmitter 仍可能把确定期限限制在 1 年。”

### 9.3 续期规则

Consents API 3.4.0 定义续期：[Consents 3.4.0](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_consents_-_open_finance_brasil/3.4.0.yaml) · [Consent PRD 3.4.0](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/2122743837)

- 端点：`POST /consents/{consentId}/extends`（operationId `consentsPostConsentsConsentIdExtends`），响应 `201`。
- 资格：只适用于 `AUTHORISED` 的 consent；必须是简单审批（非多审批人）。处于最终状态（`REJECTED`）的 consent 不能续期。
- Body：`CreateConsentExtensions`，`data.loggedUser` 必填，`data.expirationDateTime` 可选（indeterminate 时省略）。
- 新到期时间：必须在未来，且严格大于当前到期时间。过去时间或 ≤ 当前到期时间会被拒绝（`DATA_EXPIRACAO_INVALIDA`）。
- 可改内容：只能改到期时间和 consent 目的。续期“mantém as permissions e escopos originalmente autorizados; não amplia nem reduz o conjunto de dados compartilhado sem novo consentimento.”
- 确定期限转 indeterminate：续期时省略 `expirationDateTime` 即可（PRD RF-REN-009）。
- token 连续性：与 consent 关联的 opaque refresh token 在续期后继续有效；transmitter 必须保证 refresh token 的有效期不短于 consent 的有效期。
- 审计：`GET /consents/{consentId}/extensions` 返回续期历史；`previousExpirationDateTime` 记录之前的到期时间。
- 多审批人：如果请求续期的 operator 与原审批人不同，或 consent 需要多审批人，则必须走新的审批流程（hybrid flow/CIBA；PRD RF-REN-004/RF-REN-006）。
- consent 过期或被撤销后，access token 失效，API 调用返回 `401`/`403`；需要新的 consent。[Orientações 交互表](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252)

## 10. Booked vs pending：`completedAuthorisedPaymentType`

### 10.1 枚举语义

2.5.1 枚举描述原文：[2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml)

> Indicador da transação: 
>   - Transação efetivada: a transação atinge esse status quando o `transactionId` torna-se imutável;
>   - Lançamento futuro: a transação será efetivada em momento futuro, ou seja, o `transactionId` pode mudar;
>   - Transação processando: a transação está em processamento, ou seja, o `transactionId` pode mudar.

对应关系：

| 值 | 实际含义 | `transactionId` | `transactionDateTime` |
|---|---|---|---|
| `TRANSACAO_EFETIVADA` | 已入账/已结算；最终行。 | 不可变（PIX 从 D0 起）。 | 实际生效日期/时间。 |
| `LANCAMENTO_FUTURO` | 计划/未来 entry；尚未结算。 | 可变。 | 预计生效日；时间字段可为 `00:00:00.000`。 |
| `TRANSACAO_PROCESSANDO` | 处理中/pending；尚未结算。 | 可变。 | posting/processing 日期。 |

[2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) · [Orientações](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252)

### 10.2 两个端点都返回两种状态

响应 `data` 描述说它包含“transações realizadas e de lançamentos futuros”。[2.5.1](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) Accounts 2.5.0 PRD 说交易列表“deve contemplar ‘transação processando’ e ‘transação efetivada’”。[PRD Accounts 2.5.0](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1738965008) spec 没有说 `/transactions` 只返回 booked、`/transactions-current` 只返回 pending。两者的区别是**最大回看窗口**（12 个月 vs 7 天），不是状态过滤。只要 booked 行的客户端必须自己按 `completedAuthorisedPaymentType = TRANSACAO_EFETIVADA` 过滤。

### 10.3 标识不稳定性与 “0000000000” 临时 id

Orientações 补充：[Orientações](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252)

- `transactionId` 只能对 `TRANSACAO_PROCESSANDO` 和 `LANCAMENTO_FUTURO` 复用/更改。
- pending/future 交易没有自己的 id 时，机构必须用 `0000000000` 标识所有待确认交易。
- 交易变成 `TRANSACAO_EFETIVADA` 后，只能暴露最终 id；不能同时暴露临时 id 和最终 id。
- 状态变成 `TRANSACAO_EFETIVADA` 时，日期和金额可能变化（例如无流动性投资赎回、股票买卖）。
- `LANCAMENTO_FUTURO` 的 `transactionDateTime` 是预计处理日期，时间精度可以为零。
- 主要对 PJ 存在合并/拆分例外：D0 的多笔 individual 交易可能在 D+1 合并成一笔（新的 `transactionId`），或 D0 的合并 entry 在 D+1 拆成多笔。不能同时暴露 individual 和 consolidated 版本。
- 某些手续费/余额不足场景下，D0 的稳定 id entry 甚至可能在 D+1 被删除。

spec 的不可变性表格说 `PIX` 从 **D0** 起必填/不可变；DOC、BOLETO 等是 D+1。[2.5.1 info description](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml) 这让 booked Pix 行相对安全，但 pending/future Pix 行不安全。

### 10.4 对 append-only 历史的含义

`LANCAMENTO_FUTURO` 或 `TRANSACAO_PROCESSANDO` 行之后可能以不同的 `transactionId`、日期或金额出现。如果把这种行当作稳定 entry 写入，后来的 booked 行会变成重复或冲突。对 pixhist 的 append-only 模型，安全规则是：**不要把 pending/future 行作为 Pix entry 写入**。只写 `TRANSACAO_EFETIVADA` 行；即便如此，`transactionId` 也不是 e2e。

## 11. 完整示例响应（Pix debit + Pix credit）

**状态：derived（推导），不是官方完整样例。** 2.5.1 OpenAPI 定义了 schema 和每个字段的 example，2.5.0 数据字典给出每字段 example；但我没有找到这两个端点的官方完整 `ResponseAccountTransactions` 样例。下面的 JSON 是作者根据这些 per-field example 和 2.5.1 schema 构造的；URL、姓名、账号、日期都是示意值。它已通过 2.5.1 `ResponseAccountTransactions` 的 JSON Schema 校验（必填字段、pattern、枚举）。

一个完整响应，`data` 里两条：一条 Pix debit（`DEBITO`），一条 Pix credit（`CREDITO`）。

```json
{
  "data": [
    {
      "transactionId": "TXpRMU9UQTROMWhZV2xSU1FUazJSMDl",
      "completedAuthorisedPaymentType": "TRANSACAO_EFETIVADA",
      "creditDebitType": "DEBITO",
      "transactionName": "Transferencia Enviada Lima Santos",
      "type": "PIX",
      "transactionAmount": {
        "amount": "150.00",
        "currency": "BRL"
      },
      "transactionDateTime": "2026-12-07T18:12:03.374Z",
      "partieCnpjCpf": "43908445778",
      "partiePersonType": "PESSOA_NATURAL",
      "partieCompeCode": "003",
      "partieBranchCode": "6272",
      "partieNumber": "67890854360",
      "partieCheckDigit": "4",
      "codeISPB": "00300300"
    },
    {
      "transactionId": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
      "completedAuthorisedPaymentType": "TRANSACAO_EFETIVADA",
      "creditDebitType": "CREDITO",
      "transactionName": "Transferencia Recebida Lima Santos",
      "type": "PIX",
      "transactionAmount": {
        "amount": "150.00",
        "currency": "BRL"
      },
      "transactionDateTime": "2026-12-07T19:04:11.512Z",
      "partieCnpjCpf": "60701190000104",
      "partiePersonType": "PESSOA_JURIDICA",
      "partieCompeCode": "341",
      "partieBranchCode": "6272",
      "partieNumber": "67890854360",
      "partieCheckDigit": "4",
      "codeISPB": "60701190"
    }
  ],
  "links": {
    "self": "https://api.banco.com.br/open-banking/accounts/v2/accounts/12345678/transactions?page=1&page-size=25"
  },
  "meta": {
    "requestDateTime": "2026-12-07T19:10:00Z"
  }
}
```

说明：

- debit 的 `transactionId` 用 spec 自己的 example 值；credit 用符合 pattern 的 UUID 形状值。两者都不是 endToEndId。
- `typeAdditionalInfo` 省略，因为只在 `type = OUTROS` 时必填；它不是 Pix 字段。
- debit 的 `partieCnpjCpf` 用 spec 的 example CPF；credit 用数字 CNPJ。2.5.0 起字母数字 CNPJ 也合法，例如 `12ABC34501DE35`（pattern `^([0-9]{11}|[0-9A-Z]{12}[0-9]{2})$`）。
- debit 的 `codeISPB` 是收款机构（钱出去）；credit 的是付款机构（钱进来），见 §5.3。
- `links` 只有 `self`，因为这是单页响应。有下一页时 `next` 必填；不在第一页时 `first` 和 `prev` 必填（§3.1）。`TransactionsLinks` 没有 `last`。
- `meta` 在 2.5.x transactions 响应中只有 `requestDateTime`；没有总数。

## 12. 无法从 primary source 确认的内容

1. **transactions 端点的确切频率等级**（高频/中高频/中频/低频）在 Portal do Open Finance 中的登记。IN BCB 615/2025 说 Portal 发布该信息；公开 Open Finance 站点匿名访问返回 HTTP 403，我没有找到匿名页面暴露该等级；spec/wiki 页面也没有写。§8 的 TPM 和月度限额是分等级的，不能当作该端点的确定数字。
2. **是否有真实 transmitter 把 Pix endToEndId 放进 `transactionId`**。spec 允许（pattern 足够宽），但从未要求或记录。我没有找到任何 primary source 说明这种映射。把它当作私有/aggregator 约定，逐机构验证。
3. **Resolução Conjunta nº 7/2023 的单独原文**。我用了合并版 RC1 v10（含修订）和合并版 v8（同时显示旧的 “limitado a doze meses” 和修订文本），以及 OF Consent PRD 3.4.0。我没有直接取到 RC7 PDF；BCB 的 “exibenormativo” 页面是 JavaScript-only，我试的直链不是正确的附件。
4. **2.5.1 是否被治理机构明确标为 “production”**。截至 2026-12-07，它是官方 `all-services-repo` 中最新的 spec，并有对应 changelog；我没有找到更新的生产 spec。仓库没有显式的 “current production” 标记。
5. **2.5.1 的精确发布/go-live 日期**。commit 是 2026-06-24；changelog 页面最后更新 2026-07-10。我没有找到单独的发布公告和 go-live 日期。
6. **确定期限的 consent 在实践中是否被限制在 1 年**。Consents API 3.4.0 的错误目录说 “ex.: superior a 1 ano quando não for prazo indeterminado”，而 Consent PRD 3.4.0 说 RC7 允许超过 12 个月。两者可以共存，如果 1 年只是 transmitter 政策的示例；但我无法确定对某个 transmitter 哪个是规范性的。
7. **`pagination-key` 在 HATEOAS 中的确切位置/名称**。Orientações 说 transmitter 创建并通过 HATEOAS 发送；OpenAPI 只定义 query 参数。我没有找到明确命名为 `pagination-key` 的响应字段或 link relation。
8. **省略 `fromBookingDate`/`toBookingDate` 时，是否所有 transmitter 都只返回当天**。spec 说 “deve ser assumido o dia atual”；我没有对 live transmitter 做测试。某些实现可能返回更宽默认；以 spec 为准。
9. **`/transactions` 与 `/transactions-current` 是否只差窗口**。spec 描述和 PRD 表明两者都可能返回 effective 和 processing/future 行；我没有找到明确说还有其他语义差异的文本。spec 文本的差异是最大过去窗口（12 个月 vs 7 天）和 `transactions-current` 的 `transactionDateTime` 过滤措辞。
10. **`codeISPB` / `partieCompeCode` 的 go-live 日期**。Orientações 说限制适用于 2.5.0 go-live 之后的交易，不要求历史回溯；我没有找到实际 go-live 日期。
11. **只有 Pix key、没有 CPF/CNPJ 对手方时，`partieCnpjCpf` 能否省略**。Orientações 表对 Pix 标 “S”，但 Pix key 本身不是 CPF/CNPJ；表里的批量例外和一般例外是唯一有文档的 escape。我没有找到 Pix-key-specific 例外。
12. **官方仓库之外的未发布版本是否曾暴露 e2e**。我检查了 `OpenBanking-Brasil/openapi/swagger-apis/accounts` 的全部 26 个 YAML（1.0.0-rc6.5 到 2.5.0-beta.2）以及 `all-services-repo` 的 2.5.0 和 2.5.1；都没有。私有/草稿 spec 理论上可能不同，但那不是已发布 API。

## 13. Implications for pixhist（对 pixhist 的影响）

### 13.1 Contract 级阻断：Open Finance 不提供 `e2e_id`

`docs/CONTRACT.md` 说：

- Pix entry 的身份是 `e2e_id`，即 Pix 安排本身分配的 id（32 字符，`E…`），退款用 `rtrId`（`D…`）；
- `POST /v1/ingest/open-finance` 接收“an Open Finance Brasil *Accounts API* transactions response (`{"data":[…]}`)”，并且“Only Pix transactions are taken; others are `rejected: not_pix`”；
- 身份是 `(e2e_id, account_id)`。

Accounts API 响应**没有 e2e 字段**；它唯一的事务 id 是机构自定义的 `transactionId`，不保证等于 e2e，且 pending/future 行可能复用。因此 Open Finance connector 无法按 contract 原文工作。这不是 adapter 小边界情况；它影响产品核心身份和去重模型。协调者必须选择以下方向之一（本 lane 不修改 `docs/CONTRACT.md`）：

- **Option A — 增加 fallback external id。** 给 Pix entry 增加 optional `external_id`（或 `transaction_id`），身份规则改为：有 `e2e_id` 时用 `(e2e_id, account_id)`，否则用 `(external_id, account_id)`。文档写明 OF entries 的 `source = open_finance`、`external_id = transactionId`、没有 `refund_of`、没有 Pix key、可能没有对手方姓名。这是最可用的方案，但会改 contract 和 export/APK/log 表层。
- **Option B — 保持 e2e 必填，拒绝没有合法 e2e 的 OF Pix 行。** 只有当 `transactionId` 匹配 e2e regex `^[ED][0-9]{8}[0-9]{12}[A-Za-z0-9]{11}$` 时才接受；否则返回 `rejected: missing_e2e`（新 reason）。这最安全，但 OF 会变成部分数据源，且可能拒绝大多数真实 OF 行，因为 spec 不要求这种映射。
- **Option C — 依赖 aggregator 提供的 e2e。** 某些 aggregator 会在 OF 交易之外补充 Pix e2e。如果选定的 aggregator 提供，adapter 可以用；但这是 aggregator-specific extension，不是 OF Accounts API 的一部分。文档必须写明，并逐 aggregator 验证。
- **Option D — 只用 OF 做 enrichment。** 按 account + amount + date + counterparty 把 OF 行匹配到已有 e2e-keyed entry。这是模糊、非确定性的，不适合 append-only ledger；可能把错误的对手方挂上去或产生重复。

**不要**从 `transactionId` 或 hash 合成一个 e2e 形状的 id。contract 明确说 id “not minted by pixhist”；合成 id 会破坏产品语义，并可能与真实 e2e 冲突。

### 13.2 如果实现 OF connector，字段映射应如此

| PixEntry 字段 | OF 来源 | 规则/注意 |
|---|---|---|
| `e2e_id` | 无 | 见 §13.1。除非有经过验证的 e2e 映射，不要用 `transactionId`。 |
| `direction` | `creditDebitType` | `CREDITO` → `in`；`DEBITO` → `out`。 |
| `kind` | `type` | `PIX` → `pix`；OF 没有可靠表示 `refund` 的枚举值。 |
| `amount_cents` | `transactionAmount.amount` | 用 `Decimal` 解析 decimal **string**；允许 2–4 位小数。转成整数 centavos。3–4 位小数时需要 contract 级 rounding/rejection 规则（见 §13.1）。`currency` 必须是 `BRL`；其他币种拒绝或文档化转换策略。 |
| `occurred_at` | `transactionDateTime` | 解析 UTC `...Z`、恰好 3 位毫秒。booked 行用实际生效时间。跳过 pending/future 时不要用它们的日期。 |
| `counterparty.name` | 无 | 没有字段。留 `null`；不要把 `transactionName` 解析成姓名。 |
| `counterparty.document` | `partieCnpjCpf` | 仅数字/字符；CPF（11 位）或字母数字 CNPJ（14 字符）。按原样存储；不要校验 check digits（contract 说对手方文档从不校验）。 |
| `counterparty.ispb` | `codeISPB` | 对手方机构的 ISPB。不要把 `partieCompeCode` 放这里；COMPE ≠ ISPB。 |
| `counterparty.bank_name` | `codeISPB` → participants list | 用 `server/data/participants.json` 解析；未知则 `null`。 |
| `counterparty.key` | 无 | 留 `null`；Accounts API 不暴露 Pix key。 |
| `txid` | 无 | 留 `null`；Accounts API 不暴露 Pix `txid`。 |
| `description` | `transactionName`（可选） | 最多 200 字符的自由文本，可能多行（拼接/规范化）。它是银行流水描述，不是用户备注。优先存进 `raw`、让 `description` 为 null，或文档化映射。 |
| `refund_of` | 无 | 留 `null`；OF `type` 枚举不能可靠识别 Pix refund。不要从 `transactionName` 推断。 |
| `source` | 常量 | `open_finance`。 |
| `raw` | 整个 OF item | 存下来；这是 `transactionName`、`partiePersonType`、`partieCompeCode`、`partieBranchCode`、`partieNumber`、`partieCheckDigit`、`completedAuthorisedPaymentType` 以及未来字段的唯一位置。 |
| `holder_document` | transactions 响应没有 | transactions item 没有 holder document。账户级 identification 端点有，但 transactions 响应没有。不要编造。 |

**状态过滤：** 只 ingest `completedAuthorisedPaymentType = TRANSACAO_EFETIVADA`。跳过 `LANCAMENTO_FUTURO` 和 `TRANSACAO_PROCESSANDO`；它们是临时性的，id/日期/金额都可能变。如果产品想显示 pending entries，放在单独的 staging 表/状态，不要放进 append-only Pix ledger，直到变成 booked。（PRD 说 API 会列出两者；pixhist 的 ledger 身份要求更严格。）

**合并/拆分：** 即使 booked 行，在部分 PJ 场景下也可能在 D+1 合并/拆分（Orientações）。没有 e2e 时，无法可靠对账 D0 individual 行和 D+1 consolidated 行。尽量同步已关闭的日期（例如 D-1 或更早），避免同日多次 ingest；文档化残余重复风险。如果 aggregator 提供 e2e，用它做去重键。

**隐私提示：** OF 的 `partieCnpjCpf` 是未掩码的 CPF/CNPJ；contract 允许按原样存储，但 UI/export 会暴露完整对手方文档。如果产品不希望这样，在 ingest 时掩码或文档化隐私权衡。

### 13.3 回填与同步策略

- 新账户：调用 `/transactions`，显式给 `fromBookingDate`/`toBookingDate`，覆盖最近 12 个月。不要省略日期：spec 默认是当天。[2.5.1 parameters](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml)
- 用 `page-size=1000`（最大值）并跟随 `links.next`；在 60 分钟内保留 `pagination-key`，让分页不计入月度运营限额。[Limites operacionais](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/17924220)
- 用 `/transactions-current` 做最近 7 天的每日增量；用 `/transactions` 做月度/回填窗口。这样降低负载，并遵守 7 天端点限制。
- 2.5.x 响应没有 `totalRecords`/`totalPages`；当 `data` 为空或没有 `next` 时停止。不要循环到一个 API 不提供的页数。
- 把 `423`、`429`、`529` 当作可重试：`423` 是月度运营限额（可能要到下个月才恢复），`429` 是每分钟流量限额（短 backoff），`529` 是全局过载（backoff、降低并发）。spec 没有定义 `Retry-After` header，不要假设有。
- 存 per-account sync watermark 和 OF `accountId` 映射。contract 的 Account 对象没有外部 OF account id；放在 adapter 配置或 `raw`。
- 销户：如果客户仍有电子渠道访问，API 可能继续共享最近 12 个月；否则账户变成 `UNAVAILABLE`。不要承诺生命周期历史。[Orientações](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252)
- 账户范围：只有有数字渠道集成的活期、储蓄、预付支付账户；工资账户、外币账户不在 API 内。[PRD Accounts 2.5.0](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1738965008)

### 13.4 自托管服务的 consent 与限流含义

- 自托管的 pixhist 部署不自动是 Open Finance participant。除非运营者本身是 participant，pixhist 不能自己创建/授权 OF consent；它必须消费已经是 participant、且已持有 consent 的 aggregator 或 bank connector。OF connector 文档应写：“requires an authorized aggregator/bank; pixhist does not obtain the consent by itself.”
- “Extratos” 包的 consent 应包括 `ACCOUNTS_READ`、`ACCOUNTS_TRANSACTIONS_READ`、`RESOURCES_READ`。缺少 `ACCOUNTS_READ` 时 adapter 无法发现 `accountId`；缺少 `RESOURCES_READ` 时资源发现可能失败。[Consents 3.4.0](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_consents_-_open_finance_brasil/3.4.0.yaml)
- 不要硬编码 12 个月 consent 期限。读取 consent 的 `expirationDateTime`；处理 indeterminate；在到期前续期。transmitter 可能把确定期限限制在 1 年，RC7 允许按机构政策更长/indeterminate。[RC1 v10](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf) · [Consent PRD 3.4.0](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/2122743837) · [Consents 3.4.0](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_consents_-_open_finance_brasil/3.4.0.yaml)
- consent 过期或被撤销后，access token 失效，调用返回 `401`/`403`。把它显示为 “reconnect” 状态，而不是空历史。contract 的 `disconnected_at` 是账户级；OF consent 丢失可能影响多个账户。文档化这个区别。
- 月度运营限额是 per endpoint、per client、per consent/resource、per consuming institution。自托管实例轮询很多账户时必须预算调用；用 `transactions-current` 每日、`/transactions` 只做回填。确切频率等级未确认（§12），所以按 8 次/月、1,000 TPM（低频）到 240 次/月、2,500 TPM（高频）的区间规划；不要假设最宽松的等级，并在 `423`/`429`/`529` 时 backoff。
- 每个请求都必须发 `x-fapi-interaction-id` 并在响应中回显；每次调用生成一个 UUID，不要跨不相关调用复用。

### 13.5 pixhist 不能做的事

- 不能声称 Open Finance 提供 Pix `endToEndId`。它不提供。
- 不能把 `transactionId` 当全局 id，或在没有经过验证的 e2e 映射时当作 `e2e_id`。
- 不能把 `LANCAMENTO_FUTURO` 或 `TRANSACAO_PROCESSANDO` ingest 进 append-only ledger。
- 不能把 `TRANSFERENCIA_MESMA_INSTITUICAO` 当作 Pix。
- 不能解析 `transactionName` 来判断 Pix/refund/对手方。它是自由文本。
- 不能把 `partieCompeCode` 映射成 ISPB；ISPB 用 `codeISPB`。
- 不能假设 `partieCnpjCpf` 总是存在；批量 Pix、Pix 退款入账和其他例外可能没有。
- 不能假设仅靠 OF 就有 12 个月历史；端点上限和监管最低都是 12 个月，销户可能让数据不可用。
- 不能假设 consent 一定持续 12 个月；读实际到期时间，处理续期/过期。
- 不能用 float 处理 `transactionAmount.amount`；它是 2–4 位小数的 string。

## 14. 来源索引

Primary specs 与官方页面：

1. Accounts 2.5.1 YAML — https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml
2. Accounts 2.5.1 发布 UI — https://openbanking-brasil.github.io/all-services-repo/api_accounts_-_open_finance_brasil?urls.primaryName=2.5.1
3. Accounts 2.5.0 YAML — https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.0.yaml
4. Accounts 2.4.2 YAML — https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/swagger-apis/accounts/2.4.2.yml
5. Accounts 数据字典（2.5.0；我没取到 2.5.1 字典，尝试的 URL 返回 404；transaction 字段约束与 2.5.1 一致，但枚举列表不含 `APLICACAO_FINANCEIRA`）— https://openbanking-brasil.github.io/openapi/dictionary/accountsGetAccountsAccountIdTransactionsCurrent_v2.5.0.csv
6. 2.5.1 changelog — https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1969684481
7. 2.5.0 changelog — https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096179
8. Orientações - [DC] Contas — https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252
9. PRD - API de Contas v2.5.0 — https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1738965008
10. Informações Gerais - [DC] Contas - v2.4.2 — https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/979566625
11. Consents 3.4.0 YAML — https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_consents_-_open_finance_brasil/3.4.0.yaml
12. Consent PRD 3.4.0 — https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/2122743837
13. Payments API 5.0.0 YAML（单独的 `endToEndId` 用法）— https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_payment_initiation_-_open_finance_brasil/5.0.0.yaml
14. IN BCB 615/2025（Manual de APIs do Open Finance v7.0）— https://www.bcb.gov.br/content/estabilidadefinanceira/especialnor/IN615.pdf
15. Limites de tráfego — https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/17989722
16. Limites operacionais — https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/17924220
17. Resolução Conjunta nº 1/2020，合并版 v10 — https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf
18. Resolução Conjunta nº 1/2020，合并版 v8（显示旧的 12 个月表述和 RC7 修订）— https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v8_P.pdf
19. all-services-repo Accounts commit 历史 — https://github.com/OpenBanking-Brasil/all-services-repo/commits/main/api_accounts_-_open_finance_brasil
20. OpenBanking-Brasil/openapi Accounts 目录（旧版本）— https://github.com/OpenBanking-Brasil/openapi/tree/main/swagger-apis/accounts

本地仓库引用：`docs/CONTRACT.md`（本 lane 只读；§13.1 报告 OF/e2e 的 contract 缺口；未做修改）。
