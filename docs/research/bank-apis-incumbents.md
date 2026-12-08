# 巴西五大银行 API 调研：Itaú、Bradesco、Banco do Brasil、Santander、Caixa

- **调研日期**：2026-12-07（所有页面均在此日访问；价格和版本会变）。
- **范围**：Itaú Unibanco、Banco Bradesco、Banco do Brasil（BB）、Banco Santander Brasil、Caixa Econômica Federal（CEF）的官方开发者门户/官方技术文档。
- **问题**：是否提供 Banco Central 的 API Pix（`cob`、`GET /pix`、`webhook`），对谁（仅 PJ？PF？）；是否有 API/webhook 报告账户**发出**的 Pix；是否有账户流水（extrato）API，流水行是否带 Pix `endToEndId` 和对手方；认证方式；接入要求与费用；沙箱。
- **方法**：优先读银行自己托管的页面、PDF 手册和 OpenAPI；门户是 SPA 时用真实浏览器渲染；被 Cloudflare/登录墙挡住时只写能确认的部分，并在 §7 标注。`developers.caixa.gov.br` 额外做了 DNS 检查。
- **重要限制**：Itaú 的 API 详情页在调研时处于“门户维护、内容暂不可用”状态（见 §2.1）；BB 的技术文档门户对本次出口 IP 返回访问错误（见 §2.3）；Bradesco 的 API 目录是 Axway Marketplace SPA，产品详情通过公开产品页和官方 PDF 读取；Caixa 没有可用的自助开发者门户（见 §2.5）。因此本报告把“官方页面明确写的”和“第三方/间接证据”严格分开，后者都放进了 §7。

---

## 0. 结论摘要（先看这 8 条）

1. **五家都提供或文档化了 BCB 标准 API Pix 的接收侧能力（`cob`/`cobv`、查询已收 Pix、退款、按 key 的 webhook）；Caixa 的 `GET /pix`/`webhook` 只出现在错误目录，正文只展开 Pix Automático。** 但没有一家把它开放给个人（PF）自助申请。 Itaú 写的是“empresas correntistas”；BB 写的是“exclusiva para pessoa jurídica”；Bradesco 写的是 “corporate account holder”；Santander 的生产凭证和 Pix key 必须属于同一 CNPJ；Caixa 是“Empresa/Governo”的 Convênio。BCB 规范本身允许 CPF（Bradesco 手册引用 BCB 要求时说 Client_ID 绑定 “CNPJ ou CPF”），但五家的商业前提都是 PJ。([Itaú](https://devportal.itau.com.br/baas/catalog/home-product/p/pix/), [BB](https://www.bb.com.br/site/developers/api-pix/), [Bradesco](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/API_PIX_GERA%C3%87%C3%83O_DE_QR_CODE_INGLES_V1.1.1.pdf), [Santander](https://developer.santander.com.br/api/visao-geral/pix-visao-geral), [Caixa](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Paginas/default.aspx))
2. **BCB API Pix 本身没有“发送 Pix”端点。** 官方 OpenAPI 的路径只有 `/cob`、`/cobv`、`/pix`、`/pix/{e2eid}/devolucao/{id}`、`/webhook/{chave}`、`/loc`、`/rec`、`/cobr` 等接收侧资源；没有转账/付款路径。发送是另一套 payment API（或 Open Finance 支付发起）。([bacen/pix-api openapi.yaml](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml), [repo](https://github.com/bacen/pix-api))
3. **BCB webhook 只通知“关联到 txid 的已收 Pix”。** 官方 OpenAPI 对 `PUT /webhook/{chave}` 的描述是 “Somente Pix associados a um txid serão notificados”，回调是 `POST {webhookUrl}/pix`。所以 `bcb_pix_webhook` 不是完整的入账流；没有 txid 的按 key 收款不会触发它。([BCB OpenAPI](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml), [Bradesco 手册](https://assets.bradesco/content/dam/portal-bradesco/pix/assets/docs/api_pix_200.pdf))
4. **发送侧：没有任何一家提供“列出账户全部已发 Pix”的 API。** Bradesco 是唯一在官方手册里明确给出“按 `e2e` + `transaction-id` 查询已发 Pix”的银行，但只能查已知交易，没有枚举/列表端点；BB 和 Santander 的付款 API 明确有“发起 + 状态查询”，Itaú 至少支持“发起”，但都不是账户级发送流水。([Bradesco Pix Transfer 手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_Pix_transfer%C3%AAncias_PORTA_V1.0.3_INGLES.pdf), [Itaú](https://devportal.itau.com.br/baas/catalog/home-product/p/pix/), [BB](https://www.bb.com.br/site/developers/api-pagamentos-em-lote/), [Santander](https://developer.santander.com.br/api/overview/transfers-pix))
5. **流水 API：Bradesco 有明确的 PJ 流水 API，但流水行没有 `endToEndId`，对手方只有 32 字符自由文本 `segundaLinhalLancamento`（例如 “REM: EMPRESA PAGADOR 22/01”）。** BB 有 PJ 流水 API（V2 正在进行，新增“唯一标识”但公开材料没有说它是 E2E）；Itaú 有 PJ 对账/流水 API 但字段未公开；Santander 的 “Balance and statement” 是 Open Finance/CNPJ 口径；Caixa 没有公开流水 API。([Bradesco 流水手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_API_Saldos_Extratos_Portal_Ingles_V2.2.2.pdf), [BB](https://www.bb.com.br/site/developers/api-extratos/), [Itaú 间接来源](https://www.openfinancemcp.ai/blog/api-dos-bancos-extrato), [Santander](https://developer.santander.com.br/api/overview/balance-and-statement), [Caixa](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Paginas/default.aspx))
6. **认证分两档：** Itaú、Bradesco、BB、Santander 都是 **OAuth 2.0 + mTLS**（客户端证书；Bradesco/Santander 明确要求 ICP-Brasil/受信任 CA 的 A1；Itaú 是自己签发动态证书；BB 是 A1 双向证书）；Caixa 是 **OIDC/OAuth 2.0 + `apikey` header**，手册没有要求 mTLS。([Itaú auth 页面标题](https://devportal.itau.com.br/autenticacao-documentacao), [Bradesco 手册](https://assets.bradesco/content/dam/portal-bradesco/pix/assets/docs/api_pix_200.pdf), [BB Pagamentos](https://www.bb.com.br/site/developers/api-pagamentos-em-lote/), [Santander 博客](https://developer.santander.com.br/blog/authentication-and-authorization-in-the-developer-portal), [Caixa 手册](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))
7. **费用：只有 Bradesco 在公开产品页把 Sandbox 和 Production 的 usage plan 标成 “Starting at 0.00”；BB 说开发者门户免费；Itaú/Santander 没有公开 API 价格；Caixa 是按 Convênio 的 Tarifa 表或单独谈判。** 0.00 不等于交易免费，银行侧的 Pix 交易费/套餐仍可能另计。([Bradesco plans](https://developers.bradesco.com.br/productDetails/8a2e97a5954934d101954e3b25bb36c2/version/19500611fe26477ea91db073bfafe499/plans), [BB](https://www.bb.com.br/site/developers/), [Caixa 文档](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf))
8. **对 pixhist 最重要的结论：** 不能用“银行 API Pix”做通用聚合器。API Pix 只能覆盖**收款侧**、只对 **PJ**、webhook 还只覆盖**带 txid** 的收款；发送侧没有账户级枚举；流水 API 基本不提供 E2E。个人用户的通用入口仍然是**comprovante（收据）**；PJ 用户可把“API Pix webhook + `GET /pix` 轮询”和“付款 API 的发起记录”作为补充。([BCB OpenAPI](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml), [Bradesco 流水手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_API_Saldos_Extratos_Portal_Ingles_V2.2.2.pdf))

---

## 0.1 对任务五个问题的直接回答

1. **是否提供 BCB API Pix（cob、pix received、webhook），对谁？**
   - Itaú：有，BCB 标准接收侧；PJ（empresas correntistas）/parceiros/participantes indiretos。
   - Bradesco：有，API Pix QR Code v1.1.1；PJ（corporate account holder）。
   - BB：有，API Pix v2；仅 PJ。
   - Santander：有，Pix QR Code Generation；PJ/CNPJ。
   - Caixa：有，但公开文档是 Pix Automático v3.0；`GET /pix`/`/webhook` 只在错误目录出现；PJ/Governo（Convênio）。
   - **PF：五家都没有公开的 API Pix 产品。** BCB 规范允许 CPF，但商业前提都是 PJ。（见 §2 各节）

2. **是否有 API/webhook 报告账户“发出”的 Pix？**
   - **没有一家提供账户级全量“已发 Pix”枚举。**
   - Bradesco 的 Pix Transferência 可按已知 `idtransacao` + `e2e` 查询，响应含 `e2e`、payer/receiver、`status`、`valor`；没有列表端点。([Bradesco Pix Transfer 手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_Pix_transfer%C3%AAncias_PORTA_V1.0.3_INGLES.pdf))
   - Itaú（SISPAG）、BB（Pagamentos em Lote）、Santander（Transfers by Pix）是“发起 + 部分状态查询”，不是账户级发送流水。([Itaú](https://devportal.itau.com.br/baas/catalog/home-product/p/pix/), [BB](https://www.bb.com.br/site/developers/api-pagamentos-em-lote/), [Santander](https://developer.santander.com.br/api/overview/transfers-pix))
   - Caixa 没有发送 API。([Caixa](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Paginas/default.aspx))

3. **是否有账户流水（extrato）API，流水行是否带 `endToEndId` 和对手方？**
   - Bradesco：有（PJ，v2.2.2）；**没有 `endToEndId`**；对手方只有 `segundaLinhalLancamento` 自由文本（32 字符）。([Bradesco 流水手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_API_Saldos_Extratos_Portal_Ingles_V2.2.2.pdf))
   - BB：有（PJ，API Extratos；V2 新增“唯一标识”）；E2E 未确认；对手方未文档化。([BB](https://www.bb.com.br/site/developers/api-extratos/), [ACBr](https://www.projetoacbr.com.br/forum/topic/92562-banco-do-brasil-disponibiliza-nova-api-extratos-v2/))
   - Itaú：有 PJ 对账/流水（间接来源）；字段未公开，E2E 未确认。([Open Finance MCP survey](https://www.openfinancemcp.ai/blog/api-dos-bancos-extrato))
   - Santander：有 Balance and statement（Open Finance/CNPJ）；页面只描述金额/描述/日期，**没有文档化的 E2E**。([Santander](https://developer.santander.com.br/api/overview/balance-and-statement))
   - Caixa：没有公开流水 API；以 CNAB/文件为主。([Caixa 文档](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf))

4. **认证方式？**
   - Itaú：OAuth 2.0 `client_credentials` + mTLS，Itaú 动态证书；token 约 300s（细节间接）。([Itaú auth](https://devportal.itau.com.br/autenticacao-documentacao), [OpenPix](https://developers.openpix.com.br/docs/bank-integrations/integration-itau-bank))
   - Bradesco：OAuth 2.0 + mTLS；生产 A1 证书（受信任 CA，≥2 个月），沙箱可自签。([Bradesco First steps](https://developers.bradesco.com.br/documents/8a2e82cd96a2f2fe0196cb3013f65539))
   - BB：OAuth 2.0 + FAPI/CIB + mTLS，A1 双向证书；另有 app key（间接）。([BB API Pix](https://www.bb.com.br/site/developers/api-pix/), [BB Pagamentos](https://www.bb.com.br/site/developers/api-pagamentos-em-lote/))
   - Santander：OAuth 2.0 `client_credentials` + mTLS，ICP-Brasil 证书，token 900s。([Santander 博客](https://developer.santander.com.br/blog/authentication-and-authorization-in-the-developer-portal))
   - Caixa：OIDC/OAuth 2.0 + `apikey` header；手册未要求 mTLS；token 15 分钟（手册另有 1 小时的说法，矛盾）。([Caixa 手册](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))

5. **接入要求、费用、沙箱？**
   - 全部要求 PJ 账户 + 合同/凭证；Itaú/BB/Santander 需联系商业/客户经理或门户申请；Bradesco 可自助注册；Caixa 需 Convênio。
   - 费用：Bradesco plans 0.00；BB 门户免费；Itaú/Santander 未公开；Caixa 按 Tarifa。
   - 沙箱：五家都有（Itaú、Bradesco `openapisandbox.prebanco.com.br`、BB、Santander `trust-pix-h`、Caixa `logindes`/`sandbox`）。([§5](#5-费用与接入对比), [§6](#6-沙箱与测试))

---

## 1. 总矩阵（每家银行一行）

> 说明：`cob`/`cobv` = 立即/带到期日收款；`GET /pix` = 查询已收 Pix；`webhook` = 按 Pix key 配置的收款通知。所有 API 路径都以 BCB 标准为基准，银行自己的 host/版本另列。费用里的 “0.00” 只表示门户展示的 plan 起始价，不代表交易免费。

| 银行 | 官方开发者门户 | BCB API Pix（`cob`/`cobv`、`GET /pix`、`webhook`） | 对谁开放 | 报告“已发 Pix”的 API/webhook | 账户流水（extrato）API | 流水是否带 `endToEndId` / 对手方 | 认证 | 接入要求 / 费用 | 沙箱 |
|---|---|---|---|---|---|---|---|---|---|
| **Itaú** | [devportal.itau.com.br](https://devportal.itau.com.br/) | 有：Recebimentos Pix（BCB 标准，“emissão, alteração, devolução, notificação e consultas”）；另有 Pagamentos/Transferências/Liquidações | PJ（“empresas correntistas”）、parceiros、participantes indiretos；PF 无 | 有“发起”付款 API（SISPAG）和按 id 查询；未发现账户级“已发 Pix”webhook | 有 PJ 对账/流水 API（间接来源）；Pix 对账 API 只对 participantes indiretos 页面列出 | 未确认；公开页面没有字段级说明 | OAuth 2.0 `client_credentials` + mTLS，Itaú 动态签发证书；token 约 300s（细节为间接来源） | 联系客户经理/商业团队开凭证；价格未公开 | 有 |
| **Bradesco** | [developers.bradesco.com.br](https://developers.bradesco.com.br/) | 有：API Pix Geração de QR Code v1.1.1（14/05/2026）：`cob`/`cobv`、已收 Pix/退款、`webhook`、location | PJ（“corporate account holder”）；PF 无 | 有：Pix Transferência API，`POST /v1/spi/solicitar-transferencia`，`GET /v1/spi/consulta/transferencia/{id}/{e2e}`；无列表/枚举；webhook 只在前提条件里提到 | 有：Balance and Statement API v2.2.2（15/09/2026），PJ，最多 5,000 行/请求，10 年 | **否**：没有 `endToEndId` 字段；对手方只有 `segundaLinhalLancamento` 自由文本（32 字符） | OAuth 2.0 `client_credentials` + mTLS；生产用受信任 CA 的 A1 公钥证书（至少 2 个月有效），沙箱可自签 | 自助注册（CNPJ + 电话）→ 订阅 → 应用 → 凭证；plans 标 0.00 | 有（`openapisandbox.prebanco.com.br`） |
| **BB** | [bb.com.br/site/developers](https://www.bb.com.br/site/developers/)；技术文档 [apoio.developers.bb.com.br](https://apoio.developers.bb.com.br/) | 有：API Pix v2：cob、cobv、已收 Pix/退款、webhook、location | **仅 PJ**（“Ser cliente BB pessoa jurídica”；“Qualquer negócio representado por uma Pessoa Jurídica”） | 有“发起”API：Pagamentos em Lote（含 Pix 转账）；有状态查询；未发现 webhook | 有：API Extratos（PJ、仅 conta corrente、在线）；V2 新增“唯一标识” | 未确认；官方公开页没有字段级说明，V2 的“唯一标识”未被命名为 E2E | OAuth 2.0 + FAPI/CIB；平台要求 A1 双向证书；另有 `developer_application_key`（间接来源） | 门户注册/应用/沙箱/生产；门户免费；API 商用价格未公开 | 有 |
| **Santander** | [developer.santander.com.br](https://developer.santander.com.br/) | 有：Pix QR Code Generation（动态 QR、已收查询、退款、webhook） | PJ/CNPJ（登录 PJ；生产凭证与 Pix key 同一 CNPJ） | 有：Transfers by Pix（DICT key/agency/QR，POST 发起、PATCH 完成、GET 查询、Webhook） | 有：Balance and statement（Open Finance，CNPJ；含其他机构） | 未确认；overview 只说 value/description/date，没有 E2E | OAuth 2.0 `client_credentials` + mTLS；ICP-Brasil 证书注册在门户；token 900s | 门户注册/应用/证书；Payment Hub Onboarding；价格未公开 | 有（`trust-pix-h.santander.com.br`） |
| **Caixa** | **未找到可用的自助开发者门户**；官方产品页 [Pix Automático](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Paginas/default.aspx) | 有：API Pix Automático v3.0；`/rec`、`/solicrec`、`/cob`、`/cobv`、`/cobr`；错误目录另列 `GET /pix`、`/pix/{e2eid}/devolucao`、`/webhook/{chave}` | PJ/Governo（Convênio Pix Automático） | **无**发送 API | **无公开 API**；文件/CNAB 为主 | 不适用（无流水 API） | OIDC/OAuth 2.0 `client_credentials` + `apikey` header；**手册未要求 mTLS** | Convênio via Gerenciador Caixa 或 agency；Tarifa 按表/谈判 | 有（`logindes.caixa.gov.br`、`api.caixa.gov.br:8443/sandbox/...`） |

---

## 2. 逐家详情

### 2.1 Itaú

**门户与产品**

- 门户：`https://devportal.itau.com.br/`；Pix 产品页：`https://devportal.itau.com.br/baas/catalog/home-product/p/pix/`（注意：不带 `/baas` 的旧路径 `https://devportal.itau.com.br/nossas-apis/...` 在调研时返回 502；带 `/baas` 的页面返回 200 但 API 详情进入维护页）。([Itaú 产品页](https://devportal.itau.com.br/baas/catalog/home-product/p/pix/), [维护页观察](https://devportal.itau.com.br/baas/nossas-apis/itau-ep9-api-regulatorio-pix-v2-externo/))
- 产品页把 Pix 分成：**Recebimentos Pix**（“APIs padronizadas do Banco Central para emissão, alteração, devolução, notificação e consultas de QR Codes e transferências Pix”）、**Recebimentos Pix – APIs Exclusivas**、**Saque e Troco**、**Boleto com Pix**、**Pagamentos, Transferências e Liquidações**（“Realize a inclusão de transferências Pix e QR Codes para pagamentos”）。([Itaú Pix 产品页](https://devportal.itau.com.br/baas/catalog/home-product/p/pix/))
- **对谁**：clientes = “empresas correntistas do Itaú”；parceiros = 为 Itaú 客户提供支付服务的公司；participantes indiretos = 支付机构/金融科技。**没有 PF 选项**。([Itaú Pix 产品页](https://devportal.itau.com.br/baas/catalog/home-product/p/pix/))
- **接入**：客户要“entre em contato com o comercial da sua conta para solicitar as credenciais de utilização e acesso ao portal”；parceiros走 `implantacaotecnica_pixparceiros@itaubba.com`；间接参与者走 BaaS 商业团队。([Itaú Pix 产品页](https://devportal.itau.com.br/baas/catalog/home-product/p/pix/))
- **沙箱**：首页明确“O Itaú disponibiliza um ambiente seguro de sandbox”。([Itaú 首页](https://devportal.itau.com.br/))

**API Pix（接收侧）**

- 产品页说“APIs padronizadas do Banco Central”，覆盖 emissão/alteração/devolução/notificação/consultas；对应 BCB 标准的 `PUT /cob/{txid}`、`PUT /cobv/{txid}`、`GET /pix/{e2eid}`、`GET /pix`、`PUT /pix/{e2eid}/devolucao/{id}`、`PUT /webhook/{chave}`。([Itaú Pix 产品页](https://devportal.itau.com.br/baas/catalog/home-product/p/pix/), [BCB OpenAPI 路径](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml))
- “notificação” 是 BCB webhook；BCB 规范限定“Somente Pix associados a um txid serão notificados”。([BCB OpenAPI](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml))
- 具体 API 详情（`itau-ep9-api-regulatorio-pix-v2-externo`）在调研时显示：“Estamos evoluindo para oferecer o melhor para você! Nosso portal está passando por melhorias... Alguns conteúdos estarão temporariamente indisponíveis”。([Itaú 维护页](https://devportal.itau.com.br/baas/nossas-apis/itau-ep9-api-regulatorio-pix-v2-externo/))

**发送 Pix**

- 产品页有 **Pagamentos, Transferências e Liquidações**（`itau-ep9-gtw-sispag-ext`），描述是“Realize a inclusão de transferências Pix e QR Codes para pagamentos”。这是**发起**付款，不是“列出账户已发 Pix”。([Itaú Pix 产品页](https://devportal.itau.com.br/baas/catalog/home-product/p/pix/))
- **没有找到** Itaú 的“已发 Pix webhook”或“按账户列举已发 Pix”的公开文档。Pix 产品页的“Conciliação（Listar transações de Pix）”位于 **“Para participantes indiretos”** 分组（实施预计 16 小时），不是普通 PJ 客户的标准产品。([Itaú Pix 产品页](https://devportal.itau.com.br/baas/catalog/home-product/p/pix/))
- 另有 **PISP / Iniciação de Pagamentos**：通过 Itaú BBA 的 IaaS 接入 Open Finance 支付发起，面向电商/交付/出行等“qualquer empresa”，不需要成为 ITP；这是“发起”而非“报告已发”。([Itaú PISP 页](https://devportal.itau.com.br/baas/catalog/home-product/p/pisp/))

**流水（extrato）**

- 公开的 Pix 产品页没有账户流水 API；第三方行业survey把 Itaú 的 **“API de Conciliação de Conta Corrente PJ”** 列为 PJ 流水 API，并说它提供实时交易、按分类代码返回。([Open Finance MCP survey](https://www.openfinancemcp.ai/blog/api-dos-bancos-extrato))
- 该 API 的字段级文档在调研时不可得；**没有证据**表明流水行包含 Pix `endToEndId` 或结构化对手方。行业文章明确说“没有找到确认它会返回 endToEndId 的来源”，并建议把 API Pix webhook 作为 E2E 主来源、流水只做按金额/日期/描述的兜底。([Open Finance MCP survey](https://www.openfinancemcp.ai/blog/api-dos-bancos-extrato), [Itaú 对账 API 间接说明](https://inventsoftware.movidesk.com/kb/pt-br/article/608929/bankplus-conciliacao-bancaria-configuracoes-api-importacao-de-ex))
- 认证：对账/流水 API 也走 mTLS + Client ID/Secret；证书在 Bankline 的 “Configurações e Acessos > Integrações e Acessos a APIs” 申请，需有 Extrato 产品合同。([Mainô 帮助](https://ajuda.maino.com.br/pt-BR/articles/17233407-como-obter-as-credenciais-e-o-certificado-do-itau-para-conectar-o-extrato-bancario))

**认证（API Pix）**

- 官方页面标题是 **“Autenticação mTLS - produção”**，并提到 webhook/hub de notificação 的认证流。([Itaú auth 页](https://devportal.itau.com.br/autenticacao-documentacao))
- 细节（间接来源，需在门户恢复后复核）：OAuth 2.0 `client_credentials` + mTLS；用 `client_id` 生成 CSR，POST 到 `https://sts.itau.com.br/seguranca/v1/certificado/solicitacao` 获取 Itaú 签发的动态证书和 `client_secret`；access token 约 300 秒；请求可能还需要 `x-itau-apikey` / `x-itau-correlationID`。([OpenPix 集成文档](https://developers.openpix.com.br/docs/bank-integrations/integration-itau-bank), [Futura 证书步骤](https://futura.atlassian.net/wiki/spaces/SPT/pages/4458020865/Certificado+PIX+ITA+-+Passos+de+como+gerar+o+certificado))
- BCB 对 API Pix 的安全要求是 OAuth 2.0 + mTLS、Client Certificate-Bound Access Tokens（RFC 8705）、`client_credentials`，客户端证书不得自签；Itaú 的“动态证书”符合这一模式。([Bradesco 手册转述 BCB 要求](https://assets.bradesco/content/dam/portal-bradesco/pix/assets/docs/api_pix_200.pdf))

**费用**：门户没有公开 API 价格；接入走商业谈判。([Itaú Pix 产品页](https://devportal.itau.com.br/baas/catalog/home-product/p/pix/))

---

### 2.2 Bradesco

**门户与接入**

- 门户：`https://developers.bradesco.com.br/`（Axway Marketplace SPA；首页标题 “Marketplace”）。([Bradesco 门户](https://developers.bradesco.com.br/))
- 自助接入流程（官方 “First steps”）：注册 → 用组织 **CNPJ + 电话** 激活 → 订阅 Sandbox/Production plan → 注册应用 → 请求凭证（Client ID/Secret）。生产凭证要上传**受信任 CA 签发的 A1 公钥证书**，有效期至少 2 个月；Sandbox 可上传自签证书。证书只填 body，支持 `.pem`/`.cer`/`.crt`。([Bradesco First steps](https://developers.bradesco.com.br/documents/8a2e82cd96a2f2fe0196cb3013f65539))
- 这与旧版 API Pix 手册的“联系 cash management 经理”不同；旧手册（2020）仍可作为 BCB 安全要求和端点细节的参考，但接入路径以 2026 的门户文档为准。([旧手册](https://assets.bradesco/content/dam/portal-bradesco/pix/assets/docs/api_pix_200.pdf), [First steps](https://developers.bradesco.com.br/documents/8a2e82cd96a2f2fe0196cb3013f65539))

**API Pix（接收侧）**

- 当前手册：**“API Pix Geração de QR CODE versão 1.1.1”**，更新日期 **14/05/2026**。前提条件：1) **corporate account holder (legal entity)**；2) 与银行有正式 Pix 协议；3) 有效 API 凭证；4) 涉及 webhook 的功能要配置 mTLS 数字证书。([Bradesco 1.1.1](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/API_PIX_GERA%C3%87%C3%83O_DE_QR_CODE_INGLES_V1.1.1.pdf))
- 功能：静态/动态 QR Code、单个/列表查询已完成的 Pix、QR Code 更新、已收 Pix 退款、退款查询、location、webhook。([Bradesco 1.1.1](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/API_PIX_GERA%C3%87%C3%83O_DE_QR_CODE_INGLES_V1.1.1.pdf))
- 端点（1.1.1 示例）：Sandbox `POST https://openapisandbox.prebanco.com.br/v2/cob`；Production `POST https://qrpix.bradesco.com.br/v2/cob`；`PUT /v2/cob/{txid}`。([Bradesco 1.1.1](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/API_PIX_GERA%C3%87%C3%83O_DE_QR_CODE_INGLES_V1.1.1.pdf))
- 旧手册（2.0.0，2020）给出更完整的路径：`PUT/PATCH/GET /cob/{txid}`、`GET /cob/`、`GET /pix/{e2eid}`、`GET /pix`、`PUT /pix/{e2eid}/devolucao/{id}`、`PUT/GET/DELETE /webhook`；webhook 回调 `POST {webhookUrl}/pix`。([Bradesco 2.0.0](https://assets.bradesco/content/dam/portal-bradesco/pix/assets/docs/api_pix_200.pdf))
- **Webhook 关键限制**：手册明确 “Somente PIX associados a um txid serão notificados.” 没有 txid 的按 key 收款不会走 webhook。([Bradesco 2.0.0](https://assets.bradesco/content/dam/portal-bradesco/pix/assets/docs/api_pix_200.pdf))
- 回调 payload 字段：`pix[]`、`endToEndId`、`txid`、`valor`、`horario`、`pagador{cpf,cnpj,nome}`、`infoPagador`、`devolucoes[]`（`id`、`rtrId`、`valor`、`horario`、`status`）。注意：手册表格里有一处写成 `e2edId`，但示例和 `GET /pix` 响应用的是 `endToEndId`；解析器要兼容两者。([Bradesco 2.0.0](https://assets.bradesco/content/dam/portal-bradesco/pix/assets/docs/api_pix_200.pdf))

**发送 Pix（Pix Transferência）**

- 产品：“Pix - transfers”，版本 **2.3.2**；手册 **“PIX Transfers API Manual” v1.0.3，08/07/2026**。前提条件：**corporate account holder**、有效凭证、webhook 功能要 mTLS 证书。([Bradesco Pix Transfers 文档页](https://developers.bradesco.com.br/productDetails/8a2e97a5954934d101954e3b25bb36c2/version/19500611fe26477ea91db073bfafe499/docs/viewer/80f5c03a8de840a78854d33eb6a73ac6/0), [PDF](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_Pix_transfer%C3%AAncias_PORTA_V1.0.3_INGLES.pdf))
- 发起：`POST https://openapisandbox.prebanco.com.br/v1/spi/solicitar-transferencia`（Sandbox）/ `POST https://qrpix.bradesco.com.br/v1/spi/solicitar-transferencia`（Production）。请求要有公司分配的 `idtransacao`（唯一，1–35 字符），支持 Pix key 或 agency/account，收款方字段含 `chavePix`、`cpfCnpj`、`nomeFavorecido` 等。([Bradesco Pix Transfer 手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_Pix_transfer%C3%AAncias_PORTA_V1.0.3_INGLES.pdf))
- 查询（**这是本报告里唯一明确能按 E2E 查已发 Pix 的官方端点**）：`GET https://qrpix.bradesco.com.br/v1/spi/consulta/transferencia/{inform_transaction_id}/{inform_e2eid}`；也可只按 `transaction-id` 查询。响应字段包括 `e2e`（如 `E60746948202211301715L2856oOXfn8`）、`idtransacao`、`pagador{agencia,conta,cpfCnpj,tipoConta}`、`recebedor{agencia,conta,cpfCnpj,ispb,nomeFavorecido,tipoConta}`、`status`（`CONCLUIDO`/`EM_PROCESSAMENTO`/`REJEITADO`）、`valor`、`dataCriacao`、`dataEfetivacao`、`descricao`。([Bradesco Pix Transfer 手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_Pix_transfer%C3%AAncias_PORTA_V1.0.3_INGLES.pdf))
- **限制**：手册没有“列出全部转账”的端点；只能按已知 `transaction-id`/`e2e` 查。手册只在前提条件里提到“webhook”，没有给出已发 Pix webhook 的 URL、payload 或订阅方式。因此它不能当账户级发送流水使用。([Bradesco Pix Transfer 手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_Pix_transfer%C3%AAncias_PORTA_V1.0.3_INGLES.pdf))
- 价格：产品页的 **Production - Pix transfers** 和 **Sandbox - Pix transfers** 两个 usage plan 都显示 “Starting at 0.00”。([Bradesco plans](https://developers.bradesco.com.br/productDetails/8a2e97a5954934d101954e3b25bb36c2/version/19500611fe26477ea91db073bfafe499/plans))

**流水（Balance and Statement API）**

- 手册：**“BALANCE AND STATEMENT API MANUAL” v2.2.2**，更新 **15/09/2026**。前提条件：**corporate account holder (legal entity – PJ)**；每次查询最多 **5,000** 条交易。([Bradesco 流水手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_API_Saldos_Extratos_Portal_Ingles_V2.2.2.pdf))
- 余额：`GET https://openapi.bradesco.com.br/v1/fornecimento-saldos-contas/saldos`；流水：`GET https://openapi.bradesco.com.br/v1/fornecimento-extratos-contas/extratos`；参数 `agencia`、`conta`、`dataInicio`、`dataFim`（`DDMMYYYY`）、`tipo`（`cc`/`cp`）、`tipoOperacao`；支持 D-1、D0、未来、历史（最多 10 年，建议按 1 年分段）。([Bradesco 流水手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_API_Saldos_Extratos_Portal_Ingles_V2.2.2.pdf))
- 流水字段：`dataLancamento`、`numeroDocumento`、`valorLancamento`、`sinalLancamento`、`segundaLinhalLancamento`、`valorSaldoAposLancamento`、`tipoLancamento`、`codigoLancamento`、`descritivoLancamentoAbreviado`、`descritivoLancamentoCompleto` 等。**没有 `endToEndId`**；对手方只可能出现在 `segundaLinhalLancamento`（32 字符自由文本），例如 `"REM: EMPRESA PAGADOR 22/01"`。([Bradesco 流水手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_API_Saldos_Extratos_Portal_Ingles_V2.2.2.pdf))
- 认证：该 PDF 没有认证章节；Bradesco 平台统一用 OAuth 2.0 + mTLS、生产 A1 证书（门户 First steps 可证），但“该流水 API 具体用哪套”未在手册中逐字确认。([Bradesco First steps](https://developers.bradesco.com.br/documents/8a2e82cd96a2f2fe0196cb3013f65539))

**API Pix 认证细节（旧手册，仍与 BCB 要求一致）**

- OAuth 2.0 `client_credentials`，token endpoint `https://qrpix-h.bradesco.com.br/auth/server/oauth/token`；`Authorization: Basic base64(client_id:client_secret)`；`grant_type=client_credentials`；mTLS 用注册时提交的证书。([Bradesco 2.0.0](https://assets.bradesco/content/dam/portal-bradesco/pix/assets/docs/api_pix_200.pdf))
- 客户端证书必须由 PSP 或外部 CA 签发，**不接受自签**；Client_ID 绑定 CNPJ 或 CPF，只能访问该 CNPJ/CPF 名下的账户。([Bradesco 2.0.0](https://assets.bradesco/content/dam/portal-bradesco/pix/assets/docs/api_pix_200.pdf))

---

### 2.3 Banco do Brasil（BB）

**门户与产品**

- 门户：`https://www.bb.com.br/site/developers/`；技术文档在 `https://apoio.developers.bb.com.br/`（需登录/对本次出口 IP 报 “Erro no acesso”）。([BB 门户](https://www.bb.com.br/site/developers/), [BB 支持门户](https://apoio.developers.bb.com.br/apis/28))
- **API Pix v2**：页面标题 “API (v2) Pix”；描述“Realiza a configuração e gestão de QR Codes para recebimento via Pix, bem como a configuração e administração do Pix Automático”。资源：cobranças imediatas、cobranças com vencimento、Pix recebidos e devoluções、webhook（“mensageria ativa sobre liquidações”）、location。([BB API Pix](https://www.bb.com.br/site/developers/api-pix/))
- **对谁**：页面写“Qualquer negócio representado por uma Pessoa Jurídica que possuam chave Pix cadastrada e ativa no BB”；前提条件明确“Ser cliente BB pessoa jurídica”。**PF 不可用**。([BB API Pix](https://www.bb.com.br/site/developers/api-pix/))
- 端点路径没有在该页面逐条列出；按 BCB 标准为 `PUT /cob/{txid}`、`PUT /cobv/{txid}`、`GET /pix/{e2eid}`、`GET /pix`、`PUT /pix/{e2eid}/devolucao/{id}`、`PUT /webhook/{chave}`、`/loc`。([BCB OpenAPI](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml), [BB API Pix 资源列表](https://www.bb.com.br/site/developers/api-pix/))
- **认证**：FAQ 说 API 遵循 **FAPI**（Financial-Grade API，OpenID Foundation）并采用 **CIB Profile**；OAuth 2.0 授权；有多级权限/角色和审计。([BB API Pix](https://www.bb.com.br/site/developers/api-pix/))
- BB 平台要求 **A1 双向证书**（mutual TLS），证书由有效 CA 签发、不能自签、有效期大于 1 年；OAuth 与 mTLS 同时使用。([BB Pagamentos em Lote](https://www.bb.com.br/site/developers/api-pagamentos-em-lote/))
- 第三方集成商说 BB 还要求每个应用一个 `developer_application_key`，作为 `gw-dev-app-key` query 参数；homologação 主机 `oauth.sandbox.bb.com.br`、`api-pix.hm.bb.com.br`。这是间接来源，未在 BB 公开页逐字确认。([Intopays 对比](https://intopays.com/en/blog/pix-api-by-bank))
- **沙箱**：门户“Testes: Temos um ambiente exclusivo para testar nossas APIs”；“Acesse o Sandbox”。([BB 门户](https://www.bb.com.br/site/developers/), [BB Primeiros passos](https://www.bb.com.br/site/developers/primeiros-passos/))

**发送 Pix**

- **API Pagamentos em Lote v1**：资源包括“Transferências entre contas BB, TED, Doc e Depósito Judicial”和 **“Transferências via Pix para crédito em contas no BB e em outros bancos”**；还有“Consultas diversas sobre o status de um pagamento”和取消。([BB Pagamentos em Lote](https://www.bb.com.br/site/developers/api-pagamentos-em-lote/))
- 前提条件：**API exclusiva para Pessoa Jurídica**；要有有效的 **Convênio PAG**；要有 **A1 双向认证证书**；Portal Developers 注册。([BB Pagamentos em Lote](https://www.bb.com.br/site/developers/api-pagamentos-em-lote/))
- **没有 webhook**；是“发起 + 查询状态”，不是账户级已发 Pix 枚举。([BB Pagamentos em Lote](https://www.bb.com.br/site/developers/api-pagamentos-em-lote/))

**流水**

- **API Extratos v1**：查询 conta corrente 的 débitos/créditos 和 saldos parciais；前提条件 **“API exclusiva para pessoas jurídicas”**、“Possuir conta corrente ativa no BB”；只支持 conta corrente，不支持 poupança/PF；数据在线。([BB API Extratos](https://www.bb.com.br/site/developers/api-extratos/))
- **V2**：BB 通过 Parceiros 渠道宣布 V2，主要变化是 **CNPJ alfanumérico** 和 **“inclusão de identificador único dos lançamentos, evitando duplicidade nas integrações”**；V1 原定 2026-11-20 停用（另一篇 ACBr 帖子说 2026-11-13）。官方 API Extratos 页面在调研时仍标 “API (v1)”，说明门户文案滞后。([ACBr V2 公告](https://www.projetoacbr.com.br/forum/topic/92562-banco-do-brasil-disponibiliza-nova-api-extratos-v2/), [ACBr V1 到期帖](https://www.projetoacbr.com.br/forum/topic/95996-j%C3%A1-dispon%C3%ADvel-api-de-extratos-v2-do-banco-do-brasil-no-acbrextratoapi-v1-expira-em-13112026), [BB API Extratos](https://www.bb.com.br/site/developers/api-extratos/))
- **V2 的“唯一标识”是不是 Pix `endToEndId`？公开材料没有说。** 第三方连接器 Nekt 的 BB 页面说：BB 的流水行没有自带标识，Nekt 只能用账户、日期、来源行、批次、文档、历史、类型、符号、金额生成 `entry_key`；但同一页又列出 **`unique_transaction_id`**，注明 “Unique transaction identifier, filled in by the bank **from the next day on**”。这说明 V2 的唯一标识可能是 T+1 回填，且公开材料没有说它就是 E2E。结论：**不能假设是 E2E，也不能假设当天就有**。([Nekt BB 来源页](https://docs.nekt.com/sources/banco-do-brasil), [ACBr 公告](https://www.projetoacbr.com.br/forum/topic/92562-banco-do-brasil-disponibiliza-nova-api-extratos-v2/))
- 对手方：官方公开页没有字段字典；无法确认是否结构化返回姓名/CPF/CNPJ。([BB API Extratos](https://www.bb.com.br/site/developers/api-extratos/))

**费用**：门户明确“Grátis — Você não paga nada para acessar a nossa Plataforma”；API 的交易/合同费用没有公开。([BB 门户](https://www.bb.com.br/site/developers/))

---

### 2.4 Santander

**门户与产品**

- 门户：`https://developer.santander.com.br/`；API Library：`https://developer.santander.com.br/api-library`。([Santander 门户](https://developer.santander.com.br/))
- **Pix QR Code Generation**（产品页最终 URL `https://developer.santander.com.br/api/overview/pix-qr-code-generation`）：动态 QR Code、按列表/按日查询已收 Pix、Pix 退款、Call-back（webhook，QR Code 的即时支付确认）。([Santander Pix QR](https://developer.santander.com.br/api/visao-geral/pix-visao-geral))
- **Transfers by Pix**：按 DICT key（CNPJ/CPF、手机、邮箱、随机 key）、agency/account 或 QR Code 发起转账；文档结构包括 “Initiate a Pix Payment (POST)”、“Complete a Pix Payment (PATCH)”、“Queries (GET)”、“Webhook”。([Santander Transfers](https://developer.santander.com.br/api/overview/transfers-pix), [Santander 文档](https://developer.santander.com.br/api/user-guide/transfers-pix))
- **Balance and statement**：查询 Santander 及其他 Open Finance 共享机构的账户、余额、交易；“Accounts: Consult all Santander accounts and other institutions with sharing enabled by Open Finance, **linked to the CNPJ of the consultation**”；“Transactions: History of entries and exits with identification of value, description, and date.”。([Santander Balance](https://developer.santander.com.br/api/overview/balance-and-statement))
- **对谁**：PJ/CNPJ。QR 页面的公开介绍是“Connect your management system... receive by Pix”；生产凭证和 Pix key 必须属于同一 CNPJ（第三方集成文章）。官方 Balance 页直接写 CNPJ。([Santander Pix QR](https://developer.santander.com.br/api/visao-geral/pix-visao-geral), [Santander Balance](https://developer.santander.com.br/api/overview/balance-and-statement), [Kobana 集成说明](https://docs.banking.kobana.com.br/pt/artigos/8862304-como-receber-por-pix-pela-api-do-santander))

**API Pix（接收侧）端点**

- 官方 overview 确认功能；第三方集成文档给出具体路径：`PUT /api/v1/cob/{txid}`（创建/更新立即收款）；Homologação `https://trust-pix-h.santander.com.br/api/v1/cob/{txid}`；Produção `https://trust-pix.santander.com.br/api/v1/cob/{txid}`；请求体含 `calendario.expiracao`、`devedor`（CPF/CNPJ + nome）、`valor.original`、`chave`。([Kobana 集成说明](https://docs.banking.kobana.com.br/pt/artigos/8862304-como-receber-por-pix-pela-api-do-santander), [Santander Pix QR](https://developer.santander.com.br/api/visao-geral/pix-visao-geral))
- 页面还列了 “Receipt Inquiry”（按列表或按日查询）、“Pix Refunds”、“Call-back (webhook)”。([Santander Pix QR](https://developer.santander.com.br/api/visao-geral/pix-visao-geral))
- **Webhook 认证**：Santander 的 Pix 通知用 mTLS 签名；证书链在 **2026-01-28（homologação）** 和 **2026-02-11（produção）** 更新；校验方要在自己的验证服务器里加入完整链（Leaf、Intermediate、Root）。证书地址：`bundle-pixh.api.webhook.santander.com.br`（homologação）、`bundle-pix.api.webhook.santander.com.br`（produção）。([Santander webhook 证书公告](https://developer.santander.com.br/blog/generation-qrcode-webhook))

**发送 Pix**

- **Transfers by Pix** 是发送/发起：POST 发起、PATCH 完成、GET 查询、Webhook 通知。([Santander 文档](https://developer.santander.com.br/api/user-guide/transfers-pix))
- 它是“按 API 发起的转账”的查询/通知，不是“列出账户所有已发 Pix”。公开文档没有给出“按 e2e 枚举历史发送”的端点。([Santander Transfers](https://developer.santander.com.br/api/overview/transfers-pix))
- Webhook 的具体 payload 和触发条件在公开页面没有展开（文档需要登录/交互）；不能确认它是否覆盖 API 之外发起的 Pix。([Santander 文档](https://developer.santander.com.br/api/user-guide/transfers-pix))

**流水**

- **Balance and statement** 是 Open Finance 口径：Santander 账户 + 其他共享机构；只对 CNPJ；页面描述只有金额、描述、日期，**没有 `endToEndId`**，也没有结构化对手方字段。([Santander Balance](https://developer.santander.com.br/api/overview/balance-and-statement))
- Open Finance Brasil 的 Accounts API 本身没有 E2E 字段，只有机构定义的 `transactionId`；这与其他 lane 的结论一致。([Open Finance Accounts API 调研](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml), [pixhist 内部调研](/fast/scratch/pixhist/research/open-finance-accounts-api.md))
- 因此 Santander 的 “Balance and statement” **不能**作为 E2E 来源；最多做金额/日期/描述对账。

**认证**

- 官方博客明确：OAuth 2.0 + mTLS；数字证书由 **ICP-Brasil 认可的 CA** 签发，注册到开发者门户；证书生成 Client ID/Secret；token 请求是 `POST https://{host_santander}/auth/oauth/v2/token`，`grant_type=client_credentials`，`--cert /path/to/certificate.pem`；示例 `expires_in: 900`。([Santander 认证博客](https://developer.santander.com.br/blog/authentication-and-authorization-in-the-developer-portal))
- 文档导航还列有 “Access Token”、“OAuth 2.0”、“mTLS”、“Digital Certificate”，以及 “Payment Hub Onboarding”。([Santander 文档](https://developer.santander.com.br/api/user-guide/transfers-pix))

**费用**：门户没有公开 API 价格；PJ 的 Pix 交易费按套餐/ tariff 表，第三方文章引用 2021 年官方表“QR Code dinâmico R$ 6,54/transação”，已过时，不能当现价。([Santander 2021 tariff PDF](https://cms.santander.com.br/sites/WPS/documentos/arq-sxpj-cobranca-tarifas-pix/21-02-12_191138_lp-revisado-pix-textos-cobranca-tarifa-texto-corrido.pdf))

---

### 2.5 Caixa Econômica Federal

**门户现状**

- `https://developers.caixa.gov.br/` 在 2026-12-07 的 DNS 查询返回 **NXDOMAIN**（公共解析器 8.8.8.8/1.1.1.1 均无 A 记录），Wayback 也没有快照；没有找到可用的 Caixa 自助开发者门户。([DNS 查询](https://dns.google/resolve?name=developers.caixa.gov.br&type=A), [Wayback 查询](http://archive.org/wayback/available?url=developers.caixa.gov.br))
- 公开的技术入口是 Caixa 的企业产品页 **Pix Automático** 和两份 PDF：`api-pix-automatico-manual-tecnico.pdf`（v3.0）与 `documento-tecnico-convenio-pix-automatico.pdf`（v1.0.3，2025-12-15）。([Caixa Pix Automático](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Paginas/default.aspx))

**BCB API Pix（接收侧）**

- 手册标题是 **“API PIX AUTOMÁTICO — MANUAL TÉCNICO — Versão 3.0”**；它说 “A API do Pix Automático da Caixa segue os endpoints e os parâmetros definidos pelo BACEN”。([Caixa 手册](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))
- 明确列出的端点：`POST /rec`、`GET /rec/{idRec}`、`POST /solicrec`、`GET /solicrec/{idSolicRec}`、`POST /cob`、`GET /cob`、`PUT /cobv/{txid}`、`GET /cobv/{txid}`、`POST /cobr`、`GET /cobr`、`POST /locrec`。([Caixa 手册](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))
- 错误目录（§4.3）另外引用 BCB 标准的 **`GET /pix`**、**`GET /pix/{e2eid}`**、**`PUT /pix/{e2eid}/devolucao/{id}`**、**`PUT /webhook/{chave}`**、`GET/DELETE /webhook/{chave}`、`GET /webhook`，以及 `webhookrec`、`webhookcobr`。这说明底层是 BCB API Pix；但手册的正文示例只覆盖 Pix Automático 的 `/rec`、`/solicrec`、`/cob`、`/cobv`、`/cobr`，**没有给出 `GET /pix`/`webhook` 的完整请求响应示例**。([Caixa 手册](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))
- API host：Sandbox `https://api.caixa.gov.br:8443/sandbox/servicos-bancarios/requisicoes/pix-automatico`；Production `https://api.caixa.gov.br:8443/servicos-bancarios/requisicoes/pix-automatico`。([Caixa 手册](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))
- **对谁**：Convênio Pix Automático 面向 **Empresa/Governo**（PJ）；页面写“ideal para clientes Pessoa Jurídica”。([Caixa Pix Automático](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Paginas/default.aspx), [Caixa 技术文档](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf))
- **合约**：`Gerenciador Caixa` 或 agency；文档说“A contratação pode ser de forma digital, no Gerenciador CAIXA; ou na Agência da CAIXA”。([Caixa 技术文档](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf))

**认证**

- 手册：**OpenID Connect (OIDC) + OAuth 2.0**；`grant_type=client_credentials`；token endpoint Sandbox `https://logindes.caixa.gov.br/auth/realms/internet/protocol/openid-connect/token`，Production `https://loginservicos.caixa.gov.br/auth/realms/internet/protocol/openid-connect/token`。([Caixa 手册](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))
- **`apikey` header**：每个请求都要带，header 名就是 `apikey`；client_id/client_secret 由 Caixa 在合约后提供（GESAT/CO512 流程）。([Caixa 手册](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))
- Token：手册 §1.2.8 写 access token **15 分钟**、refresh token 30 分钟、session 最长 24 小时；但 §2.3.3 又说 token “geralmente em 1 hora”，两处矛盾，集成时按 15 分钟保守处理并实测。手册还禁止批量爆刷，建议设置 `http_user_agent`。([Caixa 手册](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))
- **手册没有要求 mTLS**；安全测试清单只写“Certificados válidos”，认证流本身是 OAuth2 + apikey。([Caixa 手册](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))

**发送 Pix / 流水**

- **没有发送 Pix API**；Pix Automático 是“收款/定期扣款”的 recebedor 侧服务。([Caixa Pix Automático](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Paginas/default.aspx))
- **没有公开的账户流水 API**；文档里的集成方式是 API、CNAB 750 文件或 Gerenciador Caixa；流水/对账走文件或 Gerenciador。([Caixa 技术文档](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf))
- Webhook：手册说 API 集成通过 Webhook 获得状态/清算通知；但具体已收 Pix 的 `/webhook/{chave}` 只在错误目录出现，正文没有展开。([Caixa 手册](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))

**费用**

- 按 **Tarifa do Convênio**，公开在 Caixa 的 Tabela 或签约时协商；文档明确“A CAIXA recebe a tarifa pela prestação do serviço, conforme tarifa do Convênio publicada na Tabela da CAIXA ou a negociada no momento da contratação”。没有公开的 API 单价。([Caixa 技术文档](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf))

---

## 3. 横向事实：API Pix 到底能做什么、不能做什么

### 3.1 端点全集（BCB 2.11.0-rc1）

BCB 官方 `bacen/pix-api` 当前 release 是 **2.11.0-rc1**；`openapi.yaml` 的路径包括：

`/cob`、`/cob/{txid}`、`/cobv`、`/cobv/{txid}`、`/lotecobv`、`/lotecobv/{id}`、`/loc`、`/loc/{id}`、`/loc/{id}/txid`、`/pix`、`/pix/{e2eid}`、`/pix/{e2eid}/devolucao/{id}`、`/webhook/{chave}`、`/webhook`、`/webhookrec`、`/webhookcobr`、`/webhookcob`、`/webhookcobv`、`/rec`、`/rec/{idRec}`、`/solicrec`、`/solicrec/{idSolicRec}`、`/cobr`、`/cobr/{txid}`、`/cobr/{txid}/retentativa/{data}`。([BCB openapi.yaml](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml), [repo](https://github.com/bacen/pix-api))

**没有** `/transferencia`、`/pagamento`、`/send` 之类的发送路径。发送是 PSP 自己的 payment API，或 Open Finance 的 payment initiation。([BCB openapi.yaml](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml))

### 3.2 Webhook 的真实覆盖范围

- `PUT /webhook/{chave}` 的描述：“Endpoint para configuração do serviço de notificações acerca de Pix recebidos. **Somente Pix associados a um txid serão notificados.**”
- 回调：`POST {$request.body#/webhookUrl}/pix`，触发条件是“um ou mais Pix associados a um txid forem recebidos... e desde que a chave associada ao Pix em questão esteja associada a um webhook cadastrado”。([BCB openapi.yaml](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml))
- 结论：**按 key 直接收到的、没有 txid 的 Pix 不会触发 webhook**；要补全只能 `GET /pix?inicio=...&fim=...` 轮询。Bradesco 手册把这一点写得更直白。([Bradesco 2.0.0](https://assets.bradesco/content/dam/portal-bradesco/pix/assets/docs/api_pix_200.pdf))

### 3.3 谁能用：PJ vs PF

| 银行 | 官方措辞 | PF？ |
|---|---|---|
| Itaú | “empresas correntistas do Itaú” | 否 |
| Bradesco | “corporate account holder (legal entity)” | 否 |
| BB | “Ser cliente BB pessoa jurídica”; “Qualquer negócio representado por uma Pessoa Jurídica” | 否 |
| Santander | “linked to the CNPJ”; 生产凭证与 Pix key 同一 CNPJ | 否 |
| Caixa | “Empresa/Governo”; “clientes Pessoa Jurídica” | 否 |

来源分别见 §2 各节的官方链接。BCB 规范要求 Client_ID 绑定 “CNPJ ou CPF”（所以标准层面不是绝对禁止 PF），但五家的商业产品都把 API Pix 放在 PJ 账户/企业套餐下。([Bradesco 手册引用 BCB](https://assets.bradesco/content/dam/portal-bradesco/pix/assets/docs/api_pix_200.pdf))

### 3.4 发送侧：四种模式

1. **银行付款 API（发起 + 按 id 查询）**：Itaú SISPAG、BB Pagamentos em Lote、Bradesco Pix Transferência、Santander Transfers by Pix。都要求 PJ、合同/凭证、mTLS；都不是账户级“已发列表”。
2. **按 E2E 查询**：Bradesco 明确 `GET /v1/spi/consulta/transferencia/{id}/{e2e}`，响应含 `e2e`、payer/receiver、`status`、`valor`；仅限该 API 发起的转账。([Bradesco Pix Transfer 手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_Pix_transfer%C3%AAncias_PORTA_V1.0.3_INGLES.pdf))
3. **Open Finance 支付发起**：Itaú PISP/IaaS 等；发起方不一定需要 ITP 牌照（Itaú BBA 方案），但同样不是“报告账户历史”。([Itaú PISP](https://devportal.itau.com.br/baas/catalog/home-product/p/pisp/))
4. **流水/对账单**：只能看到借方/贷方和描述，基本没有 E2E；不能替代发送侧。

### 3.5 流水 API 与 E2E

| 银行 | 流水 API | E2E？ | 对手方？ |
|---|---|---|---|
| Itaú | PJ 对账/流水（间接来源） | 未确认；无公开字段文档 | 未确认 |
| Bradesco | Balance and Statement v2.2.2 | **没有** | 只有 `segundaLinhalLancamento` 自由文本 |
| BB | API Extratos v1/V2 | 未确认；V2 “唯一标识”未命名 | 未确认 |
| Santander | Balance and statement（Open Finance/CNPJ） | 没有文档化的 E2E；Open Finance 标准本身没有 | 页面只说 value/description/date |
| Caixa | 无公开 API | 不适用 | 不适用 |

Bradesco 的流水手册是这五家里唯一给出完整字段表的；它的 `segundaLinhalLancamento` 示例 “REM: EMPRESA PAGADOR 22/01” 证明对手方只是自由文本，不能可靠拆出姓名/文档。([Bradesco 流水手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_API_Saldos_Extratos_Portal_Ingles_V2.2.2.pdf))

---

## 4. 认证与证书对比

| 银行 | OAuth 流 | mTLS | 证书 | Token TTL | 关键 host/端点 |
|---|---|---|---|---|---|
| Itaú | `client_credentials` | 是 | Itaú 动态签发（CSR → `sts.itau.com.br`）；或 e-CNPJ（间接来源） | 约 300s（间接来源） | `https://sts.itau.com.br/seguranca/v1/certificado/solicitacao`（间接来源） |
| Bradesco | `client_credentials`，token endpoint 用 Basic | 是 | 生产：受信任 CA 的 A1 公钥证书，≥2 个月；沙箱：自签 | `expires_in` 由响应给出 | `https://qrpix-h.bradesco.com.br/auth/server/oauth/token`（旧手册）；生产 `qrpix.bradesco.com.br` |
| BB | `client_credentials` + FAPI/CIB | 是 | A1 双向证书（有效 CA、不能自签、>1 年） | 由 OAuth 响应给出 | `oauth.bb.com.br`；沙箱 `oauth.sandbox.bb.com.br`（间接来源） |
| Santander | `client_credentials` | 是 | ICP-Brasil CA 签发，注册到门户 | 示例 `expires_in: 900` | `POST https://{host_santander}/auth/oauth/v2/token` |
| Caixa | `client_credentials`（OIDC） | **未文档化** | 没有要求客户端证书；用 `apikey` header + client_id/secret | access 15 min；refresh 30 min | `loginservicos.caixa.gov.br` / `logindes.caixa.gov.br` |

来源：[Itaú auth 页](https://devportal.itau.com.br/autenticacao-documentacao)、[OpenPix Itaú](https://developers.openpix.com.br/docs/bank-integrations/integration-itau-bank)、[Bradesco 手册](https://assets.bradesco/content/dam/portal-bradesco/pix/assets/docs/api_pix_200.pdf)、[Bradesco First steps](https://developers.bradesco.com.br/documents/8a2e82cd96a2f2fe0196cb3013f65539)、[BB Pagamentos](https://www.bb.com.br/site/developers/api-pagamentos-em-lote/)、[BB API Pix](https://www.bb.com.br/site/developers/api-pix/)、[Santander 认证博客](https://developer.santander.com.br/blog/authentication-and-authorization-in-the-developer-portal)、[Caixa 手册](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf)。

**证书轮换是持续成本**：Itaú 在门户首页公告“Atualize suas integrações / Evoluímos nossos padrões de segurança / baixe os certificados e acesse os novos endereços de conexão”；Santander 在 2026-01-28/02-11 更新 webhook 证书链；Bradesco 要求生产 A1 至少 2 个月有效。([Itaú 首页](https://devportal.itau.com.br/), [Santander webhook 公告](https://developer.santander.com.br/blog/generation-qrcode-webhook), [Bradesco First steps](https://developers.bradesco.com.br/documents/8a2e82cd96a2f2fe0196cb3013f65539))

---

## 5. 费用与接入对比

| 银行 | 门户/注册费 | API/交易费 | 合同前提 |
|---|---|---|---|
| Itaú | 未公开 | 未公开；商业谈判 | PJ 账户 + 客户经理/商业团队开凭证 |
| Bradesco | 门户注册免费；plans “Starting at 0.00” | 银行 Pix 交易费/套餐另计（未在 API 页列明） | PJ 账户；订阅 plan；生产 A1 证书 |
| BB | “Grátis” 访问门户 | 未公开；按 API/合同 | PJ 账户 + 有效 Pix key；部分 API 要 Convênio PAG |
| Santander | 未公开 | 未公开；PJ Pix tariff 按套餐（2021 表：动态 QR R$ 6,54/笔，已过时） | PJ/CNPJ + 证书；Payment Hub Onboarding |
| Caixa | 未公开 | Tarifa do Convênio（Tabela Caixa 或谈判） | Empresa/Governo + Convênio Pix Automático |

来源：[Bradesco plans](https://developers.bradesco.com.br/productDetails/8a2e97a5954934d101954e3b25bb36c2/version/19500611fe26477ea91db073bfafe499/plans)、[BB 门户](https://www.bb.com.br/site/developers/)、[Caixa 技术文档](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf)、[Santander 2021 tariff](https://cms.santander.com.br/sites/WPS/documentos/arq-sxpj-cobranca-tarifas-pix/21-02-12_191138_lp-revisado-pix-textos-cobranca-tarifa-texto-corrido.pdf)。

---

## 6. 沙箱与测试

| 银行 | 沙箱 | 备注 |
|---|---|---|
| Itaú | 有 | 首页说“ambiente seguro de sandbox”；API 详情页维护中 |
| Bradesco | 有 | `openapisandbox.prebanco.com.br`；Sandbox 可用自签证书；plans 0.00 |
| BB | 有 | 门户 “Testes/Sandbox”；homologação 主机与生产分开（间接来源） |
| Santander | 有 | “Choose between the sandbox test environment or production”；`trust-pix-h.santander.com.br` |
| Caixa | 有 | `logindes.caixa.gov.br`；`api.caixa.gov.br:8443/sandbox/servicos-bancarios/requisicoes/pix-automatico` |

来源见 §2 各节。沙箱数据是模拟的，不能假设其 E2E 的 ISPB/时间戳与生产一致；pixhist 的 receipt/parser 测试不要依赖沙箱 E2E 通过严格正则。

---

## 7. 未能从一手来源确认 / 明确存疑

1. **Itaú API 详情页的字段、端点、token TTL、动态证书流程**：`/baas/nossas-apis/...` 返回 200 但渲染出“门户维护、内容暂不可用”；`/nossas-apis/...`（不带 `/baas`）返回 502。OAuth2+mTLS 和动态证书的细节来自 OpenPix/Futura 等第三方，已在正文标注。([Itaú 维护页](https://devportal.itau.com.br/baas/nossas-apis/itau-ep9-api-regulatorio-pix-v2-externo/))
2. **Itaú 流水 API 是否返回 `endToEndId`/结构化对手方**：没有公开字段文档；“API de Conciliação de Conta Corrente PJ”来自行业 survey 和集成商帮助页，未在 Itaú 官方页面读到字段表。([Open Finance MCP survey](https://www.openfinancemcp.ai/blog/api-dos-bancos-extrato))
3. **BB API Extratos V2 的“唯一标识”字段名、是否 E2E、对手方字段**：官方页面仍标 v1，技术文档门户对本次 IP 报错；只有 ACBr 的转述和 Nekt 的 `unique_transaction_id`（T+1 回填）说法。不能据此设计 E2E。([ACBr](https://www.projetoacbr.com.br/forum/topic/92562-banco-do-brasil-disponibiliza-nova-api-extratos-v2/), [Nekt](https://docs.nekt.com/sources/banco-do-brasil))
4. **BB API Pix 是否也强制 A1**：API Pix 页面只说 FAPI/CIB；A1 双向证书是 Pagamentos em Lote 页面的明确要求。把 A1 套到 API Pix 是合理推断，但不是该页原文。([BB API Pix](https://www.bb.com.br/site/developers/api-pix/), [BB Pagamentos](https://www.bb.com.br/site/developers/api-pagamentos-em-lote/))
5. **Santander Transfers by Pix 的 webhook payload/触发范围**：文档导航有 “Webhook”，但公开页面没有展开；不能确认它是否覆盖 API 之外发起的 Pix，也不能确认 payload 是否含 `endToEndId`。([Santander 文档](https://developer.santander.com.br/api/user-guide/transfers-pix))
6. **Santander Balance and statement 的字段级 schema**：user-guide 页面在调研时停在 “Please, wait.”；overview 只给 value/description/date。不能确认是否有 `transactionId` 或对手方字段。([Santander Balance](https://developer.santander.com.br/api/overview/balance-and-statement))
7. **Caixa 是否真的向客户开放 `GET /pix` 和 `/webhook/{chave}`**：它们只出现在错误目录，正文端点列表没有；可能只是继承了 BCB 错误码文档，也可能是未展开的标准端点。需要合同/Swagger 确认。([Caixa 手册](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))
8. **Caixa 是否完全不使用 mTLS**：手册只描述 OAuth2 + apikey，没有 mTLS 章节；不能反证网关层没有其他证书要求。([Caixa 手册](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))
9. **Bradesco 流水 API 的认证**：v2.2.2 手册没有认证章节；平台统一 First steps 是 OAuth2+mTLS，但该产品是否完全一致未逐字确认。([Bradesco 流水手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_API_Saldos_Extratos_Portal_Ingles_V2.2.2.pdf))
10. **Bradesco 已发 Pix 的 webhook**：Pix Transfer 手册只在前提条件里说 “For functionalities involving webhook, have a digital certificate configured for mTLS”，没有 webhook URL/payload/订阅；不能确认它存在或覆盖范围。([Bradesco Pix Transfer 手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_Pix_transfer%C3%AAncias_PORTA_V1.0.3_INGLES.pdf))
11. **Itaú/BB/Santander/Caixa 的 API 价格**：没有公开价目；Bradesco 的 0.00 只是 usage plan 起始价，不等于交易免费。([Bradesco plans](https://developers.bradesco.com.br/productDetails/8a2e97a5954934d101954e3b25bb36c2/version/19500611fe26477ea91db073bfafe499/plans))
12. **PF 是否可能通过特殊合同拿到 API Pix**：五家公开页面都写 PJ；没有测试过线下/特殊合同。BCB 规范允许 CPF，但商业产品不公开支持。([Bradesco 手册](https://assets.bradesco/content/dam/portal-bradesco/pix/assets/docs/api_pix_200.pdf))

---

## 8. Implications for pixhist（必须做 / 不能做 / 要写进文档）

### 8.1 产品定位：不能承诺“银行 API = 全量 Pix 历史”

- **必须**把“银行 API 连接器”限定为 **PJ/CNPJ owner**，并在 `Account.connector` 的选择说明里写清楚：Itaú/Bradesco/BB/Santander 的 API Pix 需要企业账户、合同、mTLS 证书；Caixa 需要 Convênio Pix Automático。PF owner 不应看到这些连接器为“可用”，只能看到 `receipt`（以及未来合规的 Open Finance 合作路径）。
- **不能**在 UI/文档里说“接入银行 API 即可自动获得全部收付款”。API Pix 只有接收侧；发送侧没有账户级枚举；流水基本没有 E2E。([BCB OpenAPI](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml))

### 8.2 `bcb_pix_webhook` 连接器：必须补 `GET /pix` 轮询

- 当前合约的 `POST /v1/hooks/{ingest_token}/pix` 只接收 webhook body。BCB webhook 只通知**带 txid** 的 Pix；按 key 直接收款不会触发。([BCB OpenAPI](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml))
- **必须**为 `bcb_pix_webhook` 增加一个可选的“回填/轮询”模式：按 `GET /pix?inicio=<RFC3339>&fim=<RFC3339>` 拉取窗口内的已收 Pix，逐条转成 canonical ingest，`source` 仍可为 `bcb_pix_webhook` 或新增 `bcb_pix_poll`（需合约决定）。去重仍用 `(e2e_id, account_id)`。
- webhook body 到达后，若字段不全（很多银行只给 `endToEndId`/`txid`/`valor`/`horario`），**必须**再调 `GET /pix/{e2eid}` 补 `pagador`、`devolucoes` 等，再入库；不要只存 webhook 的最小字段。
- `PUT /webhook/{chave}` 是按 key 配置的；一个账户可能有多个 key。pixhist 的 `Account` 没有 key 字段，连接器配置需要额外保存“Pix key(s) → account”的映射（可在 connector config/JSON 里，不一定改合约）。

### 8.3 流水 API：不能作为 `pix` 的 E2E 来源

- Bradesco 流水明确没有 `endToEndId`；对手方只有 32 字符自由文本。BB V2 的“唯一标识”没有被命名为 E2E；Santander 的 Open Finance 流水没有 E2E；Itaú 未确认。([Bradesco 流水手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_API_Saldos_Extratos_Portal_Ingles_V2.2.2.pdf), [BB ACBr](https://www.projetoacbr.com.br/forum/topic/92562-banco-do-brasil-disponibiliza-nova-api-extratos-v2/), [Santander Balance](https://developer.santander.com.br/api/overview/balance-and-statement))
- **不能**把流水行硬塞进 `pix` 表并伪造 E2E；这违反合约的“identity is the real endToEndId, never minted by pixhist”。如果要做对账，应放在独立的 reconciliation 表/接口，不进入 `/v1/pix`、`/v1/log`、`/v1/export` 的 Pix 历史。
- 这也和 `statement-files.md` 的结论一致：OFX/CNAB/CSV 都没有 E2E，不能作为 `pix` 的 fallback。([pixhist statement-files 调研](/fast/scratch/pixhist/research/statement-files.md))

### 8.4 发送侧：Bradesco 是唯一可按 E2E 查的，但不能回填历史

- **可以**做一个可选的 `bradesco_transfer` 连接器：在 pixhist 里记录通过 Bradesco Pix Transfer API 发起的 `idtransacao`，然后 `GET /v1/spi/consulta/transferencia/{id}/{e2e}` 拿 `e2e`、payer/receiver、`status`、`valor`、`dataEfetivacao`，生成 `out` 条目。([Bradesco Pix Transfer 手册](https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_Pix_transfer%C3%AAncias_PORTA_V1.0.3_INGLES.pdf))
- **不能**承诺“导入过去所有已发 Pix”：手册没有列表端点；只能查已知 id。对历史数据，仍只能靠 comprovante 或用户手工提供。
- Itaú/BB/Santander 的付款 API 同理：发起时记录 + 按 id 查询；不要把它们当账户级发送流水。([Itaú Pix 产品页](https://devportal.itau.com.br/baas/catalog/home-product/p/pix/), [BB Pagamentos](https://www.bb.com.br/site/developers/api-pagamentos-em-lote/), [Santander Transfers](https://developer.santander.com.br/api/overview/transfers-pix))

### 8.5 解析器：兼容银行字段名差异

- Bradesco 回调表格写 `e2edId`，示例写 `endToEndId`；BCB 标准是 `endToEndId`；一些银行/聚合器用 `e2eId`。`/v1/hooks/.../pix` 的解析器**必须**接受 `endToEndId`、`e2eId`、`e2edId` 三种键，并校验 `^[ED][0-9]{8}[0-9]{12}[A-Za-z0-9]{11}$`。([Bradesco 2.0.0](https://assets.bradesco/content/dam/portal-bradesco/pix/assets/docs/api_pix_200.pdf), [BCB OpenAPI](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml))
- 退款：BCB 的 `devolucoes[]` 用 `rtrId`（`D…`），pixhist 合约也要求 `kind=refund`、`refund_of` 原 `E…`；不要把它当普通 `in`。([BCB OpenAPI](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml))

### 8.6 mTLS、证书轮换与反向代理

- 合约说“mTLS terminates at the reverse proxy”。对 Itaú/Bradesco/BB/Santander，这是必须的：客户端证书要按账户/银行配置，且会轮换（Itaú 2026 链更新、Santander 2026-01/02 链更新、Bradesco A1 至少 2 个月有效）。([Itaú 首页](https://devportal.itau.com.br/), [Santander webhook 公告](https://developer.santander.com.br/blog/generation-qrcode-webhook), [Bradesco First steps](https://developers.bradesco.com.br/documents/8a2e82cd96a2f2fe0196cb3013f65539))
- **必须**在文档里写：每个银行/账户的客户端证书、CA 链、过期时间、续期责任；webhook 端要校验银行客户端证书（不是只靠路径 token）。Caixa 是例外：它用 `apikey` header，没有文档化 mTLS，但也不能把路径 token 当唯一认证。([Caixa 手册](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))

### 8.7 费用与合同：不要写“免费”

- Bradesco plans 显示 0.00，但银行交易费/套餐另计；BB 只免费访问门户；Caixa 按 Tarifa；Itaú/Santander 未公开。**必须**在连接器说明里写“银行可能收取 Pix 交易费/月费，pixhist 不代收、不报价”。([Bradesco plans](https://developers.bradesco.com.br/productDetails/8a2e97a5954934d101954e3b25bb36c2/version/19500611fe26477ea91db073bfafe499/plans), [BB 门户](https://www.bb.com.br/site/developers/), [Caixa 文档](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf))

### 8.8 对合约的具体建议（不改合约，只记录）

1. `Account.connector` 的 `api`/`bcb_pix_webhook` 需要额外的 **connector_config**（银行、环境、client_id、证书引用、Pix key(s)、webhook 注册状态）。合约目前没有这个字段；建议在 `Account` 加可选 `connector_config`（JSON，不含 secret），或在 server 侧单独表。**这是合约变更，需 Main 决定。**
2. `source` 枚举目前是 `api | bcb_pix_webhook | open_finance | receipt`。如果要区分“webhook 实时”和“GET /pix 轮询”，需要新增 `bcb_pix_poll`，或复用 `bcb_pix_webhook` 并在 raw 里标注 `ingest_mode`。**合约变更，需 Main 决定。**
3. `/v1/agent` 的 manifest 应明确告诉 agent：银行 API 只覆盖 PJ/接收侧；PF 用户的历史主要来自 receipt；不要把 statement API 当 E2E 来源。([pixhist contract](/home/vgpnk/Projects/pixhist/docs/CONTRACT.md))

---

## 9. 来源清单（按银行）

**Itaú**
- https://devportal.itau.com.br/
- https://devportal.itau.com.br/baas/catalog/home-product/p/pix/
- https://devportal.itau.com.br/baas/catalog/home-product/p/pisp/
- https://devportal.itau.com.br/baas/nossas-apis/itau-ep9-api-regulatorio-pix-v2-externo/
- https://devportal.itau.com.br/baas/nossas-apis/itau-ep9-gtw-sispag-ext
- https://devportal.itau.com.br/baas/nossas-apis/itau-ep9-api-conciliacao-v1-externo
- https://devportal.itau.com.br/autenticacao-documentacao
- https://developers.openpix.com.br/docs/bank-integrations/integration-itau-bank（间接）
- https://futura.atlassian.net/wiki/spaces/SPT/pages/4458020865/Certificado+PIX+ITA+-+Passos+de+como+gerar+o+certificado（间接）
- https://www.openfinancemcp.ai/blog/api-dos-bancos-extrato（间接）

**Bradesco**
- https://developers.bradesco.com.br/
- https://developers.bradesco.com.br/documents/8a2e82cd96a2f2fe0196cb3013f65539
- https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/API_PIX_GERA%C3%87%C3%83O_DE_QR_CODE_INGLES_V1.1.1.pdf
- https://assets.bradesco/content/dam/portal-bradesco/pix/assets/docs/api_pix_200.pdf
- https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_Pix_transfer%C3%AAncias_PORTA_V1.0.3_INGLES.pdf
- https://assets.bradesco/content/dam/portal-bradesco/gestao-api-payments/Manual_API_Saldos_Extratos_Portal_Ingles_V2.2.2.pdf
- https://developers.bradesco.com.br/productDetails/8a2e97a5954934d101954e3b25bb36c2/version/19500611fe26477ea91db073bfafe499/docs/viewer/80f5c03a8de840a78854d33eb6a73ac6/0
- https://developers.bradesco.com.br/productDetails/8a2e97a5954934d101954e3b25bb36c2/version/19500611fe26477ea91db073bfafe499/plans

**BB**
- https://www.bb.com.br/site/developers/
- https://www.bb.com.br/site/developers/api-pix/
- https://www.bb.com.br/site/developers/api-extratos/
- https://www.bb.com.br/site/developers/api-pagamentos-em-lote/
- https://www.bb.com.br/site/developers/primeiros-passos/
- https://apoio.developers.bb.com.br/apis/28
- https://apoio.developers.bb.com.br/apis/80
- https://www.projetoacbr.com.br/forum/topic/92562-banco-do-brasil-disponibiliza-nova-api-extratos-v2/（间接）
- https://www.projetoacbr.com.br/forum/topic/95996-j%C3%A1-dispon%C3%ADvel-api-de-extratos-v2-do-banco-do-brasil-no-acbrextratoapi-v1-expira-em-13112026（间接）
- https://intopays.com/en/blog/pix-api-by-bank（间接）

**Santander**
- https://developer.santander.com.br/
- https://developer.santander.com.br/api-library
- https://developer.santander.com.br/api/visao-geral/pix-visao-geral
- https://developer.santander.com.br/api/overview/transfers-pix
- https://developer.santander.com.br/api/overview/balance-and-statement
- https://developer.santander.com.br/api/user-guide/transfers-pix
- https://developer.santander.com.br/blog/authentication-and-authorization-in-the-developer-portal
- https://developer.santander.com.br/blog/generation-qrcode-webhook
- https://docs.banking.kobana.com.br/pt/artigos/8862304-como-receber-por-pix-pela-api-do-santander（间接）
- https://cms.santander.com.br/sites/WPS/documentos/arq-sxpj-cobranca-tarifas-pix/21-02-12_191138_lp-revisado-pix-textos-cobranca-tarifa-texto-corrido.pdf（2021 价目，过时）

**Caixa**
- https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Paginas/default.aspx
- https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf
- https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf
- https://gerenciador.caixa.gov.br/empresa/
- DNS: `developers.caixa.gov.br` NXDOMAIN，2026-12-07（本机观察）

**BCB / 标准**
- https://github.com/bacen/pix-api
- https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml
- https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf
- https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml

---

## 10. 一句话给 Main

**五家银行都只能给 PJ 提供“接收侧 API Pix + mTLS 合同接入”，webhook 只覆盖带 txid 的收款；没有一家提供账户级全量已发 Pix；流水 API 基本没有 E2E（Bradesco 已确认没有）。pixhist 应把 `receipt` 作为 PF/通用主路径，把 `bcb_pix_webhook` 明确为“PJ + 带 txid 的收款”，并补 `GET /pix` 轮询；Bradesco Pix Transfer 只能做“API 发起的发送记录”，不能回填历史。**
