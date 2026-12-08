# Celcoin — 作为账户与 Pix 提供方的兼容性侦察（DREX）

调研日期：2026-12-08（UTC）。范围：Celcoin 作为 **BaaS / 核心银行 / Pix 直接参与者**，即“别人的品牌跑在 Celcoin 上、账户开在 Celcoin”的那条线；**不是** Celcoin 作为 Open Finance 聚合商去读别家银行的那条线（后者已在 `docs/research/aggregators.md` §2.5 记录，本文只做交叉引用，不重复）。

仓库只读；本文件与 `celcoin.json` 是唯一产出。原始抓取件在 `/fast/scratch/drex/banks/raw/`（`cel-*`、`cel2-*`、`j-*`、`site-*`、`zd-art-*`、`of-participants.json`）。

证据等级：**官方开发文档 / 官方帮助中心 / BCB 与 Open Finance 名录** > **Celcoin 官网与官方案例页** > **合作品牌自己的页面** > **聚合商公开文档**。凡未能从一手来源确认的，正文写 `unknown`，并在第 9 节列出。

**一句话结论。** Celcoin 不面向个人零售开户，也不发行自己的消费者 App；它是 B2B 的支付机构（ISPB `13935893`），账户以 **白标** 形式挂在合作品牌下（已确认 Jota、Velotax、PipeImob 等）。它给这些品牌提供完整的 Pix 收发 API、两代 webhook、以及一份“详细流水”（power-movement）接口，**详细流水里带 `endToEndId`、对手方姓名/CPF-CNPJ/ISPB**——这在巴西的银行 API 里很少见。代价是：全部生产调用要 **mTLS + IP 白名单 + OAuth2 client_credentials**，没有公开价格，必须走 B2B 合同与人工 homologação；而且**回单不由 Celcoin 生成**，由品牌自己用 webhook 字段拼。

---

## 1. 身份：账户持有人到底在和谁打交道

### 1.1 只有一个法人

| 项目 | 值 | 来源 |
|---|---|---|
| 官方名称（BCB / Open Finance 名录） | `CELCOIN INSTITUIÇÃO DE PAGAMENTO S.A.`（名录写作无重音 `CELCOIN INSTITUICAO DE PAGAMENTO S.A.`） | BCB `server/data/participants.json`（`ispb: 13935893`）；Open Finance Directory participants 条目 `OrganisationId c55ceb2e-c9fb-4989-8ed1-39208d6d7951` |
| ISPB | **13935893** | `server/data/participants.json`；Open Finance 名录同一条目 |
| CNPJ | **13.935.893/0001-09** | Celcoin 页脚（<https://developers.celcoin.com.br/docs/sobre-o-pix> 页脚；<https://www.celcoin.com.br/> 页脚） |
| 机构类型 | Instituição de Pagamento（IP），**不是银行**；自称“Participante Direto do Pix” | 官网首页 <https://www.celcoin.com.br/>（“Iniciador e detentor de contas de Open Finance e Participante Direto do Pix. Licença do Banco Central (BC) para atuar como Instituição de Pagamento.”） |
| BCB 参与方式 | 名录 `Flags` 含 `Obrigatório no arranjo Pix`、`Habilitada para Iniciação de Pagamento`、`ITP - JSR`、`ITP - Pix automático`；`Size: IP INICIADORA` | Open Finance Directory participants（同上） |
| Open Finance 角色 | `DADOS` + `CONTA` + `PAGTO` 三个 Federation role 均 `Active` | 同上，`OrgDomainRoleClaims[].RegistrationId` = `13935893-OBB-DADOS` / `-CONTA` / `-PAGTO` |

没有第二个“Celcoin 银行”实体；`server/data/participants.json` 里只有一条 `CELCOIN IP S.A.`（ISPB `13935893`，`short_name: null`）。注意：Pluggy 把连接器叫 `Rede Celcoin`，那是 Celcoin 历史上面向小微商户的 recarga/收款 App 品牌（2026 年 1 月已下线，见 §1.3），**不是另一个法人**——帮助中心原文：“A **Rede Celcoin** foi descontinuada em janeiro de 2026” (<https://suporte.celcoin.com.br/hc/pt-br/articles/51237448469787>)。

### 1.2 客户类型：个人（PF）与公司（PJ）都有，但都不是 Celcoin 直接获客

- Celcoin 的 BaaS 文档明确写 “Suporte completo para contas **PF e PJ**”“Realização de KYC … para contas de Pessoa Física e Pessoa Jurídica” — <https://www.celcoin.com.br/cel_banking/banking-as-a-service/>。
- 白标 App/网银 mybenk：“Abertura de Contas **PFs, PJs** e de seus colaboradores”“Aplicativo e internet banking white label” — <https://www.celcoin.com.br/mybenk/>。
- 账户开在 Celcoin（不是开在品牌）：Velotax 案例原文 “ele abre uma **conta digital Celcoin** diretamente dentro do ambiente do Velotax” — <https://www.celcoin.com.br/insights/caso-de-uso-velotax/>；Jota 个人页原文 “É uma **conta de pagamento na infraestrutura da Celcoin**, instituição de pagamento autorizada pelo Banco Central” — <https://jota.ai/conta-pessoa-fisica>。
- **MEI**：文档没有单独的 MEI 条款。MEI 是 CNPJ（PJ），理论走 PJ onboarding；Celcoin 只在 Pix 限额页顺带提到监管对 “pessoas físicas, incluindo MEIs” 的夜间限额（<https://developers.celcoin.com.br/docs/sobre-o-pix>）。**MEI 是否能单独开户未确认**，见第 9 节。

### 1.3 哪些品牌跑在 Celcoin 上（公开可证的）

Celcoin 官网 “Casos de uso” 列表（<https://www.celcoin.com.br/caso-de-uso/>）与各案例页；只列与 **账户/Pix** 相关的，纯信贷/催收案例标注出来，避免误判为“账户品牌”。

| 品牌 | 与 Celcoin 的关系（原文要点） | 是否有 Celcoin 账户 | 来源 |
|---|---|---|---|
| **Jota**（WhatsApp 财务助手） | “Jota integra à sua plataforma soluções de **Banking as a Service**, recebimento de contas, **Pix** e cobrança automatizada”；个人页说资金托管在 Celcoin | 是（PF 支付账户） | <https://www.celcoin.com.br/insights/caso-de-uso-jota/>；<https://jota.ai/conta-pessoa-fisica> |
| **Velotax**（信贷/IRPF 预付） | “o cliente … abre uma **conta digital Celcoin** diretamente dentro do ambiente do Velotax”；BaaS + CCB | 是 | <https://www.celcoin.com.br/insights/caso-de-uso-velotax/> |
| **PipeImob**（房产交易） | “**Abertura de contas digitais** integradas；cash-in e cash-out；cartão white label；QR codes Pix” | 是 | <https://www.celcoin.com.br/insights/caso-de-uso-pipeimob/> |
| **SuperSim**（非优质信贷） | “bancarização da Celcoin … liquidação via Pix”，放款走 Pix | 账户/放款通道，非零售账户品牌 | <https://www.celcoin.com.br/insights/caso-de-uso-supersim/> |
| **Sigo**（公交票务） | Celcoin 提供 “infraestrutura completa de **Pix** para pagamentos”；Sigo 自己是金融层 | 否（Pix 收单基础设施） | <https://www.celcoin.com.br/insights/caso-de-uso-sigo/> |
| **Americanas** | BNPL/CDC + Conta Escrow + “Emissão de boleto e **Pix**” | 否（信贷/托管） | <https://www.celcoin.com.br/insights/caso-de-uso-americanas/> |
| **C&A Pay** | 催收/资产管理（Gestão de Ativos e Cobrança） | 否 | <https://www.celcoin.com.br/insights/caso-de-uso-cea-pay/> |
| **Fintech do Corban** | Consignado as a Service | 否 | <https://www.celcoin.com.br/insights/caso-de-uso-fintech-corban/> |

Celcoin 自己明确把零售关掉了：`Rede Celcoin` 下线公告写 “A Celcoin reestruturou sua estratégia, **encerrando o varejo para focar no mercado corporativo**, oferecendo tecnologia B2B (Banking as a Service) para empresas e fintechs”；App 停用后 “o histórico não está acessível”，extrato/comprovante 只能找客服 (<https://suporte.celcoin.com.br/hc/pt-br/articles/51237448469787>)。这解释了为什么个人没有直连 API：Celcoin 的零售入口已经不存在，只剩合作品牌。

Celcoin 自称 “+6 mil clientes entre bancos digitais, fintechs…”（首页），但**公开点名且能证明“账户在 Celcoin”的只有 Jota / Velotax / PipeImob 三家**；其余属于支付、信贷或托管。第 9 节把“还有哪些品牌”列为未确认。

---

## 2. Banco Central API Pix（收款侧）

### 2.1 是否提供、给谁

| 问题 | 答案 | 证据 |
|---|---|---|
| 是否提供 | **是**，作为 BaaS 的核心模块（cash-in / cash-out / DICT / 退款 / Pix Automático / Pix Indireto） | <https://developers.celcoin.com.br/docs/pix-cash-in-receber>；<https://developers.celcoin.com.br/docs/pagar-e-transferir-com-pix-cashout>；<https://developers.celcoin.com.br/docs/sobre-o-pix-indireto> |
| 给谁 | **只给签约的 BaaS 客户（公司/品牌）**；账户持有人（PF 或 PJ）通过品牌的 App/网银使用，拿不到 API 凭证 | 合同与凭证流程见 §2.2；mybenk 白标前端 <https://www.celcoin.com.br/mybenk/> |
| 个人能否直接开 | 否：没有个人开发者门户、没有个人 API 套餐；个人只能开合作品牌账户 | 同上；<https://www.celcoin.com.br/cel_banking/banking-as-a-service/> |
| MEI | 走 PJ 流程（CNPJ）；单独文档未确认 | 见第 9 节 |

收款方式（BaaS）覆盖：**代理行+账号**、**随机键**、**CPF/CNPJ/邮箱/电话键**、**静态 QR**、**动态 QR（immediate）**、**动态 QR（duedate）** — <https://developers.celcoin.com.br/docs/pix-cash-in-receber>。

另外 Celcoin 还卖 **Pix 间接参与者（Participante Indireto Pix）**：品牌用自己的 ISPB 接进 SPI，Celcoin 做直接参与者转发；原文 “as chaves registradas no ISPB do Participante Indireto”“O nome do participante indireto aparecerá nos comprovantes” — <https://developers.celcoin.com.br/docs/sobre-o-pix-indireto>。这条线对 DREX 意味着：同一个品牌可能有**两个 ISPB**（自己的 + Celcoin 的 `13935893`），webhook 里的 `bank` 会不同。

### 2.2 怎么拿凭证（门户 / 合同 / 网银步骤）

官方流程（<https://developers.celcoin.com.br/docs/obtendo-acesso-%C3%A0s-apis>）：

1. **Sandbox**：向销售或支持提交 **CNPJ、Razão Social、想测的产品**；拿 `client_id` / `client_secret`。Sandbox 不强制 mTLS。
   - Base URLs：`https://sandbox.openfinance.celcoin.dev/`（其余产品）、`https://tpp-sandbox.openfinance.celcoin.dev/`（Open Finance）、`https://api.sandbox.cel.cash/v2`（Cash）。
   - 凭证也可以在 <https://agents.celcoin.ai/> 获取（2026 年新入口）。
2. **Homologação（人工验收）**：必须用**自己的应用**跑测试，不接受 Postman/Swagger 结果（webhook 注册等初始步骤除外）；把证据填进产品对应的 “Roteiro de homologação” PDF，发给你们 onboarding 分析师或 homologação 团队。Celcoin 计划把流程迁到 **cel_agents / Quality Gate**，但截至抓取时旧流程仍有效 — <https://developers.celcoin.com.br/docs/homologacao-celcoin>。
3. **生产凭证**：roteiro 全部通过 → 合同与安全校验 → security 团队发凭证；**需要公司法定代表人或代理人的邮箱，域名必须登记在公司/法人名下** — 同上。
4. **mTLS 证书**：由 Celcoin 自己的根 CA 签发（自签根），向 onboarding 分析师或支持申请；**生产环境所有请求都必须带 `.crt` + `.key`** — <https://developers.celcoin.com.br/docs/mtls>。
5. **IP 白名单**：生产还需“**liberação prévia dos IPs que farão as requisições**” — <https://developers.celcoin.com.br/docs/obtendo-acesso-%C3%A0s-apis>。
6. **OAuth2**：`POST /v5/token`，`grant_type=client_credentials`，`multipart/form-data`，token 有效期 **2400 秒**；之后 `Authorization: Bearer <token>` — 同上；参考页 <https://developers.celcoin.com.br/reference/token>。

### 2.3 OAuth scopes

**没有文档化的 scope 列表。** 全部示例都是 `client_credentials` + 无 `scope` 参数；token 端点只列 `client_id`、`client_secret`、`grant_type`（<https://developers.celcoin.com.br/reference/token>）。这与 BCB API Pix 标准的 `pix.read` / `pix.write` / `cob.read` 等 scope 模型不同，属于**偏差**。是否有隐藏 scope 要求 = `unknown`。

### 2.4 证书要求

- 生产：mTLS 强制；证书由 Celcoin 签发（“A organização que implementa o mTLS atua como sua própria autoridade de certificação … será utilizado um certificado raiz próprio”）。
- Sandbox：mTLS 可选（“a ausência do certificado mTLS não bloqueia as requisições”）。
- 来源：<https://developers.celcoin.com.br/docs/mtls>；<https://developers.celcoin.com.br/docs/obtendo-acesso-%C3%A0s-apis>。

### 2.5 沙箱

有，且分产品三套 base URL（见 §2.2）；Pix 沙箱测试键官方给出：`testepix@celcoin.com.br`、CPF `34331554376`、CNPJ `13935893000370`、EVP `93981962-9505-474d-9899-dcb0be3d40c4`、电话 `+5511928434936` — <https://developers.celcoin.com.br/docs/transferencia-para-uma-chave-pix>。Open Finance 侧另有 Bricks Demo（模拟 detentora，CPF `12345678909`，`user01`/`12345678`）— <https://developers.celcoin.com.br/docs/detentora-de-contas-ambiente-sandbox>。

### 2.6 Webhook：注册方式、鉴权、重试

**注册**（按事件订阅，`POST /baas/v2/webhook/subscription`）：

```json
{
  "entity": "pix-payment-out",
  "webhookUrl": "https://cliente.exemplo.com/webhook",
  "auth": { "login": "usuario", "pwd": "senha", "type": "basic" },
  "headers": [{ "name": "Api-Key", "value": "..." }]
}
```

- 同一事件可注册多条路由，删除/更新时用 `SubscriptionId` 区分。
- 事件清单（BaaS）：`pix-payment-in`、`pix-payment-out`、`pix-reversal-in`、`pix-reversal-out`，以及 Pix Automático、DICT portability/claim、MED 2.0、TED、charge、judicial 等几十个 entity。
- 来源：<https://developers.celcoin.com.br/docs/gerenciamento-de-webhook>；事件枚举在 <https://developers.celcoin.com.br/docs/templates-de-webhooks-do-baas>（`GET /baas/v2/webhook/entity/list`）。

**回调鉴权**：**header token**，二选一 —

- `Basic`：Celcoin 用你配置的 `login`/`pwd` 发 `Authorization: Basic …`；
- `JWT`：Celcoin 先打你配置的 `urlAuth` 取 token（`responsePathToken` 指定字段），再带 JWT；
- 另可加任意**自定义 HTTP header**（如 `Api-Key`、`X-Ambiente`），Celcoin 在每次 POST 都带上。

注册参数与回调文档里**未见** mTLS、IP 白名单或 HMAC/签名字段：可配置的只有 `webhookUrl`、`auth`（Basic/JWT）和自定义 headers（<https://developers.celcoin.com.br/docs/gerenciamento-de-webhook>）。JSON 里记 `webhook_auth: "header_token"`。

**重试**：你返回非 `200`（如 500/404）时 Celcoin 进入重试；“**Pix：最长 24 小时窗口，间隔递增**”；DDA 是 10 次 × 10 秒 — <https://suporte.celcoin.com.br/hc/pt-br/articles/26503690105755>。另有 **Webhook Reenvio** 模块，可查已发数量/详情并重发，**只能查 7 天内**（<https://developers.celcoin.com.br/docs/reenvio-de-webhook>）。注意 Celcoin 明确说 webhook 是“事务性通知”，**不要拿来当流水**，流水以 Celcoin 的 extrato 为准（<https://developers.celcoin.com.br/docs/gerenciamento-de-webhook>）。

### 2.7 回调体与标准的偏差

标准 BCB 回调体是 `{"pix":[{endToEndId, valor, horario, txid?, chave?, infoPagador?, devolucoes?}]}`。Celcoin 的 **BaaS 新模板**完全不是这个形状：

```json
{
  "createTimeStamp": "2026-02-04T11:54:27.2743201",
  "body": {
    "amount": 194,
    "debitParty": { "bank": "13935893", "taxId": "33735789000188",
                    "accountType": "CACC", "name": "...", "branch": "0030", "account": "3794245" },
    "creditParty": { "bank": "13935893", "taxId": "00000000000", "accountType": "TRAN",
                     "name": "...", "branch": "0001", "key": "00000000000", "account": "..." },
    "currentBalance": 34883926.35,
    "endToEndId": "E139358932026020414547uzUUCPfto4",
    "paymentType": "IMMEDIATE",
    "initiationType": "DICT",
    "transactionType": "RECEIVEPIX",
    "urgency": "HIGH",
    "remittanceInformation": "",
    "oldBalance": 34883732.35,
    "id": "37ae14d3-...",
    "transactionIdentification": ""
  },
  "entity": "pix-payment-in",
  "status": "CONFIRMED"
}
```

来源：<https://developers.celcoin.com.br/docs/webhook-cash-in>；cash-out 同形状：<https://developers.celcoin.com.br/docs/modelo-webhook-cash-out>。

逐项偏差（DREX 必须处理）：

1. **没有 `pix` 数组**：`{"createTimeStamp", "body", "entity", "status"}`，一次一个事件；`entity` 决定语义（`pix-payment-in` / `pix-payment-out` / `pix-reversal-in` / `pix-reversal-out`）。
2. **字段改名**：`valor`→`amount`；`horario`→`createTimeStamp`；`infoPagador`→`debitParty`（含 `name`、`taxId`、`bank`=ISPB、`branch`、`account`、`accountType`）；收款键在 `creditParty.key`；`txid`→`transactionIdentification`。
3. **`amount` 单位未写明且示例互斥**：webhook 示例 `194`（若为分则 R$1.94），但同一文档的 `currentBalance` 是 `34883926.35`（元）；extrato/receipt-query 示例 `amount: 21`、`0.66` 又是元。**必须以实际回调核对，不能按示例硬编码**（第 9 节列为未确认）。
4. **时间戳格式不一致**：新模板是 ISO 无时区 `2026-02-04T11:54:27.2743201`；旧模板页明确说 `createdTimestamp` 是 “**MM/DD/YYYY hh:mm:ss**”、巴西时区 UTC−03:00（<https://developers.celcoin.com.br/docs/modelos-de-webhooks-do-pix>）。`pix-reversal-in` 又出现 `2026-11-19T15:02:55.6950744`（无 offset）。
5. **退款不是 `devolucoes[]`，是独立 entity**：`pix-reversal-out`（你收到的 Pix 被退回）带 `originalEndToEndId`（原 `E…`）、`returnIdentification`（**退款自己的 `D…` id**，文档明确 “EndToEnd da transação de devolução”）、`reason`（`BE08/FR01/MD06/SL02`）、`originalPaymentId`；`pix-reversal-in`（你发出的 Pix 被退回）带 `originalEndToEndId`、`originalEntoEndId`（原文如此，拼写错误；同一对象还同时有正确的 `originalEndToEndId`）、`returnIdentification`。来源：<https://developers.celcoin.com.br/docs/webhook-cash-in>（reversal-out）、<https://developers.celcoin.com.br/docs/modelo-webhook-cash-out>（reversal-in）。
6. **两代模板并存**：老的 “Modelos Template de webhooks do Pix” 用 **PascalCase** `RequestBody.DebitParty / Amount / EndToEndId / TransactionId / ReturnIdentification`，并说只回 200；新的 BaaS 模板用 camelCase。同一个事件有两种官方形状 — <https://developers.celcoin.com.br/docs/modelos-de-webhooks-do-pix> vs <https://developers.celcoin.com.br/docs/webhook-cash-in>。
7. **Pix 间接参与者还有第三种形状**：`RequestBody` + `StatusCode{StatusId,Description}` + `TransactionId`，见 <https://developers.celcoin.com.br/docs/modelos-de-webhooks-do-pix-indireto>。若品牌是间接参与者，回调来自该模板。

### 2.8 有没有收款列表接口（`GET /pix`）

**公开文档里没有标准的 `GET /pix` 列表。** 官方只记录**按标识单查**：

- `GET /pix/v1/receivement/status?endtoEnd=&transactionId=&transactionIdBrCode=` — <https://developers.celcoin.com.br/docs/consultar-recebimentos-pix>；
- V2：`GET /pix/v2/receivement/v2/status?...&clientRequestId=` — 同上。

但 **详细流水**（power-movement）可以按 `movementType=PIXPAYMENTIN` 列出区间内所有收款，且每行带 `endToEndId`：

- `GET /baas/v2/wallet/power-movement?Account=&DateFrom=&DateTo=&MovementType=&Page=&LimitPerPage=`；
- 窗口：**单次查询 `DateFrom`–`DateTo` 不得超过 7 天**；`LimitPerPage` 最大 **200**（基础 movement 是 50）；可按 `endToEndId` 或 `id` 单查（此时日期可省略）；
- **保留深度：仅 2025-08-01 起**（“O extrato detalhado da Celcoin possui transações de 01/08/2025 em diante”），且只含已确认交易；
- 来源：<https://developers.celcoin.com.br/docs/consultar-extrato-copy>；错误码 `CBE376` 也写 “Diferença entre dateFrom e dateTo não pode ultrapassar 7 dias”。

因此 JSON 里 `received_list: "yes"` 的含义是“有可轮询的列表端点（流水），不是 `GET /pix`”；保留期受 2025-08-01 限制。

---

## 3. 账户持有人发出的 Pix

### 3.1 发起 API

| 场景 | 端点 | 说明 |
|---|---|---|
| BaaS 转账（代理行+账号 / 键 / 静态 QR / 动态 QR） | `POST /baas/v2/pix/payment` | 请求体 `amount`、`clientCode`、`initiationType`（`MANUAL/DICT/STATIC_QRCODE/DYNAMIC_QRCODE`）、`paymentType`、`urgency`、`transactionType`、`debitParty.account`、`creditParty{bank(ISPB),account,branch,taxId,name,accountType,key}`；返回 `endToEndId`、`id`、`status` |
| 独立 Pix（avulso） | `POST /pix/v1/payment` | 与 BaaS 同语义，参考页 <https://developers.celcoin.com.br/reference/iniciar-pagamento-ou-transferencia-pix> |
| Pix ITP（Open Finance 发起） | `POST /open-keys/itp/api/v2/payments/v4/payment-initiation` 等 | 另一条产品线 |

来源：<https://developers.celcoin.com.br/reference/realizar-um-pix-cash-out>；<https://developers.celcoin.com.br/docs/realizar-um-pix-cash-out>；请求字段说明同页（`endToEndId` 在 MANUAL 时由 Celcoin 生成，DICT/QR 时从 DICT 取回）。

### 3.2 是否带 endToEndId

**是**：发起响应 `body.endToEndId`；确认 webhook `pix-payment-out.body.endToEndId`。示例响应 `E1393589320221110144001306556986` — <https://developers.celcoin.com.br/reference/realizar-um-pix-cash-out>。

### 3.3 状态查询（按 id 查，不能按时间列）

`GET /pix/v1/payment/pi/status?transactionId=|endtoendId=|clientCode=`（三选一）：

```json
{ "transactionId": 9162909, "clientCode": "...", "endToEndId": "E13935893...",
  "status": "CONFIRMED", "error": null }
```

- V2 enriched：`GET /pix/v1/payment/v2/pi/status?...`，多返回 `debitParty/creditParty/amount/initiationType/...`；
- **只返回最近 8 天**（“only return records of operations performed in the last 8 days”）；
- 状态：`INITIATED / PROCESSING / CONFIRMED / ERROR`；
- 来源：<https://developers.celcoin.com.br/docs/consultar-status-de-um-pagamento-pix>。

### 3.4 能否列历史发出的 Pix

- **Pix 状态 API：不能**，只能按你已持有的 `transactionId`/`endToEndId`/`clientCode` 查，且 8 天窗口（同上）。
- **流水 API：能**。`/baas/v2/wallet/power-movement` 用 `MovementType=PIXPAYMENTOUT` 列出区间内所有发出的 Pix，每行带 `endToEndId`、`debitParty/creditParty`、`amount`、`status`；7 天窗口、200/页、2025-08-01 起（§2.8 同一来源）。`PIXREVERSALIN`（发出的 Pix 被退回）与 `PIXREVERSALOUT`（收到的 Pix 退回）也在 `movementType` 枚举里 — <https://developers.celcoin.com.br/docs/consultar-extrato-1>。
- 另有 webhook 重发模块可重放 7 天内的 `pix-payment-out` 事件（§2.6）。

JSON：`sent_pix.can_list_history: "yes"`（通过流水，不是 Pix API），`who: "company"`（凭证只发给 BaaS 客户，最终用户经品牌）。

---

## 4. 流水（extrato）API

### 4.1 两个端点

| 端点 | 内容 | 是否带 E2E / 对手方 |
|---|---|---|
| `GET /baas/v2/wallet/movement` | 基础流水：`id`、`clientCode`、`description`、`createDate`、`amount`、`status`、`balanceType`、`movementType`；`AdditionalInformation=true` 时多 `additionalInformation{nameCredit,nameDebit,oldBalance,currentBalance}` | **不带 E2E**；对手方只有 `nameCredit/nameDebit` 两个字段，且示例值看起来是数字（文档质量问题） |
| `GET /baas/v2/wallet/power-movement` | “Extrato Detalhado / Power Extrato”：每行是完整交易对象，含 `endToEndId`、`transactionIdentification`、`initiationType`、`paymentType`、`transactionType`、`debitParty{bank,taxId,name,account,branch,accountType,key?}`、`creditParty{...}`、`remittanceInformation`、`oldBalance/currentBalance`、`clientRequestId`、`transactionIdBRCode` | **带 E2E、姓名、CPF/CNPJ、ISPB** |

来源：<https://developers.celcoin.com.br/docs/consultar-extrato-1>；<https://developers.celcoin.com.br/docs/consultar-extrato-copy>；参考页 <https://developers.celcoin.com.br/reference/consultar-extrato>、<https://developers.celcoin.com.br/reference/consultar-extrato-detalhado>。

示例（详细流水，收款）——注意 `debitParty.bank` 是 **ISPB 字符串**，`taxId` 无格式：

```json
{
  "id": "6b3b68cd-...", "amount": 21,
  "endToEndId": "E08561701202509011441CZR30ZB2UIE",
  "transactionType": "PIXPAYMENTIN",
  "initiationType": "DYNAMIC_QRCODE",
  "debitParty": { "bank": "01234567", "account": "702268624", "branch": "0001",
                  "taxId": "11265169102", "name": "João Paulo da Silva", "accountType": "TRAN" },
  "creditParty": { "bank": "13935893", "key": "...", "account": "41400000",
                   "taxId": "...", "name": "...", "accountType": "TRAN" }
}
```

### 4.2 使用限制

- `Account` 必填；一般查询必须给 `DateFrom`/`DateTo`，**跨度 ≤ 7 天**；
- 分页 `Page`、`LimitPerPage`（默认 200，最大 200；基础流水最大 50）；
- 排序 `Order=asc|desc`，默认 `desc`；
- 可按 `MovementType`、`clientCode`、`endToEndId`、`id` 过滤；
- 详细流水**只从 2025-08-01 起**，只含已确认；
- 错误码 `CBE066`（上限 50/200）、`CBE376`（>7 天）。
- 来源：<https://developers.celcoin.com.br/docs/consultar-extrato-copy>。

### 4.3 谁能用

**签约 BaaS 的公司**（用 `Account` 查其客户的账户），或品牌自己的后台。**个人账户持有人拿不到 API 凭证**，只能在品牌 App/网银里看/导出（Jota 提供 PDF/XLSX/OFX 官方流水，<https://jota.ai/organizar-tudo/extratos-e-relatorios>）。JSON `who: "company"`。

---

## 5. 回单（comprovante）

### 5.1 Celcoin 不生成回单——品牌自己拼

帮助中心原文（<https://suporte.celcoin.com.br/hc/pt-br/articles/49272421699483>）：

> “O cliente BaaS é o responsável por consolidar as informações. Você deve utilizar os dados recebidos via **webhook** para preencher o layout do comprovante que será exibido ao usuário final.”
>
> - 付款：用 `pix-payment-out`；收款：用 `pix-payment-in`；
> - Pagador = `debitParty`；Recebedor = `creditParty`；
> - 必显：`amount`、**`endToEndId`（“deve estar sempre visível”）**、状态（agendado/确认）；
> - 发起方式看 `iniciationType`（原文拼写如此；实际字段是 `initiationType`）。

补充（<https://suporte.celcoin.com.br/hc/pt-br/articles/47875104508827>）：回单应在确认 webhook 后立即显示；也可以查**详细流水**拿 `endToEndId`、双方、金额、余额；有一个“辅助展示回单”的端点 `GET /v5/transactions/receipt/{id}`（Celcoin 自己的交易，**150 天内**可查，<https://developers.celcoin.com.br/reference/obter-um-comprovante-de-uma-transação>），但文档强调它**不能替代 webhook 流程**，只用于异常/核对。

### 5.2 标签与格式

- **E2E 在回单上的标签由品牌决定**，Celcoin 只规定“字段 `endToEndId` 必须可见”。所以不存在统一的 “ID da transação” 标签；Jota、Velotax、PipeImob 各自印刷。
- **格式由品牌决定**：Jota 明说“**Comprovantes de Pix** … saem como **imagem**, prontos para encaminhar”；官方流水才是 PDF/XLSX/OFX（<https://jota.ai/organizar-tudo/extratos-e-relatorios>）。因此 Celcoin 生态的 Pix 回单**至少有一家主流品牌是图片**，DREX 需走 OCR。
- **是否邮件发回单**：`unknown`（无文档、无公开样本）。
- **是否有公开真实样本**：**没有 Celcoin 品牌的回单**（Celcoin 没有消费者 App）；Jota/Velotax 也没有公开发布回单样本。检索面：Celcoin 帮助中心搜索 `comprovante` 只返回“如何生成/何时显示”的规则页，没有样本（<https://suporte.celcoin.com.br/hc/pt-br/search?query=comprovante>，API `articles/search.json` 结果 `zd-comprovante.json`）；Jota 只写回单是图片（<https://jota.ai/organizar-tudo/extratos-e-relatorios>）；仓库 `docs/research/receipt-layouts.md` 无 Celcoin/Jota/Velotax/PipeImob 行。`sample_published: "no"`。

### 5.3 与 `docs/research/receipt-layouts.md` 的关系

该文件没有 Celcoin、Jota、Velotax、PipeImob 任何一行（`grep -i` 无命中），也没有 `13935893`。本文是**新增**证据，不是复述；`receipt-layouts.md` 的 14 家样本表不需要改。若后续拿到 Jota 回单图片，应作为第 15 行补入，标签与格式按 §5.2。

---

## 6. Open Finance

### 6.1 是不是数据传送方（transmissor / detentor）

**是。** Open Finance Brasil 官方 Directory 的 `CELCOIN INSTITUICAO DE PAGAMENTO S.A.` 条目：

- `OrgDomainRoleClaims`：`DADOS`、`CONTA`、`PAGTO` 全 `Active`；
- `AuthorisationServers[0]`：`def470e9-791a-4dfc-adfd-b4da58e01180`，`CustomerFriendlyName: "Celcoin Baas"`，Issuer `https://obbr.opb.celcoin.com.br/baas`；
- `ApiResources` 含 `accounts` **2.5.1**、`consents` 3.3.1、`resources` 3.1.0、`customers-personal` 2.3.0、`channels_*`、`payments-pix` 5.0.0、`payments-pix-recurring-payments` 2.2.1、`enrollments` 2.3.0 等；`accounts` 的 `FamilyComplete: false`；
- `CertificationStatus: Self-Certified`（`accounts` 2.5.1 证书期 **30/09/2026 – 30/09/2027**；其他 family 各自日期不同）。
- 来源：<https://data.directory.openbankingbrasil.org.br/participants>（抓取件 `of-participants.json`，`OrganisationId c55ceb2e-c9fb-4989-8ed1-39208d6d7951`）。

**注意覆盖范围**：名录只有 `customers-personal`，**没有 `customers-business`**；`accounts` 的 `FamilyComplete=false`。这暗示 Celcoin 作为传送方目前以 **PF 账户** 为主，PJ 账户的数据共享可能未全量认证。**PJ 是否可共享 = 未确认**（第 9 节）。Celcoin 自己的 Open Finance 产品页同时卖“Detentora de Conta”“Transmissora de Dados”（<https://developers.celcoin.com.br/docs/detentora-de-contas-ambiente-sandbox>），但那是给客户的 SDK/角色，不等于它自己已认证 PJ。

### 6.2 哪些聚合商把它列为支持

| 聚合商 | 是否列出 Celcoin | 证据 |
|---|---|---|
| **Pluggy** | **是，两条**：`Celcoin Baas`（Personal，**BETA**，支持 Accounts/Transactions/Identity）与 `Rede Celcoin`（Personal, Business；Accounts/Transactions 绿） | <https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage>（`llms-full.txt` 第 5285、5365 行）；变更日志 “New data connector via Open Finance: **Celcoin Baas** (individuals, in BETA)” 与 “**Added**: Rede Celcoin (PF & PJ) Open Finance connector”（2025-05） — <https://docs.pluggy.ai/en/changelog> |
| **Belvo** | **否**（OFDA 机构表无 Celcoin；巴西表内只有 Banco BMG、BV、BB、Bradesco、Caixa、Itaú、Safra、Santander、Sicoob、Sicredi、XP 等） | <https://developers.belvo.com/products/aggregation_brazil/aggregation-brazil-institutions>（`belvo-inst2.md` 第 27–74 行的巴西 OFDA 表，`grep -i celcoin` 0 命中） |
| **Klavi** | **否**（`Participant Institutions` 列表 70+ 家，无 Celcoin；有 Dock、Contabilizei、RecargaPay 等） | <https://docs.klavi.ai/connect/participant-institutions>（`klavi-inst.md` 91 行，0 命中） |
| **Openi** | `unknown`：连接器是动态 `GET /v1/connectors`，公开文档不静态列表；沙箱/生产 API 需 key，未能匿名枚举 | <https://developer.openi.com.br/docs/openfinance/connectors/list-connectors> |
| **Celcoin 自己** | 作为聚合商它读别家银行（§`docs/research/aggregators.md` §2.5）；作为被读方，Pluggy 已列 | 同上 |

`Rede Celcoin` 连接器要小心：`Rede Celcoin` 品牌本身 **2026 年 1 月已下线**（<https://suporte.celcoin.com.br/hc/pt-br/articles/51237448469787>），Pluggy 的 “Rede Celcoin (PF & PJ)” 可能是旧商户账户或已失效连接器；**是否仍可用未确认**。

---

## 7. 成本与摩擦（公开可查的部分）

| 项目 | 公开值 | 来源 |
|---|---|---|
| BaaS 计费模型 | “mensalidade (SaaS) que se adapta ao seu volume”；基础模块含数字账户、Pix cash-in/out、实时流水；**具体价格按量、找 Comercial 报价** | <https://suporte.celcoin.com.br/hc/pt-br/articles/10124162172571> |
| Pix Cobrança（动态 QR） | **R$ 1,50 / 笔已支付** | <https://suporte.celcoin.com.br/hc/pt-br/articles/51529922271899> |
| Boleto | R$ 1,99 / 笔已支付 | 同上 |
| 信用卡收单 | 从 2,5% / 笔（另加 setup、月费） | 同上 |
| Pix 转账（PF） | 免费（BCB 规则；企业收款可能收费） | <https://suporte.celcoin.com.br/hc/pt-br/articles/47130686155163> |
| 最低合同 / 门槛 | 未公开；B2B 合同 + 销售报价 | 官网只有 “Fale com um especialista”，<https://www.celcoin.com.br/> |
| 人工审批 | **有**：homologação 人工验收 + 合同/安全校验后才能拿生产凭证；要法人邮箱与域名归属 | <https://developers.celcoin.com.br/docs/homologacao-celcoin> |
| 生产上线时间 | **未公开**；案例里 SuperSim 集成“7 天”（信贷产品，不是 BaaS 全量） | <https://www.celcoin.com.br/insights/caso-de-uso-supersim/> |
| 技术摩擦 | 生产必须 mTLS + IP 白名单；OAuth token 2400s；webhook 只 7 天可重放；流水 7 天窗口 | §2.2、§2.6、§2.8 |

---

## 8. DREX 需要做什么

### 8.1 个人账户：没有直连，只有“品牌 + 聚合器/回单”

今天可走的两条：

1. **Jota PF 账户 + Pluggy `Celcoin Baas`（BETA）**
   - 用户在 Jota 开户（资金托管在 Celcoin），用 Pluggy 建 consent，读 Accounts/Transactions；
   - 但 Open Finance Accounts 规范**没有 `endToEndId`**（`docs/CONNECTORS.md` §5.5；`aggregators.md` 结论 1），Pluggy 的 `paymentData.referenceNumber` 也未文档化为 E2E；
   - 所以这条线只能产出 `open_finance` 未确认行（`transactionId` 身份），**不能当 E2E 主键**；需要回单/流水补 id。
2. **Jota 回单（图片）+ 官方流水（PDF/XLSX/OFX）**
   - 回单是图片 → Android OCR，`source: receipt_ocr`；标签由 Jota 定，E2E 是 32 字符形状，DREX 按形状抓；
   - Jota 的官方流水提供 PDF/XLSX/OFX，但**未拿到样本**，是否有 `ID da transação` 列、是否完整 32 位都未确认（第 9 节）。

推荐：**路线 1 做自动同步，路线 2 做 id 补全**；不要指望个人拿到 Celcoin API 凭证。

### 8.2 公司账户：签约 BaaS，webhook + 流水

公司（CNPJ）可直接签 Celcoin BaaS（或成为它的品牌/间接参与者），拿到 `client_id/secret` + mTLS 证书 + IP 白名单，然后：

- 收款：`pix-payment-in` webhook → `POST /v1/hooks/{token}/pix`（或先落库再转 canonical）；
- 付款：`POST /baas/v2/pix/payment` 发起，`pix-payment-out` webhook 确认；
- 退款：`pix-reversal-out` / `pix-reversal-in` 两个 entity；
- 对账/补漏：`GET /baas/v2/wallet/power-movement`，7 天窗口，`MovementType=PIXPAYMENTIN|PIXPAYMENTOUT|PIXREVERSALIN|PIXREVERSALOUT`，用 `endToEndId` 去重；
- 状态兜底：`GET /pix/v1/payment/pi/status`（8 天）。

### 8.3 具体工作项

1. **写一个 Celcoin webhook 适配器**（不是直接转发）：解包 `{createTimeStamp, body, entity, status}` → canonical item；按 `entity` 决定 `kind`（`pix-payment-in/out` → `pix`；`pix-reversal-*` → `refund`）；`refund_of = body.originalEndToEndId`，退款 id 用 `body.returnIdentification`（`D…`）；忽略 `oldBalance/currentBalance/id`（非 DREX 字段）。
2. **金额单位探测**：上线前用沙箱真实回调确认 `amount` 是分还是元；写一个一次性 `amount > 10^6` 或对照 `currentBalance` 的 sanity check，**不要按文档示例硬编码**（§2.7 第 3 条）。
3. **时间解析**：同时接受 ISO 无 offset、`MM/DD/YYYY hh:mm:ss`（UTC−03:00）、以及带 offset 的变体；统一转 UTC；`occurred_at` 取 `createTimeStamp`/`createTimestamp`，不要用 id 里的时间戳。
4. **写一个 power-movement 拉取脚本**：`GET /baas/v2/wallet/power-movement`，按 7 天切片、`Page`/`LimitPerPage=200` 翻页、`Order=asc`，映射：
   - `endToEndId` → `e2e_id`
   - `transactionType`（`PIXPAYMENTIN`/`PIXPAYMENTOUT`/`PIXREVERSALIN`/`PIXREVERSALOUT`）→ `direction`/`kind`
   - `amount` → `amount_cents`（先确认单位）
   - `debitParty`/`creditParty`：`name`→`counterparty.name`、`taxId`→`counterparty.document`、`bank`→`counterparty.ispb`
   - `initiationType`→`description` 或 metadata
   - `transactionIdentification`→`txid`
5. **历史边界**：详细流水只到 **2025-08-01**；更早只能靠回单或已积累数据；在同步脚本里显式记录 `coverage_start`，不要把“查不到”当“没有”。
6. **回单标签**：为 Jota（以及未来 Velotax/PipeImob）加一条 `receipt` 解析规则：E2E 由 32 字符形状抓取（`E`/`D` 前缀 + 8 位 ISPB + 12 位时间 + 11 位自由段），接受图片 OCR；不要依赖固定标签（品牌自定义）。
7. **Open Finance 连接器**：若用 Pluggy `Celcoin Baas`，标记为 BETA，`transactionId` 只做未确认身份；`endToEndId` 只从回单/webhook 补；`accounts` 目前只认证 PF，PJ 先不承诺。
8. **间接参与者分支**：若目标品牌是 Pix 间接参与者，webhook 用 `RequestBody` + `StatusCode` 形状，且 `bank` 是品牌自己的 ISPB，不是 `13935893`；适配器要能按 header/来源区分三种模板（BaaS camelCase、旧 PascalCase、间接参与者）。
9. **证书与网络**：生产部署需要一个固定出口 IP（白名单）+ Celcoin 签发的客户端证书；把证书轮换写进运维手册（文档未给有效期）。
10. **不要**做：`GET /pix` 轮询（不存在）、把 webhook 当流水（Celcoin 明确反对）、假设 OAuth scope（无文档）。

### 8.4 最佳路径（一句话）

- **个人**：Jota PF 账户（Celcoin 托管）+ Pluggy `Celcoin Baas`（BETA）自动同步 + Jota 回单图片 OCR 补 `endToEndId`。
- **公司**：直接签 Celcoin BaaS，`pix-payment-in/out` webhook + `power-movement` 7 天窗口补漏，映射 `endToEndId`/`debitParty`/`creditParty`。

---

## 9. Unverified（未能从一手来源确认）

1. **webhook `amount` 的单位**：示例 `194` vs `currentBalance 34883926.35` vs 流水 `21`/`0.66`，文档未写“centavos”或“reais”。上线前必须用沙箱回调核对。
2. **OAuth scopes**：Celcoin 文档只写 `client_credentials`，没有任何 scope 名；无法确认是否存在隐藏 scope 或按产品授权。
3. **MEI 单独开户**：只有 PJ 流程与监管提及，未见 MEI 专门说明。
4. **Celcoin 作为 Open Finance 传送方是否覆盖 PJ 账户**：Directory 只有 `customers-personal`，`accounts` 的 `FamilyComplete=false`；PJ 数据共享是否已认证未确认。
5. **详细流水的更早保留**：文档只写“2025-08-01 起”；基础 `movement` 是否更早、保留多久未写。
6. **回单是否邮件发送**：无文档、无样本。
7. **Jota 回单的 E2E 标签与是否完整 32 位**：只知是图片，未拿到真实样本；`ID da transação` 是推测（Jota 流水页提到“comprovantes”，未展示字段）。
8. **Jota/ Velotax/ PipeImob 的账户是否全部开在 `13935893`**：Jota 明确“infraestrutura da Celcoin”；Velotax 写“conta digital Celcoin”；PipeImob 写“abertura de contas digitais”，未逐字说开户行。若品牌是 Pix 间接参与者，`bank` 可能是品牌自己的 ISPB。
9. **Pluggy `Rede Celcoin` 连接器是否仍有效**：品牌 2026-01 下线，连接器 2025-05 新增；未验证。
10. **Openi 是否支持 Celcoin**：连接器列表是动态 API，匿名无法枚举。
11. **生产上线周期**：只有 SuperSim 的“7 天集成”（信贷），不是 BaaS 全量；无官方 SLA。
12. **`createTimeStamp` 的时区**：新模板 ISO 无 offset；旧模板说 UTC−03:00；两者冲突，未确认新模板到底是巴西时间还是 UTC。
13. **`/v5/transactions/receipt/{id}` 返回的是 PDF/HTML/JSON**：参考页只给端点与 150 天限制，未展示响应体。
14. **Celcoin 是否有未公开的 `GET /pix` 标准列表**：公开文档只有单查与流水；不排除私有 API。
