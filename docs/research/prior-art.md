# pixhist 先例调研：跨行 Pix / 银行流水聚合的现有产品与技术

调研日期：2026-12-07。范围：先阅读了仓库内的 `docs/CONTRACT.md`（只读，未修改仓库），然后以公开网页、官方规范、产品文档和 GitHub 仓库为主，检索“跨行账户聚合、Pix 历史、Pix 收据解析、AI agent 访问银行数据、多银行 Pix 对账”这几类先例。本文把“暴露 e2e”定义为：存在**公开的 API 字段或导出字段**能拿到 `endToEndId`，而不是产品内部可能保存了它。价格均为调研当天页面所示；巴西产品价格变动频繁，已单独标注可疑项。

**结论先行。** “把多个银行账户看到一个界面里”已经是成熟商品：消费级 PFM、银行自己的超级 App、Open Finance 聚合 API 都在做。把交易数据接给 AI agent 也不再稀奇：Organizze、Pierre、Meu Pluggy、Banco MCP 等已经提供 REST/MCP。真正稀缺的是：**以 Pix 的 `endToEndId` 为主键、按一个 CPF/CNPJ 汇总其全部账户、可自托管、append-only、带 git-log 式视图和面向 agent 的只读导出**。B2B 对账产品（Lerian Matcher、DigitalPixHub、Celcoin）确实使用 `endToEndId`，但对象是银行/支付机构的账本或商户自己的收款，不是个人/公司的全量 Pix 历史。现有消费级产品没有一个公开暴露 `endToEndId`；Open Finance 的账户交易 API 本身也不提供这个字段。这是 pixhist 最大的差异点，也是最大的数据获取风险。

**直接回答（按任务的五类对象）：**

- **消费级 PFM**：Mobills、Organizze、Pierre、Oinc 都能跨行导入流水，Kinvo 主要聚合投资；数据源是 Open Finance；没有一个公开暴露 `endToEndId`；Organizze 和 Pierre 有 REST/MCP，其余主要是人类可读导出；价格约 R$ 39–199/月，或 R$ 99,90–179,90/年。
- **银行 App**：Santander 可看他行完整交易历史，Bradesco 可看他行 movimentações，Itaú/Nubank 至少能看余额；免费、闭环、无 agent 导出、无 E2E。
- **Banco Central**：Registrato 有五类报告，Pix 只有密钥清单（含绑定账户和已删除密钥历史），没有 Pix 交易历史、没有 E2E、没有公开 API；免费，需 gov.br Prata/Ouro + 2FA。
- **开发者/开源**：有 Open Finance/Pix 规范、收据解析器、自托管 PFM、MCP 服务器；但自托管 + SQLite + MCP 的项目都没有 E2E-first 的 Pix 历史，收据解析器也碎片化。
- **B2B 多银行对账**：Lerian Matcher、DigitalPixHub、Celcoin 等确实用 E2E 对账，但对象是机构/商户自己的收款或账本；不是个人/公司全量 Pix 历史。

---

## 0. 判定口径与术语

- `endToEndId`：Pix 交易在支付系统内的唯一标识。BCB 的 API Pix 规范把它定义为 32 位字母数字（`pattern: [a-zA-Z0-9]{32}`），来自 PACS002/PACS004/PACS008（[BCB pix-api OpenAPI](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml)）。实际使用中首位 `E` 表示原始 Pix、`D` 表示 devolução（[Gateway Labs 的 E2E 说明](https://gateway-labs.com/ferramentas/validador-e2e-pix)）。
- `rtrId`：Pix 退款的 return transaction id，BCB 的 webhook 示例以 `D` 开头（[BCB pix-api OpenAPI 示例](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml)）。
- “PFM”：personal finance management，个人记账/预算类应用。
- “OFB”：Open Finance Brasil，本文指 BCB 监管的 Open Finance 规范与参与机构 API。
- “MCP”：Model Context Protocol，AI 客户端调用外部工具的标准接口。

---

## 1. 消费级个人理财应用（通过 Open Finance 连接账户）

### 1.1 总表

| 产品 | 做什么 | 数据源 | 公开暴露 `endToEndId`？ | 导出 / Agent API | 价格 |
|---|---|---|---|---|---|
| **Mobills** | 记账、预算、信用卡、报表；可连接银行账户自动同步流水 | Open Finance；仅 Android/iOS 可做连接；当前支持 Santander、Nubank、Itaú、Caixa、BB、Bradesco、PicPay 共 7 家；只同步活期/储蓄，不同步投资；不回溯，从接入当月开始；每天同步一次（[帮助页](https://mobills.zendesk.com/hc/pt-br/articles/17287679665563-Como-integrar-sua-conta-banc%C3%A1ria-no-Mobills-via-Open-Finance-e-d%C3%BAvidas-frequentes)） | 否。公开导出只有 PDF/XLS，字段是常规交易字段；没有公开 API 文档（[导出帮助](https://ajuda.mobills.com.br/artigo/360051811854-como-exportar-minhas-transacoes-do-mobills.html)） | 导出 PDF/XLS；无公开 REST/MCP | 官网列 **R$ 99,90/年**（约 R$ 8,40/月）；自动同步的完整功能要求 Premium/Pro，Free 只能演示（[价格页](https://www.mobills.com.br/pricing/)、[帮助页](https://mobills.zendesk.com/hc/pt-br/articles/17287679665563-Como-integrar-sua-conta-banc%C3%A1ria-no-Mobills-via-Open-Finance-e-d%C3%BAvidas-frequentes)） |
| **Organizze** | 记账、预算、报表；Conexão Bancária 自动导入银行和信用卡流水；支持 PF 和 PJ（PJ 仅 Conectado Plus）；支持 14 家银行：Nubank、Itaú、BB、Bradesco、Santander、Caixa、Inter、C6、Sicredi、Mercado Pago、XP、Sicoob、BTG、PicPay；24 小时自动同步，可额外手动刷新；银行最长 48 小时回传（[帮助页](https://ajuda.organizze.com.br/hc/pt-br/articles/34229891699475-Web-Conex%C3%A3o-Banc%C3%A1ria-O-que-%C3%A9-a-Conex%C3%A3o-Banc%C3%A1ria-no-Organizze)） | Open Finance，通过一家“受 BCB 监管的公司”接入（帮助页未点名供应商）；投资也可导入（[帮助页](https://ajuda.organizze.com.br/hc/pt-br/articles/34229891699475-Web-Conex%C3%A3o-Banc%C3%A1ria-O-que-%C3%A9-a-Conex%C3%A3o-Banc%C3%A1ria-no-Organizze)） | 否。公开的 Organizze REST API v2（OpenAPI 2.0.0）与 MCP 文档中没有 `endToEndId` 字段；交易字段是 `description`、`amount_cents`、`date`、`account_id`、`category_id`、`paid` 等（[API 文档](https://developers.organizze.com.br/)） | 有。REST API v2（HTTP Basic，支持只读 API key）；官方远程 MCP `https://mcp.organizze.com.br/mcp`（OAuth，60 个工具，默认只读，可授权写）；Web 端可导出“备份”电子表格，按 24 个月一段发到邮箱（[API](https://developers.organizze.com.br/)、[MCP](https://developers.organizze.com.br/remote-mcp.html)、[导出](https://ajuda.organizze.com.br/hc/pt-br/articles/5994285582611-Web-Lan%C3%A7amentos-Exportar-lan%C3%A7amentos-backup)） | Manual **R$ 39/月**、Conectado **R$ 49/月**、Conectado Plus **R$ 79/月**；年付约 12x R$ 29,90 / 39,90 / 69,90（[价格页](https://www.organizze.com.br/planos/)） |
| **Pierre** | AI 财务助手 + PFM；连接 100+ 家银行；可问自然语言问题、做预算/账单/分期分析 | Open Finance（[官网](https://pierre.finance/)、[帮助](https://lp.pierre.finance/ajuda)） | 否。REST 交易接口返回的 `Transaction` 以 `id: "txn_…"`、`description`、`amount`、`date`、`type`、`status`、账户信息为主；公开的 OpenAPI 中没有 `endToEndId`（[交易接口](https://docs.pierre.finance/api-reference/rest/get-transactions.md)、[OpenAPI](https://docs.pierre.finance/api-reference/openapi.json)） | 有。REST `/tools/api/get-transactions`；MCP `https://pierre.finance/mcp`；需要有效订阅（[API](https://docs.pierre.finance/api-reference/introduction.md)、[MCP](https://docs.pierre.finance/api-services/mcp-server.md)） | Básico 免费（1 家银行）；Pro **R$ 39/月**（年付约 R$ 33,25/月）；Premium **R$ 199/月**（年付约 R$ 166,58/月）（[计划说明](https://ajuda.pierre.finance/pt-BR/articles/16035183-quais-sao-os-planos-do-pierre)） |
| **Oinc** | 聚合账户和信用卡、自动分类、预算、账单中心、自动存钱；50+ 银行连接 | Open Finance（[官网](https://www.useoinc.com.br/)、[Open Finance 说明](https://oinc.zendesk.com/hc/pt-br/articles/13887645900173-Como-a-Oinc-usa-a-tecnologia-do-Open-Finance)） | 否。公开页面没有导出/API 文档，也没有公开 `endToEndId` 字段（[官网](https://www.useoinc.com.br/)） | 未发现公开 REST/MCP；只有 App | **R$ 42,90/月**；年付 **R$ 18,95/月**（7 天试用）（[价格区](https://www.useoinc.com.br/#preco)、[FAQ](https://oinc.zendesk.com/hc/pt-br/articles/45421746946061-Qual-%C3%A9-o-valor-da-assinatura-do-Oinc)） |
| **Kinvo** | 投资组合整合与跟踪；通过 Open Finance 连接银行/券商；不是以 Pix/活期流水为核心的产品 | Open Finance；BTG 另有直连；Open Finance 只能拿到授权日之后的数据，不能导入完整历史（[帮助](https://suporte.kinvo.com.br/open-finance/articles/como-conectar-instituicoes-financeiras-via-open-finance)） | 否。公开资料没有交易 API/导出，也没有 `endToEndId` 字段 | 未发现公开 REST/MCP | 支持文章写 **R$ 179,90/年**，同一页又说可 12x R$ 19,90（两者金额不一致）；当前 LP 标题写“R$ 19,90/月 no plano anual”（[帮助](https://suporte.kinvo.com.br/articles/a600c0d8-be33-4eb3-993e-501b791ab731)、[LP](https://consolidador.kinvo.com.br/lp/invista-no-seu-futuro/)）。页面未标日期，当前价格需复核 |
| **Guiabolso** | 巴西最早的 PFM/账户聚合之一；被 PicPay 收购后，App 于 2022 年 11 月关闭；关闭时用户可下载一份汇总、分类过的电子表格 | 历史上的 Open Banking/账户聚合（本文不追溯其具体抓取方式） | 否。关闭时只提供电子表格下载（[Exame](https://exame.com/invest/minhas-financas/picpay-encerra-aplicativo-do-guiabolso-apos-integracao/)） | 已停止 | 已停止 |

### 1.2 观察

1. **“跨行看流水”已经是标配。** Mobills、Organizze、Oinc、Pierre 都能通过 Open Finance 把多家银行的交易导入一个 App；Organizze 甚至明确支持导入投资和 PJ 账户（[帮助](https://ajuda.organizze.com.br/hc/pt-br/articles/34229891699475-Web-Conex%C3%A3o-Banc%C3%A1ria-O-que-%C3%A9-a-Conex%C3%A3o-Banc%C3%A1ria-no-Organizze)）。
2. **没有一家把 `endToEndId` 当作产品字段。** 公开的导出和 API 都是“描述 + 金额 + 日期 + 账户 + 分类”的模型；Mobills 只导出 PDF/XLS（[导出](https://ajuda.mobills.com.br/artigo/360051811854-como-exportar-minhas-transacoes-do-mobills.html)），Organizze 的 API 交易字段里没有 `endToEndId`（[API](https://developers.organizze.com.br/)），Pierre 的交易 `id` 是 `txn_…`（[交易接口](https://docs.pierre.finance/api-reference/rest/get-transactions.md)）。这意味着它们无法用 Pix 系统级 ID 做跨行去重、退款关联或“同一笔 Pix 在两家银行的两条记录合并”。
3. **历史深度有限。** Mobills 明确不回溯，从接入当月开始（[帮助](https://mobills.zendesk.com/hc/pt-br/articles/17287679665563-Como-integrar-sua-conta-banc%C3%A1ria-no-Mobills-via-Open-Finance-e-d%C3%BAvidas-frequentes)）；Kinvo 只能拿到授权日之后的数据（[帮助](https://suporte.kinvo.com.br/open-finance/articles/como-conectar-instituicoes-financeiras-via-open-finance)）；Pluggy 的交易 API 文档写的是最多 12 个月（[Pluggy](https://docs.pluggy.ai/en/docs/products/transactions)）。Open Finance 的 consent 本身通常最长 12 个月，到期需重新授权（[Itaú](https://www.itau.com.br/open-finance)、[Inter](https://inter.co/open-finance/)）。因此“完整历史”不是 Open Finance 自动给的，需要长期累积或导入旧文件。
4. **Agent 接入正在商品化。** Organizze 有 60 个 MCP 工具（[MCP](https://developers.organizze.com.br/remote-mcp.html)），Pierre 有 REST/MCP（[MCP](https://docs.pierre.finance/api-services/mcp-server.md)）。pixhist 只做“有导出”还不够，MCP 或等价的 agent 接口已经是竞争基线。
5. **Organizze 允许连接别人的账户（需本人同意）。** 其帮助页明确说可以连接“其他 CPF”的银行账户（[帮助](https://ajuda.organizze.com.br/hc/pt-br/articles/34229891699475-Web-Conex%C3%A3o-Banc%C3%A1ria-O-que-%C3%A9-a-Conex%C3%A3o-Banc%C3%A1ria-no-Organizze)）。pixhist 的“同一 CPF/CNPJ”约束是更严格的 provenance 设计，不是市场默认。

---

## 2. 银行 App 内部的账户聚合

| 银行 | 能力 | 数据源 | 公开暴露 `endToEndId`？ | 导出 / Agent API | 价格 |
|---|---|---|---|---|---|
| **Santander** | “Conectar Contas”/“Outros Bancos”：在 Santander App 里连接其他机构；可看余额、限额、信用卡，以及**完整交易历史**；可向 Santander 账户转账；连接数量无上限；可随时撤销同意（[Santander 博客](https://www.santander.com.br/blog/para-voce/integre-outros-bancos-novo-app-santander/)） | Open Finance | 否。公开功能页没有交易字段/导出说明 | 无公开导出/API；闭环 App | 对客户免费 |
| **Bradesco** | “Meus bancos”：Bradesco 的财务管家；可看所有 Bradesco 账户及其他 Open Finance 参与机构的**movimentações**；提供进出账图表、消费分类、信贷操作视图（[Bradesco 页面](https://banco.bradesco/cidadania-financeira/educacao-financeira/simuladores-jogos-e-ferramentas/meus-bancos/)） | Open Finance | 否。公开页面没有字段/导出说明 | 无公开导出/API；闭环 App | 对客户免费 |
| **Itaú** | Open Finance：把其他机构的账户数据带到 Itaú；官网明确写“Consulte e use seus saldos de outras contas sem precisar sair do app”；强调余额和个性化 offer，没有明确承诺完整他行流水历史（[Itaú 页面](https://www.itau.com.br/open-finance)） | Open Finance | 否 | 无公开导出/API | 对客户免费 |
| **Nubank** | 2023 年上线：在 Nu App 里查看通过 Open Finance 连接的其他机构**余额**；新闻稿只描述“saldos”，没有描述完整交易历史（[Nubank 新闻稿](https://nu.com/pt/sala-de-imprensa/consumidores/nubank-adiciona-ao-app-visualizacao-de-saldos-bancarios-de-outras-instituicoes-via-open-finance)） | Open Finance | 否 | 无公开导出/API | 对客户免费 |
| **Inter** | “Trazer dados”：从其他机构把数据带到 Inter，主要用于授信分析/个性化；帮助页描述的是共享数据流程，不是“在 Inter App 里看别家完整流水”的产品承诺（[Inter 帮助](https://ajuda.inter.co/open-finance/como-compartilhar-dados-pelo-open-finance-na-conta-pf)） | Open Finance | 否 | 无公开导出/API | 对客户免费 |

**观察。** 银行自己已经把“聚合”变成获客/授信工具：Santander 和 Bradesco 甚至提供他行完整流水，Itaú/Nubank 至少提供余额。它们是免费的、闭环的、没有 agent 导出，也没有 `endToEndId`。这会把“看所有账户”本身商品化；pixhist 不应把“聚合视图”当作唯一卖点。本次还检查了 C6 的 Open Finance 页面，公开内容主要是支付发起和数据共享，没有看到类似 “Outros Bancos” 的聚合功能，故未列为已确认先例（[C6](https://www.c6bank.com.br/open-finance/)）。其他银行未穷尽；这不影响“银行 App 已具备聚合能力”的结论。

---

## 3. Banco Central 的公民服务：Meu BC / Registrato

### 3.1 Registrato 提供什么

Registrato 是 BCB 的免费报告系统，通过 Meu BC 和 gov.br（Prata/Ouro，且开启 2FA）访问。它提供**五类报告**（[BCB Registrato](https://www.bcb.gov.br/meubc/registrato)）：

1. **Empréstimos e Financiamentos (SCR)**：在各机构的债务/融资。
2. **Contas e Relacionamentos em Bancos (CCS)**：你在哪些机构有/曾有账户、投资或其他关系。
3. **Chaves Pix**：你注册的 Pix 密钥，关联到账户数据；完整版报告还包括已关闭密钥的历史。
4. **Câmbio e Transferências Internacionais**：换汇/国际转账。
5. **Cheques Sem Fundos (CCF)**：退票记录。

Registrato 还提供“Central de Autorizações”，最多可授权 5 人查看自己的报告（[BCB Registrato](https://www.bcb.gov.br/meubc/registrato)）。

### 3.2 Pix 报告的确切内容

Pix 报告有两种（[BCB 服务页](https://www.gov.br/pt-br/servicos/emitir-relatorio-de-chaves-pix)、[BCB FAQ](https://www.bcb.gov.br/meubc/faqs/s/relatorio-de-chaves-pix1)）：

- **Relatório de Chaves Pix Atuais**：当前密钥（CPF/CNPJ、e-mail、手机号、随机密钥），绑定的银行名称、agência、conta，密钥创建时间，以及状态（ativa、bloqueada judicialmente、em reivindicação de posse 或 em portabilidade）。
- **Relatório de Chaves Pix Completo**：在上述基础上增加已删除密钥的历史，以及删除/冻结/权属主张的日期和时间；最多 2 个工作日生成。

**没有 Pix 交易历史。** 五类报告中没有“Pix 交易流水”报告；Pix 报告只给密钥及其绑定账户，不给金额、对手方、`endToEndId`、`txid` 或交易时间。Registrato 不是 Pix 历史的数据源（[BCB Registrato](https://www.bcb.gov.br/meubc/registrato)、[Pix FAQ](https://www.bcb.gov.br/meubc/faqs/s/relatorio-de-chaves-pix1)）。

### 3.3 可编程性

- 访问必须经过 gov.br 登录 + 2FA，是为人设计的网页流程；BCB 页面没有提供 Registrato 的公开 API（[BCB Registrato](https://www.bcb.gov.br/meubc/registrato)）。
- 报告是否可导出为 PDF/CSV、是否有机器可读格式，本文没有找到官方字段说明；这一点列为未确认。可以确定的是：没有面向第三方 agent 的公开、授权化 API。
- Pix 密钥报告是**权威的密钥归属清单**，可用于核对“某个 CPF 名下有哪些 Pix 密钥、在哪些机构”，但不能用来还原交易。

**对 pixhist 的含义。** Registrato 只能作为“密钥清单/归属核验”的参考，不能作为历史交易 connector；不要设计一个依赖 Registrato API 的自动导入。

---

## 4. 开发者向与开源项目

### 4.1 Open Finance 账户 API 与 Pix API 的关键事实

#### Open Finance Brasil — API Accounts 2.5.1

规范：`API Accounts - Open Finance Brasil`，OpenAPI `2.5.1`，账户交易端点为 `GET /accounts/{accountId}/transactions`（以及 `transactions-current`），权限 `ACCOUNTS_TRANSACTIONS_READ`（[官方 OpenAPI 页面](https://openbanking-brasil.github.io/all-services-repo/api_accounts_-_open_finance_brasil?urls.primaryName=2.5.1)、[原始 swagger](https://raw.githubusercontent.com/OpenBanking-Brasil/api-accounts/main/swagger.yaml)）。

`AccountTransactionsData` 的必填字段是（[原始 swagger](https://raw.githubusercontent.com/OpenBanking-Brasil/api-accounts/main/swagger.yaml)）：

- `transactionId`：机构提供的交易唯一 ID，最大 100 字符；规范明确它是“instituição que mantém a conta”给的标识，不是 Pix 系统级 ID。
- `completedAuthorisedPaymentType`
- `creditDebitType`
- `transactionName`：机构 App/网银里显示的描述。
- `type`：交易类型枚举，包含 `PIX`。
- `transactionAmount`
- `transactionDateTime`

可选字段包括 `partieCnpjCpf`、`partiePersonType`、`partieCompeCode`、`partieBranchCode`、`partieNumber`、`partieCheckDigit`、`codeISPB` 等；其中 `partieCnpjCpf` 自 IN BCB nº 371、2023-05-02 起对支付交易强制（[原始 swagger](https://raw.githubusercontent.com/OpenBanking-Brasil/api-accounts/main/swagger.yaml)）。

**关键点：整个 API Accounts 2.5.1 规范中没有 `endToEndId`。** 我对原始 swagger 做了全文检索，没有该字段；交易级标识只有机构自己的 `transactionId`。这意味着：遵守标准的 Open Finance 账户流水响应，**不能**直接提供 Pix 的 `endToEndId`。

对比：Open Finance 的 **API Payment Initiation 5.0.0** 在支付请求/响应中确实有 `endToEndId`（[原始 swagger](https://raw.githubusercontent.com/OpenBanking-Brasil/api-payments/main/swagger.yaml)）。但那是“发起一笔支付”的 API，不是“读取账户已发生流水”的 API。

另外，在本次查阅的 Open Finance 规范中没有标准的“列出用户 Pix 密钥”端点；开源实验项目 `openfinance-br-mcp` 也把 `list_pix_keys` 标注为演示扩展，并明确它不是标准 Open Finance 端点（[GitHub](https://github.com/brunovicco/openfinance-br-mcp)）。这与 Registrato 是公民侧 Pix 密钥清单的定位一致。

#### Banco Central — API Pix

BCB 的 `pix-api` 规范（[仓库](https://github.com/bacen/pix-api)、[OpenAPI](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml)）定义：

- `EndToEndId`：字符串，`pattern: [a-zA-Z0-9]{32}`，长度 32，描述为 “EndToEndIdentification que transita na PACS002, PACS004 e PACS008”。
- `PUT /webhook/{chave}`：配置 Pix 接收通知；OAuth2 scope `webhook.write`；路径参数 `chave` 是 DICT 密钥。
- 回调：`POST {webhookUrl}/pix`，body `{"pix":[...]}`；每个 Pix 至少包含 `endToEndId`、`valor`、`horario`，可选 `txid`、`infoPagador`、`devolucoes[]`。`devolucoes[]` 含 `id`、`rtrId`、`valor`、`horario`、`status`。
- 规范明确：“Somente Pix associados a um txid serão notificados.” 也就是说，**只有带 `txid` 的收款（通常是 cobrança/charge）会触发 webhook；按密钥直接收到的普通 P2P Pix 不在通知范围**。
- 回调也会在退款达到最终状态（`DEVOLVIDO` 或 `NAO_REALIZADO`）时触发（[OpenAPI](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml)）。

**访问边界。** 这是 PSP 侧的 API：接收方要通过其 PSP/银行的 API Pix 实现来注册 webhook，OAuth2 需要 `webhook.write`。BCB 没有给普通个人一个“把任意 URL 注册为我的账户 webhook”的入口；能否使用取决于账户所在银行是否向该客户开放 API Pix 凭据（通常是对公/商户账户更常见）。这一点是对规范结构的推断，列为未完全确认。

#### 对 pixhist 的直接含义

- `POST /v1/ingest/open-finance` 在契约里接收的是 OFB Accounts API 的 `{"data":[…]}`，并期望每条有 `e2e_id`。**标准 OFB 账户流水没有这个字段**。这不是实现细节，而是规范事实。若照契约实现，只能：接受非标准的 `endToEndId` 扩展字段；或把 `transactionId` 当 surrogate（会破坏 `(e2e_id, account_id)` 身份和跨行去重）；或把该 connector 标为“需额外 e2e 来源”。这是契约需要澄清的缺陷。
- `POST /v1/hooks/{ingest_token}/pix` 模拟 BCB API Pix webhook 是合理的形状，但它只覆盖带 `txid` 的收款，不覆盖普通 P2P Pix；且依赖账户所在 PSP 开放 API Pix。不能把它宣传成“所有 Pix 都会来”。
- `e2e_id` 的 32 位格式与 BCB 规范一致；`D…` 退款 ID 也与 `rtrId` 示例一致。契约的 `^[ED][0-9]{8}[0-9]{12}[A-Za-z0-9]{11}$` 是对实际格式的合理收紧，但 BCB 的 `EndToEndId` schema 本身只要求 32 位字母数字，不强制首位 E/D；校验时应把 E/D 当作约定而非规范强制。

### 4.2 Pix 收据解析器与收据 API

| 项目 | 做什么 | 数据源/技术 | 是否提取 `endToEndId`？ | 可被 agent 使用？ | 价格/成熟度 |
|---|---|---|---|---|---|
| **jady-sm-godoi/Agente_extrator_dados_comprovantes_bancarios** | 巴西银行收据（PIX/TED/DOC）提取；PDF/图片 → 视觉 LLM → Pydantic JSON | Python 3.12、Agno、DeepSeek Vision（Groq fallback）、`pdf2image`/poppler（[GitHub](https://github.com/jady-sm-godoi/Agente_extrator_dados_comprovantes_bancarios)） | 没有专门的、经过校验的 `endToEndId` 字段；返回 `numero_controle`（最大 64 字符）、`valor`、`data_transacao`、`tipo`、`banco_origem`、`banco_destino`、`favorecido`。示例 `numero_controle` 是 12 位，不是完整 E2E（[GitHub](https://github.com/jady-sm-godoi/Agente_extrator_dados_comprovantes_bancarios)） | 是 Python 库/可集成 API，但不是 MCP 服务 | 开源；小项目；依赖外部视觉 API |
| **leandrossce/leitor_comprovante_pix_itau** | 专门解析 Itaú 的 Pix 收据布局 | 单文件 Python 布局解析（[GitHub](https://github.com/leandrossce/leitor_comprovante_pix_itau)） | 未在仓库说明中承诺；属于银行特定布局解析 | 否，代码片段级 | 1 star、1 commit；非常早期 |
| **kemboisre-ctrl/pix-receipt-parser** | 号称“10× 更快、无动态分配”的 Pix 收据解析 | C++/CMake；GPL-3.0 或商业双许可（[GitHub](https://github.com/kemboisre-ctrl/pix-receipt-parser)） | 未在 README 中说明 | 否 | 1 star、2 commits；无使用文档 |
| **Gateway Labs — Validador de E2E ID** | 上传收据截图，浏览器本地 OCR 提取 E2E，校验 32 位结构、ISPB、日期/时间 | 浏览器端 OCR；图片不上传（[工具页](https://gateway-labs.com/ferramentas/validador-e2e-pix)） | 是，提取并校验 32 位 E2E；明确提醒 OCR 会混淆 `0/O`、`1/l/I` 等 | 否，网页工具；无 API | 免费、无需注册；不是解析库 |
| **OpenPix — Receipt API** | 按 `endToEndId` 取 Pix 收据 | `GET /api/v1/receipt/:receiptType/:endToEndId`；`receiptType` 为 `pix-in`、`pix-out`、`pix-refund`（[文档](https://developers.openpix.com.br/docs/recibo/get-receipt-with-api)） | 是，URL 路径就是 E2E | 是 REST API，但只对 OpenPix 商户自己的交易 | 商业 PSP；按 OpenPix 账户/费率 |
| **open-pix-br/open-pix** | Pix 直接参与者（PSP） homologation 工具包；含 E2E 格式文档、E2E 生成器、QR 解析、SPI/DICT 脚本 | TypeScript/Node、k6、ICP-Brasil 证书（[GitHub](https://github.com/open-pix-br/open-pix)） | 是，生成/校验 E2E；不是收据解析器 | 脚本/Claude Code skill；面向 PSP 工程团队 | MIT；面向 homologation，不是消费级 |

**观察。** 收据解析领域是碎片化的：有银行特定布局解析、有视觉 LLM 提取、有浏览器 OCR 校验、有 PSP 的收据 API，但没有一个**维护良好、跨银行、以 `endToEndId` 为第一等字段、可直接给 agent 调用**的通用解析器。pixhist 的 receipt connector 有差异化空间，但必须自己处理多银行布局、OCR/文本层差异和 E2E 校验。

### 4.3 自托管财务工具与巴西银行导入

| 项目 | 做什么 | 数据源 | 暴露 `endToEndId`？ | Agent/导出 | 价格/许可 |
|---|---|---|---|---|---|
| **Actual Budget** | 自托管预算工具；支持链接银行（SimpleFIN、GoCardless、Pluggy.ai）和导入 CSV/QIF/OFX/QFX/CAMT；用 OFX 的 `id` 做去重（[文档](https://actualbudget.org/docs/transactions/importing/)） | Pluggy.ai（巴西 Open Finance）+ 文件导入 | 否。文档没有 E2E 字段；去重靠 OFX id 或日期/金额/收款人相似度 | 有本地 API；不是 MCP；可自托管 | 开源/免费（自托管） |
| **grana-mcp** | 本地、只读 MCP；个人/家庭财务；SQLite；支持 Meu Pluggy 或 OFX/CSV（含 Nubank 信用卡/账户 CSV 格式）；默认只把汇总发给 LLM（[GitHub](https://github.com/glkwolff/grana-mcp)） | Meu Pluggy（Open Finance）或 OFX/CSV | 否。工具是 `spending_summary`、`find_transactions` 等；没有 E2E 字段 | 是，MCP；数据在本地 SQLite | MIT；免费软件，用户自付 Pluggy（Meu Pluggy 个人免费） |
| **maurisilvestre/financas** | 自托管 PFM；Meu Pluggy 同步；Postgres；永久保留超过 Pluggy 12 个月的历史；Web App + MCP；AI 分类可选（[GitHub](https://github.com/maurisilvestre/financas)） | Meu Pluggy（Open Finance） | 否。文档没有 E2E 字段 | 是，MCP（10 读 + 8 写工具）；Web；本地 Postgres | MIT；免费软件 |
| **Botelho31/copiloto-financeiro** | 自托管、agent-first 的个人/家庭财务 copiloto；Pluggy 同步；MCP/Claude 优先；加密 SQLite（[GitHub](https://github.com/Botelho31/copiloto-financeiro)） | Pluggy（Open Finance） | 否 | 是，MCP + REST | 开源；免费软件 |
| **brunopedrazza/pluggy-mcp-server** | 自托管只读 MCP；Pluggy 数据；明确“没有 PIX、没有转账、没有支付”（[GitHub](https://github.com/brunopedrazza/pluggy-mcp-server)） | Pluggy（Open Finance） | 否 | 是，MCP；本地/私有网络 | MIT；免费软件 |
| **Vintém** | 自托管、多银行 Pix **网关**（收款侧），不是历史聚合；一个二进制、SQLite、MCP、Apache-2.0；Efí 生产验证，Inter/Sicoob/BB 适配器未在真实银行验证（[GitHub](https://github.com/vintemhq/vintem)、[官网](https://vintem.dev/)） | 银行 API Pix；mTLS；各银行适配器 | 收款/退款场景会接触 E2E，但产品不是“读取账户历史”的聚合器 | 是，`vintem mcp`；REST/SDK | Apache-2.0；免费，银行收自己的 Pix 费 |

**观察。** “自托管 + SQLite/Postgres + MCP + 巴西 Open Finance/OFX”这个组合已经存在（grana-mcp、financas、copiloto、pluggy-mcp-server），但它们的身份模型都是“交易描述 + 金额 + 日期 + 账户”，不是 E2E；也没有 git-log 式视图。Actual Budget 甚至已经通过 Pluggy 支持巴西 Open Finance。Vintém 证明“自托管、多银行、Pix 专用、MCP”有需求，但它是商户收款网关，不是个人历史账本。

### 4.4 MCP 服务器 / Agent 工具

| 名称 | 范围 | 数据源 | 公开 E2E？ | Agent 接口 | 价格 |
|---|---|---|---|---|---|
| **Meu Pluggy（Pluggy 官方）** | 个人数据钱包；50+ 机构；余额、交易、投资、身份、consent；API/MCP/CLI；个人可免费使用 | Open Finance + 直连 | 否（交易字段是 Pluggy 模型；`paymentData.referenceNumber` 只描述为机构提供的参考号，未命名为 E2E；见 [Pluggy 交易文档](https://docs.pluggy.ai/en/docs/products/transactions)） | REST API、MCP、CLI（[Meu Pluggy](https://meu.pluggy.ai/)） | 个人免费；通过 MeuPluggy connector 有 5 个活跃连接限制；商业 API 数据最低 R$ 2.500/月（[Pluggy 价格](https://pluggy.ai/precos)） |
| **Banco MCP** | 30+ 巴西银行；13 个工具（读为主，含断开连接）；托管服务 | Pluggy（Open Finance） | 否。工具文档没有 E2E 字段（[工具](https://raw.githubusercontent.com/douglac/banco-mcp/main/docs/ferramentas.md)） | MCP over HTTP `https://api.mcp.ai/banco` | 免费试用 10 问/24h；PF R$ 19,90–49,90/月；PJ R$ 99,90/月（[价格](https://raw.githubusercontent.com/douglac/banco-mcp/main/docs/precos.md)） |
| **Organizze MCP** | Organizze 账户数据；60 个工具（32 读 + 28 写）；OAuth；默认只读 | Organizze（含其 Open Finance 连接） | 否 | MCP `https://mcp.organizze.com.br/mcp`；REST API v2（[MCP](https://developers.organizze.com.br/remote-mcp.html)） | 含在 Organizze 订阅（R$ 39–79/月；[价格](https://www.organizze.com.br/planos/)） |
| **Pierre MCP** | 100+ 银行；账户、余额、交易、分期、同步 | Open Finance（[官网](https://pierre.finance/)） | 否 | MCP `https://pierre.finance/mcp`；REST（[MCP](https://docs.pierre.finance/api-services/mcp-server.md)） | 需有效订阅；Básico 免费/Pro R$ 39/Premium R$ 199（[计划](https://ajuda.pierre.finance/pt-BR/articles/16035183-quais-sao-os-planos-do-pierre)） |
| **Belvo MCPs** | 开发者 MCP（文档/代码，免费无账号）+ Data Access MCP（真实用户数据，需团队开通）；巴西银行/雇佣数据，墨西哥雇佣/财税 | Belvo Open Finance/数据源 | 未确认；公开 MCP 页面没有 E2E 字段 | MCP | MCP 本身不加价，按底层 API 调用计费（[Belvo](https://belvo.com/resources/mcps/)） |
| **CodeSpar MCP Dev LATAM** | 开源 MCP 目录；含 Pix BCB（18 工具）、Pluggy/Open Finance、Itaú/Bradesco/Santander/BB/Caixa/Sicoob/BTG 银行 server；面向企业业务操作 | 各 provider API/银行 API | Pix BCB server 可接触 API 的 E2E；但这是支付操作/商户场景，不是个人历史 | MCP（npm），MIT | 开源；各 provider 凭据/费用自理（[GitHub](https://github.com/codespar/mcp-dev-latam)） |
| **Lerian Matcher MCP** | B2B Pix 对账；把 BCB SPI 对账单、银行对账单、ledger 做匹配；以 E2E 为核心 | BCB SPI extract、银行、ledger | 是（明确以 `endToEndId` 为 key） | MCP `https://mcp.matcher.lerian.studio/mcp`；API-first | 企业销售；无公开价（[Matcher](https://matcher.lerian.studio/pix)） |
| **Vintém MCP** | 商户 Pix 收款：创建/查询/取消 charge、退款 | 银行 API Pix | 收款/退款场景接触 E2E；不是历史聚合 | MCP（stdio） | 免费/自托管（[GitHub](https://github.com/vintemhq/vintem)） |

**观察。** MCP 已经是巴西银行数据访问的“新默认”：官方（Organizze、Pierre、Meu Pluggy）、托管第三方（Banco MCP）、自托管开源（grana、financas、pluggy-mcp-server）、垂直 B2B（Matcher、Vintém）都在做。**但没有一个面向个人/公司的 MCP 把 `endToEndId` 作为第一等查询/导出字段。** 这是 pixhist 可以占据的位置。

---

## 5. 企业级多银行 Pix 对账产品

| 产品 | 做什么 | 数据源 | 公开 E2E？ | API / Agent | 价格 |
|---|---|---|---|---|---|
| **Lerian Matcher** | 把 BCB 的 SPI 对账单、银行对账单、企业 ledger 做 Pix 逐笔匹配；按标识、金额、日期、对手方匹配；异常有 owner/期限；审计可回溯；支持退款与原始交易关联 | BCB SPI extract、银行对账单、ledger（[Matcher](https://matcher.lerian.studio/pix)） | **是**。页面明确“A chave é o endToEndId, o identificador de cada Pix”；退款会与原始交易匹配 | MCP + API-first/多租户（[MCP 文档](https://docs.lerian.studio/en/products/matcher/mcp/matcher-mcp-overview)） | 企业销售；“Fale com engenharia”，无公开价（[Matcher](https://matcher.lerian.studio/pix)） |
| **DigitalPixHub** | 多银行 Pix 收款集成：一次 API 在 10 家银行（Sicoob、Itaú、Bradesco、BB、Inter、Banrisul、Santander、Sicredi、Caruana、C6）创建 charge；管理证书/mTLS；回调签名；轮询对账；12 个月日志；Enterprise 专属实例 | 银行 API Pix（mTLS/OAuth） | **是**。webhook body 明确含 `endToEndId`；`codExterno` 是商户自己的订单号 | REST + webhook + MQTT + FCM；未见 MCP | Essencial R$ 149/月（1.000 charges，2 银行）；Crescimento R$ 449/月（5.000，5 银行）；Escala R$ 1.290/月（25.000，无限银行）；Enterprise 定制（[官网](https://www.digitalpixhub.com/)） |
| **Dattos** | 后台 Pix 对账：Core Banking 与 Core Pix 之间、Pix 发送/接收、退款、MED、费率等；每天百万级记录；异常管理 | Core Banking、Core Pix、内部系统 | 未在公开页面明确字段；页面没有写 `endToEndId`，只写“Pix 交易”/“Core Pix” | 平台/演示；未见公开 API/MCP 文档 | 企业销售；预约演示（[Dattos](https://www.dattos.com.br/solucoes/conciliacoes-de-pix/)） |
| **Celcoin** | Pix API/PSP 基础设施：`POST /v2/cob` 创建 charge、webhook、对账；用 `txid` 标识订单、`endToEndId` 标识支付系统交易；webhook 至少一次，需幂等/去重；支持轮询/对账单兜底；MED 调整保留原始 E2E 关联 | 银行/PSP、ledger、Open Finance（作为读取/兜底） | **是**。文章明确：`txid` 是订单标识，`endToEndId` 是 SPI 的唯一交易标识，32 字符，用于审计/MED；webhook 同时返回两者 | REST API；未见 MCP | 商业；联系销售（[Celcoin 文章](https://celcoin.com.br/articles/api-pix-conciliacao-bancaria-fintechs/)） |
| **Tecnospeed PlugPix** | 面向 ERP/软件公司的 Pix 收款 API：一次 JSON 集成 40+ 银行；QR Code、boleto híbrido、webhook 实时确认、自动对账、NF-e 注册；沙箱 | 银行 API Pix | 未在页面明确；页面强调 `txid` 唯一追踪，未提 `endToEndId` | REST + webhook；未见 MCP | 销售报价（[PlugPix](https://tecnospeed.com.br/plugbank/api-pix/)） |
| **Conta Azul** | ERP 的 Open Finance 银行 feed：PJ 账户（至少 C6、Inter）自动导入流水，D-2 可用；用于 ERP 内对账；支持 consent 过期后重授权 | Open Finance | 未在文档中暴露；文章没有 E2E 字段 | ERP 内使用；未评估面向 agent 的公开 API | 订阅制；未评估具体价格（[C6 帮助](https://ajuda.contaazul.com/hc/pt-br/articles/43850899573261-Open-Finance-como-autorizar-a-integra%C3%A7%C3%A3o-com-C6-Bank)、[Inter 帮助](https://ajuda.contaazul.com/hc/pt-br/articles/46018721909517-Open-Finance-como-autorizar-a-integra%C3%A7%C3%A3o-com-Inter)） |

**观察。** 这些产品的共同点是：**对账对象是“自己的账本/自己的收款”**，不是“一个 CPF/CNPJ 在所有银行的全部 Pix 历史”。Matcher 是最接近 `endToEndId` 主键对账的，但它的客户是 IP/银行，输入是 SPI/银行对账单和 ledger；DigitalPixHub/Celcoin/Tecnospeed 是商户收款/PSP 场景；Dattos 是机构后台；Conta Azul 是 ERP 的多银行 feed。它们证明 E2E 对账在 B2B 是真实需求，但没有覆盖“个人/公司跨所有账户的历史账本 + git-log + agent 导出”。

---

## 6. 横向对比：能力矩阵

| 能力 | 谁已经有 | 谁没有/不足 |
|---|---|---|
| 一个界面看多家银行账户 | Santander、Bradesco、Itaú、Nubank；Mobills、Organizze、Oinc、Pierre、Kinvo；Pluggy/Meu Pluggy | 不是差异化；且多数只覆盖部分银行 |
| 看/导入他行完整流水 | Santander（完整历史）、Bradesco（movimentações）、Organizze/Mobills/Oinc/Pierre（交易导入） | Itaú/Nubank 公开描述主要是余额；历史深度受 consent/12 个月限制 |
| 交易数据给 AI agent | Organizze（MCP 60 工具）、Pierre（REST/MCP）、Meu Pluggy（API/MCP/CLI）、Banco MCP、grana/financas/copiloto、CodeSpar、Belvo | 已是基线；pixhist 需要至少等价的 MCP/agent 表面 |
| 以 `endToEndId` 为主键 | Lerian Matcher（B2B 对账）；DigitalPixHub/Celcoin/OpenPix（商户收款/收据）；BCB API Pix（支付系统规范） | 消费级 PFM、银行 App、Registrato、OFB Accounts API 都没有 |
| 跨行同一笔 Pix 去重 | 理论上只有拿到 E2E 的系统（Matcher、商户 PSP） | 普通 OFB 聚合器只能靠日期/金额/描述启发式，容易错 |
| 退款与原交易关联 | Matcher、Celcoin（MED/退款保留原 E2E）、pixhist 契约用 `rtrId` + `refund_of` | 普通 PFM 通常把退款当普通入账 |
| 自托管 + SQLite/Postgres | Actual Budget、grana-mcp（SQLite）、financas（Postgres）、copiloto、Vintém（SQLite） | 没有一个是“E2E-first 的 Pix 历史” |
| Git-log 式历史视图 | 未发现 | pixhist 的 `short_id`/`/v1/log` 是空白点 |
| 面向 agent 的只读 token + OpenAPI + agent manifest | Organizze/Pierre/Pluggy 有 API/MCP，但没有 E2E 导出 | pixhist 的 `/v1/agent` + `/v1/export` 可以差异化，但需要 MCP 桥接 |
| Android 客户端 | 所有消费级产品都有 App；银行 App 也有 | 没有“自托管 Pix 历史”的 Android 客户端 |
| 同一 CPF/CNPJ 的严格约束 | pixhist 契约 | 多数 PFM 允许家人/他人账户（Organizze 明确允许）；不是市场默认 |

---

## 7. 无法从一级来源确认的点

以下内容在本次调研中没有得到可核实的公开字段/文档，已在上文标注为未确认：

1. **消费级 App 内部是否保存 `endToEndId`。** 只核对了公开导出/API；内部数据库可能保存，但没有公开证据。Mobills/Oinc/Kinvo 没有公开字段级 API。
2. **Mobills 当前真实价格。** `https://www.mobills.com.br/pricing/` 仍显示 R$ 99,90/年，但页面元数据是 2021 年；App 内购/新套餐可能不同。本文按页面记录，未验证 2026 年实际扣费。
3. **Kinvo 当前真实价格和交易同步范围。** 支持文章显示 R$ 179,90/年（12x R$ 19,90），但没有日期；Kinvo 主要是投资整合，是否导入活期 Pix 流水没有找到明确字段说明。
4. **Pierre API 需要哪一档订阅。** 文档只说“requires active subscription”，没有说 Básico 是否可用 API/MCP。
5. **Oinc 是否有导出/API。** 官网和帮助页没有找到；不能排除 App 内有隐藏导出。
6. **Belvo MCP 是否暴露 E2E。** 公开 MCP 页面没有字段说明；其底层交易 API 的 E2E 能力未核实。
7. **Dattos 是否使用 `endToEndId`。** 页面只写 Pix/Core Pix 对账，没有字段级说明；不能因为它是 Pix 对账就假定使用 E2E。
8. **Registrato 报告的文件格式/是否存在内部 API。** 只确认了网页登录和报告内容；没有找到公开 API 文档。PDF/CSV 导出能力未核实。
9. **银行 App 是否在交易详情里显示 E2E。** 公开功能介绍没有字段说明；需要真实 App 抓包/截图才能确认。
10. **API Pix webhook 在各银行的可用性。** 规范是 PSP 侧；具体某家银行是否给个人/对公客户开放 API Pix 凭据、是否允许自定义 webhook URL，因银行而异，未逐家验证。
11. **OFB 生产数据中 `paymentData.referenceNumber` 是否等于 E2E。** Pluggy 文档只说是机构提供的参考号/“PIX Identifier”，没有承诺就是 `endToEndId`；覆盖范围也受 connector 限制。
12. **Actual Budget 的 Pluggy 同步在巴西的覆盖度。** 文档说支持 Pluggy.ai，但没有列出巴西机构/字段；E2E 不存在。
13. **Conta Azul 的 Open Finance 覆盖银行全集和价格。** 只核对了 C6、Inter 的帮助页；没有找到完整银行清单/价格表。
14. **`endToEndId` 首位是否严格 E/D。** BCB schema 只要求 32 位字母数字；E/D 是实际约定（Celcoin、Gateway Labs 均这样描述），但规范没有强制前缀。pixhist 的校验应允许规范内的其他 32 位值，或明确只接受实际约定格式。

---

## 8. Implications for pixhist

### 8.1 契约层面的硬问题（需 coordinator 决策）

1. **`POST /v1/ingest/open-finance` 的 E2E 假设不成立。** OFB Accounts 2.5.1 的 `AccountTransactionsData` 没有 `endToEndId`，只有机构级 `transactionId`（[规范](https://raw.githubusercontent.com/OpenBanking-Brasil/api-accounts/main/swagger.yaml)）。按契约，Pix 条目的身份是 `e2e_id`；标准 OFB 响应无法构造合法条目。必须选一条路：
   - 只接受带非标准 `endToEndId` 扩展的 OFB 响应（规范没有，需确认实际银行是否提供）；
   - 把 OFB 条目存为“未匹配/待补 E2E”的独立状态（需要 schema/契约扩展）；
   - 把 `transactionId` 当 surrogate，但这会破坏“E2E 是 commit sha”的核心隐喻，也会让 receipts/API Pix 去重失效。
   建议：在契约中明确 `open_finance` connector 的输入必须额外携带 `e2e_id`，或者把该 connector 降级为“enrichment/对账辅助”，不承诺独立创建 Pix 条目。
2. **`bcb_pix_webhook` 只覆盖带 `txid` 的 Pix。** BCB 规范明确“Somente Pix associados a um txid serão notificados”（[规范](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml)）。普通 P2P Pix（按密钥收款、无 txid）不会触发。契约若把它当作通用入账 connector，会漏掉大量个人 Pix。
3. **`bcb_pix_webhook` 是 PSP 侧接口。** 它需要 OAuth2 `webhook.write` 和 PSP/银行的 API Pix 凭据；不是所有个人账户都能用。建议在文档中写清：该 connector 适用于有 API Pix 凭据的账户（通常对公/商户），个人账户优先用 receipt/canonical push。
4. **`pagador` 字段不是 BCB webhook 的标准字段。** BCB 的 `Pix` schema 有 `infoPagador`（自由文本），没有结构化的 `pagador`。契约把 `pagador?` 写成可选没问题，但实现不应依赖它。
5. **E2E 格式校验不要过度收紧。** BCB `EndToEndId` 只要求 32 位字母数字；E/D 前缀是实际约定。契约的 regex 可以作为“期望格式”，但应允许规范内的 32 位值，否则未来可能误拒。

### 8.2 产品定位

6. **不要和“看所有账户”竞争。** Santander/Bradesco/Itaú/Nubank 和 Mobills/Organizze/Oinc/Pierre 已经免费或低价提供聚合视图；pixhist 的差异不在“多一个仪表盘”。
7. **把 E2E 做成第一等公民。** 现有 PFM 和银行 App 都不给用户看 `endToEndId`；pixhist 应让 E2E 可搜索、可复制、可作为 URL/短 ID、可在日志里显示。短 ID + git-log 是强有力的产品语言。
8. **把“同一 CPF/CNPJ”做成信任特性。** 多数 PFM 允许家人/他人账户；pixhist 的 same-owner 约束对“公司审计/个人取证”更有价值。应在 UI 和文档中解释为什么拒绝 `holder_mismatch`。
9. **不要承诺“完整历史”来自 Open Finance。** 12 个月窗口、consent 期限、App 不回溯都是现实。pixhist 应提供导入器（OFX/CSV、Mobills XLS、Organizze 备份表、Pluggy/Meu Pluggy JSON、收据）来补历史，并把“历史深度”作为可见指标。
10. **收款侧和付款侧要分开叙事。** API Pix webhook 适合商户/对公收款；个人账户的 P2P Pix 更适合收据/分享面板/手工/银行导出。不要把两者混成一个“所有 Pix 自动同步”的承诺。

### 8.3 数据与工程

11. **收据解析要跨银行，且要能校验 E2E。** 现有解析器要么银行特定、要么只返回金额/日期、要么只做结构性校验。pixhist 应：
    - 优先文本层（PDF/plain），再做 OCR（图片）；
    - 把 `e2e_id`、金额、日期作为必需字段；解析不到就 `422 unparseable_receipt`；
    - 保留 `raw`，允许人工修正；
    - 对 `0/O`、`1/l/I` 等 OCR 混淆做校验/提示；
    - 用 `(e2e_id, account_id)` 去重，收据与 API/OFB 条目合并时只填 null 字段。
12. **退款要保留 `rtrId` 和原交易链接。** 现有 PFM 通常把退款当普通入账；pixhist 的 `kind=refund` + `refund_of` 是差异化。API Pix 的 `devolucoes[].rtrId`、Celcoin 的 MED 关联都证明这是真实需求（[BCB 规范](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml)、[Celcoin](https://celcoin.com.br/articles/api-pix-conciliacao-bancaria-fintechs/)）。
13. **OFB connector 需要“未匹配队列”。** 如果 OFB 条目没有 E2E，不能直接拒绝全部（会丢数据），也不能伪造 E2E。建议存为 `source=open_finance` 的待匹配记录，用日期/金额/对手方/描述去匹配已有 E2E 条目；匹配后再合并。但这需要契约允许“无 E2E 的临时条目”，目前没有。
14. **接入 Pluggy/Meu Pluggy 作为可选 connector。** 这是最快获得多银行覆盖的方式；但 Pluggy 交易 API 最多 12 个月，且没有一等 E2E。可以作为 enrichment/余额/对手方信息的来源，不能作为 E2E 主键来源。
15. **考虑 MCP 桥接。** 现有竞品已经有 MCP；pixhist 的 `/v1/agent` + `/v1/export` 很好，但 agent 生态更习惯 MCP。可以做一个薄的 MCP server，把 `pixhist` 的只读 endpoints 暴露为 tools（list/search/summary/log/export），复用 `phk_read_` token。
16. **SQLite 单文件是强卖点。** 现有 SaaS 不给你数据库；自托管工具给 SQLite/Postgres，但不是 Pix 历史。pixhist 的 `sqlite3 pixhist.db "select * from pix"` 可以直接作为“数据可带走”的证明。
17. **Android 的 share-sheet 收据入口是差异化。** 现有 PFM 需要登录银行或导入文件；从银行 App 分享收据到 pixhist 是低摩擦入口，尤其适合 P2P Pix。注意：银行收据的 e2e 有时只在“更多详情”里，解析器要处理。

### 8.4 商业与合规

18. **价格锚点。** 消费级 PFM 大约 R$ 39–199/月；自托管开源工具免费；B2B 对账是企业销售。pixhist 若自托管，最合理是开源/免费 + 托管便利版；不要按“数据访问”收费，否则会被 Meu Pluggy 免费个人版和开源 MCP 夹击。
19. **合规叙事。** Open Finance 的 consent 最长 12 个月、可撤销；Registrato 需要 gov.br 2FA；收据含个人数据。pixhist 应明确“用户自己的数据、自己托管、可删除”，并把 `DELETE /v1/owner` 的彻底删除作为卖点。具体 LGPD 结论请以 ResLgpd 的报告为准。
20. **不要做“所有银行自动同步”的营销。** 覆盖银行数、是否支持 PJ、是否需要 API Pix 凭据、是否只能收据导入，都应按 connector 明确列出；否则会与 Mobills/Organizze 的覆盖对比中失信。

---

## 9. 诚实结论：pixhist 概念中哪些已经存在，哪些不存在

### 已经存在（pixhist 不能声称是首创）

- **跨行账户聚合**：Santander、Bradesco、Itaú、Nubank 的 App 已经能在自家 App 里看别家账户/流水；Mobills、Organizze、Oinc、Pierre、Kinvo 通过 Open Finance 做同样的事（[Santander](https://www.santander.com.br/blog/para-voce/integre-outros-bancos-novo-app-santander/)、[Bradesco](https://banco.bradesco/cidadania-financeira/educacao-financeira/simuladores-jogos-e-ferramentas/meus-bancos/)、[Mobills](https://mobills.zendesk.com/hc/pt-br/articles/17287679665563-Como-integrar-sua-conta-banc%C3%A1ria-no-Mobills-via-Open-Finance-e-d%C3%BAvidas-frequentes)、[Organizze](https://ajuda.organizze.com.br/hc/pt-br/articles/34229891699475-Web-Conex%C3%A3o-Banc%C3%A1ria-O-que-%C3%A9-a-Conex%C3%A3o-Banc%C3%A1ria-no-Organizze)）。
- **AI agent 访问银行数据**：Organizze MCP（60 工具）、Pierre REST/MCP、Meu Pluggy API/MCP/CLI、Banco MCP、grana-mcp、financas、copiloto、CodeSpar、Belvo（[Organizze](https://developers.organizze.com.br/remote-mcp.html)、[Pierre](https://docs.pierre.finance/api-services/mcp-server.md)、[Meu Pluggy](https://meu.pluggy.ai/)、[Banco MCP](https://github.com/douglac/banco-mcp)）。
- **Pix 密钥清单**：Registrato 的 Chaves Pix 报告，含当前密钥、绑定账户、状态、已删除密钥历史；免费、权威（[BCB](https://www.bcb.gov.br/meubc/relatorio_chaves_pix)、[FAQ](https://www.bcb.gov.br/meubc/faqs/s/relatorio-de-chaves-pix1)）。
- **以 E2E 对账**：Lerian Matcher 以 `endToEndId` 对 SPI/银行/ledger 做 B2B 对账；DigitalPixHub、Celcoin、OpenPix 在商户收款/收据场景使用 E2E（[Matcher](https://matcher.lerian.studio/pix)、[DigitalPixHub](https://www.digitalpixhub.com/)、[Celcoin](https://celcoin.com.br/articles/api-pix-conciliacao-bancaria-fintechs/)）。
- **自托管 + SQLite/Postgres + MCP**：grana-mcp、financas、copiloto、pluggy-mcp-server、Actual Budget、Vintém 已经证明这个组合可行（[grana](https://github.com/glkwolff/grana-mcp)、[financas](https://github.com/maurisilvestre/financas)、[Vintém](https://github.com/vintemhq/vintem)）。
- **收据解析/校验**：有银行特定解析器、视觉 LLM 提取器、浏览器 OCR 校验器、PSP 收据 API（[jady](https://github.com/jady-sm-godoi/Agente_extrator_dados_comprovantes_bancarios)、[Gateway Labs](https://gateway-labs.com/ferramentas/validador-e2e-pix)、[OpenPix](https://developers.openpix.com.br/docs/recibo/get-receipt-with-api)）。

### 不存在（或没有找到成熟产品）

- **一个自托管、按一个 CPF/CNPJ 汇总、以 `endToEndId` 为主键的 Pix 历史账本。** 没有找到任何消费级 PFM、银行 App、开源项目或 MCP 同时满足这四点。
- **append-only + git-log 式的 Pix 历史**：`short_id`、`/v1/log`、`refund_of`、同一 E2E 在自有两账户之间的双向记录——没有先例。
- **跨行同一笔 Pix 的去重与退款关联**：OFB 聚合器没有 E2E，只能靠启发式；B2B 对账有 E2E，但不面向个人/公司的全量账户历史。
- **`endToEndId` 的 agent 导出**：现有 MCP/API 给的是机构交易 ID/描述/金额；没有“按 E2E 查询、导出、打印 git log”的个人数据服务。
- **自托管 Pix 历史的 Android 客户端**：消费级 App 很多，但都绑定 SaaS；没有开源自托管的后端 + APK 组合。
- **一个可靠的、跨银行的、以 E2E 为第一等字段的收据解析器**：现有工具要么银行特定、要么不提取完整 E2E、要么只做结构校验。
- **一条能从所有银行自动获得全部 E2E 的通道**：OFB Accounts API 没有 E2E；Registrato 没有交易；API Pix webhook 只覆盖带 txid 的收款且是 PSP 侧；收据是一笔一笔的。**这是 pixhist 最需要诚实面对的现实：数据获取比 UI/存储难得多。**

**一句话。** pixhist 的“聚合视图 + AI 导出”部分已经被市场充分覆盖；真正新的、也真正难的是“以 Pix 系统级 ID 为身份、跨所有账户、可自托管、可审计的 append-only 历史”。如果能把 E2E 的获取/匹配/退款关联做实，它就不是“又一个 PFM”；如果做不到，它很容易退化成“带 git 皮肤的另一个账单聚合器”。
