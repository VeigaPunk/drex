# Nubank (Nu Pagamentos) — DREX 兼容性侦察

- 调研日期：2026-12-07
- 范围：仅 Nubank / Nu Pagamentos（巴西）。只读仓库；本文件与 `nubank.json` 是唯一产物。
- 方法：官方产品页、帮助中心、Open Finance 官方参与者目录、Banco Central Pix API 规范、聚合器官方文档；对公开 PDF 样本做 `pdftotext` / `pdffonts` / `pdfimages` / `pdftoppm` + `tesseract` 验证；对开发者域名做 DNS/HTTP 探测。每条事实后附来源 URL。
- 与既有研究的关系：`docs/CONNECTORS.md` §2/§3/§4/§6/§8、`docs/research/bank-apis-digital.md` §2.2、`docs/research/receipt-layouts.md` §2.1 已给出 Nubank 的“无公开 API、收据为图片、`ID da transação:`”基线。本文**不重复**这些结论，只做确认、补证和扩展；最重要的新增证据是：一份真实 Nubank 转出收据的 OCR（确认转出收据的块顺序为 `Destino` 在前、`Origem` 在后，且 E2E 值会换行）、Nubank 的 Open Finance `payments-pix 5.0.0` 是其唯一带 E2E 的转出 API、以及 Nu Empresas 的 OFX/CSV/PDF 对账单导出。

---

## 1. Identity

### 1.1 账户持有人实际开户的实体

| 项目 | 值 | 来源 |
|---|---|---|
| 官方名称 | `NU PAGAMENTOS S.A. - INSTITUIÇÃO DE PAGAMENTO` | Open Finance 官方目录（`LegalEntityName`）：<https://data.directory.openbankingbrasil.org.br/participants> |
| 短名 | `Nubank` | 仓库 `server/data/participants.json`；亦见 Open Finance 目录 `OrganisationName` |
| ISPB | `18236120` | 仓库 `server/data/participants.json`（`{"ispb":"18236120","name":"NU PAGAMENTOS - IP","short_name":"Nubank"}`）；Open Finance 目录 `RegistrationId: "18236120"` |
| CNPJ | `18.236.120/0001-58` | Open Finance 目录 `RegistrationNumber: "18236120000158"`；Nubank 收据页脚（真实样本 OCR，见 §5） |
| COMPE | `260` | 公开市政付款记录中的 Nubank 收据/付款单 OCR：“Banco: 260 - NU Pagamentos S.A.”，third-party upload (URL withheld)（第 12–13 页） |
| Open Finance 组织 ID | `926e3037-a685-553c-afa3-f7cb46ff8084` | Open Finance 目录 |
| Open Finance 授权服务器 | `06c19499-3412-4125-84b7-d0fbc98b5019`，Issuer `https://openbanking.api.nubank.com.br/api/pub/` | Open Finance 目录 |

**只有一个 Pix 参与者 ISPB。** 仓库的参与者表里没有 Nubank PJ 的第二个 ISPB，也没有 `NU FINANCEIRA` 的条目；Open Finance 目录同样只有一个 Nu 组织。Nubank 的 `Conta` 页面说明 RDB 投资由 `Nu Financeira` 发行，但**付款账户本身**仍是 `Nu Pagamentos S.A. - Instituição de Pagamento`（ISPB `18236120`）。参见：<https://nubank.com.br/nu/conta>（“Os RDBs emitidos pela Nu Financeira...”）与 <https://nubank.com.br/empresas/conta>（PJ 页面在设置 conta domicílio 时让你选择 “Nubank ou Nu Pagamentos S.A”）。

### 1.2 客户细分

| 细分 | 是否服务 | 证据 |
|---|---|---|
| 个人（PF） | 是 | “Conta do Nubank” 产品页：<https://nubank.com.br/nu/conta>；Pix 页：<https://nubank.com.br/nu/conta/pix> |
| 公司（PJ），含 MEI | 是 | “Conta Nu Empresas” 页明确列出 `MEI, EI, EIRELI, LTDA, Sociedade Empresária Limitada, Empresário Individual Imobiliário`：<https://nubank.com.br/empresas/conta>；PJ Pix 页：<https://nubank.com.br/empresas/conta/pix> |

### 1.3 NuConta PJ 与个人 NuConta 的差异

- **品牌与入口不同**：个人是 “Conta do Nubank / NuConta”；公司是 “Conta Nu Empresas / Nubank PJ”，有独立的 `Login Empresas`（<https://nubank.com.br/empresas>）；PJ 页面引用 `app.nubank.com.br/beta/` 作为企业登录，社区帖引用 `app.nubank.com.br/beta/pj`。PJ 页面还说明可用电脑浏览器访问、共享访问、付款助手、开票等：<https://nubank.com.br/empresas/conta>。
- **对账单导出格式不同**：PJ 官方页明确 `Exportar extrato` 会发送 **PDF、OFX、CSV** 三种格式到注册邮箱：<https://nubank.com.br/empresas/conta>（“Você receberá os arquivos de extrato, em formatos PDF, OFX e CSV”）；Conta Azul 的集成文档也写 “O Nubank só disponibiliza o extrato OFX para contas Pessoa Jurídica”，并说明 PF 需要手工导入：<https://ajuda.contaazul.com/hc/pt-br/articles/360052656371-Integra%C3%A7%C3%A3o-banc%C3%A1ria-via-OFX-como-exportar-o-extrato-do-Nubank>。PF 侧公开指南只确认 PDF + 可编辑表格（CSV）：<https://finanzero.com.br/blog/como-tirar-o-extrato-do-pix-do-nubank/>、<https://monuvi.com.br/como-baixar-extrato-nubank>。
- **Pix 与 API 没有差别**：两者都免费、都在 app 内、都没有公开的 API Pix 或对账单 API。PJ 多了 OFX 和经营工具，但 **E2E 仍然只在收据上**。PJ Pix 页：<https://nubank.com.br/empresas/conta/pix>；PF Pix 页：<https://nubank.com.br/nu/conta/pix>。
- **法律实体相同**：PJ 账户仍在 `Nu Pagamentos S.A. - Instituição de Pagamento`（ISPB `18236120`）；没有证据显示 PJ 使用另一个 ISPB。参见 §1.1 与 Open Finance 目录。

---

## 2. Banco Central API Pix（接收侧）

### 2.1 结论

**Nubank 没有向账户持有人提供公开的 Banco Central API Pix（收款侧），个人、PJ、MEI 都没有。** 因此以下项目均无法从 Nubank 获得：

- 没有开发者门户、API 文档、OAuth scope、证书申请流程或 sandbox；
- 没有 `PUT /webhook/{chave}` / `GET /webhook` / `DELETE /webhook/{chave}`；
- 没有 `GET /pix` 或 `GET /pix/{e2eid}` 的收款列表/单笔查询；
- 没有 callback body 的 Nubank 特有偏差可记录（没有公开实现）。

证据（负向证据，按强度排列）：

1. **官方域名/路径不存在**（2026-12-07 观测）：
   - `developers.nubank.com.br`、`dev.nubank.com.br`、`api.nubank.com.br` 均无 DNS 解析（`getent ahosts` 与 `dig +short` 均为空）；
   - `https://nubank.com.br/developers` → HTTP 404；
   - `https://nubank.com.br/api` → HTTP 404。
2. **官方 sitemap 没有开发者/API 页面**：`https://nubank.com.br/sitemap.xml` 中与 Pix/Open Finance 相关的公开页面只有产品页和 Open Finance 说明页，没有 `/developers`、`/api`、`/docs`。
3. **官方产品页只描述 app 内流程**：PF 的 `Pix Cobrança`、`Pix Agendado`、`Pix no Crédito`、`Meu Limites Pix` 全部是 app 功能，没有 API/集成入口：<https://nubank.com.br/nu/conta/pix>；PJ 的 `Cobrar`、`Pix Agendado`、`Pix no Crédito` 同样：<https://nubank.com.br/empresas/conta/pix>。
4. **官方社区长期请求但未提供**：2025-02 的 “API oficial do NuBank para desenvolvedores” 帖称 “Uma API já é solicitada desde 2022 e até hoje não houve a disponibilização de nenhuma”，并称第三方 SDK 在改为人脸识别后失效：<https://comunidade.nubank.com.br/sugestoes-ideias/post/api-oficial-do-nubank-para-desenvolvedores-LTEXHSz8me8nKtW>。2026-11 仍有 PJ/MEI 用户问 “Como ativar API de Cobrança Pix para conta PJ/MEI?”：<https://comunidade.nubank.com.br/duvidas/post/como-ativar-api-de-cobranca-pix-para-conta-pj-mei-qMoYoeKOEJiGnEw>。
5. **GitHub 官方组织本次列出的公开仓库没有账户 API SDK**：`https://github.com/nubank` 的公开仓库是 Clojure/Flutter/数据工具等，前 40 个仓库中没有 Nubank 账户 API、Pix API 或 Open Finance 客户端 SDK；不排除未列出的仓库。
6. **唯一公开的、面向普通开发者的 Nubank API 是商户收单，不是账户 API**：NuPay for Business（见 §2.4）。Open Finance 端点虽然公开可查，但只对持牌 TPP/ITP 开放。

**限定**：以上只能证明“没有公开 API”。Nubank 与大型商户/ERP 之间是否存在私有 partner API，无法从外部证伪；列入 Unverified。

### 2.2 如果 Nubank 将来提供，标准 BCB API Pix 会要求什么（对照基线）

以下不是 Nubank 的实现，而是 BCB 标准，供 DREX 判断“缺什么”：

- **Webhook 注册**：`PUT /webhook/{chave}`，body 只有 `{"webhookUrl":"https://..."}`；PSP 向 `{webhookUrl}/pix` 发 `POST`，body 为 `{"pix":[{endToEndId, valor, horario, txid?, chave?, infoPagador?, devolucoes?}]}`；只有与 `txid` 关联且该 `chave` 注册了 webhook 的收款才会通知。来源：BCB Pix API 2.10.0，<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml>（`PUT /webhook/{chave}` 与 callbacks `"{$request.body#/webhookUrl}/pix"`）。
- **Callback 认证**：mTLS；OAS callback 为 `security: []`，没有 OAuth/HMAC/签名头。来源同上；仓库研究 `docs/research/bcb-pix-api.md` §3–§4 已逐行核对。
- **OAuth2**：client credentials + mTLS（RFC 8705），scope `pix.read`、`webhook.read`、`webhook.write`（退款才需 `pix.write`）。来源同上。
- **收款列表**：`GET /pix` 的 `inicio`/`fim` 必填；规范没有规定最大窗口；分页 `itensPorPagina` 最大 1000，默认 100。来源同上。
- **证书**：PSP 侧使用 ICP-Brasil 链的 mTLS 证书；具体签发/注册流程由 PSP 的开发者门户管理。Nubank 没有公开这一流程。

### 2.3 因此，Nubank 的 `payload_deviations`、`webhook_auth`、`received_list`

- `payload_deviations`：空。没有 Nubank 公开实现可比较；不能把“没有偏差”当成“符合标准”。
- `webhook_auth`：unknown。没有公开 webhook。
- `received_list`：unknown。没有公开 `GET /pix`。
- `sandbox`：unknown。没有公开 sandbox。
- `docs_url`：空。没有 Nubank API Pix 文档。

### 2.4 容易混淆的 “Nubank API”：NuPay for Business

NuPay for Business 是 Nubank 的**电商收单/结账 API**，不是账户持有人的 Pix API：

- 官方文档入口：<https://docs.nupaybusiness.com.br/>；OpenAPI 参考：<https://docs.nupaybusiness.com.br/checkout/docs/openapi/index.html>。
- 文档封面写 “integrar NuPay e Pix no seu e-commerce”：<https://docs.nupaybusiness.com.br/_coverpage.md>。
- 但侧边栏的 Pix 条目被注释掉（`<!-- * [Pix] ... -->`）：<https://docs.nupaybusiness.com.br/_sidebar.md>；直接访问 `https://docs.nupaybusiness.com.br/checkout/guide/api/pix/` 返回 **HTTP 403 AccessDenied**。
- OpenAPI 参考的路径只有 `/v1/checkouts/...`、`/v1/recipients`、`/v1/token`、`/v2/checkouts/payment-conditions` 等；没有 `/pix` 路径，也没有 `endToEndId` 字段。
- 该产品面向商户结账，结算到商户在注册表里填的银行账户（D+1），不是 Nubank 账户的 Pix 历史。来源：<https://nupayforbusiness.zendesk.com/hc/en-us/articles/5584870490007-NuPay-for-Business-API-integration-customers-learn-how-to-set-up-Pix>。

**结论**：NuPay for Business 不能作为 Nubank 账户的收款 API、webhook 或对账单 API。它的 Pix 能力目前没有公开文档，不能据此认为 Nubank 提供 API Pix。

---

## 3. Pix sent by the account holder（转出侧）

### 3.1 结论

**没有面向账户持有人的转出 Pix API 或 webhook。** 唯一的官方转出 API 是 **Open Finance Brasil 的支付发起 API**，由 Nubank 作为付款方账户持有机构（detentora）提供给**持牌 ITP**，不是给账户持有人或普通开发者。

### 3.2 证据：Nubank 的 Open Finance `payments-pix 5.0.0`

Open Finance 官方参与者目录（2026-12-07 查询）在 Nubank 的授权服务器下列出：

| ApiFamilyType | 版本 | 状态 |
|---|---|---|
| `payments-consents` | 5.0.0 | Active |
| `payments-pix` | 5.0.0 | Active |
| `payments-pix-recurring-payments` | 2.2.1 | Active |
| `payments-pix-recurring-payments-automatic` | 2.2.1 | Active |
| `accounts` | 2.5.1 | Active |
| `customers-personal` / `customers-business` | 2.3.0 | Active |

来源：<https://data.directory.openbankingbrasil.org.br/participants>（组织 `NU PAGAMENTOS S.A. - INSTITUICAO DE PAGAMENTO`，`OrganisationId 926e3037-a685-553c-afa3-f7cb46ff8084`）。目录的 `Flags` 还包含 `Habilitada para Iniciação de Pagamento`、`Instituições de Pagamento`、`Obrigatório no arranjo Pix`、`Homologada no Pix Tester`、`Índice de disponibilidade do Pix: A`。

Open Finance 支付发起规范 5.0.0（Nubank 的版本）的关键形状：

- `POST /pix/payments`：创建一笔支付；请求的 `data[]` 必填 `endToEndId`、`localInstrument`、`payment`、`creditorAccount`、`cnpjInitiator`。
- `GET /pix/payments/{paymentId}`：按 `paymentId` 查询状态；响应 `data[]` 必填 `paymentId`、`endToEndId`、`consentId`、`creationDateTime`、`statusUpdateDateTime`、`status`、`localInstrument`、`payment`、`creditorAccount`、`cnpjInitiator`、`debtorAccount`。
- `PATCH /pix/payments/{paymentId}`：取消单笔支付。
- **没有** `GET /pix/payments` 列表端点；**没有** webhook/callback。状态靠轮询 `GET /pix/payments/{paymentId}`。
- `paymentId` 的规范原文明确说 “O `paymentId` deve ser diferente do `endToEndId`”；`endToEndId` 是响应字段。

来源：`api_payment_initiation_-_open_finance_brasil/5.0.0.yaml`，<https://github.com/OpenBanking-Brasil/all-services-repo/blob/main/api_payment_initiation_-_open_finance_brasil/5.0.0.yaml>（`/pix/payments`、`/pix/payments/{paymentId}`、`CreatePixPayment`、响应 schema）。

### 3.3 谁可以用、能拿到什么

- **调用方必须是 BCB 授权的 ITP（Iniciadora de Transação de Pagamento）**，并持有账户持有人的 Open Finance consent。Nubank 的 Open Finance 页面说明**数据共享**必须由对方机构的 app 发起，Nubank 自己不是自助开发者入口；支付则由持牌 ITP 发起：<https://nubank.com.br/nu/open-finance-nubank>、<https://nubank.com.br/empresas/open-finance>。
- **不能列历史转出 Pix**：API 只有“按 `paymentId` 查询”这一种读取方式；`paymentId` 是这笔通过 Open Finance 创建的支付，不是账户历史中的任意 Pix。因此它不能回填用户过去在 app 里发出的 Pix。
- **不是 webhook**：没有推送；要拿状态必须轮询。
- **能拿到 E2E**：响应包含 `endToEndId`，所以对“通过该 consent 发起的那笔支付”，DREX 可以拿到 E2E；但它不是“账户持有人的 Pix 流水 API”。
- **PF/PJ 覆盖**：Nubank 的 PF 和 PJ Open Finance 页面都描述 Open Finance 支付；目录没有按 PF/PJ 拆分 `payments-pix`。本文按 `both` 处理，但列入 Unverified。

### 3.4 没有其他转出通道

- Nubank app 内的 “Pix Agendado / Pix no Crédito / Pix Cobrança” 都是 UI 功能，不提供 API：<https://nubank.com.br/nu/conta/pix>、<https://nubank.com.br/empresas/conta/pix>。
- 第三方 SDK（pynubank、nubank-api 等）走的是 Nubank app 的私有 GraphQL/登录流程，不是官方 API；2025 年社区帖称人脸识别后这些 SDK 失效：<https://comunidade.nubank.com.br/sugestoes-ideias/post/api-oficial-do-nubank-para-desenvolvedores-LTEXHSz8me8nKtW>。不应作为 DREX 的连接器基础。
- NuPay for Business 是商户收单，不是账户转出：见 §2.4。

---

## 4. Statement（extrato）API

### 4.1 结论

**没有面向账户持有人的对账单 API。** Nubank 只提供 app/网页内的 `Exportar extrato`，把文件发到注册邮箱。PF 和 PJ 都可用，但格式不同。

### 4.2 官方导出流程与格式

| 细分 | 入口 | 格式 | 来源 |
|---|---|---|---|
| PJ | app `Conta PJ` → `Extrato` → `Exportar extrato`；或网页 `app.nubank.com.br` → `Conta PJ` → `Extrato` → `Exportar` | **PDF、OFX、CSV**，发到注册邮箱；可选择月度/年度/季度（IRPJ 场景） | <https://nubank.com.br/empresas/conta>（“Você receberá os arquivos de extrato, em formatos PDF, OFX e CSV”）；<https://nubank.com.br/empresas/imposto-de-renda>（“O extrato será enviado nos formatos OFX, PDF e CSV”） |
| PJ（Conta Azul 视角） | app 或网页 | OFX；OFX Money 100/102，最大 5 MB，D-1 或更早，升序 | <https://ajuda.contaazul.com/hc/pt-br/articles/360052656371-Integra%C3%A7%C3%A3o-banc%C3%A1ria-via-OFX-como-exportar-o-extrato-do-Nubank> |
| PF | app `Conta` → `Pedir extrato` → 选月份 → `Exportar Extrato` | **PDF + 可编辑表格（CSV）**，发到注册邮箱 | <https://finanzero.com.br/blog/como-tirar-o-extrato-do-pix-do-nubank/>；<https://monuvi.com.br/como-baixar-extrato-nubank> |

Conta Azul 明确写 “O Nubank só disponibiliza o extrato OFX para contas **Pessoa Jurídica**”；PF 需要用别的格式或手工导入。这与 PJ 官方页的 OFX 声明一致，也解释了为什么 PF 的公开指南只提 PDF/CSV。

### 4.3 字段：CSV 与 OFX

**PF/PJ CSV** 的表头（两个独立来源一致）：

```
Data,Valor,Identificador,Descrição
```

- 来源：<https://monuvi.com.br/como-baixar-extrato-nubank>（“Extrato da conta” 表）；社区解析器 `gastos/exemplos/nubank-conta.csv` 与 `gastos/src/gastos/leitores.py`：<https://github.com/xassoma/gastos/blob/main/exemplos/nubank-conta.csv>、<https://github.com/xassoma/gastos/blob/main/src/gastos/leitores.py>。
- `Valor` 带符号，正数入账、负数出账，小数点为 `.`。
- `Identificador` 是 Nubank 给每笔交易的唯一代码，用于去重；**没有文档说它是 E2E**。公开解析器的示例行使用 `id-0000` 这类内部 id（示例数据，不是真实导出），不是 `E18236120...` 的 E2E 形状。
- `Descrição` 是自由文本；Pix 的名称可能出现在这里（如 “Transferência enviada pelo Pix - Mercado São Jorge”），但没有结构化的对手方姓名、CPF/CNPJ、银行字段。

**PJ OFX** 的标签（社区解析器与 OFX 标准）：

```
<TRNTYPE>DEBIT|CREDIT
<DTPOSTED>YYYYMMDDHHMMSS[-3:BRT]
<TRNAMT>-123.45
<FITID>...</FITID>
<MEMO>Transferência enviada pelo Pix - <nome> - ...</MEMO>
```

- 来源：`clean-ofx` 的正则（`<MEMO>Transferência enviada pelo Pix - (.*?) - `、`<MEMO>Transfe Pix Des: ...` 等）：<https://github.com/angelod1as/clean-ofx/blob/main/clean.py>。
- `FITID` 是 Nubank 的机构交易 id：`nuofx` 直接把 Nubank 内部 `statement["id"]` 写入 `FITID`：<https://github.com/caarlos0-graveyard/nuofx/blob/main/main.py>（`ET.SubElement(stm, "FITID").text = statement["id"]`）。`ofx-rs` 的 Nubank 信用卡 fixture 中 `FITID` 是 UUID，不是 E2E：<https://docs.rs/crate/ofx-rs/latest/source/tests/fixtures/br_nubank_cc.ofx>。
- OFX 没有 E2E 标签；没有对手方 CPF/CNPJ 或银行字段；`MEMO` 只承载自由文本名称。

### 4.4 历史深度与可用人

- **历史深度**：Nubank 没有公开文档说明 app 导出最多能回溯多久；PJ 页面按“月/年/季度”选择，PF 指南按“月/日期区间”选择。**unknown**。Open Finance 侧的监管最低要求是最近 12 个月（Resolução Conjunta nº 1，art. 9 §5 II：<https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf>；亦见仓库 `docs/research/open-finance-accounts-api.md` §6），但那是 Open Finance，不是 Nubank app 导出。
- **可用人**：PF 和 PJ 都可以导出；PJ 额外支持 OFX。没有 API，所以 `statement_api.offered = no`；`carries_e2e` / `carries_counterparty` 在 JSON 中保留 `unknown`，因为“导出文件”不是 API，且没有官方字段字典。
- **E2E 结论（重要）**：**对账单导出不是 E2E 来源。** CSV 只有 `Identificador`，OFX 只有 `FITID`，两者都是 Nubank 内部交易 id；Nubank 收据才是 `ID da transação:`（E2E）的载体。不要从 `Identificador`/`FITID` 伪造 E2E。

---

## 5. Receipts

### 5.1 App 内如何取得/分享

- PF：`Conta` → 找到交易 → 点交易 → `Ver comprovante`；收据页右上角有分享图标。来源：<https://nubank.com.br/nu/conta/pix>（“Toque sobre a transação e depois em 'Ver comprovante'”）；<https://www.mobills.com.br/blog/bancos/comprovante-pix-nubank/>；<https://www.techtudo.com.br/dicas-e-tutoriais/2023/09/como-enviar-comprovante-de-pix-nubank-veja-o-passo-a-passo-edapps.ghtml>。
- **网页/网银**：PF 的旧网页版已结束，公开指南称 PF 的导出流程以手机 app 为主（<https://meufin.csdigitalz.com.br/blog/exportacao-nubank-pdf-ofx-csv>）；PJ 有网页版可用于账户/对账单（<https://nubank.com.br/empresas/conta> “Acesso também pelo computador”），但没有找到网页端分享单笔 Pix 收据的官方文档。收据分享的公开文档都在 app 流程中。
- PJ：PJ Pix 页面没有单独讲收据；PJ 页面说明在同一个 Nubank app 内操作（<https://nubank.com.br/empresas/conta>），因此按同一交易详情/收据入口处理，但这一点没有 PJ 专属文档，列入 Unverified。PJ 对账单导出是另一条路径（§4）。
- 分享动作：`screenShowShareAction: true`（pynubank 的 app-model 数据）：<https://github.com/andreroggeri/pynubank/blob/master/pynubank/utils/mocked_responses/pix_receipt_screen.json>。

### 5.2 格式：图片 vs PDF 文本层

**已确认：公开可得的 Nubank 收据样本都是图片/扫描件；没有找到带文本层的 Nubank PDF 收据。** PDF 文本层是否存在仍是 unknown（见 Unverified）。

证据 1（真实收据、可复现）：Jacarezinho（PR）市政厅公开的付款附件 PDF，第 2 页是 Nubank 收据：

- URL：third-party upload (URL withheld)（13 页，4.7 MB）。
- `pdffonts`：**没有任何字体**；`pdftotext -layout`：**空文本**；`pdfimages -list`：每页一张 `1698x2197` 的 JPEG（200 dpi）。也就是说整份 PDF 是扫描图，不是文本层 PDF。
- 用 `pdftoppm -r 200` + `tesseract -l por` OCR 第 2 页，得到收据文字（见 §5.3）。这不是 Nubank 直接分享出的文件，而是市政厅把收据图片打印/扫描后的 PDF；但它证明公开样本的载体是图像，不是文本。
- 第二份同类样本（8 页，同样全页 JPEG）：third-party upload (URL withheld)。

证据 2（官方措辞）：Nubank 帮助中心的 “Caí no golpe do comprovante de Pix falso. E agora?” 一文写 “os fraudadores alteram informações importantes **na imagem do comprovante** de transferência”，把收据当作图片来描述。来源：<https://nubank.com.br/ajuda-e-seguranca>（该文章在帮助中心文章列表中；页面为 SPA，文章无独立稳定 URL）。

证据 3（用户需求）：Nubank 社区 2025-06 的 “Sugestão: Salvar comprovante em PDF ou PNG” 说 Android 截图被禁止，要求增加“保存为 PDF 或 PNG”的选项；2024-07 的 “Comprovantes em PDF” 仍在请求 PDF 生成。说明官方分享并不以“PDF 文本层”作为默认产物：<https://comunidade.nubank.com.br/sugestoes-ideias/post/sugestao-salvar-comprovante-em-pdf-ou-png-utKaacOjhwePnOh>、<https://comunidade.nubank.com.br/duvidas/post/comprovantes-em-pdf-l5doPhU4EGhr3FT>。

**结论**：`share_formats` 记 `["image","unknown"]`。图片是已确认的公开载体；“App 分享出的文件到底是 PNG/JPEG 还是带文本层的 PDF”没有官方样本，保留 unknown。

### 5.3 真实样本的布局（OCR 扩展）

从上述市政 PDF 第 2 页 OCR 得到的结构（姓名/CPF 用占位符替代；金额/日期/标签保留）：

```
Comprovante de transferência
31 AGO 2021 - 15:09:04

Valor
R$ 178,00

Tipo de transferência
Pix

Destino
Nome
<recebedor>
CNPJ
<masked>
Instituição
BCO DO BRASIL SA
Agência
<...>
Conta
<...>
Tipo de conta
Conta corrente

Origem
Nome
<pagador>
Instituição
Nu Pagamentos S.A. - Instituição de Pagamento
Agência
0001
Conta
<...>

Nu Pagamentos S.A. - Instituição de Pagamento
CNPJ 18.236.120/0001-58

ID da transação:
E1823612020210831180
9xxxxxxxxxxx

Estamos aqui para ajudar...
```

关键点：

1. **标签是 `ID da transação:`**（页脚，Nu Pagamentos/CNPJ 之后）。OCR 可能把 `ID` 读成 `1D`，但 pynubank 的 app-model 明确是 `ID da transação:`：<https://github.com/andreroggeri/pynubank/blob/master/pynubank/utils/mocked_responses/pix_receipt_screen.json>。
2. **E2E 值会换行**。真实样本中 `E1823612020210831180` 在上一行、`9xxxxxxxxxxx` 在下一行；解析器必须把标签后的连续行拼接、去掉空白，再按 `^E[0-9]{8}[0-9]{12}[A-Za-z0-9]{11}$`（32 字符）校验。既有 `receipt-layouts.md` 的 “single line” 只适用于 app-model 样本；真实图片样本会 wrap。
3. **转出收据的块顺序是 `Destino` 在前、`Origem` 在后**。这份样本的付款方是 Nubank（Origem），收款方是 BB（Destino），收据先列 Destino、再列 Origem。pynubank 的 `pix_transfer_in_receipt`（转入）则是 `Origem` 在前、`Destino` 在后。两者合起来回答了此前 “转出块顺序未确认” 的缺口。
4. **陷阱**：`Dados gerais do pagamento` 里的 `Identificador` 是 **txid**，不是 E2E；不要取它。
5. **日期/金额/掩码**：`31 AGO 2021 - 15:09:04`（`dd MMM yyyy - HH:MM:SS`，月份大写三字母）；`R$ 178,00`；CPF 掩码使用 U+2022 bullet `•••`，不是 `***`。
6. **页脚法律实体**：`Nu Pagamentos S.A. - Instituição de Pagamento`、`CNPJ 18.236.120/0001-58`。

### 5.4 是否通过电子邮件发送收据

- **没有找到 Nubank 自动逐笔邮件发送 Pix 收据的证据。** 已确认的是：对账单可以按需发送到注册邮箱（PF：PDF + 表格；PJ：PDF/OFX/CSV），见 §4；单笔收据是在 app 内查看后由用户手动分享（WhatsApp、邮件 app 等），见 §5.1。
- 社区请求“保存/发送收据”的帖子说明自动邮件不是默认功能：<https://comunidade.nubank.com.br/sugestoes-ideias/post/sugestao-salvar-comprovante-em-pdf-ou-png-utKaacOjhwePnOh>。
- 因此 JSON 记 `emails_receipt: "unknown"`；MD 的结论是“未发现自动逐笔收据邮件；只确认了对账单按需邮件”。

### 5.5 是否有官方公开样本

- **没有官方帮助中心/新闻稿的 Nubank 收据样张。** 公开样本来自用户上传/市政附件（Scribd、市政 PDF）与开源 app-model。
- 真实样本：上述 Jacarezinho PDF 第 2 页；Scribd 上也有多份 2023–2026 的 Nubank 收据 PDF（例如 2023-06 的样本页，页面摘要可见 `E18236120…`：third-party upload (URL withheld)）。这些是用户上传，不是 Nubank 发布；本次没有逐页核验 Scribd 文件。
- 因此 JSON 的 `sample_published: "yes"` 指“公开可得”，不是“官方发布”；见 Unverified。

### 5.6 对 `docs/research/receipt-layouts.md` §2.1 的核对与扩展

- **一致**：`ID da transação:` 标签、`Identificador` 是 txid 而非 E2E、`•••`（U+2022）掩码、日期 `dd MMM yyyy - HH:MM:SS`、金额 `R$ 1.234,56`、页脚 `Nu Pagamentos S.A. - Instituição de Pagamento` / `CNPJ 18.236.120/0001-58`。
- **扩展 1（块顺序）**：真实转出收据（Jacarezinho PDF 第 2 页 OCR）是 `Destino` 在前、`Origem` 在后；pynubank 的转入 app-model 是 `Origem` 在前、`Destino` 在后。此前“转出块顺序未确认”的缺口由此补上一个真实样本。
- **扩展 2（E2E 换行）**：真实图片收据的 `ID da transação:` 值会中途换行；解析器必须拼接。既有“single line”仅适用于 app-model 样本。
- **扩展 3（载体）**：公开 PDF 是整页 JPEG 扫描（无字体、`pdftotext` 为空），不是带文本层的 PDF；这与“图片/OCR”判断一致，但仍不能证明 App 直接分享的文件就是图片（见 Unverified）。
- **未变**：没有官方帮助中心/新闻稿样张；公开样本均为用户上传或市政附件。

---

## 6. Open Finance

### 6.1 Nubank 是数据持有方（data transmitter）吗？

**是。** Open Finance 官方目录（2026-12-07）中 Nubank 的组织条目为 `Active`，`Size: "IP DETENTORA"`，并列出以下 **Active** API 家族（节选）：

| 家族 | 版本 | 说明 |
|---|---|---|
| `accounts` | 2.5.1 | 账户与交易 |
| `customers-personal` | 2.3.0 | 个人客户 |
| `customers-business` | 2.3.0 | 企业客户 |
| `credit-cards-accounts` | 2.4.0 | 信用卡 |
| `loans` | 2.7.0 | 贷款 |
| `bank-fixed-incomes` / `funds` / `variable-incomes` / `treasure-titles` | 1.x | 投资 |
| `payments-consents` | 5.0.0 | 支付 consent |
| `payments-pix` | 5.0.0 | Pix 支付发起 |
| `payments-pix-recurring-payments` / `...-automatic` | 2.2.1 | 周期性 Pix |

来源：<https://data.directory.openbankingbrasil.org.br/participants>。Nubank 也在官方 “Quem participa” 页面列出：<https://openfinancebrasil.org.br/quem-participa/?marca=nubank>。

Nubank 自己的页面确认：PF 和 PJ 都可以通过 Open Finance 分享数据；共享必须由**接收方机构**的 app 发起，Nubank app 不是发起入口；客户可以在 Nubank 设置里查看/撤销授权：

- PF：<https://nubank.com.br/nu/open-finance-nubank>
- PJ：<https://nubank.com.br/empresas/open-finance>

### 6.2 交易里有 E2E 吗？

**不能假设有。** Open Finance Accounts API 的唯一交易标识是 `transactionId`，规范定义为“机构提供的交易标识”，并不保证等于 Pix `endToEndId`；Nubank 的 `accounts 2.5.1` 也没有机构特有的 E2E 字段文档。仓库的既有研究已逐版核对（`docs/research/open-finance-accounts-api.md` §1、§4.3）：从 1.0.0 到 2.5.1 都没有 `endToEndId`；`transactionId` 只在 PIX D0 起要求稳定/不可变，不等于 E2E。

- 官方 2.5.1 规范：<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml>
- 官方字段字典：<https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/dictionary/accountsGetAccountsAccountIdTransactions_v2.5.0.csv>
- Nubank 具体是否把 E2E 塞进 `transactionId`：**没有公开文档，也没有可用 consent 的实测**；列入 Unverified。

**对 DREX 的含义**：Open Finance 连接器可以提供金额、日期、方向、`partieCnpjCpf`、`codeISPB`（若返回）和自由文本 `transactionName`，但 **E2E 只能作为“可选成功”**；取不到时不要 ingest 成以 E2E 为主键的条目，应进入收据补全/隔离区。

### 6.3 聚合器覆盖（有开发者 API 的）

| 聚合器 | 是否列 Nubank | 细分 | 关键证据 |
|---|---|---|---|
| **Pluggy** | 是 | Pessoal + Empresarial；Accounts + Transactions 绿灯 | 官方覆盖表：<https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage>（`Nubank / Pessoal, Empresarial / 🟢 / 🟢 / ...`） |
| **Belvo** | 是 | Varejo + Negócios；历史 12 个月；非 Beta | 官方可用机构页：<https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions>（`Nubank` `ofnubank_br_retail` / `ofnubank_br_business`，Dados Históricos 12，Beta 否） |
| **Klavi** | 是 | BOTH（PF+PJ） | 官方参与机构表：<https://docs.klavi.ai/connect/participant-institutions>（`260 / Nubank / BOTH`） |
| **Openi** | 是 | PJ + PF | 官方 Nubank 集成页：<https://openi.com.br/integracoes/nubank>（“Nubank tem contas PJ e PF ...”；FAQ “Hoje estão disponíveis para conexão contas PJ e contas PF”） |
| **Celcoin** | **未确认** | unknown | 未找到公开的 Nubank 机构清单；Celcoin 的 Open Finance 页面只讲能力，不列逐家机构：<https://www.celcoin.com.br/open-finance/>。列入 Unverified，不写进 JSON 的 aggregators。 |

补充：Conta Azul 的 Nubank PJ Open Finance 集成明确使用 **Pluggy** 作为底层伙伴，并给出初始同步范围（新连接 30 天、已存在连接 5 天、D-2 到达）：<https://ajuda.contaazul.com/hc/pt-br/articles/46018599807501-Open-Finance-como-autorizar-a-integra%C3%A7%C3%A3o-com-Nubank>。这不是 Nubank 的限制，但说明实际聚合器的初始历史窗口可能远小于 12 个月。

---

## 7. Cost and friction

### 7.1 Nubank 侧

- **账户**：PF 账户免费；PJ 账户零维护费（`Zero taxa de manutenção`），Pix/TED/代收账单零费，只有提款 R$ 6,50；开户“em minutos”，支持 MEI 等类型：<https://nubank.com.br/empresas/conta>、<https://nubank.com.br/empresas/perguntas>（“A conta Nu Empresas tem alguma tarifa?”）。
- **Pix**：PF “gratuito”；PJ “100% gratuito e ilimitado”：<https://nubank.com.br/nu/conta/pix>、<https://nubank.com.br/empresas/conta/pix>。
- **API 费用/合同**：**没有公开 API，因此没有 Nubank 侧的 API 合同、最低消费、审批或生产凭证流程**。不存在“向 Nubank 申请 API key”的步骤；也不存在 Nubank API sandbox。
- **唯一例外**：NuPay for Business 是商户收单合作，有 sandbox/生产面板和合同流程（<https://docs.nupaybusiness.com.br/>；<https://nupayforbusiness.zendesk.com/hc/en-us/articles/5584870490007-NuPay-for-Business-API-integration-customers-learn-how-to-set-up-Pix>），但它不是账户/对账单 API。

### 7.2 Open Finance 侧（聚合器）

| 聚合器 | 公开价格/门槛 | 来源 |
|---|---|---|
| **Meu Pluggy（个人）** | 免费、自助、无审批；最多 5 个 active connections，同一 holder；24h 自动刷新；商业用途需付费 | <https://www.pluggy.ai/meu-pluggy> |
| **Pluggy（商业）** | 数据产品 **R$ 2.500/月**起（最多 500 active connections）；支付产品 R$ 500/月起；生产 15 天免费试用；sandbox 免费 | <https://www.pluggy.ai/precos> |
| **Belvo** | Launch **R$ 1.500/月**；Growth custom；sandbox 免费；**个人使用不受理**（Launch 仅限信贷/银行/支付/fintech 等） | <https://belvo.com/pt-br/planos-precos/> |
| **Openi4Devs** | Open Finance 商业计划 **R$ 279,90/月**（5 consentimentos）、R$ 629,90（50）、R$ 839,90（250）；7 天免费试用 | <https://openi4devs.com.br/precos> |
| **Klavi** | 未查公开价格页；按合同 | —（Unverified） |

**摩擦点**：

1. **Nubank 侧零摩擦，但也零 API**：没有可申请的 Nubank 开发者凭证。任何“自动化”都必须走聚合器/Open Finance 或收据分享。
2. **聚合器侧**：Meu Pluggy 是唯一“个人免费 + 自助 + 有 API”的路径，但最多 5 个连接、同一 holder，且 Pluggy 的价格 FAQ 仍把 “PIX” 列为 MeuPluggy 连接器相对付费产品的缺失项（<https://www.pluggy.ai/precos> FAQ）。这句话没有区分 Pix 支付发起与 Pix 交易数据，不能据此断定免费层没有 Pix 交易，但也不能假定它有完整 Pix 数据。
3. **商业路径**：Pluggy/Belvo/Openi 都需要合同/付费；Belvo 明确不服务个人用途；Openi 有公开自助价格和 7 天试用，是三者中门槛最低的。
4. **生产时间**：Nubank 没有审批；聚合器的生产凭证时间未公开，取决于合同/KYC。**unknown**。

---

## 8. What DREX would need for this institution

### 8.1 最佳可用路径（今天）

**个人账户（PF）**：

1. **收据路径（唯一稳定带 E2E）**：用户在 Nubank app 里 `Conta` → 交易 → `Ver comprovante` → 分享图片；DREX 的 Android 端接收图片，OCR `ID da transação:`，拼接换行后的 32 字符 E2E。服务端保持 text-only，不解析 PDF/图片。
2. **补全路径**：Meu Pluggy（免费、5 连接、同一 holder）或付费聚合器拉 Open Finance 交易，用 `transactionName`/`partieCnpjCpf`/`codeISPB` 补对手方；**不要把 `transactionId` 当 E2E**。Pluggy 的 `providerId`/`referenceNumber` 也只能做候选，失败就不要 ingest。注意：Pluggy 的价格 FAQ 仍把 “PIX” 列为 MeuPluggy 相对付费产品的缺失项（<https://www.pluggy.ai/precos>），所以免费层应按“发现/补全”而不是“完整 Pix 流水”使用。
3. **对账单路径**：PF 的 PDF/CSV 导出可以补金额/日期/名称，但没有 E2E；只能用于对账/补全，不能作为主键来源。

**公司账户（PJ）**：

1. **收据路径同上**：PJ 的 Pix 收据仍是 E2E 的唯一直接来源。
2. **对账单路径**：Nu Empresas 的 `Exportar extrato` 提供 PDF/OFX/CSV（官方 PJ 页），OFX 有 `FITID`/`MEMO`，CSV 有 `Identificador`/`Descrição`。这些可以用于对账、去重、补名称，但 **没有 E2E**；不要 mint E2E。
3. **Open Finance 路径**：Pluggy/Belvo/Openi 的 Nubank 企业连接器提供连续交易（12 个月历史；`transactions-current` 7 天）；同样不保证 `transactionId` 是 E2E。
4. **没有 Nubank API Pix / webhook / GET /pix 可用**；不要为 Nubank 建 webhook 端点或轮询器。

### 8.2 具体工作项

1. **收据解析器（Nubank 专属）**
   - 识别关键词：`Comprovante de transferência`、`Nu Pagamentos S.A. - Instituição de Pagamento`、`CNPJ 18.236.120/0001-58`。
   - 取 `ID da transação:` 后的值；**允许值跨行**，拼接并去空白；按 32 字符 E2E 形状校验。
   - 明确排除 `Identificador`（txid）；排除 `Autenticação`/`Controle` 等非 E2E 代码。
   - 处理 `•••` bullet 掩码、`dd MMM yyyy - HH:MM:SS`、`R$ 1.234,56`。
   - 按方向处理块顺序：转入 `Origem` → `Destino`；转出 `Destino` → `Origem`（至少两个样本；仍要允许两种顺序并以字段名而不是位置解析）。
2. **图片/PDF 处理**
   - Nubank 公开样本是图片/扫描；Android 端优先 OCR，`ocr: true`。
   - 如果未来发现 PDF 文本层，再走 `pdftotext` 类提取；当前不要假设 PDF 有文本层（unknown）。
   - 服务端保持 `text/plain` / JSON `{"text","direction","ocr"}`，不要引入 PDF 解析器。
3. **对账单导入器**
   - PF CSV：`Data,Valor,Identificador,Descrição`；`Identificador` 存 `raw`，不映射为 `e2e_id`；`Descrição` 用于保守提取对手方姓名。
   - PJ OFX/CSV/PDF：OFX 解析 `TRNTYPE`、`DTPOSTED`、`TRNAMT`、`FITID`、`MEMO`；CSV 同上；PDF 只做人工/文本提取，不做结构化承诺。
   - 对没有 E2E 的行：进入“待收据补全”隔离区；按金额/日期/方向与收据匹配；匹配不到就保留为 enrichment，不生成 PixEntry。
4. **Open Finance 连接器**
   - 选一个聚合器（个人：Meu Pluggy；企业：Pluggy/Openi；Belvo 仅商业且无个人）。
   - 映射：`transactionId`/`providerId` → `raw`；`transactionDateTime` → `occurred_at`；`transactionAmount.amount` → `amount_cents`；`creditDebitType` → `direction`；`partieCnpjCpf` → `counterparty.document`；`codeISPB`/`partieCompeCode` → `counterparty.ispb`（COMPE 需转换）；`transactionName` → 描述/保守姓名。
   - 不把 `transactionId` 当 E2E；不要把 `referenceNumber` 当 E2E，除非正则校验通过。
   - 处理 12 个月历史 + 7 天 current 窗口、consent 过期/撤销、MFA/redirect。
5. **不要做的事**
   - 不要为 Nubank 建 API Pix webhook、`GET /pix` 轮询器或 OAuth 客户端；Nubank 没有公开这些端点。
   - 不要把 NuPay for Business 当账户 API；它是商户结账，Pix 文档当前不可用。
   - 不要用 pynubank/第三方 SDK 作为生产连接器；它们是私有 app API，会随人脸识别/登录变化而失效。
6. **如果 DREX 成为持牌 ITP（可选、长期）**
   - 接入 Nubank 的 Open Finance `payments-pix 5.0.0`：`POST /pix/payments`、`GET /pix/payments/{paymentId}`；consent + mTLS/FAPI；响应含 `endToEndId`。
   - 但它只能覆盖“通过该 consent 发起”的支付，没有列表、没有 webhook，不能回填历史；对 DREX 的“全量历史”目标帮助有限。

---

## Unverified

1. **Nubank 是否存在私有/partner-only API Pix 或 webhook**：公开证据只能证明“没有公开 API”；无法从外部证伪私有合作。
2. **Nubank app 分享出的收据是否可能是带文本层的 PDF**：公开样本全是图片/扫描；没有官方 PDF 样本。
3. **CSV `Identificador` / OFX `FITID` 是否可能等于 E2E**：证据指向内部 id（`nuofx` 用 `statement["id"]`；信用卡 fixture 是 UUID），但没有官方字段字典。
4. **Nubank Open Finance `transactionId` 是否等于 E2E**：规范不保证；没有可用 consent 的实测；不要假设。
5. **Nubank 是否自动逐笔邮件发送 Pix 收据**：只确认了对账单按需邮件；单笔收据是手动分享。
6. **Nubank `payments-pix 5.0.0` 是否同时覆盖 PF 和 PJ**：目录没有按细分拆分；Nubank PF/PJ Open Finance 页面都描述支付，但未逐字说明 API 覆盖。
7. **Nubank PJ 是否有独立 ISPB**：`participants.json` 与 Open Finance 目录都只有 `18236120`；没有发现第二个。
8. **Celcoin 是否支持 Nubank**：没有找到公开机构清单；不写进 JSON 的 aggregators。
9. **Nubank app 对账单导出的最大历史深度**：没有官方文档；只知按月份/区间/年度选择。
10. **Nubank 分享收据的精确 MIME 类型**：`image/png`、`image/jpeg` 还是 PDF，未确认。
11. **NuPay for Business 的 Pix 端点是否存在、是否返回 E2E**：Pix 文档被注释/403，OpenAPI 参考没有 Pix 路径。
12. **收据块顺序的普适性**：转出样本只有一份真实 OCR（2021），转入来自 pynubank app-model；需要更多样本确认是否随版本/方向变化。
13. **Klavi 的价格/合同门槛**：未查公开价格页。
14. **聚合器生产凭证的实际时长**：未公开；取决于合同/KYC。
15. **PJ 收据入口/布局是否与 PF 完全一致**：没有 PJ 专属收据文档；只能确认 PJ 在同一个 Nubank app 内操作。

---

## 附录：可复现的检查

```bash
# 1) 参与者表 / ISPB
jq -r '.[] | select(.ispb=="18236120")' server/data/participants.json
# {"ispb":"18236120","name":"NU PAGAMENTOS - IP","short_name":"Nubank"}

# 2) Open Finance 目录
curl -sS https://data.directory.openbankingbrasil.org.br/participants \
  | jq -r '.[] | select(.OrganisationId=="926e3037-a685-553c-afa3-f7cb46ff8084") | .RegistrationId, .RegistrationNumber, .LegalEntityName, (.AuthorisationServers[].ApiResources[].ApiFamilyType)'

# 3) 真实收据 PDF 的载体检查
curl -sSL -o /fast/scratch/drex/tmp/nu.pdf \
  third-party upload (URL withheld)
pdffonts /fast/scratch/drex/tmp/nu.pdf          # 无字体
pdftotext -layout /fast/scratch/drex/tmp/nu.pdf -  # 空
pdfimages -list /fast/scratch/drex/tmp/nu.pdf    # 每页一张 JPEG
pdftoppm -r 200 -png -f 2 -l 2 /fast/scratch/drex/tmp/nu.pdf /fast/scratch/drex/tmp/nu-p2
tesseract /fast/scratch/drex/tmp/nu-p2-2.png - -l por --psm 6 | grep -A4 'ID da transa'

# 4) 开发者域名探测（2026-12-07）
getent ahosts developers.nubank.com.br dev.nubank.com.br api.nubank.com.br  # 无输出
curl -sS -o /dev/null -w '%{http_code}\n' https://nubank.com.br/developers   # 404
curl -sS -o /dev/null -w '%{http_code}\n' https://nubank.com.br/api          # 404
```
