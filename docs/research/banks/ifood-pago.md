# iFood Pago — DREX 兼容性侦察

- 调研日期：2026-12-07
- 范围：仅 iFood Pago（巴西）。只读仓库；产物只有本文件与 `ifood-pago.json`。
- 方法：官方站点 sitemap / 帮助中心全量 218 篇（`ifp_ajuda-sitemap1.xml`，已逐篇下载并建立索引）、官方条款与隐私声明、Open Finance 官方参与者目录、BCB 参与者 CSV 与 Olinda `ChavesPix`、BCB Pix API 规范、Open Finance 支付发起规范、聚合器官方覆盖页、Google Play / App Store 列表；对开发者域名做 DNS/HTTP 探测。每条事实后附来源。
- 与既有研究的关系：`docs/CONNECTORS.md`、`docs/research/*.md`、`server/data/participants.json` 中没有 iFood Pago 条目（只有 ISPB），`docs/research/receipt-layouts.md` 也没有它。本文从零建立基线，不重复仓库结论。

---

## 1. Identity

### 1.1 账户持有人实际开户的实体

| 项目 | 值 | 来源 |
|---|---|---|
| 官方名称 | `IFOOD PAGO INSTITUIÇÃO DE PAGAMENTO S.A.`（`iFood Pago IP`） | BCB 参与者 CSV；Open Finance 目录 `LegalEntityName` |
| ISPB | `19468242` | 仓库 `server/data/participants.json`（`{"ispb":"19468242","name":"IFOOD PAGO IP"}`）；BCB CSV 同一行 |
| CNPJ | `19.468.242/0001-32` | BCB CSV；`termos-e-condicoes-de-uso` |
| BCB 类型 | `Instituição de Pagamento`，BCB 授权 `Sim`，SPI `Direta`，Pix `Facultativa`，`Provedor de Conta Transacional`，`Iniciação de Transação de Pagamento = Sim`，FSS `Não` | <https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv>（行 `659;IFOOD PAGO IP;19468242;...`） |
| Open Finance 组织 | `IFood Pago Instituicao de Pagamento S.A.`，`OrganisationId 50f1731d-1fe6-4fab-87bc-623e23c60ec0`，`Status Active` | <https://data.directory.openbankingbrasil.org.br/participants> |
| Open Finance 授权服务器 | `6d13de68-cd37-4065-b90e-f22cc4e1508b`，Issuer `https://api.openfinance.ifoodpago.com.br` | 同上 |

**只有这一个 Pix ISPB。** 仓库参与者表没有第二个 iFood 实体；Open Finance 目录也只有一个 iFood Pago 组织。集团内另外两家公司不持有付款账户：

- `IFOOD PAGO SOCIEDADE DE CRÉDITO DIRETO S.A.`（`iFood Pago SCD`，CNPJ `51.556.307/0001-04`）只做贷款/融资，不是 Pix 参与者：<https://www.ifoodpago.com.br/termos-e-condicoes-de-uso/>（§1.1(iv)）。
- `MI PAGAMENTOS DO BRASIL LTDA.`（`MovilePay`，CNPJ `02.599.377/0001-34`）是产品聚合平台和 correspondente bancário，不是账户发行方：同上 §1.1(i)、§1.2(i)。

账户本身的定义（条款原文）：

> “(i) Conta Digital: as contas de pagamento pré-pagas são fornecidas e geridas pelo iFood Pago IP, atual parceira da MovilePay” — <https://www.ifoodpago.com.br/termos-e-condicoes-de-uso/>

隐私声明同样写 `iFood Pago IP` 是 “instituição de pagamento responsável pela gestão e emissão da Conta Digital”：<https://privacidade.ifood.com.br/pt-BR/pessoa-juridica/>。

### 1.2 客户细分

| 细分 | 是否有 Pix 账户 | 证据 |
|---|---|---|
| 公司（PJ），含 iFood 合作餐厅 | **是** | 账户页：“A conta está disponível para todos os parceiros que operam no iFood Delivery e passam pela nossa análise de segurança e perfil”；开户要求 CNPJ 文件、公司合同、“sócio majoritário”：<https://www.ifoodpago.com.br/faq/conta-digital-ifood-pago/abertura-de-conta/o-que-e-a-conta-digital-ifood-pago/>、<https://www.ifoodpago.com.br/faq/conta-digital-ifood-pago/abertura-de-conta/quais-documentos-podem-pedir-para-criar-a-minha-conta/> |
| 个人（PF） | **没有可证实的 Pix 账户产品** | 消费端 App `iFood Pago`（`br.com.ifood.pago`，2026-06-22 上线）的官方描述只有 “Peça Agora, Pague Depois” 和 “Carteira de Cartões”，没有 conta、Pix 收付或 chaves：<https://play.google.com/store/apps/details?id=br.com.ifood.pago>、<https://apps.apple.com/br/app/ifood-pago/id6748350573>。2025-12-04 NeoFeed 的 B2C 报道也只列 BNPL 与银行卡分期，并称 Pix 支付产品 “iFood Pay” 仍在计划中：<https://neofeed.com.br/negocios/ifood-pago-vira-cada-vez-mais-banco-e-agora-mira-60-milhoes-de-pessoas-fisicas/>。PF 隐私声明存在，但覆盖的是消费信贷/钱包，不是付款账户：<https://privacidade.ifood.com.br/pt-BR/pessoa-fisica/> |
| PJ 账户的操作者 | 法人/“sócio majoritário”；开户由本人完成 | 同上开户 FAQ |

> 注意：BCB `ChavesPix` 显示 iFood Pago 仍有 **6,193 条 PF 键**（2026-11-30；其中 CPF 104、e-mail 1,047、Celular 463、Aleatória 4,579），而 PJ 键为 **176,193**。<https://olinda.bcb.gov.br/olinda/servico/Pix_DadosAbertos/versao/v1/odata/ChavesPix(Data='2026-11-30')>。PF 键在 2025-10 曾达 101,196，2026-04 骤降到 6,303；官方文档没有任何 PF 账户产品解释这段历史，列入 Unverified。结论仍按“官方可证实的账户是 PJ”处理。

---

## 2. Banco Central API Pix（接收侧）

### 2.1 结论

**iFood Pago 没有向账户持有人提供任何公开的 Banco Central API Pix。** 个人没有账户；公司账户只有 App 内 Pix 功能，没有开发者门户、API 文档、OAuth scope、证书申请流程、sandbox、webhook 注册或 `GET /pix` 列表（MEI 能否开户本身未确认，见 §7.2）。

因此下列项目全部为“无”，不是“有但没查到”：

| 项目 | 结论 | 证据 |
|---|---|---|
| API Pix (`/cob`, `/cobv`, `/pix`, `/webhook/{chave}`) | 无 | 官方 sitemap 只有产品/帮助页面，没有 `/developers`、`/api`、`/docs`：<https://www.ifoodpago.com.br/page-sitemap1.xml>；全站开发者入口只有 Maquinona POS：<https://integracao-maquinona.ifoodpago.com.br/desenvolvedor> |
| Webhook | 无 | 同上；帮助中心 218 篇中没有 “webhook” 一词 |
| `GET /pix` 收款列表 | 无 | 同上；帮助中心没有 “endToEndId” 或按 E2E 查询的功能 |
| 回调认证（mTLS/IP/token/HMAC） | unknown（没有回调可认证） | — |
| payload 偏差 | 无（没有实现可比较） | — |
| Sandbox | 无公开入口（JSON 记为 `no`） | `https://sandbox.ifoodpago.com.br/` 解析到 AWS ELB `ext-ifoodpago-sandbox-2115338914.us-east-1.elb.amazonaws.com`，但 HTTPS/HTTP 均超时（2026-12-07 观测）；无公开文档；官方 sitemap 也无 sandbox 页面 <https://www.ifoodpago.com.br/page-sitemap1.xml> |
| 收费/合同 | 无 API 合同 | 见 §7 |

### 2.2 负向证据的强度

1. **官方 sitemap 是完整的公开页面清单**：`/page-sitemap1.xml` 只有 `conta-digital`、`credito`、`antecipacao`、`cartao`、`maquinona`、`ouvidoria`、`termos` 等 15 个页面；`/ifp_ajuda-sitemap1.xml` 有 218 篇帮助文章。两者都没有 API/开发者页面。<https://www.ifoodpago.com.br/sitemap.xml>
2. **帮助中心全量索引**：218 篇文章中 `endToEnd` 出现 0 次，`webhook` 0 次，大写 `API` 0 次（小写 `api` 只作为 `capital`、`aplicativos` 的子串出现）。索引由本次下载的 `ifp_ajuda-sitemap1.xml` 全量文章生成：<https://www.ifoodpago.com.br/ifp_ajuda-sitemap1.xml>
3. **产品能力本身排除了收款 API**：官方 FAQ（2026-03-17）明确写 iFood Pago **不生成动态 QR Code**（“atualmente, o iFood pago não gera o QR Code dinâmico, mas ele permite realizar o pagamento de um QR Code dinâmico gerado por outra instituição”）：<https://www.ifoodpago.com.br/faq/conta-digital-ifood-pago/pix/qr-code-estatico-vs-dinamico-qual-usar/>。没有动态 QR，就不可能有标准的 `txid`/`cob` 收款流程。
4. **唯一公开的开发者集成是 Maquinona POS**，不是账户 API：它用 deep link + Base64 JSON 驱动 POS，支付通过 Adyen 处理；支持 `paymentMethod: PIX`，但没有 `endToEndId`，只有 `transactionId` / `transactionIdAdyen`，也没有 webhook（结果通过 `urlToReturn` 重定向返回）：<https://integracao-maquinona.ifoodpago.com.br/desenvolvedor>。
5. **`banking-api.ifoodpago.com.br` 是内部/私有 API 主机**：DNS 解析存在，`/`、`/docs`、`/swagger-ui`、`/v3/api-docs`、`/openapi.json` 全部返回 `404 {"message":"Not Found"}`（2026-12-07）。没有公开规范，不能作为集成面。
6. **`sandbox.ifoodpago.com.br` 不可公开访问**：见上表；这更像内部环境，不是开发者 sandbox。

### 2.3 如果将来提供，标准 BCB 契约是什么（对照基线，不是 iFood 的实现）

- Webhook 按 chave 注册：`PUT /webhook/{chave}`，body `{"webhookUrl":"..."}`；PSP 向 `{webhookUrl}/pix` POST `{"pix":[{endToEndId, valor, horario, txid?, chave?, infoPagador?, devolucoes?}]}`；mTLS，无 OAuth/HMAC。
- OAuth2 client-credentials + mTLS，scope `pix.read`、`webhook.read`、`webhook.write`（退款另需 `pix.write`）。
- `GET /pix` 的 `inicio`/`fim` 必填；规范没有最大窗口，分页 `itensPorPagina` 最大 1000。
- 证书：ICP-Brasil 链的 mTLS 证书，具体签发流程由 PSP 门户管理。
- 来源：BCB Pix API 2.10.0，<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml>；仓库 `docs/research/bcb-pix-api.md` §3–§4 已逐行核对。

**这些都只是“如果”。iFood Pago 目前没有公开这一层。**

---

## 3. Pix sent by the account holder（转出侧）

### 3.1 结论

**没有面向账户持有人的转出 Pix API、状态 webhook 或历史列表。** 唯一官方转出 API 是 **Open Finance 支付发起 API**，由 iFood Pago 作为**付款方账户持有机构（detentora）**提供给**持牌 ITP**；它不是给账户持有人、ERP 或普通开发者的。

### 3.2 iFood Pago 在 Open Finance 目录中的支付 API

目录（2026-12-07）在 iFood Pago 的授权服务器下列出且仅列出支付类 family：

| ApiFamilyType | 版本 | 状态 | 端点（目录原文） |
|---|---|---|---|
| `payments-consents` | 5.0.0 | Active, Self-Certified | `https://mtls-api.openfinance.ifoodpago.com.br/open-banking/payments/v5/consents`、`/consents/{consentId}`、`/consents/{consentId}/pix/payments` |
| `payments-pix` | 5.0.0 | Active, Self-Certified | `https://mtls-api.openfinance.ifoodpago.com.br/open-banking/payments/v5/pix/payments`、`/pix/payments/{paymentId}` |
| `enrollments` | 2.3.0 | Active, Self-Certified | `https://mtls-api.openfinance.ifoodpago.com.br/open-banking/enrollments/v2/...` |
| `payments-pix-recurring-payments` | 2.2.1 | Active, Self-Certified | `https://mtls-api.openfinance.ifoodpago.com.br/open-banking/automatic-payments/v2/pix/recurring-payments/...` |
| `payments-pix-recurring-payments-automatic` | 2.2.1 | Active, Self-Certified | 同上 |
| `payments-recurring-consents` / `-automatic` | 2.2.1 | Active, Self-Certified | `.../automatic-payments/v2/recurring-consents/...` |

来源：<https://data.directory.openbankingbrasil.org.br/participants>（组织 `50f1731d-1fe6-4fab-87bc-623e23c60ec0`，授权服务器 `6d13de68-cd37-4065-b90e-f22cc4e1508b`）。

`ApiResources` 中**没有** `accounts`、`customers-personal`、`customers-business`、`credit-cards`、`transactions` 等数据共享 family。这一条同时决定了 §6 的结论。

### 3.3 规范形状与限制

Open Finance 支付发起 5.0.0 的 iFood Pago 实现对应：

- `POST /open-banking/payments/v5/pix/payments`：ITP 创建支付；请求 `data[]` 必填 `endToEndId`、`localInstrument`、`payment`、`creditorAccount`、`cnpjInitiator`。
- `GET /open-banking/payments/v5/pix/payments/{paymentId}`：按 `paymentId` 查询状态；响应含 `paymentId`、`endToEndId`、`consentId`、`status`、`debtorAccount` 等。
- `POST /open-banking/payments/v5/consents`、`GET/PATCH /consents/{consentId}`；没有 `GET /pix/payments` 列表。
- `paymentId` 规范原文：“O `paymentId` deve ser diferente do `endToEndId`”。
- 没有 webhook/callback；状态靠轮询 `GET .../{paymentId}`。

来源：<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_payment_initiation_-_open_finance_brasil/5.0.0.yaml>（`/pix/payments`、`/pix/payments/{paymentId}`、`CreatePixPayment`、`ResponsePatchPixPaymentData`）。

### 3.4 谁可以用、能拿到什么

- **调用方必须是 BCB 授权的 ITP**，并持有账户持有人的 Open Finance consent；iFood Pago 不向账户持有人发放开发者凭证。
- **能拿到 E2E**：只限“通过该 consent 发起、且由该 ITP 创建的那笔支付”。响应里有 `endToEndId`。
- **不能列历史转出 Pix**：没有列表端点；`paymentId` 是这次 Open Finance 发起的支付 id，不能回填用户过去在 App 里发出的 Pix。
- **iFood Pago 的 App 内转出**（Pix、Pix Agendado、TED）都是 UI 功能，没有 API：<https://www.ifoodpago.com.br/faq/conta-digital-ifood-pago/pix/como-fazer-e-receber-pix-na-minha-conta-digital/>、<https://www.ifoodpago.com.br/faq/conta-digital-ifood-pago/pix/posso-agendar-pagamentos-de-fornecedores/>、<https://www.ifoodpago.com.br/faq/conta-digital-ifood-pago/transferencias-via-ted/como-fazer-transferencias-via-ted/>。
- **Pix Automático**：App FAQ（2026-03-17）说公司账户“atualmente, o iFood Pago não possui esta funcionalidade”：<https://www.ifoodpago.com.br/faq/conta-digital-ifood-pago/pix/como-funciona-o-pix-automatico-para-empresas/>。但 Open Finance 目录同时发布了 recurring payment family。两者不矛盾到可以忽略：目录的 recurring API 是 iFood Pago 作为 detentora 响应外部 ITP 的自动支付，不是 App 内的“Pix Automático 收款”产品；具体上线范围未验证。

---

## 4. Statement（extrato）API

### 4.1 结论

**没有面向账户持有人的对账单 API。** 只有 App 内导出；没有 REST 端点、没有 OAuth、没有字段字典。

### 4.2 官方导出流程与历史深度

| 项目 | 值 | 来源 |
|---|---|---|
| 入口 | App iFood Pago → `Extrato` → 选择期间 → 导出/下载图标 | <https://www.ifoodpago.com.br/faq/conta-digital-ifood-pago/extrato-e-comprovantes/como-consultar-e-baixar-o-extrato-da-minha-conta/> |
| 自助历史 | **最多 180 天** | 同上（“Períodos de até 180 dias”） |
| 超过 180 天 | 联系客服；客服生成文件并发送到注册邮箱 | 同上 |
| 文件格式 | **未说明**（帮助中心只写“gerar e baixar o extrato”，没有 PDF/CSV/OFX 字样） | 同上 |
| 字段 | **无公开字段字典**；帮助中心没有 `endToEndId`、对手方姓名/CPF/CNPJ/ISPB 的说明 | 218 篇帮助文章索引 |
| 可用人 | 账户持有人（PJ）；没有 PF 账户产品 | §1.2 |
| 其他导出 | `Portal do Parceiro` 的 Maquinona 销售报表可导出 CSV/XLSX（`Transações` → `Exportar relatório`），但那是 POS 销售，不是账户 Pix 流水 | <https://www.ifoodpago.com.br/faq/maquinona/portal-do-ifood-pago/como-exportar-relatorios-de-vendas-csv-ou-excel/> |

### 4.3 对 DREX 的含义

- `statement_api.offered = no`；`carries_e2e` / `carries_counterparty = unknown`，因为“App 导出文件”不是 API，且没有官方字段字典。
- 即使拿到导出文件，也**不能假设**里面有 E2E。BCB 只强制收据显示 E2E（见 §5），对账单没有这个要求。
- 180 天是硬上限；更早历史只能人工客服，无法自动化。


## 5. Receipts

### 5.1 App 内如何取得收据

- **Pix 收据**：帮助中心没有单独的 Pix 收据文章。Pix 相关 21 篇只讲发送/接收、限额、退款、MED、密钥；没有“Ver comprovante”或“Compartilhar comprovante”的 Pix 步骤。
- **账单/充值收据**：`Extrato` → 点击交易 → `Ver comprovante`；充值有 `Enviar Comprovante`：<https://www.ifoodpago.com.br/faq/conta-digital-ifood-pago/pagamentos-de-boleto-e-dda/como-pagar-boletos-e-contas-pelo-app/>、<https://www.ifoodpago.com.br/faq/conta-digital-ifood-pago/recarga-de-celular/como-imprimir-o-comprovante-da-transacao-de-recarga/>。
- **Open Finance 收据**：在 App `extrato` 和发起支付的另一个 App 的历史里各有一份：<https://www.ifoodpago.com.br/faq/conta-digital-ifood-pago/open-finance/onde-encontro-o-comprovante-da-transacao-feita-com-open-finance/>。

### 5.2 格式、E2E 标签、邮件

| 项目 | 结论 | 证据 |
|---|---|---|
| 分享格式（PDF 文本层 / 图片 / 纯文本） | **unknown** | 帮助中心没有说明；对两个 App 商店页面的 155 个图片资源做 OCR，没有一张 Pix 收据；`docs/research/receipt-layouts.md` 也没有 iFood Pago |
| E2E 标签 | **unknown** | 218 篇帮助文章 `endToEnd` 0 次；没有公开收据样本可读标签 |
| 是否邮件发送收据 | **unknown** | 只确认开户结果、超额对账单、IR 文件通过邮件；没有 Pix 收据邮件 |
| 是否有真实样本公开 | **no** | 官方收据分类只有 3 篇（无 Pix 样本）：<https://www.ifoodpago.com.br/faq/conta-digital-ifood-pago/extrato-e-comprovantes/>；新闻稿与 App 商店图片（155 个资源，已 OCR）也均未发现 |

### 5.3 对 `docs/research/receipt-layouts.md` 的核对

该文件**没有 iFood Pago 条目**（全文 grep 无 `ifood`），所以没有可核对/扩展的既有内容。本文首次记录：官方没有公开 Pix 收据版式，DREX 不能预设 `ID da transação`、`EndToEndId` 或任何标签。

### 5.4 与 BCB 规则的关系

BCB 只要求收据显示“Valor e ID da transação”，并注明 ID 是 pacs.008 的 `EndToEndID`；不规定标签文本：`docs/research/pix-receipt-rules.md` §3（来源：BCB R2 p.16 item 13）。因此 iFood Pago 只要显示 E2E，标签可以是任意葡语词；没有样本就无法解析。

---

## 6. Open Finance

### 6.1 是数据持有方（data transmitter）吗？

**不是（对账户数据）。** Open Finance 目录中 iFood Pago 的组织是 Active，但 `ApiResources` 只有 `enrollments`、`payments-consents`、`payments-pix`、`payments-pix-recurring-payments(-automatic)`、`payments-recurring-consents(-automatic)`，**没有 `accounts`、`customers-*`、`credit-cards`、`transactions`**。来源：<https://data.directory.openbankingbrasil.org.br/participants>（2026-12-07）。

它的角色是**付款方账户持有机构 + 支付发起接收方**（detentora/ASPSP），不是数据共享的 transmissor。Open Finance 的“用 iFood Pago 余额在别的银行付款”正是这个角色：

> “No app do outro banco, escolha a opção PIX → Na hora de selecionar a conta de origem, escolha ‘iFood Pago’ → Você será redirecionado para o nosso app apenas para autorizar com sua senha” — <https://www.ifoodpago.com.br/faq/conta-digital-ifood-pago/open-finance/open-finance-use-seu-saldo-ifood-pago-onde-quiser/>

同页还说明该功能“está sendo liberada gradualmente pelas instituições”：<https://www.ifoodpago.com.br/faq/conta-digital-ifood-pago/open-finance/por-que-o-ifood-pago-nao-aparece-em-alguns-bancos/>。

`data_transmitter = no` 的依据是目录 family 列表，不是“没搜到”。如果 iFood Pago 以后开启数据共享，必须新增 `accounts` family 并出现在目录；目前没有。

### 6.2 聚合器覆盖（有开发者 API 的）

2026-12-07 逐页检查，**没有一家列出 iFood Pago**：

| 聚合器 | iFood Pago 是否在名单 | 来源 |
|---|---|---|
| Pluggy | 否（页面 `ifood` 出现 0 次；Nubank 3 次、Itaú 9 次作为对照） | <https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage> |
| Belvo | 否（`ifood` 0 次） | <https://developers.belvo.com/products/aggregation_brazil/aggregation-brazil-institutions> |
| Klavi | 否（`ifood` 0 次） | <https://docs.klavi.ai/connect/participant-institutions> |
| Openi4Devs | 否（`ifood` 0 次） | <https://developer.openi.com.br/docs/openfinance/connectors/list-connectors> |
| Celcoin | 动态解析官方目录，不发布静态名单；它只覆盖有账户 API 的机构，因此 iFood Pago 不在可读范围 | <https://developers.celcoin.com.br/docs/listar-marcas-no-open-finance> |
| Lina (Data Link) | 静态名单中未出现；其产品同样依赖官方 accounts API | <https://lina-itp.readme.io/reference/listinstitutions> |

仓库的聚合器快照（`_aggregator-coverage.json`，2026-12-07）也没有 iFood Pago，与本次逐页检查一致。

### 6.3 交易里有 E2E 吗？

没有账户交易 API，所以无从谈起。即使未来有 Open Finance accounts，官方 Accounts API 也不返回 `endToEndId`（仓库 `docs/research/aggregators.md` §1 已核实）；E2E 只在支付发起 API 里。iFood Pago 目前只发布后者。

---

## 7. Cost and friction

### 7.1 账户费用（官方表，2026-10-01 起）

| 项目 | 费用 | 来源 |
|---|---|---|
| 开户/关系建立 | `Isento` | `Tabela de Tarifas`，<https://www.ifoodpago.com.br/docs/tabela_de_tarifas.pdf> |
| 账户月费 | `Isento` | 同上 |
| 借记卡年费 / 补卡 / 巴西境内 24h 网络取现 | `Isento` | 同上 |
| 信用卡功能内账单支付 / 紧急信用评估 | `Indisponível` | 同上 |
| 信贷操作注册费 | `Até R$ 66.900`（按事件） | 同上 |
| Pix 收/发 | 免费、无限（FAQ） | <https://www.ifoodpago.com.br/faq/conta-digital-ifood-pago/pix/o-ifood-pago-cobra-taxas-de-pix-para-empresas/>；<https://www.ifoodpago.com.br/faq/conta-digital-ifood-pago/pix/como-fazer-e-receber-pix-na-minha-conta-digital/> |
| TED | 表中未列；FAQ 只讲时限，不讲费用 | <https://www.ifoodpago.com.br/faq/conta-digital-ifood-pago/transferencias-via-ted/como-fazer-transferencias-via-ted/> |

BCB 的“Tarifas por instituição”页面（2026-12-07）显示 iFood Pago 的 PF 优先服务“Esta instituição não informou as tarifas praticadas”，且页脚标注 CNPJ `00.000.000`（BCB 页面数据问题）：<https://www.bcb.gov.br/fis/tarifas/htms/19468242.asp?seg=bancossegmento12&frame=1>。

### 7.2 准入摩擦

| 项目 | 值 | 来源 |
|---|---|---|
| 谁可以开 | 在 iFood Delivery 运营、通过安全/画像分析的合作伙伴（PJ） | 账户 FAQ（§1.2） |
| 必备文件 | 最新公司章程或 `Requerimento de Empresário`、所有股东 RG/CNH、90 天内地址证明、法人自拍 | <https://www.ifoodpago.com.br/faq/conta-digital-ifood-pago/abertura-de-conta/quais-documentos-podem-pedir-para-criar-a-minha-conta/> |
| 审批时间 | 最多 **3 个工作日**；结果通过 App 和注册邮箱 | <https://www.ifoodpago.com.br/faq/conta-digital-ifood-pago/abertura-de-conta/como-abrir-minha-conta-digital-ifood-pago/> |
| 被拒后 | 必须等 **90 天** 才能重试，提前申请自动拒绝 | <https://www.ifoodpago.com.br/faq/conta-digital-ifood-pago/abertura-de-conta/por-que-meu-cadastro-nao-foi-aprovado-criterios-de-seguranca-e-perfil/> |
| 开发者凭证 | **不存在**；没有 API 合同、没有生产/沙箱密钥、没有审批 SLA | §2 |
| MEI | 文档只写 CNPJ 与“Requerimento de Empresário”，没有明确写 MEI 可开；Portal 的另一篇文章提到“CPF do titular, se for MEI”只适用于改银行账户，不足以证明可开户 | <https://www.ifoodpago.com.br/faq/maquinona/portal-do-ifood-pago/como-alterar-meus-dados-bancarios-o-portal-do-ifood-pago/>；列入 Unverified |

### 7.3 时间成本结论

没有 API 就没有“生产凭证等待时间”。实际的摩擦是：必须是 iFood 合作餐厅 → 3 个工作日人工审批 → 90 天冷却期（若拒）。对 DREX 来说，这不是一个可批量接入的机构。

---

## 8. What DREX would need for this institution

### 8.1 最佳可用路径（今天）

| 场景 | 路径 | 说明 |
|---|---|---|
| **个人账户** | **不适用** | 没有可证实的 PF Pix 账户产品；消费端 App 只做 BNPL/卡包，没有 Pix 收付或 chaves。不要为个人做 iFood Pago 连接器。 |
| **公司账户** | **App 内导出/收据，人工或半自动导入** | ① 用户在 App 导出 ≤180 天对账单（格式未知，需先拿样本）；② 用户分享 Pix 收据（格式/标签未知）；③ 不能通过 API、webhook 或 Open Finance 账户连接器获取。超过 180 天只能让用户向客服索取邮件文件。 |

**没有第二条路径。** iFood Pago 不是 Open Finance 数据持有方，聚合器也不覆盖；`banking-api` 是内部主机；`sandbox` 不可访问；Maquinona 只处理 POS 销售（Adyen `transactionId`，无 E2E）。

### 8.2 具体工作项

1. **不要建 API 连接器**：iFood Pago 没有 `/cob`、`/cobv`、`/pix`、`/webhook/{chave}`、`GET /pix`、转出 API 或 Open Finance accounts。为它写 HTTP 客户端只会得到 404/登录页。
2. **先取得一份真实对账单导出**：在实现 importer 之前，向持有 iFood Pago PJ 账户的用户要一份 ≤180 天的导出文件，确认 MIME（PDF/CSV/XLSX/OFX）与列名。当前这三项都是 unknown，不能猜。
3. **对账单 importer（条件式）**：如果导出是 CSV/XLSX，映射日期、金额、描述、交易 id；如果只有 PDF，走文本层解析；**绝不把内部交易 id 当 E2E**。只有确认某列是 32 位 `E.../D...` 且能通过校验时，才写入 `end_to_end_id`。
4. **收据解析器（条件式）**：等真实 Pix 收据样本后，再确定标签（可能是 `ID da transação`、`EndToEndId` 或其他）；在样本出现前，不注册任何 iFood Pago 收据 parser，避免误抓 `CNPJ`、`Autenticação`、`transactionId`。
5. **收据采集入口**：接受用户从 App 分享的 PDF/图片/文本；由于格式未知，先存原文件 + `receipt_ocr` 标记，人工确认后再解析。
6. **历史深度处理**：把 180 天作为硬窗口；更早数据走“客服邮件导出”人工通道，记录 `source=ifood_pago_support_export`，不要承诺自动回填。
7. **去重与对账**：只能用金额 + 时间 + 对手方描述做弱匹配；iFood Pago 对账单是否含对手方姓名/文档/ISPB 未确认，不能假设。
8. **Open Finance 监控项**：定期检查官方目录是否新增 `accounts`/`customers-*` family。若新增，再评估 Pluggy/Belvo/Klavi/Openi 是否同步；目前全部为否。
9. **Pix Automático / 动态 QR 监控项**：官方 FAQ 说两者都还没有（动态 QR 明确没有；Pix Automático 明确没有）。若上线，先确认是否伴随公开 API 或 webhook，再决定是否接入。
10. **Maquinona（可选，非 E2E）**：如果商家用 Maquinona，POS 集成返回 `transactionId`、`transactionIdAdyen`、`status=SUCCESS|ERROR`，没有 E2E；只能作为销售对账，不能创建 Pix 条目。文档：<https://integracao-maquinona.ifoodpago.com.br/desenvolvedor>。

### 8.3 一句话

**iFood Pago 目前是“只有 App 的封闭账户”，对 DREX 的唯一可用输入是用户主动导出的对账单/收据；在拿到真实样本前，连解析器都无法可靠编写。**

---

## Unverified

JSON 中保留为 `unknown` 的字段——`api_pix.who`、`api_pix.webhook_auth`、`sent_pix.who`、`sent_pix.carries_e2e`、`statement_api.who`、`statement_api.carries_e2e`、`statement_api.carries_counterparty`、`receipt.share_formats`、`receipt.e2e_label`、`receipt.emails_receipt`——不是遗漏：iFood Pago 没有 API Pix、webhook、转出 API 或对账单 API，也没有公开收据样本，因而不存在可描述的对象/受众/认证方式/字段。具体缺口见下。

1. **是否存在私有/合作伙伴 API**：`banking-api.ifoodpago.com.br` 返回 404 JSON，可能是 App 后端；没有公开文档，无法证伪 iFood 与大型 ERP/收单伙伴之间的私有接口。
2. **PF 账户产品是否存在/曾存在**：BCB 显示 6,193 条 PF 键（2026-11-30），2025-10 曾达 101,196；官方文档没有 PF 账户说明，无法确认这是历史产品、员工账户还是测试数据。
3. **Pix 收据的分享格式**（PDF 文本层/图片/纯文本）、**E2E 标签文本**、**是否邮件发送**：没有公开样本或文档。
4. **对账单导出的文件格式与字段**：帮助中心只写“gerar e baixar”，没有格式/列名；180 天以上由客服邮件发送，格式同样未知。
5. **MEI 是否可开户**：文档要求 CNPJ 与公司文件，没有明确列 MEI；Portal 的“CPF do titular, se for MEI”只针对改收款账户。
6. **Open Finance 支付 API 的 PF/PJ 覆盖**：目录不按 PF/PJ 拆分；iFood Pago 的账户本身是 PJ，但无法排除 PF 通过其他产品使用。
7. **Open Finance recurring 系列与 App FAQ 的矛盾**：目录有 `payments-pix-recurring-payments` 2.2.1，App FAQ 说 Pix Automático 尚未提供；无法确认是“仅作为 detentora 响应外部 ITP”还是产品已灰度。
8. **`sandbox.ifoodpago.com.br` 的实际用途**：ELB 超时，无文档；不能断言它是 API sandbox。
9. **聚合器是否有未公开的 iFood Pago 连接器**：Pluggy/Belvo/Klavi/Openi 的公开页面均无；Celcoin 动态解析官方目录，而 iFood Pago 没有 accounts family，因此即使有连接器也无法读账户数据。
10. **iFood Pago 是否计划成为 Open Finance 数据持有方**：官方没有路线图；只能以目录为准。
11. **`banking-api-itau.ifoodpago.com.br` 的用途**：证书透明度日志中有该主机，未探测；可能是与 Itaú 的银行合作通道，与账户 API 无关。
12. **对账单导出是否含对手方姓名/CPF/CNPJ/ISPB**：没有字段字典，不能假设。

---

## 附录：可复现的检查

```bash
# 1) BCB 参与者行
curl -s https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv \
  | iconv -f latin1 -t utf-8 | grep 'IFOOD PAGO'

# 2) Open Finance 目录：只应有 payments/enrollments family
curl -s https://data.directory.openbankingbrasil.org.br/participants \
  | jq -r '.[] | select((.OrganisationName//"")|ascii_downcase|test("ifood")) | .AuthorisationServers[] | .ApiResources[].ApiFamilyType' | sort -u

# 3) BCB 键存量（PF/PJ）
curl -s "https://olinda.bcb.gov.br/olinda/servico/Pix_DadosAbertos/versao/v1/odata/ChavesPix(Data='2026-11-30')?\$format=json&\$filter=ISPB%20eq%20'19468242'"

# 4) 官方 sitemap：无 developers/api 页面
curl -s https://www.ifoodpago.com.br/page-sitemap1.xml | grep -o '<loc>[^<]*</loc>'

# 5) 开发者主机探测
curl -sk -m 10 -o /dev/null -w '%{http_code}\n' https://banking-api.ifoodpago.com.br/
curl -sk -m 10 -o /dev/null -w '%{http_code}\n' https://sandbox.ifoodpago.com.br/
```
