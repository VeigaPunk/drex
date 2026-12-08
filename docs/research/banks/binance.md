# Binance Brasil — 银行兼容性侦察（DREX）

调研日期：**2026-12-07**。范围：Binance 在巴西的支付账户实体、Pix 收款/发送、流水、回单、Open Finance 与接入成本。仓库只读；本文件与 `binance.json` 是唯一产出。

证据等级：**BCB 官方名单/开放数据** > **Binance 官方帮助中心/开发者文档/官方 GitHub** > **官方 Postman/Swagger** > **聚合商覆盖页**。凡未能从一手来源确认的，正文写 `unknown`，并在最后一节列出。

`docs/research/receipt-layouts.md`、`docs/research/bank-apis-digital.md`、`docs/research/bank-apis-incumbents.md` 均没有 Binance 章节；本文是新增证据，不是对既有段落的复述。

## 五句话结论

1. **持牌主体**是 `BINANCE BRASIL`（`Binance Brasil Corretora de Câmbio e Valores Mobiliários S.A.`，原 `Sim;paul`），CNPJ `68.757.681/0001-70`，ISPB **`68757681`**；BCB 类型是 **Sociedade Corretora de TVM**，不是银行，也不是“Instituição de Pagamento”。
2. 它在 BCB Pix 名单里是 **SPI 直接参与、Pix 参与可选、Modalidade = Provedor de Conta Transacional、Iniciação de Transação de Pagamento = Não**；官方 FAQ 的迁移截止日为 2026-10-29，FAQ 说所有巴西用户都应拥有逐用户设立的支付账户（`conta de pagamento individualizada`）；2026-11-05 更新的 FAQ 说“向第三方收/发 Pix”仍是未来功能。
3. **不提供 BCB API Pix**（没有 `/cob`、`/cobv`、`/pix`、`PUT /webhook/{chave}`、OAuth scope 或 mTLS 证书）；它提供的是**专有 Fiat API**：`POST /sapi/v1/fiat/deposit`（`apiPaymentMethod=pix`）、`POST /sapi/v2/fiat/withdraw`（`apiPaymentMethod=bank_transfer`）、`GET /sapi/v1/fiat/orders`、`GET /sapi/v1/fiat/get-order-detail`。
4. Fiat API 的订单记录只有 `orderNo`、`fiatCurrency`、`indicatedAmount`、`amount`、`totalFee`、`method`、`status`、`createTime`、`updateTime`；**没有 `endToEndId`、没有付款人姓名/CPF/CNPJ/ISPB、没有 `pix[]` 回调包**。因此 Binance 侧能导出的“Pix 记录”是**订单级**的，不是 E2E 级的。
5. Open Finance 官方目录（2026-12-07，105 个 Active organisations）没有 Binance；Pluggy/Belvo/Klavi 等可读的聚合商名单也没有（逐家来源见 §6）。个人和公司的最佳路径都是 **Fiat API 拉取 + 用付款行/收款行的 Pix 回单补 E2E**，不是接 BCB API Pix。

本节是摘要；每一句的逐条来源见对应章节，未确认项见文末 **Unverified**。

---

## 1. 身份：账户持有人到底在和谁打交道

### 1.1 持牌主体与 ISPB

BCB《Lista de participantes ativos do Pix》2026-12-07 的 CSV 第 92 行（数据行；文件里标题/表头在它之前）逐字为：

```text
92;BINANCE BRASIL;68757681;68.757.681/0001-70;Sociedade Corretora de TVM;Sim;Direta;Facultativa;Provedor de Conta Transacional;Não;Não
```

列顺序：`Nome Reduzido;ISPB;CNPJ;Tipo de Instituição;Autorizada pelo BCB;Tipo de Participação no SPI;Tipo de Participação no Pix;Modalidade de Participação no Pix;Iniciação de Transação de Pagamento;Facilitador de serviço de Saque e Troco (FSS)`。来源：<https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv>；同一名单的落地页是 <https://www.bcb.gov.br/estabilidadefinanceira/pix-participantes>。

由此可确认：

- **官方名称/短名**：`BINANCE BRASIL`；CNPJ `68.757.681/0001-70`；ISPB **`68757681`**。
- **BCB 机构类型**：`Sociedade Corretora de TVM`（证券经纪商），**不是** `Instituição de Pagamento`，也不是银行。它通过支付账户提供 Pix 服务。
- **Pix 参与**：SPI **直接**；Pix **可选（Facultativa）**；Modalidade **`Provedor de Conta Transacional`**；**`Iniciação de Transação de Pagamento = Não`**（不是注册的 Pix 发起方/PISP）；FSS = `Não`。
- 仓库 `server/data/participants.json` 的 ISPB `68757681` 行也是 `{"ispb":"68757681","name":"BINANCE BRASIL"}`，与 BCB CSV 一致（该文件本身由同一 BCB 名单生成，见 `docs/research/participants.md`）。

Binance 自己的 2026-10-08 公告（2026-11-05 更新）给出完整法人名和 CNPJ，并说明迁移：

> “Até 29 de outubro de 2026, todos os usuários do Brasil passam a ter uma conta de pagamento individualizada na **Binance Brasil Corretora de Câmbio e Valores Mobiliários S.A.** (*denominação antiga: Sim;paul Corretora de Câmbio e Valores Mobiliários S.A*), CNPJ **68.757.681/0001-70**, por meio da qual suas operações em reais serão conduzidas.”

来源：<https://www.binance.com/pt-BR/support/faq/detail/d79576b30c8240118a043129e0c21398>（问题 1）。同一页问题 5 说明该主体是“corretora de valores mobiliários autorizada a funcionar pelo Banco Central”，收购批准公告日期为 2024-12-31；问题 19 说明支付账户的数据控制者是 Binance Brasil。

**第二个法人，不要混用**：虚拟资产服务由 `BBrasil Sociedade Prestadora de Serviços de Ativos Virtuais Ltda.`（CNPJ `68.627.500/0001-91`）提供，不是 Pix 参与者。BCB Pix CSV 中没有 `BBRASIL` / `68.627.500` 行（`grep` 可复现）；Binance FAQ 问题 1 和 19 把两家公司的职责分开。Pix 密钥和支付账户在 **ISPB 68757681** 的 Binance Brasil 名下，不在 BBrasil 名下。

**旧条款是过期的，不要拿来否定新账户**：Binance 的《Termos de uso da funcionalidade "FIAT TRADING" para usuários brasileiros》（最后更新 2022-08-04）仍写着“sua conta na plataforma Binance ... não é uma conta bancária, uma conta de depósito ou uma conta de pagamento”，并描述 BRL 先进入“Parceiros”账户的旧流程（<https://www.binance.com/pt-BR/support/faq/detail/91d14ff0e089412e969f41b777f3ac51>）。2026-10-29 的迁移和 BCB 名单里的 `Provedor de Conta Transacional` 已覆盖这一旧结构；做合规/合同判断时以 2026 年迁移 FAQ 和 BCB 名单为准。

### 1.2 服务的客户类型：个人 + 公司

- **个人（PF）**：2026 年迁移公告说“todos os usuários do Brasil”都必须拥有一个 `conta de pagamento individualizada`（逐用户设立的支付账户，不是“仅限自然人”）；Binance Pay 的 Pix 功能则明确“só será fornecida para usuários pessoas físicas do Brasil”（<https://www.binance.com/pt-BR/support/faq/detail/ceb63b7440ab480794fac517ae8ff8d9>）。
- **公司（PJ）**：BRL 银行转账 FAQ 有独立的 **“Conta Corporativa”** 限额表和“mude para uma conta corporativa para usar o CNPJ”的说明；它也说明个人/公司账户之间不能互转（“não suportamos transferência de contas corporativas para contas pessoais (ou vice-versa)”）。来源：<https://www.binance.com/pt-BR/support/faq/detail/2604a5d35bd947d485dc30d865539e3e>。
- **BCB DICT 的 PJ 证据**：2026-11-30 的 `ChavesPix` 数据里，ISPB `68757681` 有 **4,335,805** 个活跃密钥，其中 **PF 4,333,808 / PJ 1,997**（本目录 `_ranking.json` 的 Binance 行：`rank 23`、`value 4335805`、`value_individuals 4333808`、`value_companies 1997`；底层是 BCB OData `ChavesPix(Data='2026-11-30')`，<https://olinda.bcb.gov.br/olinda/servico/Pix_DadosAbertos/versao/v1/odata/ChavesPix(Data='2026-11-30')>）。PJ 占比很小（约 0.046%），但确实存在 CNPJ 类型的密钥，支持“公司也开户”的判断。

因此 JSON 的 `segments` 为 `personal: true, company: true`。**注意**：公司账户存在不等于公司可以无条件使用全部 Pix 功能；BRL FAQ 对 MEI/EIRELI 的提现限制见 §7。

### 1.3 账户当前能做什么（这是 DREX 的关键）

2026-11-05 更新的迁移 FAQ 问题 8 写得很直白：

> “Atualmente a funcionalidade de depósitos e saques diretos são permitidas apenas para a mesma titularidade. Futuramente, e mediante comunicação prévia, na seção **Área Pix** o usuário terá acesso a uma experiência completa para movimentação em reais via Pix, com a opção de pagar e receber valores de terceiros de forma simples, rápida e segura. A Área Pix permitirá a gestão completa de funcionalidades Pix, incluindo Pagar e Receber com Pix, ler e gerar QR Code, gestão de chaves Pix, histórico de transações, comprovantes e limites transacionais.”

来源：<https://www.binance.com/pt-BR/support/faq/detail/d79576b30c8240118a043129e0c21398>（问题 8）。

这意味着截至 2026-12-07：

- 支付账户可以接收/发送 **同一 CPF/CNPJ 持有人**的 Pix（cash-in / cash-out）。
- **向第三方收/发 Pix、完整 QR Code、密钥管理、历史/回单/限额**仍是“未来”的 Área Pix，尚未在官方文档中确认上线。
- 迁移 FAQ 问题 3 说历史、extratos 和 relatórios “continua acessível e exportável no app e no site”；但这是账户历史导出，不等于 Pix E2E 回单。

---

## 2. Banco Central API Pix（收款侧）

### 2.1 是否提供、给谁

**不提供 BCB API Pix。** 判断依据不是“没搜到”，而是三条互相独立的证据：

1. Binance 的官方开发者文档目录列出的产品族是 Spot、Derivatives、Margin、Wallet、Fiat、Pay、Convert、Sub-account 等；**没有** `/cob`、`/cobv`、`/pix`、`/webhook/{chave}` 这一套 BCB API Pix 端点。目录：<https://developers.binance.com/en/docs/llms.txt>；Fiat 产品页：<https://developers.binance.com/en/docs/products/fiat/change-log.md>。
2. Binance 的 **Fiat API** 是自有的订单模型，不是 BCB 规范；它的官方 Postman 集合只有 5 个请求：`Deposit (TRADE)`、`Get Order Detail (USER_DATA)`、`Get Fiat Deposit/Withdraw History (USER_DATA)`、`Get Fiat Payments History (USER_DATA)`、`Fiat Withdraw (TRADE)`，路径分别为 `/sapi/v1/fiat/deposit`、`/sapi/v1/fiat/get-order-detail`、`/sapi/v1/fiat/orders`、`/sapi/v1/fiat/payments`、`/sapi/v2/fiat/withdraw`。来源：<https://github.com/binance/binance-api-postman/blob/master/collections/Binance%20Fiat%20API.json>。
3. BCB 名单把 Binance 的 **`Iniciação de Transação de Pagamento`** 标为 **`Não`**：按该列名理解为它不是注册的 Pix 发起方（PISP）；这不妨碍它作为 Provedor de Conta Transacional 为自己的账户持有人处理 Pix，但与“向商户提供 API Pix 收款”是两件事。来源：上面的 BCB CSV 行。

因此 `api_pix.offered = "no"`，`api_pix.who = "unknown"`（因为 BCB API Pix 不面向任何人提供）。**但**它确实有一个专有的“收款/存款”接口，见 §2.2；这不是 BCB API Pix。为避免把“专有列表”误读成“BCB 有列表”，JSON 的 `api_pix.received_list` 记为 **`no`**；专有列表在 `payload_deviations` 和 §3/§4 说明。

### 2.2 专有 Fiat API：端点、字段、认证

**认证**：API Key + HMAC-SHA256。请求头 `X-MBX-APIKEY`；查询/表单里带 `timestamp`、`recvWindow`、`signature`；签名是对 query string + urlencoded body 做 HMAC-SHA256（secret key）。没有 OAuth2、没有 `client_credentials`、没有 mTLS 客户端证书、没有 scope。默认 API Key 权限是 `Enable Reading`；要**通过 API 提现**，必须在 Binance UI 里把 API Key 的提现权限打开。来源：<https://developers.binance.com/en/docs/products/fiat/quick-start.md>；Postman 的 collection 级 pre-request script 也实现了同一套签名（<https://github.com/binance/binance-api-postman/blob/master/collections/Binance%20Fiat%20API.json>）。

**端点与精确参数**（均来自官方 Postman 集合，除非另注）：

| 用途 | 方法与路径 | 关键参数/字段 |
|---|---|---|
| 发起 Pix 存款（on-ramp） | `POST /sapi/v1/fiat/deposit` | `currency`、`apiPaymentMethod=pix`（描述原文 “payment method; current supported: pix”）、`amount`、可选 `ext`；`recvWindow`/`timestamp`/`signature` |
| 查询单笔订单 | `GET /sapi/v1/fiat/get-order-detail` | `orderNo`（“Order ID retrieved from the withdrawal API”）、`recvWindow`/`timestamp`/`signature` |
| 存取款历史 | `GET /sapi/v1/fiat/orders` | `transactionType` **必填**：`0`=deposit、`1`=withdraw；`beginTime`/`endTime`、`page`（默认 1）、`rows`（默认 100，最大 500）、`recvWindow`/`timestamp`/`signature` |
| 法币买卖历史 | `GET /sapi/v1/fiat/payments` | `transactionType`：`0`=buy、`1`=sell；`beginTime`/`endTime`、`page`、`rows` |
| 发起 BRL 提现（off-ramp） | `POST /sapi/v2/fiat/withdraw` | `currency`（描述示例 “Fiat currency, such as BRL, ARS, MXN”）、`apiPaymentMethod=bank_transfer`（“current supported: bank_transfer”）、`amount`、`accountInfo`、可选 `ext` |

`GET /sapi/v1/fiat/orders` 的官方 Swagger 描述：

> “If beginTime and endTime are not sent, the recent **30-day** data will be returned. Weight(UID): **90000**.”

来源：<https://raw.githubusercontent.com/binance/binance-api-swagger/master/spot_api.yaml>（`/sapi/v1/fiat/orders` 段）。同一 schema 的订单字段只有：

```text
orderNo, fiatCurrency, indicatedAmount, amount, totalFee, method, status, createTime, updateTime
```

`method` 的示例值是 `"BankAccount"`，不是 Pix 枚举；`status` 的取值示例/描述是 `Processing, Failed, Successful, Finished, Refunding, Refunded, Refund Failed, Order Partial credit Stopped`。**没有 `endToEndId`、没有 `txid`、没有 `chave`、没有 `infoPagador`、没有 `devolucoes`、没有 `pix[]` 外层。**

**这是否算“收到的 Pix 列表”？** 按 JSON 的 `api_pix` 语义（BCB 标准），**不算**：没有 BCB 的 `GET /pix`，所以 `api_pix.received_list = "no"`。但 `GET /sapi/v1/fiat/orders?transactionType=0` 确实是“收到的 Pix 存款”列表，只是**专有**、**订单级**、**无 E2E**；它被记录在 `payload_deviations`，并在 §3/§4 作为 Binance 专有路径处理。如果读者把 `received_list` 仅理解为“有没有任何可轮询的收款列表”，则应读作“有，但不是 BCB 标准”。

**回调**：Fiat API **没有 webhook**。存款/提现都是下单后轮询 `get-order-detail` 或 `orders`；没有 `PUT /webhook/{chave}`，没有回调注册、没有 mTLS CA、没有 IP allowlist、没有 header token、没有 HMAC 回调签名，也没有重试策略可写。`api_pix.webhook = "no"`、`webhook_auth = "unknown"`（不适用）。

**沙箱**：没有 Pix/Fiat 沙箱。Binance 开发者 FAQ 说测试网主要覆盖 Spot 和 USDⓈ-M Futures（“Spot and USDⓈ-M Futures offer testnet, and some products also offer demo environments”）；Fiat Postman 只定义了 `prod_url`，没有可用的 testnet 变量。来源：<https://developers.binance.com/en/docs>（FAQ）和上面的 Postman JSON。因此 `sandbox = "no"`。

**与标准回调体的偏差（逐项）**：

- 没有 `{"pix":[{endToEndId, valor, horario, txid?, chave?, infoPagador?, devolucoes?}]}` 外层；没有 `pix` 数组。
- 没有 `endToEndId`（这是最关键的一项：Binance 的订单记录不携带 E2E）。
- 没有 `valor`/`horario` 的葡语命名字段；对应的是 `amount`/`indicatedAmount` 和 `createTime`（epoch ms）。
- 没有 `txid`、`chave`、`infoPagador`、`devolucoes`。
- 没有 `PUT /webhook/{chave}` 路径后缀；没有回调 body，只有 REST 轮询。
- `method` 是自由字符串；存款请求用 `apiPaymentMethod=pix`，提现请求用 `apiPaymentMethod=bank_transfer`，两者不是同一套枚举。

---

## 3. 账户持有人发出的 Pix

### 3.1 App 侧的两条“发出 Pix”路径

1. **BRL 提现（off-ramp）**：官方帮助文章《Como sacar BRL da Binance》第 2 步写的是 **“Selecione [Transferência Bancária (PIX)]”**，然后填银行、agência、conta、CPF；收款账户必须与 Binance 账户同一持有人。状态在 **`[Ativos] - [Histórico] - [Spot] - [Saques]`** 查看。来源：<https://www.binance.com/pt-BR/support/faq/detail/08722a3b5ad7465e8c74ddc0240cec4c>。
2. **Binance Pay 用 Pix 付款**：PF 用户可以用加密资产余额，按手机号/CPF/CNPJ/邮箱/随机键向任何 Pix 键付款，系统即时把 crypto 转成 BRL；页面有 **`[Detalhes da Transação Pix]`**。该功能“só será fornecida para usuários pessoas físicas do Brasil”，且“pagamentos só podem ser feitos usando criptomoedas”（BRL 余额不能直接用于 Pix）。来源：<https://www.binance.com/pt-BR/support/faq/detail/ceb63b7440ab480794fac517ae8ff8d9>。

### 3.2 API 侧：能发起，但不带 E2E

`POST /sapi/v2/fiat/withdraw` 是文档化的 BRL 提现接口，参数 `currency`（例如 BRL）、`apiPaymentMethod=bank_transfer`、`amount`、`accountInfo`。结合 App 的“Transferência Bancária (PIX)”文案，**这是 Binance 侧最接近“API 发起 Pix”的路径**；但 API 文档把方法命名为 `bank_transfer`，没有写 `pix`，也没有说明它走 Pix 还是 TED。这一点列入 Unverified。

- **是否带 endToEndId**：**否**。`POST` 的响应没有在 Postman 集合中给出示例；后续 `GET /sapi/v1/fiat/orders`/`get-order-detail` 的 schema 也没有 `endToEndId`。因此 `sent_pix.carries_e2e = "no"`。
- **是否能列历史**：**能**。`GET /sapi/v1/fiat/orders?transactionType=1` 列出提现订单，支持 `beginTime`/`endTime`、`page`、`rows`；默认最近 30 天，最大查询窗口/保留期未文档化。`GET /sapi/v1/fiat/get-order-detail?orderNo=...` 只能按已知 `orderNo` 查单笔。**不是**“只能按 id 查”，因为有列表。
- **webhook**：**没有**。没有状态回调；只能轮询。
- **谁能用**：API Key 是账户级自助功能，官方文档没有按个人/公司区分；公司账户存在（BRL FAQ 的 `Conta Corporativa`），但公司账户是否默认能创建/使用 Fiat API Key 未文档化（见 Unverified）。JSON 记 `who = "both"` 表示机构同时服务两类客户；Binance Pay 的 Pix 付款仅 PF，需在实现时区分。
- **历史深度**：Fiat orders 默认 30 天；Pay 交易历史是另一套（见 §4），默认 90 天、最大 90 天窗口、保留 18 个月。

### 3.3 Binance Pay 的 API 记录

`GET /sapi/v1/pay/transactions`（`Get Pay Trade History`）是用户级 API，不是商户 API：

- 默认最近 **90 天**；`startTime`/`endTime` 最大间隔 **90 天**；支持查询 **最近 18 个月**；`limit` 默认/最大 100。
- 字段：`orderType`（`PAY`、`PAY_REFUND`、`C2C`、`CRYPTO_BOX`、`C2C_HOLDING`、`PAYOUT` 等）、`transactionId`、`transactionTime`、`amount`、`currency`、`walletType(s)`、`fundsDetail`、`payerInfo`（`name`/`type`/`binanceId`/`accountId`）、`receiverInfo`（`name`/`type`/`email`/`binanceId`/`accountId`/`countryCode`/`phoneNumber`/`mobileCode`/`extend`，其中 `extend` 可带 `institutionName`/`cardNumber`/`digitalWalletId`）。
- **没有 `endToEndId`**；没有 CPF/CNPJ、没有 ISPB。它最多给出 Binance Pay 对手方的名字/Binance ID，不是银行侧的付款人/收款人信息。

来源：<https://raw.githubusercontent.com/binance/binance-api-swagger/master/spot_api.yaml>（`/sapi/v1/pay/transactions` 段）。

因此，若 DREX 需要“发出的 Pix + E2E”，Binance 侧**没有**一条完整路径；E2E 只能从收款行的回单/流水补，或用金额+时间做弱关联。

---

## 4. 流水（extrato）API

### 4.1 是否存在

**有，但它是“法币存取款订单历史”，不是银行式的完整账户流水。** 端点：

- `GET /sapi/v1/fiat/orders`：`transactionType` 必填（0=deposit，1=withdraw）；`beginTime`/`endTime`、`page`、`rows`；默认最近 30 天；`Weight(UID): 90000`。
- `GET /sapi/v1/fiat/get-order-detail?orderNo=...`：按订单号查单笔。
- `GET /sapi/v1/fiat/payments`：法币买卖历史（buy/sell），不是 Pix 流水。

### 4.2 每条 Pix 行带什么

| 需求字段 | Fiat orders 是否提供 | 精确字段/说明 |
|---|---|---|
| `endToEndId` | **否** | schema 中没有该字段；没有替代的 E2E 字段 |
| 对手方姓名 | **否** | 没有 `payerName`/`receiverName`/`counterparty`；`method` 只是支付方式字符串 |
| 对手方 CPF/CNPJ | **否** | 没有 document 字段 |
| 对手方银行/ISPB | **否** | 没有 bank/ISPB 字段 |
| 金额 | **是** | `amount`、`indicatedAmount` |
| 时间 | **是** | `createTime`、`updateTime`（epoch ms） |
| 订单号 | **是** | `orderNo` |
| 币种/方法/状态/费用 | **是** | `fiatCurrency`、`method`、`status`、`totalFee` |

来源：<https://raw.githubusercontent.com/binance/binance-api-swagger/master/spot_api.yaml>（`/sapi/v1/fiat/orders` schema）；Postman 的同一端点：<https://github.com/binance/binance-api-postman/blob/master/collections/Binance%20Fiat%20API.json>。

**注意口径**：如果把 `GET /sapi/v1/pay/transactions` 也算作“流水”，它的 `payerInfo`/`receiverInfo` 有对手方 `name`、`binanceId`、`email`、`phoneNumber`（商户场景还有 `institutionName`/`cardNumber`/`digitalWalletId`），但仍没有 CPF/CNPJ、没有 ISPB、没有 E2E。因此 JSON 的 `statement_api.carries_counterparty = "no"` 指的是 **Fiat/Pix 订单行**；Pay 历史有名字，但不是银行侧的身份/机构字段，不能替代 Pix 回单。

**谁能用**：有 API Key 的 Binance 账户持有人；官方文档没有按个人/公司区分，公司账户的 API 权限见 Unverified。JSON 记 `statement_api.who = "both"`，因为 Binance 同时提供个人和公司账户；具体到某个公司账户能否拉取，需要真实账户验证。

**历史深度**：Fiat orders 默认 30 天；带 `beginTime`/`endTime` 可以查更早，但**最大窗口和保留期未文档化**。`GET /sapi/v1/pay/transactions` 是另一套：18 个月保留、90 天最大窗口；它不是法币流水，但能补 Binance Pay 的付款记录。

**App/站点导出**：迁移 FAQ 问题 3 说历史、extratos、relatórios “continua acessível e exportável no app e no site”。官方没有公布这个导出文件的字段清单；因此“App 导出的 CSV/PDF 是否含 E2E/对手方”是 `unknown`。Fiat API 的字段是唯一可精确引用的机器记录。

### 4.3 与银行流水的差距

Binance 的 Fiat 流水是**订单视图**：一笔 Pix 存款对应一个 `orderNo`，一笔提现对应一个 `orderNo`；它不记录银行侧的付款人/收款人、ISPB、E2E、`txid`、`devolucoes`。对 DREX 来说，这只能用于“金额+时间+账户持有人”级别的对账，不能单独作为 E2E 主键。

---

## 5. 回单（comprovante）

### 5.1 App / 网银如何给回单

- **存款（Pix on-ramp）**：官方《Como Depositar BRL na Binance》要求先在 App 里建单，选 **`[Transferência Bancária (PIX)]`** 或 **`[Transferência Bancária (TED)]`**，然后复制 Pix 代码并在银行 App 授权；订单状态在 **`[Ativos] - [Histórico] - [Spot] - [Depósito]`** 查看。文章没有说 Binance 生成 PDF/图片回单，也没有展示 E2E。来源：<https://www.binance.com/pt-BR/support/faq/detail/53636607eebc42dbb513863b49bba98f>。
- **提现（Pix off-ramp）**：官方《Como sacar BRL da Binance》选 **`[Transferência Bancária (PIX)]`**，状态在 **`[Ativos] - [Histórico] - [Spot] - [Saques]`** 查看；同样没有 PDF/图片回单或 E2E 字段。来源：<https://www.binance.com/pt-BR/support/faq/detail/08722a3b5ad7465e8c74ddc0240cec4c>。
- **未来的 Área Pix**：迁移 FAQ 问题 8 明确把 **“comprovantes”** 列为未来 Área Pix 的功能之一（与 histórico、limites、QR Code 一起）。这说明截至 2026-12-07，完整的 Pix 回单功能尚未在官方文档中确认上线。来源：<https://www.binance.com/pt-BR/support/faq/detail/d79576b30c8240118a043129e0c21398>。
- **Binance Pay**：付款完成页有 **`[Detalhes da Transação Pix]`**，可保存收款人；文档没有说该页能导出 PDF、图片或带 E2E 的文本。来源：<https://www.binance.com/pt-BR/support/faq/detail/ceb63b7440ab480794fac517ae8ff8d9>。

### 5.2 E2E 标签、邮件、样本

- **E2E 标签**：`unknown`。Binance 的官方文档没有给 Pix 回单上的 E2E 字段名；Fiat API 的订单详情也没有 E2E。对存款，E2E 在**付款行**的回单上；对提现，E2E 在**收款行**的回单上。不能从 Binance 侧文档推断标签（例如是 `ID da transação`、`E2E ID` 还是 `EndToEndId`）。
- **是否邮件发回单**：`unknown`。BRL FAQ 只明确说“如果收款行拒绝提现，你会收到一封邮件”，这是拒绝通知，不是 Pix 回单。来源：<https://www.binance.com/pt-BR/support/faq/detail/2604a5d35bd947d485dc30d865539e3e>。
- **是否有公开真实样本**：**没有找到**。本次逐页检查了官方 [存款教程](https://www.binance.com/pt-BR/support/faq/detail/53636607eebc42dbb513863b49bba98f)、[提现教程](https://www.binance.com/pt-BR/support/faq/detail/08722a3b5ad7465e8c74ddc0240cec4c)、[迁移 FAQ](https://www.binance.com/pt-BR/support/faq/detail/d79576b30c8240118a043129e0c21398) 和 [Binance Pay Pix FAQ](https://www.binance.com/pt-BR/support/faq/detail/ceb63b7440ab480794fac517ae8ff8d9)：只有操作流程截图（存款页、提现页），没有 Pix 回单布局样本；仓库 `docs/research/receipt-layouts.md` 也没有 Binance 章节。因此 `sample_published = "no"`，`share_formats = ["unknown"]`。

**对 DREX 的含义**：今天不要把 Binance 当成“能提供 Pix 回单”的机构。它是**订单状态页**；真正的 Pix 回单在银行侧。只有当 Área Pix 正式上线并发布样本后，才值得写 Binance 回单解析器。

---

## 6. Open Finance

### 6.1 是否是账户数据的 data transmitter

**不是（截至 2026-12-07）。** 官方 Open Finance Brasil 参与者目录 `https://data.directory.openbankingbrasil.org.br/participants` 返回 105 个 `Status = Active` 的 organisation；逐个检查 `OrganisationName`/`LegalEntityName`，没有 `Binance`，也没有 `BBrasil`（`jq`/`grep` 可复现）。目录中也没有 ISPB `68757681` 对应的条目。注意：该目录是“已加入并激活”的机构清单；Binance 作为 2026-10-29 才开始提供支付账户的新主体，可能尚未完成 Open Finance 接入，但这不等于它永远不会加入。

仓库跨 lane 的 `_aggregator-coverage.json` 也记录了同一天的官方目录快照：105 个 active organisations、213 个 active brands、137 个有 active accounts API 的 brand；Binance 不在其中。

### 6.2 聚合商是否列出 Binance

**没有一家可读的静态名单列出 Binance。** 逐家核对（`_aggregator-coverage.json` 的 `institutions_source_url` + 本次直接抓取；机构数是同日快照）：

| 聚合商 | 覆盖页 | 结果 |
|---|---|---|
| **Pluggy** | <https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage> | 页面 200；列出 142 家机构（含 Nubank、Itaú、Bradesco 等），**无 Binance** |
| **Belvo** | <https://developers.belvo.com/products/aggregation_brazil/aggregation-brazil-institutions> | 页面 200；29 家，**无 Binance** |
| **Klavi** | <https://docs.klavi.ai/connect/participant-institutions> | 页面 200；70 家，**无 Binance** |
| **Celcoin** | <https://developers.celcoin.com.br/docs/listar-marcas-no-open-finance> | 仓库快照记录其不发布静态名单，实时解析 Open Finance 目录；目录无 Binance，故其可用品牌里也没有 |
| **Openi / Openi4Devs** | <https://developer.openi.com.br/docs/openfinance/connectors/list-connectors> | 仓库快照记录 `GET /v1/connectors` 未认证返回 401；无静态名单；不能确认 Binance |
| **Lina (Data Link)** | <https://lina-itp.readme.io/reference/listinstitutions> | 仓库快照记录为动态返回 Open Finance 参与者；无静态名单；不能确认 Binance |
| **Iniciador** | <https://iniciador.com.br/produtos/dados-bancarios> | 仓库快照记录文档站转 Clerk 登录墙；无静态名单；不能确认 Binance |
| **Tecnospeed PlugBank** | <https://atendimento.tecnospeed.com.br/hc/pt-br/articles/35369165374871-Bancos-Dispon%C3%ADveis-para-Extratos-Open-Finance> | 本次抓取 HTTP 403；仓库快照记录 136 家，**无 Binance** |

因此 JSON 的 `open_finance.aggregators = []` 表示“没有确认任何聚合商支持 Binance”；不是说“所有聚合商都明确拒绝”。对动态/403 的几家，结论是 `unknown`，已列入 Unverified。

---

## 7. 成本与摩擦

### 7.1 已公布的费用

- **开户/支付账户**：免费。迁移 FAQ 问题 5：“não há custo para sua abertura”。来源：<https://www.binance.com/pt-BR/support/faq/detail/d79576b30c8240118a043129e0c21398>。
- **Pix 存款**：免费。BRL 银行转账 FAQ 的费用表：`Pessoal` 存款 `Grátis`；`Empresarial` 存款 `Grátis`。来源：<https://www.binance.com/pt-BR/support/faq/detail/2604a5d35bd947d485dc30d865539e3e>。
- **Pix 提现**：同一张表写 `Pessoal` 提现 **`3,5 BRL`**，`Empresarial` 提现 **`Grátis`**。该 FAQ 可能早于 2026-10-29 的迁移；当前费率页从本网络返回 HTTP 202/空，无法确认迁移后是否仍为 3.50 BRL。因此 JSON 的 `cost_notes` 明确标注“published but possibly pre-migration”。
- **API 费用**：没有公布按调用计费；Fiat API 的 `Weight(UID): 90000` 是速率/权重成本，不是货币费用。
- **限额**：BRL FAQ 给出个人/公司分级限额（个人 Level 1 约 USD 10,000/月；公司 Level 1 存款 < BRL 100,000、提现 < BRL 500,000 等）。这些限额可能随迁移/KYC 变化，需以账户实际页面为准。来源同上。

### 7.2 接入摩擦

- **没有 BCB API Pix 合同/证书流程**，因为不提供该产品；不需要 OAuth scope、mTLS、CA 或 IP allowlist。
- **Fiat API 是自助 API Key**：在 Binance API Management 创建 Key，默认 `Enable Reading`；要 API 提现，需在 UI 打开提现权限。没有公布人工审批、最低合同、最低月量或生产凭证等待时间。来源：<https://developers.binance.com/en/docs/products/fiat/quick-start.md>。
- **KYC**：需要完成身份验证；Binance Pay 的 Pix 功能还要求 PF、CPF、非护照验证。来源：Pay FAQ <https://www.binance.com/pt-BR/support/faq/detail/ceb63b7440ab480794fac517ae8ff8d9>。
- **同持有人限制**：当前存款/提现仅限同一 CPF/CNPJ；公司/个人账户不能互转；BRL FAQ 还说提现到联名账户、MEI、EIRELI 可能不被接受。这是公司账户的主要摩擦。来源：迁移 FAQ 问题 8；BRL FAQ。
- **没有 webhook**：Fiat API 只能轮询；`orders` 的权重 90000 UID 很高，轮询频率要保守。
- **没有 Pix 沙箱**：无法在生产前用测试 Pix 验证；只能靠文档和真实小额。
- **没有 E2E**：这是最大的数据摩擦；对账必须依赖银行侧回单/流水。

---

## 8. DREX 需要为 Binance 做什么

### 8.1 最佳可用路径

**个人账户（PF）**：

1. 在 Binance API Management 创建 API Key（默认读权限），用 `X-MBX-APIKEY` + HMAC-SHA256 调用 `GET /sapi/v1/fiat/orders`。
2. 分别拉 `transactionType=0`（收到的 Pix 存款）和 `transactionType=1`（发出的 BRL/Pix 提现）；用 `beginTime`/`endTime` 分页（`page` 从 1 开始，`rows` 最大 500）。
3. 将每行映射为 DREX canonical item：`orderNo` -> `external_id`（建议加前缀 `binance:`），`amount`/`indicatedAmount` -> `valor`，`createTime` -> `horario`，`fiatCurrency`/`method`/`status` -> metadata；`endToEndId = null`。
4. 用付款行（存款）或收款行（提现）的 Pix 回单/流水补 `endToEndId`、对手方姓名/CPF/CNPJ/ISPB；用金额+时间+持有人 CPF/CNPJ 做匹配，匹配不上就保留为 `unmatched`，不要伪造 E2E。
5. 单笔状态用 `GET /sapi/v1/fiat/get-order-detail?orderNo=...` 刷新；没有 webhook，按保守间隔轮询。
6. 备选：App/站点的历史导出（迁移 FAQ 问题 3 说可导出），但字段未公布；只有在拿到真实导出文件后才写解析器。

**公司账户（PJ）**：

- 同一套 Fiat API、同一个 ISPB；公司账户有独立的限额/费用（BRL FAQ 的 `Conta Corporativa` 表）。公司账户同样没有 E2E、没有 Open Finance。
- 需要先确认公司账户的 API Key 权限和提现权限；MEI/EIRELI 的提现限制要先在账户页面验证，不能假设与普通 PJ 相同。
- 如果公司只需要“进 Binance 的 Pix”记录，仍用 `GET /sapi/v1/fiat/orders?transactionType=0`；如果公司需要“从 Binance 发出的 Pix”，用 `transactionType=1`，但 E2E 只能从收款行补。

### 8.2 具体工作项（可直接建 ticket）

1. **不要写 BCB API Pix connector**：没有 `/cob`、`/cobv`、`/pix`、`PUT /webhook/{chave}`、OAuth scope、mTLS 证书、标准回调体。写了也无法对接。
2. **写 Binance Fiat API puller**：
   - 认证：`X-MBX-APIKEY` + HMAC-SHA256（query/body + `timestamp` + `recvWindow` + `signature`）。
   - 端点：`GET /sapi/v1/fiat/orders`；`transactionType` 必填；`page`/`rows` 分页；`beginTime`/`endTime` 用 epoch ms。
   - 字段映射：`orderNo`、`fiatCurrency`、`indicatedAmount`、`amount`、`totalFee`、`method`、`status`、`createTime`、`updateTime`。
   - 去重键：`binance:{orderNo}`；同一 `orderNo` 的 `status` 更新用 upsert。
3. **写 E2E 补全器**：从银行侧 Pix 回单/流水（付款行或收款行）提取 E2E，按金额+时间+CPF/CNPJ 与 Binance 订单匹配；匹配失败标 `unmatched`，不生成假 E2E。
4. **写状态轮询**：`GET /sapi/v1/fiat/get-order-detail?orderNo=...`；没有 webhook；注意 `orders` 的 90000 UID 权重。
5. **写 Binance Pay 解析（可选，PF）**：`GET /sapi/v1/pay/transactions`，90 天窗口/18 个月保留/limit 100；字段 `transactionId`、`orderType`、`transactionTime`、`amount`、`currency`、`payerInfo`/`receiverInfo`；仍然没有 E2E、没有 CPF/CNPJ/ISPB。
6. **写公司账户分支**：同一 puller，但用公司账户的 API Key；单独处理 `Conta Corporativa` 限额、MEI/EIRELI 提现限制；不要假设个人/公司可互转。
7. **Área Pix 监控**：等 Binance 正式上线“向第三方收/发 Pix + comprovantes + histórico”后，再写回单解析器；在此之前 `e2e_label`/`share_formats` 保持 `unknown`。
8. **Open Finance 监控**：定期拉 `https://data.directory.openbankingbrasil.org.br/participants`，看 Binance 是否出现；不要现在接聚合商。
9. **不要依赖 App 导出的字段**：官方只说“可导出”，没有字段契约；先以 Fiat API 为准。

### 8.3 对 DREX 数据模型的影响

- Binance 的 `orderNo` 不是 Pix E2E，不能作为跨机构主键；只能作为 `source_external_id`。
- 一笔 Pix 在 Binance 侧是“订单”，在银行侧是“Pix 交易”；两者需要 `amount + timestamp + holder document` 的弱关联。若同金额同时间多笔，关联会歧义；需要人工/规则消歧。
- 如果 DREX 只聚合“所有者自己的账户”，Binance 的存款来自所有者自己的银行账户，银行侧通常已有 E2E；Binance 侧只是补充“到账/订单状态”。如果未来 Área Pix 允许第三方收款，Binance 侧没有 E2E 会成为真正的缺口。

---

## Unverified

以下各项在正文中已标 `unknown`，这里集中列出，便于后续闭环：

1. **提现 API 的实际 rail**：`POST /sapi/v2/fiat/withdraw` 的 `apiPaymentMethod=bank_transfer` 是否真的走 Pix（App 文案是 “Transferência Bancária (PIX)”），还是 TED/银行转账；API 文档没有写 `pix`。
2. **存款 API 的响应体**：`POST /sapi/v1/fiat/deposit` 是否返回 Pix copia-e-cola/QR/`orderNo`，还是仅确认；Postman 集合没有响应示例。
3. **Fiat orders 的最大查询窗口/保留期**：文档只写“未传 begin/end 时返回最近 30 天”；带时间范围能查多远、历史保留多久，未文档化。
4. **Fiat orders 的 `method` 值**：是否会出现 `Pix`，以及是否覆盖 2026-10-29 迁移前的记录；schema 只给 `"BankAccount"` 示例。
5. **Fiat API 的巴西适用性**：文档是全球 API，没有写“巴西个人/公司账户均可使用”；需要真实账户验证。
6. **回单格式/E2E 标签/分享方式/邮件**：没有官方 Binance Brasil Pix 回单样本或字段文档；`share_formats`、`e2e_label`、`emails_receipt` 均为 `unknown`。
7. **是否邮件发 Pix 回单**：BRL FAQ 只记录“收款行拒绝提现时发邮件”，不是回单。
8. **Área Pix 是否已上线**：2026-11-05 FAQ 说“futuramente”；2026-12-07 没有找到上线公告/新 FAQ。
9. **Open Finance 义务**：Binance 是否会在 2026 迁移后被要求加入 Open Finance Brasil；当前官方目录无 Binance。
10. **1,997 个 PJ 密钥的归属**：是公司账户持有人、商户，还是 Binance 自己的 CNPJ 密钥；DICT 聚合不识别持有人。
11. **Binance Pay Pix 是否出现在 `GET /sapi/v1/pay/transactions`**：`orderType` 枚举没有 `PIX`；可能归入 `PAY`/`PAYOUT`，未确认。
12. **Pix 密钥是否自动创建**：官方 2026 FAQ 只提“未来 Área Pix 的密钥管理”；自动创建的说法来自二手新闻/投诉，未在一手文档确认。
13. **迁移后的提现费率/限额**：当前费率页从本网络返回 HTTP 202/空；只有旧 BRL FAQ 的 3.50 BRL（个人）/免费（公司）数据。
14. **Fiat API 的精确速率限制**：`orders` 权重 90000 UID 已公布；`get-order-detail`、`deposit`、`withdraw` 的权重/限额未公布。
15. **公司账户的 API 权限**：公司账户是否默认可以创建 API Key、是否需要额外审批、提现权限是否与个人相同；未文档化。
16. **`api_pix.who` / `api_pix.webhook_auth`**：因为不提供 BCB API Pix，没有“面向谁”的 API 受众，也没有回调认证可写；JSON 用 `unknown` 表示“不适用/未确认”，不是“存在但未知”。
17. **聚合商覆盖的完整性**：Pluggy、Belvo、Klavi 和官方目录可读且确认无 Binance；Celcoin/Openi/Lina/Iniciador 是动态或登录墙，Tecnospeed 本次 HTTP 403，因此这几家的“无 Binance”是 `unknown`，不是已证伪。

---

## 主要来源（按出现顺序）

- BCB Pix 参与者 CSV（2026-12-07）：<https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv>
- Binance 开发者文档全量目录（llms.txt）：<https://developers.binance.com/en/docs/llms.txt>
- BCB Pix 参与者落地页：<https://www.bcb.gov.br/estabilidadefinanceira/pix-participantes>
- BCB ChavesPix OData（2026-11-30）：<https://olinda.bcb.gov.br/olinda/servico/Pix_DadosAbertos/versao/v1/odata/ChavesPix(Data='2026-11-30')>
- Binance 迁移 FAQ（2026-11-05 更新）：<https://www.binance.com/pt-BR/support/faq/detail/d79576b30c8240118a043129e0c21398>
- Binance BRL 银行转账 FAQ：<https://www.binance.com/pt-BR/support/faq/detail/2604a5d35bd947d485dc30d865539e3e>
- Binance 存款 BRL 教程：<https://www.binance.com/pt-BR/support/faq/detail/53636607eebc42dbb513863b49bba98f>
- Binance 提现 BRL 教程：<https://www.binance.com/pt-BR/support/faq/detail/08722a3b5ad7465e8c74ddc0240cec4c>
- Binance Pay Pix FAQ：<https://www.binance.com/pt-BR/support/faq/detail/ceb63b7440ab480794fac517ae8ff8d9>
- Binance 开发者文档目录：<https://developers.binance.com/en/docs/catalog>
- Binance Fiat 产品 change-log：<https://developers.binance.com/en/docs/products/fiat/change-log.md>
- Binance Fiat quick-start（API Key/HMAC）：<https://developers.binance.com/en/docs/products/fiat/quick-start.md>
- Binance Fiat API 官方 Postman：<https://github.com/binance/binance-api-postman/blob/master/collections/Binance%20Fiat%20API.json>
- Binance Spot/Fiat/Pay 官方 Swagger：<https://raw.githubusercontent.com/binance/binance-api-swagger/master/spot_api.yaml>
- Binance Pay webhook 公共规则（仅用于说明“不是 Pix webhook”）：<https://developers.binance.com/en/docs/products/binance-pay-merchant/webhook-common.md>
- Open Finance Brasil 参与者目录：<https://data.directory.openbankingbrasil.org.br/participants>
- Pluggy 覆盖：<https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage>
- Belvo 覆盖：<https://developers.belvo.com/products/aggregation_brazil/aggregation-brazil-institutions>
- Klavi 覆盖：<https://docs.klavi.ai/connect/participant-institutions>
- Celcoin 覆盖：<https://developers.celcoin.com.br/docs/listar-marcas-no-open-finance>
- Openi 覆盖：<https://developer.openi.com.br/docs/openfinance/connectors/list-connectors>
- Lina 覆盖：<https://lina-itp.readme.io/reference/listinstitutions>
- Iniciador 覆盖：<https://iniciador.com.br/produtos/dados-bancarios>
- Tecnospeed PlugBank 覆盖：<https://atendimento.tecnospeed.com.br/hc/pt-br/articles/35369165374871-Bancos-Dispon%C3%ADveis-para-Extratos-Open-Finance>
