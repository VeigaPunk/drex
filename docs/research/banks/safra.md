# Banco Safra（COMPE 422 / ISPB 58160789）Pix 兼容性侦察

侦察日期：2026-12-07。范围：仅 Banco Safra（BCO SAFRA S.A.），以及与之直接相关的 Safra 集团实体。
仓库只读；本文件与 `safra.json` 为唯一产物。所有 URL 于 2026-12-07/08 抓取或探测。

---

## 0. 方法与证据等级

| 等级 | 含义 | 本文用法 |
|---|---|---|
| **observed** | 本次直接 HTTP/TLS 探测得到，可复现 | 主机存在、mTLS 行为、CA 列表、状态码与响应体 |
| **primary** | 机构官网、官方目录（BCB / Open Finance Brasil）、机构发布的 PDF/手册 | 身份、资费、Open Finance、对账单布局 |
| **third-party** | 已集成 Safra 的 ERP/网关/集成商文档，或二手目录 | 开通流程、凭据字段、产品能力 |
| **inference** | 由上述证据推导，未经官方文本确认 | 标注“推断”，并进入 Unverified |

已抓取的一手材料（本地 `/fast/scratch/drex/tmp/`，仅工作缓存，不作为交付物）：
- `tarifas_pf.pdf`（Nov/2026）、`tarifas_pj.pdf`（01/12/2026）
- `cc200.pdf`（Safra CNAB200 对账单布局，Produto 600）
- `cn240.pdf`（Febraban CNAB240 V10.9，Safra 官网下载页提供）
- `safra_manual_digital_v21.pdf`（Safra《Plataforma de Serviços Digitais — Cobranças》v2.1，2021，ACBr SVN 公开）
- `safra_oauth20.json`、`safra_cobrancas.json`（同上，Swagger）

---

## 1. 身份：实体、ISPB、客群

### 1.1 账户持有人实际打交道的实体

| 项目 | 值 | 来源 |
|---|---|---|
| 官方名称 | **BCO SAFRA S.A.**（法定名 `BANCO SAFRA S.A.`） | `server/data/participants.json` 第 3294 行；BCB Pix 参与者列表镜像 |
| ISPB | **58160789** | 同上 |
| CNPJ | **58.160.789/0001-28** | Pix 使用条款 PDF 首页；`api.pix.safra.com.br` 生产证书 `serialNumber=58.160.789/0001-28` |
| COMPE / 银行代码 | **422** | Safra CNAB200 布局（`BANCO 422`）；Citel/Athenas 集成文档 |
| 品牌 | Banco Safra（PF）、Safra Empresas（PJ） | safra.com.br 主导航；Open Finance 目录中的两个 authorisation server |

- Pix 使用条款：<https://www.safra.com.br/data/files/00/64/CE/01/54A2D710A7759BC7E03EF9C2/TERMOS%20E%20CONDICOES%20%20PIX%20-%20Safra%20-%2010.2011.pdf>（“O Banco Safra S/A … CNPJ … 58.160.789/0001-28”）
- 官网：<https://www.safra.com.br/>；PJ 落地页 <https://www.safra.com.br/pessoa-juridica.htm>

### 1.2 客群

- **个人（PF）与企业（PJ）都服务**。官网同时有 `pessoa-fisica` 与 `pessoa-juridica` 两条产品线；Pix 页面同时写“Para pessoas e empresas”（<https://www.safra.com.br/servicos/pix.htm>）。
- Open Finance 目录里同一注册号 `58160789000128` 下有三个 authorisation server，分别对应 **Banco Safra**（个人）、**Safra Empresas**（企业）、**Safra Financeira Veículos**（车贷）：
  - <https://data.directory.openbankingbrasil.org.br/participants>（JSON，按 `RegistrationNumber=58160789000128` 过滤）
  - 三个 realm：`.../auth/realms/SafraPF`、`.../auth/realms/SafraPJ`、`.../auth/realms/SafraFinanceira`（同一 JSON 的 `Issuer` 字段）

### 1.3 容易混淆的集团实体

| 实体 | 是否“银行账户” | 证据 |
|---|---|---|
| **Safra Financeira Veículos** | 否（车贷/融资），但在 Open Finance 目录中有独立 authorisation server | 上述 OF 目录 |
| **Safrapay**（收单） | 否。商户收单网关，有独立公开开发者门户；收款走商户号，不是银行账户 | <https://developers.safrapay.com.br/>；<https://developers.safrapay.com.br/guides/pagamento-pix> |
| **Banco J. Safra** | 集团内另一品牌，未出现在本地 Pix 参与者列表 | 官网导航；`participants.json` 仅一条 Safra 记录 |

> `server/data/participants.json` 中只有 **一条** Safra 记录（58160789）。Safrapay 不以独立 ISPB 出现在该列表；BCB 的 Pix 参与者页面是 JS 应用，无法直接抓取表格，故“Safrapay 是否有独立 ISPB”未确认（见 Unverified）。

---

## 2. Banco Central API Pix（收款侧）

### 2.1 是否提供、给谁

- **提供**。生产主机 **`https://api.pix.safra.com.br`** 真实存在，TLS 证书主体为 `O=BANCO SAFRA S A, CN=api.pix.safra.com.br, serialNumber=58.160.789/0001-28`（observed，`openssl s_client`）。
- 集成商侧证据：
  - Citel（ERP）自 2026-01 起集成“API PIX do Banco Safra (422)”，用银行提供的证书与凭据签发动态 QR 并自动对账：<https://documentacao.citelsoftware.com.br/417904-integracao-pix-api-banco-safra-versao-30-74-150-81-versao-30-74-150-doc-46/>
  - Kobana 网关：Safra 的 Pix 收款连接需要 **Client ID + Client Secret + 数字证书**；环境可选“生产/ homologação”：<https://docs.banking.kobana.com.br/pt/artigos/8886365-como-ativar-a-conexao-via-api-com-o-banco-safra>
  - Kobana 产品更新：“Gere Pix junto ao Banco Safra … criar, cancelar, alterar e consultar cobranças via Pix”：<https://headwayapp.co/kobana-updates/gere-pix-junto-ao-banco-safra-286843>
- **客群：企业账户（PJ）**。理由（推断，证据见下）：
  - Safra 的 API 平台手册面向 PJ，支持渠道是“Central de Suporte Pessoa Jurídica”（`safra_manual_digital_v21.pdf` 第 3 节）。
  - 所有公开集成案例（Citel、Athenas、Kobana、ACBr 论坛）都是企业 ERP/收款场景。
  - PF 的 Pix 在官网只引导到 App（“Em nossos aplicativos oficiais”），见 <https://www.safra.com.br/servicos/pix.htm>。
  - **MEI / PF 能否申请未找到任何官方说明** → 见 Unverified。

### 2.2 如何拿到凭据（公开可见的步骤）

公开资料一致指向“找银行/客户经理”，没有自助开发者门户：

1. 联系客户经理 / Cash Management / Central de Suporte PJ，申请 API 合同与凭据。
   - Kobana：“contate o banco e solicite as credenciais necessárias, que podem variar por operação … Para fazer operações de recebimento por Pix, você vai precisar de Client ID, Client Secret e de um certificado digital.”（同上 Kobana 文档）
   - Citel：“realizar o upload dos certificados digitais e credenciais fornecidas pelo banco”（同上 Citel 417904）。
   - Athenas（boleto API，同一 Plataforma de Serviços Digitais）：需要 `ClientID`、`Client_Secret (Password)`、`UserName`，均由银行提供：<https://www.athenas.com.br/faq/manual-configuracao-homologacao-api-banco-safra>
2. 银行签发/登记客户端证书（Pix 走 mTLS，见 2.4）。
3. 在 ERP/网关里选择“生产”或“homologação”环境并填入凭据（Kobana 文档；Citel 的 `CFG_HOMPIX` 开关）。
4. 银行侧开通后即可调用；无公开的“注册应用 → 自助发凭据”流程。

补充：Safra 的旧版《Plataforma de Serviços Digitais — Cobranças》手册（v2.1，2021，ACBr SVN 公开）描述了同一平台的 boleto API：`POST https://api-hml.safranegocios.com.br/gateway/v1/oauth2/token`，`grant_type=password`，token 有效期 **6 分钟（360 秒）**，请求头要求 `Safra-Correlation-ID`，沙箱在主机名加 `-hml`，生产去掉：
- 手册 PDF：<https://svn.code.sf.net/p/acbr/code/tools/Bancos/Recebimento/422-Safra/WebServices/ManualIntegracaoDigital%20v2.1.pdf>
- OAuth Swagger：<https://svn.code.sf.net/p/acbr/code/tools/Bancos/Recebimento/422-Safra/WebServices/swaggers/OAuth20.json>（server `https://api.safranegocios.com.br/gateway/oauth2`，path `/token`）

> **注意**：以上是 **boleto 平台**（`api.safranegocios.com.br`），与 **Pix 平台**（`api.pix.safra.com.br`）不是同一主机、也不是同一认证模型。不要把 password grant/6 分钟 token 直接套到 Pix 上。

### 2.3 官方文档与可达性（重要发现）

- 银行侧的 Pix 收款手册确实存在：**《Manual_API de Recebimento Pix Safra_V2.18 jan26 com fase HML e PRD.pdf》**（文件名与发布语境表明是银行手册，但无法直接核验封面/正文），2026-02-06 由用户在 ACBr 论坛发布（主题 2026-01-27 创建）：
  - 主题：<https://www.projetoacbr.com.br/forum/topic/89847-acbr-8867-cria%C3%A7%C3%A3o-do-pix-banco-safra/>
  - 附件：<https://www.projetoacbr.com.br/forum/applications/core/interface/file/attachment.php?id=143925&key=c95af340351186f3e37ab07a493543ce>
  - 实测：附件返回 HTML 权限页，标题 **“Desculpe, você não tem permissão para isso!”**（需登录/无下载权限），PDF 无法取得。
- 同一主题里，2026-08-20 有人贴出私有的 `ACBrPIXPSPSafra.pas`（附件 id=157074），同样被权限拦截；ACBr 官方在 2026-04-09 回复该 PSP“Ainda em backlog”，截至 SVN 最新修订（r49610，changelog 2026-10-27）`Fontes/ACBrPIXCD/` 中仍无 Safra 单元：
  - 目录：<https://svn.code.sf.net/p/acbr/code/trunk2/Fontes/ACBrPIXCD/>
  - changelog：<https://svn.code.sf.net/p/acbr/code/trunk2/Fontes/ACBrPIXCD/ACBrPIXCD-change-log.txt>

**结论**：Safra 的 Pix API 文档是“有，但不公开”，只能通过银行合同取得。这是本次侦察最重要的摩擦点。

### 2.4 mTLS 与证书（observed，强证据）

对 `https://api.pix.safra.com.br/pix/v2/cob` 的无凭据请求：

```
HTTP/2 401
content-type: application/json

{"error":"invalid_client", "reference_id":"0.ec91002.…", "mtls_status": "missing"}
```

带自签客户端证书再请求：

```
HTTP/2 401

{"error":"invalid_client", "reference_id":"0.ec91002.…", "mtls_status": "self signed cert"}
```

TLS 握手时服务器发送 `CertificateRequest`，可接受的客户端证书 CA（`openssl s_client` 的 “Acceptable client certificate CA names”）包含：

- **Safra 内部 CA**：`DC=br, DC=com, DC=safra, CN=Safra C1`、`DC=br, DC=com, DC=safra, CN=Safra SV C3`
- **ICP-Brasil 链**：`AC SAFEWEB CD`（及其下级 `AC LINK CD`、`AC SAFETECH CD`、`AC REDE IDEIA CD`、`AC PLANO DIGITAL CD` 等）、`AC VALID v5` 系列（`AC CERTBANK`、`AC SIC BRASIL`、`AC SIG BRASIL`、`AC VALID PLUS v5` 等）、`AC SyngularID Multipla`
- **商业 CA**：Soluti（`Soluti V2 GR46 OV TLS CA 2025`）、GlobalSign（`Root R46`、`RSA OV SSL CA 2018`、`Root CA - R3`）、DigiCert（`Global G2 TLS RSA SHA256 2020 CA1`、`Global Root G2`、`GeoTrust TLS RSA CA G1`）、`X9 Financial PKI - RSA 4096 ICA`

→ **生产要求双向 TLS（mTLS）**。网关通告的可接受客户端 CA 同时包含 **ICP-Brasil 链**（对应 e-CNPJ/e-CPF 等 CD 证书）和 **Safra 内部 CA**；这说明两类证书都在技术白名单内，**但实际接受哪一类、是否按 CNPJ/CPF 绑定，由银行合同与证书注册决定**（公开文档未确认）。

### 2.5 沙箱 / homologação

- 主机 **`https://api-pix-hml.safra.com.br`** 存在，TLS 证书同为 `O=BANCO SAFRA S A`，CN 为该主机名（observed）。
- 该 HML 主机握手时只接受 **Safra 自己签发的 CA**：`CN=Safra C2`、`DC=br,DC=com,DC=safra,CN=Safra SV C3`。→ 沙箱证书由银行签发，不能用 ICP-Brasil 证书。
- 无有效证书时，HML 对任意路径（`/pix/v1/cob`、`/pix/v2/cob`、`/pix/v1/pix`、`/oauth/token`、不存在的路径）都返回 **HTTP 200 + `{}`**（Akamai 边缘占位，`mtls-status: missing`）——**不能用它验证路径或响应结构**。
- 旁证：Citel 的 `CFG_HOMPIX`（“PIX configurado para uso em ambiente de homologação?”）；Kobana 连接可选“produção ou homologação”；ACBr 手册标题含 “com fase HML e PRD”。
  - <https://documentacao.citelsoftware.com.br/417904-integracao-pix-api-banco-safra-versao-30-74-150-81-versao-30-74-150-doc-46/>
  - <https://docs.banking.kobana.com.br/pt/artigos/8886365-como-ativar-a-conexao-via-api-com-o-banco-safra>

**结论：sandbox = 有（HML），但只能由持 Safra 签发证书的合同客户使用；公开不可测。**

### 2.6 OAuth scopes

- **unknown**。官方手册被登录墙挡住，公开页面与集成商文档均未列出 scope。
- BCB 标准 Pix 收款 API 的 scope 集合（`cob.read`、`cob.write`、`cobv.read`、`cobv.write`、`webhook.read`、`webhook.write`、`pix.read`、`pix.write`、`payloadlocation.read/write`、`lotecobv.read/write`）见 BCB 规范：<https://github.com/bacen/pix-api>、<https://bacen.github.io/pix-api/>。**Safra 是否原样实现未确认。**

### 2.7 Webhook：注册、认证、重试、payload 偏差

| 问题 | 结论 | 证据/说明 |
|---|---|---|
| 是否支持 webhook | **yes（中等置信）** | Kmee 对比表给 Safra 标 “Webhook PIX: sim”（<https://kmee.com.br/blog/comparativo-apis-bancarias-erp-brasil-2026/>）；Citel 的流程是“aguardar a validação automática do pagamento via API”（<https://documentacao.citelsoftware.com.br/417904-integracao-pix-api-banco-safra-versao-30-74-150-81-versao-30-74-150-doc-46/>）；Kobana 提供 Safra 的 Pix 收款连接（产品存在，但是否依赖 webhook 未公开）。**没有官方文本可引用**，故为中等置信。 |
| 注册方式 | **unknown** | BCB 标准是 `PUT /webhook/{chave}`（`{"webhookUrl":…}`）；Safra 手册未公开。`api.pix.safra.com.br/pix/v2/webhook/...` 在无证书时统一 401，无法判断路径是否存在。 |
| 回调如何认证 | **unknown** | 生产侧 mTLS 是“客户端 → Safra”，与“Safra → 你的回调地址”是两件事。没有公开说明是否用 mTLS、IP allowlist、header token、HMAC 或两者组合。 |
| 重试 | **unknown** | 无公开说明。 |
| 回调 body 与标准 `{"pix":[{endToEndId,valor,horario,txid?,chave?,infoPagador?,devolucoes?}]}` 的偏差 | **unknown** | 手册未公开；无法确认字段改名、额外字段或信封差异。 |
| 已知的“响应体偏差”（非 webhook） | **已证实**：Safra 的 boleto-Pix 接口 **不返回 TX_ID，也不返回 EMV/BR Code**，集成商必须自己生成 | Citel 426385（2026-07-22）：“Como o endpoint da API não retorna o TX_ID, ele passou a ser gerado pelo próprio Autcom” <https://documentacao.citelsoftware.com.br/426385-pagamento-via-pix-qr-code-no-boleto-do-safra-versao-30-74-111-181-versao-30-74-111-doc-32/>；ACBr 论坛（2024-05-14）：“O banco safra não disponibiliza o EMV no retorno da API” <https://www.projetoacbr.com.br/forum/topic/77775-gera%C3%A7%C3%A3o-do-emv-banco-safra-boleto-pix/>。同一帖显示 Safra 的动态 QR 基址是 `pix.safra.com.br/qr/c/cobv/{TXID}`（本次实测该主机对任意路径返回 `{}`，疑似已下线或边缘占位）。 |

> 对 DREX 的含义：即使拿到 Safra 的 `cob`/`cobv` 响应，也可能缺 `txid`/EMV；二维码要自行按 BR Code 生成。这是与“标准 BCB 响应”的实质差异（至少在 boleto-híbrido 场景）。

### 2.8 收款列表 `GET /pix`

- **unknown**。BCB 标准定义了 `GET /pix?inicio=&fim=`（按时间窗分页、最大窗口受规范限制），见 <https://github.com/bacen/pix-api>。
- Safra 的 `GET /pix` 是否存在、最大窗口、保留期，均需手册确认；公开渠道无任何说明。
- 现有集成商（Citel/Kobana）的公开文案只描述“收款自动确认”，没有描述历史拉取。

---

## 3. 账户持有人发出的 Pix

### 3.1 银行自有 API：未发现“发送/历史”能力

- Safra 公开可证的 API 家族是 **Recebimento（收款）**：手册标题即 “Manual_API de **Recebimento** Pix Safra”；Citel/Kobana/Athenas 的公开文档全部是“收款/开票/对账”。
- 第三方目录对 Safra 的记录是：`API de Cobrança (boleto) 🔒`、`API Pix 🔒 (client_id + client_secret + certificado digital)`、`saldo e extrato 🔒`、**`pagamentos e transferências ⛔`**、`DDA ⛔`：
  - <https://maxwbh.github.io/cobranca-api/development/servicos-online-por-banco.html>（“422 · Safra”一节）
- 结论（推断）：**没有面向账户持有人的“发出 Pix”API 或发送状态 webhook**；要拿到“自己发出的 Pix”的 e2e，只能靠收据/对账单。

### 3.2 唯一带 `endToEndId` 的“发出 Pix”路径：Open Finance Payments API

Safra 在 Open Finance 目录中同时挂了 **payments-pix v5.0.0**，个人（SafraPF）与企业（SafraPJ）两个 realm 都有：

| 方法 | 端点 | 来源 |
|---|---|---|
| POST | `https://api-mtls.safra.com.br/open-banking/payments/v5/pix/payments` | OF 目录（同上） |
| GET | `https://api-mtls.safra.com.br/open-banking/payments/v5/pix/payments/{paymentId}` | 同上 |

- 该 API 的响应/请求模型含 **`endToEndId`**：OF Brasil Payments 5.0.0 规范 <https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_payment_initiation_-_open_finance_brasil/5.0.0.yaml>（`endToEndId` 出现 19 次，含 `paymentId` 必须不同于 `endToEndId` 的约束）。
- **限制（关键）**：
  1. 只有持牌 **iniciador（ITP）** 才能在用户 consent 下调用；DREX 作为个人数据聚合器不能用。
  2. 只覆盖“通过该 API 发起”的支付，**不是**账户持有人在 App 里自己发的 Pix 历史。
  3. **没有 list 端点**：只能按 `paymentId` 查单笔；规范里没有 `GET /pix/payments` 集合查询。
  4. **没有 webhook**：5.0.0 规范里 payments 是轮询 `GET .../{paymentId}`，无回调注册端点。
- 因此 JSON 中 `sent_pix.api=yes` 指的就是这条 OF 路径，**不代表** DREX 可以直接用它读用户已发出的 Pix。

### 3.3 能否列出历史发出的 Pix

- **不能**（对已证实的 API 而言）：OF payments 只有单笔查询；银行自有 API 未见发送/历史端点。
- 银行侧的历史只能通过 **对账单**（OF accounts / OFX / CNAB）或 **收据** 获得，而这两者都不保证带 e2e（见第 4、5 节）。

---

## 4. 对账单（extrato）API

### 4.1 Open Finance Accounts API（已证实，唯一公开的“对账单 API”）

Safra 在 OF 目录中 `accounts` 家族 **v2.5.1 / Active**，PF 与 PJ 两个 realm 都有：

| 端点 | 说明 |
|---|---|
| `GET https://api-mtls.safra.com.br/open-banking/accounts/v2/accounts` | 账户列表 |
| `GET …/accounts/{accountId}` | 账户详情 |
| `GET …/accounts/{accountId}/balances` | 余额 |
| `GET …/accounts/{accountId}/transactions` | 交易，**最多过去 12 个月**（OF 规范） |
| `GET …/accounts/{accountId}/transactions-current` | 近期交易，**最多过去 7 天**（OF 规范） |
| `GET …/accounts/{accountId}/overdraft-limits` | 透支额度 |

来源：<https://data.directory.openbankingbrasil.org.br/participants>（Safra 的 `ApiResources`）；字段与窗口定义见 OF Accounts 2.5.1 规范 <https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml>。

**字段层面（对 DREX 最关键）**：
- **没有 `endToEndId`**。OF Accounts 从 1.0.0-rc6.5 到 2.5.1 都没有该字段（仓库已有研究：`docs/research/open-finance-accounts-api.md` §4.2）。
- 唯一事务标识是 `transactionId`（机构自定义，不保证等于 e2e）。
- 对手方：`partieCnpjCpf`（条件必填）、`partiePersonType`、`partieCompeCode`、`partieBranchCode`、`partieNumber`、`partieCheckDigit`、`codeISPB`；**没有对手方姓名、没有 Pix key**。
- 方向：`creditDebitType ∈ {CREDITO, DEBITO}`；Pix 只能靠 `type = "PIX"` 识别。

### 4.2 银行自有 extrato API

- **未公开**。第三方目录称 Safra 有 “saldo e extrato 🔒”（<https://maxwbh.github.io/cobranca-api/development/servicos-online-por-banco.html>），但没有端点、字段或文档可查。
- 可确认存在的是 **文件对账单**（不是 API）：
  - **OFX**：Citel 记录 Safra 的 OFX 对账单在描述一笔 Pix 时使用 **两个连续的 `<MEMO>` 标签**，第二个 `<MEMO>` 是付款人姓名；Citel 改为拼接两者，示例 “PIX RECEBIDO – Marcos Paulo Odilo Santana”：
    <https://documentacao.citelsoftware.com.br/391641-concatenacao-do-historico-na-importacao-de-extrato-ofx-do-banco-safra-versao-30-74-150-58-versao-30-74-150-doc-46/>
  - **CNAB200（Produto 600）对账单布局**：字段含 `NÚMERO DO DOCUMENTO`（9 位）、`IDENT. CNPJ/CPF`、`IDENT FAVOREC./REMET.`（62 字符）、`DATA CONTÁBIL`；但布局注释明确“Informações serão apresentadas somente para lançamentos do tipo TED e DOC (débito/crédito)”——**Pix 行的对手方姓名/文档不保证有**，更没有 e2e：
    <https://www.safra.com.br/data/files/33/23/6B/13/3451971028EDDE77E03EF9C2/Leiaute%20de%20Arquivos%20-%20Conta%20Corrente%20200.pdf>
  - **CNAB240**：Safra 官网 Cash Management 下载页提供的 Febraban 240 V10.9 布局；其中 `Segmento J-52` 有 `Chave PIX/URL` 与 `TXID`，`Segmento Y-04` 有 `TXID`/`Chave PIX`——这些字段用于 **发送/开票**，不是对账单回执的 e2e：
    <https://www.safra.com.br/data/files/88/B0/1D/5B/F40F09108C3282097FFDF9C2/Layout%20padrao%20CNAB240%20V%2010%2011%20-%2021_08_2023.pdf>
- 资费表里 “Extrato Disponível em arquivo - Conciliação Bancária” = **R$ 5,40**（PJ，01/12/2026）：<https://www.safra.com.br/external-files/servicos/pessoa-juridica/conta-corrente/tabela-de-tarifas-pj.pdf>

### 4.3 谁可以用

- OF Accounts：需要 **持牌 receptor/transmissor + 用户 consent**；个人与企业都能授权（SafraPF / SafraPJ 两个 realm）。
- 文件对账单：企业账户（Cash Management / Internet Banking PJ）可导出 CNAB（Safra 官网提供布局），OFX 也有第三方集成案例；**个人渠道能否导出 OFX 未确认**（Safra 的 “Extrato em arquivo” 是 PJ 资费项，Citel 案例未说明账户类型）。

---

## 5. 收据（comprovante）

### 5.1 分享形式

- Safra Pix FAQ（页面仍在线）：“Ao concluir uma transação, **um comprovante é gerado e pode ser compartilhado**, assim como os demais comprovantes existentes hoje no aplicativo.”
  <https://www.safra.com.br/servicos/pix.htm>
- 这说明收据在 App 内生成并可走系统分享；**具体是 PDF（带文本层）、图片还是纯文本，公开资料没有说明** → `unknown`。
- 同页还写“Neste primeiro momento, o Safra disponibilizará o Pix apenas nos aplicativos para celular”（2021 年上线时的话术，可能已过时），说明 PF 的 Pix 以 App 为主。

### 5.2 收据的电子邮件/协议号服务

Safra 有一个独立的 “Comprovantes” 服务页：

> “O Safra disponibiliza aos seus clientes o serviço de envio de comprovantes de operações financeiras diretamente pelo Safra Internet Banking. Nas operações de **DOC/TED, Transferência e Pagamento de Boleto** é possível enviar uma mensagem eletrônica ao favorecido, contendo o **número de protocolo** da operação. Para que o favorecido visualize o comprovante, basta informar o número recebido por e-mail no campo abaixo.”

来源：<https://www.safra.com.br/servicos/comprovantes.htm>

- 这是“付款人主动把协议号发给收款人，收款人上网查看”的流程，**不是银行自动把 Pix 收据邮件发给账户持有人**。
- 列表里 **没有 Pix**（只列 DOC/TED、Transferência、Pagamento de Boleto），页面可能早于 Pix 或未更新。
- → `emails_receipt` 对 Pix 记为 **unknown**；对 DOC/TED/Transferência/Boleto 可确认存在“协议号 + 在线查看”的分享机制。

### 5.3 E2E 在收据上的标签

- **unknown**。没有找到任何公开的真实 Safra Pix 收据样本（PDF、截图或帮助中心示例）。
- 已尝试：Safra 官网/FAQ/帮助中心（sitemap 96 页，无收据示例）、Safra “Comprovantes” 验证页、Bing 图片/网页检索、Scribd、Play Store 截图 OCR、App 前端 JS（被 Akamai 混淆，取不到模板）。
- 结论：在以下位置均未发现公开样本：<https://www.safra.com.br/servicos/pix.htm>、<https://www.safra.com.br/servicos/comprovantes.htm>、<https://www.safra.com.br/sitemap-atendimento-institucional.xml>（96 个页面，无收据示例）。因此 `sample_published = no`，`e2e_label = unknown`。
- 对 DREX 的含义：**不能凭现有资料写 Safra 收据解析器**；需要一个真实样本（用户提供或从 App 导出）后再定标签。

### 5.4 已知的收据/对账替代物

- OFX 对账单的 `PIX RECEBIDO` + 第二个 `<MEMO>`（付款人姓名）——见 4.2，Citel 文档。
- CNAB200 对账单的 `NÚMERO DO DOCUMENTO`（9 位）、`IDENT. CNPJ/CPF`、`IDENT FAVOREC./REMET.`——但仅对 TED/DOC 保证。
- 这些都不含 e2e。

---

## 6. Open Finance

### 6.1 是否为数据发射方（data transmitter）

**是。** Open Finance Brasil 官方目录中，`BCO SAFRA S.A.`（注册号 58160789000128）状态 Active，`accounts` 家族 **v2.5.1 Active**，PF（`SafraPF`）与 PJ（`SafraPJ`）都有：

- `accounts` v2.5.1（`/accounts`、`/{accountId}`、`/balances`、`/transactions`、`/transactions-current`、`/overdraft-limits`）
- `consents` v3.3.1
- `customers-personal` / `customers-business` v2.3.0
- `credit-cards-accounts`、`loans`、`financings`、`unarranged-accounts-overdraft`、`funds`、`variable-incomes`、`treasure-titles`、`bank-fixed-incomes`、`credit-fixed-incomes`、`exchanges`、`credit-portability` 等
- `payments-pix` v5.0.0、`payments-pix-recurring-payments`、`payments-pix-recurring-payments-automatic`、`payments-consents`、`payments-recurring-consents`、`enrollments`

来源：<https://data.directory.openbankingbrasil.org.br/participants>（按注册号过滤）。
注意：目录里的认证状态是 `Self-Certified`，`CertificationExpirationDate` 为 **07/10/2023**（未更新），说明其 OF 认证信息陈旧，但不影响 API 处于 Active。

### 6.2 哪些聚合商/开发者 API 把它列为支持

| 聚合商 | 是否列出 Safra | 证据 | 等级 |
|---|---|---|---|
| **Openi** | **是**（首页“integrações/bancos”logo 列表含 `Safra`，`/images/bancos/safra-of.svg`） | <https://openi.com.br/> | primary（对方官网，observed HTML） |
| **Klavi** | 是（第三方目录 Open Banking Tracker 把 Klavi 列为 Safra 的 6 家聚合商之一） | <https://www.openbankingtracker.com/provider/banco-safra-sa> | third-party |
| GoCardless / Salt Edge / Lunch Flow / Synci / Zenith | 同上（Open Banking Tracker 列出） | 同上 | third-party |
| **Belvo** | 未确认。Belvo 的机构列表页/API 需要登录；2022 年的 PJ 覆盖博文只列 Inter、BB、Sicoob、Bradesco 等，未提 Safra | <https://belvo.com/pt-br/blog/cobertura-bancos-pj-brasil/> | 未确认 |
| **Pluggy** | 未确认。`api.pluggy.ai/institutions` 返回 403（需 API key），官网无公开机构清单 | <https://api.pluggy.ai/institutions?country=BR> | 未确认 |
| **Celcoin** | 未确认。公开文档首页无机构清单，未检出 Safra | <https://developers.celcoin.com.br/docs> | 未确认 |
| **Organizze**（非开发者 API，OF 消费方） | **否**：其“Conexão Bancária”支持的银行列表不含 Safra | <https://ajuda.organizze.com.br/hc/pt-br/articles/34229891699475-O-que-%C3%A9-a-Conex%C3%A3o-Banc%C3%A1ria-no-Organizze> | primary（负面证据） |

> 结论：**Openi 明确列 Safra**；Klavi 等只在二手目录出现；Belvo/Pluggy/Celcoin 未能证实。DREX 若走聚合商，需逐个签约确认。

---

## 7. 成本与摩擦（公开可查）

### 7.1 交易资费（PJ，vigência 01/12/2026）

来源：<https://www.safra.com.br/external-files/servicos/pessoa-juridica/conta-corrente/tabela-de-tarifas-pj.pdf>

| 项目 | 资费 |
|---|---|
| Recebimento via QR Code PIX（每笔） | **1,3% do valor，Mín. 1,50 / Máx. 150,00** |
| Recebimento via QR Code PIX via Credenciadora SafraPay（POS/TEF/Ecommerce） | **1,99% do valor，Mín. 0,90** |
| Transferência Pix（付款，输入银行数据或 chave） | **1,45% do valor，Mín. 1,75 / Máx. 9,90**（另一张表：**0,9%，Mín. 1,50 / Máx. 5,90**，按套餐不同） |
| PIX Automático（Cadastro / Agendamento / Liquidação / Cancelamento） | **R$ 3,00 / evento** |
| Saque/Troco Pix via QR Code | **R$ 5,90** |
| Extrato disponível em arquivo - Conciliação Bancária | **R$ 5,40** |
| Manutenção Mensal de Conta Ativa | **R$ 85,00** |

### 7.2 个人（PF，vigência Nov/2026）

来源：<https://www.safra.com.br/external-files/servicos/pessoa-fisica/conta-corrente/tabela-de-tarifas-pf.pdf>

- 整份 PF 资费表 **没有任何 “Pix” 行**（`grep -i pix` = 0 命中）。只能陈述“未列”；是否实际免费需以银行公告/合同为准。

### 7.3 接入摩擦

| 项目 | 情况 | 来源 |
|---|---|---|
| 是否有公开开发者门户 | **没有**。`developers.safra.com.br`、`developer.safra.com.br`、`openbanking.safra.com.br` 均不解析；官网 sitemap 无 API/开发者页 | observed（DNS/HTTP）；<https://www.safra.com.br/sitemap-principal.xml> |
| 开通渠道 | 客户经理 / Cash Management / Central de Suporte PJ | Kobana、Citel、Athenas（见 2.2） |
| 合同/最低量 | 未公开 | — |
| 生产环境时间 | 未公开；Kmee 给“Onboarding: Gerente，Sandbox: limitado，Custo Setup: Alto” | <https://kmee.com.br/blog/comparativo-apis-bancarias-erp-brasil-2026/> |
| 沙箱 | 有 HML，但只给合同客户（Safra 签发证书） | 2.5 |
| 文档可得性 | 官方 Pix 手册需银行提供；ACBr 论坛附件被权限墙挡住 | 2.3 |
| API 集成费 | 未公开（资费表只有交易费） | 7.1 |

---

## 8. DREX 需要为 Safra 做什么

### 8.1 今天可用的最佳路径

**个人账户（PF）**
1. **Open Finance（OF Accounts v2.5.1）via 聚合商**：拿 12 个月交易、余额、`transactionId`、对手方 `partieCnpjCpf` + `codeISPB`；**没有 e2e，也没有对手方姓名**。
2. **OFX 导出**（Internet Banking / arquivo；具体渠道未逐一验证）：Pix 行是 `PIX RECEBIDO` + 第二个 `<MEMO>` 的付款人姓名；没有 e2e。
3. **收据**：App 分享的 comprovante；标签未知，需要真实样本后写解析器。

> 结论：PF 目前 **拿不到 e2e**。DREX 若坚持 e2e 为主键，只能把 Safra PF 归为“二级来源”（用交易时间+金额+对手方文档做启发式匹配），或者等拿到真实收据样本后从收据补 e2e。

**企业账户（PJ）**
1. **Safra API Pix 收款**（向客户经理申请）：mTLS（技术白名单接受 ICP-Brasil 链或 Safra 签发证书，以合同为准）+ Client ID/Secret；用 `cob`/`cobv` 建收款，注册 webhook 收通知，`GET /pix` 轮询兜底（若手册确认存在）。
2. **OFX/CNAB200 对账单**做对账与历史（注意：Pix 行可能没有对手方姓名/文档，且没有 e2e）。
3. **Open Finance（OF Accounts v2.5.1 + payments-pix v5.0.0）**：仅在你成为持牌 receptor/ITP 或有聚合商时可用；payments 带 e2e 但只覆盖通过它发起的支付。

### 8.2 具体工作项

1. **拿到官方手册**：向 Safra 客户经理/Cash 团队索取《Manual_API de Recebimento Pix Safra》（最新版，含 HML/PRD），确认：
   - 基础路径（`/pix/v1` 还是 `/pix/v2`）、`cob`/`cobv`/`webhook`/`pix` 端点；
   - OAuth2 grant 类型与 scope 列表；
   - webhook 注册端点、回调认证方式（mTLS/IP/header/HMAC）、重试策略；
   - 回调 body 是否严格等于 BCB 标准信封，是否有额外字段/改名；
   - `GET /pix` 是否存在、最大时间窗、保留期。
2. **证书链**：生产在技术白名单上可接受 ICP-Brasil 链或 Safra 签发证书（以合同/注册为准）；沙箱只能用 Safra C2/SV C3 签发的证书。把 `api.pix.safra.com.br`（生产）与 `api-pix-hml.safra.com.br`（HML）写进连接器配置；**不要**把 `api.safranegocios.com.br`（boleto 平台，password grant/6 分钟 token）混用。
3. **接受 mTLS**：连接器需要支持客户端证书 + 自定义 CA；错误码 `invalid_client` + `mtls_status` 要映射成可诊断信息（missing / self signed / expired）。
4. **webhook 接收器**：按手册实现注册与验签；若手册确认无签名，则至少做来源 IP/证书校验，并把 `endToEndId` 作为幂等键。
5. **`GET /pix` 拉取器**（若存在）：映射 `endToEndId`、`valor`、`horario`、`txid`、`chave`、`infoPagador`、`devolucoes` 到 DREX 的 canonical ingest；处理分页与最大窗口。
6. **对账单补洞**：OFX 解析器要拼接两个 `<MEMO>`（`PIX RECEBIDO` + 付款人姓名）；CNAB200 解析 `NÚMERO DO DOCUMENTO`、`IDENT. CNPJ/CPF`、`IDENT FAVOREC./REMET.`，并标注“仅 TED/DOC 保证”。
7. **收据解析器**：等真实样本；确认是 PDF 文本层还是图片；确认 e2e 标签（可能是 `ID da transação`/`Autenticação`/`Número de controle` 之一，**不要猜**）；若是图片则走 OCR。
8. **Open Finance 连接器**：`accounts` v2.5.1（12 个月/7 天两个窗口），字段映射 `transactionId`、`partieCnpjCpf`、`codeISPB`、`creditDebitType`、`type=PIX`；明确写入“无 e2e、无姓名”的限制，避免把 `transactionId` 当 e2e。
9. **路由策略**：PF → OF/OFX/收据（启发式）；PJ → API Pix（收款）+ OFX/CNAB + OF；把 `sent_pix` 标记为“只能按 paymentId 查（OF payments），不能列历史”。
10. **合规/合同**：确认 DREX 作为“个人数据聚合器”能否直接签 Safra API Pix（目前看只给 PJ 企业客户）；若不能，PJ 路径也要走聚合商或让企业自己提供凭据。

---

## Unverified

以下条目**没有**得到官方文本或可复现证据，JSON 中一律写 `unknown` 或不出现在“已确认”列表：

1. Safra Pix API 的确切端点路径（`/pix/v1/...` vs `/pix/v2/...`）、`cob`/`cobv`/`webhook`/`pix` 是否存在。
2. OAuth2 grant 类型与 scope 列表。
3. webhook 注册方式、回调认证方式（mTLS/IP allowlist/header token/HMAC）、重试策略、超时。
4. 回调 body 与 BCB 标准信封的差异（额外字段、改名、不同信封、路径后缀）。
5. `GET /pix` 是否存在、最大窗口、保留期。
6. Safra 是否向 **PF/MEI** 提供 API Pix（公开证据只指向 PJ）。
7. Safra 自有“发送 Pix”API / 发送状态 webhook / 历史列表是否存在。
8. Safra 自有 extrato API 的端点与字段（第三方目录称存在，但无文档）。
9. 收据的分享格式（PDF 文本层/图片/文本）、e2e 标签、是否自动邮件发送、真实样本。
10. Safrapay 是否有独立 ISPB、是否作为 Pix 参与者直接接入（本地 `participants.json` 无记录）。
11. Belvo / Pluggy / Celcoin 是否支持 Safra（其公开列表需登录或无公开清单）。
12. Safra 的 Open Finance 认证过期（07/10/2023）是否已续期；目录显示 `Self-Certified` 且日期陈旧。
13. API 合同的最低量、开通时长、集成费。
14. `pix.safra.com.br` 当前状态（本次对任意路径返回 `{}`；可能是下线/边缘占位），以及它在生产中的真实用途。
15. Safra 的 Pix 收据是否与 DOC/TED 共用 “Comprovantes” 协议号体系。
