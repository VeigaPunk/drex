# Banco Pan — 银行兼容性侦察（DREX）

调研日期：2026-12-08。范围：Banco Pan 的 Pix 收款、Pix 发送、流水/对账单、回单、Open Finance、接入成本，以及 DREX 为兼容它需要做的工作。仓库只读；本文件与 `banco-pan.json` 是唯一产出。

证据等级：**BCB 官方数据 / 机构官方文件** > **机构官网与开发者门户** > **Open Finance 官方目录与规范** > **聚合商官方文档** > **第三方开源解析器（仅作布局旁证）**。凡未能从一手来源确认的，正文写 `unknown`，并在最后一节列出。

**五句话结论**

1. 账户持有人实际打交道的是 **BANCO PAN S.A.**，ISPB **59285411**，CNPJ **59.285.411/0001-13**，COMPE **623**，Banco Múltiplo，Pix 直接且义务型参与者，交易账户提供方；BCB 名单同时把 **PAN FINAN**（ISPB 02682287，CNPJ 02.682.287/0001-02）列为另一家间接参与者，它不是零售开户行。
2. BTG Pactual 在 **2026-01-23** 完成的是 **Incorporação de Ações（股份并入）**，不是把 Banco Pan 这个银行法人并入 BTG；Banco PAN S.A. 仍是独立银行/品牌，BTG 成为唯一股东，PAN 的股票退市、CVM 公众公司注册于 2026-03-30 注销。个人账户、App、开发者门户与 Open Finance 参与者身份仍按 Banco Pan 独立存在。
3. Banco Pan **没有公开的 API Pix**（收款侧没有 `cob`/`cobv`/`webhook`/`GET /pix` 产品），开发者门户只卖三类信贷 API，且只对已有商业关系的伙伴开放；因此 OAuth scopes、证书、沙箱、回调认证、重试、payload 偏差均无公开文档。
4. Banco Pan **没有公开的 Pix 发送 API、发送 webhook 或历史列表 API**；也 **没有公开的账户流水（extrato）API**。个人客户能拿到的是 App 内 PDF 对账单和 App 分享的回单；Open Finance 侧它是数据提供方（accounts 2.5.1 等），但 Open Finance 的交易行没有 `endToEndId`，也没有对手方姓名。
5. 今天 DREX 对个人客户的最佳路径是 **回单分享 + Open Finance 聚合商（Pluggy/Belvo/Klavi）**，不是直连；公司客户在 Pan 没有 PJ 存款账户，官方页面直接把人导到 **BTG Pactual Empresas**（另一 ISPB 30306294）。

---

## 1. Identity / 身份

### 1.1 法人、ISPB、COMPE

| 角色 | 官方名称（BCB） | ISPB | CNPJ | COMPE | 类型 | Pix 参与 |
|---|---|---|---|---|---|---|
| **账户持有人实际开户的银行** | `BANCO PAN` / `Banco Pan S.A.` | **59285411** | 59.285.411/0001-13 | **623** | Banco Múltiplo | 直接、义务型、Provedor de Conta Transacional、不发起支付、非 FSS |
| 集团内金融公司（不是零售开户行） | `PAN FINAN` / `PAN FINANCEIRA S.A.` | 02682287 | 02.682.287/0001-02 | 555 | Sociedade de Crédito, Financiamento e Investimento | 间接、可选型、Provedor de Conta Transacional、可发起支付、非 FSS |
| 名称相近但无关 | `TERPAN IP LTDA` | 14615234 | 14.615.234/0001-58 | — | IP 非 BCB 授权 | 间接、可选型 |

来源：

- BCB《Lista de participantes ativos do Pix》2026-12-07 CSV，表头为 `Nome Reduzido;ISPB;CNPJ;Tipo de Instituição;Autorizada pelo BCB;Tipo de Participação no SPI;Tipo de Participação no Pix;Modalidade de Participação no Pix;Iniciação de Transação de Pagamento;FSS`；第 36 行是 `BANCO PAN;59285411;59.285.411/0001-13;Banco Múltiplo;Sim;Direta;Obrigatória;Provedor de Conta Transacional;Não;Não`，第 729 行是 `PAN FINAN;02682287;02.682.287/0001-02;Sociedade de Crédito, Financiamento e Investimento;Sim;Indireta;Facultativa;Provedor de Conta Transacional;Sim;Não`：
  <https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv>
- BCB STR 参与者表：`59285411,BANCO PAN,623,Não,RSFN,Banco Pan S.A.,22/04/2002` 与 `02682287,PAN FINAN,555,Não,RSFN,PAN FINANCEIRA S.A. - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTOS,03/07/2023`：
  <https://www.bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.csv>
- 仓库自带映射把 `BANCO PAN`（59285411）的 `short_name` 设为 `Banco Pan`：
  <https://github.com/VeigaPunk/drex/blob/main/server/data/participants.json>
- Pan 的 Play Store 页面自报 `Banco PAN S.A. - Instituição Financeira. CNPJ nº 59.285.411/0001-13`，并说明 `PAN FINANCEIRA S.A. – Crédito, Financiamento e Investimentos. CNPJ/ME nº 02.682.287/0001-02` 是 Banco PAN S.A. 的公司：
  <https://play.google.com/store/apps/details?id=br.com.bancopan.cartoes>

**不要混用的点**：`PAN FINAN` 有独立的 ISPB 和 COMPE，且在 BCB 表里“可发起支付 = Sim”；这不代表 Banco Pan 的零售账户 API 能发起 Pix。DREX 的账户身份应只认 **59285411 / 623**。

### 1.2 客户群：个人 vs 公司

- **个人（PF）= 有**：Conta Digital、Pix、Pix 自动、Pix 信用分期、信用卡、贷款等，Play 页面称“mais de 32 milhões de pessoas”使用其数字账户：
  <https://play.google.com/store/apps/details?id=br.com.bancopan.cartoes>
  Pix 产品页（个人）：
  <https://www.bancopan.com.br/financeira/produtos/pix/>
- **公司（PJ）存款账户 = 没有**：Banco Pan 的官方“Conta PJ”页面写得非常直接：**“Para o seu negócio, abra conta PJ no BTG. Para a sua vida, mantenha o seu dinheiro rendendo na Conta Digital do PAN.”** 该页的“Conta Digital PJ”按钮指向 `https://empresas.btgpactual.com/`，公司卡也写成“Cartão BTG Pactual Empresas”：
  <https://www.bancopan.com.br/institucional/empresas/>
  因此 `segments.company = false`（指存款/账户关系）；Banco Pan 仍可能向企业提供工资代发/授信等信贷合作，但这不是可开户的 PJ 账户。
- 该页 FAQ 仍写“O BTG é o único controlador do Banco PAN, com 75% das ações”，这是 2024 年交叉销售页面的旧口径；股权事实以 2026-01-23 的 Fato Relevante 为准（见 1.3）。

### 1.3 与 BTG Pactual 的当前关系（2026-12）

结论：**BTG 是唯一股东，但 Banco Pan 这个银行法人仍独立存在**。2025-10 至 2026-01 完成的是两步 **incorporação de ações**（股份并入），不是公司合并（incorporação de sociedade）：

1. **Banco Sistema** 先并入 Banco PAN 中它尚未持有的全部股份（`Incorporação de Ações – Banco PAN`）；
2. **BTG Pactual** 再并入 Banco Sistema 中它尚未持有的全部股份（`Incorporação de Ações – Banco Sistema`）。
   交割日 **2026-01-23**；BCB 批准 **2025-12-15**；PAN 股东按 **0.2157 Unit** 换 1 股 PAN；PAN 股票在 2026-01-23 收盘后停止在 B3 交易，2026-01-26 起只交易 BPAC11。
   官方 Fato Relevante（Banco PAN 与 BTG 联署，2026-01-23）：
   <https://ri.bancopan.com.br/Download.aspx?Arquivo=/XpLnXJO56GooxmuXEYFMA==&IdCanal=PKsWOs3WiEQoC66acBMANg==&linguagem=pt>
   2026-01-12 的详细 Fato Relevante（两步股份并入、交割条件）：
   <https://ri.bancopan.com.br/Download.aspx?Arquivo=LLHHd1ZOeAjluEVLcxs2sQ==&IdCanal=PKsWOs3WiEQoC66acBMANg==&linguagem=pt>
2. **CVM 公众公司注册注销**：2026-03-30 Fato Relevante 宣布 CVM 于当日批准 Banco PAN 自愿注销 A 类公众公司注册：
   <https://ri.bancopan.com.br/Download.aspx?Arquivo=tY7zy+cz5ow0hKdm5qs8Bg==&IdCanal=PKsWOs3WiEQoC66acBMANg==&linguagem=pt>
   RI 文件列表（含上述三份）：
   <https://ri.bancopan.com.br/listgroup.aspx?idCanal=PKsWOs3WiEQoC66acBMANg==&linguagem=pt>
3. **Open Finance 目录仍把 Banco PAN 作为独立组织**，并把 `ParentOrganisationReference` 指向 BTG 的 CNPJ **30306294000145**：
   <https://data.directory.openbankingbrasil.org.br/participants>
4. **银行法人仍活跃**：BCB 2026-12-07 的 Pix 参与者表仍列 `BANCO PAN` 为直接、义务型参与者（见 1.1）；Open Finance 目录里 Pan 的 `accounts 2.5.1` 认证日期为 **2026-07-25**、`payments-pix 5.0.0` 为 **2026-05-18**、`consents 3.3.1` 等均为 Active：
   <https://data.directory.openbankingbrasil.org.br/participants>
5. **App 与门户仍分开**：Banco Pan 的个人 App 是 `br.com.bancopan.cartoes`（Play，2026-12-03 更新）：
   <https://play.google.com/store/apps/details?id=br.com.bancopan.cartoes>
   BTG 的企业/开发者入口是 `https://developer.btgpactual.com/`（公开落地页，文档需登录）：
   <https://developer.btgpactual.com/>
   Pan 自己的开发者门户是 `https://developers.bancopan.com.br/`，两者不是同一个门户。
6. **PJ 账户明确在 BTG**：见 1.2 的官方页面。也就是说，“BTG 控股/唯一股东”没有把 Pan 的个人账户迁到 BTG；至少到 2026-12，两者仍是分开的账户体系、App 和 API 门户。

---

## 2. Banco Central API Pix（收款侧）

### 2.1 是否提供、给谁

**没有公开的 API Pix 产品。** 证据：

- Banco Pan 的开发者门户只列三类 API，全部是信贷：
  - Empréstimo Consignado FGTS：<https://developers.bancopan.com.br/documentacao/emprestimo-consignado>
  - Financiamento de Veículos：<https://developers.bancopan.com.br/documentacao/financiamento-veiculos>
  - Empréstimo Garantia de Veículos（autopan）：<https://developers.bancopan.com.br/documentacao/autopan>
  门户首页：<https://developers.bancopan.com.br/>
- 门户 FAQ 说明访问只对已有商业关系的伙伴开放：“Por enquanto só estamos liberando o acesso para os parceiros que já tem uma relação comercial com o Pan.”；要联系 Gerente Comercial；先发 Sandbox 凭据，再申请生产：
  <https://developers.bancopan.com.br/suporte/faq>
- 门户没有任何 `cob`、`cobv`、`webhook`、`GET /pix`、`pix.read`、`pix.write` 或 Pix 沙箱的公开页面；站点 sitemap 与文档路由也只覆盖上述三类信贷产品。
- BCB 的 Pix 参与者表把 Pan 标为“Iniciação de Transação de Pagamento = Não”，即它不是通过 BCB API Pix 对外提供支付发起的 PSP（它仍是收款账户提供方）：
  <https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv>
- Pan 确实运行自己的 Pix 平台（2026-06 AWS 博客称其 Pix 平台服务 3000 万+ 客户并迁移到 EKS），但这是内部基础设施，不等于对客户开放 API：
  <https://aws.amazon.com/pt/blogs/aws-brasil/banco-pan-moderniza-o-pix-com-amazon-eks-alem-da-infraestrutura/>

因此：

| 项目 | 结论 | 依据 |
|---|---|---|
| 是否提供 | **否（无公开产品/文档）** | 开发者门户仅三类信贷 API；FAQ 只谈这些 API 的伙伴准入 |
| 给谁 | `unknown`（因为不提供） | — |
| 凭证获取 | 无 Pix 凭证流程；通用开发者 API 走 Gerente Comercial → Sandbox → 生产 | 门户 FAQ |
| OAuth scopes | 无公开 Pix scopes | 门户无 Pix 文档 |
| 证书要求 | 无公开 Pix mTLS 要求 | 同上 |
| 沙箱 | 无公开 Pix 沙箱；仅有信贷 API 的 Sandbox 流程 | 门户 FAQ |
| 文档 URL | <https://developers.bancopan.com.br/> | — |

### 2.2 Webhook（注册、认证、重试、payload 偏差）

**没有公开实现可核对。** 由于 Pan 不发布 API Pix 文档：

- 注册：`unknown`（没有 `PUT /webhook/{chave}` 的公开说明）。
- 回调认证：`unknown`（没有公开 mTLS CA、IP allowlist、header token 或 HMAC 说明）。BCB 规范本身只要求 mTLS，且回调 `security: []`：
  <https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml>
- 重试：`unknown`（BCB 不规定，PSP 自定；Pan 未公开 SLA）。
- 回调路径后缀：`unknown`。
- Payload 偏差：`unknown`/无（没有公开样本）。不能因为“没有文档”就断言它会发标准 `{"pix":[...]}`；如果未来拿到 Pan 的 webhook，必须按实测适配。
- `GET /pix` 收款列表：**没有公开文档**；最大窗口与保留期均 `unknown`。

### 2.3 对 DREX 的含义

不能为 Banco Pan 写“API Pix 适配器”。在 DREX 的四个 ingest 通道里，Pan 个人客户只能走 **receipt** 和 **open_finance**；`bcb_pix_webhook` 与 `api` 都不适用。

---

## 3. Pix enviado pelo titular（发送侧）

### 3.1 是否有 API / webhook / 历史列表

**没有公开的账户级发送 API、状态 webhook 或历史列表。**

- 开发者门户只有三类信贷 API，没有转账、Pix 支付、付款状态或交易列表：
  <https://developers.bancopan.com.br/>
- 官网/Play 只描述 App 内“Envie, receba e gerencie seus Pix”，没有开发者接口：
  <https://www.bancopan.com.br/financeira/produtos/pix/>
  <https://play.google.com/store/apps/details?id=br.com.bancopan.cartoes>
- BCB 表把 Pan 的“Iniciação de Transação de Pagamento”标为 **Não**：
  <https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv>

因此 JSON 里 `sent_pix.api = "no"`，其余能力（`carries_e2e`、`can_list_history`、`webhook`、`who`）保持 `unknown`。

### 3.2 Open Finance 的 payments-pix 不是“已发 Pix 历史”

Open Finance 目录显示 Pan 有 **payments-pix 5.0.0** 与 **payments-consents 5.0.0**，端点为：

- `https://matls-api-openbanking.bancopan.com.br/open-banking/payments/v5/pix/payments`
- `https://matls-api-openbanking.bancopan.com.br/open-banking/payments/v5/pix/payments/{paymentId}`

来源：<https://data.directory.openbankingbrasil.org.br/participants>（BANCO PAN → AuthorisationServers → ApiResources → `payments-pix`）

这表示 Pan 在 Open Finance 里可以作为 **ITP（支付发起方）** 参与，但：

- 它只覆盖 **通过某个 Open Finance consent 发起** 的支付，不覆盖客户在 Pan App 里手工发的全部 Pix；
- 它按 `paymentId` 查询，**没有列出历史 Pix 的端点**；
- 是否在响应里返回 `endToEndId` 本 lane 未从 Pan 的实际响应确认；规范对象通常有该字段，但不能据此推断 Pan 的实现。JSON 仍记 `unknown`。
- 使用者是持有 consent 的授权接收方/发起方，不是账户持有人直接用 curl 调。

规范与目录：
<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_payment_initiation_-_open_finance_brasil/5.0.0.yaml>
<https://data.directory.openbankingbrasil.org.br/participants>

### 3.3 结论

如果 DREX 需要“Pan 账户发出的 Pix + endToEndId”，公开渠道拿不到。只能：

1. 让客户分享**发送回单**（如果回单上有 E2E）；
2. 或通过 Open Finance 交易行匹配（没有 E2E，只能按金额/时间/对手方启发式）；
3. 或未来拿到 Pan 的私有/合同 API（未公开，不在本 lane 证据内）。

---

## 4. Extrato（statement）API

### 4.1 是否有面向账户持有人的 API

**没有公开的 extrato API。** 开发者门户没有账户、余额、流水或对账单产品，只有三类信贷 API：
<https://developers.bancopan.com.br/>

App 内可以看/导出对账单，但这是终端功能，不是 API。Play 页面只描述账户和 Pix 功能，没有导出 API：
<https://play.google.com/store/apps/details?id=br.com.bancopan.cartoes>

### 4.2 PDF 对账单的实际布局（第三方旁证）

第三方开源项目 `claston/gettdone` 有一个专门匹配 Banco Pan 对账单的布局配置，可作为“PDF 有文本层、表格列是什么”的旁证（不是 Pan 官方文档）：

- 布局文件 `banco_pan_extrato_conta_pix_saldo_v1.yaml`：
  <https://github.com/claston/gettdone/blob/main/backend/app/application/layout_profiles/profiles/banco_pan_extrato_conta_pix_saldo_v1.yaml>
- 测试夹具 `test_pdf_parser_banco_pan.py`：
  <https://github.com/claston/gettdone/blob/main/backend/tests/test_pdf_parser_banco_pan.py>

可从该夹具看到的字段/版式（**synthetic fixture，非官方样本**）：

```text
Esse é o seu extrato
da sua conta Pan.
Período do extrato: 08/07 a 07/08
Saldo nesse período: R$ 1.517,83
Entrou na sua conta: R$ 9.483,79 Saiu da sua conta: R$ 8.356,97
Agência 0001 - Conta 0106819340
Extrato de 08/07/2024 a 07/08/2024
Suas movimentações:
Agosto de 2024
CREDITO PIX
07/08 909928343 PIX RECEBIDO + R$ 100,00 R$ 1.517,83
DEBITO PIX
06/08 906233919 PIX ENVIADO - R$ 20,50 R$ 1.417,83
Extrato emitido em 07/08/2024 às 19:09h Página 2 de 10
```

要点：

- 对账单是 **PDF，带文本层**（解析器直接按文本行匹配，不做 OCR）。
- 列顺序：`date, transaction_id, description, amount, balance`；`transaction_id` 是 **9 位数字**（如 `909928343`），**不是** 32 字符 `endToEndId`。
- 描述只有 `CREDITO PIX` / `DEBITO PIX` / `PIX RECEBIDO` / `PIX ENVIADO`；该夹具里 **没有对手方姓名、CPF/CNPJ、银行/ISPB**，也没有 E2E。
- 余额是 **descending running balance**（从最新到最旧）；项目专门为 Pan 打开 `uses_descending_running_balance`。
- 历史深度：夹具显示 “Página 2 de 10”，但最大月数/保留期未知。

**因此**：即使 DREX 解析 Pan 的 PDF 对账单，也不能从行里得到 E2E 或完整对手方；只能得到日期、9 位交易号、描述、金额、余额。

### 4.3 Open Finance accounts（唯一的“流水接口”）

Banco Pan 是 Open Finance **数据提供方（transmitter）**，目录中有 Active 的 `accounts 2.5.1`：
<https://data.directory.openbankingbrasil.org.br/participants>

字段（官方规范 2.5.1）包括：

- `transactionId`（机构交易 id，不是 E2E）
- `transactionName`
- `type`
- `creditDebitType`
- `transactionDateTime`
- `transactionAmount`
- `partieCnpjCpf`
- `partiePersonType`
- `partieCompeCode`
- `partieBranchCode`
- `partieNumber`
- `partieCheckDigit`
- `codeISPB`

规范：<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml>

**没有 `endToEndId`，也没有对手方姓名**（`partieCnpjCpf` 是文档号，`codeISPB` 是机构）。谁能用：任何获 BCB 授权、持有客户 consent 的 Open Finance 接收方；不是账户持有人自己直接调，也不是 DREX 自托管部署能自己创建 consent 的（DREX 不是 Open Finance participant）。历史窗口/保留期规范与 Pan 实际均未在本 lane 确认，记 `unknown`。

---

## 5. 回单（receipt）

### 5.1 App / 网银如何分享

- Banco Pan 的个人账户在 App 内；Play 页面强调 Pix 免费、可管理 Pix，并有用户评论提到“envio de comprovantes”（说明 App 有回单分享功能，但评论不是官方格式说明）：
  <https://play.google.com/store/apps/details?id=br.com.bancopan.cartoes>
- Pan 没有公开的网上银行回单下载页；官网只有“Fale com o Pan”/WhatsApp，没有帮助中心域名（`ajuda.bancopan.com.br` 不存在）：
  <https://www.bancopan.com.br/atendimento/fale-com-o-pan/>
- 官网 sitemap（2026-12-06 更新）里没有任何 Pix 回单/样本页面；只有两条无关的“comprovante”博客（收入证明、PIS/PASEP）：
  <https://www.bancopan.com.br/content/dam/webapp--aem-institucional/sitemap.xml>
  <https://www.bancopan.com.br/content/dam/webapp--aem-institucional/sitemap_artigos.xml>

### 5.2 分享格式与 E2E 标签

- **分享格式：`unknown`。** 没有官方说明是 PDF 文本、图片还是纯文本；App 可能通过系统分享面板导出，但本 lane 未取得 APK（APKPure 410、APKMirror 无 Banco PAN 上传、Aptoide/Uptodown 无结果），也没有公开样本。不能用其他银行的习惯猜。
- **E2E 标签：`unknown`。** 没有公开回单样本，不能假定它叫 `ID da transação`、`ID/Transação` 或 `Autenticação`。
- **是否邮件发送回单：`unknown`。** 官网未提供该说明。
- **是否发布真实样本：`no`（本 lane 未找到）。** 帮助中心、官网、Play 页面、公开回单数据集中都没有 Banco Pan 样本；`Projeto-extractor-ocr` 的 `comprovantes_estruturados.json` 覆盖 14 家银行但没有 Pan：
  <https://github.com/Davidamascen07/Projeto-extractor-ocr/blob/main/extrator-comprovantes-ocr/data/processed/comprovantes_estruturados.json>

### 5.3 已知的“不是回单”的 Pan 文件

第 4 节的 PDF 是 **extrato（对账单）**，不是单笔 Pix 回单；它的 9 位交易号不能当 E2E。DREX 解析器必须区分两者：不要看到 `Banco Pan` + `PIX` 就把对账单行当回单。

---

## 6. Open Finance

### 6.1 是否是数据提供方（transmitter）

**是。** BCB 官方目录中 `BANCO PAN`：

- 角色：`DADOS`（数据）、`CONTA`（账户）、`CCORR`（信用卡）；
- `ParentOrganisationReference = 30306294000145`（BTG）；
- 活跃 API 家族包括（均为 Active）：
  - `accounts 2.5.1`（认证 2026-07-25）
  - `payments-pix 5.0.0`（认证 2026-05-18）
  - `payments-consents 5.0.0`
  - `consents 3.3.1`
  - `resources 3.1.0`
  - `credit-cards-accounts 2.4.0`
  - `bank-fixed-incomes 1.1.0`
  - `customers-personal 2.3.0`
  - `loans 2.7.0`、`financings 2.4.0`
  - `enrollments 2.3.0`、自动支付/定期 Pix 家族
  - `channels_*`、`opendata-*`、`discovery_*`
- mTLS 主机：`https://matls-api-openbanking.bancopan.com.br`；OIDC issuer `https://auth-openbanking.bancopan.com.br`。
- 目录里的 `DeveloperPortalUri` 是占位符 `https://api-openbanking.com.br/naoseaplica`，`NotificationWebhook` 也是 `https://www.api.bancopan.com.br/naoseaplica` —— 说明 Pan 不为 Open Finance 数据接收方提供公开开发者门户，接入走 Open Finance 目录与合同。

来源：<https://data.directory.openbankingbrasil.org.br/participants>

### 6.2 哪些聚合商（有开发者 API 的）列出 Banco Pan

已确认列出：

| 聚合商 | 是否列出 Banco Pan | 来源 |
|---|---|---|
| **Pluggy** | 是（列表写 `Banco PAN`） | <https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage> |
| **Belvo** | 是（列表写 `Banco Pan`） | <https://developers.belvo.com/products/aggregation_brazil/aggregation-brazil-institutions> |
| **Klavi** | 是（列表写 `Banco PAN`） | <https://docs.klavi.ai/connect/participant-institutions> |

旁证：本 wave 的共享产物 `/fast/scratch/drex/banks/_aggregator-coverage.json` 也记录了这三家的机构列表与字段能力。三者都 **不在账户交易上返回 `endToEndId`**；Belvo 的 `counterparty` 没有 name 字段，Pluggy/Klavi 也只有文档号/COMPE/机构号。共享产物的结论是“无聚合商在账户交易上文档化 E2E”。

**未确认**：Openi（目录接口 401，列表拿不到）、Celcoin（公开列表为空/需合同）、Lina、Iniciador、Tecnospeed 的逐机构列表；不能写“支持”或“不支持”。

---

## 7. 成本与摩擦

### 7.1 对个人客户

- **Pix 免费**：官方 Pix 页写“transações instantâneas e sem custos”；Play 页面写“Pix gratuito”：
  <https://www.bancopan.com.br/financeira/produtos/pix/>
  <https://play.google.com/store/apps/details?id=br.com.bancopan.cartoes>
- **Conta Digital 无月费**：PJ 页在描述 BTG 的账户时写“Tarifa zero de manutenção”“Transferências PIX ilimitadas e sem custo”；Pan 的个人 Conta Digital 页面也以免费账户为卖点：
  <https://www.bancopan.com.br/institucional/empresas/>
  <https://www.bancopan.com.br/financeira/produtos/conta-digital/>
- **开户**：App 内自助、数字化；没有最低余额/最低合同额的公开要求。
- **回单/对账单**：App 内免费，未公开收费。

### 7.2 对开发者 / 企业集成

- **没有公开的 Pix/账户 API 价格**，因为没有这些产品。
- 现有开发者 API（信贷）**只对已有商业关系的伙伴**开放：先联系 Gerente Comercial，先发 Sandbox 凭据，完成集成/ homologação 后再申请生产：
  <https://developers.bancopan.com.br/suporte/faq>
- 支持邮箱：`bancopanprd@service-now.com`；主题前缀 `[OPENAPI-ERRO]`、`[OPENAPI-DUVIDA]`、`[OPENAPI-ACESSO] – ConcessaoDeAcesso` / `ManutencaoDeAcesso`：
  <https://developers.bancopan.com.br/suporte/faq>
- **没有公开的 SLA、生产凭据时限、最低合同额**；`unknown`。
- **PJ 账户不在 Pan**：企业要开户只能去 BTG Pactual Empresas，成本和 API 条件按 BTG，不按 Pan：
  <https://www.bancopan.com.br/institucional/empresas/>
  <https://empresas.btgpactual.com/>

### 7.3 费率表

Pan 的公开费率页存在（`https://www.bancopan.com.br/informacoes-uteis/tarifas/`），但本 lane 抓到的正文主要是融资/登记费豁免说明，未完整提取 Pix 费率表；Pix 页与 Play 页已足以确认个人 Pix 免费。其他费率（如 Pix 信用分期利息）不属本任务，未列。

---

## 8. DREX 需要做什么

### 8.1 个人账户的最佳可用路径

**回单分享 + Open Finance，不直连。**

1. 客户在 Pan App 里分享单笔 Pix 回单（格式未知，先按 PDF 文本/图片/纯文本三种都接）。
2. 如果回单含 E2E，按 E2E 入库；如果只有 9 位交易号，**不能**当 E2E。
3. 用 Pluggy/Belvo/Klavi 的 Open Finance connector 拉 Pan 账户交易，按 `transactionId` + 时间 + 金额 + `partieCnpjCpf`/`codeISPB` 与回单做匹配；没有 E2E 时生成“未确认”条目。
4. 没有 webhook、没有 `GET /pix`、没有发送 API，所以 DREX 侧不需要 Pan 的定时 poller（除聚合商自己的同步）。

### 8.2 公司账户的最佳可用路径

**不是 Banco Pan，而是 BTG Pactual Empresas。** Pan 官方 PJ 页把企业账户导到 BTG；BTG 的 ISPB 是 **30306294**，有独立的开发者门户与 API 产品（PIX Merchant Client、Account/Balance/Reconciliation 等）。DREX 应把公司客户路由到 BTG lane，不能用 Pan 的 ISPB 或 Pan 的 Open Finance consent。

### 8.3 具体工作项

1. **不要实现 Pan 的 API Pix 适配器**：没有公开的 `cob`/`cobv`/`webhook`/`GET /pix`；不要注册 webhook，也不要轮询；在连接器目录里把 Pan 标为 `api_pix.offered = no`。
2. **增加 Pan 回单通道**：先取得一份真实回单（App 分享或客户上传），确认 MIME（PDF/PNG/JPEG/文本）与 E2E 标签；在拿到前解析器只做“识别为 Pan、暂存待人工确认”，不要写死标签。
3. **回单识别关键词**：`Banco Pan`、`PAN`、`Comprovante`、`Pix`；注意 OCR 可能把 `PAN` 读成 `PAN`/`PAM`，但不要用银行名当唯一判据（对账单也有）。
4. **区分回单与对账单**：对账单关键词是 `Período do extrato`、`Suas movimentações`、`Saldo nesse período`、`Entrou na sua conta`、`Saiu da sua conta`、`Crédito Pix`、`Débito Pix`、`Pix recebido`、`Pix enviado`；对账单行只有 9 位交易号，不是 E2E。
5. **Pan 对账单 PDF 解析器（可选，手动导入）**：列 `data | ID numérico | descrição | valor | saldo`，按 `dd/MM` 起行，金额/余额右对齐，余额降序；不要从行里提取对手方姓名/文档/银行（夹具里没有）。
6. **Open Finance Pan Accounts 2.5.1 connector**：映射 `transactionId`、`transactionDateTime`、`transactionAmount`、`creditDebitType`、`type`、`transactionName`、`partieCnpjCpf`、`partieCompeCode`、`codeISPB`；`endToEndId` 不存在，`counterparty` 无 name；缺少 E2E 时按 `(account_id, transactionId)` 幂等，并生成未确认条目。
7. **聚合商选择**：Pluggy/Belvo/Klavi 都列 Pan；按成本/合同选一家。注意 Belvo 的 `counterparty` 无 name、Klavi 无新交易 webhook、Pluggy 有交易 webhook；三者都不给 E2E。
8. **公司客户路由**：`segments.company = false`；如果用户输入 CNPJ 并选择 Pan，提示“Pan 不提供 PJ 账户，请选 BTG Pactual Empresas（ISPB 30306294）”。
9. **身份映射**：`59285411` 只对应 Banco Pan；`02682287` 是 PAN Financeira，不能把两者合并；`30306294` 是 BTG，不能用于 Pan 账户。
10. **文档化限制**：Pan 没有公开的 API Pix、发送 API、流水 API；DREX 的 `bcb_pix_webhook` 与 `api` 通道对 Pan 不适用，避免后续误配。

---

## 9. Unverified / 未确认

1. **回单分享格式**：PDF 文本、图片还是纯文本；没有官方样本，也没有取得 APK。APKPure 410、APKMirror 无 Banco PAN 上传、Aptoide/Uptodown 无结果。
2. **回单上的 E2E 标签**：是 `ID da transação`、`ID/Transação`、`Autenticação` 还是别的；未取得真实回单，不能猜。
3. **是否邮件发送回单**：官网/帮助中心未说明；Pan 没有公开帮助中心域名。
4. **API Pix 的私有/合同版本**：公开门户没有，但不排除只对特定伙伴开放的私有 API；本 lane 只能确认“无公开文档”。
5. **Pix 发送 API 的私有版本**：同上；公开目录没有。
6. **extrato API 的私有版本**：同上；公开目录没有。
7. **Open Finance accounts 的历史窗口与 Pan 的保留期**：规范与目录未给出 Pan 的具体值；`unknown`。
8. **Open Finance 交易行是否可能包含未文档化的 E2E**：三家聚合商文档都没有；未做生产数据测试。
9. **Pan 的 payments-pix 5.0.0 响应是否含 `endToEndId`**：目录只证明 API 家族存在；未取得 Pan 的实际响应。
10. **Pan 的 Open Finance 生产者是否覆盖 PJ 账户**：Pan 官方说 PJ 账户在 BTG；目录的 accounts 可能只覆盖个人，未逐产品确认。
11. **回单/对账单是否包含对手方姓名、CPF/CNPJ、ISPB**：第三方 Pan 对账单夹具没有；官方未发布字段说明；回单未知。
12. **Pix 费率表完整值**：只确认个人 Pix 免费；Pix 信用分期等费率未提取。
13. **生产 API 凭据时限、最低合同额、SLA**：开发者 FAQ 只描述流程，没有数字。
14. **Openi/Celcoin/Lina/Iniciador/Tecnospeed 是否列 Pan**：列表接口 401/需合同/未公开，不能写支持或不支持。
15. **BTG 与 Pan 的账户/App 是否计划合并**：截至 2026-12，两者仍分开（BCB 参与者、Open Finance 目录、App、门户），但没有找到 2027 以后的整合公告；`unknown`。
