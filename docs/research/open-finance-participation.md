# Open Finance Brasil：谁可以合法接收数据，以及 pixhist 的现实路径

**日期**：2026-12-07  
**范围**：Open Finance Brasil 的数据接收方资格、BCB 授权、Diretório 注册、ICP-Brasil 证书、FAPI/OpenID 认证、参与成本、互惠原则、非授权公司的合作路径、目的限制/同意、参与者与合作实体的责任分配。  
**方法**：优先使用 BCB、Open Finance Brasil、OpenID Foundation 的一手页面；法律文本以 BCB 的合并文本（texto vigente compilado）为准。文中 `[S#]` 对应第 10 节来源表；关键结论旁附 URL。`【解读】` 表示我的法律/产品判断，不是原文；`【推算】` 表示由公开数字做的算术示例，不是官方报价。  
**重要时点**：Resolução Conjunta nº 21/2026（RC 21）的规范日期为 2026-10-22，2026-10-26 在 DOU（Seção 1，p. 32/33）公布；其第 3 条规定“entra em vigor na data de sua publicação”，因此在 2026-10-26 生效。它重写了合作协议（contrato de parceria）制度。Open Finance Brasil 门户的“Critérios de Participação”页面（元数据 `published` 2026-10-15）早于 RC 21，部分表述已过时；本报告以 RC 1/2020 的合并文本（含 RC 21）为准。[S1][S2][S3][S4][S14]

---

## 0. 直接结论

1. **直接的数据接收方（instituição receptora de dados）必须是 BCB 授权经营的机构，并且必须是 Open Finance 参与者。** RC 1/2020 第 1 条把适用范围限定为“instituições financeiras, instituições de pagamento e demais instituições autorizadas a funcionar pelo Banco Central do Brasil”；第 2 条第 IV 项把接收方定义为“instituição participante”；第 6 条规定参与资格。BCB 官方 FAQ 更直白：“Somente instituições autorizadas a funcionar pelo Banco Central... podem participar do Open Finance.”[S1][S2][S11]
2. **BCB 授权是强制的；Diretório 注册是另一项独立义务。** 仅有公司注册、商业合作或“金融科技”身份不够；必须是银行、支付机构、金融公司、信用合作社、SCD、SEP 等被 BCB 授权并监管的机构类型。取得授权后，还必须在 Diretório de Participantes 注册，才能实际共享。[S1][S2][S11][S13][S5]
3. **非 BCB 授权公司不能做直接接收方，但可以作为“entidade parceira”通过“instituição integradora”合法取得 Open Finance 数据。** RC 21/2026 后的第 36 条允许参与者与未获 BCB 授权的实体签订合作协议，由作为数据接收方的整合机构取得数据并转交合作实体；同意必须“expressa e relativamente a cada entidade parceira”，且必须在整合机构的环境中取得。整合机构对共享和数据合规承担监管责任；合作实体不得转共享、不得逆向重建交易数据、必须按目的期限删除、必须接受 CVM 注册独立审计师的年度核查。[S2][S3][S4]
4. **Diretório、ICP-Brasil 证书、FAPI/DCR 与功能认证是参与者/整合机构的义务，不是合作实体的义务。** 合作实体不需要 BCB 授权、不需要 Diretório 参与者身份、不需要 ICP-Brasil 的 BRCAC/BRSeal；但它要满足整合机构合同要求的审计、安全、删除、事件通知、BCB 访问等条款。整合机构仍可能要求合作实体具备 ISO 27001/SOC 2 等商业认证。[S2][S3][S18][S19]
5. **成本**：治理结构的分摊是按机构/ conglomerado 的净资产（PL）档位，以“每月总费用的百分比”计算，最低档 0.0010%、最高档 7.0000%（IN BCB 485/2024 附表 I），由参与者承担（Res. 400 第 14 条）；2025 年治理结构的投资与运营总支出为 R$ 162 百万，自 2020 年累计 R$ 495 百万；OpenID Foundation 的 FAPI 1 认证为每个新部署 US$ 1,000（会员）/ US$ 5,000（非会员），OP 与 RP 分别付费；ICP-Brasil 证书价格由各 AC 市场定价；参与者之间在最低调用量内不得收费（RC 1/2020 第 42、43 条）。[S6][S7][S7a][S22][S24][S25][S2]
6. **对 pixhist**：负担最低且当前就可做的是“客户自己提供的收据/对账单/导出文件”；若要做真正的 Open Finance 聚合，最现实的是做某个整合机构的“entidade parceira”，而不是自己申请 BCB 授权；成为参与者是负担最高的路径。现有契约的“append-only、只能整户删除”与 Open Finance/LGPD 的按同意撤销删除义务存在冲突，必须在产品层面解决。[S1][S2][S29]

### 0.1 逐题索引

| 任务问题 | 答案所在 |
|---|---|
| 适用规范（RC 1/2020 及修订、相关 Resoluções BCB/Circulares，编号、日期、合并文本 URL） | §1 |
| 哪些机构类型可做接收方；BCB 授权是否强制 | §2.1-2.4 |
| Diretório 注册、ICP-Brasil 证书、FAPI/OpenID 认证 | §3 |
| 参与成本（治理分摊、认证、证书） | §4 |
| 互惠规则 | §2.5 |
| 非 BCB 授权公司如何合法使用 Open Finance 数据（合作协议、授权聚合器、条文） | §5 |
| 目的限制与同意规则 | §6 |
| 参与者与合作实体的责任分配 | §7 |
| 对 pixhist 的具体 must / must not / should document | §8 |
| 一手来源无法确认的事项 | §9 |
| 逐条来源 URL | §10 |
| 现实路径（负担从低到高） | §11 |

---

## 1. 规范体系与当前合并文本

### 1.1 基础规范与修订链

| 规范 | 日期 | 与本题相关的作用 | 来源 |
|---|---|---|---|
| Resolução Conjunta nº 1/2020 (RC 1) | 2020-05-04；DOU 2020-05-05，Seção 1，p. 34-38 | Open Finance 的基础规范：范围、参与者、同意、共享、合作协议、治理、责任 | [S1][S2] |
| Resolução Conjunta nº 2/2020 | 2020-11-27 | 修改 RC 1 第 55 条（实施期限）；**已被 RC 3/2021 废止**，其修订不再独立存在 | [S1] |
| Resolução Conjunta nº 3/2021 | 2021-06-24 | 修改参与、同意期限、接口不可用、第 47/48/51/55 条等 | [S1][S2] |
| Resolução Conjunta nº 4/2022 | 2022-03-24，自 2022-05-02 生效 | 把“Open Banking”改为“Open Finance”；重写第 36 条等 | [S1][S2] |
| Resolução Conjunta nº 7/2023 | 2023-10-26 | 修改同意有效期（第 10 条第 1 款第 III 项）、变更同意、支付发起同意的部分规则 | [S1][S2] |
| Resolução Conjunta nº 10/2024 | 2024-07-04 | 强制参与范围、JSR（无重定向支付）、同意变更、报告与治理条款 | [S1][S2] |
| Resolução Conjunta nº 15/2025 | 2025-11-28 | 信贷可携性（portabilidade de crédito）、定义与参与规则 | [S1][S2] |
| Resolução Conjunta nº 21/2026 (RC 21) | 2026-10-22；DOU 2026-10-26，Seção 1，p. 32/33 | 重写合作协议制度：instituição integradora、entidade parceira、按合作实体分别同意、年度独立审计、删除义务、BCB 可暂停/终止 | [S3][S4] |
| Resolução Conjunta nº 5/2022 | 2022-05-20 | Open Finance 与 SUSEP 体系之间的互操作性；不是 RC 1 的修订，但属于相关规范 | [S1] |

**注意**：BCB 的 RC 1 页面“Normas Vinculadas”只列出 RC 2/2020、3/2021、4/2022、5/2022、7/2023、10/2024、15/2025、21/2026；没有列出 6、8、9、11-14、16-20。不要假定存在未列出的修订。[S1] RC 2/2020 的页面标题带“(REVOGADO)”，正文写明“Documento normativo revogado pela Resolução Conjunta nº 3, de 24/6/2021”；引用修订链时不要把它当作现行独立规范。[S1]

### 1.2 操作层面与相关规范

| 规范 | 日期 | 作用 | 来源 |
|---|---|---|---|
| Resolução BCB nº 32/2020 | 2020-10-29 | Open Finance 的技术要求与操作程序；Diretório、API、证书、测试、注册 | [S5][S5a] |
| Resolução BCB nº 86/2021 | 2021-04-14 | 修改 Res. 32（测试、目录、API 等） | [S5a] |
| Resolução BCB nº 294/2023 | 2023-02-23 | 修改 Res. 32（参与模式、注册、目录等） | [S5a] |
| Resolução BCB nº 398/2024 | 2024-07-04 | 修改 Res. 32（手册、治理服务、监控等） | [S5a] |
| Resolução BCB nº 400/2024 | 2024-07-04 | 治理结构（Estrutura de Governança）、投票权、成本分摊标准 | [S6] |
| Resolução BCB nº 295/2023 | 2023-02-23 | 强制参与的豁免（dispensa） | [S28] |
| Resolução BCB nº 406/2024 | 2024-08-02 | 无重定向支付发起（JSR）的共享规则 | [S28] |
| Circular BCB nº 4.015/2020 | 2020-05-04 | Open Finance 数据与服务的最低范围 | [S28] |
| Circular BCB nº 4.032/2020 | 2020-06-23 | 初始治理结构；已被 Res. 400/2024 第 15 条废止（自 2025-01-02） | [S6] |
| IN BCB nº 485/2024 | 2024-07-04 | 参与者分类、PL 档位与成本分摊百分比 | [S7][S7a] |
| IN BCB nº 720/2026 | 2026-04-02 | Manual de Segurança v5.0 | [S27] |
| IN BCB nº 759/2026 | 2026-07-09 | Manual de Escopo de Dados e Serviços v8.0 | [S27] |
| IN BCB nº 615/2025 | 2025-05-06 | Manual de APIs v7.0 | [S27] |
| IN BCB nº 588/2025 | 2025-01-31 | Manual de Serviços Prestados pela Estrutura de Governança v4.0 | [S27] |
| Lei nº 13.709/2018 (LGPD) | 2018-08-14 | 个人数据处理的合法性基础、目的/必要性、同意、删除、安全、责任 | [S29] |
| Resolução CMN nº 4.553/2017 | 2017-01-30 | S1/S2 等机构分段；强制参与的判断基础之一 | [S30] |
| Resolução CMN nº 4.658/2018 | 2018-04-26 | 网络安全政策与云服务合同要求；与 RC 1 第 19 条、第 38 条第 1 款第 III 项相关 | [S31] |

### 1.3 当前合并文本 URL

- **官方规范页**：<https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20Conjunta&numero=1> [S1]
- **“Texto vigente compilado”PDF（v10，597 KB，34 页，已含 RC 21/2026）**：<https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf> [S2]
- **RC 21/2026 官方页**：<https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20Conjunta&numero=21> [S3]
- **RC 21/2026 全文镜像（便于检索）**：<https://www.legisweb.com.br/legislacao/?id=503373> [S4]

**版本说明**：v10 的“texto vigente compilado”带有“Interno”水印，但 BCB 的“Como participar”页面直接链接到该 v10 文件，且其内容包含 RC 21 的修订，故可作为当前合并文本使用。[S2][S13] 正式引用仍应以 DOU 为准：RC 1 的 DOU 为 2020-05-05，RC 21 的 DOU 为 2026-10-26。[S1][S3] 该 PDF 不是“官方公报”，不替代 DOU/Sisbacen。

---

## 2. 谁可以成为数据接收方

### 2.1 法律定义

- RC 1/2020 第 1 条：本规范适用于“instituições financeiras, instituições de pagamento e demais instituições autorizadas a funcionar pelo Banco Central do Brasil”。[S2]
- 第 2 条第 IV 项：“instituição receptora de dados: instituição participante que apresenta solicitação de compartilhamento à instituição transmissora de dados para recepção dos dados do escopo desta Resolução Conjunta”。[S2]
- 第 6 条：Open Finance 的参与者是第 1 条所指机构；数据共享分为强制（S1、S2、客户数超过 500 万的机构/ conglomerado 等）和自愿（其他第 1 条机构）。[S2]
- BCB FAQ：“Somente instituições autorizadas a funcionar pelo Banco Central, como bancos, instituições de pagamentos, financeiras, cooperativas de crédito, podem participar do Open Finance.” [S11]

### 2.2 机构类型

法律没有给出一个封闭的“接收方类型清单”；判断标准是“是否属于第 1 条所指、经 BCB 授权经营的机构”，并且是否在 Diretório 注册了相应参与模式。实践中包括：

| 类型 | 能否成为直接接收方 | 说明 | 来源 |
|---|---|---|---|
| 银行（S1-S5） | 能 | 典型的参与者；可同时是传输方和接收方 | [S2][S11] |
| 信用合作社/中央合作社 | 能 | BCB 授权机构；对“渠道/产品”类公开数据，三层体系的中央联合会或两层体系的中央合作社可代其会员集中提供（RC 1 第 5 条第 6 款、第 23 条第 3 款），但各会员仍对自己共享的信息负责 | [S2][S11] |
| 金融公司（financeiras） | 能 | BCB 授权机构 | [S11] |
| 支付机构（IP），包括账户持有人、支付发起人、收单机构 | 能 | 需 BCB 授权；按注册的参与模式 | [S2][S11] |
| SCD、SEP | 能 | BCB 授权机构；IN 485 的类别中明确列出 | [S2][S7a] |
| 经纪商/分销商等其他 BCB 授权机构 | 能 | 属于“demais instituições autorizadas” | [S2] |
| 未获 BCB 授权的科技公司/聚合器/数据服务商 | **不能直接做接收方** | 只能做 entidade parceira 或 operador | [S2][S3][S11] |
| 仅做“correspondente no País”的代理 | **不能** | 代理本身不是 BCB 授权机构，不能作为接收方；此外，RC 1 第 38 条第 1 款第 I 项禁止合作协议把“以整合机构名义从事 correspondente 客户服务”作为对象 | [S2] |

【解读】“任何参与者都可以是接收方”在技术上成立：第 2 条第 IV 项只要求是“instituição participante”，第 6 条没有按机构类型限制接收角色。但接收方必须注册相应模式，并遵守其适用范围；如果该机构本身持有账户/产品，它通常也要作为传输方参与（见 2.5 互惠）。[S2][S14]

### 2.3 BCB 授权是否强制？

**是，直接接收方必须获得 BCB 授权。** 三个独立依据：

1. RC 1/2020 第 1 条的适用范围就是“autorizadas a funcionar pelo BCB”。[S2]
2. BCB FAQ 明确“Somente instituições autorizadas a funcionar pelo Banco Central... podem participar”。[S11]
3. Open Finance Brasil 的“Como participar”要求：在注册 Diretório（生产和 Sandbox）之前，必须向 `cadastro@openfinancebrasil.org.br` 发送“comprovação de que a instituição é autorizada a funcionar pelo Banco Central”。[S13]

**注意**：BCB 授权与 Diretório 注册是两件事。授权是“能不能做金融业务”；Diretório 注册是“能不能在 Open Finance 里被发现、被认证、被调用”。两者都完成，才能实际做直接接收方。[S2][S5][S13]

### 2.4 非授权公司的位置

- 不能作为“instituição receptora de dados”直接向传输方请求数据；它不在第 1 条范围内，也不是“instituição participante”。[S2]
- 可以作为“entidade parceira”，与一个作为接收方的“instituição integradora”签约，由整合机构取得数据后转交；这是 RC 1 第 36 条及 RC 21 的机制。[S2][S3][S4]
- 可以作为 LGPD 意义上的“operador”，代表某个参与者处理数据；RC 1 第 36 条第 11 款明确把“exclusivamente como operador”的情形排除在合作协议制度之外。[S2][S29]
- 不能通过“我是某个授权机构的代理/合作方”来主张自己有权直接调用 Open Finance API；API 的客户端身份、证书、Software Statement 都属于参与者。[S19]

### 2.5 互惠原则（reciprocidade）

- RC 1/2020 第 4 条第 V 项把“reciprocidade”列为 Open Finance 的原则之一。[S2]
- 第 6 条第 3 款：数据共享的自愿参与者必须“disponibilidade de interface dedicada ... na condição de instituição transmissora de dados”。[S2]
- 第 6 条第 7 款：如果某机构选择自愿参与，其 conglomerado 的其他机构也必须成为参与者。[S2]
- Open Finance Brasil 的“Critérios de Participação”也写明：自愿参与的其他金融机构/支付机构，必须“disponibilizem interface dedicada na condição de instituição transmissora de dados”并注册。[S14]

【解读】互惠不是“你收多少就必须传多少”的算术对等，而是“你要进入数据共享，就必须同时具备传输方的接口和能力”。一个只持有很少或没有可共享账户数据的机构，可能在实际范围上传输得很少，但它不能只做“纯接收方”而拒绝提供接口。支付发起人（iniciador）是另一种参与模式，不应与数据接收方混为一谈。[S2][S14]

---

## 3. Diretório、ICP-Brasil 证书与 FAPI/OpenID 认证

### 3.1 Diretório 注册

**法律基础**：RC 1 第 7 条要求参与者“registrar sua participação no repositório de participantes”；第 44 条第 VI 项把“repositório de participantes”纳入 convenção；Res. BCB 32/2020 第 9-13 条细化了注册、参与模式、代表、权利/义务、成本分摊、目录功能。[S2][S5][S5a]

**时限**：
- 强制参与者：自开始符合条件之日起 10 个工作日内注册（Res. 32 第 9 条第 1 款第 I 项）。[S5a]
- 自愿参与者：在开始共享之前注册（第 9 条第 1 款第 II 项）。[S5a]
- 支付发起人：在开始支付发起服务之前注册（第 9 条第 1 款第 III 项）。[S5a]

**注册内容**（Res. 32 第 10 条）：
1. 机构和代表的登记；
2. 参与模式（modalidade de participação）的信息；
3. 加入参与者权利/义务文件，包括隐私、争议解决、治理成本分摊。[S5a]

**实际操作步骤**（Open Finance Brasil 的“Passo a passo”与“Como participar”）：
1. 向 `cadastro@openfinancebrasil.org.br` 提交 BCB 授权证明。[S13]
2. 在 Diretório（生产和 Sandbox）注册；签署 Termo de Adesão（DocuSign）；登记代表（技术、业务、计费、事件、安全）；设置双因素认证；可用 e-CPF 签名。[S17]
3. 在“Reivindicações de autoridade”中声明角色，格式为 `[ISPB]-OBB-[FUNÇÃO]`，例如 `12345678-OBB-CONTA`；角色包括 `CONTA`、`DADOS`、`CCORR`、`PAGTO`。[S17]
4. 注册 Software Statement（SSA）和证书；生产证书必须来自 ICP-Brasil；Sandbox 证书可由 Diretório 生成。[S19]
5. 使用 SSA 向各授权服务器做 Dynamic Client Registration（DCR，RFC 7591/7592）。[S19][S21]
6. 在 Diretório 发布 API 前，完成安全与功能认证（见 3.3）。[S16]

**Diretório 的功能**（Res. 32 第 13 条）：身份与访问管理、应用身份/授权/证书撤销、参与者和 API/端点信息、合规测试与 API 注册。[S5a]

**公开入口**：
- Diretório Web：<https://web.directory.openbankingbrasil.org.br/> [S13]
- 生产 Authorization Server：<https://auth.directory.openbankingbrasil.org.br/> [S19]
- Sandbox Authorization Server：<https://auth.sandbox.directory.openbankingbrasil.org.br/> [S19]
- 公开参与者列表/参与者 API：门户“Quem Participa”与 Diretório 的 participants 资源；具体 OpenAPI 路径以 Diretório 的 OpenAPI v3 规范为准。[S19][S33]

**OIDC Discovery 实证**（2026-12-07 读取生产 `/.well-known/openid-configuration`）：`issuer` = `https://auth.directory.openbankingbrasil.org.br`；`authorization_endpoint` = `/auth`；`token_endpoint` = `/token`；`jwks_uri` = `/jwks`；`registration_endpoint` = `/reg`；`pushed_authorization_request_endpoint` = `/request`；`token_endpoint_auth_methods_supported` = `private_key_jwt`、`tls_client_auth`；`request_object_signing_alg_values_supported` 与 `token_endpoint_auth_signing_alg_values_supported` = `PS256`；`code_challenge_methods_supported` = `S256`；`tls_client_certificate_bound_access_tokens` = `true`；`grant_types_supported` 含 `client_credentials`（用于 `directory:software` 作用域）；`subject_types_supported` = `public`、`pairwise`。这印证了 FAPI 1.0 Advanced 的 mTLS + private_key_jwt + PAR/PKCE 组合，也说明有 DCR 注册端点（RFC 7591）。

### 3.2 ICP-Brasil 证书

**生产环境**：所有用于访问参与者 API 的证书必须来自 ICP-Brasil。[S19] 证书标准 3.0 明确了三类：

| 证书 | 用途 | 关键要求 | 来源 |
|---|---|---|---|
| Certificado Servidor | TLS 服务器认证，保护 API 通道 | ICP-Brasil 的 SSL/TLS 服务器证书 profile；带中间链 | [S18] |
| BRCAC（Certificado de Aplicação Cliente） | mTLS、private_key_jwt、客户端认证、证书绑定 | ICP-Brasil Família AE（过渡期可接受旧 Família A）；RSA 2048；SHA-256；`clientAuth` EKU；Subject DN 含 `organizationIdentifier`（OrganizationId）、`UID`（Software Statement ID）、`serialNumber`（CNPJ）等 | [S18] |
| BRSeal | JWS/消息与对象签名，识别签署的组织 | 当前仍使用 V5 链与现行标准；在协会发布具体指令前，新的 BRSeal 及续期继续按 V5 签发；不得在 Família SE 或 V12 链上签发生产用 BRSeal | [S18] |

**BRCAC 的关键 Subject DN 属性**：`organizationIdentifier`（2.5.4.97）= OrganizationId；`UID`（0.9.2342.19200300.100.1.1）= Software Statement ID；`serialNumber`（2.5.4.5）= CNPJ；`businessCategory`、`jurisdictionCountryName`、`countryName`、`organizationName`、`stateOrProvinceName`、`localityName`、`commonName`；SAN 为 FQDN/Wildcard。[S18]

**前置条件**：BRCAC 的签发/使用要求该机构在 Diretório 有应用注册，并持有 Diretório 签发的 Software Statement ID；证书中的 OrganizationId 必须与 SSA 所属 OrganizationId 一致。[S18]

**Sandbox 与生产**：Sandbox 可用 Diretório 的 PKI 生成“Transporte”和“Assinatura”证书；生产必须使用 ICP-Brasil。[S19]

**价格**：证书由 ICP-Brasil 的 Autoridades Certificadoras 市场化定价；Open Finance Brasil 不负责 AC 的价格。[S18]

### 3.3 FAPI/OpenID 认证

**规范**：Open Finance Brasil Financial-grade API Security Profile 1.0（OFB-FAPI-1-ID3），由 FAPI 1.0 Baseline + FAPI 1.0 Advanced + DCR + OIDC 组成，额外加入巴西的隐私/身份要求（如 `cpf`/`cnpj` claims、PAR、private_key_jwt、mTLS、JWE/JWS）。[S20][S21]

**认证角色**（Open Finance Brasil 的官方指南）：
- **OpenID Provider (OP)**：数据传输方和账户持有人；需要 FAPI 与 DCR 认证；两者一起提交时按一次认证收费。[S16]
- **Relying Party (RP)**：数据接收方和支付发起人；需要 RP 认证。[S16]
- 支付 RP 的“signed”范围可用于数据共享的“unsigned”范围，反之不成立。[S16]

**强制性与门槛**：
- 每个 API 版本在注册到生产 Diretório 之前，必须通过安全认证和功能认证；两者独立，分别有再认证政策。[S16]
- 功能认证要求在 Open Finance 的官方功能测试引擎中达到 100% 成功；本地测试无效。[S16]
- 功能认证有“完整/简化/自动/不认证”四种类型；完整认证通过 Service Desk 提交公开测试日志，批准后生成认证链接，填入 Diretório。[S16]
- 安全认证由 OpenID Foundation 的合规引擎执行；认证按提交顺序处理，官方建议至少提前 2 个月提交。[S16]
- Open Finance Brasil 的“Certificação”页面明确：安全证书由 OpenID Foundation（OIDF）管理和发布；功能认证结果由该页面按“conglomerado/品牌/API”公布。[S15]

**费用**（OIDF 公开费率）：
- FAPI 1：会员每个新部署 **US$ 1,000**；非会员 **US$ 5,000**。[S22]
- 一笔 FAPI 认证费可覆盖多个 profile，包括所有 FAPI 1 和巴西 DCR 测试；OP 与 RP 部署分别付费。[S22]
- 具体认证计划可在 OIDF 的巴西 Open Finance RP 认证列表查看（例如 `BR-OF Adv. RP w/ Private Key, PAR (FAPI-BR v2)`）。[S23]

### 3.4 合作实体不需要什么

**关键区分**：Diretório 参与者、ICP-Brasil BRCAC/BRSeal、FAPI/DCR、功能认证，都是“参与者/整合机构”的义务。未获 BCB 授权的合作实体：

- 不需要 BCB 授权；
- 不需要 Diretório 参与者注册；
- 不需要 ICP-Brasil 的 BRCAC/BRSeal 来与传输方直接通信（它不直接调用 Open Finance API）；
- 不需要 OIDF 的 FAPI RP 认证（它不是 Open Finance 的 RP）。[S2][S3][S18][S19][S16]

但整合机构可以依据 RC 1 第 37 条第 II 项第 d 目要求合作实体具备“certificações exigidas pela instituição integradora”，这属于合同/商业要求，不是 Open Finance 的准入证书。[S2] 合作实体的核心法定义务来自 RC 1 第 36-39 条和 LGPD，而不是 Diretório/FAPI。

---

## 4. 参与成本

### 4.1 治理结构的分摊（参与者支付）

**法律依据**：Res. BCB 400/2024 第 14 条：按参与者“porte”分摊，禁止重复支付；conglomerado prudencial 或 cooperativismo 按整体计算。[S6] IN BCB 485/2024 公布了 PL 档位和“占月度总费用的百分比”。[S7][S7a]

| PL 档位（R$） | 每机构/ conglomerado 的月度分摊（占月度总费用） |
|---|---|
| PL ≤ 500.000 | 0.0010% |
| 500.000 < PL ≤ 1.000.000 | 0.0020% |
| 1.000.000 < PL ≤ 2.000.000 | 0.0040% |
| 2.000.000 < PL ≤ 3.000.000 | 0.0050% |
| 3.000.000 < PL ≤ 5.000.000 | 0.0100% |
| 5.000.000 < PL ≤ 10.000.000 | 0.0150% |
| 10.000.000 < PL ≤ 20.000.000 | 0.0200% |
| 20.000.000 < PL ≤ 40.000.000 | 0.0250% |
| 40.000.000 < PL ≤ 100.000.000 | 0.0300% |
| 100.000.000 < PL ≤ 150.000.000 | 0.0400% |
| 150.000.000 < PL ≤ 200.000.000 | 0.0600% |
| 200.000.000 < PL ≤ 300.000.000 | 0.1000% |
| 300.000.000 < PL ≤ 400.000.000 | 0.1500% |
| 400.000.000 < PL ≤ 600.000.000 | 0.2000% |
| 600.000.000 < PL ≤ 800.000.000 | 0.3000% |
| 800.000.000 < PL ≤ 1.000.000.000 | 0.3500% |
| 1.000.000.000 < PL ≤ 1.200.000.000 | 0.4000% |
| 1.200.000.000 < PL ≤ 1.500.000.000 | 0.5000% |
| 1.500.000.000 < PL ≤ 1.800.000.000 | 0.6000% |
| 1.800.000.000 < PL ≤ 2.000.000.000 | 0.7000% |
| 2.000.000.000 < PL ≤ 2.500.000.000 | 0.8000% |
| 2.500.000.000 < PL ≤ 3.000.000.000 | 0.9000% |
| 3.000.000.000 < PL ≤ 4.000.000.000 | 1.0000% |
| 4.000.000.000 < PL ≤ 5.000.000.000 | 1.2000% |
| 5.000.000.000 < PL ≤ 6.000.000.000 | 1.4000% |
| 6.000.000.000 < PL ≤ 7.500.000.000 | 1.6000% |
| 7.500.000.000 < PL ≤ 9.000.000.000 | 1.8000% |
| 9.000.000.000 < PL ≤ 10.000.000.000 | 2.0000% |
| 10.000.000.000 < PL ≤ 15.000.000.000 | 2.4000% |
| 15.000.000.000 < PL ≤ 25.000.000.000 | 3.0000% |
| 25.000.000.000 < PL ≤ 50.000.000.000 | 3.5000% |
| 50.000.000.000 < PL ≤ 75.000.000.000 | 4.0000% |
| 75.000.000.000 < PL ≤ 100.000.000.000 | 5.0000% |
| 100.000.000.000 < PL ≤ 150.000.000.000 | 5.5000% |
| PL > 150.000.000.000 | 7.0000% |

来源：IN BCB 485/2024 附表 I。[S7a]

**计算方式**：
- 按月计算，日期由治理结构确定并通知参与者（IN 485 第 5 条第 I 项）。[S7a]
- 以最近一次公布的正 PL 为档位依据（第 5 条第 1 款）。[S7a]
- conglomerado prudencial 或 cooperativismo 按整体 PL 合并计算（第 6 条）。[S7a]
- 如果参与者进出、PL 变化或构成变化，按比例增减，以覆盖预算（第 5 条第 2 款）。[S7a]
- 投票权与分摊比例挂钩，但上限为治理结构总成本的 3%（Res. 400 第 6 条及其唯一款）。[S6]

**公开总量**：Open Finance Brasil 2025 年报披露，2025 年治理结构的“投资与运营”总支出为 **R$ 162 百万**，执行率为预算的 98.2%；自 2020 年累计 **R$ 495 百万**；年报还提到“mais de 170 instituições”按月收到分摊账单。[S25]

【推算，仅作数量级示例】如果以 2025 年 R$ 162 百万作为“年度总费用”的近似，最低档 0.0010% 约为 **R$ 1.620/年**；若按月分摊、月总费用约 R$ 13.5 百万，则约为 **R$ 135/月**。这不是官方报价：IN 485 的基数是“月度总费用”，且 2025 年的 R$ 162 百万包含“投资与运营”，不一定等于当月分摊基数；实际金额以治理结构每月批准的预算和账单为准。[S7a][S25]

### 4.2 认证与证书成本

| 成本项 | 谁支付 | 公开金额/规则 | 来源 |
|---|---|---|---|
| 治理结构分摊 | 参与者/ conglomerado | IN 485 的 PL 档位百分比；2025 年总支出 R$ 162 百万 | [S7a][S25] |
| OIDF FAPI 1 安全认证 | 参与者（OP 或 RP） | 会员 US$ 1,000/新部署；非会员 US$ 5,000/新部署；OP/RP 分别付费；含巴西 DCR 测试 | [S22] |
| 功能认证 | 参与者 | 官方指南未公布单独费用；需 100% 通过官方功能引擎 | [S16] |
| ICP-Brasil 证书 | 参与者 | 由各 AC 市场定价；Open Finance Brasil 不定价 | [S18] |
| 整合/开发/审计 | 参与者/合作实体 | 市场化；合作实体还需年度 CVM 注册审计师核查 | [S2] |
| 客户是否付费 | 客户与接收方 | 不属于 Open Finance 治理分摊：Res. 400 第 14 条把分摊放在参与者身上；RC 1 第 42/43 条只约束参与者之间的 ressarcimento。客户侧收费由接收方与客户的合同及其他适用监管决定 | [S2][S6] |

### 4.3 客户收费与参与者之间的收费

- RC 1/2020 第 42 条允许参与者之间“ressarcimento de despesas”，但第 43 条禁止对以下调用收费：
  - 支付发起服务的任何接口调用（第 43 条第 I 项）；
  - 至少每月、每参与者、每客户、每方法签名的 2 次注册数据调用（第 43 条第 II 款 a）；
  - 至少每月、每参与者、每客户的 120 次交易数据调用（第 43 条第 II 款 b）。[S2]
- RC 1 只规范参与者之间的 ressarcimento，不规定接收方向自己的客户收费；在最低调用量内，接收方不得向传输方付费。超过最低量的商业安排由 convenção 规定，并须符合第 42 条的公平/非歧视原则。客户是否付费由接收方与其客户的合同及其他适用监管决定。[S2]
- Open Finance 的消费者页面强调客户可随时撤销共享；该页面是消费者宣传材料，费用/法律细节仍以 RC 1 第 42/43 条为准。[S35]

【解读】对一个小型产品而言，真正的成本不是“按 consent 付费”，而是：治理分摊（如果成为参与者）、OIDF 认证、ICP-Brasil 证书、功能认证/集成、审计与合规人力。作为合作实体，不需要治理分摊，但需要承担整合机构的合同要求、年度审计和安全合规成本。[S2][S22]

---

## 5. 非 BCB 授权公司的合法路径：合作协议（contrato de parceria）

### 5.1 RC 21/2026 的关键变化

RC 21/2026 对第 36 条做了重写，并在第 2 条中废止了旧第 38 条第 1 款第 II 项。旧条文禁止合作协议包含“客户在其他机构签约的产品/服务的交易数据”；【解读】这实际上堵死了“多银行聚合”的合作模式。RC 21 废止该禁令后，合作实体可以通过整合机构接收跨机构的 Open Finance 数据，但必须满足新的同意、审计、删除、不得转共享等条件。[S2][S3][S4]

**新第 36 条的核心**：
- “Considera-se contrato de parceria ... qualquer contrato estabelecido por instituição participante que preveja o compartilhamento de:
  I - dados de cadastro ou de transações de clientes ... obtidos no âmbito do Open Finance; ou
  II - dados derivados de tratamento, análise ou modelagem dos dados de que trata o inciso I que permaneçam identificando ou permitindo identificar o cliente pessoa natural ou jurídica, a exemplo de notas ou pontuações de crédito.” [S2][S3][S4]
- 合同双方的角色是 **instituição integradora**（作为数据接收方的参与者）和 **entidade parceira**（合作实体）。[S2]
- 禁止：
  - 在两家 BCB 授权机构之间签订合作协议（第 36 条第 5 款第 I 项）；
  - 与“同一经济集团内、存在未参加 Open Finance 的 BCB 授权机构”的非授权实体签订数据共享合作协议（第 36 条第 5 款第 II 项）；
  - 让合作实体以整合机构名义进行共享（第 36 条第 5 款第 III 项）；
  - 合作实体名称使用 SFN/SPB 机构特征词（第 36 条第 5 款第 IV 项）。[S2][S3][S4]
- 同意：整合机构必须“identificar o cliente”并“obter o consentimento do cliente de forma expressa e relativamente a cada entidade parceira”，且同意必须在整合机构的环境中取得（第 36 条第 8-9 款）。[S2]
- 数据处理：只能持续到同意目的所需的时间；结束时必须删除；必须向数据主体提供信息（第 36 条第 7 款）。[S2]
- 同一经济集团内的共享也适用（第 36 条第 10 款）；纯 operador 例外（第 36 条第 11 款）。[S2]
- 合作实体的能力必须由 **CVM 注册的独立审计师** 在签约前核查（第 37 条第 5 款），并在合同期内至少每年核查一次（第 38 条第 XX 项）。[S2]
- 合同必须包含：角色/责任、数据出境国家/地区、安全措施、审计/认证访问、BCB 访问、事件通知、分包通知、不得转委托、不得转共享、不得逆向重建、同意管理、删除、终止、年度审计等（第 38 条）。[S2]
- 整合机构对共享和共享数据的可靠性、完整性、可用性、安全性、性能、保密性以及合规承担责任（第 39 条）。[S2]
- BCB 可以否决/限制共享，或命令暂停/终止合作协议（第 52 条）。[S2][S3][S4]
- 既有合同：在 RC 21 发布日已存在的合作协议，须在 **2026-12-01** 前向 BCB 提交合作实体清单；合同/同意的适配按 BCB 后续时间表（第 52-A 条）。[S2][S3][S4]

### 5.2 整合机构必须做什么

| 义务 | 条文 | 说明 |
|---|---|---|
| 作为数据接收方取得 Open Finance 数据 | 第 2 条第 IV 项、第 36 条 | 整合机构必须是参与者、注册为接收方，并完成 Diretório/证书/FAPI/功能认证 | 
| 识别客户并取得同意 | 第 36 条第 8 款 | 同意必须“expressa e relativamente a cada entidade parceira” |
| 在自身环境取得同意 | 第 36 条第 9 款 | 合作实体不能代替整合机构取得 Open Finance 共享同意 |
| 在同意过程中清晰标识合作实体 | 第 38-A 条第 I 项 | 客户必须知道数据将给哪个合作实体 |
| 遵守第 10、11、12、14、15 条 | 第 38-A 条第 II 项 | 包括目的特定、数据相关、告知、撤销 |
| 签约前核查合作实体能力 | 第 37 条第 II 项 | 包括合规、保密、完整性、可用性、恢复、认证、审计报告、监控、访问控制；第 5 款要求由 CVM 注册审计师核证 |
| 年度独立审计 | 第 37 条第 5 款、第 38 条第 XX 项 | 审计师须在 CVM 注册 |
| 监控合作实体 | 第 37 条第 3 款、第 40 条 | 包括信息分析、资源、事件 |
| 向 BCB 提供合作监控信息 | 第 38-B 条 | 形式、内容、周期由 BCB 定 |
| 对共享和数据负责 | 第 39 条 | 监管责任在整合机构 |
| 允许 BCB 访问合同/数据/审计报告/访问码 | 第 38 条第 VII 项 | 合同必须写入 |
| 事件时中断共享 | 第 38 条第 XVIII 项 | 及时措施 |

### 5.3 合作实体必须做什么/不得做什么

**必须做**：
- 遵守合同中的数据安全、保密、完整性、可用性、恢复要求（第 37 条第 II 项 c 目）。[S2]
- 按同意目的处理，目的结束即删除（第 36 条第 7 款、第 38 条第 XVI 项）。[S2]
- 向整合机构通报分包（第 38 条第 VI 项）和影响共享的限制/事件（第 38 条第 X 项、第 3 款）。[S2]
- 接受整合机构的监控、审计、BCB 访问（第 38 条第 V、VII 项）。[S2]
- 在合同终止时配合透明告知客户（第 38 条第 XIX 项）。[S2]
- 接受年度 CVM 注册审计师的核查（第 38 条第 XX 项）。[S2]

**不得做**：
- 以整合机构名义进行共享（第 36 条第 5 款第 III 项）。[S2]
- 把合作协议转委托给第三方（第 38 条第 XII 项）。[S2]
- 与第三方签订合同或建立商业模式，转共享通过合作协议取得的数据（第 38 条第 XIII 项）。[S2]
- 进行逆向工程或等效程序，重建客户交易数据（第 38 条第 XVII 项）。[S2]
- 把“云处理/存储”作为合作协议对象（第 38 条第 1 款第 III 项）；云服务须按单独的云监管规则签约。[S2][S31]
- 在名称中使用 SFN/SPB 机构特征词（第 36 条第 5 款第 IV 项）。[S2]
- 在目的结束后继续保留数据（第 36 条第 7 款）。[S2]

### 5.4 纯 operador 例外（第 36 条第 11 款）

RC 1 第 36 条第 11 款：合作协议制度不适用于“entidade que atue exclusivamente como operador, nos termos do art. 5º, caput, inciso VII, da Lei nº 13.709/2018”。[S2][S29]

【解读】这意味着：
- 如果 pixhist 只是代表某个参与者（控制者）处理数据，完全按照控制者的指示、不为自己的目的使用数据，它可以走“operador”路径，不需要第 36 条的合作协议制度。
- 但“operador”不能决定处理目的、不能把数据用于自己的产品/分析/转售；否则它就变成控制者或独立接收方，需要第 36 条或参与者资格。
- 即使是纯 operador，仍需要与控制者的合同、安全措施、分包管理、事件通知、删除、审计配合；LGPD 第 37-39 条、第 42 条仍适用。[S29]

### 5.5 “授权聚合器”的澄清

市场所说的“agregador autorizado”不是 RC 1 的法律角色。法律角色只有：
- **instituição receptora de dados**（参与者、接收方）；
- **instituição integradora**（接收方中，与合作实体签约并转交数据的那一方）；
- **entidade parceira**（合作实体，通常是非 BCB 授权机构）；
- **operador**（LGPD 意义上的处理者）。[S2][S3][S4][S29]

因此：
- 如果一家“聚合器”是 BCB 授权机构并注册为接收方，它可以作为整合机构；pixhist 可以做它的合作实体/operador。
- 如果一家“聚合器”不是 BCB 授权机构，它自己也不能直接取得 Open Finance 数据；它只能作为某个整合机构的合作实体，或作为 operador。它不能把“聚合器”身份“转授权”给 pixhist。
- 不存在“使用授权聚合器就等于 pixhist 自己有权接收数据”的法律效果；数据流上的每个主体角色要在合同中写清楚。[S2][S3]

### 5.6 门户指引与 RC 21 的差异（重要）

Open Finance Brasil 的“Critérios de Participação”页面（页面元数据 `published` 为 2026-10-15）在“Parceria”部分仍写着：
- 合作需要“por meio de autorização do Banco Central”；
- “há vedação para o compartilhamento de dados de transações de clientes de outras instituições”。[S14]

同一页面还有另外两处滞后：
- 把“encaminhamento de proposta de crédito”列为第三类强制参与；但 RC 15/2025 已废止 RC 1 第 6 条第 III 项（原“correspondente no País/信贷提案转交”），改为第 IV 项“信贷可携性”。
- 把支付发起的强制参与写成“所有账户持有人 + 所有支付发起人”；但 RC 1 第 6 条第 II 款 a 项的现行文字是“Pix 强制参与者 + 其集团内的账户持有人 + 支付发起人”，并非所有账户持有人。

[S14][S2] 这两点也说明该页面未同步最新修订。

RC 21/2026（2026-10-22）则：
- 废止了旧第 38 条第 1 款第 II 项（即“其他机构交易数据”的禁令）；
- 把合作协议的对象扩展到“Open Finance 取得的数据”及“仍可识别客户的派生数据”；
- 把程序写成“合作前由第 32 条负责人出具 parecer favorável”（第 36 条第 6 款），并由 BCB 监督/否决（第 52 条）；条文没有写“逐份合同事前授权”。【解读】这是程序性监督，而不是旧门户所说的逐份授权。[S2][S3][S4]

【解读】该门户页面早于 RC 21 一周，内容未同步；在产品/合同设计中应以 RC 1 合并文本（含 RC 21）为准。若整合机构或银行仍按旧页面要求“BCB 事前授权”，应请其法律/合规团队确认；这可能只是门户表述滞后，也可能是其内部政策更保守。[S14][S2]

---

## 6. 目的限制与同意规则

### 6.1 同意如何形成

RC 1/2020 第 10 条：
- 接收方/支付发起人必须在共享前识别客户并取得同意（caput）。[S2]
- 同意必须：
  - 用清晰、客观、适当的语言；
  - 针对**确定的目的**（finalidades determinadas）；
  - 有效期与目的相容；
  - 指明传输方/账户持有人；
  - 指明共享的数据/服务（可按第 11 条分组）；
  - 包含客户身份；
  - 在 RC 1 生效后取得，并遵守 BCB 时间表。[S2]
- 禁止：
  - 通过 adhesion contract（格式合同）取得；
  - 通过预先勾选的表单取得；
  - 以推定方式取得，没有客户的主动表示。[S2]
- 禁止向传输方提供同意的目的信息；但合作协议（第 36 条）或其他法律规定的情形除外（第 10 条第 4-5 款）。[S2]
- 变更第 10 条第 1 款第 IV 项（传输方）需要新的同意；变更目的、有效期、数据范围，须告知客户具体内容并取得主动同意（第 7-8 款）。[S2]

### 6.2 目的限制

- 第 12 条：接收方必须确保共享的数据“pertinentes às finalidades determinadas”。[S2]
- 第 14 条第 V 项：接收方必须向客户提供同意的目的。[S2]
- 第 27 条第 1 款第 I 项：接收方在共享完成后通知客户时，必须区分目的和数据/服务。[S2]
- 第 36 条第 7 款：合作协议下的数据处理只能持续到目的所需的时间，结束即删除。[S2]
- 第 38-A 条第 II 项：合作协议的同意必须遵守第 10、11、12、14、15 条。[S2]
- LGPD 第 6 条第 I、III 项：目的限定与必要性；第 15、16 条：目的结束后的删除/保留；第 18 条：数据主体权利。[S29]

【解读】“目的限制”对 pixhist 的直接含义：
- 如果同意目的是“把多银行 Pix 交易聚合为个人/企业账本”，就不能把同一数据用于信用评分、营销、保险定价或转售，除非取得新的、特定的同意/合法性基础。
- 只应请求 Pix 交易所需的最小字段；RC 1 的 Open Finance 范围远大于 Pix（账户、卡、信贷、投资、保险等），请求全范围会违反第 12 条的目的相关性。[S2][S10]
- 如果 pixhist 生成“派生数据”（汇总、评分、模型输出）且仍可识别客户，RC 21 第 36 条第 I 款第 II 项也把它纳入合作协议制度；不能以为“加工过”就绕开。[S2][S3]

### 6.3 撤销、保留与记录

- 第 15 条：客户可随时撤销同意；参与者必须提供安全、快速、准确、方便的撤销程序；至少保留与原同意相同的渠道；数据传输方/账户持有人不得主动建议撤销（RC 21 修改后的第 2 款）；若存在正当欺诈怀疑，检测到欺诈的机构应按第 5 款使同意失效并遵循撤销/通知程序，而不是“建议撤销”；撤销后立即通知其他参与者；支付发起的撤销可在 1 天内完成，其他数据共享立即完成。[S2][S3]
- 第 49 条第 I-II 项：参与者必须保留同意和撤销信息 5 年，供 BCB 使用。[S2]
- 合作协议：第 38 条第 XIV-XV 项要求合同规定同意/同意管理程序；第 38 条第 XVI 项要求合作实体遵守第 36 条第 7 款的删除义务。[S2]
- LGPD 第 8 条：控制者必须证明同意；第 9 条：数据主体有权获知；第 15/16 条：删除/保留；第 18 条：权利。[S29]

【解读】pixhist 目前的契约没有 consent 对象，只有 `pix` 条目和 `raw`。如果要接 Open Finance，必须新增同意记录（至少：consent ID、合作实体/整合机构、目的、数据范围、有效期、撤销时间、证据），并把 Pix 条目与同意关联。否则无法证明目的限制/撤销/删除，也无法应对 BCB/LGPD 审计。[S2][S29]

### 6.4 同意的“分层”

| 层次 | 谁取得 | 内容 | 来源 |
|---|---|---|---|
| Open Finance 共享同意 | 整合机构（接收方） | 客户同意将某传输方的数据共享给整合机构；目的、数据、期限、传输方 | [S2] |
| 合作实体同意 | 整合机构，在自身环境 | 明确同意将数据给“每一个”合作实体；合作实体名称清晰标识 | [S2][S3] |
| 合作实体自身的产品同意/隐私告知 | 合作实体（pixhist） | 其对数据的处理目的、法律基础、权利、保留、转委托等 | [S29] |

【解读】第三层不能替代第二层；第二层也不能替代第三层。整合机构取得的是 Open Finance 共享+合作实体转交的同意；pixhist 作为合作实体仍需自己的 LGPD 告知/合法性基础。合同应明确谁负责哪一层、如何记录、如何撤销、如何通知。[S2][S29]

---

## 7. 责任分配

### 7.1 RC 1/2020 的分配

- **第 31 条**：参与者对其参与的共享的可靠性、完整性、可用性、安全性、性能、保密性，以及遵守法律法规负责。[S2]
- **第 39 条**：整合机构对共享和共享数据的可靠性、完整性、可用性、安全性、性能、保密性，以及遵守法律法规负责。[S2]
- **第 38 条第 II 项 + 第 2 款**：合作协议必须写明双方角色/责任；双方都必须告知客户“合作实体不以整合机构名义行事”。[S2]
- **第 52 条**：BCB 可否决/限制共享，或命令暂停/终止合作协议。[S2][S3]
- **第 37、38、40 条**：整合机构必须事前核查合作实体、持续监控、年度审计、事件管理；这些是整合机构的监管义务，不能通过合同完全转嫁给合作实体。[S2]
- **第 32-33 条**：参与机构必须指定负责共享的董事（art. 32）。RC 21 删除了旧文本中“合作协议的 contratantes 也要指定”的表述，但 art. 36 §6 仍要求合作合同先取得“art. 32 的董事”的赞成意见——即由整合机构的该董事把关。RC 21 还把 art. 33 改为“relatório referente ao compartilhamento ... e ao seu desempenho”，其内容、周期由 BCB 规定，须提交合规/内审/风险委员会并由该董事签署；旧版的半年报与固定内容（art. 33 §1-2 各项）已被 RC 21 废止。[S2][S3]

【解读】监管链条是“BCB → 整合机构 → 合作实体”。BCB 不直接给合作实体发牌照，也不直接对合作实体执法（除非通过其他法律，如 LGPD/消费者法）；它通过整合机构的责任、合同审查、BCB 访问权、暂停/终止权来间接控制合作实体。因此，整合机构会把大量合规义务写进合同，合作实体实质上是“受监管供应链”的一环。[S2]

### 7.2 LGPD 的分配

- 第 5 条第 VI、VII 项：controlador 决定处理目的；operador 代表控制者处理数据。[S29]
- 第 42 条第 1 款第 I 项：operador 在违反数据保护法律或未遵循控制者的合法指示时，对损害承担连带责任，此时视为控制者；第 II 项：直接参与处理的控制者对损害承担连带责任；第 4 款：已赔偿方对其它责任方有追偿权；第 43 条：免责事由。[S29]
- 第 46 条：安全措施；第 48 条：事件通知。[S29]

【解读】
- LGPD 没有单独的“共同控制者（controladores conjuntos）”定义；ANPD 的指引和合同可以按“共同控制”处理，但法律上的连带责任基础主要是第 42 条第 1 款第 I、II 项。若 pixhist 与合作机构共同决定目的，应在合同中明确共同控制/各自责任，否则容易被认定为独立控制者。
- 如果 pixhist 是“entidade parceira”且自行决定处理目的（例如用自己的产品分析数据），它更接近**控制者**（或共同控制者），对数据主体承担 LGPD 责任；整合机构仍是 RC 1 的监管责任主体。两者可能对客户承担不同但可并行的责任。
- 如果 pixhist 是“operador”，它只在违反控制者指示/法律/合同安全义务时承担责任；控制者对客户承担主要责任。
- 合同不能通过“全部责任由合作实体承担”来对抗 BCB 或数据主体；它只能在双方之间分配追偿。[S2][S29]

### 7.3 合同应写的责任条款

| 条款 | 目的 | 依据 |
|---|---|---|
| 角色定义：整合机构/合作实体/控制者/operador | 避免监管角色与 LGPD 角色混淆 | [S2][S29] |
| 数据范围、目的、期限 | 目的限制 | [S2] |
| 同意取得/记录/撤销/删除 | 可证明合规 | [S2][S29] |
| 安全事件通知时限 | 事件响应 | [S2][S29] |
| 年度 CVM 审计师核查 | 合作实体能力 | [S2] |
| BCB 访问合同/数据/审计报告/访问码 | 监管访问 | [S2] |
| 不得转共享/不得逆向重建/不得转委托 | RC 1 禁止项 | [S2] |
| 分包通知 | 供应链透明 | [S2] |
| 终止/客户告知 | 退出机制 | [S2] |
| 责任/赔偿/保险 | 商业分配 | [S2][S29] |
| 数据出境国家/地区 + LGPD 国际传输 | 跨境合规 | [S2][S29] |

---

## 8. 对 pixhist 的具体含义（must / must not / should document）

### 8.1 必须做（must do）

1. **为每个连接器写清法律角色**：`receipt`/`api` 是客户提供的数据；`open_finance` 必须是“来自某个整合机构/参与者”的数据，不能暗示 pixhist 自己直接调用 Open Finance。若 pixhist 是合作实体，合同要写明整合机构、合作实体、控制者/operador 角色。[S2][S3]
2. **新增同意/来源元数据**：至少存 `consent_id`、整合机构、合作实体、目的、数据范围、`valid_until`、`revoked_at`、同意证据/时间戳；把 Pix 条目与同意关联，`raw` 保留原始载荷但要有删除路径。[S2][S29]
3. **支持按同意撤销/目的结束的删除或停止处理**：不能只支持“整户删除”。RC 1 第 36 条第 7 款、LGPD 第 15/18 条要求目的结束/撤销后删除；现有契约的 append-only 模型需要“按 consent 删除/墓碑/不可读化”的例外。[S2][S29]
4. **最小化数据**：只请求/接收 Pix 交易所需字段；不要请求全量 Open Finance 范围；不要从交易数据推断未共享的数据（避免第 38 条第 XVII 项的逆向重建风险）。[S2][S10]
5. **安全与审计**：访问控制、日志、事件响应、分包清单、删除证明、BCB/整合机构审计配合；如果做合作实体，准备年度 CVM 注册审计师的核查材料。[S2]
6. **导出边界**：`/v1/export` 和 read token 应限定为“owner 自己使用”；如果 owner 把 read token 给第三方 AI agent，pixhist 要能区分“owner 的代理”与“第三方的转共享”，否则可能违反第 38 条第 XIII 项。[S2]
7. **命名/营销**：不要使用“banco”“instituição de pagamento”等 SFN/SPB 机构特征词；不要声称自己是 Open Finance 参与者/接收方，除非确实获得 BCB 授权并注册。[S2][S3]
8. **数据位置**：如果自托管在巴西境外，合作协议必须评估国家/地区并遵守 LGPD 国际传输规则；RC 1 第 36 条第 3 款、第 37 条第 4 款、第 38 条第 III 项要求写明数据出境地点。[S2][S29]
9. **PJ/代表授权**：owner 是 CNPJ 时，Open Finance 同意可能由法定代表人/代表作出；pixhist 的 `holder_document` 校验只能证明文档一致，不能证明签字人有权代表公司。需要合同/授权书/整合机构的同意流程来补足。[S2][S29]
10. **`endToEndId` 可用性（已核对）**：Open Finance Accounts API 2.5.1 的 `AccountTransactionsData` 只有 `transactionId`（机构自定义，pattern `^[a-zA-Z0-9][a-zA-Z0-9-]{0,99}$`）与 `creditDebitType`，全文对 `endToEndId` 为 0 命中。因此 `open_finance` 连接器无法直接拿到 Pix e2e；pixhist 的“以 e2e 为 commit sha”模型需要 fallback（例如 `transactionId` + account + amount + datetime），或由客户另行提供带 e2e 的收据/CSV。原始契约见 `docs/CONTRACT.md` 的 `open_finance` 条款，需要协调者决策。[S39][S2]

### 8.2 不得做（must not do）

- 不要在没有 BCB 授权/Diretório 注册的情况下自称“Open Finance 接收方”或直接调用传输方 API。[S2][S11]
- 不要用合作协议让合作实体“以整合机构名义”对外共享。[S2]
- 不要把 Open Finance 数据转共享给第三方，或把“导出给 AI agent”做成对第三方的数据转售；第 38 条第 XIII 项明确禁止。[S2]
- 不要逆向重建客户交易数据；第 38 条第 XVII 项明确禁止。[S2]
- 不要在目的结束后继续保留数据；第 36 条第 7 款要求删除。[S2]
- 不要在合作协议之外向传输方披露同意目的；第 10 条第 4 款禁止，第 5 款仅对合作协议等例外。[S2]
- 不要用格式合同、预勾选、推定同意取得 Open Finance 同意；第 10 条第 3 款禁止。[S2]
- 不要在最低调用量内向传输方收费，也不要对支付发起的调用收费；第 42/43 条的限制要遵守。对客户如何收费由你与客户的合同及适用监管决定，不属 RC 1 第 42/43 条的调整对象。[S2]
- 不要把“云处理/存储”写进合作协议对象；第 38 条第 1 款第 III 项禁止，云服务另按云监管规则签约。[S2][S31]

### 8.3 应该记录/文档化（should document）

- 一张“数据流与角色图”：传输方 → 整合机构 → pixhist → owner/agent；每个箭头的法律角色、合同、同意、证书、日志。[S2]
- 每个连接器的“法律基础/来源”说明：`receipt`（客户提供）、`api`（客户/自有系统推送）、`open_finance`（整合机构提供）、`bcb_pix_webhook`（客户自己的 PSP webhook）。[S2]
- 同意生命周期：取得、记录、变更、撤销、删除、证明；与 `pix` 条目的关联。[S2][S29]
- 删除语义：整户删除 vs 按 consent 删除 vs 墓碑；append-only 的例外规则。[S2][S29]
- 导出边界：owner-only、read token 的用途、第三方 agent 的处理者身份。[S2]
- 数据位置/国际传输：自托管部署的国家/地区、云/备份、LGPD 第 33-36 条评估。[S29]
- 安全/审计：事件响应、分包清单、年度审计、BCB/整合机构访问。[S2]
- 命名/营销审查：避免 SFN/SPB 机构特征词和“参与者”误述。[S2]
- `endToEndId`/去重 fallback 的技术验证记录。[S2]

### 8.4 契约层面的缺陷/歧义（报告给协调者，不直接改 CONTRACT.md）

1. **append-only 与删除义务冲突**：契约说“Entries are never edited or deleted one by one. The only deletion is erasing the whole owner.” 但 RC 1 第 36 条第 7 款、LGPD 第 15/18 条要求按同意撤销/目的结束删除。产品需要“按 consent 删除/不可读化/墓碑”的机制，或在 Open Finance 连接器上明确不落入该制度（例如只做纯 operador，且控制者负责删除）。[S2][S29]
2. **没有 consent 对象**：契约只有 `pix`、`accounts`、`tokens`；没有 `consent_id`、目的、有效期、撤销。接 Open Finance 时无法证明合规。[S2]
3. **`open_finance` 连接器暗示直接连接**：契约把它描述为“Open Finance Brasil Accounts API transactions response”，但没有说明数据来自哪个参与者/整合机构、谁是控制者、同意在哪取得。需要补来源/角色字段或文档。[S2]
4. **`raw` 保留**：原始载荷可能包含超出 Pix 条目的个人数据；删除/最小化义务要覆盖 `raw`，而不仅是扁平字段。[S2][S29]
5. **导出给 agent**：`/v1/export` + read token 无法区分 owner 自己的 agent 与第三方转共享；需要合同/技术限制，否则与第 38 条第 XIII 项冲突。[S2]
6. **同一 owner 规则**：CNPJ 的 matriz/filiais 共享 8 位根，但 Open Finance 同意是按客户/机构/代表作出的；不能假定一个 owner 的同意覆盖整个集团。[S2][S29]
7. **e2e 依赖（已核实）**：Open Finance Accounts API 2.5.1 不返回 `endToEndId`；契约的“identity is e2e”在 `open_finance` 连接器上无法成立，必须有 fallback 规则（`transactionId` + account + amount + datetime），或把 `open_finance` 定位为“补充来源”，由收据/CSV 提供 e2e。[S2][S39]

---

## 9. 无法从一手来源确认的事项

1. **每个机构的具体月度分摊金额**：IN 485 只公布“占月度总费用的百分比”，没有公布每个机构的绝对金额；2025 年 R$ 162 百万是“投资与运营”总支出，不一定等于当月分摊基数。文中的 R$ 1,620/年、R$ 135/月是【推算】，不是官方报价。[S7a][S25]
2. **v10 合并文本的最终官方地位**：v10 是 BCB 页面的“Texto vigente compilado”，但带“Interno”水印；正式引用应以 DOU（RC 1：2020-05-05；RC 21：2026-10-26）为准。未能确认 v10 是否就是 BCB 对外发布的最终“texto vigente compilado”，还是内部排版版本。[S1][S2][S3]
3. **RC 5/2022 是否对 RC 1 有任何间接影响**：RC 5/2022 是 Open Finance 与 SUSEP 的互操作性规范；BCB 的 RC 1 页面把它列为“Normas Vinculadas”，但 RC 1 的修订清单没有它。未确认它是否改变数据接收方的义务。[S1][S28]
4. **“纯 operador”是否需要额外的 BCB 外包/云审批**：RC 1 第 36 条第 11 款只把纯 operador 排除在合作协议制度之外；LGPD 和云/网络安全规则仍适用。未确认 BCB 是否要求参与者在云/外包合同中逐项报备 operador。[S2][S29][S31]
5. **合作实体是否可以是境外实体**：RC 1 第 36 条第 3 款、第 37 条第 4 款、第 38 条第 III 项允许在评估国家/地区后向境外共享；LGPD 第 33-36 条有国际传输规则。未确认 BCB 对“合作实体在境外”的具体操作要求/审批。[S2][S29]
6. **整合机构是否必须是“接收方”**：第 2 条第 XVI 项定义“instituição integradora”为“instituição receptora de dados que celebra contrato de parceria...”，因此它必须是接收方。未确认是否存在“传输方-only 的整合机构”安排；按定义不应存在。[S2]
7. **互惠是否有单独的细则**：除第 4 条第 V 项、第 6 条第 3 款、第 6 条第 7 款外，未找到单独的“reciprocidade”条款；具体到某类机构（例如不持有账户的 IP）如何履行传输接口，需 BCB/治理结构的进一步指引。[S2][S14]
8. **Open Finance Accounts API 是否返回 `endToEndId`**：已核对 2.5.1 规范，不返回；`AccountTransactionsData` 只有 `transactionId`、`creditDebitType` 等字段，全文无 `endToEndId`。因此“从 Accounts API 取 e2e”在已发布规范下不可行；pixhist 需要 fallback 或改由客户提供带 e2e 的资料。[S39]
9. **当前参与者数量**：年报说“mais de 170 instituições”按月分摊；门户“Quem Participa”可能列出更多/更少（含不同状态）。未确认精确数字。[S25][S33]
10. **Resolução CMN nº 4.658/2018 与 4.553/2017 的正文/日期**：本报告只在 RC 1 官方页的“Base Legal”与“Normas Vinculadas”中核对了编号与适用范围，未逐条读取 4.658/4.553 正文；4.658 的具体日期（2018-04-26）来自常识性记忆，未从一手页面复核。若用于正式法律意见，应另读原文。
11. **证书标准 3.0 的发布日期/过渡时间表**：页面标题为“Padrão de Certificados Open Finance Brasil 3.0”，描述了 Família AE 过渡和 BRSeal 未来 Família SE；未提取其正式发布日期和 BCB 的强制时间表。[S18]
12. **FAPI 规范的最终状态**：OFB-FAPI-1-ID3 是“Implementers Draft 3”，不是 OIDF 的最终标准；OIDF 认证是实际操作门槛。未确认 Open Finance Brasil 是否计划升级到新的 FAPI 版本。[S20][S23]
13. **Manual de Segurança v5.0 的具体条款**：只确认了 IN 720/2026 发布 v5.0；未逐条阅读其证书/加密/事件要求。[S27]
14. **BCB 对既有合作协议的适配时间表**：RC 21 第 52-A 条要求 2026-12-01 前提交合作实体清单，并“observado cronograma a ser definido pelo Banco Central do Brasil”；截至报告日未找到该时间表。[S3][S4]
15. **ANPD 对 Open Finance 合作协议的具体指引**：未找到 ANPD 专门针对 Open Finance 合作协议的指南；本报告以 LGPD 条文和 RC 1 为主。[S29]
16. **“Regras de custeio”页面是否有额外费用**：该页面通过 Cloudflare 返回 403，未能读取；本报告使用 IN 485、Regulamento de Custeio、年报和 OIDF 费率。[S7][S24][S25][S22]
17. **门户“Critérios de Participação”与 RC 21 的差异是否是最终政策**：该页面早于 RC 21 一周，仍写“其他机构交易数据”禁令和“BCB 授权”表述；未确认这是门户滞后还是治理结构的保守解释。以 RC 1 合并文本为准，但签约前应让对方法务确认。[S14][S2]

---

## 10. 来源

下列 S1-S39 为本文引用或核查过的一手来源；其中 S8、S9、S12、S26、S32、S34、S36 用于背景核对（强制参与豁免、JSR、角色定义、治理页面、协会、总览、参与标准），未在正文逐条标注。

| ID | 来源 | URL |
|---|---|---|
| S1 | BCB：Resolução Conjunta nº 1/2020 官方页（含“Texto vigente compilado”、DOU、Normas Vinculadas） | <https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20Conjunta&numero=1> |
| S2 | BCB：RC 1/2020 合并文本 v10（含 RC 21/2026），PDF 34 页 | <https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf> |
| S3 | BCB：Resolução Conjunta nº 21/2026 官方页 | <https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20Conjunta&numero=21> |
| S4 | LegisWeb：RC 21/2026 全文镜像（DOU 2026-10-26，Seção 1，p. 32/33） | <https://www.legisweb.com.br/legislacao/?id=503373> |
| S5 | BCB：Resolução BCB nº 32/2020 官方页 | <https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=32> |
| S5a | LegisWeb：Resolução BCB nº 32/2020 全文镜像（含 86/2021、294/2023、398/2024 修订） | <https://www.legisweb.com.br/legislacao/?id=403587> |
| S6 | BCB：Resolução BCB nº 400/2024 官方页 | <https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=400> |
| S7 | BCB：Instrução Normativa BCB nº 485/2024 官方页 | <https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Instru%C3%A7%C3%A3o%20Normativa%20BCB&numero=485> |
| S7a | LegisWeb：IN BCB 485/2024 全文与附表 I/II | <https://www.legisweb.com.br/legislacao/?id=461489> |
| S8 | BCB：Resolução BCB nº 295/2023（强制参与豁免） | <https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=295> |
| S9 | BCB：Resolução BCB nº 406/2024（JSR 支付发起） | <https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=406> |
| S10 | BCB：Circular nº 4.015/2020（Open Finance 数据/服务范围） | <https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Circular&numero=4015> |
| S11 | BCB FAQ：哪些银行/机构参与 Open Finance（2025-09-17 更新） | <https://www.bcb.gov.br/meubc/faqs/p/os-bancos-e-instituicoes-que-participam-do-open-finance> |
| S12 | BCB FAQ：参与机构的功能（2025-07-24 更新） | <https://www.bcb.gov.br/meubc/faqs/p/funcoes-das-instituicoes-participantes-do-open-finance> |
| S13 | Open Finance Brasil：Como Participar | <https://openfinancebrasil.org.br/como-participar/> |
| S14 | Open Finance Brasil：Critérios de Participação（2026-10-15 发布；早于 RC 21） | <https://openfinancebrasil.org.br/criterios-de-participacao/> |
| S15 | Open Finance Brasil：Certificação | <https://openfinancebrasil.org.br/certificacao/> |
| S16 | Open Finance Brasil：Diretrizes Gerais de Certificação de Conformidade | <https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/280297514/Diretrizes+Gerais+de+Certifica%C3%A7%C3%A3o+de+Conformidade> |
| S17 | Open Finance Brasil：Passo a passo de cadastro no Diretório（PDF） | <https://openfinancebrasil.org.br/wp-content/uploads/2026/10/Open_Finance_cadastro_diretorio_passo_a_passo.pdf> |
| S18 | Open Finance Brasil：Padrão de Certificados Open Finance Brasil 3.0 | <https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/2127298593> |
| S19 | Open Finance Brasil：Guia do Usuário para Instituições Receptoras de Dados e Iniciadores de Pagamento (TPP/PISP) | <https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/240648607> |
| S20 | Open Banking Brasil：Open Finance Brasil Financial-grade API Security Profile 1.0 ID3（GitHub） | <https://github.com/OpenBanking-Brasil/specs-seguranca/blob/main/open-banking-brasil-financial-api-1_ID3.md> |
| S21 | Open Banking Brasil：Dynamic Client Registration Profile 1.0 ID3（GitHub） | <https://github.com/OpenBanking-Brasil/specs-seguranca/blob/main/open-banking-brasil-dynamic-client-registration-1_ID3.md> |
| S22 | OpenID Foundation：Certification Fee Schedule（FAPI 1 会员/非会员费率） | <https://openid.net/certification/fees/> |
| S23 | OpenID Foundation：Certified FAPI1 RP – Brazil Open Finance（FAPI-BR v2） | <https://openid.net/certification/certified-fapi1-rp-brazil-open-finance-fapi-br-v2/> |
| S24 | Open Finance Brasil：Regulamento de Custeio（2025-01-27 批准） | <https://openfinancebrasil.org.br/wp-content/uploads/2026/10/Regulamento_do_Custeio_OFB.pdf> |
| S25 | Open Finance Brasil：Relatório Anual 2025（2025 年 R$ 162 百万；累计 R$ 495 百万；170+ 机构） | <https://openfinancebrasil.org.br/wp-content/uploads/2026/10/Open-Finance-Brasil-Relatorio-Anual-2025-PT.pdf> |
| S26 | Open Finance Brasil：Regulamentação e Governança | <https://openfinancebrasil.org.br/regulamentacao-e-governanca/> |
| S27 | Open Finance Brasil：Atos Normativos（IN 720/2026、759/2026、615/2025、588/2025 等） | <https://openfinancebrasil.org.br/atos-normativos/> |
| S28 | Open Finance Brasil：Marcos Regulatórios（Res. 295/2023、400/2024、406/2024、Circular 4.015/2020 等） | <https://openfinancebrasil.org.br/marcos-regulatorios/> |
| S29 | Planalto：Lei nº 13.709/2018（LGPD） | <https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm> |
| S30 | Resolução CMN nº 4.553/2017（S1/S2 等分段）——经 RC 1 官方页“Normas Vinculadas / Base Legal”核对；单页直接抓取在 SPA 下未渲染正文 | <https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4553> |
| S31 | Resolução CMN nº 4.658/2018（网络安全/云）——经 RC 1 官方页“Cita Resolução CMN nº 4.658/2018, Capítulos III, IV e V”核对；单页直接抓取在 SPA 下未渲染正文 | <https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4658> |
| S32 | Open Finance Brasil：Associação Open Finance | <https://openfinancebrasil.org.br/associacao-open-finance/> |
| S33 | Open Finance Brasil：Quem Participa | <https://openfinancebrasil.org.br/quem-participa/> |
| S34 | BCB：Open Finance（总览） | <https://www.bcb.gov.br/estabilidadefinanceira/openfinance> |
| S35 | Open Finance Brasil：Consumidor（客户可撤销共享等宣传说明） | <https://openfinancebrasil.org.br/consumidor/> |
| S36 | BCB：Sou instituição participante do Open Finance（参与标准/豁免） | <https://www.bcb.gov.br/estabilidadefinanceira/openfinance_participantes> |
| S38 | BCB：Autorização de instituições（授权入口） | <https://www.bcb.gov.br/estabilidadefinanceira/autorizabc> |
| S39 | OpenBanking-Brasil all-services-repo：Accounts API 2.5.1 OpenAPI（用于核对 `transactionId` / `endToEndId`） | <https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml> |

---

## 11. Implications for pixhist：小型独立产品的现实路径（负担从低到高）

### 路径 A：只用客户自己提供的数据（receipt / CSV / OFX / PDF / share sheet）

**做法**：pixhist 不接 Open Finance；客户从银行 App 分享收据、导出 OFX/CSV、上传 PDF 对账单，或由客户自己的脚本推送 canonical JSON。`receipt` 连接器就是这条路径。[S2]

**监管负担**：最低。
- 不需要 BCB 授权、Diretório、ICP-Brasil、FAPI/DCR、功能认证。[S2][S11]
- 若**自然人 owner 在自己的设备上自行部署、纯自用且不具经济目的**，该处理可能落入 LGPD 第 4 条第 I 项“fins exclusivamente particulares e não econômicos”的适用除外；若由 pixhist 或任何公司作为托管服务运营，则不适用该除外，需承担控制者/处理者的告知、合法性基础、安全、删除、数据主体权利、国际传输等义务。两种情形都要在文档中写明；即使 LGPD 不适用，Open Finance 的规则（若接 Open Finance）仍然适用。[S29][S2]
- 需要防止客户上传他人数据/敏感数据；需要 `unparseable_receipt`、大小限制、保留策略。[S2]

**优点**：可立即做、可自托管、无准入许可、全球部署相对简单。
**缺点**：覆盖率取决于客户是否愿意导出；无法自动、持续地聚合所有银行；数据可能不完整/延迟。

**结论**：这是 pixhist 当前最现实、负担最低的路径；应把 `receipt` 作为默认，而不是把 `open_finance` 作为默认。[S2]

### 路径 B：作为某个参与者的纯 operador（LGPD art. 5º, VII）

**做法**：pixhist 为一家 BCB 授权机构/整合机构提供白标/后端服务；该机构是控制者，pixhist 只按指示处理数据，不决定目的、不用于自己的产品、不转共享。RC 1 第 36 条第 11 款把纯 operador 排除在合作协议制度之外。[S2][S29]

**监管负担**：低-中。
- 不需要 BCB 授权、Diretório、ICP-Brasil、FAPI/DCR（这些由控制者/参与者承担）。[S2][S18][S19]
- 需要与控制者的数据处理合同、安全措施、分包管理、事件通知、删除、审计配合；LGPD 第 37-39 条、第 42 条仍适用。[S29]
- 如果托管在云上，还要符合控制者的云/网络安全规则（Res. CMN 4.658/2018 及 BCB 的具体云规则）。[S31]

**优点**：不需要牌照；可以服务多个参与者；收入模式清晰（B2B）。
**缺点**：没有直接面向数据主体的产品控制权；不能把数据用于自己的分析/模型；控制者决定目的和保留；品牌是控制者的。

**结论**：如果 pixhist 想服务银行/聚合器，这是比“自己拿牌照”轻得多的路径；但它不是“pixhist 自己拥有 Open Finance 数据”的路径。[S2][S29]

### 路径 C：作为整合机构的 entidade parceira（RC 1 第 36 条，RC 21 后）

**做法**：pixhist 与一家作为数据接收方的参与者（银行、IP、SCD/SEP、合作社，或市场所称的“聚合器”——它本身必须是 BCB 授权并注册为接收方的机构）签合作协议；整合机构通过 Open Finance 取得多银行数据，按第 36 条转交 pixhist；同意在整合机构环境取得，明确指向 pixhist；pixhist 用自己的产品处理，按目的使用，接受年度审计、删除、不得转共享等约束。[S2][S3][S4]

**监管负担**：中。
- 不需要 BCB 授权、Diretório 参与者身份、ICP-Brasil BRCAC/BRSeal、OIDF FAPI RP 认证（这些是整合机构的）。[S2][S18][S19]
- 需要：合作协议（第 38 条全套条款）、年度 CVM 注册审计师核查（第 37 条第 5 款、第 38 条第 XX 项）、安全/审计/事件/分包/BCB 访问、删除、不得转共享/逆向重建、命名限制、云服务单独合同、国际传输评估。[S2][S29]
- 需要与整合机构做技术集成（通常是整合机构的私有 API/文件/消息），而不是直接调用传输方 API。[S2][S19]

**优点**：pixhist 可以拥有自己的产品、自己的客户关系、跨银行数据；不需要牌照；这是“小型独立产品做 Open Finance 聚合”的现实甜点区。
**缺点**：依赖整合机构；同意必须由整合机构取得且明确指向 pixhist（pixhist 不能自己替代）；年度审计/安全要求对小团队是实质成本；不能转共享/转售；整合机构会把监管风险通过合同转移给 pixhist；云对象限制可能影响 SaaS 架构；**若只走 Accounts API，拿不到 Pix `endToEndId`**，pixhist 的去重键需要 fallback，或要求整合机构另行提供带 e2e 的数据（这属于商业/技术谈判，不是 Open Finance 规范保证）。[S2][S39]

**结论**：如果 pixhist 一定要做“自动多银行 Open Finance 聚合”，这是最现实的法律路径；前提是找到愿意做整合机构的参与者，并接受其审计/合同要求。[S2][S3]

### 路径 D：自己成为 BCB 授权机构 + Open Finance 参与者

**做法**：申请成为支付机构（IP）、SCD、SEP、银行、合作社、金融公司等；取得 BCB 授权；注册 Diretório；实现传输/接收 API；ICP-Brasil 证书；FAPI/DCR + 功能认证；治理分摊；指定负责人；报告、审计、监控、事件、云合规。[S2][S5][S6][S7][S13][S16][S18][S19]

**监管负担**：最高。
- BCB 授权的资本、治理、合规、内部控制、风险管理、审计要求（具体取决于机构类型）。[S11][S38]
- Diretório 注册、角色声明、SSA、证书、DCR。[S17][S19]
- 安全认证（OIDF FAPI 1：会员 US$ 1,000/非会员 US$ 5,000，每部署、OP/RP 分别付费）+ 功能认证 100%。[S22][S16]
- 治理分摊（IN 485 档位；2025 年总支出 R$ 162 百万的规模）。[S7a][S25]
- 负责人、报告、审计、监控、BCB 访问、事件、云规则。[S2][S6]
- 如果该机构持有可共享的账户/产品数据，必须同时具备传输方接口（互惠）；不能只做“纯接收方”。[S2][S14]

**优点**：完全控制数据流、可以直接面向客户、可以自己做整合机构/与合作实体签约。
**缺点**：时间/资本/合规成本最高；对小团队通常不现实；即使拿到牌照，仍要承担全部 Open Finance 技术与治理义务。

**结论**：除非 pixhist 的目标是成为持牌金融基础设施，否则不建议走这条路径；它更适合有资本和合规团队的 fintech/银行。[S2][S6][S7]

### 路径对比（负担从低到高）

| 维度 | A. 客户提供数据 | B. 纯 operador | C. entidade parceira | D. 授权参与者 |
|---|---|---|---|---|
| BCB 授权 | 不需要 | 不需要 | 不需要 | **需要** |
| Diretório | 不需要 | 不需要 | 不需要（整合机构需要） | **需要** |
| ICP-Brasil 证书 | 不需要 | 不需要 | 不需要（整合机构需要） | **需要** |
| FAPI/DCR/功能认证 | 不需要 | 不需要 | 不需要（整合机构需要） | **需要** |
| 治理分摊 | 不需要 | 不需要 | 不需要（整合机构承担） | **需要** |
| 年度 CVM 审计 | 不需要 | 不需要 | **需要**（合作实体能力核查） | 需要（参与者审计） |
| 数据用途自主权 | 高（客户数据） | 低（按控制者指示） | 中（按同意目的） | 高 |
| 多银行自动聚合 | 否 | 取决于控制者 | **是**（通过整合机构） | **是** |
| 转共享/转售 | 受 LGPD 限制 | 禁止（operador） | **禁止**（第 38 条第 XIII 项） | 受 Open Finance 规则限制 |
| 典型时间 | 天/周 | 1-3 个月 | 3-9 个月 | 12-24+ 个月 |
| 典型成本 | 低 | 低-中 | 中（审计/安全/合同） | 高（授权/认证/治理） |

（时间/成本为【解读】的数量级估计，不是官方数据；监管义务来源见各行引用。）

### 负担从低到高（推荐顺序）

1. **路径 A（最低负担，先做）**：客户自己提供的数据——receipt / CSV / OFX / PDF / share sheet。无 BCB 准入、无 Diretório/证书/FAPI；只承担 LGPD 控制者义务。当前契约已经支持，应作为默认连接器。[S2][S29]
2. **路径 B（低-中）**：作为某个参与者/整合机构的纯 operador。无 BCB 准入；按控制者指示处理，不能自用、不能转共享；需要数据处理合同、安全、分包、事件、删除、审计配合。[S2][S29]
3. **路径 C（中）**：作为整合机构的 entidade parceira。无 BCB 准入、无需 Diretório/ICP-Brasil/FAPI（这些由整合机构承担）；但需第 38 条全套合同、年度 CVM 注册审计师核查、按目的删除、不得转共享/逆向重建、不得云对象化、命名限制、国际传输评估。[S2][S3]
4. **路径 D（最高负担）**：自己取得 BCB 授权并注册为参与者。需要 Diretório 注册、ICP-Brasil BRCAC/BRSeal、FAPI/DCR 与 100% 功能认证、治理分摊、互惠传输接口、治理/报告/审计/监控体系。[S2][S5][S6][S7a][S16][S18][S19]

**一句话**：pixhist 应先做路径 A；要做 Open Finance 聚合就走路径 C；路径 B 适合 B2B 白标；路径 D 只在有资本与合规团队时考虑。即便走 C，也要预先解决“Accounts API 无 `endToEndId`”带来的去重键问题。[S2][S3][S29][S39]
