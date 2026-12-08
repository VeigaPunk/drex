# Will Bank（Will Financeira）—— 银行兼容性侦察（DREX）

调研日期：2026-12-07。范围：Will Bank 品牌下各法人的 Pix 收款、发送、流水、回单、Open Finance 与接入成本。仓库只读；本文件与 `will-bank.json` 是唯一产出。

证据等级：**BCB 法令/官方参与者名单/BCB 开放数据** > **机构官网公告与 App 商店页** > **主流媒体（G1、Agência Brasil、InfoMoney、Serasa）** > **公开真实操作录像（YouTube，逐帧 OCR）** > **证书透明日志/聚合商文档**。凡未能从一手来源确认的，正文写 `unknown`，并在最后一节列出。

`docs/research/receipt-layouts.md`、`bank-apis-digital.md`、`bank-apis-incumbents.md`、`aggregators.md` 均无 Will Bank 章节（`grep -i will` 无命中）；本文是新增证据。仓内唯一既有记录是 `docs/research/participants.md` 的身份消歧（只有 `23862762`，并注明官网确认清算）和 `_ranking.md` 的“状态未核实”。本文把这两点推进到可执行结论：**该机构已停止运营，没有任何可对接的 API；唯一可用的是客户在清算前保存的回单/对账单。**

---

## 1. 身份：账户持有人到底在和谁打交道

### 1.1 三个法人，两个 ISPB

| 角色 | 官方名称 | ISPB | CNPJ | 类型 | 2026-12-07 状态 |
|---|---|---|---|---|---|
| **吸收存款/发行 CDB、清算中的主体** | `WILL FINANCEIRA S.A.CFI - EM LIQUIDAÇÃO EXTRAJUDICIAL` | **23862762** | 23.862.762/0001-00 | Sociedade de Crédito, Financiamento e Investimento（金融公司，不是银行） | BCB Pix 活跃名单第 843 行；SPI 直接；Pix 义务型；Provedor de Conta Transacional；不允许发起支付；FSS 不适用 |
| **App 与支付账户的支付机构** | 商店页自述 `Will Instituição de Pagamento`；BCB `ChavesPix` 2024-07 该 ISPB 名为 `REAG IP`；Receita 现名 `HUBSERV S.A` | 36272465 | 36.272.465/0001-49 | Instituição de Pagamento | 不在 2026-12-07 的 BCB Pix 活跃名单中 |
| 控制人（非客户对手方） | `BANCO MASTER S.A.` | — | 33.923.798/0001-00 | Banco Múltiplo | 2025-11-18 已被清算 |

来源：
- BCB《Lista de participantes ativos do Pix》2026-12-07，CSV 第 845 行（文件内序号 843）：`843;WILL FINANCEIRA S.A.CFI - EM LIQUIDAÇÃO EXTRAJUDICIAL;23862762;23.862.762/0001-00;Sociedade de Crédito, Financiamento e Investimento;Não;Direta;Obrigatória;Provedor de Conta Transacional;Não;N/A`，<https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv>；同内容 PDF 第 32 页（共 34 页），<https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix_pdf/lista-participantes-instituicoes-em-adesao-pix-20261207.pdf>。
- STR 名单：`23862762,WILL FINANCEIRA S.A.CFI - EM LIQUIDAÇÃO EXTRAJUDICIAL,280,Não,RSFN,"WILL FINANCEIRA S.A. CRÉDITO, FINANCIAMENTO E INVESTIMENTO - EM LIQUIDAÇÃO EXTRAJUDICIAL",10/05/2018`，<https://www.bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.csv>。
- App 商店页（`br.com.meupag`，标题 `Banco will: Cartão de crédito`）在描述末尾自报支付机构：`A Will Instituição de Pagamento, inscrita no CNPJ sob nº 36.272.465/0001-49 ...`，<https://play.google.com/store/apps/details?id=br.com.meupag&hl=pt_BR&gl=BR>（2026-12-07 抓取，页面显示“Atualizado em 13 de abr. de 2026”）。
- CNPJ 注册：`23862762000100` → `WILL FINANCEIRA S.A. CREDITO, FINANCIAMENTO E INVESTIMENTO - EM LIQUIDACAO EXTRAJUDICIAL`，situação `ATIVA`（只是工商登记状态，不等于在营业），<https://brasilapi.com.br/api/cnpj/v1/23862762000100>；`36272465000149` → `HUBSERV S.A`，<https://brasilapi.com.br/api/cnpj/v1/36272465000149>。
- G1 说明 2024 年重组把支付牌照卖给 Grupo Reag、Will Financeira 转给 Master，并开始把支付安排相关资产/负债从支付机构迁到金融公司：<https://g1.globo.com/economia/noticia/2026/01/21/will-bank-entenda-qual-a-ligacao-da-instituicao-com-o-banco-master.ghtml>。

**账户持有人该用哪个 ISPB。** 资金与 CDB 的债务人、被清算主体是 `23862762`；这是 DREX 历史条目应记录的 ISPB。`36272465` 是 App 商店页仍自报的支付机构（CNPJ 36.272.465/0001-49），也是 2024 年回单 E2E 前缀 `E36272465…` 的来源；其 Pix 钥匙在 2024 年下半年迁入金融公司（见 1.5），2026 年已不在 BCB 活跃名单。不要把 `36272465` 当作 Will Bank 现在的收款行；也不能用回单上的 E2E 前缀反推账户行（见 §3）。

### 1.2 清算：时间、法令、清算人

- **2026-01-21**，BCB 以 `Ato do Presidente nº 1.376, de 21 de janeiro de 2026` 对 `Will Financeira S.A. Crédito, Financiamento e Investimento`（CNPJ 23.862.762/0001-00，sede São Paulo/SP）**按延伸**（por extensão）宣布法外清算（liquidação extrajudicial）。理由是自身经济金融状况受损、资不抵债，以及 Banco Master 控制关系；Master 已于 **2025-11-18** 被清算（PE 301874）。
- 清算人：**EFB Regimes Especiais de Empresas Ltda.**，CNPJ 43.336.034/0001-64，技术负责人 Eduardo Felix Bianchini。
- **清算法律基准日（termo legal）：2025-11-24**。
- 文件：官网 PDF 原件 <https://www.willbank.com.br/pdf/ato_presi_willbank.pdf>（1 页扫描件，OCR 可读）；DOU 公布版 <https://www.willbank.com.br/pdf/dow_diario_completo.pdf>（2026-01-22 的 DOU 版面）。同一法令的官方转述见 Agência Brasil，<https://agenciabrasil.ebc.com.br/economia/noticia/2026-01/banco-central-decreta-liquidacao-extrajudicial-do-will-bank>。
- 触发原因：2026-01-19 未按 Mastercard 支付安排完成付款、被该安排封禁；BCB 认为已无继续经营可能（Agência Brasil 同上；G1 同上）。

### 1.3 现状（2026-12-07）：停业，但 App 仍开着“领钱”通道

官网现在整页就是清算公告，没有任何产品页、开发者页或 API 文档：
- 主页公告：`Em Liquidação Extrajudicial`；2026-01-28 通知“信用卡账单只能用 boleto 支付，不能再用 Pix”；2026-03-18 公告 FGC 通过 **Will Bank App** 向债权 ≤ R$1,000 的客户垫付，约 600 万人；支付账户余额（depósitos em moeda eletrônica）也通过 App 退还；FGC 垫付约 R$2 亿，支付账户余额约 R$2,500 万。<https://www.willbank.com.br/>。
- 媒体核对：清算当周“账户、转账、Pix、卡和新合同立即停止；App 仍可登录、显示余额/额度/账单，但不能动钱”。<https://www.infomoney.com.br/minhas-financas/saiba-por-que-o-app-do-will-bank-ainda-abre-mas-o-dinheiro-segue-bloqueado/>。Serasa 同样写明“Pix 收发暂停、Pix 钥匙失效”。<https://www.serasa.com.br/blog/liquidacao-do-will-bank/>。
- 支付账户余额不由 FGC 赔，而由清算人用 Will 存在 BCB 的钱退还，且无每客户上限；CDB 等由 FGC 在 R$250,000/CPF 或 CNPJ 内赔付。<https://g1.globo.com/economia/noticia/2026/01/21/liquidacao-do-will-bank-o-que-acontece-com-quem-tem-conta-e-cdb.ghtml>。
- FGC 两阶段：2026-02-13 起第一阶段 ≤ R$1,000，通过 Will App；2026-04-07 起第二阶段约 R$6.06 bilhões（60.6 亿雷亚尔），约 312,000 名 R$1,000–R$250,000 的投资者，通过 FGC App。<https://www.infomoney.com.br/onde-investir/fgc-libera-r-6-bi-a-credores-com-mais-de-r-1-mil-no-will-bank-veja-como-receber/>。

### 1.4 客户类型：只有个人（PF）

- BCB `ChavesPix` 2026-11-30：ISPB 23862762 的 **PF 6,051,704 个 key，PJ 1 个 key**；其中 CPF 与 Celular 钥匙已归零，e-mail 仅剩 3 个，其余为 `Aleatória` 6,051,701 个（详见 1.5）。<https://olinda.bcb.gov.br/olinda/servico/Pix_DadosAbertos/versao/v1/odata/ChavesPix(Data='2026-11-30')>。
- App 商店页的产品清单全是个人产品：免费数字账户、Mastercard 信用卡、虚拟卡、Pix、个人贷款、FGTS 周年提款、投资；没有 PJ/MEI 账户。<https://play.google.com/store/apps/details?id=br.com.meupag&hl=pt_BR&gl=BR>。
- 媒体定位：面向中低收入、传统金融覆盖不足的个人。<https://g1.globo.com/economia/noticia/2026/01/21/will-bank-entenda-qual-a-ligacao-da-instituicao-com-o-banco-master.ghtml>。

因此 `segments = {personal: true, company: false}`；那个 1 个 PJ key 不足以构成企业产品。

### 1.5 Pix 钥匙迁移/清零的官方数据（识别“账户去哪了”的关键）

`ChavesPix` 是按月末存量统计的。把 `23862762` 与 `36272465` 拉成时间序列（同一 OData 接口，逐月 `Data='YYYY-MM-DD'`）：

| 月末 | 23862762（Will Financeira） | 36272465（Will IP → REAG IP） |
|---|---:|---:|
| 2024-07-31 | 无记录 | 7,031,881（名称 REAG IP） |
| 2024-12-31 | 8,075,552 | 41,302 |
| 2025-02-28 | 8,536,203 | 16,472 |
| 2025-06-30 | 9,263,300 | 2 |
| 2025-11-30 | 10,727,223 | 无记录 |
| 2026-01-31 | **11,035,711** | 无记录 |
| 2026-02-28 | **6,037,674** | 无记录 |
| 2026-11-30 | 6,051,704 | 无记录 |

来源：<https://olinda.bcb.gov.br/olinda/servico/Pix_DadosAbertos/versao/v1/odata/ChavesPix(Data='2026-11-30')>（各月同 URL 改日期；2026-11-30 的仓内原始副本在 `banks/raw/chavespix_2026-11-30.json`）。

两点事实：
1. **2024 年下半年，Pix 钥匙从支付机构（36272465）迁到金融公司（23862762）**：支付机构 2024-07 有 7,031,881 个，2024-12 只剩 41,302 个；金融公司 2024-12 已有 8,075,552 个。迁移总量不能只用两月差值精确计算（金融公司自身也在增长），但方向与量级与 G1 所述“支付安排资产/负债迁入 financeira”一致。
2. **清算后的 2026-02 月，CPF/手机/e-mail 钥匙一次性归零**（11,035,711 → 6,037,674，CPF/手机/e-mail 合计从约 500 万降到 4,186 个 Celular + 3 个 e-mail）。这与 Serasa “Pix 钥匙失效”一致；但 604 万个随机钥匙仍在 DICT 存量里，**BCB 没有解释这些记录是“仍注册但不可用”还是删除延迟**。DREX 不应把“存量 > 0”当作可收款。

---

## 2. Banco Central API Pix（收款侧）

### 2.1 结论：不存在可用的 API Pix

- 机构已清算，**Pix 收发从 2026-01-21 起停止**（G1、InfoMoney、Serasa，见 §1.3）。API Pix 是 PSP 给自己客户的服务，机构停止运营后不可能再签发 OAuth 客户端、证书或注册 webhook。
- 没有找到任何开发者门户/API 目录的公开痕迹：`willbank.com.br` 现在只有清算公告；`api.willbank.com.br` 的证书只到 2021 年，`developers.willbank.com.br`、`dev.willbank.com.br` 在 DNS 上无记录（2026-12-07 `getent hosts` 查询）；GitHub 上没有 Will Bank 官方组织（`github.com/willbank` 是个人账号 Will Brocklebank）。
- 业务上也不需要：它是个人消费金融公司，没有企业账户（§1.4），而 API Pix 的典型客户是有收款需求的 PJ/MEI。
- 清算公告与 App 内提示都写明“操作暂停/仅用于领钱”，没有任何“开发者/API”入口。<https://www.willbank.com.br/>。

因此 JSON：`api_pix.offered = "no"`、`webhook = "no"`、`received_list = "no"`、`sandbox = "no"`。`who` 无法从历史文档确认（`unknown`），`webhook_auth` 无文档（`unknown`），`payload_deviations` 为空。

### 2.2 逐项回答（均为“无”）

- **提供给谁**：没有证据表明曾向个人、MEI 或企业提供 API Pix；`unknown`（但企业账户本身不存在）。
- **凭证获取**：无门户、无合同入口、无网银步骤可查；`unknown`/不适用。
- **OAuth scopes、证书、mTLS、IP allowlist、header token、HMAC、重试**：无任何官方文档；不适用。
- **webhook 注册与回调**：无。清算后即使历史上有，也已随系统下线。
- **`GET /pix` 列表轮询、最大窗口、保留期**：无。BCB API Pix 标准本身也没有“按账户列全部历史 Pix”的端点；Will 更没有。
- **回调体偏差**：无样本、无文档，`payload_deviations = []`。

> 与 DREX 的关系：`bcb_pix_webhook` 连接器对 Will 永远不会有输入。历史 Pix 只能靠回单（§5）或清算前导出的对账单（§4）。

---

## 3. 账户持有人发出的 Pix

### 3.1 App 内可以发，但没有 API

- 清算前 App 支持 `Pix enviado`，并在交易详情提供 `Compartilhar comprovante`。公开真实操作录像展示了完整路径：Conta digital → 展开 → `Abrir extrato` → 选择一笔 `Pix enviado` → 详情页。示例：<https://www.youtube.com/watch?v=gCVlPtEcclc>（约 00:60–01:30）；<https://www.youtube.com/watch?v=v2I6UCKpAWE>（约 00:43–01:05）。
- 没有任何支付发起 API、转账 API、状态 webhook 或“按 id 查询”的公开端点。`sent_pix.api = "no"`、`webhook = "no"`、`can_list_history = "no"`（只有 App 的 `extrato`，见 §4）。
- `who = "personal"`：App 只有 PF 产品。

### 3.2 回单上确实带 endToEndId，标签是 `Autenticação`

公开真实回单（Pix enviado R$200,00，2024-07-29 20:48:05）逐帧 OCR：

```
R$ 200,00
Pix enviado
29/07/2024 · 20:48:05
Destino
Para            PAYMASTER DIGITAL LTDA
CPF/CNPJ        **.000.000/0001-**
Instituição     REPASSES FINANCEIROS E SOLUCOES TECNOLOGICAS INSTITUICAO DE PAGAMENTO S.A.
Origem
De              FULANO DE TAL
CPF/CNPJ        ***.000.000-**
Instituição     Will Bank
Autenticação
E36272465202407292347xxxxxxxxxxx
Compartilhar comprovante
```

来源：<https://www.youtube.com/watch?v=gCVlPtEcclc>，约 01:19–01:25（1080p 帧）。另一段教程展示了同一布局的 `Pix enviado` 详情与分享按钮：<https://www.youtube.com/watch?v=v2I6UCKpAWE>。

注意：
- E2E 前缀是 **`E36272465…`**，即付款时付款方 PSP 是支付机构 `36272465`，不是金融公司 `23862762`。这证明**不能用 E2E 前缀判断账户属于 Will Financeira**；DREX 的 `e2e_id` 规则本来也要求如此。
- 回单没有 `ID Transação`、`endToEndId`、`E2E` 等字样；唯一标识写在 `Autenticação` 标题下一行，靠形状识别。DREX 现有解析器“按形状定位、可跨行”正好适配，但要避免要求标签关键字。

---

## 4. 对账单（extrato）API

### 4.1 没有 API，只有 App 内导出 PDF

- App 有 `extrato` 页：顶部筛选 `Tudo / Entrada / Saída / Futuro`，按日分组，行如 `Pix enviado -R$18,00`、`Recebimento de Pix R$1,00`、`Pagamento Fatura`、`Uso de limite do cartão`（Pix no crédito 的镜像行）。<https://www.youtube.com/watch?v=v2I6UCKpAWE>（约 01:06–01:10 帧）。
- `Exportar extrato` → 选月份（录像里显示 2025 年的 Setembro、Agosto、Julho、Junho、Maio…）→ 生成并分享一个 PDF，文件名固定为 `extrato_2025-08-01-2025-08-31.pdf`，通过 Android Quick Share/WhatsApp 发出。<https://www.youtube.com/watch?v=EgNxSxEL6DI>（约 00:24–00:42 帧，1080p）。
- 因此 `statement_api.offered = "no"`，`who = "personal"`。没有接口、没有历史深度文档、没有“按 endToEndId 查询”。
- 列表行**没有可见的 E2E、对手方姓名、文档或 ISPB**；点进单笔才看到回单（§5）。PDF 内部是否含 E2E 未能验证（`carries_e2e = unknown`、`carries_counterparty = unknown`）。
- 历史深度：月份选择器只暴露到当年/上一年可见的月份；能导多久没有官方文档（`unknown`）。

### 4.2 一个必须处理的业务细节：Pix no crédito

同一天的流水会出现成对两行：

```
Pix enviado              -R$18,00
Uso de limite do cartão   R$18,00
```

这是“信用卡额度支付 Pix”（Pix no crédito），第二行只是额度记账，不是第二笔转账。若未来解析对账单，必须按同日、同额、相邻、描述为 `Uso de limite do cartão` 去重/忽略，否则会把一笔 Pix 记成两笔。来源：<https://www.youtube.com/watch?v=v2I6UCKpAWE>（01:06 帧；同页还有 `Pix enviado`/`Uso de limite` 成对出现）。

---

## 5. 回单（comprovante）

### 5.1 版式（真实样本，非官方帮助中心）

以 `Pix enviado` 为例（自上而下）：

1. 黄色头部：金额 `R$ 200,00`、`Pix enviado`、`29/07/2024 · 20:48:05`。
2. `Destino`：`Para`（姓名）、`CPF/CNPJ`（打码，如 `**.000.000/0001-**`）、`Instituição`（收款 PSP 全名）。
3. `Origem`：`De`（姓名）、`CPF/CNPJ`（打码）、`Instituição`（固定 `Will Bank`）。
4. `Autenticação`：单独一行 `E36272465202407292347xxxxxxxxxxx`。
5. 黄色按钮 `Compartilhar comprovante`；页脚 `Ouvidoria willbank.com.br/ouvidoria`、`Atendimento Dias úteis de 10h às 16h`。

来源：<https://www.youtube.com/watch?v=gCVlPtEcclc>（01:19–01:25）；<https://www.youtube.com/watch?v=v2I6UCKpAWE>（00:50–01:05）。两份录像的版式一致。

### 5.2 关键字段与 DREX 映射

| 回单元素 | 值/格式 | DREX |
|---|---|---|
| `Autenticação` 下一行 | `E…`，32 字符 | `e2e_id`；`kind=pix`（`D…` 才是 refund） |
| `Pix enviado` / `Recebimento de Pix` | 方向文字 | `direction=out` / `in`（回单本身不写“in/out”） |
| 金额 | `R$ 18,00` | `amount_cents` |
| 日期时间 | `09/09/2024 · 23:47:27` | `occurred_at`（America/Sao_Paulo → UTC） |
| `Para`/`De` 姓名 | 对方/本人 | `counterparty.name`（需按 owner 方向判断哪一侧是对方） |
| `CPF/CNPJ` | 打码 `***.000.000-**` | `counterparty.document`（保留打码原样） |
| `Instituição` | 银行全名（收款侧）；`Will Bank`（本人侧） | `counterparty.bank_name`；无 ISPB，需名称反查 |
| 无 | 没有 txid、chave、infoPagador | `null` |

### 5.3 分享形式、邮件、样本发布

- **分享形式**：点 `Compartilhar comprovante` 后弹出 Android 系统分享面板，显示 `1 item` 和一张“回单页”缩略图，随后可发 WhatsApp/Quick Share。缩略图形状是整页文档，**但无法从其确认是 PDF 还是 PNG**；也没有抓到文件名。`share_formats = ["unknown"]`。
  - 对照：**对账单导出确定是 PDF**（文件名 `extrato_…pdf`），见 §4。
- **是否邮件发回单**：无官方说明、无样本；`unknown`。
- **是否有官方发布的样本版式**：没有。Will 的帮助中心 `willbank.zendesk.com` 已关闭（Zendesk 返回 “This help center no longer exists”，<https://willbank.zendesk.com/hc/pt-br>），官网也没有帮助/版式页。公开可见的真实版式只存在于第三方教程录像（上引 YouTube）。JSON 的 `sample_published` 记为 `yes`，指“公开可看到的真实版式”，不是机构官方发布。
- 仓内 `docs/research/receipt-layouts.md` 没有 Will 段落，本文不复制任何既有内容。

---

## 6. Open Finance

### 6.1 当前目录里没有 Will

- Open Finance Brasil 官方参与者目录（2026-12-07，105 个 active organisations）：`grep -i will` / 按 CNPJ `23862762`、`36272465` 均为 0 命中。<https://data.directory.openbankingbrasil.org.br/participants>。
- 官方“Quem participa”页面按品牌 `will` 查询也没有结果。<https://openfinancebrasil.org.br/quem-participa/?marca=will>。

### 6.2 历史上有过 Open Finance 基础设施

证书透明日志显示以下主机确实签发过证书：

| 主机 | 证书有效期（最早/最晚观察） |
|---|---|
| `openfinance.willbank.com.br` | 2023-08-15 → 2024-06-26；另有 2025-12-15 签发、2027-01-16 到期的一张 |
| `mtls.openfinance.willbank.com.br` | 2023-08-09 → 2024-09-09 |
| `open-finance.willbank.com.br` | 出现在证书 SAN 列表 |
| `transaction-read.willbank.com.br` | 2026-08-14 签发、2026-11-12 到期 |

来源：<https://crt.sh/?q=%25.willbank.com.br>（2026-12-07 查询）。2026-12-07 对这些主机做 HTTPS 探测全部超时/无响应（`curl` 15 s timeout），说明端点已下线。

**能确认什么、不能确认什么**：有 Open Finance 专用主机和 mTLS 主机，说明它曾建设过 Open Finance 接入面；但无法从证书判断它是“数据持有方/transmissor”（银行侧）还是“接收方/receptor”，也无法确认是否完成过上架。当前目录与聚合商名单都没有它，因此 `data_transmitter = "unknown"`。

### 6.3 聚合商支持情况

逐一核对 2026-12-07 的公开名单（仓内汇总 `_aggregator-coverage.json` + 原始文档）：

| 聚合商 | 名单规模 | 是否列 Will |
|---|---:|---|
| Pluggy | 142 | 否（<https://docs.pluggy.ai/docs/connectors-coverage>、<https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage.md>） |
| Belvo | 29 | 否（<https://developers.belvo.com/products/aggregation_brazil/aggregation-brazil-institutions.md>） |
| Klavi | 70 | 否（<https://docs.klavi.ai/connect/get-institution-list>） |
| Celcoin | 需登录/商务合同，公开品牌页未见 | 否（<https://developers.celcoin.com.br/docs/marcas-no-open-finance>） |
| Openi4Devs | 需 API key，公开连接器文档 | 否（<https://docs.openi.com.br/docs/openfinance/connectors/list-connectors>） |
| Lina / Iniciador / Tecnospeed | 同波已核 | 否（仓内 `_aggregator-coverage.json`） |

结论：`aggregators = []`。即使清算前有 Open Finance 数据，**今天没有任何聚合商能给出 Will 的账户交易**；而且账户已冻结，聚合商即使有连接也拿不到新数据。

---

## 7. 成本与摩擦

- **没有可购买的 API/产品**。机构在清算，不能开新账户、不能签 API 合同、不能申请生产凭证；所谓“上线时间”不存在。
- 账户本身曾是免费数字账户（商店页 `Conta Digital Totalmente Grátis`，<https://play.google.com/store/apps/details?id=br.com.meupag&hl=pt_BR&gl=BR>），但这已成历史。
- 客户侧的资金回收：
  - CDB 等 FGC 覆盖产品：R$250,000/CPF 或 CNPJ（含收益），由 FGC App 申请；2026-02-13 起先垫付 ≤ R$1,000（通过 Will App），2026-04-07 起第二阶段约 R$6.06 bi、约 312k 人（通过 FGC App）。<https://www.infomoney.com.br/onde-investir/fgc-libera-r-6-bi-a-credores-com-mais-de-r-1-mil-no-will-bank-veja-como-receber/>。
  - 支付账户余额：不走 FGC，由清算人用 Will 在 BCB 的备付金退还，无每客户上限；官网称余额约 R$2,500 万，FGC 垫付约 R$2 亿。<https://www.willbank.com.br/>、<https://g1.globo.com/economia/noticia/2026/01/21/liquidacao-do-will-bank-o-que-acontece-com-quem-tem-conta-e-cdb.ghtml>。
- 对 DREX 部署者：**成本为零，因为无接口可接**；任何“付费对接 Will”的方案都是诈骗风险点。清算公告专门警告 FGC/Will 不会通过电话、聊天或社交软件索要数据。<https://www.willbank.com.br/>。

---

## 8. DREX 需要做什么

### 8.1 今天的最佳路径

- **个人账户**：没有在线路径。唯一可行的是“历史数据抢救”——让持有人提供 **2026-01-21 之前**已经导出/保存的：
  1. 单笔 Pix 回单（截图或分享出来的文件）→ 转成文本 → `POST /v1/ingest/receipt`；
  2. App `Exportar extrato` 生成的月度 PDF → 客户端转为文本 → 若能读到 E2E 则走 receipt，否则只能作为人工核对材料，**不能凭空生成 E2E**。
  Open Finance 不可用（§6），webhook 不可用（§2），没有对账单 API（§4）。
- **企业账户**：不存在。Will 没有企业产品；BCB 数据里只有 1 个 PJ key。`company` 路径为空。

### 8.2 具体工作项

1. **银行选择器/账户创建**：把 `23862762` 标记为 `closed/liquidation`，禁止新建账户；历史账户仍允许绑定 `23862762` 以承接旧回单。`server/data/participants.json` 里已有 `short_name: "Will Bank"`，但其官方名已带 `EM LIQUIDAÇÃO EXTRAJUDICIAL`，UI 应显式提示“已清算，不可新开”。
2. **回单解析器（Will 版式）**：
   - E2E 定位：`Autenticação` 标题下一行，单独成行，32 字符；不要依赖 `ID`/`endToEndId` 字样。
   - 方向：`Pix enviado` → `out`，`Recebimento de Pix` → `in`；若两个字都没有，按 owner 姓名/文档匹配 `De`/`Para`（DREX 已有规则）。
   - 对手方：`Para`/`De` 的姓名 + 打码 `CPF/CNPJ`；`Instituição` 只有名称，没有 ISPB → 用名称反查 `participants.json`，查不到则 `bank_name` 存原名、`ispb=null`。
   - 金额/时间：`R$ 1.234,56` 与 `dd/mm/yyyy · HH:MM:SS`（America/Sao_Paulo）。回单没有 `txid`/`chave`/`infoPagador`，保持 `null`。
   - 不要从 E2E 前缀 `E36272465…` 推断账户行；DREX 的 `e2e_id` 规范已说明前缀是付款方 PSP。
3. **对账单 PDF（客户端）**：
   - 文件名模式 `extrato_YYYY-MM-DD-YYYY-MM-DD.pdf`；每月一个文件。
   - 行文本：`Pix enviado` / `Recebimento de Pix` / `Pagamento Fatura` / `Uso de limite do cartão`；列表不含 E2E（未验证 PDF 内部字段）。若 PDF 文本层没有 E2E，**不要构造**；只把行作为人工核对清单，要求用户点开单笔回单再 ingest。
   - `Pix no crédito` 成对行：`Pix enviado -R$X` + `Uso de limite do cartão R$X` 是同一笔，忽略后者，避免重复。
4. **连接器**：不要为 Will 建 `bcb_pix_webhook`、`open_finance` 或专有 API 连接器；没有端点、没有凭证、没有客户群。唯一新增代码是回单/对账单解析规则和“已清算机构”标记。
5. **数据模型**：历史条目 `account.ispb` 用 `23862762`；如果用户持有 2024 年之前的回单且 E2E 前缀是 `36272465`，不要据此改 `account.ispb`——前缀属于付款 PSP，不是账户行。

---

## Unverified

1. Will Bank 在清算前是否曾向任何 PJ/MEI 客户提供过 API Pix（无开发者文档、无企业产品；`36272465` 的支付机构可能在 2024 年前有企业收单，但未找到公开 API 文档）。
2. 回单分享出来的文件格式：PDF（带文字层）还是 PNG/JPEG；只看到 Android 分享面板的 `1 item` 与页面缩略图，未取得文件本体。
3. 回单是否通过电子邮件发送；无官方说明、无样本。
4. 对账单 PDF 内部是否包含 `endToEndId`、对手方文档/ISPB；只看到 App 列表行，未取得 PDF 文本层。
5. 对账单可导出的历史深度（月份选择器只显示 2025 年部分月份；更早年份是否可选未验证）。
6. Pix 钥匙失效的精确日期与机制：BCB 存量在 2026-01 为 11,035,711，2026-02 降到 6,037,674（CPF/手机/e-mail 归零），但 604 万 `Aleatória` 仍留在 DICT 直到 2026-11；BCB 未说明这些记录是否仍可用。
7. Will Financeira 是否曾正式作为 Open Finance 数据持有方/transmissor 上架；证书日志只证明有 `openfinance`/`mtls.openfinance` 主机，2026-12-07 目录与聚合商名单都没有它。
8. 清算人是否在 2026-02 被更换：有媒体标题称 BCB “troca liquidante”，但原文链接 404、无法读取；官方 Ato 1.376 写的是 EFB，之后是否变更未确认。
9. 支付账户余额（官网称约 R$2,500 万）到 2026-12-07 是否已全部退还给客户；只有“通过 App 办理”的公告，没有逐批完成公告。
10. `36272465` 从 `REAG IP` 改名为 `HUBSERV S.A` 的准确时间与法律关系；Receita 与 BCB 名称不一致，且该 ISPB 已不在活跃 Pix 名单。
11. Will Bank 是否有过官方 API 文档站点（历史子域、Wayback 抓取均超时/无快照）；`api.willbank.com.br` 无 DNS，不能据此断言历史上从未存在。
