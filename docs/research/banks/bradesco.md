# Bradesco / Next / Digio — Pix、Open Finance 与 DREX 兼容性侦察

- **调研日期**：2026-12-07
- **范围**：Banco Bradesco S.A.，以及 Bradesco 集团内与个人账户直接相关的 **Next** 和 **Digio**；只回答本 lane 的 8 个问题。
- **方法**：优先读 Bradesco Developers 的产品页、OAS3 资源、官方 PDF 手册和 First steps；用 headless Chromium 读取 Axway Marketplace SPA（`read` 因证书链失败，`curl -k` 只拿到 SPA 外壳）；同时用官方 Open Finance 目录、Pluggy/Belvo/Klavi 文档交叉验证。仓库内已有研究只用于对照，不复制。
- **重要限制**：Bradesco 的文档存在多处“同一事实两种写法”（webhook 字段、证书有效期、查询 HTTP 方法）；下文把**示例 JSON/OAS3**与**说明表格**分开标注，冲突处不替银行做选择。

---

## 0. 结论摘要

1. **Bradesco 的 BCB API Pix 接收侧仍然只对公司账户（PJ）开放**，产品前提是 “corporate account holder (legal entity)”、正式 Pix 合同和有效 API 凭证；没有公开的 PF 产品。MEI 未被点名，不能从“PJ”直接推定。[QR 手册 1.1.1](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/API_PIX_GERA%C3%87%C3%83O_DE_QR_CODE_INGLES_V1.1.1.pdf)
2. **当前 webhook 示例发送的是 `endToEndId` + 嵌套 `pagador` 对象**，不是 2020 手册表格里的 `e2edId`；但当前“Webhook 概览”表格又写成 `endToendId`（小写 t），并把付款人写成 `pix.nome.pagador` / `pix.cpf.pagador` / `pix.cnpj.pagador`。**线上形状以示例为准，解析器必须同时兼容嵌套对象与点号路径两种写法。**[Webhook 概览](https://developers.bradesco.com.br/productDetails/8a2e88539549335b01954e36ab14699b/version/87757755b0f34076add6c7b9e72f9399/docs/viewer/cb231e789a8b4a8fa6ffc4aa850d7eb4/0/8a2e837798c43b4a0198c8c8b7490d79) [1.1.1 手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/API_PIX_GERA%C3%87%C3%83O_DE_QR_CODE_INGLES_V1.1.1.pdf)
3. **接收侧有 `GET /v2/pix?inicio=&fim=` 列表查询**，可轮询补漏；但 Bradesco 文档**没有写最大查询窗口，也没有写数据保留期**。手册示例跨约 34 小时，OAS3 示例跨 1 天；不能假设 24 小时上限。[1.1.1 手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/API_PIX_GERA%C3%87%C3%83O_DE_QR_CODE_INGLES_V1.1.1.pdf) [OAS3 `/pix`](https://developers.bradesco.com.br/api/v1/products/8a2e88539549335b01954e36ab14699b/versions/87757755b0f34076add6c7b9e72f9399/assetresources/ce96f81120da46b4813e1c951334e520/data)
4. **发送侧有 API，但只能“按已知 id/e2e 查”，没有文档化的账户级列表**：`POST /v1/spi/solicitar-transferencia` 发起，`GET /v1/spi/consulta/transferencia/{id-transacao}` 或 `/{id-transacao}/{e2e}` 查询。手册表格写 POST，但同手册 FAQ 与 OAS3 都写 GET；以 OAS3 的 GET 为准，并保留 POST 兼容重试。[转账 OAS3 查询](https://developers.bradesco.com.br/api/v1/products/8a2e97a5954934d101954e3b25bb36c2/versions/19500611fe26477ea91db073bfafe499/assetresources/6f56a27254434aa09bf3c158241869c3/data) [转账手册 1.0.3](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_Pix_transfer%C3%AAncias_PORTA_V1.0.3_INGLES.pdf)
5. **流水 API 是 PJ 的，明确没有 `endToEndId`**；对手方只有 32 字符自由文本 `segundaLinhalLancamento`，没有结构化的姓名/CPF/CNPJ/ISPB。历史最多 10 年，每次最多 5,000 行。[流水手册 2.2.2](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_API_Saldos_Extratos_Portal_Ingles_V2.2.2.pdf)
6. **收据（comprovante）是 PF 最可靠的 E2E 来源**：Bradesco App/BRADESCO CELULAR 的 PDF 有文本层，E2E 标签是 `Número de Controle:` / `Número de controle:`；`Identificador` 是 TxId，`Confirmação de Operação` 里的 `N° de controle` 是 21 位数字，**都不是 E2E**。[仓库收据研究](/home/vgpnk/Projects/pixhist/drex/docs/research/receipt-layouts.md) 2026 样本: third-party upload (URL withheld) 2023 样本: third-party upload (URL withheld)
7. **Bradesco 是 Open Finance 数据持有/发送方（PF 与 PJ 都有独立品牌）**；Pluggy、Belvo、Klavi 都列出 Bradesco，且都分别列出 Next / Digio（Digio 仅个人）。Open Finance 交易仍不保证返回 E2E。[Open Finance 官方目录](https://openfinancebrasil.org.br/quem-participa/) [Pluggy 覆盖表](https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage) [Belvo 机构表](https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions) [Klavi 机构表](https://docs.klavi.ai/connect/participant-institutions)
8. **接入摩擦主要在审批与证书**：Sandbox 自动通过，Production 订阅约 2 个工作日人工审核；激活邮件最长 24 小时；凭证生成约 10 分钟、Client Secret 只显示 3 天；webhook 证书邮件登记 SLA 最长 5 个工作日。Pix QR/Transfers 的 usage plan 标价 0.00，但这不等于 Pix 交易免费。[First steps](https://developers.bradesco.com.br/documents/8a2e82cd96a2f2fe0196cb3013f65539) [QR plans](https://developers.bradesco.com.br/productDetails/8a2e88539549335b01954e36ab14699b/version/87757755b0f34076add6c7b9e72f9399/plans) [Transfers plans](https://developers.bradesco.com.br/productDetails/8a2e97a5954934d101954e3b25bb36c2/version/19500611fe26477ea91db073bfafe499/plans)

---

## 1. 身份：账户持有人实际面对的法人、ISPB 与客群

| 品牌 | 账户/产品对应的法人 | ISPB | CNPJ（官方页面） | 客群 | 依据 |
|---|---|---|---|---|---|
| **Bradesco** | Banco Bradesco S.A. | `60746948` | `60.746.948/0001-12` | PF + PJ | `server/data/participants.json`；Bradesco Developers 页脚 |
| **Next** | Banco Bradesco S.A.（next 是 Bradesco 的品牌/应用，不是独立 ISPB 的银行） | `60746948`（与 Bradesco 相同；Next 无独立 ISPB 记录） | `60.746.948/0001-12` | 以 PF 为主 | Google Play 的开发者与版权声明；官方 Open Finance 目录把 `Next` 单列品牌 |
| **Digio** | Banco Digio（Bradesco 集团成员，独立法人/独立 ISPB） | `27098060` | `27.098.060/0001-45` | 以 PF 为主 | `server/data/participants.json`；Digio 官网页脚；Digio 官方博客 |

**细节与边界**

- **Bradesco**：`server/data/participants.json` 的记录是 `BCO BRADESCO S.A.` / `Bradesco`，ISPB `60746948`。Bradesco Developers 每个页面页脚写 `Banco Bradesco SA CNPJ: 60.746.948.0001-12`，与 ISPB 前 8 位一致。[participants.json](/home/vgpnk/Projects/pixhist/drex/server/data/participants.json) [产品页页脚](https://developers.bradesco.com.br/productDetails/8a2e88539549335b01954e36ab14699b/version/87757755b0f34076add6c7b9e72f9399)
- **Next**：Google Play 的开发者是 `Banco Bradesco SA`，应用说明末尾明确写 “A marca next e o aplicativo next são propriedade do Banco Bradesco S.A., banco múltiplo, inscrito no CNPJ sob nº 60.746.948.0001-12”。`participants.json` 中没有名为 NEXT 的独立 ISPB。因此 **Next 账户的 Pix 参与方是 Banco Bradesco S.A.，ISPB 为 `60746948`**；这是从法人归属推导的结论，不是 Next 文档逐字写出的 ISPB。[Google Play next](https://play.google.com/store/apps/details?id=br.com.bradesco.next&hl=pt_BR)
- **Digio**：`participants.json` 的记录是 `BANCO DIGIO` / `Digio`，ISPB `27098060`；Digio 官网页脚写 CNPJ `27.098.060/0001-45`。Digio 官方博客说 “O Digio faz parte do conglomerado financeiro do Banco Bradesco… o Bradesco comprou os 49,99% restantes… passando a deter 100% do capital”。但 Digio 有**自己的 ISPB**，不能把它的交易并到 Bradesco 的 `60746948`。[participants.json](/home/vgpnk/Projects/pixhist/drex/server/data/participants.json) [Digio 页脚](https://www.digio.com.br/digioconta) [Digio 官方博客](https://www.digio.com.br/blog/meu-digio/banco-digio-do-bradesco/)
- **客群**：Bradesco 同时有 PF 与 PJ（官方 Open Finance 目录分别列 `Bradesco Pessoa Física`、`Bradesco Pessoa Jurídica`、`Bradesco Empresas e Negócios`）。Next 的官方应用说明是个人数字账户（含 nextJoy 未成年人账户），没有找到官方 PJ 账户页；Pluggy 的覆盖表却把 Next 标为 `Personal, Business`，这是冲突点，见 Unverified。Digio 的 `Digioconta` 页面是个人账户叙事，没有 PJ 账户页；Klavi/Belvo/Pluggy 都把 Digio 标为个人/retail。[Open Finance 目录](https://openfinancebrasil.org.br/quem-participa/) [Next Google Play](https://play.google.com/store/apps/details?id=br.com.bradesco.next&hl=pt_BR) [Digioconta](https://www.digio.com.br/digioconta)
- **E2E 前缀**：E2E 的 8 位 ISPB 是**付款方 PSP**，不是收据开出银行。Next 作为付款方时前缀应为 `E60746948…`；Digio 作为付款方时前缀应为 `E27098060…`；不能反过来用前缀判断收据属于哪家银行。[BCB E2E 结构 + 仓库收据研究](/home/vgpnk/Projects/pixhist/drex/docs/research/receipt-layouts.md)

---

## 2. Banco Central API Pix（接收侧）

### 2.1 是否提供、对谁

**提供，且只面向公司账户（PJ）。**

- 当前产品页：`Pix - QR Code generation`，产品版本 **1.2.3**（Product History 2026-04-20），文档手册版本 **1.1.1**（2026-05-14）。[产品页](https://developers.bradesco.com.br/productDetails/8a2e88539549335b01954e36ab14699b/version/87757755b0f34076add6c7b9e72f9399) [手册 1.1.1](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/API_PIX_GERA%C3%87%C3%83O_DE_QR_CODE_INGLES_V1.1.1.pdf)
- 手册的 Prerequisites 逐字写：`1. Be a corporate account holder (legal entity); 2. Have a Pix agreement formally established with the bank; 3. Have valid credentials…`。没有 PF 产品，也没有 “individual account holder” 的表述。[手册 1.1.1](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/API_PIX_GERA%C3%87%C3%83O_DE_QR_CODE_INGLES_V1.1.1.pdf)
- **MEI**：MEI 有 CNPJ，但手册只写 “corporate account holder (legal entity)”，没有点名 MEI；不要把它写成已支持或已排除。见 Unverified。

### 2.2 客户如何拿到凭证（门户、合同、步骤）

Bradesco 的官方 First steps 给出了完整自助/审批流程（2026-12-07 读取）：

1. 在 `developers.bradesco.com.br` 注册管理员（姓名、邮箱、密码、组织名），接受 Terms。
2. 收到激活邮件，点击激活；然后用**组织的 CNPJ + 电话**激活组织。激活邮件最长 24 小时。
3. 在 Products 里选产品，点 Subscribe，选 Sandbox 或 Production、团队和名称，提交订阅。
4. 订阅后 Register Application，选择该订阅和资源，创建应用。
5. Request Credential：填 `CNPJ`、公司名，附证书；Sandbox 用自签证书，Production 用受信任 CA 签发的 A1 公钥证书（First steps 写“minimum validity of 2 months”）。凭证约 10 分钟启用；Client Secret 只显示 3 天。
6. Production 订阅不是自动通过：First steps 明确 “the production environment subscription is sent for validation by the API Manager, which takes about 2 business days”；Sandbox 自动通过。
7. 还要有正式的 Pix 合同（手册 Prerequisites 第 2 条）。

来源：[First steps](https://developers.bradesco.com.br/documents/8a2e82cd96a2f2fe0196cb3013f65539) [手册 1.1.1](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/API_PIX_GERA%C3%87%C3%83O_DE_QR_CODE_INGLES_V1.1.1.pdf)

### 2.3 OAuth、scopes 与证书

**OAuth 2.0 `client_credentials` + mTLS。**

- 当前 Token 手册 2.0.0（2026-07-06）：
  - Production token：`POST https://qrpix.bradesco.com.br/auth/server/oauth/token`
  - Sandbox token：`POST https://openapisandbox.prebanco.com.br/auth/server/oauth/token`
  - Header `Content-Type: application/x-www-form-urlencoded`
  - Body：`grant_type=client_credentials`、`client_id`、`client_secret`、`scope`（示例为空）
  - 返回 Bearer Token，有效期 **1 小时**；不要为每个请求新建 token，否则可能触发安全限制。
  - 证书：Production 用受信任 CA 签发的 A1，有效期 **最少 4 个月、最多 3 年**，CN 必须包含公司名和 CNPJ；Sandbox 用 A1 自签，同样 4 个月–3 年。公钥证书 `.crt`/`.pem` + 私钥 `.key` 配到 mTLS。
  - 401 常见错误 `SSL with client authentication is required`、`The given client credentials were not valid`。
- **Scope**：当前 Token 手册把 `scope` 留空，没有发布 scope 目录。2020 旧手册只说 `scope` 可选，示例里出现 `webhook.write` / `webhook.read`；不能把旧 scope 当作当前合同。[Token 手册 2.0.0](https://developers.bradesco.com.br/productDetails/8a2e88539549335b01954e36ab14699b/version/87757755b0f34076add6c7b9e72f9399/docs/viewer/924ed78b1a89498f8e66dff36eb05462/0/8a2e89119542f6250195439e6dbf2301) [旧手册 2.0.0（2020）](https://assets.bradesco/content/dam/portal-bradesco/pix/assets/docs/api_pix_200.pdf)
- **冲突**：First steps 说 Production 证书 “minimum validity of 2 months”；Token 手册 2.0.0 说 4 个月–3 年。以更具体的 Token 手册为准，但把 2 个月作为旧要求记录。[First steps](https://developers.bradesco.com.br/documents/8a2e82cd96a2f2fe0196cb3013f65539) [Token 手册](https://developers.bradesco.com.br/productDetails/8a2e88539549335b01954e36ab14699b/version/87757755b0f34076add6c7b9e72f9399/docs/viewer/924ed78b1a89498f8e66dff36eb05462/0/8a2e89119542f6250195439e6dbf2301)
- **Token URL 冲突**：OAS3 目录把 token 资源的 base URL 标成 `https://qrpix.bradesco.com.br:443/v2/oauth/token` 和 sandbox `/v2/oauth/token`，而 Token 手册 2.0.0 写 `/auth/server/oauth/token`。先用 Token 手册的地址；若 404/401，再试 OAS3 的 `/v2/oauth/token`。[OAS3 资源目录](https://developers.bradesco.com.br/api/v1/products/8a2e88539549335b01954e36ab14699b/versions/87757755b0f34076add6c7b9e72f9399/assetresources?limit=100) [Token 手册](https://developers.bradesco.com.br/productDetails/8a2e88539549335b01954e36ab14699b/version/87757755b0f34076add6c7b9e72f9399/docs/viewer/924ed78b1a89498f8e66dff36eb05462/0/8a2e89119542f6250195439e6dbf2301)

### 2.4 Webhook 注册与回调认证

**注册：按 Pix key 配置，一个 key 一个 webhook URL。**

| 操作 | Sandbox | Production |
|---|---|---|
| 注册/更新 | `PUT https://openapisandbox.prebanco.com.br/v2/webhook/{chave_pix}` | `PUT https://qrpix.bradesco.com.br/v2/webhook/{chave_pix}` |
| 查询 | `GET …/v2/webhook/{chave_pix}` | `GET https://qrpix.bradesco.com.br/v2/webhook/{chave_pix}` |
| 删除 | `DELETE …/v2/webhook/{chave_pix}` | `DELETE https://qrpix.bradesco.com.br/v2/webhook/{chave_pix}` |

请求体：`{"webhookUrl":"https://pix.parceiro.com/bradesco/webhook/"}`；`webhookUrl` 必须是有效 HTTPS URL；`chave_pix` 必须是 DICT 中属于收款用户的 key，最长 77 字符。[手册 1.1.1](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/API_PIX_GERA%C3%87%C3%83O_DE_QR_CODE_INGLES_V1.1.1.pdf) [Webhook 概览](https://developers.bradesco.com.br/productDetails/8a2e88539549335b01954e36ab14699b/version/87757755b0f34076add6c7b9e72f9399/docs/viewer/cb231e789a8b4a8fa6ffc4aa850d7eb4/0/8a2e837798c43b4a0198c8c8b7490d79)

**回调认证：mTLS + 受信任 CA 的 EV/OV SSL 证书；没有文档化的 IP allowlist、header token 或 HMAC。**

- 回调证书要求（Webhook 概览）：由市场广泛认可的 CA 签发（文档**没有点名具体 CA**，也没有限定 ICP-Brasil）；CN 必须包含 webhook 环境的 **URL**；有效期 **至少 4 个月、最多 3 年**；必须是 **SSL EV 或 OV**，**DV 不接受**。
- 生产启用步骤：(1) 把公钥 SSL 证书（zip）发到 `governancaapis@bradesco.com.br` 登记；(2) 在己方应用里把 **Bradesco 的证书及证书链配置为 trusted**。两步完成后才开始收到通知。
- Bradesco 在 First steps 的 “Certificates” 页给出需要信任的证书与到期日：Pix API HML `qrpix-h.bradesco.com.br` 到期 **2027-01-16**；Pix API PRD `qrpix.bradesco.com.br` 到期 **2027-01-16**；Webhook Pix HML `bspi.webhook.prebanco.com.br` 到期 **2027-01-16**；Webhook Pix PRD `qrpix.webhook.bradesco.com.br` 到期 **2027-01-16**。这些是 **Bradesco 侧证书**，供客户导入信任；不是客户用来换凭证的证书。
- 手册 1.1.1 另写：“To enable Pix Webhook usage, it is mandatory to send a public SSL certificate to the email…”；证书 FAQ 写 webhook 证书 “minimum validity of one year”，与 Webhook 概览的 “4 months–3 years” 冲突。登记 SLA 写 **up to 5 business days**。
- 通信要求 **TLS 1.2 或更高**；回调必须能接受 `POST`。
- **没有找到** IP allowlist、`X-...` token、HMAC 签名或重试策略的文档。见 Unverified。

来源：[Webhook 概览](https://developers.bradesco.com.br/productDetails/8a2e88539549335b01954e36ab14699b/version/87757755b0f34076add6c7b9e72f9399/docs/viewer/cb231e789a8b4a8fa6ffc4aa850d7eb4/0/8a2e837798c43b4a0198c8c8b7490d79) [手册 1.1.1](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/API_PIX_GERA%C3%87%C3%83O_DE_QR_CODE_INGLES_V1.1.1.pdf) [First steps / Certificates](https://developers.bradesco.com.br/documents/8a2e82cd96a2f2fe0196cb3013f65539)

### 2.5 回调体：2020 与当前（本 lane 的核心问题）

**当前唯一的 JSON 示例（Webhook 概览）是：**

```json
{
  "pix": [
    {
      "endToEndId": "EXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX",
      "txid": "XXXXXXXXXXad486bb4052867b70d2fc0",
      "valor": "20.00",
      "componentesValor": { "original": { "valor": "20.00" } },
      "horario": "2023-09-13T11:27:37.293Z",
      "pagador": { "cpf": "000XXXXXX00", "nome": "João José" }
    }
  ]
}
```

来源：[Webhook 概览](https://developers.bradesco.com.br/productDetails/8a2e88539549335b01954e36ab14699b/version/87757755b0f34076add6c7b9e72f9399/docs/viewer/cb231e789a8b4a8fa6ffc4aa850d7eb4/0/8a2e837798c43b4a0198c8c8b7490d79)

> 方法说明：Bradesco 的 webhook OAS3 资源只定义管理端点（`/*` 列表、`/{chave}` 的 PUT/GET/DELETE），**不包含回调 payload schema**；回调字段只能以 1.1.1 手册和 Webhook 概览为准。[Webhook OAS3](https://developers.bradesco.com.br/api/v1/products/8a2e88539549335b01954e36ab14699b/versions/87757755b0f34076add6c7b9e72f9399/assetresources/a5207828a7cb4dd18a53cecc0e79605f/data)

**2020 手册 vs 当前：**

- 2020 手册（`api_pix_200.pdf`）的说明表格有一处写 **`e2edId`**，但它的示例和 `GET /pix` 响应用的是 **`endToEndId`**。这是表格拼写错误，不是银行真的发 `e2edId`。[旧手册 2.0.0（2020）](https://assets.bradesco/content/dam/portal-bradesco/pix/assets/docs/api_pix_200.pdf)
- 当前 1.1.1 手册的字段表、单笔 `GET /v2/pix/{e2eid}` 示例、列表 `GET /v2/pix` 示例都用 **`endToEndId`**。**当前手册不再出现 `e2edId`。**
- 当前 Webhook 概览的字段表却写 **`pix.endToendId`**（`Toend` 的 `t` 小写），示例写 `endToEndId`。这是当前文档的新拼写错误；解析器应同时接受 `endToEndId`、`endToendId`，并把旧 `e2edId` 仅作为兼容。
- 付款人字段同样冲突：当前示例是嵌套 `pagador: {cpf|cnpj, nome}`；当前概览表格写成 `pix.nome.pagador`、`pix.cpf.pagador`、`pix.cnpj.pagador`（并标 “Yes” 必填）。1.1.1 手册的 webhook 输出表也列了同样的点号字段（`nome` Required；`cpf`/`cnpj` Required* 二选一），但同手册的 webhook 示例用嵌套 `pagador`；它的 `GET /pix` 示例也用嵌套 `pagador`。**线上形状以嵌套对象示例为准；如果银行按表格扁平化，解析器也要能接。**
- `componentesValor` 不是 Bradesco 私货：BCB 2.x 的 `Pix` schema 本来就有它（用于 Pix Saque/Troco、到期收款等）；但相对于本任务给出的“标准回调体”，它是额外字段。Bradesco 的普通 Pix 示例也带了 `componentesValor.original.valor`。[BCB OpenAPI `Pix` schema](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml)
- `txid`：Bradesco webhook 表标 **Required**；这也符合它“只通知关联到 txid 的 Pix”的限制。BCB schema 里 `txid` 不是 required。
- `infoPagador`：当前 Webhook 概览表标 **Yes（必填）**；1.1.1 手册和 BCB 都标 optional。保守做法：按“可能出现、可能缺失”解析。
- `devolucoes`：1.1.1 手册的 webhook 输出表保留 `devolucoes[]`（`id`、`rtrId`、`valor`、`horario.solicitacao`、`horario.liquidacao`、`status`、`motivo`）；当前 Webhook 概览的表格没有列它。退款可能出现在回调里，也可能只在 `GET /pix` 里。
- `chave`：当前 webhook 示例没有 `chave`；1.1.1 的 `GET /pix` 列表示例有 `chave`。不要要求 webhook 一定带 key。
- **是否重命名字段？** 当前示例没有重命名；只是文档表格有 `endToendId` 拼写错误。**是否有不同 envelope？** 没有；仍是 `{"pix":[...]}`。**是否有不同 path suffix？** 见下。

**回调路径后缀（重要）**

- 2020 手册明确写：`POST {$request.body#/webhookUrl}/pix`，即注册的 `webhookUrl` 后面追加 `/pix`。[旧手册（2020）](https://assets.bradesco/content/dam/portal-bradesco/pix/assets/docs/api_pix_200.pdf)
- 当前 1.1.1 手册只写 “the application must provide an endpoint configured to accept the POST method”；示例 URL 是 `https://pix.parceiro.com/bradesco/webhook/`，**没有写会追加 `/pix`**。当前 Webhook 概览也只说向客户应用 POST，没有路径后缀说明。
- 这意味着当前文档**没有确认**标准 `/pix` 后缀是否仍在使用。实现时注册一个能同时接受 `.../webhook/` 和 `.../webhook/pix` 的端点，或先抓一次真实回调确认；不要只按旧手册假设。[1.1.1 手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/API_PIX_GERA%C3%87%C3%83O_DE_QR_CODE_INGLES_V1.1.1.pdf) [Webhook 概览](https://developers.bradesco.com.br/productDetails/8a2e88539549335b01954e36ab14699b/version/87757755b0f34076add6c7b9e72f9399/docs/viewer/cb231e789a8b4a8fa6ffc4aa850d7eb4/0/8a2e837798c43b4a0198c8c8b7490d79)

**重试**

- 当前手册和 Webhook 概览都没有写失败重试次数、退避、超时或幂等键。只能按“Bradesco 可能重复投递”设计：用 `endToEndId` 去重，回调处理必须幂等。见 Unverified。

### 2.6 接收侧列表 `GET /pix`：窗口与保留期

**有列表端点。**

- Production：`GET https://qrpix.bradesco.com.br/v2/pix?inicio=<RFC3339>&fim=<RFC3339>`
- Sandbox：`GET https://openapisandbox.prebanco.com.br/v2/pix?inicio=...&fim=...`
- Query 参数：`inicio`（必填，创建时间 ≥）、`fim`（必填）、`txid`、`txIdPresente`、`devolucaoPresente`、`cpf`、`cnpj`、`paginacao.paginaAtual`（默认 0）、`paginacao.itensPorPagina`（默认 100）。返回 `{"parametros": {...}, "pix": [...]}`。
- 单笔：`GET /v2/pix/{e2eid}`；退款：`PUT /v2/pix/{e2eid}/devolucao/{id}`；退款查询：`GET /v2/pix/{e2eid}/devolucao/{id}`。
- 响应字段（1.1.1 手册示例）：`endToEndId`、`txid`、`valor`、`chave`、`horario`、`infoPagador`、`pagador{nome,cpf|cnpj}`、`devolucoes[]`（含 `natureza`）。OAS3 的 `DadosPix` schema 只声明 `endToEndId`、`txid`、`valor`、`horario`、`infoPagador`、`devolucoes`，**没有 `pagador`/`chave`**；手册示例有。解析器要接受额外字段。
- 另一个文档不一致：OAS3 `ListarPixResponse.parametros` 声明为数组，而 1.1.1 手册示例的 `parametros` 是对象；解析器应同时容忍两种形状。
- **最大窗口**：Bradesco 文档没有写。1.1.1 列表示例用 `2024-10-02T00:00` 到 `2024-10-03T10:06`（约 34 小时）；OAS3 示例用 `2021-06-18T00:00` 到 `2021-06-19T00:00`（1 天）。BCB 的 `ParametrosConsultaPix` 也没有最大窗口。**不要假设 24 小时上限；先用 24 小时窗口，实测后再放大。**
- **保留期**：Bradesco 文档没有写历史可查多久。**unknown**；不能从“10 年流水 API”推定 `GET /pix` 也保留 10 年。

来源：[1.1.1 手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/API_PIX_GERA%C3%87%C3%83O_DE_QR_CODE_INGLES_V1.1.1.pdf) [OAS3 `/pix`](https://developers.bradesco.com.br/api/v1/products/8a2e88539549335b01954e36ab14699b/versions/87757755b0f34076add6c7b9e72f9399/assetresources/ce96f81120da46b4813e1c951334e520/data) [BCB OpenAPI](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml)

### 2.7 与 BCB 标准回调体的偏差清单

以任务给出的标准体 `{"pix":[{endToEndId, valor, horario, txid?, chave?, infoPagador?, devolucoes?}]}` 为基准：

| 差异 | Bradesco 当前行为 | 证据 |
|---|---|---|
| 多出 `pagador` 对象 | 示例有嵌套 `pagador{cpf|cnpj,nome}`；BCB `Pix` schema 没有该字段 | Webhook 概览；BCB OpenAPI |
| 多出 `componentesValor` | 示例有；BCB 2.x 标准也有（不是 Bradesco 独有），但任务的标准体没有 | Webhook 概览；BCB OpenAPI |
| `txid` 必填 | Bradesco 表标 Required；BCB optional | Webhook 概览；BCB OpenAPI |
| `infoPagador` 必填（表格） | Webhook 概览标 Yes；1.1.1 与 BCB 标 optional | Webhook 概览；1.1.1 |
| 字段名拼写 | 示例 `endToEndId`；概览表 `endToendId`；2020 表 `e2edId` | Webhook 概览；1.1.1；旧手册 |
| 付款人表示法 | 示例嵌套对象；1.1.1 与概览表都写点号路径 `pix.nome.pagador` 等 | Webhook 概览；1.1.1 |
| `chave` | webhook 示例没有；`GET /pix` 示例有 | Webhook 概览；1.1.1 |
| `devolucoes` | 1.1.1 有；概览表没列 | 1.1.1；Webhook 概览 |
| 路径后缀 | 2020 手册 `{webhookUrl}/pix`；当前文档只写 POST 到注册 URL | 旧手册；1.1.1；Webhook 概览 |

**结论**：当前 API 的**线上示例**是 `endToEndId` + 嵌套 `pagador`；`e2edId` 只存在于 2020 文档表格。不要把 `e2edId` 当主字段，但解析器兼容它没有坏处。

### 2.8 沙箱

- 有 Sandbox：`https://openapisandbox.prebanco.com.br`；产品页同时有 `Sandbox - Pix QR Code Generation` usage plan。[产品页](https://developers.bradesco.com.br/productDetails/8a2e88539549335b01954e36ab14699b/version/87757755b0f34076add6c7b9e72f9399) [Plans](https://developers.bradesco.com.br/productDetails/8a2e88539549335b01954e36ab14699b/version/87757755b0f34076add6c7b9e72f9399/plans)
- Sandbox 的 webhook 注册测试使用固定测试数据，**不产生真实通知事件**，只验证 API 合同。也就是说，不能只靠 Sandbox 验证 webhook 端到端；需要自造 POST 或上 Production。[1.1.1 手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/API_PIX_GERA%C3%87%C3%83O_DE_QR_CODE_INGLES_V1.1.1.pdf)
- Sandbox 证书可自签；Production 必须 A1/CA。[First steps](https://developers.bradesco.com.br/documents/8a2e82cd96a2f2fe0196cb3013f65539)

---

## 3. 账户持有人发出的 Pix（发送侧）

### 3.1 有没有 API、谁可以用

**有，产品名 `Pix - transfers`，产品版本 2.3.2，手册 `PIX Transfers API Manual` 1.0.3（2026-07-08）。只对公司账户（corporate account holder）开放。**

- Prerequisites：`Be a corporate account holder; Have a formal Pix contract with the bank; Have valid credentials…`；webhook 功能另需 mTLS 证书。
- 没有 PF 产品；MEI 未点名。

来源：[产品页](https://developers.bradesco.com.br/productDetails/8a2e97a5954934d101954e3b25bb36c2/version/19500611fe26477ea91db073bfafe499) [手册 1.0.3](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_Pix_transfer%C3%AAncias_PORTA_V1.0.3_INGLES.pdf)

### 3.2 发起与字段

**发起：**

`POST https://qrpix.bradesco.com.br/v1/spi/solicitar-transferencia`（Production）  
`POST https://openapisandbox.prebanco.com.br/v1/spi/solicitar-transferencia`（Sandbox）

请求里公司自己生成 `idtransacao`（1–35 字符，唯一、不可复用），并给 `pagador`、`recebedor`、`valor`、`descricao` 等。`recebedor` 支持 Pix key（`EMAIL`、`TELEFONE`、`CPF-CNPJ`、`EVP`）或 `AGENCIACONTA`（`banco`、`agencia`、`conta`、`ispb`）加 `nomeFavorecido`。`valor` 用点号小数，不能有千分位。[OAS3 发起](https://developers.bradesco.com.br/api/v1/products/8a2e97a5954934d101954e3b25bb36c2/versions/19500611fe26477ea91db073bfafe499/assetresources/1abfbffe929d462cb8d22d0bf6dbcc52/data) [手册 1.0.3](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_Pix_transfer%C3%AAncias_PORTA_V1.0.3_INGLES.pdf)

**响应/查询字段（OAS3 `TransferenciaResponse`）：**

`e2e`（32 字符，含 `E…`）、`idTransacao`（注意响应里是大写 `T`，请求里是 `idtransacao` 小写 `t`）、`pagador{agencia,conta,cpfCnpj,tipoConta}`、`recebedor{...}`、`valor`、`dataCriacao`、`dataEfetivacao`（仅 `CONCLUIDO`）、`status`（`CONCLUIDO` / `EM_PROCESSAMENTO` / `REJEITADO`）、`descricao`、`motivo`、`codigoMotivo`（仅拒绝）。[OAS3 查询](https://developers.bradesco.com.br/api/v1/products/8a2e97a5954934d101954e3b25bb36c2/versions/19500611fe26477ea91db073bfafe499/assetresources/6f56a27254434aa09bf3c158241869c3/data)

### 3.3 查询与历史：只能按已知 id/e2e 查

- `GET https://qrpix.bradesco.com.br/v1/spi/consulta/transferencia/{id-transacao}`（只按 id）
- `GET https://qrpix.bradesco.com.br/v1/spi/consulta/transferencia/{id-transacao}/{e2e}`（id + e2e）
- OAS3 1.0.10（Production query resource）只有这两个 GET，没有按日期/账户列举的路径。[OAS3 查询](https://developers.bradesco.com.br/api/v1/products/8a2e97a5954934d101954e3b25bb36c2/versions/19500611fe26477ea91db073bfafe499/assetresources/6f56a27254434aa09bf3c158241869c3/data)
- 手册 1.0.3 的端点表写 **POST**，但同手册 FAQ 写 “Query: GET”，OAS3 写 **GET**。以 OAS3 的 GET 为准；如果生产返回 405，再按手册表格试 POST。
- 手册用例里有一句 “Received transactions list query”，错误表里也有一条 “Query period longer than 31 days … maximum period of 31 days”，但**没有给出 list 端点的 path、参数或响应**；OAS3 里有一个未被任何 path 引用的 `ListaDeTransferencia` schema。结论：**当前公开合同没有可用的“列出账户全部已发 Pix”端点；只能查已知 id/e2e。** 31 天日期查询可能是遗留/未发布能力，不能当产品能力用。
- 因此：**不能回填历史已发 Pix**；只能记录通过本 API 发起的 `idtransacao`/`e2e`，再查状态。账户里通过 App/网银手工发的 Pix，不在这套 API 的枚举范围内。

来源：[手册 1.0.3](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_Pix_transfer%C3%AAncias_PORTA_V1.0.3_INGLES.pdf) [OAS3 查询](https://developers.bradesco.com.br/api/v1/products/8a2e97a5954934d101954e3b25bb36c2/versions/19500611fe26477ea91db073bfafe499/assetresources/6f56a27254434aa09bf3c158241869c3/data)

### 3.4 发送侧 webhook

- 手册只在 Prerequisites 里写 “For functionalities involving webhook, have a digital certificate configured for mTLS”，**没有给出已发 Pix 的 webhook URL、订阅方式、payload 或触发条件**。
- 产品页/Resources 里的资源是 `Transferir`、`Consultar`、`Token`，没有 `Webhook` 资源。[Resources](https://developers.bradesco.com.br/productDetails/8a2e97a5954934d101954e3b25bb36c2/version/19500611fe26477ea91db073bfafe499/resources)
- 结论：**没有文档化的“已发 Pix 状态 webhook”**；不要假设它存在。见 Unverified。

---

## 4. 流水（Extrato）API

**有，产品名 `Balance and Statement API`，手册 2.2.2（2026-09-15），只对 PJ。**

- Prerequisites 逐字：`Be a corporate account holder (legal entity – PJ)`；Target audience：`companies (legal entities – PJ)`。
- 每次流水查询最多 **5,000 条交易**；历史最多 **10 年**，建议按 1 年分段；支持 D-1、D0、未来、D-2 起的历史。
- 余额：`GET https://openapi.bradesco.com.br/v1/fornecimento-saldos-contas/saldos`
- 流水：`GET https://openapi.bradesco.com.br/v1/fornecimento-extratos-contas/extratos`
- 参数：`agencia`、`conta`、`dataInicio`、`dataFim`（`DDMMYYYY`）、`tipo`（`cc`/`cp`）、`tipoOperacao`（1 = 当日余额，仅 CC；2 = CC + Invest Fácil 统一余额）。

**响应外层**：`extratoUltimosLancamentos`，其中 `listaLancamentos` 下按 `"Saldo Anterior"`、`"Ultimos Lancamentos"`、`"Lancamentos Dia"` 等数组给出分段的流水；示例还带 `statusContaCorrente`、`statusContaPoupanca`、`identificadorTipoConta`、`dataUltimaAtualizacao` 等账户状态字段。

**流水行字段（`extratoUltimosLancamentos` / `listaLancamentos`）：**

`dataLancamento`、`numeroDocumento`、`valorLancamento`、`sinalLancamento`（`+`/`-`）、`segundaLinhalLancamento`（32 字符自由文本）、`valorSaldoAposLancamento`、`tipoLancamento`、`codigoLancamento`、`descritivoLancamentoAbreviado`、`descritivoLancamentoCompleto`、`identificacaoSubCodigo`、`sinalSaldo` 等。

**关键结论：**

- **没有 `endToEndId`**；字段字典里没有 E2E。
- **没有结构化的对手方姓名、CPF/CNPJ、银行/ISPB**；对手方最多出现在 `segundaLinhalLancamento` 的自由文本里，例如 `"REM: EMPRESA PAGADOR      22/01"`、`"REM: TESTE CHAVES      22/01"`。它不是可靠的身份字段。
- 因此流水 API **不能作为 Pix E2E 主来源**，只能做金额/日期/描述对账。
- 认证：该 PDF 没有认证章节；Bradesco 平台统一 OAuth2 + mTLS，但“流水 API 具体使用哪套 token/证书”未在该手册逐字确认。

来源：[流水手册 2.2.2](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_API_Saldos_Extratos_Portal_Ingles_V2.2.2.pdf)

---

## 5. 收据（Comprovante）

### 5.1 版式与 E2E 标签

仓库 `docs/research/receipt-layouts.md` §2.3 已有 Bradesco 4 种版式；这里只验证并补充，不复制原文。本次用 `pdftotext -layout` 重新实测两个公开样本，确认文本层存在：

| 样本 | 生产者 | `pdftotext` 字符数 | E2E 标签 | 值示例 |
|---|---|---|---|---|
| App 2026 | openhtmltopdf | 1,059 | `Número de controle:` | `E60746948202601271442xxxxxxxxxxx` |
| BRADESCO CELULAR 2023 | iText 2.0.8 | 1,061 | `Número de Controle:` | `E60746948202304171912xxxxxxxxxxx` |

来源：2026 样本: third-party upload (URL withheld) 2023 样本: third-party upload (URL withheld)

**必须记住的陷阱：**

- App 版同一页有 `Identificador: 00`，那是 **TxId**，不是 E2E；不要取。
- `Confirmação de Operação`（旧企业版）有 `Identificação:` 和 `N° de controle: 000.000.000.000.000.000`；这个 21 位数字**不是 E2E**。该版式的 `Identificação:` 也不是 E2E。
- 只有 `Número de Controle:` / `Número de controle:` 在 App/BRADESCO CELULAR 版式里等于 E2E。
- Bradesco 的 E2E 在文本层里是单行，不会像 PicPay 那样拆行；但仍然建议用 `^[ED][0-9]{8}[0-9]{12}[A-Za-z0-9]{11}$` 校验。
- 收据上的 `Instituição:` 可能是付款方/收款方银行，不能用来判断这张收据是哪家银行开的；E2E 前缀同理是付款方 PSP。

来源：[仓库收据研究](/home/vgpnk/Projects/pixhist/drex/docs/research/receipt-layouts.md)（§2.3.1–§2.3.4） [BCB 最低用户体验要求（ID/transação = EndToEndID）](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadeUsuario.pdf)

### 5.2 分享形式、邮件、2ª via

- **分享形式**：确认 **PDF + 文本层**。App/BRADESCO CELULAR 生成的是可 `pdftotext` 提取的 PDF；本次实测 2026 App 样本 1,059 字符、2023 样本 1,061 字符（仓库旧记录对 2023 样本写“约 900”，以本次实测为准）。**图片/纯文本分享未确认**；不要假设 App 的分享菜单同时给 PDF、PNG、TXT。
- **邮件收据**：没有找到 Bradesco 官方页面说明“Pix 收据自动发到邮箱”。Bradesco 的 Pix 页面只说 WhatsApp/BIA 场景“receba o comprovante na hora”，没有说 e-mail。**unknown**。[Bradesco Pix 页面](https://pages.bradesco/pix)
- **企业网银 2ª via**：Bradesco Net Empresa 的“Comprovantes (2ª via)”模拟器提供 **3 天 / 7 天 / 30 天** 三档 Pix 收据查询；页面写“O período de consulta de comprovantes pode variar de acordo com o serviço solicitado. Caso deseje comprovantes de um período superior ao disponibilizado na internet, entre em contato com sua agência.” 这证明企业网银至少有 30 天在线 2ª via，超过 30 天要找 agency；不代表 App 的自动邮件。[Net Empresa 2ª via](https://www.institucional.bradesco.com.br/simulador_bradesco_net_empresa/conteudo/perfil_corporate/comprovante_2_via/2via-pix_30dias.asp)
- **公开样本**：有，且是真实 PDF：2026 App 样本在 Quixelô 市政厅域名；2023 样本在 AWS 商家 CDN。它们不是 Bradesco 帮助中心“官方样例”，但可作为布局证据。2026 样本: third-party upload (URL withheld) 2023 样本: third-party upload (URL withheld)

### 5.3 Next / Digio 的收据差异

- **Next**：Next 是 Bradesco 的品牌/账户，但 App 是独立的；没有找到公开的 Next Pix 收据 PDF 样本，也没有找到 Next 帮助中心对 E2E 标签的说明。**不能直接把 Bradesco 的 `Número de controle` 规则套到 Next**；需要真实样本验证。见 Unverified。
- **Digio**：Digio 是独立法人/独立 App；没有找到公开的 Digio Pix 收据 PDF 样本或 E2E 标签说明。**unknown**。见 Unverified。
- 如果后续拿到样本：优先找 `ID da transação`、`Número de controle`、`Identificador` 三个候选，并用 E2E 正则 + ISPB 前缀（Next 付款应为 `E60746948…`，Digio 付款应为 `E27098060…`）交叉验证；不要只凭标签。

---

## 6. Open Finance

### 6.1 Bradesco 是不是账户数据的发送方（data transmitter）

**是。**

- Bradesco 的个人 Open Finance 页面明确说客户可以“compartilhar suas informações entre instituições financeiras”，并列出 Saldos、extratos、limites、cartões、empréstimos、investimentos 等共享数据；也支持客户把其他机构的数据“trazer”到 Bradesco。页面还写共享期限可选“ indeterminate”或“até 12 meses”。[Bradesco Open Finance PF](https://banco.bradesco/open-finance/)
- Bradesco 的企业 Open Finance 页面写 Net Empresa 的 “Trazer Dados” 流程，说明 PJ 也参与。[Bradesco Open Finance PJ](https://banco.bradesco/open-finance/para-sua-empresa)
- Open Finance Brasil 官方“Quem Participa”目录列出多个 Bradesco 品牌：`Bradesco Pessoa Física`、`Bradesco Pessoa Jurídica`、`Bradesco Empresas e Negócios`、`Bradesco Cartões PJ`、`Bradesco Financiamentos`；也列出 `Next`、`banco Digio`、`Uber Conta by Digio`。这证明它们是 Open Finance 参与者/品牌，但目录本身不逐项标注“transmitter/receiver”角色；Bradesco 页面的共享描述补足了 transmitter 证据。[Open Finance 官方目录](https://openfinancebrasil.org.br/quem-participa/)
- **E2E 仍然不在 Open Finance Accounts API 的字段字典里**；`transactionId` 是机构交易标识，不保证是 E2E。Bradesco 的 Open Finance 交易也不例外，除非聚合器自己做了 enrichment（未有官方保证）。[Accounts API 字典](https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/dictionary/accountsGetAccountsAccountIdTransactions_v2.5.0.csv) [仓库 Open Finance 研究](/home/vgpnk/Projects/pixhist/drex/docs/research/open-finance-accounts-api.md)

### 6.2 哪些有开发者 API 的聚合器列出 Bradesco / Next / Digio

| 聚合器 | Bradesco | Next | Digio | 证据 |
|---|---|---|---|---|
| **Pluggy** | Personal + Business；Accounts、Transactions、Cards、Investments 均绿 | Personal + Business（其表如此写） | Personal；Accounts/Transactions/Cards/Investments 绿 | [Pluggy 覆盖表](https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage) |
| **Belvo** | `ofbradesco_br_retail` + `ofbradesco_br_business`；Accounts/Transactions/Identity 等；历史 12 个月；非 Beta | `ofnext_br_retail`；历史 12 个月；非 Beta | `ofdigio_br_retail` + `ofuberdigio_br_retail`；Beta；历史 12 个月 | [Belvo 机构表](https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions) |
| **Klavi** | `237 Bradesco Pessoa Física`（NATURAL）+ `2237 Bradesco Pessoa Jurídica`（LEGAL） | `1237 next`（NATURAL） | `335 banco Digio`（NATURAL）+ `1335 Uber Conta by Digio`（NATURAL） | [Klavi 机构表](https://docs.klavi.ai/connect/participant-institutions) |

**未确认**：Celcoin 和 Openi 的公开文档没有给出“支持 Bradesco 数据连接”的明确机构清单；Celcoin 的 “Marcas no Open Finance” 是 Open Finance 目录的品牌列表，不等于 Celcoin 已接入该品牌的数据；Openi 的 `GET /v1/connectors` 需要 API key，无法从公开页面确认。故 JSON 只列 Pluggy/Belvo/Klavi。

**对 DREX 的含义**：

- PF 的 Bradesco/Next/Digio 历史，今天最现实的是 **Open Finance 聚合器 + 收据**，不是银行 API Pix。
- 聚合器能给 `transactionId`、`transactionName`、`partieCnpjCpf`、`codeISPB`/`partieCompeCode`、金额、方向、时间；**不保证 E2E**。能解析出 E2E 就当 bonus，解析不出就留空，不能伪造。
- Bradesco/Next/Digio 是三个独立 Open Finance 品牌/连接器；不要把 Next 的交易并进 Bradesco 的 connector，也不要把 Digio 的 ISPB 写成 Bradesco。

---

## 7. 费用与摩擦（按公开页面）

| 项目 | 公开信息 | 证据 |
|---|---|---|
| Pix QR Code usage plan | Production 与 Sandbox 都显示 `Starting at 0.00` | [QR plans](https://developers.bradesco.com.br/productDetails/8a2e88539549335b01954e36ab14699b/version/87757755b0f34076add6c7b9e72f9399/plans) |
| Pix Transfers usage plan | Production 与 Sandbox 都显示 `Starting at 0.00` | [Transfers plans](https://developers.bradesco.com.br/productDetails/8a2e97a5954934d101954e3b25bb36c2/version/19500611fe26477ea91db073bfafe499/plans) |
| 订阅审批 | Sandbox 自动通过；Production 送 API Manager 审核，约 **2 个工作日** | [First steps](https://developers.bradesco.com.br/documents/8a2e82cd96a2f2fe0196cb3013f65539) |
| 组织激活 | CNPJ + 电话；激活邮件最长 **24 小时** | [First steps](https://developers.bradesco.com.br/documents/8a2e82cd96a2f2fe0196cb3013f65539) |
| 凭证生成 | 约 **10 分钟**；Client Secret 只显示 **3 天**，丢失需重新生成 | [First steps](https://developers.bradesco.com.br/documents/8a2e82cd96a2f2fe0196cb3013f65539) |
| 合同 | 必须有正式 Pix 合同（Pix API / Pix Transfers 手册的 Prerequisites） | [QR 手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/API_PIX_GERA%C3%87%C3%83O_DE_QR_CODE_INGLES_V1.1.1.pdf) [Transfers 手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_Pix_transfer%C3%AAncias_PORTA_V1.0.3_INGLES.pdf) |
| 证书 | Production A1/CA；Sandbox 自签；有效期有 2 个月 / 4 个月–3 年两种文档说法 | [First steps](https://developers.bradesco.com.br/documents/8a2e82cd96a2f2fe0196cb3013f65539) [Token 手册](https://developers.bradesco.com.br/productDetails/8a2e88539549335b01954e36ab14699b/version/87757755b0f34076add6c7b9e72f9399/docs/viewer/924ed78b1a89498f8e66dff36eb05462/0/8a2e89119542f6250195439e6dbf2301) |
| Webhook 证书登记 | 发公钥 SSL 证书到 `governancaapis@bradesco.com.br`；信任 Bradesco 证书链；SLA **最多 5 个工作日** | [Webhook 概览](https://developers.bradesco.com.br/productDetails/8a2e88539549335b01954e36ab14699b/version/87757755b0f34076add6c7b9e72f9399/docs/viewer/cb231e789a8b4a8fa6ffc4aa850d7eb4/0/8a2e837798c43b4a0198c8c8b7490d79) [手册 1.1.1](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/API_PIX_GERA%C3%87%C3%83O_DE_QR_CODE_INGLES_V1.1.1.pdf) |
| Pix 交易费 | API usage plan 0.00 **不等于** Pix 交易免费；Bradesco 的 PF Pix 页面写 “o serviço é gratuito para pessoa física”；PJ 的 API/Pix 交易费没有在 API 产品页公开，需按合同/ Tarifa 表 | [Bradesco Pix PF](https://pages.bradesco/pix) [QR plans](https://developers.bradesco.com.br/productDetails/8a2e88539549335b01954e36ab14699b/version/87757755b0f34076add6c7b9e72f9399/plans) |
| 最低合同/起订量 | 没有公开；不要写“0 元即无合同” | — |
| 生产上线总时长 | 没有一键 SLA；可量化的只有激活 24h、审核约 2 个工作日、凭证约 10 分钟、webhook 证书最长 5 个工作日 | 同上 |

**摩擦总结**：Bradesco 的 API 不是“注册即拿 token”的纯自助；它要求 CNPJ 组织、正式 Pix 合同、Production 人工审核、A1 证书、webhook 证书邮件登记。对个人账户没有可走的路。

---

## 8. DREX 需要做什么

### 8.1 个人账户（PF）的最佳路径

**没有公开的 Bradesco/Next/Digio PF API Pix；不要等银行 API。**

1. **主路径：收据导入**。Bradesco App/BRADESCO CELULAR 的 PDF 有文本层，E2E 在 `Número de Controle:` / `Número de controle:`；Next/Digio 需要真实样本验证标签。收据能提供 E2E、金额、时间、方向、对手方姓名/文档（视版式），是最接近“真实历史”的来源。
2. **补充：Open Finance**。用 Pluggy/Belvo/Klavi 连接 Bradesco PF、Next、Digio，取账户、余额、交易；`transactionId` 不保证 E2E，`transactionName` 可能包含描述；对手方 CPF/CNPJ 在 Pix 交易里通常有（IN BCB 371），但姓名不一定结构化。用 Open Finance 做“发现/补全”，不要当 E2E 主键。
3. **不要**把 Bradesco 的 PJ API 产品当成 PF 可用；注册需要组织 CNPJ，产品前提是 corporate account holder。

### 8.2 公司账户（PJ）的最佳路径

**Bradesco PJ 是这组品牌里唯一有公开 API 的；最佳组合是“API Pix 收款 + GET /pix 轮询 + 发送 API 记录 + 流水对账”。**

1. **收款**：`PUT /v2/webhook/{chave_pix}` 注册 webhook + `GET /v2/pix?inicio=&fim=` 轮询补漏。Webhook 只覆盖关联 txid 的收款；没有 txid 的按 key 收款只能靠 `GET /pix`。
2. **付款**：`POST /v1/spi/solicitar-transferencia` 发起，记录 `idtransacao` + 返回的 `e2e`；用 `GET /v1/spi/consulta/transferencia/{id}` 或 `/{id}/{e2e}` 查状态。**不能枚举账户里所有已发 Pix**；只能覆盖通过该 API 发起的交易。
3. **对账**：`GET /v1/fornecimento-extratos-contas/extratos` 取流水，按金额/日期/`segundaLinhalLancamento` 做 reconciliation；**不要**把流水行写成 Pix E2E 记录。
4. **Next/Digio**：没有 PJ API 证据；如果客户是 Digio PJ（未确认是否存在），仍需另找产品。

### 8.3 具体工作项（按优先级）

1. **OAuth2 + mTLS 客户端**：实现 `client_credentials`；token endpoint 先用 `https://qrpix.bradesco.com.br/auth/server/oauth/token`（Sandbox 同理 `openapisandbox.prebanco.com.br`），1 小时缓存；`scope` 留空。若 404，回退 OAS3 的 `/v2/oauth/token`。每个环境/账户独立证书；证书 CN 含公司名+CNPJ，Production A1/CA，Sandbox 自签。
2. **Webhook 接收器**：接受 `{"pix":[...]}`；字段解析顺序：
   - E2E：`endToEndId` → `endToendId` → `e2edId`（兼容旧文档），用 `^[ED][0-9]{8}[0-9]{12}[A-Za-z0-9]{11}$` 校验；
   - 付款人：嵌套 `pagador.{nome,cpf,cnpj}` → 扁平 `nome.pagador`/`cpf.pagador`/`cnpj.pagador`；
   - 金额：`valor`（字符串，点号小数）；
   - 时间：`horario`（RFC3339）；
   - txid：`txid`（Bradesco 必填）；
   - 退款：`devolucoes[]`（`id`、`rtrId`、`valor`、`horario.solicitacao`/`liquidacao`、`status`、`motivo`）；
   - 额外：`componentesValor` 保留到 raw，不要丢。
   - 用 `endToEndId` 做幂等键；对重复回调返回 2xx。
3. **Webhook 证书与注册**：为回调域名申请 EV/OV SSL 证书，CN=URL；把公钥证书 zip 发到 `governancaapis@bradesco.com.br`；在服务端信任 Bradesco 的 webhook 证书链（HML `bspi.webhook.prebanco.com.br`，PRD `qrpix.webhook.bradesco.com.br`，到期 2027-01-16）。注册 `PUT /v2/webhook/{chave_pix}`，保存 key→account 映射；一个账户可有多个 key。端点同时接受 `.../webhook/` 与 `.../webhook/pix`，直到真实回调确认后缀。
4. **`GET /pix` 轮询器**：按 `inicio`/`fim` 拉窗口，翻页 `paginacao.paginaAtual` / `itensPorPagina`；默认页大小 100；先用 24 小时窗口，逐步试大；用于补 webhook 漏掉的“无 txid”收款和失败重试。字段映射与 webhook 共用；响应可能多出 `pagador`/`chave`，即使 OAS3 没声明。
5. **流水拉取器（PJ）**：`GET /v1/fornecimento-extratos-contas/extratos`，参数 `agencia`、`conta`、`dataInicio`/`dataFim`（DDMMYYYY）、`tipo=cc|cp`；最多 5,000 行/请求，按 1 年分段；映射 `dataLancamento`、`valorLancamento`+`sinalLancamento`、`segundaLinhalLancamento`、`numeroDocumento`、`descritivoLancamentoCompleto`；写入独立的 reconciliation 表，**不要**生成 Pix E2E。
6. **发送 Pix 记录器（PJ）**：调用 `POST /v1/spi/solicitar-transferencia` 时持久化 `idtransacao`；响应/查询里取 `e2e`、`idTransacao`、`pagador`、`recebedor`、`status`、`valor`、`dataCriacao`、`dataEfetivacao`；查询用 GET（OAS3），405 时回退 POST（手册表格）；只覆盖 API 发起的交易，不能回填历史。
7. **收据解析器**：为 Bradesco 增加标签 `Número de Controle:` / `Número de controle:`；排除 `Identificador`、`N° de controle`（21 位）、`Identificação`；PDF 文本层直接解析，扫描件走 OCR 后再按文本处理。为 Next/Digio 收集真实样本，不要复用 Bradesco 标签。
8. **Open Finance 连接器**：新增 Bradesco PF/PJ、Next、Digio 四个品牌映射；用聚合器的 `transactionId`、`transactionName`、`partieCnpjCpf`、`codeISPB`/`partieCompeCode`、`transactionAmount`、`creditDebitType`、`transactionDateTime`；E2E 只做正则提取，提取不到留空；历史深度按 consent（最多 12 个月）和聚合器（Belvo 12 个月）处理。
9. **多品牌隔离**：Next 用 Bradesco ISPB `60746948`，Digio 用 `27098060`；账户/连接器/证书按品牌分开；不要把 Next 的流水并进 Bradesco PJ 账户，也不要把 Digio 的交易写到 Bradesco 的 `account_id`。
10. **证书轮换监控**：Bradesco Pix API 与 Webhook 证书 2027-01-16 到期，Open API 证书 2027-04-04/04-29 到期；在到期前 30/14/7 天告警，并保留旧链直到切换完成。[First steps / Certificates](https://developers.bradesco.com.br/documents/8a2e82cd96a2f2fe0196cb3013f65539)
11. **配置模型**：每个 Bradesco PJ 账户需要 `client_id`、`client_secret`、客户端证书/私钥、Pix key(s)、webhook URL、webhook 证书、环境；这些不应塞进现有 `Account` 的固定列（仓库合约目前没有 `connector_config`，这是 Main 的合约决策，不在本 lane 改）。

### 8.4 不要做的事

- 不要假设 `GET /pix` 保留 10 年或 90 天；文档没写。
- 不要假设 webhook 一定带 `chave`、`devolucoes` 或 `infoPagador`；按 optional 处理。
- 不要假设 webhook 一定发到 `{webhookUrl}/pix`；当前文档没写后缀。
- 不要假设发送 API 能枚举历史；没有 list 端点。
- 不要用流水 API 伪造 E2E；流水行没有 E2E。
- 不要把 Open Finance 的 `transactionId` 当 E2E；它不是。
- 不要把 Bradesco 的收据标签套到 Next/Digio；没有样本。

---

## 9. Unverified（未确认清单）

1. **MEI 是否能用 Bradesco API Pix**：手册只写 corporate account holder (legal entity)，没有点名 MEI；需要问 Bradesco 或实测 CNPJ 类型。
2. **`GET /pix` 最大查询窗口**：文档没有；示例 1 天/34 小时；需在 Sandbox/Production 实测。
3. **`GET /pix` 数据保留期**：文档没有；不能从流水 API 的 10 年推定。
4. **Webhook 失败重试策略**：次数、退避、超时、幂等键均未文档化；需真实回调或支持确认。
5. **Webhook 路径后缀**：2020 手册 `{webhookUrl}/pix`；当前 1.1.1/概览只写 POST，未写后缀；需真实回调确认。
6. **Webhook 付款人形状**：示例嵌套 `pagador`；概览表点号 `pix.nome.pagador` 等；需真实 payload 确认是否可能扁平化。
7. **`endToendId` 拼写**：概览表小写 t，示例 `endToEndId`；当前生产实际发哪个未确认；解析器两者都接。
8. **Webhook 证书有效期**：概览 4 个月–3 年；1.1.1 手册 1 年；以哪个审核为准未确认。
9. **Production 证书有效期**：First steps 2 个月；Token 手册 4 个月–3 年；以哪个审核为准未确认。
10. **Token endpoint**：Token 手册 `/auth/server/oauth/token`；OAS3 资源 `/v2/oauth/token`；哪个是当前生产实际地址未确认。
11. **OAuth scope 目录**：当前 Token 手册 `scope` 为空；旧手册只有 `webhook.write`/`webhook.read`；当前是否有 scope 限制未确认。
12. **已发 Pix webhook**：手册只在 Prerequisites 提 webhook，没有 URL/payload/订阅；是否存在未确认。
13. **已发 Pix 日期列表**：OAS3 只有两个 GET；手册错误表提到 31 天日期查询，但没有 path/参数；是否有未发布 list 端点未确认。
14. **流水 API 的认证细节**：PDF 没有认证章节；是否与 Pix API 共用 token/证书未逐字确认。
15. **流水 API 是否有结构化对手方**：字段字典没有；只有 `segundaLinhalLancamento` 自由文本；需实测确认文本里能稳定解析出什么。
16. **Bradesco 是否自动邮件发送 Pix 收据**：没有官方说明；unknown。
17. **Bradesco 收据除 PDF 外是否支持图片/纯文本分享**：只确认 PDF 文本层；unknown。
18. **Next 的收据 E2E 标签/格式**：没有公开样本；unknown。
19. **Digio 的收据 E2E 标签/格式**：没有公开样本；unknown。
20. **Next 是否有 PJ 账户**：Next 官方是 PF 数字账户；Pluggy 覆盖表写 `Personal, Business`；冲突，未确认。
21. **Digio 是否有 PJ 账户**：没有找到官方 PJ 账户页；Klavi/Belvo/Pluggy 都标个人；不能断言绝对没有，但公开材料不支持。
22. **Celcoin/Openi 是否支持 Bradesco 数据连接**：公开文档没有明确机构清单；未确认。
23. **Bradesco API Pix 的 PJ 交易费/最低合同/起订量**：产品页只写 usage plan 0.00；Pix 交易 tariff 未在 API 页公开。
24. **Bradesco 作为 Open Finance transmitter 的具体角色**：官方目录列出品牌；Bradesco 页面描述共享；目录本身不逐项标 role。
25. **Next 的 ISPB 是否在所有场景都是 60746948**：从“Next 是 Banco Bradesco S.A. 的产品/同一 CNPJ”推导；没有 Next 文档逐字写 ISPB。

---

## 10. 主要来源

**Bradesco 官方**
- 开发者门户：<https://developers.bradesco.com.br/>
- First steps：<https://developers.bradesco.com.br/documents/8a2e82cd96a2f2fe0196cb3013f65539>
- Pix QR 产品：<https://developers.bradesco.com.br/productDetails/8a2e88539549335b01954e36ab14699b/version/87757755b0f34076add6c7b9e72f9399>
- Pix QR 手册 1.1.1：<https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/API_PIX_GERA%C3%87%C3%83O_DE_QR_CODE_INGLES_V1.1.1.pdf>
- Webhook 概览：<https://developers.bradesco.com.br/productDetails/8a2e88539549335b01954e36ab14699b/version/87757755b0f34076add6c7b9e72f9399/docs/viewer/cb231e789a8b4a8fa6ffc4aa850d7eb4/0/8a2e837798c43b4a0198c8c8b7490d79>
- Token 手册 2.0.0：<https://developers.bradesco.com.br/productDetails/8a2e88539549335b01954e36ab14699b/version/87757755b0f34076add6c7b9e72f9399/docs/viewer/924ed78b1a89498f8e66dff36eb05462/0/8a2e89119542f6250195439e6dbf2301>
- Pix Transfers 产品：<https://developers.bradesco.com.br/productDetails/8a2e97a5954934d101954e3b25bb36c2/version/19500611fe26477ea91db073bfafe499>
- Pix Transfers 手册 1.0.3：<https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_Pix_transfer%C3%AAncias_PORTA_V1.0.3_INGLES.pdf>
- Balance and Statement 手册 2.2.2：<https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_API_Saldos_Extratos_Portal_Ingles_V2.2.2.pdf>
- 2020 旧 Pix API 手册：<https://assets.bradesco/content/dam/portal-bradesco/pix/assets/docs/api_pix_200.pdf>
- Open Finance PF：<https://banco.bradesco/open-finance/>
- Open Finance PJ：<https://banco.bradesco/open-finance/para-sua-empresa>
- Bradesco Pix PF：<https://pages.bradesco/pix>
- Net Empresa 2ª via：<https://www.institucional.bradesco.com.br/simulador_bradesco_net_empresa/conteudo/perfil_corporate/comprovante_2_via/2via-pix_30dias.asp>

**OAS3 资源（机器可读合同）**
- `GET /pix`：<https://developers.bradesco.com.br/api/v1/products/8a2e88539549335b01954e36ab14699b/versions/87757755b0f34076add6c7b9e72f9399/assetresources/ce96f81120da46b4813e1c951334e520/data>
- Webhook 管理：<https://developers.bradesco.com.br/api/v1/products/8a2e88539549335b01954e36ab14699b/versions/87757755b0f34076add6c7b9e72f9399/assetresources/a5207828a7cb4dd18a53cecc0e79605f/data>
- 发送查询：<https://developers.bradesco.com.br/api/v1/products/8a2e97a5954934d101954e3b25bb36c2/versions/19500611fe26477ea91db073bfafe499/assetresources/6f56a27254434aa09bf3c158241869c3/data>
- 发送发起：<https://developers.bradesco.com.br/api/v1/products/8a2e97a5954934d101954e3b25bb36c2/versions/19500611fe26477ea91db073bfafe499/assetresources/1abfbffe929d462cb8d22d0bf6dbcc52/data>

**监管/标准**
- BCB Pix OpenAPI：<https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml>
- BCB 最低用户体验要求：<https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadeUsuario.pdf>
- Open Finance Brasil 参与者目录：<https://openfinancebrasil.org.br/quem-participa/>
- Accounts API 字典：<https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/dictionary/accountsGetAccountsAccountIdTransactions_v2.5.0.csv>

**聚合器**
- Pluggy：<https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage>
- Belvo：<https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions>
- Klavi：<https://docs.klavi.ai/connect/participant-institutions>

**本地已有研究**
- `/home/vgpnk/Projects/pixhist/drex/docs/research/bank-apis-incumbents.md` §2.2
- `/home/vgpnk/Projects/pixhist/drex/docs/research/receipt-layouts.md` §2.3
- `/home/vgpnk/Projects/pixhist/drex/docs/research/open-finance-accounts-api.md`
- `/home/vgpnk/Projects/pixhist/drex/server/data/participants.json`
