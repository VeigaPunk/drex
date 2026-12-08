# BRB（Banco de Brasília）— DREX 银行接入侦察

Research date: **2026-12-07**. 对仓库只读；未使用任何 BRB 客户凭据。
主要来源：BRB 官网（`novo.brb.com.br`）、BRB《Carta de Serviços ao Cidadão》PDF、Open Finance Brasil 官方参与者目录、BRB 的 Open Finance discovery 文档、Open Finance Brasil Accounts API 2.5.1 规范、Pluggy/Openi 的公开覆盖页面、Kobana/FinanceiroAI 的公开集成页面，以及两份公开的 BRB Pix 收据样本。每条事实都带来源 URL；未能确认的内容集中在 [Unverified](#unverified)。

At a glance:

| 问题 | 结论 |
|---|---|
| 机构 | **BRB - Banco de Brasília S.A.**，ISPB **00000208**，CNPJ **00.000.208/0001-00**，código FEBRABAN/COMPE **070** |
| 客群 | **个人 + 企业**（MEI、Eireli、EI、LTDA），并有政府/公务人员业务 |
| BCB API Pix（收款侧） | **没有公开 API Pix**；官方服务说明写明 Pix 只在 App 内使用。私有/伙伴 API 是否存在未确认 |
| Webhook | 没有公开的 BCB `PUT /webhook/{chave}` / `POST .../pix`；无公开 mTLS、IP allowlist、header token 或 HMAC 细节 |
| 收款列表 | 没有公开 `GET /pix`；Open Finance 的 transactions 可列出 PIX 收款，但**不含 endToEndId** |
| 发出的 Pix | 没有发送/转账 API，也没有状态 webhook；Open Finance 可列出 PIX 支出历史（12 个月），但只有 `transactionId`，不是 e2e |
| Statement API | 没有面向账户持有人的公开 statement API；唯一程序化路径是 Open Finance Accounts API |
| 收据 | App 生成 **PDF** 收据，e2e 标签是字面量 **`ID`**（不是 “ID da transação”）；公开样本存在 |
| Open Finance | **是 accounts 数据 transmitter**（roles CONTA/DADOS/PAGTO）；Pluggy 与 Openi 均覆盖 PF/PJ |
| 最佳路径 | 个人/企业都走 Open Finance（Pluggy 817/818 或 Openi）+ 收据确认 e2e；没有银行 API Pix 可接 |

**JSON 口径（重要）**：`api_pix`、`sent_pix`、`statement_api` 三个对象描述的是**银行自己的公开 API**。BRB 没有公开 API Pix，也没有公开的银行 statement API，所以这些对象里的 `offered`/`api`/`webhook`/`received_list`/`sandbox`/`can_list_history` 取 `no`，无法判定的字段取 `unknown`。**Open Finance 的能力不混入这三个对象**：它单列在 `open_finance`，字段与窗口见 §4 和 §6。`api_pix.who = unknown` 也是指“API Pix 的可用客群”，不是指 Pix 服务本身；Pix 服务对 PF/PJ 都可用。

## 1. 身份

- 官方参与者表（仓库快照 `server/data/participants.json`）只有一行 BRB：
  `00000208` / `BRB - BCO DE BRASILIA S.A.` / short name `BRB`。这是账户持有人实际开户的 Pix 参与者。
- BRB 官网页脚给出葡萄牙语法定名与 CNPJ：
  **“Razão Social: BRB - Banco de Brasília SA | CNPJ: 00.000.208/0001-00”**
  （<https://novo.brb.com.br/pix-3/>）。
- Open Finance 官方目录给出同一实体的 `OrganisationName` **`BRB - BCO DE BRASILIA S.A.`**、
  `LegalEntityName` **`BRB - BANCO DE BRASILIA S.A.`**、`RegistrationNumber`
  **`00000208000100`**、`RegistrationId` **`00000208`**、状态 `Active`、规模 `S3/S4/S5`
  （<https://data.directory.openbankingbrasil.org.br/participants>；可浏览版
  <https://web.directory.openbankingbrasil.org.br/participants>）。
- **COMPE/FEBRABAN 070**：Kobana 的 BRB 页面写 “Código FEBRABAN: 070”
  （<https://www.kobana.com.br/integracoes/bancos/brb>）；公开的 BRB 收据/票据样本也出现
  “BANCO 070”。这不是 ISPB；ISPB 仍是 `00000208`。
- **没有第二个 BRB 集团的 Pix ISPB**：在 `server/data/participants.json` 中搜索
  `BRB|BRASILIA|BRASÍLIA|CARTÃO BRB|BRBPAY|MILLENIUM|NAÇÃO` 只命中 `00000208` 一行。
  `CARTÃO BRB S.A.` / `BRBPAY` 是收单/商户品牌（其合同见
  <https://novo.brb.com.br/wp-content/uploads/2026/04/13.-Termo-de-Adesao-Sistema-BRBPAY.pdf>），
  不是另一个存款账户发行方。
- **Nação BRB FLA** 不是第二个 ISPB：Open Finance 目录在同一 `OrganisationId`
  `effb6cae-e6d6-5f0b-8f31-ee7922850300` 下有第二个 authorisation server，
  `CustomerFriendlyName` **`Nação BRB FLA`**，issuer `https://api.nacaofla.linaob.com.br`；
  它是同一机构下的联名品牌/账户线，不是独立银行（同上目录；Pluggy 也把它列为独立 connector 985，
  见 §6）。
- **客群：个人 + 企业，两者都为 true。**
  - 个人：官网“Para você”有 `Conta Corrente`、`Conta Salário` 等
    （<https://novo.brb.com.br/para-voce/contas/conta-corrente/>、
    <https://novo.brb.com.br/para-voce/contas/conta-salario/>）；Carta de Serviços 写明 PF
    开户可在网点、`aplicativo BRB Conta` 和 `aplicativo BRB Mobile`
    （<https://novo.brb.com.br/wp-content/uploads/2021/10/Carta-de-Servicos-ao-Cidadao-BRB.pdf>）。
  - 企业：PJ 账户页明确 “Disponível para: MEI, Eireli, EI e LTDA”；可到网点开户，MEI 可通过
    App 开户；开户需 CNPJ、公司设立文件、营收证明、合伙人证件等
    （<https://novo.brb.com.br/para-sua-empresa/conta-corrente/>）。
  - 政府/公务人员：官网另有 `Serviços ao Cidadão`、`Conta Salário`、`Depósito Judicial`
    （含 “PIX Judicial”）等页面
    （<https://novo.brb.com.br/servico-de-informacao-ao-cidadao/>、
    <https://novo.brb.com.br/para-voce/contas/conta-salario/>、
    <https://novo.brb.com.br/para-voce/contas/servicos/depositos/deposito-judicial/>）；本报告
    不把它单列为 JSON segment，因为个人/企业两个布尔值已覆盖账户持有人类型。
- Pix 参与状态：Open Finance 目录 Flags 写明 **“Obrigatório no arranjo Pix”**、
  **“Homologada no Pix Tester”**、**“Habilitada para Iniciação de Pagamento”**；同时记录
  **“Índice de disponibilidade do Pix: C”**（目录未解释 C 的量表，见 Unverified）。

## 2. Banco Central API Pix（收款侧）

### 2.1 是否提供：没有公开 API Pix

BRB 的官方 Pix 服务说明（面向客户的服务描述，不是开发者文档）写得很直接：

> “O acesso ao Pix é disponibilizado **exclusivamente no aplicativo Banco BRB**.”
> “Atualmente o serviço de Pix é oferecido de forma **gratuita** para os clientes BRB.”
> 执行时限 40 秒；交易查询“é feita pelo próprio aplicativo”。
> — <https://novo.brb.com.br/pix-3/>（同一文本也见 <https://novo.brb.com.br/pix-2-2/>）

2021 年版《Carta de Serviços ao Cidadão》用同样措辞：“O acesso ao PIX é disponibilizado
**exclusivamente no aplicativo BRB Mobile**”，并写明免费
（<https://novo.brb.com.br/wp-content/uploads/2021/10/Carta-de-Servicos-ao-Cidadao-BRB.pdf>，
Pix 小节，PDF 第 20 页）。

三条独立的市场证据与之一致：

- **Kobana**（银行集成/ERP 厂商）的 BRB 页面明确列出：
  “**Conexão API: Não disponível**” / “**Conexão EDI: Disponível**”，最后更新 **Janeiro 2026**；
  可用功能只有 “Boletos Registrados” 通过 CNAB 文件
  （<https://www.kobana.com.br/integracoes/bancos/brb>）。
- **FinanceiroAI** 的 BRB 页面写 “**Não há integração direta com o BRB hoje**”，并在功能表中把
  “Extrato importado direto da API” 标为 **Não**；“O caminho é exportar o arquivo do app ou do
  internet banking”（<https://financeiro.ai/integracoes/bancos/brb>）。
- **没有公开开发者门户**：`developers.brb.com.br`、`developer.brb.com.br`、`dev.brb.com.br`、
  `apis.brb.com.br`、`openbanking.brb.com.br`、`api-pix.brb.com.br`、`sandbox.brb.com.br` 均为
  NXDOMAIN（2026-12-07 本机 DNS 查询）。`pix.brb.com.br` 解析到一个 2020 年的 Webflow
  “Página não encontrada” 页面，不是 API。

Open Finance 官方目录也为 BRB 的两个 authorisation server 记录
`DeveloperPortalUri: null`（同上目录），进一步说明没有公开的开发者门户。

**重要限定：BRB 并非完全没有集成能力，只是没有 Pix API。** BRB 的 `Cobrança BRB`
（boleto）页面明确写：客户可以用 `Cobrança Web BRB` 或自有系统发单，后者 “com possibilidade
de comunicação por meio de **arquivo ou API (webservice)**”，并宣传 “Emissão e registros de
boletos de forma instantânea (**via webservice**)”
（<https://novo.brb.com.br/para-sua-empresa/pagamentos-e-recebimentos/cobranca-bancaria/>）。
该 webservice 的入口域 `cobranca.brb.com.br` / `cobrancaweb.brb.com.br` 解析到
`200.11.28.188`，2026-12-07 22:57（本地）访问 <https://cobranca.brb.com.br/> 返回
“**SITE INDISPONÍVEL** … horário de funcionamento 05h às 22:45”，即站点只在营业时段开放。公开材料里没有该 webservice 的
OpenAPI/manual，只有“通过关系经理/合同获取”的路径；它处理 **boleto**，不处理 Pix，因此不能
用来拿 e2e 或 Pix 明细。

**唯一一个“像 API”的公开入口**是 `api.brb.com.br`：

- 它的 OIDC discovery 是真实存在的：issuer `https://api.brb.com.br`，授权端点
  `https://api.brb.com.br/auth/oauth/v2/authorize`，token 端点
  `https://api.brb.com.br/auth/oauth/v2/token`；grant types 含 `client_credentials`，
  token 端点认证方式含 `private_key_jwt`、`tls_client_auth`、`self_signed_tls_client_auth`，
  并声明 `tls_client_certificate_bound_access_tokens: true`
  （<https://api.brb.com.br/.well-known/openid-configuration>）。
- 但授权页标题是 **“BRB - Parceiros”**，正文只有 **“Não autorizado!”**；其静态资源来自
  `plataforma-de-investimento`（<https://api.brb.com.br/auth/oauth/v2/authorize>）。
- 它的 `service_documentation` 指向
  `https://api.brb.com.br/apidocs/auth/oauth/v2/swagger`，该 URL 被 WAF 以
  “**Request Rejected**” 拦截（HTTP 200、246 字节的拦截页）；`/openapi.json` 返回
  `500 - Internal Server Error`。
- discovery 的 `scopes_supported` 只有 `openid`、`email`、`profile`、
  `openid_client_registration`，**没有任何 Pix scope**。

因此：**没有公开的 BRB API Pix（`/cob`、`/cobv`、`/pix`、`/webhook/{chave}`、`GET /pix`）**。
本结论是“无公开 API Pix”，不是“BRB 永远不可能有私有 API”；`api.brb.com.br` 伙伴网关是否
在私有合同下转售 Pix API，无法从公开材料确认，列入 Unverified。

### 2.2 谁能用、凭据、OAuth scopes、证书、sandbox

- **API Pix：不适用。** 没有公开的申请入口、scope 列表、证书要求或 sandbox。因此 JSON 的
  `api_pix.who` 为 `unknown`；这不是说 Pix 服务只对某类客群开放——官方 Pix 服务本身面向
  “clientes do Conglomerado BRB … e ao cidadão comum”，入口只有 App
  （<https://novo.brb.com.br/pix-3/>）。
- **对公/个人客户能做的 Pix**：App 内发送/接收；企业批量付款走 BRB Banknet 的文件/批次
  （工资、供应商、TED、boleto），不是 API，见 §3。
- **sandbox：没有。** BRB 没有公开的开发者门户或 sandbox；Open Finance 目录对 BRB 的两个
  authorisation server 都记 `DeveloperPortalUri: null`
  （<https://data.directory.openbankingbrasil.org.br/participants>），官方 Pix 服务页也只给
  App 入口（<https://novo.brb.com.br/pix-3/>）。因此 `api_pix.sandbox = "no"` 指的是**没有公开
  sandbox**，不是“BRB 内部没有测试环境”。
- **如果未来拿到私有 API**：需要向 BRB 关系经理/伙伴团队索取合同与技术手册；公开材料没有
  任何 scope、证书 CA、token 有效期或 sandbox 信息。不要把 Open Finance 的
  `private_key_jwt`/ICP-Brasil 配置误当成 API Pix 的配置（它们是两套东西，见 §6）。

### 2.3 Webhook

**没有公开的 BCB Pix webhook。**

- 没有公开的 `PUT /webhook/{chave}`、`GET /webhook/{chave}`、`DELETE /webhook/{chave}` 或
  `GET /webhook` 文档。
- 没有公开的 callback URL 形状（标准是 `{webhookUrl}/pix`），因此也没有可记录的 mTLS CA、
  IP allowlist、header token 或 HMAC。依据同 §2.1：官方 Pix 服务页只描述 App 内发起/查询
  （<https://novo.brb.com.br/pix-3/>），Kobana 明列 “Conexão API: Não disponível”
  （<https://www.kobana.com.br/integracoes/bancos/brb>），Open Finance 目录的
  `DeveloperPortalUri` 为 null
  （<https://data.directory.openbankingbrasil.org.br/participants>）。
- 官方 Pix 服务说明只说交易查询在 App 内完成
  （<https://novo.brb.com.br/pix-3/>），没有“事件通知/回调”概念。

规范层面的重试/退避/超时/事件 id 也不适用：没有公开 API，就没有 BRB 的 retry 契约可记录
（BCB 通用规范本身也不定义 retry，见 `docs/CONNECTORS.md` §4.4）。**结论：不要为 BRB 建
webhook 端点。** 如果将来 BRB 提供私有 API Pix，回调认证必须以
BRB 的手册为准；本报告不能从 BCB 的通用规范替它补全。

### 2.4 与标准 callback body 的偏差

没有可观察的 callback，因此 **`payload_deviations` 为空数组**。不存在“字段改名/额外字段/
不同 envelope/不同 path suffix”的证据；这不是“BRB 的 payload 与标准完全一致”，而是
“没有公开 API Pix 可供观测”。如果私有 API 存在，偏差未知。

### 2.5 是否有 `GET /pix` 收款列表

**没有公开的 `GET /pix`。**

- 没有公开的 BCB API Pix 列表端点，也没有公开的分页/窗口/保留期说明。依据同 §2.1：
  官方 Pix 服务页只有 App 内查询（<https://novo.brb.com.br/pix-3/>），Kobana 的 API 连接为
  “Não disponível”（<https://www.kobana.com.br/integracoes/bancos/brb>），Open Finance 目录
  没有公开开发者门户
  （<https://data.directory.openbankingbrasil.org.br/participants>）。
- Open Finance 的 accounts transactions **可以**列出 PIX 收款（`type = "PIX"`、
  `creditDebitType = "CREDITO"`），窗口最多过去 12 个月；但**没有 `endToEndId`**，只有
  `transactionId`，且没有付款人姓名。详见 §4。
- 如果只想要“收到过哪些 Pix”，Open Finance 是唯一可编程路径；如果要 e2e，必须靠收据。

## 3. 账户持有人发出的 Pix

**没有公开的发送 Pix / 转账 API，也没有发送状态 webhook。**

- 官方 Pix 服务只在 App 内；没有 API 文档、没有 `/pix` 发送端点、没有 `endToEndId` 返回值
  （<https://novo.brb.com.br/pix-3/>）。
- BRB Banknet 是企业网银（PC），支持工资/供应商/TED/boleto 的**批量文件**付款；合同写明
  双方“integrarão com o BANCO por meio de tráfego de arquivos em leiautes previamente
  estabelecidos”，不是 REST API
  （<https://novo.brb.com.br/para-sua-empresa/pagamentos-e-recebimentos/brb-negocios/>；
  合同 PDF <https://novo.brb.com.br/wp-content/uploads/2026/04/9-Pagamento-de-salarios-e-fornecedores.pdf>）。
- Banknet 的认证是 Token / BRB Code / e-CPF，不是 OAuth
  （<https://novo.brb.com.br/para-sua-empresa/beneficios-e-facilidades/brb-banknet/>）。
- **没有任何公开 API 返回发送 Pix 的 `endToEndId`，也没有发送状态 webhook。** 官方 Pix 服务页只说明 App 内发起/查询
  （<https://novo.brb.com.br/pix-3/>）；Banknet 是文件/批次，不是返回 e2e 的 API
  （<https://novo.brb.com.br/para-sua-empresa/beneficios-e-facilidades/brb-banknet/>）。Kobana 也
  把 BRB 的 API 连接标为不可用（<https://www.kobana.com.br/integracoes/bancos/brb>）。因此
  `sent_pix.carries_e2e = "no"` 且 `sent_pix.webhook = "no"`。
- **Open Finance 能看到发出的 Pix 行**：`type = "PIX"`、`creditDebitType = "DEBITO"`，
  `/transactions` 最多过去 12 个月；但字段只有 `transactionId`（机构自定义）、金额、时间、
  对手方 CPF/CNPJ、COMPE/ISPB 等，**没有 e2e、没有对手方姓名、没有 txid、没有 chave**。
  见 §4 的字段表。
- 因此：
  - 不能按 e2e 查询已发出的 Pix；
  - 不能从银行 API 取“发送状态”；
  - 只能在 Open Finance statement 里按时间/金额/文档看到一行，且无法把它直接变成 DREX 的
    `e2e_id`。如果用户手里有收据，收据上的 `ID` 才是 e2e。

**JSON 口径补充**：`sent_pix.can_list_history = "no"` 指的是“银行自己的发送 Pix API 能否按 e2e 列历史”。Open Finance statement 能列出发出的 PIX 行（12 个月），但没有 e2e，所以不把它算作 `sent_pix` 的“可列历史”；它属于 §4 的 statement/unconfirmed 数据。

## 4. Statement（extrato）API

### 4.1 银行自己的 statement API：没有公开的

BRB 没有面向账户持有人的公开 statement/EXT API。官方渠道是 App 与 BRB Banknet；网银页面只
描述查询/批量付款，没有 API
（<https://novo.brb.com.br/para-sua-empresa/beneficios-e-facilidades/brb-banknet/>）。
Kobana 把 BRB 的 API 连接标为“Não disponível”
（<https://www.kobana.com.br/integracoes/bancos/brb>）；FinanceiroAI 把“Extrato importado
direto da API”标为“Não”，并说只能导出 App/网银文件
（<https://financeiro.ai/integracoes/bancos/brb>，二手来源）。因此 JSON 的
`statement_api.offered = "no"`。这里的 `statement_api` 指**银行自己的** API；Open Finance
Accounts API 是另一条路径，单列在 §4.2 和 `open_finance`，其字段能力不混入
`statement_api`。

### 4.2 唯一程序化路径：Open Finance Accounts API

BRB 是 Open Finance 的 accounts 数据 transmitter（见 §6）。官方 Accounts API 的
transactions 端点是：

- `GET https://mtls.brb.linaob.com.br/open-banking/accounts/v2/accounts/{accountId}/transactions`
- `GET https://mtls.brb.linaob.com.br/open-banking/accounts/v2/accounts/{accountId}/transactions-current`

这两个路径来自 Open Finance 目录中 BRB 的 `ApiDiscoveryEndpoints`
（<https://data.directory.openbankingbrasil.org.br/participants>，`ApiFamilyType=accounts`，
`ApiVersion=2.5.1`，`Status=Active`，6 个端点）。规范 server base 是
`/open-banking/accounts/v2`，机构发布自己的 host；BRB 的 host 是
`mtls.brb.linaob.com.br`。

规范：<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml>。
仓库内已有详细研究：`docs/research/open-finance-accounts-api.md`（§3–§5、§13）。

**Pix 行字段（2.5.1）：**

| 字段 | 类型/约束 | 含义与 DREX 注意点 |
|---|---|---|
| `transactionId` | string，1–100，`^[a-zA-Z0-9][a-zA-Z0-9-]{0,99}$` | 机构自定义的事务 id；**不是 Pix `endToEndId`**，不能当 e2e |
| `type` | enum（20 值） | `PIX` 是其中之一；Pix 只能用这个值识别 |
| `creditDebitType` | `CREDITO` / `DEBITO` | 方向：收款 `CREDITO`，付款 `DEBITO` |
| `transactionAmount.amount` | string，2–4 位小数 | 金额是字符串（如 `"1000.0400"`），不是 number；转 `amount_cents` 时要处理 3/4 位小数 |
| `transactionAmount.currency` | `BRL` | 币种 |
| `transactionDateTime` | RFC 3339 | 记账/生效时间；未来条目可能是预计时间 |
| `partieCnpjCpf` | conditional，11 位 CPF 或 14 字符字母数字 CNPJ | 对手方文档；Pix credit/debit 在 Orientações 中标“S”，但有批量/退款例外 |
| `partiePersonType` | `PESSOA_NATURAL` / `PESSOA_JURIDICA` | 对手方类型 |
| `partieCompeCode` | 3 位数字 | 对手方机构 COMPE；机构有码时必填（2.5.0+ 业务规则） |
| `codeISPB` | 8 位 | 对手方 ISPB；有对手方信息时必填（2.5.0+） |
| `partieBranchCode` | 4 位 | 对手方 agency |
| `partieNumber` | 8–20 位 | 对手方账号 |
| `partieCheckDigit` | 1 字符 | 对手方账号校验位 |
| `completedAuthorisedPaymentType` | `TRANSACAO_EFETIVADA` / `LANCAMENTO_FUTURO` / `TRANSACAO_PROCESSANDO` | 只把 `TRANSACAO_EFETIVADA` 当已入账；pending/future 的 `transactionId` 可能变 |
| `typeAdditionalInfo` | string | 补充类型信息 |

**不存在的字段**：`endToEndId`、`txid`、`pixKey`、`partieName`、`refundOf`、`direction`。
规范从 1.0.0-rc6.5 到 2.5.1 都没有 `endToEndId`；唯一的“方向”是 `creditDebitType`
（`docs/research/open-finance-accounts-api.md` §4.2–§4.3；2.5.1 YAML 同）。

**历史窗口/保留期：**

- `/transactions`：最多 **过去 12 个月 + 未来 12 个月**；`fromBookingDate`/`toBookingDate`
  省略时按“当天”处理。
- `/transactions-current`：最多 **过去 7 天（含 D-6）+ 未来 12 个月**，按
  `transactionDateTime` 过滤。
- 监管最低要求是最近 **12 个月**（Resolução Conjunta 1/2020，art. 9 §5 II，
  <https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf>）。
  BRB 自己的实际保留期没有公开说明；不能假设超过 12 个月。
- 分页：`page` 从 1 开始（默认 1），`page-size` 默认 25、最大 1000，可选 `pagination-key`
  （最多 2048 字符）；响应是 `data[]` + `links{self,first?,prev?,next?}` + `meta`。
- 限额：超流量 `429`、超运营限额 `423`；DREX 的拉取要有退避。

**谁能用：** 只有经 BCB 授权的 Open Finance 参与者（transmitter/receiver）在用户 consent 下
才能调用；账户持有人自己不能直接拿 OAuth 凭据调用。DREX 不是 Open Finance 参与者，因此必须
通过 aggregator（Pluggy/Openi）或 BRB 授权的 partner 间接取数（见 §6、§8）。

**DREX 结论**：`statement_api.offered = "no"`（银行没有自己的 statement API）；
`carries_e2e = "no"` 的依据是两件事：① 没有银行 statement API；② Open Finance Accounts API
的 `AccountTransactionsData` 从 1.0.0-rc6.5 到 2.5.1 都没有 `endToEndId` 字段，只有
`transactionId`（<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml>；
`docs/research/open-finance-accounts-api.md` §4.2 的全文检索结论）。`carries_counterparty = "unknown"` 在
JSON 中表示“没有银行 API 可判定”，但 Open Finance schema 确实有对手方 CPF/CNPJ、
COMPE、ISPB，**没有姓名**。姓名只能从收据或其他来源补。

## 5. 收据（comprovante）

### 5.1 共享形式

**网银（BRB Banknet）没有 Pix 收据路径**：官方服务说明把 Pix 的访问限定在 App
（“exclusivamente no aplicativo Banco BRB”，<https://novo.brb.com.br/pix-3/>），Banknet 页面
只描述 PC 访问、Token/BRB Code/e-CPF 认证和批量付款，没有 Pix
（<https://novo.brb.com.br/para-sua-empresa/beneficios-e-facilidades/brb-banknet/>）。因此
“App 和网银如何共享 Pix 收据”在 BRB 这里是：**只有 App 生成/分享，网银不参与 Pix**；如果用户
在网银看到的是其他交易（TED/boleto）的收据，那不是 Pix 收据。

BRB 的 Pix 收据是 App 生成的 **PDF**，标题 **“Comprovante de Pagamento Pix”**。两份公开样本
都是 1 页 PDF（Scribd 文档），文本可提取；页面渲染是图片。样本：

- third-party upload (URL withheld)（2025-02-03，R$ 70,00，
  BRB → BRB）
- third-party upload (URL withheld)（2025-03-31，R$ 100,00，
  BRB → Nubank）

这两份是用户上传的公开样本，不是 BRB 官网/帮助中心发布的官方样张；没有找到官方样张
（见 Unverified）。另有一份 2022 年 Santander 出具的收据，收款方是 BRB 账户；它证明 BRB 作为
收款 PSP 会出现在别家收据上，但不是 BRB 的版式
（third-party upload (URL withheld)）。

### 5.2 版式与字段（两份真实样本的合并重建；值已掩码/占位）

```text
Comprovante de Pagamento Pix
Data: 03/02/2025    Hora: 19:30:35

Dados da Conta Origem                     Dados de Destino do Pix
Nome do Titular: <PAGADOR>                Chave: <TELEFONE>
Conta Origem: <CONTA ORIGEM>              Nome do Titular: <RECEBEDOR>
CPF/CNPJ: ***.nnn.nnn-**                  CPF/CNPJ: ***.nnn.nnn-**
Tipo de Conta: Conta Corrente             Valor: 70,00
Canal de Atendimento: Mobile              PSP Recebedor: Banco de Brasília S.A.
PSP Pagador: Banco de Brasília S.A.

ID E00000208202502032230xxxxxxxxxxx
Data do Pagamento: 03/02/2025
Hora do Pagamento: 19:30:34
NSU da Transação: 0000000000
Autenticação Eletrônica: 7F53546...
Telefones
BRB TELEBANCO 3322-1515 · SAC BRB 0800-648-6161 · OUVIDORIA 0800-642-1105
PESSOAS COM DEFICIÊNCIA 0800-648-6162
```

第二份样本的版式相同，差异是：付款人/收款人姓名（本报告省略，避免复制个人信息）、
`PSP Recebedor: NU PAGAMENTOS - IP`、`ID E00000208202503312223xxxxxxxxxxx`、
`NSU 0000000000`、`Autenticação Eletrônica 000000000B`。

要点：

- **e2e 标签是字面量 `ID`**，不是 “ID da transação”、不是 “EndToEndID”。这是 BRB 版式最
  重要的解析特征。`receipt.e2e_label = "ID"`。
- e2e 是 32 字符；BRB 作为付款方生成时前缀是 **`E00000208`**（BRB 的 ISPB），例如
  `E00000208202502032230xxxxxxxxxxx`。
- 收据同时有 `NSU da Transação`（10 位）和 `Autenticação Eletrônica`（样本为 10 位十六进制/
  字母数字）。它们不是 e2e，不能混用。
- CPF 被掩码为 `***.nnn.nnn-**`；样本中的 `Chave` 是手机号（未格式化）。
- 金额用巴西格式 `70,00` / `100,00`（逗号小数）。
- 收据列出 `PSP Pagador` 与 `PSP Recebedor` 的机构名，以及付款人/收款人的 `Nome do Titular`、
  `CPF/CNPJ`、`Conta Origem`、`Tipo de Conta`、`Canal de Atendimento`。
- 页脚固定为 BRB 的 Telebanco/SAC/Ouvidoria/无障碍电话；可作为版式锚点。
- **文本层证据（与 OCR 对照）**：把同一页的渲染图交给 `tesseract -l por` 识别，得到的是
  `EDDODO?OB20250331 222309161 xxxxxx`、`ODDODO?OB...` 这类带错字的串；而同页 Scribd 的文本
  抽取给出干净的 `E00000208202503312223xxxxxxxxxxx`，且排版是逐字符间距。OCR 与文本层输出
  在 e2e 这一段上明显不同，说明样本 PDF 带真实文本层，而不是纯图片。因此
  `share_formats = ["pdf_text"]`。是否能同时分享图片/纯文本、是否通过 e-mail 发送，未确认
  （见 Unverified）。
- 解析注意：`ID` 这个标签太泛，单靠 “ID” 会误命中其他字段。必须用标题
  `Comprovante de Pagamento Pix` 加上 `NSU da Transação`/`Autenticação Eletrônica`/
  `PSP Pagador`/`PSP Recebedor` 中的至少两个作为锚点；e2e 值必须匹配 `^E[0-9A-Z]{8}[0-9]{12}[A-Za-z0-9]{11}$` 且 32 字符。
- **e2e 解剖校验（本报告的交叉验证）**：两份样本的 `ID` 都是 32 字符，且
  `c[1:9] = 00000208`（BRB ISPB）、`c[9:21]` 是 UTC 时间戳：
  `E00000208202502032230xxxxxxxxxxx` → `20250203 2230`，收据本地时间是
  `03/02/2025 19:30:35`（UTC-3），**+3 小时吻合**；
  `E00000208202503312223xxxxxxxxxxx` → `20250331 2223`，收据 `31/03/2025 19:23:46`，
  同样吻合。这同时证明：收据的 `Data/Hora do Pagamento` 是巴西利亚本地时间，而 e2e 内嵌
  时间戳是 UTC（与 `docs/CONNECTORS.md` §1.1 的解剖规则一致）。
- 2022 年 Santander 出具的那份样本里 `ID E90400888202212091810xxxxxxxxxxx` 的前缀是
  `90400888`（Santander 的 ISPB），不是 BRB——再次说明 e2e 的 agent 段属于**付款方 PSP**，
  不能按收款账户推断。
- 收据上的 `ID` 是付款方 PSP 生成的 e2e；如果 BRB 只是收款方，BRB 不会在这张收据上生成它
  （样本 2 的 `E00000208...` 说明付款方是 BRB；收款方是 Nubank）。DREX 不能因为收款账户在
  BRB 就假定 e2e 前缀是 BRB。

## 6. Open Finance

### 6.1 是 accounts 数据 transmitter

Open Finance 官方目录对 BRB 给出三个 roles，全部 `Active`：

- `CONTA`（RegistrationId `00000208-OBB-CONTA`）
- `PAGTO`（`00000208-OBB-PAGTO`）
- `DADOS`（`00000208-OBB-DADOS`）

来源：<https://data.directory.openbankingbrasil.org.br/participants>。`CONTA` + `DADOS` 是
accounts 数据共享的 transmitter 角色；`PAGTO` 表示也能做支付发起。目录同时列出
`accounts` API `2.5.1`、`Status=Active`、6 个端点、`CertificationStatus=Self-Certified`
（认证提交：`https://github.com/OpenBanking-Brasil/conformance/blob/main/submissions/functional/accounts/2.5.1/00000208_Customer-Data---Accounts---v2.5.1---N%C3%A3o-reserved-b_accounts_v2.5.1_25-07-2026.json`）。

**结论：`open_finance.data_transmitter = "yes"`。**

### 6.2 授权服务器与 mTLS

BRB 的 Open Finance discovery：

- issuer：`https://api.brb.linaob.com.br`
- authorization endpoint：`https://obk.brb.com.br/callback/azul/openfinance/authorize`
- token endpoint：`https://mtls.brb.linaob.com.br/token`
- JWKS：`https://api.brb.linaob.com.br/jwks`
- scopes：`openid`、`accounts`、`consents`、`resources`、`credit-cards-accounts`、
  `customers`、`payments`、`recurring-payments`、`enrollments`、`loans`、`financings` 等
- `grant_types_supported`：`client_credentials`、`authorization_code`、`refresh_token`、
  `implicit`
- `token_endpoint_auth_methods_supported`：**`private_key_jwt`**
- `tls_client_certificate_bound_access_tokens`：**`true`**

来源：<https://api.brb.linaob.com.br/.well-known/openid-configuration>（2026-12-07 读取）。

mTLS：本机对 `mtls.brb.linaob.com.br:443` 做 `openssl s_client`，服务器返回的
`Acceptable client certificate CA names` 全部是 **ICP-Brasil** 链（AC Certisign
ICP-Brasil SSL EV G3/G4、SSL G2 等）；服务器自身证书是 `AC SOLUTI SSL EV G4` 签发的
`CN=mtls.brb.linaob.com.br`，subject 含 `O=BRB BANCO DE BRASILIA SA`、
`serialNumber=00000208000100`。即：**客户端证书必须是 ICP-Brasil 体系，token 绑定 mTLS**
（`docs/research/open-finance-accounts-api.md` 也把 mTLS + private_key_jwt 作为 OF 的通用要求）。

### 6.3 Aggregators（有开发者 API 的）

| Aggregator | 是否覆盖 BRB | 证据 |
|---|---|---|
| **Pluggy** | 是，PF + PJ | 官方 Open Finance 覆盖表：`Banco BRB`，`OF 上下文 = Pessoal, Empresarial`，`Conector Direto = Pessoal`；Accounts/Transactions/Credit Cards/Investments/Inv. Transactions 均为 🟢（<https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage>；机构对照表原文 `| Banco BRB | Pessoal, Empresarial | Pessoal |`，<https://docs.pluggy.ai/pt/docs/open-finance/overview>）。状态页列出 connector：`Banco BRB` id **817**（`type=regulado`，`isOpenFinance=true`）、`Banco BRB Empresas` id **818**（`type=business`，`isOpenFinance=true`）、`Nação BRB FLA` id **985**（`type=pluggy`，`isOpenFinance=false`）（<https://status.pluggy.ai/>） |
| **Openi** | 是，PJ + PF | `/integracoes/brb` 明写 “BRB tem contas PJ e PF entre as instituições disponíveis para conexão. Saldos e extratos chegam com o consentimento do titular…”（<https://openi.com.br/integracoes/brb>） |
| Klavi | 未确认 | 官网/文档没有公开的按机构覆盖列表；`docs.klavi.ai` 有 `get-institution-list` 端点（<https://docs.klavi.ai/connect/get-institution-list>），但需要认证，未见 BRB 字样 |
| Celcoin | 未确认 | 其 Open Finance/ERP 页面未列具体银行；未找到 BRB 的公开覆盖声明 |
| Belvo | 未确认 | 公开覆盖页未列 BRB；其 institutions 端点需要认证 |

因此 JSON 的 `aggregators` 只放已确认的 **`["Pluggy", "Openi"]`**。Klavi/Celcoin/Belvo
列入 Unverified，不凭“应该能接”推断。

### 6.4 谁能用、能拿到什么

- 只有经 BCB 授权的 Open Finance 参与者，在用户 consent 下才能调用 BRB 的 accounts API；
  DREX 本身不是参与者，必须通过 aggregator/partner（`docs/research/open-finance-participation.md`
  的同一结论）。
- 可取：账户列表、余额、限额、`transactions` / `transactions-current`、信用卡、投资等
  （Pluggy 表；BRB 目录的 ApiResources）。
- **取不到**：Pix `endToEndId`、`txid`、Pix key、对手方姓名。`transactionId` 只是机构内部 id
  （2.5.1 规范；`docs/research/open-finance-accounts-api.md` §4.2–§4.3）。
- BRB 也暴露 `payments-pix` / `payments-consents` 5.0.0（支付发起）与 recurring/automatic
  payments；这些是“让别的机构发起从 BRB 账户扣款的 Pix”，不是“给账户持有人导出发送历史”的
  API。DREX 不需要接它们来读历史。
- **Pluggy 的 BRB connector 有真实运维记录**：状态页对 `Banco BRB`（817）记录过
  2026-11-13 的 “Indisponibilidade Não Programada — BRB - BCO DE BRASILIA S.A.”，影响
  “Fase 3 - Serviços - Iniciação de Pagamentos / Automáticos / Pagamentos sem Redirecionamento”，
  窗口 2026-11-12 19:20 → 2026-11-13 21:23（<https://status.pluggy.ai/>）。这说明 BRB 的
  Open Finance 支付类 API 可用性有过事故；DREX 只需要 accounts/transactions，但仍应有重试和
  对账。
- `Nação BRB FLA` 有独立的 authorisation server `https://api.nacaofla.linaob.com.br` 和独立
  accounts API（2.5.1）；它属于同一 organisation/ISPB。若账户是 Nação BRB FLA 联名线，需要
  单独 consent/路由；Pluggy 用 connector 985 覆盖，且其 `isOpenFinance=false`（Pluggy 直连，
  不是 OF）。

## 7. 成本与摩擦

- **Pix 对 BRB 客户免费**：官方服务说明 “Atualmente o serviço de Pix é oferecido de forma
  gratuita para os clientes BRB”
  （<https://novo.brb.com.br/pix-3/>；Carta de Serviços 同）。
- **API Pix：没有公开价格/合同/最低消费**，因为没有公开产品。也没有 sandbox、开发者门户或
  生产凭据时限。不能把“Pix 免费”推断成“API Pix 免费”。
- **Open Finance**：数据共享是 BCB 监管安排，BRB 没有公布对数据接收方/聚合商的收费；实际成本
  来自 Pluggy/Openi 的商业报价（本报告未核实其价格）。没有公开的最低合同、人工审批时长或
  生产凭据 SLA。
- **开户摩擦（不是 API 摩擦，但影响接入）**：PJ 账户页要求 CNPJ、公司设立文件、营收证明、
  合伙人证件；可网点开户，MEI 可 App 开户；Carta de Serviços 写开户分析“prazo máximo de até
  10 dias úteis”
  （<https://novo.brb.com.br/para-sua-empresa/conta-corrente/>；
  <https://novo.brb.com.br/wp-content/uploads/2021/10/Carta-de-Servicos-ao-Cidadao-BRB.pdf>）。
- **伙伴网关**：`api.brb.com.br` 是“BRB - Parceiros”登录，未授权时只显示 “Não autorizado!”
  （<https://api.brb.com.br/auth/oauth/v2/authorize>）；文档被 WAF 拦截
  （<https://api.brb.com.br/apidocs/auth/oauth/v2/swagger>）；没有自助注册/沙箱。若要私有 API，必须走 BRB 伙伴/关系经理，时间未知。
- **质量信号**：Open Finance 目录的 `Índice de disponibilidade do Pix` 对 BRB 记 **`C`**
  （<https://data.directory.openbankingbrasil.org.br/participants>，目录未解释量表）；Pluggy 状态页另有一次已解决的 BRB OF 支付类事故（见 §6.4）。这不是费用，但提示 Pix 可用性不是最高档；接入时应保留重试/对账。

## 8. DREX 需要做什么

### 8.1 今天可用的最佳路径

**个人账户（personal）**

1. 通过 **Pluggy connector 817（Banco BRB，PF）** 或 **Openi（PF）** 完成 Open Finance
   consent；DREX 不自己当 OF 参与者。
2. 拉 `GET https://mtls.brb.linaob.com.br/open-banking/accounts/v2/accounts` 取账户，再拉
   `/accounts/{accountId}/transactions`（过去 12 个月；需要近实时可加
   `/transactions-current`，过去 7 天）。
3. 因为 OF 行没有 e2e，全部按 **unconfirmed entry** 入 DREX；用 BRB 收据的 `ID` 值确认。
4. 没有银行 API Pix/webhook 可接；收据是 e2e 的唯一来源。

**企业账户（company）**

1. 通过 **Pluggy connector 818（Banco BRB Empresas，PJ）** 或 **Openi（PJ）** 完成 consent；
   路径与个人相同。
2. 若企业用 BRB Cobrança/ Banknet 的批量付款，EDI/CNAB 回执只能作为 statement/unconfirmed
   数据；Kobana 明确 BRB 的 API 连接不可用、EDI 可用
   （<https://www.kobana.com.br/integracoes/bancos/brb>）。
3. 同样没有 API Pix、没有发送状态 webhook；e2e 只能来自收据。

### 8.2 具体工作项

1. **不要建 BRB API Pix 连接器**：没有公开 `/cob`、`/cobv`、`/pix`、`/webhook/{chave}`、
   `GET /pix`（§2.1–§2.5 的来源：官方 Pix 服务页只给 App、Open Finance 目录
   `DeveloperPortalUri: null`、Kobana “Conexão API: Não disponível”、`developers.brb.com.br`
   NXDOMAIN）。把 BRB 标为 “receipt + Open Finance only”。
2. **Open Finance adapter**：按 §4 的字段表映射：
   - `type == "PIX"` → `kind: "pix"`
   - `creditDebitType` `CREDITO` → `direction: "in"`，`DEBITO` → `"out"`
   - `transactionAmount.amount`（字符串，2–4 位小数）→ `amount_cents`（四舍五入到分）
   - `transactionDateTime` → `occurred_at`
   - `partieCnpjCpf` → `counterparty.document`
   - `partieCompeCode` / `codeISPB` → 对手方银行
   - `partiePersonType` → 对手方类型
   - `transactionId` → 只放 `raw`，**绝不**当 `e2e_id`
   - `completedAuthorisedPaymentType != TRANSACAO_EFETIVADA` → 先跳过或放 pending，不要确认
3. **Unconfirmed 逻辑**：OF 行没有 e2e；用 `(account_id, amount_cents, occurred_at±, counterparty.document)` 与收据 `ID` 关联。收据金额是 `70,00` 这类逗号小数；文档是掩码
   `***.nnn.nnn-**`，只能做弱匹配；不要因为掩码不匹配就丢弃。
4. **收据解析器**：新增 BRB 版式（两份真实样本见 §5.1 的 Scribd 链接；标签 `ID`、`NSU da
   Transação`、`Autenticação Eletrônica`、`PSP Pagador`、`PSP Recebedor` 均直接来自样本正文），
   锚点：
   - 标题 `Comprovante de Pagamento Pix`
   - 标签 **`ID`**（值必须 32 字符，`^E[0-9A-Z]{8}[0-9]{12}[A-Za-z0-9]{11}$`）
   - `NSU da Transação`、`Autenticação Eletrônica`、`PSP Pagador`、`PSP Recebedor`、
     `Chave`、`Valor`、`Data do Pagamento`、`Hora do Pagamento`
   - `ID` 太泛，禁止只靠 `ID` 正则抓取；必须要求标题 + NSU/Autenticação/PSP 至少两个锚点。
5. **值规范化**：`70,00` → 7000；`***.nnn.nnn-**` 保留 masked 形式，不要当完整 CPF；
   `E00000208...` 保留原大小写；`NSU`/`Autenticação` 放 `raw`。
6. **收据来源**：App 分享的 PDF 有文本层（`share_formats: ["pdf_text"]`）；如果用户发的是
   截图，走 OCR 时同样用上述锚点。是否 e-mail 收据未知，不要假设有邮件来源。
7. **EDI/CNAB（企业）**：为 BRB Cobrança/Banknet 的 CNAB 回执写一个独立的 statement 导入器；
   这些行没有 Pix e2e，只用于对账/unconfirmed，不要伪造 e2e。
8. **Nação BRB FLA**：如果账户属于该联名线（依据：Open Finance 目录同一 `OrganisationId`
   下的第二个 authorisation server `Nação BRB FLA`，issuer
   `https://api.nacaofla.linaob.com.br`），走
   `https://api.nacaofla.linaob.com.br`（独立 authorisation server）或 Pluggy connector 985；
   不要把它混进普通 BRB 的 consent。
9. **窗口/分页/限额**：`/transactions` 过去 12 个月；`/transactions-current` 过去 7 天；
   `page` 从 1，`page-size` 最大 1000；处理 `429`/`423`，拉取要有重叠窗口和幂等。
10. **直接 OF（不推荐）**：需要 ICP-Brasil 客户端证书 + `private_key_jwt` + scopes
    `openid/accounts/consents`；DREX 不是 OF 参与者，除非通过授权 partner，否则只能走
    aggregator。
11. **不要发明 e2e**：`transactionId` 是机构自定义 id，规范从未说它等于 e2e；把
    `transactionId` 映射成 `e2e_id` 会产生不可对账的假 id。

### 8.3 什么会改变结论

- 如果 BRB 通过 `api.brb.com.br` 伙伴网关或合同提供私有 API Pix：需要拿到
  `/webhook/{chave}` 的回调认证（mTLS CA、IP allowlist、header token/HMAC）、`GET /pix`
  的窗口/保留期、payload 偏差；届时可以新增 `api_pix`/`sent_pix` 连接器。
- 如果 Pluggy/Openi 的 BRB connector 出现 e2e 字段（目前 OF 规范没有）：需要重新评估
  unconfirmed 逻辑；但不要把 aggregator 的私有扩展当规范。
- 如果 BRB 的 OF 数据开始填充 `partieName` 或把 e2e 放进 `transactionId`：需要实测验证，
  不能凭规范假设。

## Unverified

### U.1 与 JSON 中 `unknown` 的逐项对应

| JSON 字段 | 值 | 为什么是 unknown |
|---|---|---|
| `api_pix.who` | `unknown` | 没有公开 API Pix，无从确认它对 company / personal / both 开放；私有合同是否存在未知 |
| `api_pix.webhook_auth` | `unknown` | 没有公开 callback，无法确认 mTLS CA / IP allowlist / header token / HMAC |
| `api_pix.docs_url` | `unknown` | 没有公开文档 URL（`api.brb.com.br/apidocs/...` 被 WAF 拦截，不是可读文档） |
| `sent_pix.who` | `unknown` | 没有公开发送 API，无法确认客群 |
| `sent_pix.docs_url` | `unknown` | 同上 |
| `statement_api.who` | `unknown` | 没有公开银行 statement API，无法确认客群 |
| `statement_api.carries_counterparty` | `unknown` | 没有银行 statement API；Open Finance 有对手方 CPF/CNPJ + COMPE/ISPB 但**没有姓名**，因此不能对“姓名+文档+银行”整体答 yes |
| `statement_api.docs_url` | `unknown` | 同上 |
| `receipt.emails_receipt` | `unknown` | 未找到 BRB 通过 e-mail 发送 Pix 收据的证据 |

其余 `no` 均有来源支撑，`yes` 也有来源：`receipt.sample_published` 的依据是两份公开可访问的
真实样本（Scribd，用户上传，非 BRB 官方发布），`open_finance.data_transmitter` 的依据是官方
参与者目录的 `CONTA`/`DADOS` roles 与 `accounts` API 记录。

### U.2 逐条未确认

1. **BRB 是否私下提供 API Pix**：`api.brb.com.br` 是 “BRB - Parceiros” OAuth 网关，但
   `apidocs/.../swagger` 被 WAF 拦截（`Request Rejected`，HTTP 200、246 字节），
   `/openapi.json` 返回 500；discovery 只有 OIDC scope，没有 Pix scope。无法确认它是否转售
   Pix API。
2. **私有 API Pix 的 webhook**：注册方式、回调 mTLS CA、IP allowlist、header token/HMAC、
   重试、超时、payload 偏差，全部没有公开材料。
3. **私有 API 的 `GET /pix`**：是否有收款列表、最大窗口、保留期，未知。
4. **BRB App/Banknet 的 statement 是否显示 e2e、标签是什么**：收据标签已确认是 `ID`；
   statement UI 未观察到。
5. **BRB 是否 e-mail 发送收据**：没有证据；公开样本只有 App PDF。
6. **收据是否能同时分享为图片/纯文本**：只确认了 PDF 文本层；其他形式未确认。
7. **BRB 的 OF 数据质量**：`partieCnpjCpf`、`codeISPB`、`partieCompeCode` 在规范中有条件
   必填，但 BRB 实际是否填充、Pix 退款等例外是否缺失，未实测。
8. **BRB 的 OF 保留期是否超过 12 个月**：规范/监管最低是 12 个月；BRB 实际保留未知。
9. **Nação BRB FLA 是否实际共用 ISPB 00000208**：目录同一 organisation，但账户/consent 是
   独立 authorisation server；实际账户归属未验证。
10. **Klavi / Celcoin / Belvo 是否支持 BRB**：没有公开的按机构覆盖列表命名 BRB；不能凭
    “都是 OF 参与者”推断。
11. **BRB 的 API/OF 费用、最低合同、生产凭据时长**：没有公开价格或 SLA。
12. **Open Finance 目录 `Índice de disponibilidade do Pix = C` 的含义/量表**：目录只给值，
    未解释。
13. **官方 BRB 收据样张**：没有在 BRB 帮助中心/新闻材料找到；使用的是两份用户上传的 Scribd
    样本。样本真实性可交叉验证（BRB 页脚、PSP 名、ISPB 前缀），但不是官方发布。
14. **原始收据文件的格式**：两份样本是通过 Scribd 的文本渲染读取的，没有下载原始 PDF 做
    `file`/`pdftotext` 校验；“PDF 且带文本层”是由 Scribd 文本抽取与 OCR 对照推断（见 §5.2），
    不是对原始文件的直接观测。
15. **BRB 的 `pix.brb.com.br` 旧域名**：解析到 2020 年 Webflow 404 页面，不能证明曾有 API；
    仅记录为历史域名。

## Source index

Primary:

- BRB 官方 Pix 服务说明：<https://novo.brb.com.br/pix-3/>；旧版同文：<https://novo.brb.com.br/pix-2-2/>
- BRB《Carta de Serviços ao Cidadão》PDF：<https://novo.brb.com.br/wp-content/uploads/2021/10/Carta-de-Servicos-ao-Cidadao-BRB.pdf>
- BRB PJ 账户页：<https://novo.brb.com.br/para-sua-empresa/conta-corrente/>
- BRB PF 账户页：<https://novo.brb.com.br/para-voce/contas/conta-corrente/>、<https://novo.brb.com.br/para-voce/contas/conta-salario/>
- BRB Banknet：<https://novo.brb.com.br/para-sua-empresa/beneficios-e-facilidades/brb-banknet/>
- BRB 批量付款/BRB Negócios：<https://novo.brb.com.br/para-sua-empresa/pagamentos-e-recebimentos/brb-negocios/>
- BRB 批量付款合同 PDF：<https://novo.brb.com.br/wp-content/uploads/2026/04/9-Pagamento-de-salarios-e-fornecedores.pdf>
- BRB BRBPAY 合同：<https://novo.brb.com.br/wp-content/uploads/2026/04/13.-Termo-de-Adesao-Sistema-BRBPAY.pdf>
- Open Finance 官方参与者目录：<https://data.directory.openbankingbrasil.org.br/participants>；浏览版 <https://web.directory.openbankingbrasil.org.br/participants>
- BRB Open Finance discovery：<https://api.brb.linaob.com.br/.well-known/openid-configuration>
- BRB Open Finance accounts 端点（目录给出）：`https://mtls.brb.linaob.com.br/open-banking/accounts/v2/accounts`、`.../accounts/{accountId}/transactions`、`.../transactions-current`、`.../balances`、`.../overdraft-limits`
- Open Finance Accounts API 2.5.1 规范：<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml>
- Open Finance Orientações（字段/窗口）：<https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252>
- Resolução Conjunta 1/2020（12 个月最低）：<https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf>
- BRB 伙伴 OAuth discovery：<https://api.brb.com.br/.well-known/openid-configuration>
- BRB 伙伴授权页：<https://api.brb.com.br/auth/oauth/v2/authorize>
- BRB 伙伴文档（WAF 拦截）：<https://api.brb.com.br/apidocs/auth/oauth/v2/swagger>

Aggregators / secondary:

- Pluggy Open Finance 覆盖表：<https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage>
- Pluggy 状态页（connector ids 817/818/985）：<https://status.pluggy.ai/>
- Openi BRB 页：<https://openi.com.br/integracoes/brb>
- Kobana BRB 页：<https://www.kobana.com.br/integracoes/bancos/brb>
- FinanceiroAI BRB 页：<https://financeiro.ai/integracoes/bancos/brb>

Receipts:

- BRB→BRB 2025 sample：third-party upload (URL withheld)
- BRB→Nubank 2025 sample：third-party upload (URL withheld)
- 2022 Santander-issued sample showing BRB as receiver：third-party upload (URL withheld)

Repository cross-references:

- `server/data/participants.json`（BRB 的 ISPB/法定名快照）
- `docs/research/open-finance-accounts-api.md`（Accounts API 字段、窗口、e2e 缺失的详细分析）
- `docs/research/receipt-layouts.md`（收据解析的通用版式/掩码规则）
- `docs/CONNECTORS.md` §4（webhook/GET pix 的标准字段与偏差处理）
