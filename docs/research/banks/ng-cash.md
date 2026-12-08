# NG.CASH — DREX 兼容性侦察

调研日期：2026-12-08。范围：NG.CASH 品牌下、账户持有人实际使用的法人实体，以及其 Pix 收款/发送、流水、回单、Open Finance 与接入成本。仓库只读；本文件与 `ng-cash.json` 是唯一产出。

证据等级：**BCB 官方名单/官方目录** > **NG.CASH 官方条款/帮助中心** > **官方应用商店元数据** > **聚合商官方文档**。凡未能从一手来源确认的，正文写 `unknown`，并在最后一节列出。所有“没有”都附上实际检查过的 URL 与观察结果；`docs/research/receipt-layouts.md`、`bank-apis-digital.md`、`bank-apis-incumbents.md`、`aggregators.md`、`CONNECTORS.md` 中均无 NG.CASH/Neagle 段落（`grep -ic` 全为 0），因此本文是新增证据，不是复述。

---

## 1. 身份：账户持有人到底在和谁打交道

### 1.1 三个名字：开户、信贷、App 发布者

| 角色 | 官方名称 | ISPB | CNPJ | 类型 | Pix 参与方式 |
|---|---|---|---|---|---|
| **账户持有人实际开户的支付机构** | `NG CASH INSTITUIÇÃO DE PAGAMENTO LTDA.`（BCB 名单缩写 `NG CASH IP`） | **40710595** | 40.710.595/0001-93 | Instituição de Pagamento（BCB 授权：Sim） | SPI **间接**；Pix **Facultativa**；**Provedor de Conta Transacional**；**Iniciação de Transação de Pagamento: Não**；FSS: N/A |
| **集团内的信贷实体** | `NG CASH SOCIEDADE DE CRÉDITO DIRETO S.A.` | **45597546** | unknown（BCB 费率页把 CNPJ 掩码为 `00.000.000`） | Sociedade de Crédito Direto | 不在 Pix 活跃参与者 CSV 中；零售支付账户由 IP 发行（条款/产品页） |
| 应用商店发布者 | `NG CASH SERVICOS FINANCEIROS LTDA` | — | unknown | App Store seller（法人性质未验证） | — |

来源：

- BCB《Lista de participantes ativos do Pix》，CSV 2026-12-07 第 707 行：
  `705;NG CASH IP;40710595;40.710.595/0001-93;Instituição de Pagamento;Sim;Indireta;Facultativa;Provedor de Conta Transacional;Não;N/A`
  <https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv>
- 同一名单的 PDF（页面标注“Publicado em: 04/12/2026”）表格中 `709 NG CASH IP …` 一行，字段一致：
  <https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix_pdf/lista-participantes-instituicoes-em-adesao-pix-20261204.pdf>
- 注意：BCB 名单最左列在 PDF 是 `709`、在 CSV 是 `705`，两版不一致，不能当 COMPE 或机构代码使用。NG.CASH 的 COMPE 本次未确认。
- 开户法人自报：`NG CASH INSTITUIÇÃO DE PAGAMENTO LTDA. - CNPJ/ME sob nº 40.710.595/0001-93`，地址 Rua Cardeal Arcoverde 2.365, 4º andar, Pinheiros, São Paulo：
  <https://www.ng.cash/termos-de-uso>
- 条款页脚：该 IP 是“instituição de pagamento autorizada a funcionar pelo Banco Central que atua como emissora de moeda eletrônica”，并作为 **Banco BTG Pactual S.A.**（30.306.294/0001-45）和 **QI Sociedade de Crédito Direto S.A.**（32.402.502/0001-35）的**银行代理（correspondente bancário）**：
  <https://www.ng.cash/termos-de-uso>（页脚）
- SCD 实体与 ISPB 45597546：BCB《Quadro 8 — Instituições do SFN sob controle de grupos estrangeiros》（2026-10 与 2026-04 两期均列出 `SCD 45597546 NG Cash Sociedade de Crédito Direto S.A.`）：
  <https://www.bcb.gov.br/content/estabilidadefinanceira/evolucaosfnmes/202510%20-%20Quadro%2008%20-%20Institui%C3%A7%C3%B5es%20do%20SFN%20sob%20controle%20de%20grupos%20estrangeiros.pdf>；
  BCB 费率页按 ISPB 直接可打开，标题为 `NG CASH SOCIEDADE DE CRÉDITO DIRETO S.A.`：
  <https://www.bcb.gov.br/fis/tarifas/htms/45597546a.asp?frame=1>
- SCD 来源（从 BizCapital 收购）：Wikipedia 条目“Em 2026 … a empresa adquiriu uma Sociedade de Crédito Direto da BizCapital”（二手来源，仅用于解释 SCD 来历，不作为银行事实）：
  <https://pt.wikipedia.org/wiki/NG.CASH>
- App Store 发布者 `NG CASH SERVICOS FINANCEIROS LTDA`、bundle `com.Neagle`、应用描述“Ter uma conta digital para todas as idades”：iTunes Search API
  <https://itunes.apple.com/search?term=ng.cash&country=br&entity=software>；应用页 <https://apps.apple.com/br/app/ng-cash-conta-cart%C3%A3o-e-pix/id1480105326>
  同一应用在 Google Play 的包名是 `com.neaglebank`，页面标题 `NG.CASH - conta, cartão e pix`：
  <https://play.google.com/store/apps/details?id=com.neaglebank>

**账户持有人实际银行的是 IP（40710595），不是 SCD（45597546）。** SCD 是 2026 年收购来的信贷牌照，用于 Pix Crédito/信贷产品；BCB 的 Pix 活跃参与者名单里没有它。DREX 的 `ispb` 只应填 `40710595`。

### 1.2 客群：只有个人（PF），且明确覆盖未成年人

- 注册只收 CPF、姓名、出生日期、地址、自拍；未成年人需法定监护人授权与身份验证：
  <https://www.ng.cash/termos-de-uso>（“Cadastro”“Conta de Usuários Menores de Idade”）
- 开户帮助页要求“Preencha seus dados pessoais exatamente como estão no seu documento de identidade”，并明确“ser menor de idade não é um problema”：
  <https://help.ng.cash/pt-BR/articles/9572442-como-abrir-minha-conta>
- 产品导航只有 Pix、Cofrinho、NG.CARD、Pix crédito、Mesada、NG.ZAP、Gift Card、Seguro、Consórcio 等个人产品；站点 sitemap 中没有 `empresas`/`pj`/`negócios` 页面：
  <https://www.ng.cash/sitemap.xml>
- 帮助中心搜索 `empresarial`、`PJ` 均返回 0 条；`pessoa jurídica` 只命中“向 PJ 付款”的限额说明，不是 PJ 开户：
  <https://help.ng.cash/pt-BR/?q=empresarial>、<https://help.ng.cash/pt-BR/?q=PJ>
- 条款中的“Pix para empresas (CNPJ)”只是**收款人类型**的限额说明（R$ 1.500 日间/R$ 1.000 夜间），不是企业账户：
  <https://help.ng.cash/pt-BR/articles/8047041-qual-o-limite-de-transacoes-pix-na-ng-cash>

因此：`segments.personal = true`，`segments.company = false`。**没有 MEI/PJ 账户产品**；MEI 若要收款，只能作为个人账户的收款人出现。

### 1.3 一个会影响解析器的身份细节

`Pix Crédito` 发出的 Pix，在收款人那边**显示的是 QI Tech（银行代理）的名字**，不是 NG.CASH：

> “O pix aparece no nome do corrrespondente bancário da NG. A QITech, que facilita esse pagamento para o destinatário.”
> <https://help.ng.cash/pt-BR/articles/14221265-porque-o-pix-nao-aparece-no-meu-nome>

NG.CASH 与 BTG Pactual 的《Iniciação de Pagamento》条款约定由 BTGP 提供 Open Finance 支付发起基础设施（见第 6 节）；QI SCD 是 NG 的银行代理之一，Pix Crédito 帮助页明确收款人看到的是 QI Tech。两者不是同一份合同，不能把 Pix Crédito 直接归给 BTG。DREX 若从回单解析对手方，必须允许 `counterparty.name = QI Tech/QI Sociedade de Crédito Direto`，不能据此反推这是一笔“QI 的账户”。

---

## 2. Banco Central API Pix（收款侧）

### 2.1 结论

**NG.CASH 没有公开的 API Pix（BCB pix-api）产品，也没有开发者门户、OpenAPI、沙箱或 webhook。** JSON 记为 `offered: "no"`、`webhook: "no"`、`received_list: "no"`、`sandbox: "no"`。

这不是“没找到文档”的猜测，而是多渠道一致的负证据：

| 检查 | 观察 |
|---|---|
| `developers.ng.cash`、`api.ng.cash`、`dev.ng.cash`、`status.ng.cash`、`openfinance.ng.cash` | DNS **NXDOMAIN**（`getent hosts` 无解析；curl `Could not resolve host`） |
| `https://www.ng.cash/api`、`https://www.ng.cash/docs` | HTTP **404** |
| 帮助中心搜索 `API`、`integra`、`integrar`、`desenvolvedor`、`webhook` | **0 条结果**：<https://help.ng.cash/pt-BR/?q=API> 等 |
| APIs.io 供应商档案 | “publishes **no public developer API, developer portal, or OpenAPI specification**”；`APIs profiled: 0`：<https://apis.io/providers/ngcash/> |
| 官方 GitHub 组织 `NG-CASH` | “This organization has no public repositories.”：<https://github.com/orgs/NG-CASH/repositories> |
| 站点 sitemap | 无 `api`/`developer`/`docs` 路径，只有营销页、条款、帮助：<https://www.ng.cash/sitemap.xml> |

> 该结论仅覆盖**公开产品**。是否存在只对合作方开放的私有 API，没有任何公开证据，列入 Unverified。

### 2.2 与标准 API Pix 的逐项对照

| 标准 API Pix 要素 | NG.CASH 是否有 | 证据 |
|---|---|---|
| 谁可以用（公司/个人/MEI） | 不适用（无 API）；账户客群仅 PF | 第 1.2 节 |
| 凭据获取（门户/合同/网银步骤） | 无门户、无合同入口、无网银 | 上表 |
| OAuth scopes（`pix.read`、`pix.write`、`webhook.read`、`webhook.write`） | unknown（未发布） | 无文档 |
| mTLS 证书要求（ICP-Brasil、CA、CN=CNPJ） | unknown（未发布） | 无文档 |
| 沙箱/ homologação | 无 | 无门户 |
| Webhook 注册（`PUT /webhook/{chave}`） | 无 | 无 API |
| 回调认证（mTLS / IP allowlist / header token / HMAC） | 无回调 | 无 API |
| 回调重试策略 | 无回调 | 无 API |
| `GET /pix` 收款列表、最大窗口、保留期 | 无 | 无 API |
| 回调体 `{"pix":[{endToEndId,valor,horario,txid?,chave?,infoPagador?,devolucoes?}]}` 偏差 | 无回调体可偏差；`payload_deviations = []` | 无 API |

因此，DREX 不能为 NG.CASH 建 API Pix connector；任何“webhook envelope 适配”都没有对象。

---

## 3. 账户持有人发出的 Pix

**没有 API，也没有状态 webhook 或历史列表端点。** JSON：`api: "no"`、`carries_e2e: "unknown"`、`can_list_history: "no"`、`webhook: "no"`、`who: "unknown"`。

- 发送 Pix 只在 App 内完成：产品页写“Envie e receba sua grana com o Pix da NG”，并强调 24h、CPF/email/phone/random key：
  <https://www.ng.cash/conta-digital/pix>
- 帮助中心对“发出的 Pix”只给 App 内路径：首页 → 余额/Ver extrato → 下滑查看交易：
  <https://help.ng.cash/pt-BR/articles/10945187-como-faco-para-ver-minhas-transacoes>
- 没有任何 `POST /pix`、`GET /pix/{e2eid}`、`GET /pix` 或支付状态回调文档；帮助中心搜索 `API`、`webhook` 为 0。
- `Pix Crédito` 的“发出 Pix”是信贷产品：钱从额度出，收款人即时到账，收款人看到的是 QI Tech：
  <https://www.ng.cash/conta-digital/pix-credito>；
  <https://help.ng.cash/pt-BR/articles/14221265-porque-o-pix-nao-aparece-no-meu-nome>
- 支付发起（Open Finance ITP）不是 NG 自己的牌照：条款明确“NG.CASH usa a infraestrutura tecnológica e operacional do **BTGP** para iniciar transações de pagamento em seu nome”，BTGP 才是获授权的 ITP：
  <https://www.ng.cash/termos-e-condicoes-de-uso-da-iniciacao-de-pagamento>
  BCB Pix 名单也把 NG 的“Iniciação de Transação de Pagamento”标为 **Não**（见 1.1）。
- 因此不存在“按已持有的 id 查询单笔”的 API，更不存在“列历史发出的 Pix”的 API。DREX 只能从 App 回单/截图拿 `endToEndId`（若回单上有），或把该笔记为 unconfirmed。

---

## 4. 流水（extrato）API

**没有账户持有人可用的流水 API。** JSON：`statement_api.offered = "no"`，`carries_e2e = "unknown"`，`carries_counterparty = "unknown"`。

- 帮助中心只描述 App 内 extrato：“Toque no saldo ou aperte em Ver extrato → deslize para baixo”：
  <https://help.ng.cash/pt-BR/articles/10945187-como-faco-para-ver-minhas-transacoes>
- 唯一可导出的官方文档是**年度 Informe de Rendimentos**（个税用），不是交易流水；路径为 App → Perfil → Configuração → Geral：
  <https://help.ng.cash/pt-BR/articles/10730906-onde-encontro-meu-informe-de-rendimentos>
- 没有 CSV/OFX/PDF 流水导出说明，也没有 `GET /accounts/{id}/transactions` 一类的公开端点。
- 因为 NG 不是 Open Finance 参与机构（第 6 节），也不能通过 Open Finance Accounts API 取它的流水。
- App 的 extrato 行是否显示 `endToEndId`、对手方姓名/CPF/CNPJ/ISPB，均无官方字段说明；`carries_*` 只能 `unknown`。历史深度也没有文档（推测为开户以来，但无来源，不写入结论）。

对 DREX 的含义：流水只能靠回单逐笔补，不能批量拉取；这会直接影响“补全历史”的能力。

---

## 5. 回单（comprovante）

### 5.1 事实

- App 内会生成回单，且回单“包含交易与授权的所有细节”：
  > “Além disso, é gerado um comprovante, com todos os detalhes da transação e da autorização.”
  > <https://help.ng.cash/pt-BR/articles/11680441-como-sei-que-o-pagamento-foi-feito>
- 同一帮助页还写：到账会有通知，也可在“extrato do Pix”查看。没有说回单会发邮件。
- 反诈文章把“Confira o comprovante do Pix”列为核验手段，核验项是：是否 agendado、金额、付款人姓名与数据——**没有提 `endToEndId`**：
  <https://help.ng.cash/pt-BR/articles/6912372-fique-atento-a-perfis-falsos-e-proteja-seu-dinheiro>
- 公开渠道没有 NG.CASH 的网页登录/网银入口：帮助页明确“A NG.CASH não possui agência física e nem atendimento por telefone”，支持只在 App 内聊天：
  <https://help.ng.cash/pt-BR/articles/6909066-conta-digital-na-ng-cash>；
  条款也要求销户必须通过 App：
  <https://www.ng.cash/termos-de-uso>
  `www.ng.cash/login`、`/entrar`、`/conta` 均 404；`app.ng.cash` 只返回一个“A complete link is required, the domain on its own has no page to open”的占位页（HTTP 200，2 080 B），没有登录表单：<https://app.ng.cash/>。条款只描述 App 内的账户操作（销户也必须通过 App），未提供网页端入口。
- **没有公开的真实回单样本**：帮助中心回单文章只有文字，没有附件/图片；`<img>` 只有帮助中心 logo。新闻/媒体页只提供 logo、符号、卡片图和“Principais informações … Em breve”，没有回单：
  <https://www.ng.cash/mkt/imprensa>
- 回单格式（PDF 文本层/图片/纯文本）、`endToEndId` 的标签、是否邮件发送，均无官方说明，记为 `unknown`。
- 尝试从 APK 取证失败：APKPure 对 `com.neaglebank` 返回 403/410，APKMirror 搜索无结果，Aptoide 搜索无结果。因此不能根据二进制字符串推断回单实现。

### 5.2 JSON 取值

```json
"receipt": {
  "share_formats": ["unknown"],
  "e2e_label": "unknown",
  "emails_receipt": "unknown",
  "sample_published": "no"
}
```

`sample_published = "no"` 的依据是：官方帮助中心与新闻页均未发布任何回单图/PDF（不是“我们没找到”，而是逐页检查了上述两个官方渠道）。

---

## 6. Open Finance

### 6.1 NG.CASH 不是数据转输方（transmissor）

- 官方 Open Finance 参与者目录（Diretório）返回 **105 个 Active 组织**；按 `OrganisationName`、`LegalEntityName`、`CompanyRegister` 检索 `NG CASH`、`NG.CASH`、`Neagle`、`40710595`、`40.710.595` 均为 **0**：
  <https://data.directory.openbankingbrasil.org.br/participants>
- “Quem Participa”页面同样没有 NG.CASH：
  <https://openfinancebrasil.org.br/quem-participa/>
- NG 自己的支付发起条款写明：BTGP 是 Open Finance 参与机构、负责发起；NG 只是“usa a infraestrutura tecnológica e operacional do BTGP”：
  <https://www.ng.cash/termos-e-condicoes-de-uso-da-iniciacao-de-pagamento>
- 帮助中心的 “Conectar Open Finance” 是 **Pix Crédito waitlist 的任务**（用户授权把自己的数据共享出去，NG 作为接收方/合作方使用），不是 NG 对外转输账户数据：
  <https://help.ng.cash/pt-BR/articles/16925949-quais-missoes-podem-me-ajudar-a-subir-na-waitlist>

因此 `open_finance.data_transmitter = "no"`。NG.CASH 的账户数据无法通过官方 Open Finance Accounts API 获取。

### 6.2 聚合商覆盖：均未确认支持

| 聚合商 | 检查的公开页 | 结果 |
|---|---|---|
| **Pluggy** | Open Finance 机构覆盖表（142 家）与 direct connector 覆盖表（22 个直连，三张表合计）：<https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage>、<https://docs.pluggy.ai/en/docs/connections/connectors-coverage>；全文 `llms-full.txt` 也检索 `ng.cash`/`ngcash`/`neagle` | **无 NG.CASH**（0 命中） |
| **Belvo** | 巴西可用机构（OFDA）表：<https://developers.belvo.com/products/aggregation_brazil/aggregation-brazil-institutions> | **无 NG.CASH**（表内列出 Nubank 等，0 命中） |
| **Klavi** | “Participant Institutions” 表（Open Finance 机构代码+名称）：<https://docs.klavi.ai/connect/participant-institutions> | **无 NG.CASH**（0 命中） |
| **Celcoin** | 账户 API 文档：<https://developers.celcoin.com.br/docs/accounts>；`llms.txt` 全文 | 文档描述的是 Open Finance 转输方数据；NG 不是参与机构，无法成为其数据源；`llms.txt` 无 NG 命中 |
| **Openi** | 开发者文档首页与连接器说明：<https://developer.openi.com.br/docs/openfinance>；`llms.txt` | 同上，Openi 是 Open Finance 聚合器；NG 不是参与机构；`llms.txt` 无 NG 命中 |

`aggregators = []`。这里的“空”是“在公开文档中未确认任何一家支持”，不是“确认所有聚合商都不支持”。Pluggy 的 “Meu Pluggy” 个人免费通道也依赖其 connector 列表；NG 不在其中，因此不能作为零成本路径。

> 补充：即使某家聚合商声称“支持 NG.CASH”，只要它走 Open Finance，就需要 NG 是 transmissor；而官方目录证明它不是。直连（screen-scraping）是另一条产品线，本次未在任何公开 connector 表中看到 NG。

---

## 7. 成本与摩擦（按官方页面公布）

### 7.1 费用

| 项目 | 公布值 | 来源 |
|---|---|---|
| 账户月费（Tarifa básica mensal A） | **R$ 14,99/月**（含 Pix 无限、预付卡、Cofrinho 100% CDI、2 本电子书等） | 条款“Taxas e Tarifas”：<https://www.ng.cash/termos-de-uso> |
| 账户月费（Tarifa básica mensal B） | **R$ 11,99/月**（1 本电子书） | 同上 |
| 账户月费（Tarifa básica anual） | **R$ 4,99/月**（按年付） | 同上 |
| 不订电子书时的月费 | 条款写“será de **R$ 19,99 ou R$ 25,90** a depender da modalidade” | 同上（与上表数值并存，条款自身未解释差异） |
| 月费豁免 | 完成月度任务可免：1000 NG.COINS、当月刷卡交易 ≥ R$ 350、或账户余额 ≥ R$ 500 保持 25 天；未完成则每 30 天扣一次 | <https://help.ng.cash/pt-BR/articles/9686038-quando-sera-feita-a-cobranca-pela-minha-conta-da-ng-cash>；<https://help.ng.cash/pt-BR/articles/11040142-o-que-sao-as-missoes> |
| NG.CARD 实体卡 | **R$ 24,90**（经典）/ **R$ 34,90**（个性化），含制作+配送 | <https://help.ng.cash/pt-BR/articles/9562856-taxas-do-ng-card> |
| 取现（Banco24Horas） | **R$ 15,00/次** + 取款金额 | 同上；<https://help.ng.cash/pt-BR/articles/10050751-como-fazer-saques-da-sua-conta-ng-cash> |
| 国际刷卡 | 交易额 + **5%** 国际费 + **IOF 4,38%**（帮助页） | <https://help.ng.cash/pt-BR/articles/9562856-taxas-do-ng-card> |
| 国际刷卡（条款版本） | 交易额 + **5%** + **IOF 3,5%** | <https://www.ng.cash/termos-de-uso>（与帮助页冲突，原文并列，未裁定） |
| Pix 商业用途费（收款） | 从**每月第 31 笔收到的 Pix** 起，**R$ 0,16 至 R$ 26,90/月**，按收到的交易金额浮动（条款引 Resolução BCB nº 19/2020） | <https://www.ng.cash/termos-de-uso> |
| BCB 费率表（IP） | “Esta instituição **não informou** as tarifas praticadas.” | <https://www.bcb.gov.br/fis/tarifas/htms/40710595a.asp?frame=1> |
| BCB 费率表（SCD） | 仅列信贷类：ficha cadastral 10%、consultas 10%/事件 | <https://www.bcb.gov.br/fis/tarifas/htms/45597546a.asp?frame=1> |

### 7.2 摩擦

- 开户：App 内自助；资料正确可即时通过，需补充核验时 **48–72 小时**（工作日）：
  <https://help.ng.cash/pt-BR/articles/9572442-como-abrir-minha-conta>
- 未成年人：开户后 **10 天内**必须完成监护人验证，否则账户被永久停用：
  <https://help.ng.cash/pt-BR/articles/9572442-como-abrir-minha-conta>
- Pix 限额：日间（06–20h）R$ 1.500、夜间（20–06h）R$ 1.000；提额申请自动分析需 **24–48 小时**：
  <https://help.ng.cash/pt-BR/articles/8047041-qual-o-limite-de-transacoes-pix-na-ng-cash>
- 条款另设反欺诈上限：同一天超过 **35 笔** Pix 会被限制到次日：
  <https://www.ng.cash/termos-de-uso>
- 无 API 合同、无最低合同额、无生产凭据流程——因为根本没有公开 API 产品。不存在“等审批拿 client_id”的路径。

---

## 8. DREX 需要为 NG.CASH 做什么

### 8.1 今天可用的最佳路径

**个人账户：回单/截图 → DREX receipt ingest（必要时 OCR）。** NG.CASH 没有 API、没有 webhook、不是 Open Finance 参与机构、聚合商也未确认支持；唯一能拿到逐笔数据的方式是用户在 App 内生成回单并分享/截图，或从 App 的 extrato 截图。若回单没有 `endToEndId`，只能作为 **unconfirmed entry** 进入 DREX 的待办，不能伪造 id。

**企业账户：不存在。** NG.CASH 只开 CPF 个人账户（含未成年人），没有 PJ/MEI 产品；公司账户应直接排除，改用有 PJ 账户与 API/Open Finance 的机构。

### 8.2 具体工作项

1. **机构映射**：把 `NG CASH IP` / `NG.CASH` / `NG Cash Instituição de Pagamento Ltda.` 映射到 ISPB `40710595`；不要把 SCD 的 `45597546` 当作账户 ISPB。银行选择器只展示 `40710595`。
2. **持有人校验**：该账户的 `holder_document` 必须是 CPF（11 位）；若 DREX 的 owner 是 CNPJ，应在 UI 中禁止选择 NG.CASH，避免 `holder_mismatch`。
3. **回单解析器**：等拿到真实回单后，按实际标签建 parser；当前不能假定标签是 `EndToEndId`、`ID da transação` 或 `Autenticação`（官方无样本）。解析金额、日期/时间、收/付方姓名、文档、银行名；`endToEndId` 只在正则 `^[ED][0-9A-Z]{8}[0-9]{12}[A-Za-z0-9]{11}$` 命中时写入。
4. **OCR 兜底**：若用户分享的是图片（App 截图/回单图片），走 `receipt_ocr`，并在 `raw` 保留 OCR 文本；OCR 出的 e2e 可能错字符，按 CONTRACT 允许 `receipt_ocr` 的语义处理，不要静默纠正。
5. **无 e2e 的落库**：回单缺 e2e 时创建 unconfirmed entry（金额、时间、方向、对手方），让用户以后用另一来源补 id；绝不 mint。
6. **不要建 API/webhook/OF connector**：没有端点、没有回调、没有 OAuth/mTLS 资料；在 connector 选择器里把 NG.CASH 标为“仅回单/截图”。
7. **Pix Crédito 特判**：该产品的收款人显示 `QI Tech`/`QI Sociedade de Crédito Direto`，付款发起由 BTG 基础设施完成；解析对手方时不要把 QI 误判为收款人的开户行，也不要用 QI 的 CNPJ 校验 NG 账户。
8. **文案/引导**：告诉用户“NG.CASH 只能在 App 内查看交易与回单；没有网银、没有 API、没有 Open Finance”，并给出 App 内路径（首页 → Ver extrato；Pix → 回单）。
9. **通知捕获（可选，先验证）**：Android 通知可能只有金额/名称，未必含 e2e；在没有样本前不要把它当主路径。

---

## Unverified

1. **私有/合作方 API Pix**：是否存在只对合作方开放的 API、webhook、沙箱或 OAuth 凭据；公开渠道 0 证据。
2. **回单格式**：PDF 文本层、图片还是纯文本；`endToEndId` 的实际标签；是否可分享为文件。APK 取证失败（APKPure 403/410、APKMirror 搜索无结果、Aptoide 无结果），官方也无样本。
3. **是否邮件发送回单**：帮助页只写 App 通知 + extrato + 回单，未提邮件。
4. **App extrato 行字段**：是否显示 e2e、对手方姓名/CPF/CNPJ/ISPB；历史深度与保留期。
5. **COMPE**：BCB 名单最左列是行序号（PDF 709 vs CSV 705），不是机构代码；NG 的 COMPE 未从官方确认。
6. **SCD 的 CNPJ**：BCB 费率页掩码为 `00.000.000`；未从其他官方页确认。SCD 是否发行任何支付账户也未确认（按业务应为信贷）。
7. **`NG CASH SERVICOS FINANCEIROS LTDA` 的角色与 CNPJ**：仅来自 App Store seller 字段，未见公司文件。
8. **聚合商私有 connector**：是否存在未公开的直连（screen-scraping）支持；公开文档均无 NG。
9. **Pix Crédito 的 e2e**：该笔 Pix 的 `endToEndId` 由谁生成、是否出现在任何用户可见回单/流水中；帮助页只说明收款人看到 QI Tech。
10. **费用冲突**：月费 R$ 14,99/11,99/4,99 与“不订电子书 R$ 19,99/25,90”并存；国际 IOF 3,5%（条款）vs 4,38%（帮助页）。两处原文均保留，未裁定实际扣费。
11. **Open Finance 接收方角色**：NG 通过 BTG 基础设施做 Pix Crédito 的数据共享；NG 本身是否以任何代理/合作形式注册为 receiver，目录中无记录，未确认。
12. **生产接入时间/合同**：无公开 API 项目，故无“生产凭据时限/最低合同额”可写；若未来开放，需重新侦察。
